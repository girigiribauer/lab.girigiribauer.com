import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { inlineUses } from './inline.mjs';
import { compressShape } from './prefix.mjs';

function liftLabels(svg) {
  if (!svg) return { svg, title: undefined, desc: undefined };
  const pick = (tag) => {
    const m = svg.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
    return m ? m[1].trim() : undefined;
  };
  const title = pick('title');
  const desc = pick('desc');
  const stripped = svg
    .replace(/[ \t]*<title>[\s\S]*?<\/title>\n?/, '')
    .replace(/[ \t]*<desc>[\s\S]*?<\/desc>\n?/, '');
  return { svg: stripped, title, desc };
}

function aspectOf(svg) {
  const m = svg && svg.match(/viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/);
  if (!m) return undefined;
  const w = parseFloat(m[1]);
  const h = parseFloat(m[2]);
  return h > 0 ? w / h : undefined;
}

async function loadOrder(contentDir) {
  let text;
  try {
    text = await readFile(join(contentDir, 'order.txt'), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function check(condition, slug, message) {
  if (!condition) throw new Error(`content/${slug}: ${message}`);
}

export async function loadItems(contentDir) {
  const entries = await readdir(contentDir, { withFileTypes: true });
  const items = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const slug = entry.name;
    const dir = join(contentDir, slug);

    const read = async (name) => {
      try {
        return await readFile(join(dir, name), 'utf8');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return null;
      }
    };

    const motion = await read('motion.svg');
    const still = (await read('image.svg')) ?? motion;

    const fix = (svg, name) => (svg == null ? null : compressShape(inlineUses(svg, `content/${slug}/${name}`)));

    const labelled = liftLabels(motion);
    const stillLabels = liftLabels(still);
    const title = labelled.title ?? stillLabels.title;
    const desc = labelled.desc ?? stillLabels.desc;
    check(title !== undefined, slug, '素材に <title> がありません');
    check(desc !== undefined, slug, '素材に <desc> がありません');

    items.push({
      slug,
      dir,
      title,
      desc,
      motion: fix(labelled.svg, 'motion.svg'),
      still: fix(stillLabels.svg, 'image.svg'),
      css: await read('motion.css'),
      script: await read('motion.js'),
      aspect: aspectOf(still) ?? aspectOf(motion),
    });
  }

  check(items.length > 0, '*', 'アイテムが1つもありません');

  const order = await loadOrder(contentDir);
  if (order) {
    const known = new Set(items.map((item) => item.slug));
    for (const slug of order) check(known.has(slug), slug, 'order.txt にあるが content に無い');
    for (const item of items) {
      check(order.includes(item.slug), item.slug, 'order.txt に載っていない');
    }
    items.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
  } else {
    items.sort((a, b) => a.slug.localeCompare(b.slug));
  }
  return items;
}
