/* UBFlow – easing math and built-in presets. Pure logic, no DOM. Shared by the panel and the tests. */
(function (root) {
  'use strict';

  // Cubic bezier (CSS-style, P0=(0,0), P3=(1,1)). Returns y for a given x.
  function bezier(x1, y1, x2, y2) {
    function cx(t) { return 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t; }
    function cy(t) { return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t; }
    function dx(t) { return 3 * x1 * (1 - t) * (1 - t) + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var t = x, i;
      for (i = 0; i < 8; i++) { var d = dx(t); if (Math.abs(d) < 1e-6) break; t -= (cx(t) - x) / d; }
      if (t < 0 || t > 1 || Math.abs(cx(t) - x) > 1e-4) { // fall back to bisection
        var lo = 0, hi = 1; t = x;
        for (i = 0; i < 40; i++) { if (cx(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      }
      return cy(t);
    };
  }

  // Converts a normalized bezier into After Effects temporal ease values for one segment.
  // dv = value change of the segment (signed for 1D, distance for spatial), dt = seconds.
  function toAE(curve, dv, dt, spatial) {
    var x1 = clamp(curve[0], 0.001, 1), y1 = curve[1], x2 = clamp(curve[2], 0, 0.999), y2 = curve[3];
    var avg = dt > 0 ? dv / dt : 0;
    var outSpeed = (y1 / x1) * avg, inSpeed = ((1 - y2) / (1 - x2)) * avg;
    if (spatial) { outSpeed = Math.max(0, outSpeed); inSpeed = Math.max(0, inSpeed); }
    return {
      out: { speed: outSpeed, influence: clamp(x1 * 100, 0.1, 100) },
      'in': { speed: inSpeed, influence: clamp((1 - x2) * 100, 0.1, 100) }
    };
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // Built-in curves. Keyframe-based: [x1, y1, x2, y2]. AE's own Easy Ease = 33.33% influence, 0 speed.
  var EASE_PRESETS = [
    { id: 'easy', name: 'Easy Ease', group: 'Essentials', curve: [0.333, 0, 0.667, 1] },
    { id: 'smooth', name: 'Smooth', group: 'Essentials', curve: [0.45, 0, 0.55, 1] },
    { id: 'cinematic', name: 'Cinematic', group: 'Essentials', curve: [0.7, 0, 0.2, 1] },
    { id: 'snappy', name: 'Snappy', group: 'Essentials', curve: [0.85, 0, 0.1, 1] },
    { id: 'expoOut', name: 'Expo Out', group: 'Out', curve: [0.16, 1, 0.3, 1] },
    { id: 'cubicOut', name: 'Cubic Out', group: 'Out', curve: [0.33, 1, 0.68, 1] },
    { id: 'quartOut', name: 'Quart Out', group: 'Out', curve: [0.25, 1, 0.5, 1] },
    { id: 'expoIn', name: 'Expo In', group: 'In', curve: [0.7, 0, 0.84, 0] },
    { id: 'cubicIn', name: 'Cubic In', group: 'In', curve: [0.32, 0, 0.67, 0] },
    { id: 'expoInOut', name: 'Expo In Out', group: 'In Out', curve: [0.87, 0, 0.13, 1] },
    { id: 'cubicInOut', name: 'Cubic In Out', group: 'In Out', curve: [0.65, 0, 0.35, 1] },
    { id: 'backOut', name: 'Back Out', group: 'Overshoot', curve: [0.34, 1.56, 0.64, 1] },
    { id: 'backInOut', name: 'Back In Out', group: 'Overshoot', curve: [0.68, -0.6, 0.32, 1.6] },
    { id: 'linear', name: 'Linear', group: 'Essentials', curve: [0, 0, 1, 1], linear: true }
  ];

  // Expression-based motion (native, editable via Expression Controls on the layer).
  var PHYSICS_PRESETS = [
    { id: 'overshoot', name: 'Overshoot', kind: 'inertia', amp: 8, freq: 2, decay: 6 },
    { id: 'elastic', name: 'Elastic', kind: 'inertia', amp: 14, freq: 3.5, decay: 4 },
    { id: 'wobble', name: 'Soft Wobble', kind: 'inertia', amp: 5, freq: 1.4, decay: 3 },
    { id: 'bounce', name: 'Bounce', kind: 'bounce', elasticity: 65, gravity: 5000, bounces: 6 }
  ];

  // Text animations. Values describe the "hidden" state that characters animate from (In) or to (Out).
  // basedOn: chars | words | lines. softness: ramp width in % (low = sequential, high = all together).
  var TEXT_PRESETS = [
    { id: 'fadeUp', name: 'Fade Up', cat: 'Fade & Reveal', basedOn: 'chars', softness: 35, dur: 0.8, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, posY: 40 } },
    { id: 'softFade', name: 'Soft Fade', cat: 'Fade & Reveal', basedOn: 'chars', softness: 80, dur: 1.0, curve: [0.45, 0, 0.55, 1], p: { opacity: 0 } },
    { id: 'typewriter', name: 'Typewriter', cat: 'Fade & Reveal', basedOn: 'chars', softness: 1, dur: 1.0, curve: [0, 0, 1, 1], p: { opacity: 0 } },
    { id: 'wordRise', name: 'Word Rise', cat: 'Slide & Move', basedOn: 'words', softness: 40, dur: 0.9, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, posY: 80 } },
    { id: 'slideIn', name: 'Slide In', cat: 'Slide & Move', basedOn: 'chars', softness: 30, dur: 0.8, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, posX: 60 } },
    { id: 'lineLift', name: 'Line Lift', cat: 'Slide & Move', basedOn: 'lines', softness: 50, dur: 0.9, curve: [0.7, 0, 0.2, 1], p: { opacity: 0, posY: 60 } },
    { id: 'scalePop', name: 'Scale Pop', cat: 'Scale & Zoom', basedOn: 'chars', softness: 30, dur: 0.7, curve: [0.34, 1.56, 0.64, 1], p: { opacity: 0, scale: 0 } },
    { id: 'zoomOut', name: 'Zoom Settle', cat: 'Scale & Zoom', basedOn: 'chars', softness: 60, dur: 0.9, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, scale: 160 } },
    { id: 'focus', name: 'Focus', cat: 'Blur & Focus', basedOn: 'chars', softness: 50, dur: 1.0, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, blur: 24, scale: 108 } },
    { id: 'blurSlide', name: 'Blur Slide', cat: 'Blur & Focus', basedOn: 'words', softness: 45, dur: 0.9, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, blur: 16, posX: 40 } },
    { id: 'trackIn', name: 'Tracking In', cat: 'Tracking & Spacing', basedOn: 'chars', softness: 100, dur: 1.2, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, tracking: 60 } },
    { id: 'spin', name: 'Spin In', cat: 'Character', basedOn: 'chars', softness: 30, dur: 0.8, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, rotation: -45, posY: 20 } },
    { id: 'flipUp', name: 'Flip Up', cat: '3D Rotation', basedOn: 'chars', softness: 35, dur: 0.9, curve: [0.16, 1, 0.3, 1], p: { opacity: 0, rotX: -90 } },
    { id: 'springUp', name: 'Spring Up', cat: 'Spring & Overshoot', basedOn: 'chars', softness: 30, dur: 0.8, curve: [0.34, 1.56, 0.64, 1], p: { opacity: 0, posY: 50 } }
  ];

  function randomText(rng) {
    rng = rng || Math.random;
    var pick = function (a) { return a[Math.floor(rng() * a.length)]; };
    var p = { opacity: 0 };
    var moves = [function () { p.posY = pick([30, 50, 80, -40]); }, function () { p.posX = pick([40, 80, -60]); },
      function () { p.scale = pick([0, 60, 140]); }, function () { p.blur = pick([10, 20, 30]); },
      function () { p.rotation = pick([-30, 25, 60]); }, function () { p.tracking = pick([30, 60]); }];
    var n = 1 + Math.floor(rng() * 2), used = {};
    for (var i = 0; i < n; i++) { var k = Math.floor(rng() * moves.length); if (!used[k]) { used[k] = 1; moves[k](); } }
    var curves = EASE_PRESETS.filter(function (e) { return e.group === 'Out' || e.id === 'backOut' || e.id === 'cinematic'; });
    return { id: 'random', name: 'Random', cat: 'Random', basedOn: pick(['chars', 'chars', 'words', 'lines']),
      softness: pick([15, 30, 45, 70]), dur: pick([0.6, 0.8, 1.0, 1.2]), curve: pick(curves).curve.slice(), p: p };
  }

  root.UBFEase = { bezier: bezier, toAE: toAE, clamp: clamp, EASE_PRESETS: EASE_PRESETS,
    PHYSICS_PRESETS: PHYSICS_PRESETS, TEXT_PRESETS: TEXT_PRESETS, randomText: randomText };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.UBFEase;
})(typeof window !== 'undefined' ? window : globalThis);
