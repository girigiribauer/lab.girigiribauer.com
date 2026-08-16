(function (root) {
  if (!root || !window.DOMPoint) return;

  var MODES = ['none', 'blur', 'smear'];
  var SIZE = 1000;
  var FLOOR = 860;
  var SLOP = 8;

  var field = root.querySelector('[data-field]');
  var mover = root.querySelector('[data-mover]');
  var ball = root.querySelector('[data-ball]');
  var trail = root.querySelector('[data-trail]');
  var soft = root.querySelector('[data-blur]');
  var filter = root.querySelector('[data-blur-filter]');
  if (!field || !mover || !ball || !trail || !soft || !filter) return;

  var blurUrl = 'url(#' + filter.getAttribute('id') + ')';

  var R = parseFloat(ball.getAttribute('r')) || 60;
  var mode = 'none';

  var start = (mover.getAttribute('transform') || '').match(/translate\(\s*([-\d.]+)[\s,]+([-\d.]+)/);
  var px = start ? parseFloat(start[1]) : SIZE / 2;
  var py = start ? parseFloat(start[2]) : SIZE / 2;

  function capsule(L) {
    var r2 = R * (1 - 0.65 * Math.min(1, L / (R * 2.5)));
    return 'M0 ' + -R +
      'A' + R + ' ' + R + ' 0 0 1 0 ' + R +
      'L' + (-L).toFixed(1) + ' ' + r2.toFixed(1) +
      'A' + r2.toFixed(1) + ' ' + r2.toFixed(1) + ' 0 0 1 ' + (-L).toFixed(1) + ' ' + (-r2).toFixed(1) +
      'Z';
  }

  function draw(cx, cy, dx, dy) {
    var L = Math.hypot(dx, dy);
    var deg = L > 0.01 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
    mover.setAttribute(
      'transform',
      'translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ') rotate(' + deg.toFixed(1) + ')',
    );

    if (mode === 'blur') {
      trail.setAttribute('d', '');
      ball.removeAttribute('display');
      ball.setAttribute('cx', (-L / 2).toFixed(1));
      ball.setAttribute('filter', blurUrl);
      soft.setAttribute('stdDeviation', (L / 3.5).toFixed(2) + ' 0');
      return;
    }

    ball.setAttribute('cx', '0');
    ball.removeAttribute('filter');
    if (mode === 'smear') {
      ball.setAttribute('display', 'none');
      trail.setAttribute('d', capsule(L));
    } else {
      ball.removeAttribute('display');
      trail.setAttribute('d', '');
    }
  }

  var from = { x: px, y: py };
  var to = { x: px, y: py };
  var t0 = 0;
  var dur = 0;
  var raf = 0;

  var EASE = [0.09, 1.14, 0.48, 1.19];

  function bez(a, b, t) {
    return 3 * (1 - t) * t * ((1 - t) * a + t * b) + t * t * t;
  }

  function ease(u) {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    var lo = 0;
    var hi = 1;
    var t = u;
    for (var i = 0; i < 24; i += 1) {
      var x = bez(EASE[0], EASE[2], t);
      if (Math.abs(x - u) < 1e-5) break;
      if (x < u) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return bez(EASE[1], EASE[3], t);
  }

  function frame(now) {
    var u = dur > 0 ? Math.min(1, (now - t0) / dur) : 1;
    var e = ease(u);
    var nx = from.x + (to.x - from.x) * e;
    var ny = from.y + (to.y - from.y) * e;
    draw(nx, ny, nx - px, ny - py);
    px = nx;
    py = ny;
    if (u < 1) {
      raf = requestAnimationFrame(frame);
      return;
    }
    raf = 0;
    draw(nx, ny, 0, 0);
  }

  function moveTo(tx, ty) {
    var edge = R + 8;
    from.x = px;
    from.y = py;
    to.x = Math.min(SIZE - edge, Math.max(edge, tx));
    to.y = Math.min(FLOOR, Math.max(edge, ty));
    var d = Math.hypot(to.x - from.x, to.y - from.y);
    dur = d < 1 ? 0 : 40 + 11 * Math.sqrt(d);
    t0 = performance.now();
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  var opts = [];
  for (var i = 0; i < MODES.length; i += 1) {
    var el = root.querySelector('[data-opt="' + MODES[i] + '"]');
    if (el) opts.push({ name: MODES[i], el: el });
  }

  function select(name, replay) {
    mode = name;
    for (var k = 0; k < opts.length; k += 1) {
      opts[k].el.setAttribute('opacity', opts[k].name === name ? '1' : '0.3');
    }
    if (replay) moveTo(SIZE / 2, 470);
    else draw(px, py, 0, 0);
  }

  var boxes = null;
  function menuHit(p) {
    if (!boxes) {
      var got = [];
      for (var j = 0; j < opts.length; j += 1) {
        var b;
        try {
          b = opts[j].el.getBBox();
        } catch (err) {
          return null;
        }
        if (!b || !b.width) return null;
        got.push({ name: opts[j].name, box: b });
      }
      boxes = got;
    }
    var pad = 20;
    var best = null;
    var near = Infinity;
    for (var m = 0; m < boxes.length; m += 1) {
      var r = boxes[m].box;
      if (
        p.x >= r.x - pad && p.x <= r.x + r.width + pad &&
        p.y >= r.y - pad && p.y <= r.y + r.height + pad
      ) {
        var dx = p.x - (r.x + r.width / 2);
        var dy = p.y - (r.y + r.height / 2);
        if (dx * dx + dy * dy < near) {
          near = dx * dx + dy * dy;
          best = boxes[m].name;
        }
      }
    }
    return best;
  }

  function localPoint(cx, cy) {
    var box = field.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    if (cx < box.left || cx > box.right || cy < box.top || cy > box.bottom) return null;
    var ctm = field.getScreenCTM();
    return ctm ? new DOMPoint(cx, cy).matrixTransform(ctm.inverse()) : null;
  }

  var down = null;
  window.addEventListener('pointerdown', function (ev) {
    down = ev.isPrimary === false ? null : { x: ev.clientX, y: ev.clientY };
  });

  window.addEventListener('pointerup', function (ev) {
    var start = down;
    down = null;
    if (!start || Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > SLOP) return;
    var p = localPoint(ev.clientX, ev.clientY);
    if (!p) return;
    var hit = menuHit(p);
    if (hit) {
      select(hit, true);
      return;
    }
    moveTo(p.x, p.y);
  });

  select(mode);
})(document.querySelector('[data-item="zanzou"]'));
