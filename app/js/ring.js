/* UBFlow ring – the product mark: an After Effects value graph wrapped into a circle.
   The curve eases between keyframes (flat tangents at every key, like Easy Ease), keyframes are
   drawn as graph-editor squares with bezier handles, a faint graph grid sits behind it, and a
   playhead sweeps around with a dot riding the curve. Colour: Solar Flare orange. */
(function (root) {
  'use strict';
  var STOPS = [[255, 46, 99], [255, 90, 31], [255, 138, 0], [255, 176, 32], [255, 138, 0], [255, 90, 31], [255, 46, 99]];
  var PURPLE = [[58, 28, 255], [138, 43, 255], [178, 107, 255], [255, 62, 200], [178, 107, 255], [138, 43, 255], [58, 28, 255]];
  var cur = STOPS;
  function col(t) { // t 0..1 around the ring
    var STOPS = cur; t = ((t % 1) + 1) % 1; var n = STOPS.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, a = STOPS[i], b = STOPS[i + 1];
    return [a[0] + (b[0] - a[0]) * f | 0, a[1] + (b[1] - a[1]) * f | 0, a[2] + (b[2] - a[2]) * f | 0];
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function ease(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  var TAU = Math.PI * 2, START = -Math.PI / 2;

  // radius of the graph at angle offset a (0..TAU from START)
  function radius(a, R, A, K) {
    var seg = TAU / K, k = Math.floor(a / seg), u = (a - k * seg) / seg, e = ease(u);
    var from = k % 2 ? 1 : -1; // keys alternate low / high → value graph
    return R + A * (from + (-2 * from) * e);
  }
  function pt(cx, cy, r, a) { return [cx + Math.cos(START + a) * r, cy + Math.sin(START + a) * r]; }

  // Speed graph of an eased segment: 0 at the keys, peak in the middle (bell).
  function speed(a, K) { var seg = TAU / K, u = (a % seg) / seg, v = Math.sin(Math.PI * u); return v * v; }

  // phase 0..1 = playhead position.
  // opts: {size, cx, cy, r, wMin, wMax, keys, handles, ruler, playhead, intensity, spin}
  function draw(g, phase, o) {
    var S = o.size, cx = o.cx === undefined ? S / 2 : o.cx, cy = o.cy === undefined ? S / 2 : o.cy;
    var R = o.r || S * 0.33, w0 = o.wMin || S * 0.012, w1 = o.wMax || S * 0.06, K = o.keys || 4, I = o.intensity === undefined ? 1 : o.intensity;
    cur = o.palette === 'purple' ? PURPLE : STOPS;
    var GLOW = o.palette === 'purple' ? '178,107,255' : '255,138,0', TIP = o.palette === 'purple' ? '58,28,255' : '255,46,99';
    var spin = (o.spin === undefined ? -0.125 : o.spin) * TAU, head = phase * TAU, i, a;
    var canBlur = typeof g.filter === 'string';

    // timeline ruler: fine ticks outside the ring, longer ones at the keys
    if (o.ruler !== false) {
      g.lineWidth = Math.max(1, S * 0.003);
      for (i = 0; i < 64; i++) {
        a = spin + i * TAU / 64; var major = i % (64 / K) === 0, l = major ? S * 0.03 : S * 0.012;
        var p1 = pt(cx, cy, R + w1 * 1.25, a), p2 = pt(cx, cy, R + w1 * 1.25 + l, a);
        g.strokeStyle = 'rgba(244,244,246,' + (major ? 0.22 : 0.08) * I + ')';
        g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.stroke();
      }
    }

    // speed-graph band: thin at keyframes, thick mid-segment (glow pass + core pass)
    var N = Math.max(220, Math.round(R * 2));
    for (var pass = canBlur ? 0 : 1; pass < 2; pass++) {
      if (pass === 0) g.filter = 'blur(' + Math.max(1, w1 * 0.5) + 'px)';
      for (i = 0; i < N; i++) {
        var a0 = i / N * TAU, a1 = (i + 1.06) / N * TAU, mid = (a0 + a1) / 2;
        var behind = ((head - mid) % TAU + TAU) % TAU / TAU;
        var lum = 0.8 + 0.2 * Math.pow(1 - behind, 2.5), c = col(i / N);
        g.strokeStyle = rgba(c, (pass ? lum : lum * 0.3) * I);
        var ww = w0 + (w1 - w0) * speed(mid, K); // baseline stays put, the bell grows outward
        g.lineWidth = ww * (pass ? 1 : 1.4); g.lineCap = 'butt';
        g.beginPath(); g.arc(cx, cy, R - w0 / 2 + ww / 2, START + a0 + spin, START + a1 + spin); g.stroke();
      }
      if (pass === 0) g.filter = 'none';
    }

    // keyframes with flat bezier handles (graph editor look)
    if (o.handles !== false) {
      var seg = TAU / K, hl = 0.15 * seg;
      for (i = 0; i < K; i++) {
        a = i * seg; var kp = pt(cx, cy, R, a + spin);
        var d = ((head - a) % TAU + TAU) % TAU, lit = Math.max(0, 1 - d / (seg * 0.6));
        // tangent handles, straight like Easy Ease
        var tx = -Math.sin(START + a + spin), ty = Math.cos(START + a + spin), L = S * 0.058;
        var h1 = [kp[0] - tx * L, kp[1] - ty * L], h2 = [kp[0] + tx * L, kp[1] + ty * L];
        g.strokeStyle = 'rgba(244,244,246,' + (0.7 + 0.3 * lit) * I + ')'; g.lineWidth = Math.max(1, S * 0.006);
        g.beginPath(); g.moveTo(h1[0], h1[1]); g.lineTo(h2[0], h2[1]); g.stroke();
        [h1, h2].forEach(function (h) { g.fillStyle = '#0b0b0d'; g.lineWidth = Math.max(1, S * 0.006); g.beginPath(); g.arc(h[0], h[1], S * 0.013, 0, TAU); g.fill(); g.stroke(); });
        var s = S * (0.034 + 0.01 * lit);
        g.save(); g.translate(kp[0], kp[1]); g.rotate(START + a + spin);
        g.shadowColor = 'rgba(' + GLOW + ',' + (0.5 + 0.5 * lit) * I + ')'; g.shadowBlur = S * (0.02 + 0.03 * lit);
        g.fillStyle = 'rgba(255,255,255,' + I + ')'; g.fillRect(-s / 2, -s / 2, s, s); g.restore();
      }
    }

    // playhead dot riding the band
    if (o.playhead !== false) {
      var hp = pt(cx, cy, R, head + spin), gr = S * 0.07;
      var rg = g.createRadialGradient(hp[0], hp[1], 0, hp[0], hp[1], gr);
      rg.addColorStop(0, 'rgba(255,244,224,' + I + ')'); rg.addColorStop(0.3, 'rgba(' + GLOW + ',' + 0.55 * I + ')'); rg.addColorStop(1, 'rgba(' + TIP + ',0)');
      g.fillStyle = rg; g.beginPath(); g.arc(hp[0], hp[1], gr, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,' + I + ')'; g.beginPath(); g.arc(hp[0], hp[1], S * 0.014, 0, TAU); g.fill();
    }
  }

  // App icon: dark tile + motion-graph ring + UN logo (white PNG).
  function drawIcon(g, S, phase, logo, opts) {
    opts = opts || {};
    g.clearRect(0, 0, S, S);
    if (opts.tile !== false) {
      var r = S * 0.225, m = opts.margin === undefined ? S * 0.08 : opts.margin, w = S - 2 * m;
      g.save(); g.beginPath();
      g.moveTo(m + r, m); g.arcTo(m + w, m, m + w, m + w, r); g.arcTo(m + w, m + w, m, m + w, r); g.arcTo(m, m + w, m, m, r); g.arcTo(m, m, m + w, m, r); g.closePath();
      var bg = g.createRadialGradient(S / 2, S * 0.45, S * 0.05, S / 2, S / 2, S * 0.62);
      bg.addColorStop(0, opts.palette === 'purple' ? '#140f1d' : '#17130f'); bg.addColorStop(1, '#050506');
      g.fillStyle = bg; g.fill(); g.clip();
      var halo = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.5);
      var hc = opts.palette === 'purple' ? '138,43,255' : '255,90,31'; halo.addColorStop(0, 'rgba(' + hc + ',0.12)'); halo.addColorStop(1, 'rgba(' + hc + ',0)');
      g.fillStyle = halo; g.fillRect(0, 0, S, S);
      g.restore();
    }
    draw(g, phase, { size: S, r: S * 0.3, wMin: S * 0.012, wMax: S * 0.052, palette: opts.palette });
    if (logo && logo.width) {
      var lw = S * (opts.logo || 0.42), lh = lw * logo.height / logo.width;
      g.drawImage(logo, (S - lw) / 2, (S - lh) / 2, lw, lh);
    }
  }

  root.UBFRing = { draw: draw, drawIcon: drawIcon, ease: ease };
})(typeof window !== 'undefined' ? window : globalThis);
