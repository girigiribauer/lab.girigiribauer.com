(function (root) {
  var REACH = 1.9;
  var CORE = 0.6;
  var CELL = 5;
  var FOLLOW_K = 260, FOLLOW_C = 34;
  var SHAPE_K = 520, SHAPE_C = 10;
  var S_MIN = 0.86, S_MAX = 1.16;
  var STICK = 0.6, MAX_PULL = 70, RELEASE = 1.35;

  if (!root || !window.DOMPoint) return;
  var blob = root.querySelector('[data-blob]');
  var field = root.querySelector('[data-field]');
  var rest = root.querySelector('[data-rest]');
  if (!blob || !field) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var T = Math.pow(1 - 1 / (REACH * REACH), 3);
  var CORE_AT_R = Math.pow(1 - 1 / (REACH * CORE * REACH * CORE), 3);
  var SHELL_W = (T - CORE_AT_R) / T;

  function mk(x, y, r) {
    return { x: x, y: y, r: r, s: 1, sv: 0, ang: 0 };
  }
  var fixed = [mk(330, 650, 150), mk(730, 360, 100)];
  var mover = mk(500, 180, 130);
  var balls = [fixed[0], fixed[1], mover];

  var target = { x: mover.x, y: mover.y };
  var vel = { x: 0, y: 0 };
  var joined = [false, false];
  var joinD = [0, 0];

  var EDGE = mover.r * 1.2;

  function kernel(dd, R) {
    if (dd >= R * R) return 0;
    var q = 1 - dd / (R * R);
    return q * q * q;
  }

  function valueAt(x, y) {
    var v = 0;
    for (var i = 0; i < balls.length; i += 1) {
      var p = balls[i];
      var dx = x - p.x, dy = y - p.y;
      var co = Math.cos(p.ang), si = Math.sin(p.ang);
      var lx = (dx * co + dy * si) / p.s;
      var ly = (-dx * si + dy * co) * p.s;
      v += SHELL_W * kernel(lx * lx + ly * ly, REACH * p.r);
      v += kernel(dx * dx + dy * dy, REACH * CORE * p.r);
    }
    return v;
  }

  function bridged(a, b) {
    for (var i = 1; i < 40; i += 1) {
      var t = i / 40;
      if (valueAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) <= T) return false;
    }
    return true;
  }

  function smoothstep(a, b, t) {
    var u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  }

  function spring(p, to, dt) {
    p.sv += ((to - p.s) * SHAPE_K - p.sv * SHAPE_C) * dt;
    p.s += p.sv * dt;
    p.s = Math.min(S_MAX, Math.max(S_MIN, p.s));
  }

  var eff = { x: mover.x, y: mover.y };

  function step(dt) {
    var ex = target.x, ey = target.y;
    for (var i = 0; i < fixed.length; i += 1) {
      if (!joined[i]) continue;
      var f = fixed[i];
      var dx = f.x - target.x, dy = f.y - target.y;
      var dT = Math.hypot(dx, dy) || 1;
      var w = STICK * (1 - smoothstep(0.72, 1, dT / (joinD[i] * RELEASE)));
      var pull = Math.min(MAX_PULL, dT * w);
      ex += (dx / dT) * pull;
      ey += (dy / dT) * pull;
    }

    eff.x = ex; eff.y = ey;
    vel.x += ((ex - mover.x) * FOLLOW_K - vel.x * FOLLOW_C) * dt;
    vel.y += ((ey - mover.y) * FOLLOW_K - vel.y * FOLLOW_C) * dt;
    mover.x += vel.x * dt;
    mover.y += vel.y * dt;
    spring(mover, 1, dt);

    for (var j = 0; j < fixed.length; j += 1) {
      var g = fixed[j];
      var now = bridged(mover, g);
      if (now !== joined[j]) {
        if (now) joinD[j] = Math.hypot(mover.x - g.x, mover.y - g.y);
        var a = Math.atan2(mover.y - g.y, mover.x - g.x);
        g.ang = a; g.sv += now ? 4.0 : -3.4;
        mover.ang = a; mover.sv += now ? 3.0 : -2.6;
        joined[j] = now;
      }
      spring(g, 1, dt);
    }
  }

  function contour() {
    var n = 1000 / CELL;
    var grid = new Float32Array((n + 1) * (n + 1));
    for (var j = 0; j <= n; j += 1)
      for (var i = 0; i <= n; i += 1)
        grid[j * (n + 1) + i] = valueAt(i * CELL, j * CELL);

    var segs = [];
    function lerp(p, q, vp, vq) { return p + (q - p) * ((T - vp) / (vq - vp)); }

    for (var y = 0; y < n; y += 1) {
      for (var x = 0; x < n; x += 1) {
        var px = x * CELL, py = y * CELL;
        var v0 = grid[y * (n + 1) + x];
        var v1 = grid[y * (n + 1) + x + 1];
        var v2 = grid[(y + 1) * (n + 1) + x + 1];
        var v3 = grid[(y + 1) * (n + 1) + x];
        var idx = (v0 > T ? 1 : 0) | (v1 > T ? 2 : 0) | (v2 > T ? 4 : 0) | (v3 > T ? 8 : 0);
        if (idx === 0 || idx === 15) continue;

        var e0 = [lerp(px, px + CELL, v0, v1), py];
        var e1 = [px + CELL, lerp(py, py + CELL, v1, v2)];
        var e2 = [lerp(px, px + CELL, v3, v2), py + CELL];
        var e3 = [px, lerp(py, py + CELL, v0, v3)];

        switch (idx) {
          case 1: case 14: segs.push([e0, e3]); break;
          case 2: case 13: segs.push([e0, e1]); break;
          case 3: case 12: segs.push([e1, e3]); break;
          case 4: case 11: segs.push([e1, e2]); break;
          case 6: case 9: segs.push([e0, e2]); break;
          case 7: case 8: segs.push([e2, e3]); break;
          case 5: segs.push([e0, e3]); segs.push([e1, e2]); break;
          case 10: segs.push([e0, e1]); segs.push([e2, e3]); break;
        }
      }
    }
    return stitch(segs);
  }

  function key(p) { return Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100); }

  function stitch(segs) {
    var at = {};
    for (var i = 0; i < segs.length; i += 1) {
      for (var e = 0; e < 2; e += 1) {
        var k = key(segs[i][e]);
        (at[k] || (at[k] = [])).push(i);
      }
    }

    var used = new Uint8Array(segs.length);
    var out = '';
    for (var m = 0; m < segs.length; m += 1) {
      if (used[m]) continue;
      used[m] = 1;
      var startK = key(segs[m][0]);
      var pts = [segs[m][0], segs[m][1]];
      var curK = key(segs[m][1]);

      while (curK !== startK) {
        var cand = at[curK], next = -1;
        if (cand) for (var c = 0; c < cand.length; c += 1) if (!used[cand[c]]) { next = cand[c]; break; }
        if (next < 0) break;
        used[next] = 1;
        var t = segs[next];
        var p = key(t[0]) === curK ? t[1] : t[0];
        pts.push(p);
        curK = key(p);
      }

      if (pts.length < 3) continue;
      var d = 'M';
      for (var q = 0; q < pts.length; q += 1) d += (q ? 'L' : '') + pts[q][0].toFixed(1) + ' ' + pts[q][1].toFixed(1);
      out += d + 'Z';
    }
    return out;
  }

  function settled() {
    if (Math.hypot(eff.x - mover.x, eff.y - mover.y) > 0.5) return false;
    for (var i = 0; i < balls.length; i += 1)
      if (Math.abs(balls[i].s - 1) > 0.002 || Math.abs(balls[i].sv) > 0.01) return false;
    return true;
  }

  var running = false, shown = false, prev = 0;

  function frame(now) {
    var dt = prev ? Math.min(1 / 30, (now - prev) / 1000) : 1 / 60;
    prev = now;
    step(dt);
    blob.setAttribute('d', contour());
    if (onStage() && !settled()) requestAnimationFrame(frame);
    else running = false;
  }

  function wake() {
    if (rest && rest.parentNode) rest.parentNode.removeChild(rest);
    if (running) return;
    running = true;
    prev = 0;
    requestAnimationFrame(frame);
  }

  function home() {
    mover.x = 500; mover.y = 180;
    target.x = mover.x; target.y = mover.y;
    vel.x = 0; vel.y = 0;
    for (var i = 0; i < balls.length; i += 1) { balls[i].s = 1; balls[i].sv = 0; }
    joined[0] = joined[1] = false;
  }

  function onStage() {
    return getComputedStyle(root).display !== 'none';
  }

  function track(ev) {
    var live = onStage();
    if (live !== shown) {
      shown = live;
      if (live) home();
    }
    if (!live) return;

    var m = field.getScreenCTM();
    if (!m) return;
    var p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    target.x = Math.min(1000 - EDGE, Math.max(EDGE, p.x));
    target.y = Math.min(1000 - EDGE, Math.max(EDGE, p.y));
    wake();
  }

  window.addEventListener('pointermove', track);
  window.addEventListener('pointerdown', track);
})(document.querySelector('[data-item="purun"]'));
