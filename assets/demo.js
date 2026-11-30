/* flow.uniquebaby.de – simulated After Effects for the live demo.
   The real flow panel runs in the iframe (app/index.html?demo=1) and sends its commands to window.flowDemo.
   This file answers them like After Effects would and shows the result in the comp viewer and timeline. */
(function () {
  'use strict';
  var E = window.UBFEase;
  var $ = function (s) { return document.querySelector(s); };
  var LABELS = ['#3a3a40', '#b53838', '#e4d84c', '#a9cbc7', '#e5bcc9', '#a9a9ca', '#e7c19e', '#b3c7b3', '#677de0', '#4aa44c', '#8e2c9a', '#e8920d', '#7f452a', '#f46dd6', '#3da2a5', '#a89677', '#1e401e'];
  var W = 960, H = 540, DUR = 6, FPS = 25;

  var comp = { name: 'KEEPITCOMIN – Main', motionBlur: false, shutter: 180, time: 1.2, playing: true };
  var uid = 1;
  function L(o) { o.id = uid++; o.in = o.in || 0; o.out = o.out === undefined ? DUR : o.out; o.anchor = o.anchor || [0.5, 0.5]; o.scale = o.scale || 1; o.rot = o.rot || 0; o.mb = false; o.curve = null; o.sel = !!o.sel; o.label = o.label || 0; return o; }
  var layers = [
    L({ name: 'KEEPITCOMIN', kind: 'text', label: 9, sel: true, w: 520, h: 110, keys: [{ t: 0.6, v: [480, 320] }, { t: 2.4, v: [480, 260] }], text: null }),
    L({ name: 'Orb', kind: 'shape', label: 10, sel: true, w: 120, h: 120, keys: [{ t: 0.4, v: [170, 400] }, { t: 2.2, v: [790, 400] }] }),
    L({ name: 'Glow', kind: 'solid', label: 5, w: 960, h: 540, pos: [480, 270] }),
    L({ name: 'Background', kind: 'bg', label: 0, w: 960, h: 540, pos: [480, 270] })
  ];
  var history = [];

  function sel() { return layers.filter(function (l) { return l.sel; }); }
  function need(n) { var s = sel(); if (s.length < (n || 1)) throw new Error(n > 1 ? 'Select at least ' + n + ' layers in the timeline.' : 'Select a layer in the timeline first.'); return s; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function ease(l, u) { if (!l.curve) return u; return E.bezier(l.curve[0], l.curve[1], l.curve[2], l.curve[3])(u); }
  function posAt(l, t) {
    if (l.frozen !== undefined) t = l.frozen;
    var k = l.keys; if (!k || !k.length) return (l.pos || [480, 270]).slice();
    if (t <= k[0].t) return k[0].v.slice(); if (t >= k[k.length - 1].t) return k[k.length - 1].v.slice();
    for (var i = 0; i < k.length - 1; i++) if (t >= k[i].t && t <= k[i + 1].t) {
      var u = ease(l, (t - k[i].t) / (k[i + 1].t - k[i].t));
      if (l.phys) u = Math.min(1.15, u + Math.sin(u * Math.PI * 2.5) * 0.08 * (1 - u));
      return [k[i].v[0] + (k[i + 1].v[0] - k[i].v[0]) * u, k[i].v[1] + (k[i + 1].v[1] - k[i].v[1]) * u];
    }
    return k[0].v.slice();
  }
  function bounds(l, t) { var p = posAt(l, t), w = l.w * l.scale, h = l.h * l.scale; return { x: p[0] - w * l.anchor[0], y: p[1] - h * l.anchor[1], w: w, h: h }; }
  function shift(l, dx, dy) { if (l.keys && l.keys.length) l.keys.forEach(function (k) { k.v = [k.v[0] + dx, k.v[1] + dy]; }); else l.pos = [(l.pos || [480, 270])[0] + dx, (l.pos || [480, 270])[1] + dy]; }
  function snapshot() { history.push(JSON.stringify(layers)); if (history.length > 30) history.shift(); }
  function add(o, above) { var l = L(o); var i = above ? layers.indexOf(above) : 0; layers.splice(Math.max(0, i), 0, l); return l; }

  /* ---------- commands (same names as the After Effects host script) ---------- */
  var C = {
    ctx: function () { return { host: 'AEFT', comp: comp.name, layers: sel().length, motionBlur: comp.motionBlur, shutterAngle: comp.shutter }; },
    ae_anchor: function (a) { var s = need(); s.forEach(function (l) { var t = comp.time, b = bounds(l, t), nx = b.x + b.w * a.x, ny = b.y + b.h * a.y, p = posAt(l, t); l.anchor = [a.x, a.y]; shift(l, nx - p[0], ny - p[1]); }); flash('anchor'); return 'Anchor moved on ' + plural(s.length, 'layer') + ' – nothing jumped'; },
    ae_center: function () { var s = need(); s.forEach(function (l) { var b = bounds(l, comp.time); shift(l, W / 2 - (b.x + b.w / 2), H / 2 - (b.y + b.h / 2)); }); return 'Centered ' + plural(s.length, 'layer'); },
    ae_fit: function (a) { var s = need(); s.forEach(function (l) { var f = a.mode === 'fill' ? Math.max(W / l.w, H / l.h) : Math.min(W / l.w, H / l.h); l.scale = f; var b = bounds(l, comp.time); shift(l, W / 2 - (b.x + b.w / 2), H / 2 - (b.y + b.h / 2)); }); return (a.mode === 'fill' ? 'Filled' : 'Fitted') + ' ' + plural(s.length, 'layer'); },
    ae_precompose: function () { var s = need(); var top = s[0], idx = layers.indexOf(top); layers = layers.filter(function (l) { return !l.sel; }); var p = L({ name: (s.length === 1 ? s[0].name : 'Precomp') + ' Comp', kind: 'precomp', label: 2, sel: true, w: 960, h: 540, pos: [480, 270], inner: s }); layers.splice(Math.min(idx, layers.length), 0, p); return 'Pre-composed ' + plural(s.length, 'layer'); },
    ae_duplicate: function () { var s = need(); s.forEach(function (l) { var c = JSON.parse(JSON.stringify(l)); c.id = uid++; c.name = l.name + ' 2'; c.sel = false; layers.splice(layers.indexOf(l), 0, c); }); return 'Duplicated ' + plural(s.length, 'layer'); },
    ae_split: function () { var s = need(), t = comp.time, n = 0; s.forEach(function (l) { if (t <= l.in || t >= l.out) return; var c = JSON.parse(JSON.stringify(l)); c.id = uid++; c.sel = false; l.out = t; c.in = t; layers.splice(layers.indexOf(l), 0, c); n++; }); if (!n) throw new Error('The playhead is not inside the selected layers.'); return 'Split ' + plural(n, 'layer') + ' at the playhead'; },
    ae_trim: function (a) { var s = need(), t = comp.time, n = 0; s.forEach(function (l) { if (a.side === 'in' && t < l.out) { l.in = t; n++; } if (a.side === 'out' && t > l.in) { l.out = t; n++; } }); return 'Trimmed ' + plural(n, 'layer'); },
    ae_toPlayhead: function (a) { var s = need(), t = comp.time; s.forEach(function (l) { var d = t - (a.edge === 'out' ? l.out : l.in); l.in += d; l.out += d; if (l.keys) l.keys.forEach(function (k) { k.t += d; }); }); return (a.edge === 'out' ? 'Out' : 'In') + ' point of ' + plural(s.length, 'layer') + ' moved to the playhead'; },
    ae_freeze: function () { var s = need(); s.forEach(function (l) { l.frozen = comp.time; }); return 'Froze ' + plural(s.length, 'layer') + ' at the playhead'; },
    ae_null: function (a) { var s = sel(), n = add({ name: 'Control', kind: 'null', label: 14, w: 60, h: 60, pos: [480, 270] }, s[0]); if (a.parent && s.length) { s.forEach(function (l) { l.parent = n.id; }); return 'Null created and ' + plural(s.length, 'layer') + ' parented'; } return 'Null created'; },
    ae_newLayer: function (a) { var m = { adjust: ['Adjustment Layer', 'adjust', 5], solid: ['Solid', 'solid2', 10], bg: ['Background', 'bg', 0], text: ['flow', 'text', 9], shape: ['Shape', 'shape', 8], camera: ['Camera', 'camera', 4], light: ['Light', 'light', 6] }[a.kind];
      var o = { name: m[0], kind: m[1], label: m[2], w: a.kind === 'text' ? 300 : a.kind === 'shape' ? 160 : 960, h: a.kind === 'text' ? 90 : a.kind === 'shape' ? 160 : 540, pos: [480, 270] };
      if (a.kind === 'bg') { layers.push(L(o)); } else add(o, sel()[0]); return m[0] + ' created'; },
    ae_parent: function () { var s = need(2); s.slice(1).forEach(function (l) { l.parent = s[0].id; }); return 'Parented ' + plural(s.length - 1, 'layer') + ' to “' + s[0].name + '”'; },
    ae_unparent: function () { var s = need(); s.forEach(function (l) { delete l.parent; }); return 'Unparented ' + plural(s.length, 'layer'); },
    ae_toggle: function (a) { var s = need(), on = !s[0][a.what]; s.forEach(function (l) { l[a.what] = on; }); return a.what.replace('locked', 'lock') + ' ' + (on ? 'on' : 'off') + ' for ' + plural(s.length, 'layer'); },
    ae_label: function (a) { var s = need(); s.forEach(function (l) { l.label = a.label; }); return 'Label set on ' + plural(s.length, 'layer'); },
    ae_ease: function (a) { var s = need().filter(function (l) { return l.keys && l.keys.length > 1; }); if (!s.length) throw new Error('Select a layer with keyframes (KEEPITCOMIN or Orb).'); s.forEach(function (l) { l.curve = a.linear ? null : a.curve; }); return 'Eased ' + plural(s.length * 2, 'keyframe') + ' – watch the motion'; },
    ae_readEase: function () { var l = need()[0]; if (!l.curve) throw new Error('These keyframes are linear.'); return { curve: l.curve }; },
    ae_physics: function (a) { var s = need().filter(function (l) { return l.keys; }); if (!s.length) throw new Error('Select a keyframed layer first.'); s.forEach(function (l) { l.phys = a.id; }); return a.name + ' added – sliders sit in Effect Controls'; },
    ae_removeExpr: function () { var s = need(); s.forEach(function (l) { delete l.phys; }); return 'Removed flow expressions'; },
    ae_cleanKeys: function () { need(); return 'No redundant keyframes found.'; },
    ae_motionBlur: function (a) { var s = need(); s.forEach(function (l) { l.mb = !!a.on; }); if (a.on) { comp.motionBlur = true; if (a.angle !== undefined) comp.shutter = a.angle; } return 'Motion blur ' + (a.on ? 'on' : 'off') + ' for ' + plural(s.length, 'layer') + (a.on ? ' · ' + comp.shutter + '° shutter' : ''); },
    ae_shutter: function (a) { comp.shutter = Math.max(0, Math.min(720, Math.round(a.angle))); return 'Shutter angle ' + comp.shutter + '° set in Composition Settings'; },
    ae_compMotionBlur: function (a) { comp.motionBlur = !!a.on; return { on: comp.motionBlur, msg: 'Composition motion blur ' + (comp.motionBlur ? 'on' : 'off') }; },
    ae_text: function (a) { var s = need().filter(function (l) { return l.kind === 'text'; }); if (!s.length) throw new Error('Select a text layer (KEEPITCOMIN).'); s.forEach(function (l) { l.text = { cfg: a, start: comp.time }; }); comp.time = Math.max(0, comp.time - 0.05); return (a.dir === 'out' ? 'Out' : 'In') + ' animation “' + a.name + '” applied – native text animator'; },
    ae_align: function (a) { var s = need(), t = comp.time, ref; var bs = s.map(function (l) { return bounds(l, t); });
      if (a.to === 'comp' || s.length === 1) ref = { l: 0, t: 0, r: W, b: H }; else ref = { l: Math.min.apply(0, bs.map(function (b) { return b.x; })), t: Math.min.apply(0, bs.map(function (b) { return b.y; })), r: Math.max.apply(0, bs.map(function (b) { return b.x + b.w; })), b: Math.max.apply(0, bs.map(function (b) { return b.y + b.h; })) };
      s.forEach(function (l, i) { var b = bs[i], dx = 0, dy = 0;
        if (a.edge === 'left') dx = ref.l - b.x; else if (a.edge === 'right') dx = ref.r - (b.x + b.w); else if (a.edge === 'hcenter') dx = (ref.l + ref.r) / 2 - (b.x + b.w / 2);
        else if (a.edge === 'top') dy = ref.t - b.y; else if (a.edge === 'bottom') dy = ref.b - (b.y + b.h); else dy = (ref.t + ref.b) / 2 - (b.y + b.h / 2); shift(l, dx, dy); });
      return 'Aligned ' + plural(s.length, 'layer'); },
    ae_distribute: function () { need(3); return 'Distributed the selection'; },
    ae_grid: function () { need(2); return 'Arranged in a grid'; },
    ae_stagger: function (a) { var s = need(2), step = (a.frames || 2) / FPS, base = s[0].in; s.forEach(function (l, i) { var d = base + i * step - l.in; l.in += d; l.out += d; if (l.keys) l.keys.forEach(function (k) { k.t += d; }); }); return 'Staggered ' + plural(s.length, 'layer') + ' by ' + (a.frames || 2) + ' frames'; },
    ae_sequence: function () { var s = need(2); for (var i = 1; i < s.length; i++) { var d = s[i - 1].out - s[i].in; s[i].in += d; s[i].out += d; } return 'Sequenced ' + plural(s.length, 'layer'); },
    ae_rename: function (a) { var s = need(); s.forEach(function (l, i) { if (a.mode === 'replace') { if (a.find) l.name = l.name.split(a.find).join(a.replace || ''); } else { var n = String((a.start || 1) + i); while (n.length < (a.pad || 2)) n = '0' + n; l.name = (a.base || 'Layer') + ' ' + n; } }); return 'Renamed ' + plural(s.length, 'layer'); },
    ae_select: function (a) { var n = 0; layers.forEach(function (l) { var k = l.kind === 'bg' || l.kind === 'solid2' ? 'solid' : l.kind === 'adjust' ? 'adjustment' : l.kind; l.sel = a.kind === 'similar' || a.kind === 'label' ? l.sel : k === a.kind; if (l.sel) n++; }); return 'Selected ' + plural(n, 'layer'); }
  };

  window.flowDemo = function (cmd, args) {
    var fn = C[cmd];
    if (!fn) return { ok: true, msg: 'Done' };
    try {
      if (cmd !== 'ctx' && cmd !== 'ae_readEase') snapshot();
      var r = fn(args || {}); if (typeof r === 'string') r = { msg: r }; r.ok = true;
      if (cmd !== 'ctx') renderTimeline();
      return r;
    } catch (e) { return { ok: false, error: e.message }; }
  };

  /* ---------- timeline ---------- */
  var rows = $('#rows'), ruler = $('#ruler'), ph = $('#tlph');
  function pct(t) { return (t / DUR * 100) + '%'; }
  function renderTimeline() {
    var h = '';
    layers.forEach(function (l, i) {
      var keys = (l.keys || []).map(function (k) { return '<i class="kf' + (l.curve ? ' eased' : '') + '" style="left:' + pct(k.t) + '"></i>'; }).join('');
      var par = l.parent ? layers.filter(function (x) { return x.id === l.parent; })[0] : null;
      h += '<div class="row' + (l.sel ? ' sel' : '') + '" data-id="' + l.id + '"><div class="meta"><span class="ix">' + (i + 1) + '</span><span class="lab" style="background:' + LABELS[l.label] + '"></span><span class="nm">' + l.name + (par ? ' <span style="color:#77777f">↳ ' + par.name + '</span>' : '') + '</span><span class="fx">' + (l.mb ? '<b class="on">MB</b>' : '') + (l.frozen !== undefined ? '<b>❄</b>' : '') + (l.phys ? '<b>fx</b>' : '') + (l.solo ? '<b>S</b>' : '') + (l.locked ? '<b>🔒</b>' : '') + '</span></div><div class="track"><div class="bar" style="left:' + pct(l.in) + ';width:' + pct(l.out - l.in) + ';background:' + LABELS[l.label] + '"></div>' + keys + '</div></div>';
    });
    rows.innerHTML = h;
  }
  rows.addEventListener('click', function (e) {
    var r = e.target.closest('.row'); if (!r) return;
    var id = +r.getAttribute('data-id');
    layers.forEach(function (l) { if (l.id === id) l.sel = (e.ctrlKey || e.metaKey) ? !l.sel : true; else if (!(e.ctrlKey || e.metaKey || e.shiftKey)) l.sel = false; });
    renderTimeline();
  });
  (function () { var h = ''; for (var s = 0; s <= DUR; s++) h += '<i style="--at:' + (s / DUR) + '">' + s + 's</i>'; ruler.innerHTML = h; })();
  function scrub(e) { var r = ruler.getBoundingClientRect(); var x = e.clientX - r.left - parseFloat(getComputedStyle(ruler).paddingLeft); var w = r.width - parseFloat(getComputedStyle(ruler).paddingLeft); comp.time = Math.max(0, Math.min(DUR, x / w * DUR)); comp.playing = false; $('#playBtn').textContent = '▶'; }
  ruler.addEventListener('pointerdown', function (e) { scrub(e); ruler.setPointerCapture(e.pointerId); ruler.onpointermove = scrub; });
  ruler.addEventListener('pointerup', function () { ruler.onpointermove = null; });
  $('#playBtn').addEventListener('click', function () { comp.playing = !comp.playing; this.textContent = comp.playing ? '❚❚' : '▶'; });
  addEventListener('keydown', function (e) { if (e.ctrlKey && e.key.toLowerCase() === 'z' && history.length && document.activeElement && document.activeElement.tagName !== 'IFRAME') { layers = JSON.parse(history.pop()); renderTimeline(); } });

  /* ---------- comp viewer ---------- */
  var cv = $('#viewer'), g = cv.getContext('2d'), flashT = 0, flashKind = '';
  function flash(k) { flashT = performance.now(); flashKind = k; }
  function drawLayer(l, t, alpha) {
    if (t < l.in || t > l.out || l.shy === 'hidden') return;
    var p = posAt(l, t), w = l.w * l.scale, h = l.h * l.scale, x = p[0] - w * l.anchor[0], y = p[1] - h * l.anchor[1];
    g.globalAlpha = alpha;
    if (l.kind === 'bg') { var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0c0a14'); gr.addColorStop(1, '#050506'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
    else if (l.kind === 'solid') { var rg = g.createRadialGradient(W * .5, H * .62, 10, W * .5, H * .62, 420); rg.addColorStop(0, 'rgba(138,43,255,.55)'); rg.addColorStop(1, 'rgba(138,43,255,0)'); g.fillStyle = rg; g.fillRect(x, y, w, h); }
    else if (l.kind === 'solid2') { g.fillStyle = 'rgba(138,43,255,.85)'; g.fillRect(x, y, w, h); }
    else if (l.kind === 'adjust') { g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x, y, w, h); }
    else if (l.kind === 'shape') { var og = g.createRadialGradient(p[0] - w * .15, p[1] - h * .2, 4, p[0], p[1], w / 2); og.addColorStop(0, '#f2e6ff'); og.addColorStop(.45, '#a45cff'); og.addColorStop(1, '#3a1cff'); g.fillStyle = og; g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, 7); g.fill(); }
    else if (l.kind === 'text') drawText(l, t, x, y, w, h, alpha);
    else if (l.kind === 'precomp') { (l.inner || []).forEach(function (il) { drawLayer(il, t, alpha); }); }
    else if (l.kind === 'null' || l.kind === 'camera' || l.kind === 'light') { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke(); }
    g.globalAlpha = 1;
  }
  function drawText(l, t, x, y, w, h, alpha) {
    var str = l.kind === 'text' && l.name.length < 18 ? l.name : 'KEEPITCOMIN';
    var size = Math.round(h * .78); g.font = '700 ' + size + 'px "Instrument Sans", sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#f4f4f6';
    var chars = str.split(''), widths = chars.map(function (c) { return g.measureText(c).width; }), total = widths.reduce(function (a, b) { return a + b - size * .02; }, 0);
    var cx = x + (w - total) / 2, cy = y + h / 2, a = l.text ? l.text.cfg : null, prog = 1;
    if (a) prog = Math.max(0, Math.min(1, (t - l.text.start) / (a.dur || .8)));
    var n = chars.length, soft = a ? Math.max(1, a.softness) : 1, yv = a ? E.bezier(a.curve[0], a.curve[1], a.curve[2], a.curve[3])(prog) : 1, off = -soft + (100 + soft) * yv;
    chars.forEach(function (ch, i) {
      var amt = 0;
      if (a) { var c = (i + .5) / n * 100, r = Math.max(0, Math.min(1, (c - off) / soft)); amt = a.dir === 'out' ? 1 - r : r; }
      var p = a ? a.p || {} : {};
      g.save(); g.globalAlpha = alpha * (1 + amt * (((p.opacity === undefined ? 100 : p.opacity) / 100) - 1));
      var sc = 1 + amt * (((p.scale === undefined ? 100 : p.scale) / 100) - 1);
      g.translate(cx + widths[i] / 2 + (p.posX || 0) * amt * .5, cy + (p.posY || 0) * amt * .5); g.rotate((p.rotation || 0) * amt * Math.PI / 180); g.scale(sc, sc * Math.cos((p.rotX || 0) * amt * Math.PI / 180));
      if (p.blur) g.filter = 'blur(' + (p.blur * amt * .4) + 'px)';
      g.fillText(ch, -widths[i] / 2, 0); g.restore();
      cx += widths[i] - size * .02 + (p.tracking || 0) * amt * .02;
    });
  }
  function frame(now) {
    requestAnimationFrame(frame);
    var vis = cv.getBoundingClientRect(); if (vis.bottom < 0 || vis.top > innerHeight) return;
    if (comp.playing) { comp.time += 1 / 60; if (comp.time > 3.2) comp.time = 0; }
    var t = comp.time;
    g.clearRect(0, 0, W, H);
    for (var i = layers.length - 1; i >= 0; i--) {
      var l = layers[i];
      if (layers.some(function (x) { return x.solo; }) && !l.solo && l.kind !== 'bg') continue;
      if (comp.motionBlur && l.mb && l.keys) { // real shutter: average samples across the open shutter
        var open = comp.shutter / 360 * (1 / FPS) * 3, N = 14;
        for (var s = 0; s < N; s++) drawLayer(l, t - open / 2 + open * s / (N - 1), 1.6 / N);
      } else drawLayer(l, t, 1);
    }
    // selection boxes + anchor points
    layers.forEach(function (l) {
      if (!l.sel || t < l.in || t > l.out || l.kind === 'bg') return;
      var b = bounds(l, t); g.strokeStyle = 'rgba(164,92,255,.9)'; g.lineWidth = 1; g.setLineDash([5, 4]); g.strokeRect(b.x, b.y, b.w, b.h); g.setLineDash([]);
      var ax = b.x + b.w * l.anchor[0], ay = b.y + b.h * l.anchor[1], pulse = Math.max(0, 1 - (now - flashT) / 700);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(ax, ay, 6 + pulse * 14, 0, 7); g.moveTo(ax - 11, ay); g.lineTo(ax + 11, ay); g.moveTo(ax, ay - 11); g.lineTo(ax, ay + 11); g.stroke();
    });
    var f = Math.round(t * FPS); $('#tc').textContent = '0:00:' + ('0' + Math.floor(f / FPS)).slice(-2) + ':' + ('0' + (f % FPS)).slice(-2);
    $('#mbInfo').textContent = comp.motionBlur ? 'Motion blur on · ' + comp.shutter + '°' : 'Motion blur off';
    ph.style.left = 'calc(var(--lp) + (100% - var(--lp)) * ' + (t / DUR) + ')';
  }
  renderTimeline();
  requestAnimationFrame(frame);
})();
