import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COVER, HOST, SITE, dummyShape, esc } from './compose.mjs';
import { loadItems } from './content.mjs';
import { minifyDocument } from './minify.mjs';
import { ogImage, ogPage } from './ogp.mjs';
import { prefixIds } from './prefix.mjs';
import { notFoundTemplate } from './templates/notfound.svg.mjs';
import { planeTemplate } from './templates/plane.svg.mjs';
import { validate } from './validate.mjs';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CONTENT_DIR = join(ROOT, 'content');
const OUT_DIR = join(ROOT, 'dist');
const STATIC_DIR = join(ROOT, 'public');

async function fingerprint() {
  const hash = createHash('sha1');
  for (const dir of [CONTENT_DIR, join(ROOT, 'src')]) {
    const names = (await readdir(dir, { recursive: true })).sort();
    for (const name of names) {
      const path = join(dir, name);
      try {
        hash.update(name).update(await readFile(path));
      } catch {
      }
    }
  }
  return hash.digest('hex').slice(0, 8);
}

async function emit(relPath, source) {
  validate(source, relPath);
  const tight = minifyDocument(source);
  validate(tight, relPath);
  return write(relPath, tight, 'utf8');
}

async function copyStatic() {
  let names;
  try {
    names = await readdir(STATIC_DIR, { recursive: true });
  } catch {
    return [];
  }

  const out = [];
  for (const name of names.sort()) {
    const from = join(STATIC_DIR, name);
    if (!(await stat(from)).isFile()) continue;
    out.push(await write(name, await readFile(from)));
  }
  return out;
}

async function write(relPath, data, encoding) {
  const target = join(OUT_DIR, relPath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data, encoding);
  return relPath;
}

const ASPECT_DEFAULT = 16 / 9;

async function emitOgp(item, url, written) {
  const shape = item.still ?? dummyShape();
  const aspect = item.aspect ?? ASPECT_DEFAULT;
  const dir = url === '/' ? '' : url.slice(1);

  written.push(await write(join(dir, 'og.png'), ogImage(shape, aspect)));
  written.push(
    await write(
      join(dir, 'ogp.html'),
      ogPage({
        title: item.title === SITE ? SITE : `${item.title} | ${SITE}`,
        desc: item.desc,
        url,
        image: `${url}og.png`,
        origin: ORIGIN,
      }),
      'utf8',
    ),
  );
}

const ORIGIN = process.env.SITE_ORIGIN ?? `https://${HOST}`;

function robotsTxt() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
}

function sitemapXml(items) {
  const url = (path) => `  <url><loc>${ORIGIN}${path}</loc></url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[url('/'), ...items.map((item) => url(`/items/${item.slug}/`))].join('\n')}
</urlset>
`;
}

export function rssXml(items, desc) {
  const latest = items.filter((item) => item.slug !== COVER).reverse().sort((a, b) => b.published - a.published);
  const entry = (item) => {
    const url = esc(`${ORIGIN}/items/${item.slug}/`);
    return `    <item>
      <title>${esc(item.title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${item.published.toUTCString()}</pubDate>
      <description>${esc(item.desc)}</description>
    </item>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(SITE)}</title>
    <link>${ORIGIN}/</link>
    <description>${esc(desc)}</description>
    <language>ja</language>
    <lastBuildDate>${latest[0].published.toUTCString()}</lastBuildDate>
    <atom:link href="${ORIGIN}/index.xml" rel="self" type="application/rss+xml"/>
${latest.map(entry).join('\n')}
  </channel>
</rss>
`;
}

export function shapeFactory(items) {
  const sources = new Map(
    items.map((item) => [
      item.slug,
      { motion: item.motion ?? dummyShape(), still: item.still ?? dummyShape() },
    ]),
  );
  const counters = new Map();

  return (slug, kind = 'motion') => {
    const key = `${slug}-${kind}`;
    const nth = (counters.get(key) ?? 0) + 1;
    counters.set(key, nth);
    return prefixIds(sources.get(slug)[kind], `${key}-${nth}`);
  };
}

export async function build() {
  const started = process.hrtime.bigint();
  const items = await loadItems(CONTENT_DIR);
  const build = await fingerprint();
  const stamp = (svg) => svg.replace('<svg xmlns=', `<svg data-build="${build}" xmlns=`);

  const written = [];
  written.push(await emit('index.svg', stamp(planeTemplate({ items, shape: shapeFactory(items) }))));
  const cover = items.find((item) => item.slug === COVER);
  if (!cover) throw new Error(`content/${COVER}: トップの OGP に使う指定ですが content にありません`);
  await emitOgp({ title: SITE, desc: cover.desc, still: cover.still, aspect: cover.aspect }, '/', written);

  for (const item of items) {
    written.push(
      await emit(
        join('items', item.slug, 'index.svg'),
        stamp(planeTemplate({ items, shape: shapeFactory(items), focus: item.slug })),
      ),
    );
    await emitOgp(item, `/items/${item.slug}/`, written);
  }

  const art = await readFile(join(ROOT, 'src', 'notfound.svg'), 'utf8');
  written.push(await emit('404.svg', stamp(notFoundTemplate({ art }))));

  written.push(await write('robots.txt', robotsTxt(), 'utf8'));
  written.push(await write('sitemap.xml', sitemapXml(items), 'utf8'));
  written.push(await write('index.xml', rssXml(items, cover.desc), 'utf8'));

  written.push(...(await copyStatic()));

  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  return { written, items, ms, build };
}

async function main() {
  await rm(OUT_DIR, { recursive: true, force: true });
  const { written, ms, build: id } = await build();
  for (const file of written) console.log(`  dist/${file}`);
  console.log(`${written.length} files in ${ms.toFixed(0)}ms  [build ${id}]`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`\nbuild failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
