import { parseXml } from '@rgrove/parse-xml';

import { inlineUses } from '../src/inline.mjs';
import { assert, report, t } from './harness.mjs';

const wf = (s) => { parseXml(s); return s; };

t('単純な <use> が実体に置き換わる', () => {
  const out = wf(inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><defs><g id="a"><rect width="10" height="10"/></g></defs><use href="#a"/></svg>'));
  assert(!/<use/.test(out), '<use> が残っている');
  assert((out.match(/<rect/g) || []).length === 2, 'rect が複製されていない: ' + out);
});

t('x/y/transform が translate に落ちる', () => {
  const out = wf(inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><rect width="10" height="10"/></g><use href="#a" x="5" y="7" transform="scale(2)"/></svg>'));
  assert(/scale\(2\) translate\(5 7\)/.test(out), 'transform が合成されていない: ' + out);
});

t('symbol は svg として置き直される（定義自体は残ってよい）', () => {
  const out = wf(inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><symbol id="s" viewBox="0 0 10 10"><rect width="10" height="10"/></symbol><use href="#s" x="1" y="2" width="30" height="40"/></svg>'));
  assert(!/<use/.test(out), '<use> が残っている');
  const inst = out.match(/<svg viewBox="0 0 10 10"[^>]*>/);
  assert(inst, '実体が <svg> になっていない: ' + out);
  assert(/width="30"/.test(inst[0]) && /height="40"/.test(inst[0]), '寸法が移っていない: ' + inst[0]);
  assert(/x="1"/.test(inst[0]) && /y="2"/.test(inst[0]), '位置が移っていない: ' + inst[0]);
  assert((out.match(/<symbol/g) || []).length === 1, 'symbol 定義が増えている');
});

t('入れ子の <use> も展開される', () => {
  const out = wf(inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><defs><rect id="r" width="4" height="4"/><g id="a"><use href="#r"/></g></defs><use href="#a"/></svg>'));
  assert(!/<use/.test(out), '<use> が残っている: ' + out);
});

t('複製した中の id は改名される', () => {
  const out = wf(inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><rect id="inner" width="4" height="4"/></g><use href="#a"/></svg>'));
  const ids = [...out.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  assert(new Set(ids).size === ids.length, 'id が重複している: ' + ids.join(','));
});

t('複製内の url(#…) 参照が追従する', () => {
  const src = '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><clipPath id="c"><rect width="4" height="4"/></clipPath><rect clip-path="url(#c)" width="4" height="4"/></g><use href="#a"/></svg>';
  const out = wf(inlineUses(src));
  const clip = [...out.matchAll(/clipPath id="([^"]+)"/g)].map(m => m[1]);
  const ref = [...out.matchAll(/clip-path="url\(#([^)]+)\)"/g)].map(m => m[1]);
  assert(clip.length === 2 && ref.length === 2, '数が合わない');
  assert(clip[0] === ref[0] && clip[1] === ref[1], '参照がずれた: ' + clip + ' vs ' + ref);
});

t('アニメーションの記述が保たれる', () => {
  const src = '<svg xmlns="http://www.w3.org/2000/svg"><style><![CDATA[#bar{animation:go 1s linear infinite}@keyframes go{to{transform:scaleX(1)}}]]></style><g id="a"><rect id="bar" width="4" height="4"/></g><use href="#a"/></svg>';
  const out = wf(inlineUses(src));
  assert(/@keyframes go/.test(out), 'keyframes が消えた');
  assert(/animation:go 1s linear infinite/.test(out), 'animation 宣言が消えた');
});

t('外部参照は落とす', () => {
  let threw = false;
  try { inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><use href="other.svg#a"/></svg>', 'x'); }
  catch (e) { threw = /外部参照/.test(e.message); }
  assert(threw, '落ちなかった');
});

t('参照先が無ければ落とす', () => {
  let threw = false;
  try { inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><use href="#nope"/></svg>', 'x'); }
  catch (e) { threw = /見つかりません/.test(e.message); }
  assert(threw, '落ちなかった');
});

t('自分自身を含む参照は落とす', () => {
  let threw = false;
  try { inlineUses('<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><use href="#a"/></g></svg>', 'x'); }
  catch (e) { threw = /自分自身|深すぎ/.test(e.message); }
  assert(threw, '落ちなかった');
});

t('<use> が無ければ素通し（同一文字列）', () => {
  const src = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>';
  assert(inlineUses(src) === src, '書き換わってしまった');
});

report();
