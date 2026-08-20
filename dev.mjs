import { createServer } from 'node:http';
import { readFile, rm, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { watch } from 'node:fs';

import { ROOT, build } from './src/build.mjs';

const OUT_DIR = join(ROOT, 'dist');
const PORT = Number(process.env.PORT ?? 2425);

const TYPES = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

async function rebuild(reason) {
  try {
    await rm(OUT_DIR, { recursive: true, force: true });
    const { written, ms } = await build();
    console.log(`build ok (${written.length} files, ${ms.toFixed(0)}ms) ${reason}`);
  } catch (error) {
    console.error(`build failed: ${error.message}`);
  }
}

async function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const target = resolve(OUT_DIR, `.${decoded}`);
  if (target !== OUT_DIR && !target.startsWith(OUT_DIR + sep)) return null;

  for (const candidate of [target, join(target, 'index.svg')]) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
    }
  }
  return null;
}

const server = createServer(async (req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  if (url === '/favicon.ico') {
    const svg = await resolveFile('/favicon.svg');
    if (svg) {
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
      res.end(await readFile(svg));
      return;
    }
  }

  const file = await resolveFile(req.url ?? '/');
  if (!file) {
    const fallback = await resolveFile('/404.svg');
    res.writeHead(404, {
      'content-type': fallback ? 'image/svg+xml' : 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(fallback ? await readFile(fallback) : '404\n');
    return;
  }

  const ext = file.slice(file.lastIndexOf('.'));
  res.writeHead(200, {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  res.end(await readFile(file));
});

await rebuild('(initial)');

let pending = null;
for (const dir of ['content', 'public']) {
  try {
    watch(join(ROOT, dir), { recursive: true }, (_event, filename) => {
      clearTimeout(pending);
      pending = setTimeout(() => rebuild(`(${dir}/${filename})`), 80);
    });
  } catch {
    console.log(`watch skipped: ${dir}/ が無い`);
  }
}

server.listen(PORT, () => {
  console.log(`http://localhost:${PORT}/`);
});
