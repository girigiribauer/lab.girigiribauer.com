import { minifyJs } from './minify.mjs';
import { stateCss } from './state.mjs';

export function interactScript(config) {
  const body = `
(function () {
  var cfg = ${JSON.stringify(config)};

  var stateCss = ${stateCss.toString()};

  var view = document.getElementById('view');
  var plane = document.getElementById('plane');
  var stage = document.getElementById('stage');
  var hover = document.getElementById('hover');
  var back = document.querySelector('.back');
  var paper = document.querySelector('.paper');
  var cellLinks = document.querySelectorAll('#period a');
  var backLinks = document.querySelectorAll('.back');
  var style = document.getElementById('state');
  if (!view || !plane || !style || !plane.getScreenCTM || !window.DOMPoint) return;

  var root = document.documentElement;

  var T1 = cfg.period[0];
  var T2 = cfg.period[1];

  var SLOP = 6;
  var WHEEL_LINE = 16;
  var GLIDE_TAU = 70;
  var GLIDE_MIN = 0.03;
  var GLIDE_MAX = 2.5;

  var center = { x: cfg.center.x, y: cfg.center.y };
  var focus = cfg.focus;

  function fit() {
    var f = Math.min(window.innerWidth, window.innerHeight * cfg.aspect);
    return f > 0 ? f : cfg.indexWidth;
  }

  function shrink() {
    if (!window.matchMedia || !window.screen || !screen.width) return 1;
    if (!matchMedia('(hover: none) and (pointer: coarse)').matches) return 1;
    if (window.innerWidth <= screen.width) return 1;
    return window.innerWidth / screen.width;
  }

  function indexSpan() {
    var k = shrink();
    return fit() / (k === 1 ? 1 : k * cfg.mobileCell);
  }

  function mod(a, b) {
    return ((a % b) + b) % b;
  }

  function itemAt(q, r) {
    for (var i = 0; i < cfg.items.length; i += 1) {
      if (cfg.items[i].q === q && cfg.items[i].r === r) return cfg.items[i];
    }
    return null;
  }

  function centerAt(q, r) {
    return { x: cfg.origin + cfg.column * q, y: cfg.origin + cfg.row * (r + q / 2) };
  }

  function cellOf(slug) {
    for (var i = 0; slug && i < cfg.items.length; i += 1) {
      var it = cfg.items[i];
      if (it.slug !== slug) continue;
      var c = centerAt(it.q, it.r);
      return { slug: it.slug, key: it.key, artW: it.artW, artH: it.artH, x: c.x, y: c.y };
    }
    return null;
  }

  var width = focus ? focusWidthOf(cellOf(cfg.focus)) : indexSpan();

  var drag = null;
  var moved = 0;
  var anim = null;
  var ring = null;
  var raf = 0;
  var vx = 0;
  var vy = 0;
  var vAt = 0;
  var gliding = false;
  var backTarget = null;

  function bezier(p) {
    var x1 = p[0], y1 = p[1], x2 = p[2], y2 = p[3];
    function at(a1, a2, t) {
      var u = 1 - t;
      return 3 * u * u * t * a1 + 3 * u * t * t * a2 + t * t * t;
    }
    function slope(a1, a2, t) {
      var u = 1 - t;
      return 3 * u * u * a1 + 6 * u * t * (a2 - a1) + 3 * t * t * (1 - a2);
    }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x;
      for (var i = 0; i < 8; i += 1) {
        var e = at(x1, x2, t) - x;
        if (Math.abs(e) < 1e-5) break;
        var d = slope(x1, x2, t);
        if (Math.abs(d) < 1e-6) break;
        t -= e / d;
      }
      if (!(t >= 0)) t = 0;
      if (t > 1) t = 1;
      return at(y1, y2, t);
    };
  }

  var ease = bezier(cfg.easing);

  function focusWidthOf(c) {
    var vw = window.innerWidth || cfg.margin * 10;
    var vh = window.innerHeight || cfg.margin * 10;
    var m = Math.min(cfg.margin, vw * 0.2, vh * 0.2);
    var k = Math.min((vw - m * 2) / c.artW, (vh - m * 2) / c.artH);
    var room = cfg.step * 2 * (1 + cfg.backInset);
    var wide = vw >= vh;
    k = Math.min(k, (wide ? vw : vh) / ((wide ? c.artW : c.artH) + room));
    return fit() / k;
  }

  function setReachable(nodes, on) {
    for (var i = 0; i < nodes.length; i += 1) {
      nodes[i].setAttribute('tabindex', on ? '0' : '-1');
      nodes[i].setAttribute('aria-hidden', on ? 'false' : 'true');
    }
  }

  function inSet(nodes, el) {
    for (var i = 0; i < nodes.length; i += 1) {
      if (nodes[i] === el || nodes[i].contains(el)) return true;
    }
    return false;
  }

  var hasFocusVisible = true;
  try {
    root.matches(':focus-visible');
  } catch (e) {
    hasFocusVisible = false;
  }

  var shownFocus = focus;

  function handOver(leaving, to) {
    var at = document.activeElement;
    if (!inSet(leaving, at)) return;
    var byKey = hasFocusVisible && at.matches(':focus-visible');
    at.blur();
    if (byKey && to) to.focus();
  }

  var docDesc = root.querySelector(':scope > desc');

  function applyLabels() {
    var label = focus && cfg.labels[focus];
    document.title = label ? label.title + ' | ' + cfg.site : cfg.site;
    if (docDesc) docDesc.textContent = label ? label.desc : cfg.siteDesc;
  }

  function applyStyle() {
    var cell = cellOf(focus);
    var came = !cell && shownFocus ? cellOf(shownFocus) : null;

    applyLabels();
    style.textContent = stateCss(cell, cfg.fadeMs, cfg.paperDim);
    root.classList.toggle('focused', !!cell);
    setReachable(backLinks, !!cell);
    setReachable(cellLinks, !cell);
    shownFocus = focus;

    handOver(
      cell ? cellLinks : backLinks,
      cell ? backLinks[0] : came && document.querySelector('#period a.c-' + came.key)
    );
  }

  function placeStage(x, y) {
    if (stage) stage.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
  }

  function apply() {
    var k = scale();
    plane.setAttribute(
      'transform',
      'scale(' + k + ') translate(' + -center.x + ' ' + -center.y + ')'
    );
    placeBack();
    placePaper();
  }

  function placePaper() {
    if (!paper) return;
    var k = scale();
    var pw = (window.innerWidth || cfg.indexWidth) / k + cfg.step * 2;
    var ph = (window.innerHeight || cfg.indexWidth) / k + cfg.step * 2;
    paper.setAttribute('x', center.x - pw / 2);
    paper.setAttribute('y', center.y - ph / 2);
    paper.setAttribute('width', pw);
    paper.setAttribute('height', ph);
  }

  function placeBack() {
    if (!back) return;
    var art = cellOf(focus);
    if (!art) return;
    var k = backTarget ? fit() / backTarget.w : scale();
    var w = window.innerWidth || cfg.indexWidth;
    var h = window.innerHeight || cfg.indexWidth;
    var wide = w >= h;
    var gap = cfg.step * k * (1 + cfg.backInset);
    var sx = w / 2 - (art.artW / 2) * k;
    var sy = h / 2 - (art.artH / 2) * k;
    back.setAttribute(
      'transform',
      'translate(' + (wide ? sx - gap : sx) + ' ' + (wide ? sy : sy - gap) +
        ') scale(' + k + ')'
    );
  }

  function reduce(x, y) {
    var m = Math.round(x / T1.x);
    var y1 = y - m * T1.y;
    var n = Math.round(y1 / T2.y);
    return { x: x - m * T1.x, y: y1 - n * T2.y };
  }

  function wrap() {
    var d = reduce(center.x - cfg.center.x, center.y - cfg.center.y);
    center.x = cfg.center.x + d.x;
    center.y = cfg.center.y + d.y;
  }

  function scale() {
    return fit() / width;
  }

  function planePoint(ev) {
    var ctm = plane.getScreenCTM();
    if (!ctm) return null;
    return new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse());
  }

  function hitTest(p) {
    var q = Math.round((p.x - cfg.origin) / cfg.column);
    var r = Math.round((p.y - cfg.origin) / cfg.row - q / 2);
    var it = itemAt(mod(q, cfg.cols), mod(r, cfg.rows));
    var c = centerAt(q, r);

    var half = cfg.patch / 2;
    if (it && (Math.abs(p.x - c.x) > half || Math.abs(p.y - c.y) > half)) it = null;

    return {
      slug: it ? it.slug : null,
      artW: it ? it.artW : null,
      artH: it ? it.artH : null,
      x: c.x,
      y: c.y
    };
  }

  function markHover(ev) {
    if (!hover) return;
    var hit = null;
    if (!focus && !anim && !(drag && drag.pan) && ev && ev.pointerType === 'mouse') {
      var p = planePoint(ev);
      if (p) hit = hitTest(p);
    }
    var at = hit && hit.slug ? hit : null;
    root.classList.toggle('over', !!at);

    if (!at && !focus && !anim) at = ring;

    if (at) {
      hover.setAttribute('transform', 'translate(' + at.x + ' ' + at.y + ')');
      hover.classList.add('on');
    } else {
      hover.classList.remove('on');
    }
  }

  function clearHover() {
    root.classList.remove('over');
    markHover();
  }

  root.addEventListener('focusin', function (ev) {
    if (ev.target.closest && ev.target.closest('[aria-hidden="true"]')) {
      ev.target.blur();
      return;
    }

    var link = ev.target.closest ? ev.target.closest('#period a') : null;
    var box = link && link.getBoundingClientRect();
    var p = box && (box.width || box.height)
      ? planePoint({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 })
      : null;
    var hit = p && hitTest(p);
    ring = hit && hit.slug ? hit : null;
    markHover();
  });

  root.addEventListener('focusout', function () {
    ring = null;
    markHover();
  });

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = 0;
    if (anim) anim(now);
    if (anim) kick();
  }

  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');

  function zoomTo(tx, ty, tw) {
    if (calm && calm.matches) {
      anim = null;
      center.x = tx;
      center.y = ty;
      width = tw;
      wrap();
      apply();
      return;
    }

    var from = { x: center.x, y: center.y, w: width };
    var start = 0;
    backTarget = focus
      ? { x: tx, y: ty, w: tw }
      : { x: center.x, y: center.y, w: width };
    anim = function (now) {
      if (!start) start = now;
      var t = Math.min(1, (now - start) / cfg.zoomMs);
      var e = ease(t);
      center.x = from.x + (tx - from.x) * e;
      center.y = from.y + (ty - from.y) * e;
      width = from.w + (tw - from.w) * e;
      apply();
      if (t >= 1) {
        anim = null;
        backTarget = null;
        wrap();
        apply();
      }
    };
    kick();
  }

  function into(hit) {
    focus = hit.slug;
    clearHover();
    placeStage(hit.x, hit.y);
    applyStyle();
    zoomTo(hit.x, hit.y, focusWidthOf(hit));
    history.pushState({ focus: focus }, '', '/items/' + hit.slug + '/');
  }

  function out() {
    focus = null;
    applyStyle();
    zoomTo(center.x, center.y, indexSpan());
    history.pushState({ focus: null }, '', '/');
  }

  function glide() {
    if (calm && calm.matches) return;
    var speed = Math.hypot(vx, vy);
    if (speed < GLIDE_MIN) return;
    if (speed > GLIDE_MAX) {
      vx = (vx / speed) * GLIDE_MAX;
      vy = (vy / speed) * GLIDE_MAX;
    }

    var last = 0;
    gliding = true;
    anim = function (now) {
      if (!last) last = now;
      var dt = Math.min(now - last, 64);
      last = now;
      center.x += vx * dt;
      center.y += vy * dt;
      var decay = Math.exp(-dt / GLIDE_TAU);
      vx *= decay;
      vy *= decay;
      wrap();
      apply();
      if (Math.hypot(vx, vy) < GLIDE_MIN) {
        anim = null;
        gliding = false;
      }
    };
    kick();
  }

  root.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0) return;
    moved = 0;
    if (gliding) {
      anim = null;
      gliding = false;
    }
    vx = vy = 0;
    vAt = 0;
    drag = { x: ev.clientX, y: ev.clientY, pan: !focus };

    if (!(ev.target.closest && ev.target.closest('#stage a[href]'))) {
      try {
        root.setPointerCapture(ev.pointerId);
      } catch (e) {
      }
    }
    if (drag.pan) root.classList.add('grabbing');
  });

  window.addEventListener('pointerup', function () {
    var panned = drag && drag.pan;
    drag = null;
    root.classList.remove('grabbing');
    if (panned) glide();
  });

  root.addEventListener('dragstart', function (ev) {
    ev.preventDefault();
  });

  root.addEventListener('selectstart', function (ev) {
    ev.preventDefault();
  });

  window.addEventListener('pointermove', function (ev) {
    markHover(ev);

    if (drag) {
      var dx = ev.clientX - drag.x;
      var dy = ev.clientY - drag.y;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (drag.pan) {
        var s = scale();
        center.x -= dx / s;
        center.y -= dy / s;
        var dt = vAt ? Math.min(Math.max(ev.timeStamp - vAt, 1), 64) : 16;
        vAt = ev.timeStamp;
        vx = vx * 0.6 + (-dx / s / dt) * 0.4;
        vy = vy * 0.6 + (-dy / s / dt) * 0.4;
        wrap();
        apply();
        clearHover();
      }
      return;
    }
  });

  window.addEventListener(
    'wheel',
    function (ev) {
      if (ev.ctrlKey) return;
      if (focus || anim) return;

      ev.preventDefault();
      var step = ev.deltaMode === 1 ? WHEEL_LINE : ev.deltaMode === 2 ? window.innerHeight : 1;
      var dx = ev.deltaX * step;
      var dy = ev.deltaY * step;
      if (ev.shiftKey && !ev.deltaX) {
        dx = dy;
        dy = 0;
      }

      var s = scale();
      center.x += dx / s;
      center.y += dy / s;
      wrap();
      apply();

      markHover({ clientX: ev.clientX, clientY: ev.clientY, pointerType: 'mouse' });
    },
    { passive: false },
  );

  document.addEventListener('pointerleave', function () {
    clearHover();
  });

  root.addEventListener('click', function (ev) {
    if (moved > SLOP) {
      ev.preventDefault();
      return;
    }

    if (ev.target.closest && ev.target.closest('.back')) {
      ev.preventDefault();
      out();
      return;
    }

    if (ev.target.closest && ev.target.closest('#stage a[href]')) return;

    ev.preventDefault();

    if (focus) {
      var c = cellOf(focus);
      var q = planePoint(ev);
      if (
        q && c && c.artW &&
        Math.abs(q.x - center.x) <= c.artW / 2 &&
        Math.abs(q.y - center.y) <= c.artH / 2
      ) {
        return;
      }
      out();
      return;
    }

    var p = planePoint(ev);
    if (!p) return;
    var hit = hitTest(p);
    if (hit && hit.slug) into(hit);
  });

  window.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (focus) out();
      return;
    }
    if (ev.key !== 'Enter' && ev.key !== ' ') return;

    var el = document.activeElement;
    var link = el && el.closest ? el.closest('a') : null;
    if (!link) return;

    var box = link.getBoundingClientRect();
    if (!box.width && !box.height) return;

    ev.preventDefault();
    moved = 0;
    link.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: box.left + box.width / 2,
        clientY: box.top + box.height / 2
      })
    );
  });

  window.addEventListener('popstate', function () {
    var m = location.pathname.match(/^\\/items\\/([^/]+)/);
    if (!m) {
      focus = null;
      applyStyle();
      zoomTo(center.x, center.y, indexSpan());
      return;
    }
    var c = cellOf(m[1]);
    if (!c) return;
    var d = reduce(center.x - c.x, center.y - c.y);
    focus = c.slug;
    placeStage(center.x - d.x, center.y - d.y);
    applyStyle();
    zoomTo(center.x - d.x, center.y - d.y, focusWidthOf(c));
  });

  window.addEventListener('resize', function () {
    if (anim) return;
    if (focus) {
      var c = cellOf(focus);
      if (c) width = focusWidthOf(c);
    } else {
      width = indexSpan();
    }
    apply();
  });

  applyStyle();
  apply();
})();
`;

  return `<script><![CDATA[${minifyJs(body, 'interact.mjs')}]]></script>\n`;
}
