(function (root) {
  var R = 720;
  var K = 1 / 24;
  var T = 300;
  var FOLLOW = 150;
  var GONE = 760;
  var FADE_IN = 16;
  var FADE_FULL = 24;
  var DIM_FROM = 240;
  var DIM = 0.55;
  var SIZE = 1000;
  var HOME = { x: 500, y: 500 };

  if (!root || !window.DOMPoint || !window.matchMedia) return;
  var field = root.querySelector('[data-rings]');
  var rings = field && field.querySelectorAll('[data-ring]');
  if (!rings || !rings.length) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var aim = { x: HOME.x, y: HOME.y };
  var eye = { x: HOME.x, y: HOME.y };
  var last = 0;
  var shown = false;

  function onStage() {
    return getComputedStyle(root).display !== 'none';
  }

  function track(ev) {
    if (!shown) return;
    var m = field.getScreenCTM();
    if (!m) return;

    var p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    var inside = p.x >= 0 && p.x <= SIZE && p.y >= 0 && p.y <= SIZE;
    aim = inside ? p : { x: HOME.x, y: HOME.y };
  }

  window.addEventListener('pointermove', track);
  window.addEventListener('pointerdown', track);

  function round(v) {
    return Math.round(v * 100) / 100;
  }

  function shade(r) {
    var born = (r - FADE_IN) / (FADE_FULL - FADE_IN);
    var big = (r - DIM_FROM) / (GONE - DIM_FROM);
    return clamp(born) * (1 - DIM * clamp(big));
  }

  function clamp(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function frame(now) {
    requestAnimationFrame(frame);

    var live = onStage();
    if (live !== shown) {
      shown = live;
      if (live) {
        aim = { x: HOME.x, y: HOME.y };
        eye = { x: HOME.x, y: HOME.y };
        last = now;
      }
    }
    if (!live) return;

    var k = FOLLOW > 0 ? 1 - Math.exp(-Math.max(0, now - last) / FOLLOW) : 1;
    last = now;
    eye.x += (aim.x - eye.x) * k;
    eye.y += (aim.y - eye.y) * k;

    var s = (now % T) / T;
    for (var i = 0; i < rings.length; i += 1) {
      var el = rings[i];
      var r = R / (+el.getAttribute('data-ring') - s);
      if (r > GONE) {
        el.setAttribute('opacity', '0');
        continue;
      }
      el.setAttribute('r', round(r));
      el.setAttribute('stroke-width', round(r * K));
      el.setAttribute('cx', round(eye.x));
      el.setAttribute('cy', round(eye.y));
      el.setAttribute('opacity', round(shade(r)));
    }
  }

  requestAnimationFrame(frame);
})(document.querySelector('[data-item="zunzun"]'));
