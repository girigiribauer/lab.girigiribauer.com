import {
  BACK,
  DETAIL_MARGIN,
  GRID,
  PALETTE,
  PAPER_DIM,
  PATCH,
  REFERENCE,
  SITE,
  STEP,
  UI_LINE,
  containScale,
  esc,
  n,
  page,
} from '../compose.mjs';
import { flatten } from '../flatten.mjs';
import { minifyCss, minifyJs } from '../minify.mjs';

const ART = 1000;

const SHRINK = PATCH / ART;

const u = (value) => value * SHRINK;

const GRAIN = 6;

const REACH = u(110);

const CORE = u(10);

const FUNNEL = 6;

const FAR = u(420);

const HALO = u(20);

const EASE = 0.2;

const DRAG = 0.35;

const SCALE = containScale(REFERENCE.w, REFERENCE.h, PATCH, PATCH);

const NUDGE = GRID.rule / 2;

const TITLE = `404 | ${SITE}`;

const DESC = 'そのページはありません';

const round = (value) => String(Math.round(value * 100) / 100);

function outline(art) {
  const source = art.match(/ d="([^"]+)"/);
  if (!source) throw new Error('src/notfound.svg: <path d="..."> が見つかりません');

  return flatten(source[1], GRAIN)
    .map(
      (loop) =>
        'M' +
        loop.map(([x, y]) => `${round(u(x - ART / 2))} ${round(u(y - ART / 2))}`).join('L') +
        'Z',
    )
    .join('');
}

const script = `(function () {
  var plane = document.querySelector('[data-plane]');
  if (!plane) return;

  var back = document.querySelector('.back');
  var inv = null;

  var ART = ${n(PATCH)};
  var MARGIN = ${n(DETAIL_MARGIN)};
  var STEP = ${n(STEP)};
  var INSET = ${n(BACK.inset)};
  var PHASE = ${n(NUDGE)};

  function scale() {
    var vw = window.innerWidth || ${n(REFERENCE.w)};
    var vh = window.innerHeight || ${n(REFERENCE.h)};
    var m = Math.min(MARGIN, vw * 0.2, vh * 0.2);
    return Math.min((vw - m * 2) / ART, (vh - m * 2) / ART);
  }

  function layout() {
    var k = scale();
    plane.setAttribute('transform', 'scale(' + k + ')');
    inv = null;
    if (!back) return;

    var w = window.innerWidth || ${n(REFERENCE.w)};
    var h = window.innerHeight || ${n(REFERENCE.h)};
    var wide = w >= h;
    var mx = Math.ceil((PHASE - w / 2 / k) / STEP) + (wide ? INSET : 0);
    var my = Math.ceil((PHASE - h / 2 / k) / STEP) + (wide ? 0 : INSET);
    back.setAttribute(
      'transform',
      'translate(' + (w / 2 + (mx * STEP - PHASE) * k) + ' ' +
        (h / 2 + (my * STEP - PHASE) * k) + ') scale(' + k + ')'
    );
  }

  layout();
  window.addEventListener('resize', layout);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var field = document.querySelector('[data-art]');
  var well = document.querySelector('[data-well]');
  var hole = document.querySelector('[data-hole]');
  if (!field || !well || !hole) return;

  var REACH = ${n(REACH)};
  var CORE = ${n(CORE)};
  var FUNNEL = ${n(FUNNEL)};
  var FAR = ${n(FAR)};
  var HALO = ${n(HALO)};
  var EASE = ${n(EASE)};
  var DRAG = ${n(DRAG)};
  var HALF = ${n(PATCH / 2)};

  var still = well.getAttribute('d');
  var loops = still.split('M').slice(1).map(function (chunk) {
    return chunk.replace(/Z/g, '').split(/[ L]+/).filter(function (bit) {
      return bit.length > 0;
    }).map(Number);
  });

  var aimX = 0;
  var aimY = 0;
  var atX = 0;
  var atY = 0;
  var force = 0;
  var want = 0;
  var raf = 0;

  function shape() {
    var out = '';
    for (var i = 0; i < loops.length; i += 1) {
      var pts = loops[i];
      out += 'M';
      for (var j = 0; j < pts.length; j += 2) {
        var x = pts[j];
        var y = pts[j + 1];
        var dx = x - atX;
        var dy = y - atY;
        var gap = Math.sqrt(dx * dx + dy * dy);
        if (gap < FAR && gap > 0.001) {
          var goal = gap;
          if (gap < REACH) goal = CORE + (REACH - CORE) * Math.pow(gap / REACH, FUNNEL);
          var edge = 1 - gap / FAR;
          goal -= HALO * edge * edge;
          if (goal < CORE) goal = CORE;
          var next = gap + (goal - gap) * force;
          x = atX + (dx / gap) * next;
          y = atY + (dy / gap) * next;
        }
        out += (j ? 'L' : '') + Math.round(x * 100) / 100 + ' ' + Math.round(y * 100) / 100;
      }
      out += 'Z';
    }
    return out;
  }

  function tick() {
    force += (want - force) * EASE;
    atX += (aimX - atX) * DRAG;
    atY += (aimY - atY) * DRAG;

    if (want === 0 && force < 0.003) {
      force = 0;
      well.setAttribute('d', still);
      hole.setAttribute('r', 0);
      raf = 0;
      return;
    }

    well.setAttribute('d', shape());
    hole.setAttribute('cx', atX);
    hole.setAttribute('cy', atY);
    hole.setAttribute('r', CORE * force);
    raf = requestAnimationFrame(tick);
  }

  function aim(ev) {
    if (!inv) {
      var ctm = field.getScreenCTM();
      if (!ctm) return;
      inv = ctm.inverse();
    }
    var p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(inv);
    var inside = Math.abs(p.x) <= HALF && Math.abs(p.y) <= HALF;

    want = inside ? 1 : 0;
    if (inside) {
      aimX = p.x;
      aimY = p.y;
      if (!force) {
        atX = p.x;
        atY = p.y;
      }
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function release() {
    want = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  window.addEventListener('pointermove', aim, { passive: true });
  window.addEventListener('pointerdown', aim, { passive: true });
  window.addEventListener('pointerup', release, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('pointerleave', release, { passive: true });
})();`;

export function notFoundTemplate({ art }) {
  const half = GRID.rule / 2;
  const box = { x: -PATCH / 2, y: -PATCH / 2, width: PATCH, height: PATCH };
  const paper = {
    x: -REFERENCE.w * 1.5,
    y: -REFERENCE.h * 1.5,
    width: REFERENCE.w * 3,
    height: REFERENCE.h * 3,
  };
  const ink = (art.match(/fill="(#[0-9A-Fa-f]{3,8})"/) ?? [null, PALETTE.fill])[1];

  const style = `  .bg { fill: ${PALETTE.bg}; }
  .rule { fill: none; stroke: ${PALETTE.line}; stroke-width: ${GRID.rule}; }
  .paper { opacity: ${PAPER_DIM}; }
  .plate { fill: ${PALETTE.bg}; }
  .art { fill: ${ink}; }
  .hole { fill: ${PALETTE.bg}; }
  .back .face { fill: transparent; }
  .back .arrow { fill: none; stroke: ${PALETTE.line}; stroke-width: ${UI_LINE};
                 stroke-linecap: round; stroke-linejoin: round; }
  .back:hover .arrow { stroke: ${PALETTE.fill}; }
  a { cursor: pointer; }
  a:focus { outline: none; }
  :root { touch-action: none; -webkit-user-select: none; user-select: none; }
  ::selection { background: transparent; }`;

  const defs = `  <defs>
    <pattern id="grid" width="${n(STEP)}" height="${n(STEP)}" patternUnits="userSpaceOnUse" patternTransform="translate(${n(-NUDGE)} ${n(-NUDGE)})">
      <path class="rule" d="M0 ${n(half)}H${n(STEP)}M${n(half)} 0V${n(STEP)}" vector-effect="non-scaling-stroke"/>
    </pattern>
  </defs>`;

  const k = SCALE;
  const wide = REFERENCE.w >= REFERENCE.h;
  const mx = Math.ceil((NUDGE - REFERENCE.w / 2 / k) / STEP) + (wide ? BACK.inset : 0);
  const my = Math.ceil((NUDGE - REFERENCE.h / 2 / k) / STEP) + (wide ? 0 : BACK.inset);
  const ax = STEP * BACK.padX;
  const ay = STEP * BACK.padY;
  const backButton = `<a class="back" href="/" aria-label="${esc(SITE)}" transform="translate(${n(REFERENCE.w / 2 + (mx * STEP - NUDGE) * k)} ${n(REFERENCE.h / 2 + (my * STEP - NUDGE) * k)}) scale(${n(k)})">
  <rect class="face" x="0" y="0" width="${n(STEP)}" height="${n(STEP)}"/>
  <path class="arrow" vector-effect="non-scaling-stroke" d="M${n(STEP - ax)} ${n(ay)}L${n(ax)} ${n(STEP / 2)}L${n(STEP - ax)} ${n(STEP - ay)}"/>
</a>
`;

  return page({
    title: TITLE,
    desc: DESC,
    overlay: backButton,
    style: minifyCss(style, 'notfound.svg.mjs の style'),
    script: `<script><![CDATA[${minifyJs(script, 'notfound.svg.mjs の script')}]]></script>\n`,
    body: `<g data-plane="" transform="scale(${n(SCALE)})">
${defs}
  <a href="/" aria-label="${esc(SITE)}">
    <rect class="paper" x="${n(paper.x)}" y="${n(paper.y)}" width="${n(paper.width)}" height="${n(paper.height)}" fill="url(#grid)"/>
  </a>
  <g data-art="">
    <rect class="plate" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}"/>
    <path class="art" data-well="" fill-rule="evenodd" d="${outline(art)}"/>
    <circle class="hole" data-hole="" cx="0" cy="0" r="0"/>
  </g>
</g>`,
  });
}
