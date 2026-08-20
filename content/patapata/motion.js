(function (root) {
  var DUR = 120;
  var FROM = 0.25;
  var STEP = 0.35;
  var EASE = 'ease-in-out';
  var FULL = 1000;
  var DEAL = 3;
  var BACK_FROM = 1.2;
  var BACK_MS = 140;
  var BACK_EASE = 'cubic-bezier(0.16, 1, 0.25, 2.2)';
  var SPINS = 2;
  var SPIN_MS = 520;
  var SPIN_STEPS = 36;

  if (!root || !window.DOMPoint) return;

  var board = root.querySelector('[data-board]');
  var nodes = root.querySelectorAll('[data-cell]');
  if (!board || !nodes.length) return;

  var cells = [];
  for (var i = 0; i < nodes.length; i += 1) {
    var at = nodes[i].getAttribute('data-at').split(' ');
    var cell = { node: nodes[i], x: parseFloat(at[0]), y: parseFloat(at[1]), near: [], anim: null };
    nodes[i].style.transformOrigin = cell.x + 'px ' + cell.y + 'px';
    cells.push(cell);
  }

  function gap(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  var unit = Infinity;
  for (i = 0; i < cells.length; i += 1) {
    for (var j = i + 1; j < cells.length; j += 1) unit = Math.min(unit, gap(cells[i], cells[j]));
  }
  if (!isFinite(unit) || unit <= 0) return;

  for (i = 0; i < cells.length; i += 1) {
    for (j = i + 1; j < cells.length; j += 1) {
      if (gap(cells[i], cells[j]) > unit * 1.15) continue;
      cells[i].near.push(cells[j]);
      cells[j].near.push(cells[i]);
    }
  }

  var reach = unit / Math.sqrt(3);

  var knobNode = root.querySelector('[data-reset]');
  var knob = null;
  if (knobNode) {
    var kat = knobNode.getAttribute('data-at').split(' ');
    knob = { node: knobNode, x: parseFloat(kat[0]), y: parseFloat(kat[1]), anim: null };
    knobNode.style.transformOrigin = knob.x + 'px ' + knob.y + 'px';
  }

  var star = root.querySelector('[data-star]');
  if (star) {
    var sat = star.getAttribute('data-at').split(' ');
    star.style.transformOrigin = sat[0] + 'px ' + sat[1] + 'px';
  }

  function spin() {
    if (calm() || !star.animate) return;
    var frames = [];
    for (var k = 0; k <= SPIN_STEPS; k += 1) {
      var t = k / SPIN_STEPS;
      var eased = 1 - Math.pow(1 - t, 3);
      frames.push({ transform: 'scaleX(' + Math.cos(2 * Math.PI * SPINS * eased).toFixed(4) + ')' });
    }
    star.animate(frames, { duration: SPIN_MS, easing: 'linear' });
  }

  function tally() {
    if (!star) return;
    var even = true;
    var first = cells[0].node.hasAttribute('data-on');
    for (var k = 1; k < cells.length; k += 1) {
      if (cells[k].node.hasAttribute('data-on') === first) continue;
      even = false;
      break;
    }

    if (!even) {
      board.removeAttribute('data-clear');
      return;
    }
    if (board.hasAttribute('data-clear')) return;
    board.setAttribute('data-clear', '');
    spin();
  }

  function calm() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function open(target, angle) {
    if (calm() || !target.node.animate) return;
    var axis = 'rotate(' + angle.toFixed(2) + 'deg) scaleX(';
    var back = ') rotate(' + (-angle).toFixed(2) + 'deg)';
    if (target.anim) target.anim.cancel();
    target.anim = target.node.animate(
      [{ transform: axis + FROM + back }, { transform: axis + '1' + back }],
      { duration: DUR, easing: EASE },
    );
  }

  function flip(cell) {
    if (cell.node.hasAttribute('data-on')) cell.node.removeAttribute('data-on');
    else cell.node.setAttribute('data-on', '');
  }

  function angleAt(cell, from) {
    return (Math.atan2(cell.y - from.y, cell.x - from.x) * 180) / Math.PI;
  }

  var grabbed = null;

  function release() {
    if (!grabbed) return;
    var cell = grabbed;
    grabbed = null;
    cell.node.removeAttribute('data-hold');

    if (calm() || !cell.node.animate) return;
    if (cell.anim) cell.anim.cancel();
    cell.anim = cell.node.animate(
      [{ transform: 'scale(' + BACK_FROM + ')' }, { transform: 'scale(1)' }],
      { duration: BACK_MS, easing: BACK_EASE },
    );
  }

  function grab(cell) {
    release();
    grabbed = cell;

    if (cell.anim) cell.anim.cancel();
    var host = cell.node.parentNode;
    if (host && host.lastElementChild !== cell.node) host.appendChild(cell.node);
    cell.node.setAttribute('data-hold', '');
  }

  function press(cell) {
    flip(cell);
    for (var k = 0; k < cell.near.length; k += 1) {
      flip(cell.near[k]);
      open(cell.near[k], angleAt(cell.near[k], cell));
    }
    tally();
  }

  function deal() {
    var was = [];
    for (var k = 0; k < cells.length; k += 1) was.push(cells[k].node.hasAttribute('data-on'));

    var times = Math.max(DEAL, Math.round(cells.length / 3));
    for (var n = 0; n < times; n += 1) {
      var hit = cells[Math.floor(Math.random() * cells.length)];
      flip(hit);
      for (var m = 0; m < hit.near.length; m += 1) flip(hit.near[m]);
    }

    for (k = 0; k < cells.length; k += 1) {
      if (was[k] === cells[k].node.hasAttribute('data-on')) continue;
      open(cells[k], angleAt(cells[k], knob));
    }
    open(knob, 0);
    tally();
  }

  function spotAt(x, y) {
    if (x < 0 || x > FULL || y < 0 || y > FULL) return null;
    if (knob && (knob.x - x) * (knob.x - x) + (knob.y - y) * (knob.y - y) <= reach * reach) return knob;

    var best = null;
    var far = reach * reach;
    for (var k = 0; k < cells.length; k += 1) {
      var dx = cells[k].x - x;
      var dy = cells[k].y - y;
      var d = dx * dx + dy * dy;
      if (d > far) continue;
      far = d;
      best = cells[k];
    }
    return best;
  }

  var prev = null;
  var trail = null;

  function visit(x, y) {
    var spot = spotAt(x, y);
    if (!spot) {
      prev = null;
      release();
      return;
    }
    if (spot === prev) return;
    prev = spot;
    if (spot === knob) {
      release();
      deal();
      return;
    }
    grab(spot);
    press(spot);
  }

  function sweep(m, ev) {
    var p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m);
    if (trail) {
      var dx = p.x - trail.x;
      var dy = p.y - trail.y;
      var n = Math.ceil(Math.hypot(dx, dy) / (unit * STEP));
      for (var k = 1; k < n; k += 1) visit(trail.x + (dx * k) / n, trail.y + (dy * k) / n);
    }
    visit(p.x, p.y);
    trail = p;
  }

  function matrix() {
    if (getComputedStyle(root).display === 'none') return null;
    var m = board.getScreenCTM();
    return m ? m.inverse() : null;
  }

  var held = null;

  function drop() {
    held = null;
    trail = null;
    prev = null;
    release();
  }

  window.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0) return;
    var m = matrix();
    if (!m) return;
    drop();
    held = ev.pointerId;
    sweep(m, ev);
  });

  window.addEventListener('pointermove', function (ev) {
    if (held === null || ev.pointerId !== held) return;
    var m = matrix();
    if (!m) {
      drop();
      return;
    }

    var pts = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
    if (!pts.length) pts = [ev];
    for (var k = 0; k < pts.length; k += 1) sweep(m, pts[k]);
  });

  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);

  tally();
})(document.querySelector('[data-item="patapata"]'));
