(function (root) {
  var IN = 60;
  var HOLD = 120;
  var EASE = 'ease-out';
  var FULL = 1000;

  var hits = root.querySelectorAll('[data-hit]');
  if (!hits.length || !window.DOMPoint) return;

  var bars = [];
  for (var i = 0; i < hits.length; i += 1) {
    bars.push(arm(hits[i], hits[i].querySelector('[data-bar]')));
  }

  function arm(hit, bar) {
    var timer = 0;
    var guard = 0;
    var striking = false;

    function release() {
      clearTimeout(timer);
      clearTimeout(guard);
      timer = guard = 0;
      striking = false;
      bar.removeAttribute('style');
    }

    function strike(wait, atEnd) {
      if (striking || atEnd) return;

      striking = true;
      var lag = wait > 0 ? Math.round(wait) : 0;
      var delay = lag ? ' ' + lag + 'ms' : '';

      bar.style.transition = 'width ' + IN + 'ms ' + EASE + delay;
      bar.style.width = FULL + 'px';

      guard = setTimeout(release, lag + IN + HOLD + 100);

      bar.addEventListener('transitionend', function done(ev) {
        if (ev.propertyName !== 'width') return;
        bar.removeEventListener('transitionend', done);
        timer = setTimeout(release, HOLD);
      });
    }

    return { hit: hit, bar: bar, strike: strike };
  }

  function enters(a, b, r) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var p = [-dx, dx, -dy, dy];
    var q = [a.x - r.left, r.right - a.x, a.y - r.top, r.bottom - a.y];
    var t0 = 0;
    var t1 = 1;
    for (var i = 0; i < 4; i += 1) {
      if (p[i] === 0) {
        if (q[i] < 0) return -1;
        continue;
      }
      var t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return -1;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return -1;
        if (t < t1) t1 = t;
      }
    }
    return t0;
  }

  var trail = null;
  var trailAt = 0;

  window.addEventListener('pointerdown', function () {
    trail = null;
  });

  window.addEventListener('pointermove', function (ev) {
    if (getComputedStyle(root).display === 'none') return;

    var pts = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
    if (!pts.length) pts = [ev];

    var boxes = [];
    var ends = [];
    for (var i = 0; i < bars.length; i += 1) boxes.push(bars[i].hit.getBoundingClientRect());
    for (var m = 0; m < bars.length; m += 1) {
      ends.push(bars[m].bar.getBoundingClientRect().width / boxes[m].width >= 0.99);
    }

    var STEP = 48;
    var acc = 0;

    for (var k = 0; k < pts.length; k += 1) {
      var now = { x: pts[k].clientX, y: pts[k].clientY };
      var at = pts[k].timeStamp;
      if (trail) {
        var span = Math.min(Math.max(at - trailAt, 0), STEP);
        for (var j = 0; j < bars.length; j += 1) {
          var r = boxes[j];
          if (!r.width || !r.height) continue;
          var t = enters(trail, now, r);
          if (t < 0) continue;
          bars[j].strike(acc + span * t, ends[j]);
        }
        acc += span;
      }
      trail = now;
      trailAt = at;
    }
  });
})(document.querySelector('[data-item="pittari"]'));
