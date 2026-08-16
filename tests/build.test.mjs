import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ROOT, build } from '../src/build.mjs';
import { SITE } from '../src/compose.mjs';
import { assert, report, t } from './harness.mjs';

const { items } = await build();
const read = (p) => readFile(join(ROOT, 'dist', p), 'utf8');

const index = await read('index.svg');
const detail = await read(`items/${items[1].slug}/index.svg`);
const ogp = await read(`items/${items[1].slug}/ogp.html`);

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

report();
