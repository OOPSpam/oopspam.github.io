/* Dotted globe with traffic arcs (shared with the spam detection API page). Usage: <canvas data-globe> inside a sized slot. */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  Array.prototype.forEach.call(document.querySelectorAll('canvas[data-globe]'), function (globe) {
  if (globe.getContext) {
    var gx = globe.getContext('2d');
    var LAND = 'AAAAAAAAHwAfvAAAAAAAAAAAAAAAAAAAAAAAAx37///+AAAAAGoABAAAAAAAAAAAAAIe8P///wAA8AAAAAA0AAAAAAAAAAAwADw////4AAIAAAAAAHAAAAAAAAAAALivwAf//wAAAAADAAP/wAHIAAAAAADsj38AH/+gAAAAAEAH///OAAAAgBgAAfw3/gB/+gAAAgAMHe///+/9gBAP/7/nbdrwD/+AAAH/Ag7H////////8H//////g8H/gAAAf/6//f////////Mf/////9H4D4A+AA+ev///////////AP/////4A0B4AAAD5/////////////Af1////gHgA4AAAP5///////////LwAHgD///gH0AAAAAG4/////////+AMAABAC///4D+AAAAGCx/////////4A4AAAAB////n/gAAAOCR/////////4A4AAAAAf///3/wAAAbH//////////9AgAAAAAP/////gAAADf//////////9AAAAAAAF////0YAAAB///////////8AAAAAAAD////8EAAAB///v///////5AAAAAAAD////+AAAAB/f5f///////wAAAAAAAD////gAAAAfxnwP///////jgAAAAAAD///+AAAAAPCb3///////+AAAAAAAAD///8AAAAAfCJf//////+ECAAAAAAAB///8AAAAAGDRf///////mMAAAAAAAA///8AAAAAH+Ai///////E8AAAAAAAAf//wAAAAAP/AA///////BgAAAAAAAAP//gAAAAAf/73///////gAAAAAAAAAD/AQAAAAAf//9/f/////gAAAAAAAAAF+AQAAAAB///+/n/////AAAAAAAAAAC+AAAAAAB///+fwH///+AAAAAAAAAAAeAwAAAAD////f/D///8gAAAAAAAAAAeGEAAAAD////v+B/j/AAAAAAAAAAAAPMAwAAAD////n+AfB+gAAAAAAAAAAAD8AAAAAD////34AeBfAgAAAAAAAAAAAPAAAAAH////3gAcAfAgAAAAAAAAAAADAAAAAD////6AAcAfgwAAAAAAAAAAABBwAAAD////8wAMATAIAAAAAAAAAAAAr/AAAB/////gAIASAAAAAAAAAAAAAAH/gAAA/////gACAAAIAAAAAAAAAAAAH/8AAAYH///AAAAsGAAAAAAAAAAAAAH/+AAAAB//+AAAAUOAAAAAAAAAAAAAP/+AAAAB//8AAAAc+gAAAAAAAAAAAAP//gAAAD//4AAAAMeBgAAAAAAAAAAAP//8AAAB//wAAAAGdCuAAAAAAAAAAAf///AAAA//wAAAACAAHgAAAAAAAAAAP///gAAA//wAAAAB4AHggAAAAAAAAAH///AAAAf/wAAAAACIDQIAAAAAAAAAH//+AAAAf/wAAAAAAAAAAAAAAAAAAAD//+AAAA//wgAAAAABxAAAAAAAAAAAD//8AAAA//wgAAAAAHxgBAAAAAAAAAA//8AAAA//zgAAAAAf/gAAAAAAAAAAAf/8AAAA//DgAAAAAf/gAAAAAAAAAAAf/8AAAAf/DAAAAAD//4CAAAAAAAAAAf/wAAAAf/DAAAAAH//4AAAAAAAAAAAf/AAAAAf+DAAAAAH//8AAAAAAAAAAAf/AAAAAP8AAAAAAH//+AAAAAAAAAAA/+AAAAAP8AAAAAAH//+AAAAAAAAAAA/8AAAAAH4AAAAAAD//+AAAAAAAAAAA/8AAAAAHwAAAAAADwf8AAAAAAAAAAA/gAAAAAAAAAAAAACAP4AAAAAAAAAAB/wAAAAAAAAAAAAAAAD4AEAAAAAAAAB+AAAAAAAAAAAAAAAAAAAGAAAAAAAAB6AAAAAAAAAAAAAAAAAwAMAAAAAAAAA8AAAAAAAAAAAAAAAAAQAYAAAAAAAAB4AAAAAAAAAAAAAAAAAAAwAAAAAAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAACAAAAAAAAAAAAAAAAADgAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', COLS = 180, ROWS = 71;
    var bytes = atob(LAND), pts = [];
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var k = r * COLS + c;
      if ((bytes.charCodeAt(k >> 3) >> (7 - (k & 7))) & 1) {
        var la = (83 - r * 2) * Math.PI / 180, lo = (-179 + c * 2) * Math.PI / 180;
        pts.push(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo));
      }
    }
    var vec = function (la, lo) { la *= Math.PI / 180; lo *= Math.PI / 180; return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]; };
    var CITIES = [[40.7,-74],[37.8,-122.4],[-23.5,-46.6],[51.5,-0.1],[48.9,2.35],[6.5,3.4],[19.1,72.9],[1.35,103.8],[35.7,139.7],[-33.9,151.2],[55.8,37.6],[21,105.8],[-26.2,28],[19.4,-99.1],[43.7,-79.4],[41,29],[37.6,127],[-6.2,106.8],[25.2,55.3],[41.9,-87.6],[-34.6,-58.4],[40.4,49.9],[30,31.2],[52.2,21],[59.3,18.1],[13.8,100.5],[-1.3,36.8],[4.7,-74.1],[49.3,-123.1],[33.7,-84.4]].map(function (p) { return vec(p[0], p[1]); });
    var HUBS = [[50.1,8.7],[39,-77.5],[37.3,-121.9],[1.35,103.8],[-33.9,151.2],[-23.5,-46.6]].map(function (p) { return vec(p[0], p[1]); });
    var dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
    var TILT = 0.38, ct = Math.cos(TILT), st = Math.sin(TILT);
    var rot = 0.1, W = 0, H = 0, R = 0, CX = 0, CY = 0, DPR = 1, arcs = [], rings = [], last = 0, spawnAt = 0, raf = 0, running = false;
    var proj = function (x, y, z, cr, sr, out) {
      var x1 = x * cr + z * sr, z1 = -x * sr + z * cr;
      var y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
      out[0] = CX + R * x1; out[1] = CY - R * y2; out[2] = z2; out[3] = x1 * x1 + y2 * y2;
      return out;
    };
    var size = function () {
      var b = globe.getBoundingClientRect();
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = globe.width = Math.round(b.width * DPR); H = globe.height = Math.round(b.height * DPR);
      R = W * 0.36; CX = W / 2; CY = H / 2;
    };
    var spawn = function (cr, sr) {
      var tmp = [0, 0, 0, 0], tries = 0, a;
      do { a = CITIES[(Math.random() * CITIES.length) | 0]; proj(a[0], a[1], a[2], cr, sr, tmp); tries++; } while (tmp[2] < 0.2 && tries < 12);
      if (tmp[2] < 0.2) return;
      var best = null, bd = -2;
      HUBS.forEach(function (h) { proj(h[0], h[1], h[2], cr, sr, tmp); var d = dot(a, h); if (tmp[2] > 0.05 && d > bd && d < 0.995) { bd = d; best = h; } });
      if (!best) return;
      var om = Math.acos(Math.max(-1, Math.min(1, bd)));
      arcs.push({ a: a, b: best, om: om, so: Math.sin(om), t: 0, dur: 1.3 + om * 0.9, lift: 0.06 + om * 0.16, hit: false });
    };
    var arcPt = function (A, t, cr, sr, out) {
      var s1 = Math.sin((1 - t) * A.om) / A.so, s2 = Math.sin(t * A.om) / A.so, h = 1 + A.lift * Math.sin(Math.PI * t);
      return proj((A.a[0] * s1 + A.b[0] * s2) * h, (A.a[1] * s1 + A.b[1] * s2) * h, (A.a[2] * s1 + A.b[2] * s2) * h, cr, sr, out);
    };
    var draw = function (dt) {
      rot += dt * 0.05;
      var cr = Math.cos(rot), sr = Math.sin(rot), p = [0, 0, 0, 0];
      gx.clearRect(0, 0, W, H);
      var g = gx.createRadialGradient(CX - R * 0.3, CY - R * 0.35, R * 0.1, CX, CY, R);
      g.addColorStop(0, 'rgba(22,98,57,0.07)'); g.addColorStop(1, 'rgba(22,98,57,0.015)');
      gx.fillStyle = g; gx.beginPath(); gx.arc(CX, CY, R, 0, 6.2832); gx.fill();
      gx.strokeStyle = 'rgba(22,98,57,0.22)'; gx.lineWidth = DPR; gx.stroke();
      var buckets = [[], [], [], []];
      for (var i = 0; i < pts.length; i += 3) {
        proj(pts[i], pts[i + 1], pts[i + 2], cr, sr, p);
        if (p[2] > 0.02) buckets[Math.min(3, (p[2] * 4) | 0)].push(p[0], p[1]);
      }
      var ds = 1.5 * DPR;
      buckets.forEach(function (bk, n) {
        gx.fillStyle = 'rgba(22,98,57,' + (0.2 + n * 0.14) + ')';
        gx.beginPath();
        for (var j = 0; j < bk.length; j += 2) { gx.moveTo(bk[j] + ds, bk[j + 1]); gx.arc(bk[j], bk[j + 1], ds, 0, 6.2832); }
        gx.fill();
      });
      HUBS.forEach(function (h) {
        proj(h[0], h[1], h[2], cr, sr, p);
        if (p[2] > 0) { gx.fillStyle = '#166239'; gx.beginPath(); gx.arc(p[0], p[1], 3 * DPR, 0, 6.2832); gx.fill(); }
      });
      gx.lineCap = 'round'; gx.lineWidth = 2 * DPR;
      var N = 28, prev = [0, 0, 0, 0], cu = [0, 0, 0, 0];
      arcs = arcs.filter(function (A) {
        A.t += dt / A.dur;
        var head = Math.min(1, A.t), tail = Math.max(0, A.t - 0.55);
        if (tail >= 1) return false;
        arcPt(A, tail, cr, sr, prev);
        for (var s = 1; s <= N; s++) {
          var tt = tail + (head - tail) * s / N;
          arcPt(A, tt, cr, sr, cu);
          var vis = (cu[2] > 0 || cu[3] > 1) && (prev[2] > 0 || prev[3] > 1);
          if (vis) {
            gx.strokeStyle = 'rgba(22,98,57,' + (s / N).toFixed(3) + ')';
            gx.beginPath(); gx.moveTo(prev[0], prev[1]); gx.lineTo(cu[0], cu[1]); gx.stroke();
          }
          var sw = prev; prev = cu; cu = sw;
        }
        if (A.t < 1 && (prev[2] > 0 || prev[3] > 1)) {
          gx.fillStyle = '#FCDD56'; gx.strokeStyle = '#166239'; gx.lineWidth = 1.2 * DPR;
          gx.beginPath(); gx.arc(prev[0], prev[1], 3.5 * DPR, 0, 6.2832); gx.fill(); gx.stroke(); gx.lineWidth = 2 * DPR;
        }
        if (A.t >= 1 && !A.hit) { A.hit = true; rings.push({ h: A.b, t: 0 }); }
        return true;
      });
      rings = rings.filter(function (q) {
        q.t += dt / 0.9; if (q.t >= 1) return false;
        proj(q.h[0], q.h[1], q.h[2], cr, sr, p);
        if (p[2] > 0) { gx.strokeStyle = 'rgba(22,98,57,' + (0.6 * (1 - q.t)).toFixed(3) + ')'; gx.lineWidth = 1.4 * DPR; gx.beginPath(); gx.arc(p[0], p[1], (3 + 13 * q.t) * DPR, 0, 6.2832); gx.stroke(); }
        return true;
      });
      return [cr, sr];
    };
    var frame = function (now) {
      if (!running) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
      var cs = draw(dt);
      spawnAt -= dt;
      if (spawnAt <= 0 && arcs.length < 18) { spawn(cs[0], cs[1]); spawnAt = 0.15 + Math.random() * 0.2; }
      raf = requestAnimationFrame(frame);
    };
    var start = function () { if (running || reduce) return; running = true; last = 0; raf = requestAnimationFrame(frame); };
    var stop = function () { running = false; cancelAnimationFrame(raf); };
    size();
    if (reduce) {
      // One still frame with traffic mid-flight
      var c0 = Math.cos(rot), s0 = Math.sin(rot);
      for (var q = 0; q < 10; q++) spawn(c0, s0);
      arcs.forEach(function (A) { A.t = 0.55 + Math.random() * 0.35; });
      draw(0);
    } else {
      draw(0);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { if (es[0].isIntersecting && !document.hidden) start(); else stop(); }).observe(globe.parentNode);
      } else start();
      document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (globe.getBoundingClientRect().top < window.innerHeight) start(); });
    }
    var rsz; window.addEventListener('resize', function () { clearTimeout(rsz); rsz = setTimeout(function () { size(); if (!running) draw(0); }, 150); });
  }
  });
})();
