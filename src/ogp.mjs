
import { Resvg } from '@resvg/resvg-js';

import { DETAIL_MARGIN, PALETTE, SITE, esc, n, placeSvg } from './compose.mjs';

export const OG = { w: 1200, h: 630 };

function compose(shape, aspect) {
  const margin = DETAIL_MARGIN * (OG.h / 900);
  const box = Math.min(OG.w - margin * 2, (OG.h - margin * 2) * aspect);
  const width = box;
  const height = box / aspect;

  const art = placeSvg(shape, {
    x: (OG.w - width) / 2,
    y: (OG.h - height) / 2,
    width,
    height,
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG.w}" height="${OG.h}" viewBox="0 0 ${OG.w} ${OG.h}">
<rect x="0" y="0" width="${OG.w}" height="${OG.h}" fill="${PALETTE.bg}"/>
${art}
</svg>`;
}

export function ogImage(shape, aspect) {
  const svg = compose(shape, aspect);
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG.w } }).render().asPng();
}

export function ogPage({ title, desc, url, image, origin }) {
  const abs = (path) => `${origin}${path}`;
  return `<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<title>${esc(title)}</title>
<link rel="canonical" href="${esc(abs(url))}">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(abs(url))}">
<meta property="og:image" content="${esc(abs(image))}">
<meta property="og:image:width" content="${OG.w}">
<meta property="og:image:height" content="${OG.h}">
<meta name="twitter:card" content="summary_large_image">
<body style="background:${PALETTE.bg};color:${PALETTE.fill};font:14px/1.8 system-ui,sans-serif">
<p><a href="${esc(url)}" style="color:${PALETTE.fill}">${esc(title)}</a></p>
<p>${esc(desc)}</p>
</body>
</html>
`;
}

export const ogSize = () => `${n(OG.w)}x${n(OG.h)}`;
