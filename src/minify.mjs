import { transformSync } from 'esbuild';

const CDATA_END = /]]>/;

function run(source, loader, label) {
  let out;
  try {
    out = transformSync(source, { loader, minify: true, legalComments: 'none' }).code;
  } catch (error) {
    throw new Error(`${label} の最小化に失敗しました — ${error.message}`);
  }
  if (CDATA_END.test(out)) {
    throw new Error(`${label} の最小化結果に "]]>" が現れました。CDATA を閉じてしまいます`);
  }
  return out.trim();
}

export const minifyJs = (source, label) => run(source, 'js', label);

export const minifyCss = (source, label) => run(source, 'css', label);

export function minifyDocument(source) {
  const kept = [];
  const hidden = source.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, (m) => {
    kept.push(m);
    return `\u0000${kept.length - 1}\u0000`;
  });
  const tight = hidden.replace(/>\s+</g, '><').trim();
  return tight.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}
