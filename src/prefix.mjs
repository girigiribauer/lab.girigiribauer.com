import { optimize } from 'svgo';

const DECL = /@keyframes\s+([A-Za-z_][\w-]*)/g;

export function compressShape(source) {
  const { data } = optimize(source, {
    multipass: true,
    plugins: [
      'removeComments',
      { name: 'convertPathData', params: { floatPrecision: 1 } },
      'convertTransform',
      'cleanupNumericValues',
    ],
  });
  return data;
}

export function prefixIds(source, prefix) {
  const { data } = optimize(source, {
    multipass: false,
    plugins: [
      { name: 'cleanupIds', params: { remove: false, minify: false } },
      {
        name: 'prefixIds',
        params: { prefix, delim: '-', prefixIds: true, prefixClassNames: true },
      },
    ],
  });
  return prefixKeyframes(data, prefix);
}

export function prefixKeyframes(svg, prefix) {
  const names = new Set();
  for (const [, name] of svg.matchAll(DECL)) names.add(name);
  if (names.size === 0) return svg;

  const renamed = (name) => `${prefix}-${name}`;
  let out = svg.replace(DECL, (_, name) => `@keyframes ${renamed(name)}`);

  for (const name of names) {
    const ref = new RegExp(
      `(animation(?:-name)?\\s*:[^;}]*?)\\b${name.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`,
      'g',
    );
    out = out.replace(ref, (_, head) => head + renamed(name));
  }
  return out;
}
