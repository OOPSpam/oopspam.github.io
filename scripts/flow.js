/* Homepage "one product" flow: dots travel slowly from each use case into Oopspam, then out to a check.
   Markup: .flow-stage with <svg class="flow"> (paths with data-in / data-out) and <li data-check> labels.
   Calm by design: a few dots at a time, slow speed, soft fades. Static dots stay for reduced motion or no JS. */
(function () {
  var stage = document.querySelector('.flow-stage');
  if (!stage) return;
  var svg = stage.querySelector('svg.flow');
  if (!svg || !svg.querySelector || !('getPointAtLength' in SVGPathElement.prototype)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var NS = 'http://www.w3.org/2000/svg';
  var SPEED = 95;            // path units per second (the graphic is 2298 units wide)
  var MAX_IN = 4;            // incoming dots on screen at once
  var ins = [].slice.call(svg.querySelectorAll('path[data-in]'));
  var outs = [].slice.call(svg.querySelectorAll('path[data-out]'));
  var layer = svg.querySelector('.dots-live');
  var checks = {};
  [].forEach.call(stage.querySelectorAll('[data-check]'), function (li) { checks[li.getAttribute('data-check')] = li; });
  var extra = [].slice.call(stage.querySelectorAll('[data-check-extra]'));
  ins.concat(outs).forEach(function (p) { p._len = p.getTotalLength(); });

  stage.classList.add('is-live');   // hides the static dots
  var dots = [], next = {}, raf = 0, last = 0, running = false;

  function make(path, onEnd) {
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('r', '6'); c.setAttribute('class', 'dot');
    layer.appendChild(c);
    dots.push({ el: c, path: path, t: 0, dur: path._len / SPEED, onEnd: onEnd });
  }
  function light(li) {
    if (!li) return;
    li.classList.add('hit');
    setTimeout(function () { li.classList.remove('hit'); }, 1600);
  }
  function sendOut() {
    var p = outs[(Math.random() * outs.length) | 0];
    make(p, function () {
      var key = p.getAttribute('data-out');
      if (checks[key]) light(checks[key]);
      else if (extra.length) light(extra[(Math.random() * extra.length) | 0]);
    });
  }
  function launch(p) { make(p, sendOut); }
  function schedule(p, now, first) {
    next[p.getAttribute('data-in')] = now + (first ? Math.random() * 9 : 4 + Math.random() * 7);
  }

  function frame(ts) {
    if (!running) return;
    var now = ts / 1000, dt = last ? Math.min(0.05, now - last) : 0; last = now;
    var live = dots.filter(function (d) { return d.path.hasAttribute('data-in'); }).length;
    ins.forEach(function (p) {
      var k = p.getAttribute('data-in');
      if (next[k] === undefined) schedule(p, now, true);
      else if (now >= next[k]) {
        if (live < MAX_IN) { launch(p); live++; }
        schedule(p, now, false);
      }
    });
    for (var i = dots.length - 1; i >= 0; i--) {
      var d = dots[i];
      d.t += dt;
      var f = Math.min(1, d.t / d.dur);
      var e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;          // ease in-out
      var pt = d.path.getPointAtLength(e * d.path._len);
      d.el.setAttribute('cx', pt.x.toFixed(1)); d.el.setAttribute('cy', pt.y.toFixed(1));
      d.el.style.opacity = Math.min(1, f / 0.1, (1 - f) / 0.1).toFixed(3);
      if (f >= 1) { d.el.remove(); dots.splice(i, 1); if (d.onEnd) d.onEnd(); }
    }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { if (es[0].isIntersecting && !document.hidden) start(); else stop(); }, { rootMargin: '100px' }).observe(stage);
  } else start();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else { var r = stage.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) start(); }
  });
})();
