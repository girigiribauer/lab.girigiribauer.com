(function (root) {
  var MIN = 30;
  var MAX = 70;
  var EDGE = 90;
  var PERIOD = 200;
  var LAP = 2;
  var SLOP = 8;

  if (!root) return;
  var rows = root.querySelectorAll('[data-row]');
  if (!rows.length) return;

  var warped = false;

  function shuffle() {
    var at = 0;
    var dir = Math.random() < 0.5 ? -1 : 1;
    for (var i = 0; i < rows.length; i += 1) {
      if (i) {
        var d = MIN + Math.random() * (MAX - MIN);
        if (Math.abs(at + dir * d) > EDGE) dir = -dir;
        at += dir * d;
      }
      var lap = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * LAP));
      rows[i].style.transform = 'translateX(' + (at + lap * PERIOD).toFixed(1) + 'px)';
    }
  }

  function align() {
    for (var i = 0; i < rows.length; i += 1) rows[i].style.transform = 'translateX(0px)';
  }

  function inside(cx, cy) {
    var box = root.getBoundingClientRect();
    return box.width > 0 && cx >= box.left && cx <= box.right && cy >= box.top && cy <= box.bottom;
  }

  var down = null;
  window.addEventListener('pointerdown', function (ev) {
    down = ev.isPrimary === false ? null : { x: ev.clientX, y: ev.clientY };
  });

  window.addEventListener('pointerup', function (ev) {
    var start = down;
    down = null;
    if (!start || Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > SLOP) return;
    if (!inside(ev.clientX, ev.clientY)) return;

    warped = !warped;
    if (warped) shuffle();
    else align();
  });
})(document.querySelector('[data-item="cafewall"]'));
