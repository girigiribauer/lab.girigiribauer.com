
export const SITE = 'ばうあーらぼ';

export const HOST = 'lab.girigiribauer.com';

export const COVER = 'introduction';

export const UI_LINE = 2;

export const PALETTE = {
  bg: '#000000',
  line: '#454545',
  fill: '#d0d0d0',
};

export const ASPECT = 16 / 10;

export const ZOOM_MS = 500;

export const FADE_MS = 220;

export const EASING = [0.45, 0, 0.35, 1];

export const ANALYTICS = {
  origin: 'https://analytics.girigiribauer.com',
  websiteId: 'c230e10b-3b1d-4c80-827c-b88f1af1b2db',
};

export const cssEasing = () => `cubic-bezier(${EASING.join(', ')})`;

const XML_PROLOG = /^\s*(?:<\?xml[\s\S]*?\?>\s*|<!DOCTYPE[\s\S]*?>\s*)*/;

export function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function cssKey(slug) {
  return slug.replace(/[^a-zA-Z0-9_-]/g, '-');
}

export function n(value) {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function page({ title, desc, style, state = '', body, overlay = '', script = '' }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="ja" width="100%" height="100%">
<title>${esc(title)}</title>
<desc>${esc(desc)}</desc>
<style><![CDATA[${style}]]></style>
<style id="state"><![CDATA[
${state}
]]></style>
<rect class="bg" x="0" y="0" width="100%" height="100%"/>
<svg id="view" x="0" y="0" width="100%" height="100%">
<svg x="50%" y="50%" overflow="visible">
${body}
</svg>
</svg>
${overlay}${script}${analyticsTag()}</svg>
`;
}

function analyticsTag() {
  const { origin, websiteId } = ANALYTICS;
  return `<script href="${origin}/script.js" data-website-id="${websiteId}" data-host-url="${origin}" data-domains="${HOST}"/>\n`;
}

function findRootSvgTag(source) {
  const start = source.indexOf('<svg');
  if (start === -1) throw new Error('ルート <svg> が見つかりません');

  let quote = null;
  for (let i = start + 4; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '>') {
      return { start, end: i, selfClosing: source[i - 1] === '/' };
    }
  }
  throw new Error('ルート <svg> の開きタグが閉じていません');
}

const ATTR = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;

function parseAttrs(inner) {
  const attrs = new Map();
  for (const match of inner.matchAll(ATTR)) {
    attrs.set(match[1], match[2] ?? match[3] ?? '');
  }
  return attrs;
}

function serializeAttrs(attrs) {
  return [...attrs].map(([key, value]) => `${key}="${esc(value)}"`).join(' ');
}

export function placeSvg(source, { x, y, width, height, className, fit, title, desc }) {
  const body = source.replace(XML_PROLOG, '');
  const tag = findRootSvgTag(body);
  if (tag.selfClosing) throw new Error('中身のない <svg> は配置できません');

  const attrs = parseAttrs(body.slice(tag.start + 4, tag.end));

  if (!attrs.has('viewBox') && attrs.has('width') && attrs.has('height')) {
    attrs.set('viewBox', `0 0 ${parseFloat(attrs.get('width'))} ${parseFloat(attrs.get('height'))}`);
  }

  attrs.set('x', n(x));
  attrs.set('y', n(y));
  attrs.set('width', n(width));
  attrs.set('height', n(height));
  if (fit) attrs.set('preserveAspectRatio', fit);
  if (className) attrs.set('class', className);

  const labels = [
    title ? `<title>${esc(title)}</title>` : null,
    desc ? `<desc>${esc(desc)}</desc>` : null,
  ].filter(Boolean);

  return `<svg ${serializeAttrs(attrs)}>${labels.join('')}${body.slice(tag.end + 1)}`;
}

export function dummyShape() {
  return `<svg viewBox="0 0 1600 900" xmlns="http://www.w3.org/2000/svg">
<rect x="0" y="0" width="1600" height="900" fill="${PALETTE.fill}"/>
</svg>`;
}

export const GRID = { cell: 24, rule: 1 };

export const SPAN = 6;

export const STEP = GRID.cell + GRID.rule;

export const PATCH = GRID.cell * SPAN + GRID.rule * (SPAN - 1);

export const COLUMN = STEP * (SPAN + 1);
export const ROW = STEP * SPAN * 2;

export const BACK = { inset: 1, padX: 1 / 3, padY: 1 / 4 };

export const PAPER_DIM = 0.7;

export const MOBILE_CELL = 0.8;

export const PERIOD_MIN = 1800;

export const domainCols = () => Math.ceil(PERIOD_MIN / COLUMN);
export const domainRows = () => Math.ceil(PERIOD_MIN / ROW);

function packCells(cells, count, cols, rows) {
  const mid = cells.find((c) => c.q === Math.floor(cols / 2) && c.r === Math.floor(rows / 2));
  const origin = cellCenter(mid || cells[0]);

  return cells
    .map((cell) => {
      const p = cellCenter(cell);
      return { cell, d: Math.hypot(p.x - origin.x, p.y - origin.y), x: p.x, y: p.y };
    })
    .sort((a, b) => a.d - b.d || b.y - a.y || a.x - b.x)
    .slice(0, count)
    .map((e) => e.cell);
}

export function gridDomain(count) {
  const cols = Math.max(1, domainCols());
  const rows = Math.max(1, domainRows());

  const cells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let q = 0; q < cols; q += 1) {
      cells.push({ q, r, at: null });
    }
  }

  packCells(cells, count, cols, rows).forEach((cell, i) => {
    cell.at = i;
  });
  return { cols, rows, cells };
}

export function periodVectors(cols, rows) {
  return [
    { x: COLUMN * cols, y: ROW * (cols / 2) },
    { x: 0, y: ROW * rows },
  ];
}

export function cellCenter({ q, r }) {
  const offset = GRID.rule + PATCH / 2;
  return { x: offset + COLUMN * q, y: offset + ROW * (r + q / 2) };
}

export const REFERENCE = { w: 1440, h: 900 };

export const DETAIL_MARGIN = 100;

export const containScale = (vw, vh, artW, artH, margin = DETAIL_MARGIN) =>
  Math.min((vw - margin * 2) / artW, (vh - margin * 2) / artH);

export const fitSpan = (w, h) => Math.min(w, h * ASPECT);
