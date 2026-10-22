import {
  ASPECT,
  BACK,
  COLUMN,
  GRID,
  PATCH,
  ROW,
  STEP,
  UI_LINE,
  REFERENCE,
  containScale,
  DETAIL_MARGIN,
  MOBILE_CELL,
  PALETTE,
  PAPER_DIM,
  SITE,
  ZOOM_MS,
  FADE_MS,
  EASING,
  cellCenter,
  cssEasing,
  cssKey,
  esc,
  fitSpan,
  gridDomain,
  n,
  page,
  periodVectors,
  placeSvg,
} from '../compose.mjs';
import { interactScript } from '../interact.mjs';
import { minifyCss, minifyJs } from '../minify.mjs';
import { stateCss } from '../state.mjs';

const TILES = [-2, -1, 0, 1, 2];

const ASPECT_DEFAULT = 16 / 9;

function frame(box, inner) {
  return `<svg class="frame" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" viewBox="0 0 ${n(box.width)} ${n(box.height)}">${inner}</svg>`;
}

function fitBox(aspect) {
  const width = aspect >= 1 ? PATCH : PATCH * aspect;
  const height = aspect >= 1 ? PATCH / aspect : PATCH;
  return { x: (PATCH - width) / 2, y: (PATCH - height) / 2, width, height };
}

export function planeTemplate({ items, shape, focus = null }) {
  const { cols, rows, cells } = gridDomain(items.length);
  const period = periodVectors(cols, rows);

  const placed = cells
    .filter((cell) => cell.at !== null)
    .sort((a, b) => a.at - b.at)
    .map((cell) => {
      const item = items[cell.at];
      const center = cellCenter(cell);
      const aspect = item.aspect ?? ASPECT_DEFAULT;
      return {
        cell,
        center,
        item,
        aspect,
        patch: {
          x: center.x - PATCH / 2,
          y: center.y - PATCH / 2,
          width: PATCH,
          height: PATCH,
        },
        art: fitBox(aspect),
      };
    });

  const links = placed
    .map((p) => {
      const still = placeSvg(shape(p.item.slug, 'still'), { ...p.art, className: 'art still' });

      return `    <a class="cell c-${cssKey(p.item.slug)}" href="/items/${esc(p.item.slug)}/" aria-label="${esc(p.item.title)}">
      <desc>${esc(p.item.desc)}</desc>
      <rect class="patch" x="${n(p.patch.x)}" y="${n(p.patch.y)}" width="${n(PATCH)}" height="${n(PATCH)}"/>
      ${frame(p.patch, still)}
    </a>`;
    })
    .join('\n');

  const tiles = TILES.flatMap((i) =>
    TILES.map((j) => {
      const dx = period[0].x * i + period[1].x * j;
      const dy = period[0].y * i + period[1].y * j;
      return i === 0 && j === 0
        ? `  <g id="period">\n${links}\n  </g>`
        : `<use href="#period" transform="translate(${n(dx)} ${n(dy)})" aria-hidden="true" tabindex="-1"/>`;
    }),
  ).join('\n');

  const stageItems = placed
    .filter((p) => p.item.motion)
    .map((p) => {
      const box = { x: -PATCH / 2, y: -PATCH / 2, width: PATCH, height: PATCH };
      const motion = placeSvg(shape(p.item.slug, 'motion'), { ...p.art, className: 'art motion' });
      return `    <g class="stage-item c-${cssKey(p.item.slug)}" data-item="${esc(p.item.slug)}">
      ${frame(box, motion)}
    </g>`;
    })
    .join('\n');

  const focused = focus ? placed.find((p) => p.item.slug === focus) : null;
  if (focus && !focused) throw new Error(`focus に指定された ${focus} が content にありません`);

  const style = `  .bg { fill: ${PALETTE.bg}; }
  .rule { fill: none; stroke: ${PALETTE.line}; stroke-width: ${GRID.rule}; }
  .patch { fill: ${PALETTE.bg}; }
  .art, .patch { transition: opacity ${FADE_MS}ms ${cssEasing()}; }
  .paper { transition: opacity ${ZOOM_MS}ms ${cssEasing()}; }
  .hover { fill: none; stroke: ${PALETTE.fill}; stroke-width: ${UI_LINE};
           opacity: 0; pointer-events: none; }
  .hover.on { opacity: 1; }
  :root:focus, a:focus, use:focus { outline: none; }
  :root.over { cursor: pointer; }
  .stage-item { display: none; }
  .back { opacity: 0; pointer-events: none; cursor: pointer;
          transition: opacity ${FADE_MS}ms ${cssEasing()}; }
  .back .face { fill: transparent; }
  .back .arrow { fill: none; stroke: ${PALETTE.line}; stroke-width: ${UI_LINE};
                 stroke-linecap: round; stroke-linejoin: round; }
  .back:hover .arrow { stroke: ${PALETTE.fill}; }
  :root { touch-action: none; cursor: grab;
          -webkit-user-select: none; user-select: none; }
  ::selection { background: transparent; }
  :root.grabbing { cursor: grabbing; }
  :root.focused { cursor: default; }`;

  const indexWidth = fitSpan(REFERENCE.w, REFERENCE.h);
  if (!focused && indexWidth > period[0].x) {
    const times = (indexWidth / period[0].x).toFixed(1);
    console.warn(
      `  note: 基準の画面幅が周期の ${times} 倍です。同じセルが画面内に繰り返し出ます` +
        `（アイテム ${items.length} 件 / 周期 ${cols}×${rows} = ${Math.round(period[0].x)}px）`,
    );
  }

  const fitRef = fitSpan(REFERENCE.w, REFERENCE.h);
  const focusWidthOf = (p) => {
    const room = STEP * 2 * (1 + BACK.inset);
    const wide = REFERENCE.w >= REFERENCE.h;
    const k = Math.min(
      containScale(REFERENCE.w, REFERENCE.h, p.art.width, p.art.height),
      (wide ? REFERENCE.w : REFERENCE.h) / ((wide ? p.art.width : p.art.height) + room)
    );
    return fitRef / k;
  };
  const home = placed[0];
  const center = focused ? focused.center : home.center;
  const span = focused ? focusWidthOf(focused) : indexWidth;
  const k = focused ? fitRef / span : 1;
  const planeTransform =
    (focused ? `scale(${n(k)}) ` : '') + `translate(${n(-center.x)} ${n(-center.y)})`;

  const backCell = (w, h) => {
    const wide = w >= h;
    const gap = STEP * k * (1 + BACK.inset);
    const sx = w / 2 - ((focused ? focused.art.width : 0) / 2) * k;
    const sy = h / 2 - ((focused ? focused.art.height : 0) / 2) * k;
    return { x: wide ? sx - gap : sx, y: wide ? sy : sy - gap };
  };
  const paperBox = (w, h) => ({
    x: center.x - w / 2 / k - STEP,
    y: center.y - h / 2 / k - STEP,
    width: w / k + STEP * 2,
    height: h / k + STEP * 2,
  });
  const pb = paperBox(REFERENCE.w * 2.5, REFERENCE.h * 2.5);
  const half = GRID.rule / 2;
  const paper = `  <defs>
    <pattern id="grid" width="${n(STEP)}" height="${n(STEP)}" patternUnits="userSpaceOnUse">
      <path class="rule" d="M0 ${n(half)}H${n(STEP)}M${n(half)} 0V${n(STEP)}" vector-effect="non-scaling-stroke"/>
    </pattern>
  </defs>
  <rect class="paper" x="${n(pb.x)}" y="${n(pb.y)}" width="${n(pb.width)}" height="${n(pb.height)}" fill="url(#grid)"/>`;

  const bp = backCell(REFERENCE.w, REFERENCE.h);
  const ax = STEP * BACK.padX;
  const ay = STEP * BACK.padY;
  const backButton = `<a class="back" href="/" aria-label="${esc(SITE)}" transform="translate(${n(bp.x)} ${n(bp.y)}) scale(${n(k)})">
  <rect class="face" x="0" y="0" width="${n(STEP)}" height="${n(STEP)}"/>
  <path class="arrow" vector-effect="non-scaling-stroke" d="M${n(STEP - ax)} ${n(ay)}L${n(ax)} ${n(STEP / 2)}L${n(STEP - ax)} ${n(STEP - ay)}"/>
</a>
`;

  const script = interactScript({
    aspect: ASPECT,
    zoomMs: ZOOM_MS,
    fadeMs: FADE_MS,
    easing: EASING,
    center: { x: Number(n(center.x)), y: Number(n(center.y)) },
    width: focused ? focusWidthOf(focused) : indexWidth,
    margin: DETAIL_MARGIN,
    mobileCell: MOBILE_CELL,
    paperDim: PAPER_DIM,
    indexWidth,
    focus: focused ? focused.item.slug : null,
    site: SITE,
    siteDesc: items[0].desc,
    labels: items.reduce((acc, item) => {
      acc[item.slug] = { title: item.title, desc: item.desc };
      return acc;
    }, {}),
    period: period.map((v) => ({ x: Number(n(v.x)), y: Number(n(v.y)) })),
    column: COLUMN,
    row: ROW,
    patch: PATCH,
    step: STEP,
    backInset: BACK.inset,
    origin: Number(n(cellCenter({ q: 0, r: 0 }).x)),
    cols,
    rows,
    items: placed.map((p) => ({
      slug: p.item.slug,
      key: cssKey(p.item.slug),
      q: p.cell.q,
      r: p.cell.r,
      artW: Number(n(p.art.width)),
      artH: Number(n(p.art.height)),
    })),
  });

  const itemCss = items
    .filter((item) => item.css)
    .map((item) => minifyCss(item.css, `content/${item.slug}/motion.css`))
    .join('\n');

  const itemScripts = items
    .filter((item) => item.script)
    .map((item) => `<script><![CDATA[${minifyJs(item.script, `content/${item.slug}/motion.js`)}]]></script>\n`)
    .join('');

  return page({
    title: focused ? `${focused.item.title} | ${SITE}` : SITE,
    desc: focused ? focused.item.desc : items[0].desc,
    style: minifyCss(style, 'plane.svg.mjs の style') + '\n' + itemCss,
    state: focused ? stateCss({ key: cssKey(focused.item.slug) }, FADE_MS, PAPER_DIM) : '',
    overlay: backButton,
    script: script + itemScripts,
    body: `<g id="plane" transform="${planeTransform}">
${paper}
${tiles}
  <rect id="hover" class="hover" x="${n(-PATCH / 2)}" y="${n(-PATCH / 2)}" width="${n(PATCH)}" height="${n(PATCH)}"/>
  <g id="stage" transform="translate(${n(center.x)} ${n(center.y)})">
${stageItems}
  </g>
</g>`,
  });
}
