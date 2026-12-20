import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { parseXml } from '@rgrove/parse-xml';

import { ROOT, build, rssXml } from '../src/build.mjs';
import { COVER, SITE } from '../src/compose.mjs';
import { parseOrder } from '../src/content.mjs';
import { assert, report, t } from './harness.mjs';

const { items } = await build();
const read = (p) => readFile(join(ROOT, 'dist', p), 'utf8');

const index = await read('index.svg');
const detail = await read(`items/${items[1].slug}/index.svg`);
const ogp = await read(`items/${items[1].slug}/ogp.html`);
const rss = await read('index.xml');

const rssItems = (xml) => {
  const channel = parseXml(xml).root.children.find((node) => node.name === 'channel');
  return channel.children
    .filter((node) => node.name === 'item')
    .map((node) => Object.fromEntries(node.children.filter((c) => c.name).map((c) => [c.name, c.text])));
};

const withoutUrls = (s) => s.replace(/https?:\/\//g, '').replace(/xmlns[^"]*"[^"]*"/g, '');

t('出力にコメントが混ざらない', () => {
  for (const [name, src] of [['index.svg', index], ['detail', detail]]) {
    const s = withoutUrls(src);
    assert(!s.includes('<!--'), `${name} に XML コメントがある: ` + (s.match(/<!--[^>]{0,40}/) || [])[0]);
    assert(!s.includes('/*'), `${name} にブロックコメントがある`);
    assert(!/(^|[^:])\/\//.test(s), `${name} に行コメントがある`);
  }
});

t('セルのリンクが絶対パス（詳細から辿っても 404 にならない）', () => {
  const hrefs = [...detail.matchAll(/href="(items[^"]*)"/g)].map((m) => m[1]);
  assert(hrefs.length === 0, '相対パスのリンクが残っている: ' + hrefs.join(' '));
  assert(detail.includes(`href="/items/${items[1].slug}/"`), '絶対パスのリンクが無い');
});

t('ページ名が コンテンツ名 | サイト名 になっている', () => {
  assert(index.includes(`<title>${SITE}</title>`), '一覧のページ名がサイト名ではない');
  assert(detail.includes(`<title>${items[1].title} | ${SITE}</title>`), '詳細のページ名が違う');
});

t('説明がどのページでも空でない', () => {
  const desc = (s) => (s.match(/<desc>([^<]*)<\/desc>/) || [])[1] || '';
  assert(desc(index).length > 0, '一覧の説明が空');
  assert(desc(index) !== SITE, '一覧の説明がサイト名のまま');
  assert(desc(detail) === items[1].desc, '詳細の説明が素材と違う');
  assert(/og:description" content="[^"]+"/.test(ogp), 'og:description が空');
});

t('JS が持つ初期値と、焼き込んだ文字列が一致する', () => {
  const esc = (s) => JSON.stringify(s).slice(1, -1)
    .replace(/[^\u0020-\u007e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
  const desc = (index.match(/<desc>([^<]*)<\/desc>/) || [])[1];
  assert(index.includes(`siteDesc:"${esc(desc)}"`), '一覧の説明が JS 側と食い違う');
  assert(index.includes(`site:"${esc(SITE)}"`), 'サイト名が JS 側と食い違う');
  assert(index.includes(`title:"${esc(items[1].title)}"`), 'コンテンツ名が JS 側と食い違う');
});

t('コンテンツはすべて出力され、順序が order.txt どおり', () => {
  const order = [...index.matchAll(/href="\/items\/([^/]+)\//g)].map((m) => m[1]);
  assert(order.length === items.length, `リンクの数が ${order.length} 件で ${items.length} 件と違う`);
  assert(order.join(',') === items.map((i) => i.slug).join(','), '並びが order.txt と違う: ' + order);
});

t('外部リンクは別窓で開く', () => {
  const links = [...detail.matchAll(/<a href="https:[^>]*>/g)].map((m) => m[0]);
  for (const a of links) {
    assert(a.includes('target="_blank"'), '別窓指定が無い: ' + a);
    assert(a.includes('rel="noopener'), 'rel が無い: ' + a);
  }
});

t('RSS に introduction 以外の全コンテンツが題・説明・リンク・公開日時つきで載る', () => {
  const entries = rssItems(rss);
  const listed = items.filter((item) => item.slug !== COVER);
  assert(entries.length === listed.length, `RSS が ${entries.length} 件で ${listed.length} 件と違う`);
  assert(!entries.some((e) => e.link.endsWith(`/items/${COVER}/`)), `${COVER} が RSS に載っている`);
  for (const item of listed) {
    const entry = entries.find((e) => e.link.endsWith(`/items/${item.slug}/`));
    assert(entry, `${item.slug} が RSS に無い`);
    assert(/^https?:\/\//.test(entry.link), 'リンクが絶対 URL ではない: ' + entry.link);
    assert(entry.guid === entry.link, 'guid がリンクと違う: ' + entry.guid);
    assert(entry.title.length > 0 && entry.description.length > 0, `${item.slug} の題か説明が空`);
    assert(Date.parse(entry.pubDate) === item.published.getTime(), `${item.slug} の公開日時が違う`);
  }
});

t('RSS は公開日時の新しい順に並ぶ', () => {
  const times = rssItems(rss).map((e) => Date.parse(e.pubDate));
  assert(times.every((time, i) => i === 0 || times[i - 1] >= time), '新しい順ではない');
});

t('RSS は題や説明の記号で壊れない', () => {
  const odd = { slug: 'x', title: 'A & B', desc: '<b> "c"', published: new Date(0) };
  const [entry] = rssItems(rssXml([odd], 'd'));
  assert(entry.title === odd.title && entry.description === odd.desc, '記号が元に戻らない');
});

t('order.txt の公開日時が無い・時差が無い・不正なら止まる', () => {
  for (const line of ['a', 'a 2026-08-16', 'a 2026-08-16T12:35', 'a 2026-13-16T12:35+09:00']) {
    let stopped = false;
    try {
      parseOrder(line);
    } catch {
      stopped = true;
    }
    assert(stopped, '止まらなかった: ' + line);
  }
});

report();
