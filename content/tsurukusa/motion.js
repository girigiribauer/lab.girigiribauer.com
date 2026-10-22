(function (root) {
  var SIZE = 1000;
  var SCALE = SIZE / 465;
  var DEAD = 10 * SCALE;
  var CLAMP = 50 * SCALE;
  var SHRINK = 0.82;
  var A0 = 0;
  var A1 = 55;
  var LIFE = 60;
  var HZ = 60;
  var MAX = 10;
  var WID = 0.6;
  var ROOT = 8;
  var FADE = 4.5;
  var SMOOTH = 5;
  var FPROB = 0.5;
  var FDIST = 200;
  var FSPREAD = 0.5;
  var FSIZE = 8;
  var FWAIST = 0.2;
  var TWINK = 0.4;
  var TSPD = 8;
  var BLEND = 6;
  var NS = 'http://www.w3.org/2000/svg';

  if (!root || !window.DOMPoint || !window.DOMMatrix) return;
  var field = root.querySelector('[data-field]');
  var garden = root.querySelector('[data-garden]');
  var rest = root.querySelector('[data-rest]');
  if (!field || !garden) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var strokes = [];
  var cur = null;
  var edge = null;
  var px = null;
  var py = null;
  var last = 0;
  var shown = false;

  function onStage() {
    return getComputedStyle(root).display !== 'none';
  }

  function wake() {
    if (rest && !rest.hasAttribute('data-gone')) rest.setAttribute('data-gone', '');
  }

  function newStroke() {
    var el = document.createElementNS(NS, 'g');
    var stemEl = document.createElementNS(NS, 'path');
    el.appendChild(stemEl);
    garden.appendChild(el);
    cur = { el: el, stemEl: stemEl, stemD: '', ws: [], recent: [], worms: [], flowers: [], count: 0, dead: 0, n: 0 };
    strokes.push(cur);
  }

  function clearAll() {
    for (var i = 0; i < strokes.length; i += 1) strokes[i].el.remove();
    strokes = [];
    cur = null;
    edge = null;
    px = null;
    py = null;
  }

  function f1(v) {
    return v.toFixed(1);
  }

  function closeStem(s) {
    if (!s || !edge || edge.w <= 0) return;
    s.stemD += 'M' + f1(edge.ax) + ' ' + f1(edge.ay)
      + 'L' + f1(edge.cx + edge.hx * edge.w) + ' ' + f1(edge.cy + edge.hy * edge.w)
      + 'L' + f1(edge.bx) + ' ' + f1(edge.by) + 'Z';
    s.stemEl.setAttribute('d', s.stemD);
  }

  function stem(x, y, vx, vy) {
    var len = Math.min(Math.hypot(vx, vy), CLAMP);
    var head = Math.atan2(vy, vx);
    var hx = Math.cos(head);
    var hy = Math.sin(head);

    cur.ws.push((len / 20) * WID * SCALE * 1.15);
    if (cur.ws.length > SMOOTH) cur.ws.shift();
    var w = 0;
    for (var i = 0; i < cur.ws.length; i += 1) w += cur.ws[i];
    w /= cur.ws.length;
    cur.n += 1;
    w *= Math.min(1, cur.n / ROOT);

    if (!edge) {
      var bx = x - vx;
      var by = y - vy;
      edge = { ax: bx, ay: by, bx: bx, by: by, cx: bx, cy: by, hx: hx, hy: hy, w: 0 };
    }
    var now = { ax: x - hy * w, ay: y + hx * w, bx: x + hy * w, by: y - hx * w, cx: x, cy: y, hx: hx, hy: hy, w: w };
    quad(cur, edge, now);
    edge = now;
    cur.recent.push({ cx: x, cy: y, hx: hx, hy: hy, w: w });
    if (cur.recent.length > BLEND) cur.recent.shift();
  }

  function quad(s, a, b) {
    s.stemD += 'M' + f1(a.ax) + ' ' + f1(a.ay) + 'L' + f1(b.ax) + ' ' + f1(b.ay)
      + 'L' + f1(b.bx) + ' ' + f1(b.by) + 'L' + f1(a.bx) + ' ' + f1(a.by) + 'Z';
    s.stemEl.setAttribute('d', s.stemD);
  }

  function cross(p, k) {
    var w = p.w * k;
    return { ax: p.cx - p.hy * w, ay: p.cy + p.hx * w, bx: p.cx + p.hy * w, by: p.cy - p.hx * w,
      cx: p.cx, cy: p.cy, hx: p.hx, hy: p.hy, w: w };
  }

  function carry(from, to) {
    var pts = from.recent;
    if (!pts.length) return null;
    var prev = cross(pts[0], 0);
    for (var i = 1; i < pts.length; i += 1) {
      var next = cross(pts[i], i / (pts.length - 1));
      quad(to, prev, next);
      prev = next;
    }
    to.recent = pts.slice();
    return prev;
  }

  function spawn(x, y, vx, vy) {
    var len = Math.min(Math.hypot(vx, vy), CLAMP);
    var head = Math.atan2(vy, vx);
    var co = Math.cos(head);
    var si = Math.sin(head);
    var vmt = new DOMMatrix([co, si, -si, co, x, y]);

    var deg = A0 + Math.random() * (A1 - A0);
    if (Math.random() > 0.5) deg = -deg;
    var step = new DOMMatrix().scaleSelf(SHRINK, SHRINK).rotateSelf(deg).translateSelf(len, 0);

    var w = (len / 20) * WID * SCALE * 0.5;
    var el = document.createElementNS(NS, 'path');
    cur.el.appendChild(el);

    cur.worms.push({
      vmt: vmt, step: step, w: w, el: el, d: '', age: 0, step_: 0,
      c1x: -w * vmt.c + vmt.e, c1y: -w * vmt.d + vmt.f,
      c2x: w * vmt.c + vmt.e, c2y: w * vmt.d + vmt.f,
      p1x: -w * vmt.c + vmt.e, p1y: -w * vmt.d + vmt.f,
      p2x: w * vmt.c + vmt.e, p2y: w * vmt.d + vmt.f
    });
  }

  function advance(o) {
    o.vmt = o.vmt.multiply(o.step);
    var m = o.vmt;
    var cc1x = -o.w * m.c + m.e;
    var cc1y = -o.w * m.d + m.f;
    var cc2x = o.w * m.c + m.e;
    var cc2y = o.w * m.d + m.f;
    var pp1x = (o.c1x + cc1x) / 2;
    var pp1y = (o.c1y + cc1y) / 2;
    var pp2x = (o.c2x + cc2x) / 2;
    var pp2y = (o.c2y + cc2y) / 2;

    o.d += 'M' + f1(o.p1x) + ' ' + f1(o.p1y) + 'Q' + f1(o.c1x) + ' ' + f1(o.c1y) + ' ' + f1(pp1x) + ' ' + f1(pp1y)
      + 'L' + f1(pp2x) + ' ' + f1(pp2y) + 'Q' + f1(o.c2x) + ' ' + f1(o.c2y) + ' ' + f1(o.p2x) + ' ' + f1(o.p2y) + 'Z';
    o.el.setAttribute('d', o.d);

    o.c1x = cc1x; o.c1y = cc1y; o.p1x = pp1x; o.p1y = pp1y;
    o.c2x = cc2x; o.c2y = cc2y; o.p2x = pp2x; o.p2y = pp2y;
  }

  function spark(r) {
    var w = r * FWAIST;
    var d = 'M' + f1(r) + ' 0';
    for (var k = 0; k < 4; k += 1) {
      var a = (k * Math.PI) / 2;
      var b = a + Math.PI / 2;
      d += 'C' + f1(Math.cos(a) * w) + ' ' + f1(Math.sin(a) * w)
        + ' ' + f1(Math.cos(b) * w) + ' ' + f1(Math.sin(b) * w)
        + ' ' + f1(Math.cos(b) * r) + ' ' + f1(Math.sin(b) * r);
    }
    return d + 'Z';
  }

  function scatter(x, y, vx, vy) {
    if (Math.random() >= FPROB) return;
    var head = Math.atan2(vy, vx);
    var side = Math.random() > 0.5 ? 1 : -1;
    var ang = head + side * (Math.PI / 2) + (Math.random() - 0.5) * Math.PI * FSPREAD;
    var d = FDIST * (0.55 + Math.random() * 0.9);
    var fx = x + Math.cos(ang) * d;
    var fy = y + Math.sin(ang) * d;
    if (fx < 10 || fx > SIZE - 10 || fy < 10 || fy > SIZE - 10) return;

    var r = FSIZE * (0.6 + Math.random() * 0.8);
    var el = document.createElementNS(NS, 'path');
    el.setAttribute('d', spark(r));
    var rot = Math.random() * 360;
    el.setAttribute('transform', 'translate(' + f1(fx) + ' ' + f1(fy) + ') rotate(' + f1(rot) + ') scale(0)');
    cur.el.appendChild(el);
    cur.flowers.push({ el: el, t: 0, x: fx, y: fy, rot: rot, ph: Math.random() * Math.PI * 2, sp: 0.7 + Math.random() * 0.9 });
  }

  function toLocal(ev) {
    var m = field.getScreenCTM();
    if (!m) return null;
    var p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    return (p.x >= 0 && p.x <= SIZE && p.y >= 0 && p.y <= SIZE) ? p : null;
  }

  function track(ev) {
    var live = onStage();
    if (live !== shown) {
      shown = live;
      if (live) clearAll();
    }
    if (!live) return;

    var list = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
    for (var i = 0; i < list.length; i += 1) {
      var p = toLocal(list[i]);
      if (!p) { closeStem(cur); px = null; py = null; edge = null; cur = null; continue; }
      if (px === null) { px = p.x; py = p.y; continue; }
      var vx = p.x - px;
      var vy = p.y - py;
      if (Math.hypot(vx, vy) < DEAD) continue;

      if (!cur || cur.count >= LIFE / HZ) { closeStem(cur); newStroke(); edge = null; }
      else if (cur.worms.length >= MAX) {
        var was = cur;
        closeStem(was);
        newStroke();
        cur.ws = was.ws.slice();
        cur.n = ROOT;
        edge = carry(was, cur) || edge;
      }
      cur.count = 0;
      wake();
      spawn(p.x, p.y, vx, vy);
      stem(p.x, p.y, vx, vy);
      scatter(p.x, p.y, vx, vy);
      px = p.x;
      py = p.y;
    }
  }

  function lift() {
    closeStem(cur);
    px = null;
    py = null;
    edge = null;
    cur = null;
  }

  window.addEventListener('pointermove', track);
  window.addEventListener('pointerdown', function (ev) { lift(); track(ev); });
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!onStage()) return;

    for (var i = strokes.length - 1; i >= 0; i -= 1) {
      var s = strokes[i];
      var j;
      for (j = 0; j < s.worms.length; j += 1) {
        var wm = s.worms[j];
        if (wm.age < LIFE) {
          wm.step_ += dt * HZ;
          while (wm.step_ >= 1 && wm.age < LIFE) { advance(wm); wm.age += 1; wm.step_ -= 1; }
        }
      }
      for (j = 0; j < s.flowers.length; j += 1) {
        var o = s.flowers[j];
        if (o.t < 1) o.t = Math.min(1, o.t + dt * 5);
        var grow = 1 - Math.pow(1 - o.t, 3);
        var tw = 1 + Math.sin((now / 1000) * TSPD * o.sp + o.ph) * TWINK;
        o.el.setAttribute('transform', 'translate(' + f1(o.x) + ' ' + f1(o.y) + ') rotate(' + f1(o.rot)
          + ') scale(' + (grow * tw).toFixed(3) + ')');
      }

      if (s.count < LIFE / HZ) { s.count += dt; continue; }
      s.dead += dt * FADE;
      var a = 1 - s.dead;
      if (a <= 0) {
        s.el.remove();
        if (s === cur) { cur = null; edge = null; }
        strokes.splice(i, 1);
        continue;
      }
      s.el.setAttribute('opacity', a.toFixed(3));
    }
  }
  requestAnimationFrame(frame);
})(document.querySelector('[data-item="tsurukusa"]'));
