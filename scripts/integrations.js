/* Integration pages: run example messages through the Zap band.
   Spam stops at the Filter; a real message reaches the last step.
   Runs only while the band is on screen, pauses on demand, and never animates under reduced motion. */
(function () {
  var zap = document.querySelector('[data-zap]');
  if (!zap) return;
  var examples;
  try { examples = JSON.parse(zap.getAttribute('data-examples')); } catch (e) { return; }
  if (!examples || !examples.spam || !examples.real) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var q = function (s) { return zap.querySelector(s); };
  var el = {
    src: q('[data-k="src"]'), msg: q('[data-k="msg"]'), email: q('[data-k="email"]'),
    score: q('.station-2 .score-val'), why: q('[data-k="why"]'),
    gate: q('[data-k="gate"]'), out: q('[data-k="out"]'), status: q('[data-k="status"]')
  };
  var buttons = zap.querySelectorAll('[data-show]');
  var pause = q('.pause');
  var current = 'spam', paused = reduce, visible = false, timer = null;
  var DWELL = 6000;
  var STOP = zap.getAttribute('data-stop') || 'Stopped here', PASS = zap.getAttribute('data-pass') || 'Passes', GATE = zap.getAttribute('data-gate') || 'the Filter';

  zap.classList.remove('no-js');
  if (reduce && pause) pause.hidden = true;

  function setText(node, text) { if (node) node.textContent = text; }

  function show(kind, animate) {
    current = kind;
    var ex = examples[kind];
    var spam = kind === 'spam';
    setText(el.src, ex.src); setText(el.msg, ex.msg); setText(el.email, ex.email);
    setText(el.score, String(ex.score)); setText(el.why, ex.why);
    if (el.gate) { el.gate.className = 'stamp ' + (spam ? 'stop' : 'pass'); el.gate.firstElementChild.textContent = spam ? STOP : PASS; }
    if (el.out) { el.out.className = 'stamp ' + (spam ? 'idle' : 'pass'); el.out.firstElementChild.textContent = spam ? 'Nothing sent' : el.out.getAttribute('data-done'); }
    zap.classList.toggle('is-spam', spam);
    zap.classList.toggle('is-real', !spam);
    for (var i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-show') === kind ? 'true' : 'false');
    zap.classList.remove('run');
    if (animate && !reduce) { void zap.offsetWidth; zap.classList.add('run'); }
  }

  function schedule() {
    clearTimeout(timer);
    if (paused || !visible || document.hidden || reduce) return;
    timer = setTimeout(function () { show(current === 'spam' ? 'real' : 'spam', true); schedule(); }, DWELL);
  }

  function setPaused(p) {
    paused = p;
    if (pause) {
      pause.setAttribute('aria-pressed', p ? 'true' : 'false');
    }
    schedule();
  }

  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function () {
      var k = this.getAttribute('data-show');
      show(k, true);
      setPaused(true);
      var ex = examples[k];
      setText(el.status, (k === 'spam' ? 'Spam example: score ' + ex.score + ' of 6, stopped at ' + GATE + ', nothing sent.' : 'Real example: score ' + ex.score + ' of 6, passes ' + GATE + ' and reaches the next step.'));
    });
  }
  if (pause) pause.addEventListener('click', function () {
    var p = pause.getAttribute('aria-pressed') !== 'true';
    setPaused(p);
    if (!p) { show(current === 'spam' ? 'real' : 'spam', true); schedule(); }
  });

  if ('IntersectionObserver' in window) {
    var first = true;
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && first) { first = false; show(current, true); }
      schedule();
    }, { threshold: 0.35 }).observe(zap);
  } else {
    visible = true; schedule();
  }
  document.addEventListener('visibilitychange', schedule);
})();
