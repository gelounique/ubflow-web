/* flow (UBFlow) panel – UI and command layer. All user-facing text is English. */
(function () {
  'use strict';
  var E = window.UBFEase, S = window.UBFStore, D = S.data;
  var VERSION = '0.2.1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---------- host bridge ---------- */
  var CEP = window.__adobe_cep__;
  var HOST = 'AEFT';
  if (CEP) { try { HOST = JSON.parse(CEP.getHostEnvironment()).appName; } catch (e) {} }
  else { var m = /host=(\w+)/.exec(location.search); if (m) HOST = m[1]; }
  var IS_AE = HOST === 'AEFT';
  var CALL = window.UBF_TEST_CALL || null; // only set by the screenshot harness
  // Website demo (flow.uniquebaby.de): outside Adobe, ?demo=1 routes commands to the page's simulated After Effects.
  var DEMO = !CEP && /[?&]demo=1/.test(location.search);
  if (DEMO) { try { if (window.parent !== window && window.parent.flowDemo) CALL = function (c, a) { return window.parent.flowDemo(c, a); }; } catch (e) {} document.documentElement.classList.add('demo'); }

  function call(cmd, args) {
    return new Promise(function (res) {
      if (CALL) { res(CALL(cmd, args || {})); return; }
      if (!CEP) { res({ ok: false, error: 'Not connected – open flow inside After Effects or Premiere Pro.' }); return; }
      CEP.evalScript('ubf(' + JSON.stringify(cmd) + ',' + JSON.stringify(args || {}) + ')', function (r) {
        try { res(JSON.parse(r)); } catch (e) { res({ ok: false, error: r === 'EvalScript error.' ? 'Host script error – please restart the app.' : String(r) }); }
      });
    });
  }

  var toastT;
  function toast(msg, err) {
    var t = $('#toast');
    $('#toastMsg').textContent = msg;
    t.classList.toggle('err', !!err); $('.ic', t).textContent = err ? '!' : '✓';
    t.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, err ? 5200 : 2600);
  }
  window.UBFToast = toast;

  function run(cmd, el) {
    if (el) el.classList.add('busy');
    burst();
    return call(cmd.fn, typeof cmd.args === 'function' ? cmd.args() : cmd.args).then(function (r) {
      if (el) { el.classList.remove('busy', 'ok', 'fail'); void el.offsetWidth; el.classList.add(r.ok ? 'ok' : 'fail'); setTimeout(function () { el.classList.remove('ok', 'fail'); }, 750); }
      if (r.ok) toast(r.msg || cmd.name); else toast(r.error || 'Something went wrong.', true);
      pollCtx();
      return r;
    });
  }

  /* ---------- command registry (palette + shortcuts use this) ---------- */
  var LABEL_COLORS;
  var CMDS = [];
  function reg(id, name, module, ic, fn, args, host) { var c = { id: id, name: name, module: module, icon: ic, fn: fn, args: args, host: host || 'AEFT' }; CMDS.push(c); return c; }
  function cmd(id) { for (var i = 0; i < CMDS.length; i++) if (CMDS[i].id === id) return CMDS[i]; return null; }

  var ANCH = [['Top Left', 0, 0], ['Top', .5, 0], ['Top Right', 1, 0], ['Left', 0, .5], ['Center', .5, .5], ['Right', 1, .5], ['Bottom Left', 0, 1], ['Bottom', .5, 1], ['Bottom Right', 1, 1]];
  ANCH.forEach(function (a) { reg('anchor.' + a[0].toLowerCase().replace(' ', ''), 'Anchor Point: ' + a[0], 'Quick', 'center', 'ae_anchor', { x: a[1], y: a[2] }); });
  var EASY = [0.333, 0, 0.667, 1];
  var QUICK = [
    reg('quick.center', 'Center in Composition', 'Quick', 'center', 'ae_center'),
    reg('quick.precomp', 'Pre-compose', 'Quick', 'precomp', 'ae_precompose'),
    reg('quick.duplicate', 'Duplicate', 'Quick', 'duplicate', 'ae_duplicate'),
    reg('quick.split', 'Split at Playhead', 'Quick', 'split', 'ae_split'),
    reg('quick.trimIn', 'Trim In to Playhead', 'Quick', 'trimIn', 'ae_trim', { side: 'in' }),
    reg('quick.trimOut', 'Trim Out to Playhead', 'Quick', 'trimOut', 'ae_trim', { side: 'out' }),
    reg('quick.toPlayhead', 'Move to Playhead', 'Quick', 'playhead', 'ae_toPlayhead'),
    reg('quick.nullParent', 'Null + Parent', 'Quick', 'nullParent', 'ae_null', { parent: true }),
    reg('quick.null', 'Create Null', 'Quick', 'nullObj', 'ae_null', { parent: false }),
    reg('quick.parent', 'Parent to First Selected', 'Quick', 'parent', 'ae_parent'),
    reg('quick.unparent', 'Unparent', 'Quick', 'unparent', 'ae_unparent'),
    reg('quick.solo', 'Toggle Solo', 'Quick', 'solo', 'ae_toggle', { what: 'solo' }),
    reg('quick.lock', 'Toggle Lock', 'Quick', 'lock', 'ae_toggle', { what: 'locked' }),
    reg('quick.shy', 'Toggle Shy', 'Quick', 'shy', 'ae_toggle', { what: 'shy' })
  ];
  var TIME = [
    reg('time.in', 'Move In Point to Playhead', 'Quick', 'timeIn', 'ae_toPlayhead', { edge: 'in' }),
    reg('time.out', 'Move Out Point to Playhead', 'Quick', 'timeOut', 'ae_toPlayhead', { edge: 'out' }),
    cmd('quick.trimIn'), cmd('quick.trimOut'), cmd('quick.split'),
    reg('time.freeze', 'Freeze Frame at Playhead', 'Quick', 'freeze', 'ae_freeze')
  ];
  var TRANSFORM = [cmd('quick.precomp'), cmd('quick.center'),
    reg('tx.fit', 'Fit to Composition', 'Quick', 'fit', 'ae_fit', { mode: 'fit' }),
    reg('tx.fill', 'Fill Composition', 'Quick', 'fill', 'ae_fit', { mode: 'fill' })];
  var CREATE = [cmd('quick.nullParent'),
    reg('new.adjust', 'New Adjustment Layer', 'Quick', 'adjust', 'ae_newLayer', { kind: 'adjust' }),
    reg('new.solid', 'New Solid', 'Quick', 'solid', 'ae_newLayer', { kind: 'solid' }),
    reg('new.bg', 'New Background', 'Quick', 'bg', 'ae_newLayer', { kind: 'bg' }),
    reg('new.text', 'New Text Layer', 'Quick', 'textNew', 'ae_newLayer', { kind: 'text' }),
    reg('new.shape', 'New Shape Layer', 'Quick', 'shape', 'ae_newLayer', { kind: 'shape' }),
    reg('new.camera', 'New Camera', 'Quick', 'camera', 'ae_newLayer', { kind: 'camera' }),
    reg('new.light', 'New Light', 'Quick', 'light', 'ae_newLayer', { kind: 'light' })];
  var LAYERQ = [cmd('quick.duplicate'), cmd('quick.null'), cmd('quick.parent'), cmd('quick.unparent'), cmd('quick.solo'), cmd('quick.lock'), cmd('quick.shy')];
  var QEASE = [
    reg('ease.easy', 'Easy Ease', 'Quick', 'easyEase', 'ae_ease', { curve: EASY, mode: 'both' }),
    reg('ease.in', 'Easy Ease In', 'Quick', 'easeIn', 'ae_ease', { curve: EASY, mode: 'in' }),
    reg('ease.out', 'Easy Ease Out', 'Quick', 'easeOut', 'ae_ease', { curve: EASY, mode: 'out' })
  ];
  var PR = [
    reg('pr.enable', 'Enable / Disable Clips', 'Quick', 'enable', 'pr_toggleEnable', null, 'PPRO'),
    reg('pr.ripple', 'Ripple Delete', 'Quick', 'ripple', 'pr_rippleDelete', null, 'PPRO'),
    reg('pr.addEdit', 'Add Edit (All Tracks)', 'Quick', 'razor', 'pr_addEdit', null, 'PPRO'),
    reg('pr.marker', 'Add Marker at Playhead', 'Quick', 'marker', 'pr_marker', null, 'PPRO')
  ];

  /* ---------- motion blur state ---------- */
  var mb = { angle: D.settings.shutter || 180, compOn: null, compAngle: null };
  reg('mb.on', 'Motion Blur: On for Selected Layers', 'Motion Blur', 'blur', 'ae_motionBlur', function () { return { on: true, angle: mb.angle }; });
  reg('mb.off', 'Motion Blur: Off for Selected Layers', 'Motion Blur', 'blur', 'ae_motionBlur', { on: false });
  reg('mb.angle', 'Motion Blur: Set Shutter Angle', 'Motion Blur', 'blur', 'ae_shutter', function () { return { angle: mb.angle }; });
  reg('pr.mb', 'Motion Blur: Apply to Selected Clips', 'Motion Blur', 'blur', 'pr_motionBlur', function () { return { angle: mb.angle }; }, 'PPRO');
  reg('pr.mbOff', 'Motion Blur: Off for Selected Clips', 'Motion Blur', 'blur', 'pr_motionBlur', { angle: 0 }, 'PPRO');

  /* ---------- UNIQUEBABY hover (same mechanism as uniquebaby.de): difference circle from the cursor ----------
     The circle grows from the entry point and shrinks toward the exit point; only .btn gets the magnetic pull.
     Purple "on" states are skipped – difference would turn purple into green. */
  var HX = '.btn,.tile,.chip:not(.on),.anchor button,.pcard:not(.on),.tcard:not(.on),.iconbtn,.seg button:not(.on)';
  function hxPos(el, e) { var r = el.getBoundingClientRect(); el.style.setProperty('--x', (e.clientX - r.left) + 'px'); el.style.setProperty('--y', (e.clientY - r.top) + 'px'); el.style.setProperty('--d', (Math.hypot(r.width, r.height) * 2.2) + 'px'); return r; }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch') return;
    var el = e.target.closest && e.target.closest(HX); if (!el || el.contains(e.relatedTarget)) return;
    if (!el.querySelector(':scope>.hx')) { var sp = document.createElement('span'); sp.className = 'hx'; sp.setAttribute('aria-hidden', 'true'); el.appendChild(sp); }
    hxPos(el, e); requestAnimationFrame(function () { el.classList.add('hx-on'); });
  });
  document.addEventListener('pointerout', function (e) {
    var el = e.target.closest && e.target.closest(HX); if (!el || el.contains(e.relatedTarget)) return;
    hxPos(el, e); el.classList.remove('hx-on'); el.style.transform = '';
  });
  var magEl = null, mx = 0, my = 0, mraf = 0;
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var el = e.target.closest && e.target.closest('.btn'); if (!el) return;
    magEl = el; mx = e.clientX; my = e.clientY;
    if (!mraf) mraf = requestAnimationFrame(function () { mraf = 0; if (!magEl) return; var r = magEl.getBoundingClientRect(); if (r.width > 260) return;
      magEl.style.transform = 'translate(' + ((mx - r.left - r.width / 2) * .12).toFixed(1) + 'px,' + ((my - r.top - r.height / 2) * .2).toFixed(1) + 'px)'; });
  }, { passive: true });

  function tile(c) { return '<button class="tile" data-cmd="' + c.id + '" title="' + esc(c.name) + (D.shortcuts[c.id] ? '  (' + D.shortcuts[c.id] + ')' : '') + '">' + icon(c.icon) + '<span>' + esc(shortName(c.name, c.id)) + '</span></button>'; }
  var SHORT = { 'time.in': 'In', 'time.out': 'Out', 'quick.trimIn': 'Trim in', 'quick.trimOut': 'Trim out', 'quick.split': 'Split', 'time.freeze': 'Freeze', 'tx.fit': 'Fit', 'tx.fill': 'Fill', 'quick.nullParent': 'Null + parent', 'new.adjust': 'Adjust', 'new.solid': 'Solid', 'new.bg': 'Bg', 'new.text': 'Text', 'new.shape': 'Shape', 'new.camera': 'Camera', 'new.light': 'Light', 'quick.precomp': 'Precomp', 'quick.null': 'Null', 'ease.easy': 'Easy ease', 'ease.in': 'Ease in', 'ease.out': 'Ease out' };
  function shortName(n, id) { if (id && SHORT[id]) return SHORT[id]; return n.replace('Toggle ', '').replace(' to Playhead', '').replace('Parent to First Selected', 'Parent').replace('Center in Composition', 'Center').replace(' (All Tracks)', '').replace(' at Playhead', '').replace('Enable / Disable Clips', 'Enable / Disable'); }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-cmd]'); if (!t) return;
    if (t.parentNode && t.parentNode.classList.contains('anchor')) { $$('button', t.parentNode).forEach(function (b) { b.classList.toggle('cur', b === t); }); }
    var c = cmd(t.getAttribute('data-cmd')); if (c) run(c, t);
  });

  /* ---------- navigation ---------- */
  var TABS = IS_AE
    ? [['quick', 'Quick', 'quick'], ['ease', 'Ease', 'ease'], ['text', 'Text', 'text'], ['layers', 'Layers', 'layers'], ['keys', 'Shortcuts', 'keyboard']]
    : [['quick', 'Quick', 'quick'], ['keys', 'Shortcuts', 'keyboard']];
  $('#nav').insertAdjacentHTML('beforeend', TABS.map(function (t) { return '<button data-tab="' + t[0] + '">' + icon(t[2], 17) + t[1] + '</button>'; }).join(''));
  var current = 'quick';
  function show(tab) {
    if (tab !== 'settings' && !TABS.some(function (t) { return t[0] === tab; })) tab = 'quick';
    current = tab;
    $$('#nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    $('#openSettings').classList.toggle('on', tab === 'settings');
    moveInd();
    $$('.view').forEach(function (v) { v.classList.toggle('on', v.id === 'v-' + tab); });
    $('#main').scrollTop = 0;
    D.settings.lastTab = tab; S.save();
    if (tab === 'keys') renderKeys();
    if (tab === 'settings') renderSettings();
    if (tab === 'ease') setTimeout(drawGraph, 0);
  }
  function moveInd() {
    var b = $('#nav button.on'), ind = $('#navInd');
    if (!b) { ind.style.opacity = 0; return; }
    ind.style.opacity = 1; ind.style.width = b.offsetWidth + 'px'; ind.style.transform = 'translateX(' + (b.offsetLeft - 4) + 'px)';
  }
  $('#nav').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) show(b.getAttribute('data-tab')); });
  $('#openPalette').innerHTML = icon('search', 16);
  $('#openSettings').innerHTML = icon('settings', 16);
  $('#openSettings').onclick = function () { show(current === 'settings' ? (D.settings.prevTab || 'quick') : (D.settings.prevTab = current, 'settings')); };
  window.addEventListener('resize', function () { moveInd(); drawGraph(); });

  /* ---------- context ---------- */
  var ctxInfo = {};
  function pollCtx() {
    call('ctx').then(function (r) {
      var el = $('#ctx'), tx = $('#ctxText');
      el.classList.toggle('off', !r.ok);
      ctxInfo = r.ok ? r : {};
      if (!r.ok) { tx.textContent = CEP ? 'Host busy' : 'Not connected'; updateHero(); return; }
      tx.textContent = r.host === 'AEFT'
        ? (r.comp ? r.comp + ', ' + r.layers + ' sel' : 'No composition open')
        : (r.sequence ? r.sequence + ', ' + r.clips + ' sel' : 'No sequence open');
      if (r.host === 'AEFT' && r.comp) { mb.compOn = r.motionBlur; mb.compAngle = r.shutterAngle; }
      updateHero(); updateMB(true);
    });
  }

  // collapsible section (state remembered per section)
  var CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  function card(title, num, body, framed) {
    var id = title.replace(/\W/g, ''), closed = D.settings.closed && D.settings.closed[id];
    return '<div class="sec' + (closed ? ' closed' : '') + (framed ? ' card-like' : '') + '" data-sec="' + id + '"><div class="sec-h">' + CHEV + '<span class="ttl">' + title + '</span><span class="line"></span><span class="num">' + num + '</span></div><div class="sec-b">' + body + '</div></div>';
  }
  document.addEventListener('click', function (e) {
    var h = e.target.closest && e.target.closest('.sec-h'); if (!h) return;
    var sec = h.parentNode, id = sec.getAttribute('data-sec'); sec.classList.toggle('closed');
    D.settings.closed = D.settings.closed || {}; if (sec.classList.contains('closed')) D.settings.closed[id] = 1; else delete D.settings.closed[id]; S.save();
    if (!sec.classList.contains('closed')) setTimeout(drawGraph, 60);
  });

  /* =================================================================
   *  QUICK
   * ================================================================= */
  var hero = null;
  function heroHtml() {
    return '<div class="card hero"><canvas id="heroCv"></canvas><div class="hcopy"><div class="big claim">Less clicking.<br><span>More creating.</span></div><div class="meta" id="heroMeta"></div></div></div>';
  }
  function updateHero() {
    var m = $('#heroMeta'); if (!m) return;
    var on = !!ctxInfo.host, parts = [];
    if (!on) parts.push('<span class="pill off"><i></i>' + (CEP ? 'Waiting for host' : 'Not connected') + '</span>');
    else if (ctxInfo.host === 'AEFT') {
      parts.push('<span class="pill"><i></i>' + esc(ctxInfo.comp || 'No composition') + '</span>');
      if (ctxInfo.comp) parts.push('<span class="pill">' + ctxInfo.layers + ' selected</span>');
    } else {
      parts.push('<span class="pill"><i></i>' + esc(ctxInfo.sequence || 'No sequence') + '</span>');
      if (ctxInfo.sequence) parts.push('<span class="pill">' + ctxInfo.clips + ' clips selected</span>');
    }
    m.innerHTML = parts.join('');
  }
  function mbHtml() {
    var presets = [90, 180, 270, 360];
    return card('Motion blur', IS_AE ? '04' : '02',
      '<div class="mb"><div class="dial" id="mbDial"></div><div class="mb-side">' +
      (IS_AE
        ? '<div class="mb-row"><span class="hint"><b>Composition switch</b><br><span id="mbState">–</span></span><div class="switch" id="mbSwitch" title="Composition motion blur"></div></div>'
        : '<span class="hint">Adds a <b>Transform</b> effect with your shutter angle to the selected clips – the Premiere way to get real motion blur.</span>') +
      '<div class="chips" id="mbPresets">' + presets.map(function (p) { return '<button class="chip" data-a="' + p + '">' + p + '°</button>'; }).join('') + '</div></div></div>' +
      '<div class="field" style="margin-top:10px"><label>Shutter angle</label><input type="range" id="mbRange" min="0" max="720" step="1" value="' + mb.angle + '"><output id="mbOut">' + mb.angle + '°</output></div>' +
      (IS_AE
        ? '<div class="split" style="margin-top:8px"><button class="btn primary" data-cmd="mb.on">Apply motion blur →</button><button class="btn ghost" data-cmd="mb.angle">Set angle only</button></div>' +
          '<p class="hint" style="margin-top:8px">Turns on motion blur for the selected layers and the composition, and writes the shutter angle into Composition Settings › Advanced (phase = −angle/2). <a class="tl" data-cmd="mb.off">Turn off for selected layers</a></p>'
        : '<div class="split" style="margin-top:8px"><button class="btn primary" data-cmd="pr.mb">Apply to clips →</button><button class="btn ghost" data-cmd="pr.mbOff">Remove blur</button></div>' +
          '<p class="hint" style="margin-top:8px">Premiere has no project-wide shutter angle, so flow sets it per clip. Uses Premiere\'s QE scripting layer.</p>'));
  }
  function dialSvg(a) {
    var r = 30, c = 37, ang = Math.min(720, a), f = Math.min(1, ang / 360), f2 = Math.max(0, (ang - 360) / 360);
    function arc(frac, rr) { if (frac <= 0) return ''; if (frac >= 1) return '<circle cx="' + c + '" cy="' + c + '" r="' + rr + '"/>'; var e = -Math.PI / 2 + frac * Math.PI * 2, x = c + rr * Math.cos(e), y = c + rr * Math.sin(e); return '<path d="M' + c + ' ' + (c - rr) + ' A' + rr + ' ' + rr + ' 0 ' + (frac > .5 ? 1 : 0) + ' 1 ' + x.toFixed(2) + ' ' + y.toFixed(2) + '"/>'; }
    return '<svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="30" fill="none" stroke="rgba(244,244,246,.08)" stroke-width="6"/>' +
      '<g fill="none" stroke="url(#mbg)" stroke-width="6" stroke-linecap="round">' + arc(f, r) + '</g>' +
      '<g fill="none" stroke="#f4f4f6" stroke-width="2.5" stroke-linecap="round">' + arc(f2, 22) + '</g>' +
      '<defs><linearGradient id="mbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1cff"/><stop offset=".5" stop-color="#8a2bff"/><stop offset="1" stop-color="#ff3ec8"/></linearGradient></defs></svg>' +
      '<b><span>' + Math.round(a) + '°<small>shutter</small></span></b>';
  }
  function updateMB(fromHost) {
    var d = $('#mbDial'); if (!d) return;
    d.innerHTML = dialSvg(mb.angle);
    var rg = $('#mbRange'); if (rg) { rg.style.setProperty('--p', (mb.angle / 720 * 100) + '%'); }
    $$('#mbPresets .chip').forEach(function (c) { c.classList.toggle('on', Number(c.getAttribute('data-a')) === mb.angle); });
    var st = $('#mbState'), sw = $('#mbSwitch');
    if (st) st.textContent = mb.compOn === null || mb.compOn === undefined ? 'Open a composition' : (mb.compOn ? 'On' : 'Off') + (mb.compAngle !== undefined && mb.compAngle !== null ? ' · comp angle ' + Math.round(mb.compAngle) + '°' : '');
    if (sw) sw.classList.toggle('on', !!mb.compOn);
  }
  function setAngle(a) { mb.angle = Math.max(0, Math.min(720, Math.round(a))); D.settings.shutter = mb.angle; S.save(); var rg = $('#mbRange'); if (rg) rg.value = mb.angle; $('#mbOut').textContent = mb.angle + '°'; updateMB(); }
  function bindMB() {
    $('#mbRange').oninput = function () { setAngle(Number(this.value)); };
    $('#mbPresets').onclick = function (e) { var b = e.target.closest('.chip'); if (b) setAngle(Number(b.getAttribute('data-a'))); };
    var sw = $('#mbSwitch');
    if (sw) sw.onclick = function () { burst(); call('ae_compMotionBlur', { on: !mb.compOn }).then(function (r) { if (r.ok) { mb.compOn = r.on; updateMB(); toast(r.msg); } else toast(r.error, true); }); };
    updateMB();
  }

  function renderQuick() {
    var v = $('#v-quick');
    if (!IS_AE) {
      v.innerHTML = heroHtml() + mbHtml() +
        card('Clips', '03', '<div class="tiles">' + PR.map(tile).join('') + '</div><p class="hint" style="margin-top:10px">Works on the clips selected in the active sequence. Nest, Speed and Audio Gain follow with Premiere\'s newer API.</p>');
    } else {
      var grid = ANCH.map(function (a) { return '<button data-cmd="anchor.' + a[0].toLowerCase().replace(' ', '') + '" title="Anchor: ' + a[0] + '"' + (a[0] === 'Center' ? ' class="cur"' : '') + '><i></i></button>'; }).join('');
      v.innerHTML = heroHtml() +
        card('Time', '01', '<div class="tiles">' + TIME.map(tile).join('') + '</div>') +
        card('Transform', '02', '<div class="tx-grid"><div class="anchor" title="Anchor point – the layer never jumps">' + grid + '</div><div class="tiles">' + TRANSFORM.map(tile).join('') + '</div></div>') +
        card('Create', '03', '<div class="tiles">' + CREATE.map(tile).join('') + '</div>') +
        mbHtml() +
        card('Keyframes', '05', '<div class="tiles">' + QEASE.map(tile).join('') + '</div>') +
        card('Layer', '06', '<div class="tiles">' + LAYERQ.map(tile).join('') + '</div>') +
        card('Labels', '07', '<div class="swatches">' + LABEL_COLORS.slice(1).map(function (c, i) { return '<button data-cmd="label.' + (i + 1) + '" style="background:' + c + '" title="Label ' + (i + 1) + '"></button>'; }).join('') + '<button data-cmd="label.0" style="background:#1d1d24" title="No label"></button></div>');
    }
    bindMB(); updateHero();
    if (window.UBFHero) { hero = new UBFHero($('#heroCv'), function () { return ease.curve; }); if (!hero.ok) hero = null; }
  }

  /* =================================================================
   *  EASE STUDIO
   * ================================================================= */
  var ease = { curve: [0.16, 1, 0.3, 1], id: 'expoOut', mode: 'both', filter: 'all' };
  var cv, ctx2, drag = -1;
  function allEase() { return E.EASE_PRESETS.concat(D.easePresets.map(function (p) { p.mine = true; return p; })); }
  function curvePath(c, w, h, pad) {
    var lo = Math.min(0, c[1], c[3]), hi = Math.max(1, c[1], c[3]), sy = (h - pad * 2) / (hi - lo);
    var y = function (v) { return h - pad - (v - lo) * sy; };
    return 'M' + pad + ',' + y(0) + ' C' + (pad + c[0] * (w - pad * 2)) + ',' + y(c[1]) + ' ' + (pad + c[2] * (w - pad * 2)) + ',' + y(c[3]) + ' ' + (w - pad) + ',' + y(1);
  }
  // shared preset bar: filter chips + "save" that only opens when needed
  function presetBar(id) {
    return '<div class="chips" id="' + id + 'F" style="margin-bottom:10px"><button class="chip" data-f="all">All</button><button class="chip" data-f="fav">★ Favorites</button><button class="chip" data-f="mine">My presets</button>' +
      '<button class="chip" data-save="' + id + '" style="margin-left:auto">' + icon('plus', 12) + ' Save current</button></div>' +
      '<div class="saverow savebox" id="' + id + 'Save"><input class="inp" placeholder="Name your preset" maxlength="40"><button class="btn primary sm" data-ok>Save</button><button class="btn ghost sm" data-cancel>Cancel</button></div>';
  }
  function bindPresetBar(id, getFilter, setFilter, onSave) {
    var bar = $('#' + id + 'F'), box = $('#' + id + 'Save'), inp = $('input', box);
    function sync() { $$('.chip[data-f]', bar).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-f') === getFilter()); }); }
    bar.onclick = function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      if (b.hasAttribute('data-save')) { box.classList.add('on'); inp.value = ''; setTimeout(function () { inp.focus(); }, 20); return; }
      setFilter(b.getAttribute('data-f')); sync();
    };
    function save() { var n = inp.value.trim(); if (!n) { inp.focus(); return; } onSave(n); box.classList.remove('on'); setFilter('mine'); sync(); }
    $('[data-ok]', box).onclick = save; $('[data-cancel]', box).onclick = function () { box.classList.remove('on'); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') save(); if (e.key === 'Escape') box.classList.remove('on'); };
    sync();
  }
  function renderEase() {
    $('#v-ease').innerHTML =
      card('Graph', '01', '<div class="graph"><canvas id="cv" height="190"></canvas><div class="vals" id="cvals"></div></div>' +
        '<div class="preview"><div class="track" id="trk"><b></b></div><div class="scalebox" id="scb"><b></b></div></div>' +
        '<div class="seg" id="emode" style="margin-top:9px"><button data-m="both">In + Out</button><button data-m="in">In only</button><button data-m="out">Out only</button></div>' +
        '<div class="row" style="margin-top:8px"><button class="btn primary" id="eApply">Apply to keyframes →</button><button class="btn ghost sm" id="eRead" title="Read the curve from the selected keyframes">' + icon('read', 14) + ' Read</button></div>' +
        '<div class="field" style="margin-top:6px"><label>Bezier</label><input class="inp" id="bz" spellcheck="false" title="cubic-bezier(x1, y1, x2, y2) – type or paste"></div>') +
      card('Curves', '02', presetBar('ep') + '<div class="presets" id="eplist"></div><p class="hint" style="margin-top:9px">Click to load · double-click to apply · ★ to pin.</p>') +
      card('Physics', '03', '<p class="hint" style="margin-bottom:10px">Native expressions with sliders in Effect Controls. Select keyframed properties first.</p><div class="tiles">' +
        E.PHYSICS_PRESETS.map(function (p) { return '<button class="tile" data-cmd="phys.' + p.id + '">' + icon('physics') + '<span>' + p.name + '</span></button>'; }).join('') +
        '<button class="tile" data-cmd="ease.removeExpr">' + icon('clean') + '<span>Remove</span></button></div>') +
      card('Cleanup', '04', '<div class="tiles"><button class="tile" data-cmd="keys.clean">' + icon('clean') + '<span>Remove redundant keys</span></button></div>');

    cv = $('#cv'); ctx2 = cv.getContext('2d');
    cv.addEventListener('pointerdown', function (e) {
      var p = toCurve(e), d1 = dist(p, ease.curve[0], ease.curve[1]), d2 = dist(p, ease.curve[2], ease.curve[3]);
      drag = d1 < d2 ? 0 : 2; cv.setPointerCapture(e.pointerId); move(e);
    });
    cv.addEventListener('pointermove', function (e) { if (drag >= 0) move(e); });
    cv.addEventListener('pointerup', function () { drag = -1; ease.id = null; renderEaseList(); });
    function move(e) { var p = toCurve(e); ease.curve[drag] = E.clamp(p[0], 0, 1); ease.curve[drag + 1] = E.clamp(p[1], -0.6, 1.6); updateEase(); }
    $('#bz').addEventListener('change', function () {
      var n = this.value.match(/-?\d*\.?\d+/g);
      if (n && n.length >= 4) { ease.curve = n.slice(0, 4).map(Number); ease.curve[0] = E.clamp(ease.curve[0], 0, 1); ease.curve[2] = E.clamp(ease.curve[2], 0, 1); ease.id = null; updateEase(); renderEaseList(); }
      else toast('Use four numbers, e.g. 0.16, 1, 0.3, 1', true);
    });
    $('#emode').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ease.mode = b.getAttribute('data-m'); segOn('#emode', 'data-m', ease.mode); });
    segOn('#emode', 'data-m', ease.mode);
    $('#eApply').onclick = function () { run(cmd('ease.apply'), this); };
    $('#eRead').onclick = function () {
      call('ae_readEase').then(function (r) {
        if (!r.ok) return toast(r.error, true);
        ease.curve = r.curve.map(function (v) { return Math.round(v * 1000) / 1000; }); ease.id = null; updateEase(); renderEaseList(); toast('Curve read from keyframes');
      });
    };
    bindPresetBar('ep', function () { return ease.filter; }, function (f) { ease.filter = f; renderEaseList(); }, function (n) {
      var p = { id: 'u' + Date.now(), name: n, group: 'Mine', curve: ease.curve.slice() }; D.easePresets.push(p); S.save(); ease.id = p.id; toast('Saved "' + n + '"');
    });
    renderEaseList(); updateEase();
  }
  function segOn(sel, attr, val) { $$(sel + ' button').forEach(function (b) { b.classList.toggle('on', b.getAttribute(attr) === val); }); }
  function renderEaseList() {
    var list = allEase().filter(function (p) { return ease.filter === 'all' || (ease.filter === 'fav' ? D.favorites[p.id] : p.mine); });
    $('#eplist').innerHTML = list.length ? list.map(function (p) {
      return '<button class="pcard' + (p.id === ease.id ? ' on' : '') + '" data-e="' + p.id + '"><svg viewBox="0 0 70 34" preserveAspectRatio="none"><path d="' + curvePath(p.curve, 70, 34, 4) + '" fill="none" stroke="currentColor" stroke-width="1.7"/></svg><span>' + esc(p.name) + '</span><i class="fav' + (D.favorites[p.id] ? ' on' : '') + '" data-fav>★</i>' + (p.mine ? '<i class="del" data-del title="Delete">×</i>' : '') + '</button>';
    }).join('') : '<div class="empty" style="grid-column:1/-1">' + (ease.filter === 'fav' ? 'Tap ★ on a curve to pin it here.' : 'Shape a curve, then “Save current”.') + '</div>';
    $$('#eplist .pcard').forEach(function (b) {
      b.onclick = function (e) {
        var id = b.getAttribute('data-e');
        if (e.target.hasAttribute('data-fav')) { if (D.favorites[id]) delete D.favorites[id]; else D.favorites[id] = true; S.save(); renderEaseList(); return; }
        if (e.target.hasAttribute('data-del')) { D.easePresets = D.easePresets.filter(function (x) { return x.id !== id; }); S.data.easePresets = D.easePresets; delete D.favorites[id]; S.save(); renderEaseList(); toast('Preset deleted'); return; }
        var p = allEase().filter(function (x) { return x.id === id; })[0]; ease.curve = p.curve.slice(); ease.id = id; updateEase(); renderEaseList();
      };
      b.ondblclick = function () { run(cmd('ease.apply'), b); };
    });
  }
  function dist(p, x, y) { return Math.hypot(p[0] - x, (p[1] - y) * 0.6); }
  var G = { pad: 18, ymin: -0.6, ymax: 1.6 };
  function gx(x, w) { return G.pad + x * (w - G.pad * 2); }
  function gy(y, h) { return h - G.pad - (y - G.ymin) / (G.ymax - G.ymin) * (h - G.pad * 2); }
  function toCurve(e) {
    var r = cv.getBoundingClientRect(), w = r.width, h = r.height;
    return [(e.clientX - r.left - G.pad) / (w - G.pad * 2), G.ymin + (h - G.pad - (e.clientY - r.top)) / (h - G.pad * 2) * (G.ymax - G.ymin)];
  }
  function updateEase() {
    var c = ease.curve, f = function (v) { return (Math.round(v * 100) / 100).toFixed(2); };
    $('#bz').value = c.map(f).join(', ');
    var lin = c[0] === 0 && c[1] === 0 && c[2] === 1 && c[3] === 1;
    $('#cvals').textContent = 'Out ' + Math.round(c[0] * 100) + '%  ·  In ' + Math.round((1 - c[2]) * 100) + '%' + (c[1] > 1 || c[3] < 0 || c[1] < 0 || c[3] > 1 ? '  ·  overshoot' : '') + (lin ? '  ·  linear' : '');
    drawGraph();
  }
  function drawGraph() {
    if (!cv) return;
    var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = 190;
    if (!w) return;
    if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    var g = ctx2; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(244,244,246,.06)'; g.lineWidth = 1;
    for (var i = 0; i <= 8; i++) { var x = gx(i / 8, w); g.beginPath(); g.moveTo(x, gy(G.ymin, h)); g.lineTo(x, gy(G.ymax, h)); g.stroke(); }
    [0, 1].forEach(function (v) { g.strokeStyle = 'rgba(244,244,246,.16)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(gx(0, w), gy(v, h)); g.lineTo(gx(1, w), gy(v, h)); g.stroke(); });
    g.setLineDash([]);
    var c = ease.curve, p0 = [gx(0, w), gy(0, h)], p3 = [gx(1, w), gy(1, h)], p1 = [gx(c[0], w), gy(c[1], h)], p2 = [gx(c[2], w), gy(c[3], h)];
    // filled area under the curve
    var grad = g.createLinearGradient(0, gy(1, h), 0, gy(0, h)); grad.addColorStop(0, 'rgba(138,43,255,.28)'); grad.addColorStop(1, 'rgba(138,43,255,0)');
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); g.lineTo(p3[0], gy(0, h)); g.closePath(); g.fillStyle = grad; g.fill();
    g.strokeStyle = 'rgba(244,244,246,.4)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.moveTo(p3[0], p3[1]); g.lineTo(p2[0], p2[1]); g.stroke();
    g.shadowColor = 'rgba(138,43,255,.8)'; g.shadowBlur = 14;
    var lg = g.createLinearGradient(p0[0], 0, p3[0], 0); lg.addColorStop(0, '#5b2cff'); lg.addColorStop(1, '#c08bff');
    g.strokeStyle = lg; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); g.stroke();
    g.shadowBlur = 0;
    [p0, p3].forEach(function (p) { g.fillStyle = '#f4f4f6'; g.fillRect(p[0] - 3.5, p[1] - 3.5, 7, 7); });
    [p1, p2].forEach(function (p) { g.fillStyle = '#050506'; g.strokeStyle = '#f4f4f6'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); g.stroke(); });
    if (previewY !== null) {
      var bx = gx(previewX, w), by = gy(previewY, h);
      g.strokeStyle = 'rgba(164,92,255,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx, gy(G.ymin, h)); g.lineTo(bx, gy(G.ymax, h)); g.stroke();
      g.fillStyle = '#fff'; g.shadowColor = '#a45cff'; g.shadowBlur = 12; g.beginPath(); g.arc(bx, by, 4, 0, 7); g.fill(); g.shadowBlur = 0;
    }
  }
  var previewX = 0, previewY = null;

  /* =================================================================
   *  TEXT STUDIO
   * ================================================================= */
  var NEUTRAL = { opacity: 100, posX: 0, posY: 0, scale: 100, rotation: 0, rotX: 0, blur: 0, tracking: 0 };
  var RANGES = { opacity: [0, 100], posX: [-200, 200], posY: [-200, 200], scale: [0, 300], rotation: [-180, 180], rotX: [-180, 180], blur: [0, 60], tracking: [0, 200] };
  var LABELS = { opacity: 'Opacity', posX: 'Position X', posY: 'Position Y', scale: 'Scale', rotation: 'Rotation', rotX: '3D Rotate X', blur: 'Blur', tracking: 'Tracking' };
  var text = { dir: 'in', filter: 'all', cat: 'All', sel: null, cfg: null, layerDelay: 0, hover: null, hoverStart: 0 };
  function allText() { return E.TEXT_PRESETS.concat(D.textPresets.map(function (p) { p.mine = true; return p; })); }
  function cfgFrom(p) { var c = JSON.parse(JSON.stringify(p)); c.p = c.p || {}; for (var k in NEUTRAL) if (c.p[k] === undefined) c.p[k] = NEUTRAL[k]; c.random = !!c.random; return c; }
  function cleanP(p) { var o = {}; for (var k in p) if (p[k] !== NEUTRAL[k]) o[k] = p[k]; return o; }
  function renderText() {
    var cats = ['All'].concat(E.TEXT_PRESETS.map(function (p) { return p.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    $('#v-text').innerHTML =
      card('Preview', '01', '<div class="tpreview" id="tprev"><div class="t"></div></div>' +
        '<div class="seg" id="tdir" style="margin-top:9px"><button data-d="in">Animate in</button><button data-d="out">Animate out</button></div>' +
        '<div class="row" style="margin-top:8px"><button class="btn primary" id="tApply">Apply to text layers →</button><button class="btn ghost sm" id="tRand" title="Random preset">' + icon('dice', 14) + ' Random</button></div>' +
        '<p class="hint" style="margin-top:8px">Builds a native Text Animator at the playhead – every value stays editable in After Effects.</p>') +
      card('Presets', '02', presetBar('tp') + '<div class="chips" id="tcats" style="margin-bottom:10px">' + cats.map(function (c) { return '<button class="chip" data-c="' + c + '">' + c + '</button>'; }).join('') + '</div><div class="tgrid" id="tlist"></div>') +
      card('Controls', '03', '<div class="stack" id="tctl"></div>');
    $('#tdir').onclick = function (e) { var b = e.target.closest('button'); if (b) { text.dir = b.getAttribute('data-d'); segOn('#tdir', 'data-d', text.dir); } };
    $('#tcats').onclick = function (e) { var b = e.target.closest('button'); if (b) { text.cat = b.getAttribute('data-c'); renderTextList(); } };
    $('#tApply').onclick = function () { run(cmd('text.apply'), this); };
    $('#tRand').onclick = function () { text.sel = null; text.cfg = cfgFrom(E.randomText()); renderTextList(); renderTextCtl(); toast('Random preset – tweak it or save it'); };
    bindPresetBar('tp', function () { return text.filter; }, function (f) { text.filter = f; renderTextList(); }, function (n) {
      var p = JSON.parse(JSON.stringify(text.cfg)); p.id = 'u' + Date.now(); p.name = n; p.cat = 'Mine'; p.p = cleanP(p.p); delete p.mine;
      D.textPresets.push(p); S.save(); text.sel = p.id; toast('Saved "' + n + '"');
    });
    segOn('#tdir', 'data-d', text.dir);
    selectText(E.TEXT_PRESETS[0].id);
  }
  function selectText(id) { var p = allText().filter(function (x) { return x.id === id; })[0]; text.sel = id; text.cfg = cfgFrom(p); renderTextList(); renderTextCtl(); }
  function renderTextList() {
    segOn('#tcats', 'data-c', text.cat);
    $('#tcats').style.display = text.filter === 'all' ? '' : 'none';
    var list = allText().filter(function (p) {
      if (text.filter === 'fav') return D.favorites['t.' + p.id]; if (text.filter === 'mine') return p.mine;
      return text.cat === 'All' || p.cat === text.cat;
    });
    $('#tlist').innerHTML = list.length ? list.map(function (p) {
      return '<button class="tcard' + (p.id === text.sel ? ' on' : '') + '" data-t="' + p.id + '"><div class="mini"><div class="t">' + splitHtml('Flow', p.basedOn) + '</div></div><span class="n">' + esc(p.name) + '</span><span class="c">' + esc(p.mine ? 'My preset' : p.cat) + ' · ' + p.basedOn + '</span><i class="fav' + (D.favorites['t.' + p.id] ? ' on' : '') + '" data-fav>★</i>' + (p.mine ? '<i class="del" data-del title="Delete">×</i>' : '') + '</button>';
    }).join('') : '<div class="empty" style="grid-column:1/-1">' + (text.filter === 'fav' ? 'Tap ★ on an animation to pin it here.' : 'Tune an animation, then “Save current”.') + '</div>';
    $$('#tlist .tcard').forEach(function (b) {
      var id = b.getAttribute('data-t');
      b.onclick = function (e) {
        if (e.target.hasAttribute('data-fav')) { var k = 't.' + id; if (D.favorites[k]) delete D.favorites[k]; else D.favorites[k] = true; S.save(); renderTextList(); return; }
        if (e.target.hasAttribute('data-del')) { D.textPresets = D.textPresets.filter(function (x) { return x.id !== id; }); S.data.textPresets = D.textPresets; S.save(); renderTextList(); toast('Preset deleted'); return; }
        selectText(id);
      };
      b.ondblclick = function () { run(cmd('text.apply'), b); };
      b.onmouseenter = function () { text.hover = { el: $('.mini .t', b), p: cfgFrom(allText().filter(function (x) { return x.id === id; })[0]) }; text.hoverStart = performance.now(); };
      b.onmouseleave = function () { if (text.hover) applyAnim(text.hover.el, text.hover.p, 'in', 1, 0.4); text.hover = null; };
    });
  }
  function renderTextCtl() {
    var c = text.cfg, h = '';
    h += '<div class="field"><label>Based on</label><div class="seg" id="tbase" style="flex:1"><button data-b="chars">Characters</button><button data-b="words">Words</button><button data-b="lines">Lines</button></div></div>';
    h += rng('dur', 'Duration', c.dur, 0.2, 4, 0.05, 's') + rng('softness', 'Stagger', 101 - c.softness, 1, 100, 1, '') + rng('layerDelay', 'Layer delay', text.layerDelay, 0, 30, 1, 'f');
    h += '<label class="check"><input type="checkbox" id="trand"' + (c.random ? ' checked' : '') + '><i></i>Random order</label>';
    h += '<div class="field"><label>Curve</label><select class="inp" id="tcurve">' + allEase().map(function (e) { return '<option value="' + e.id + '"' + (same(e.curve, c.curve) ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') + (allEase().some(function (e) { return same(e.curve, c.curve); }) ? '' : '<option selected value="">Custom</option>') + '</select></div><hr>';
    for (var k in NEUTRAL) h += rng('p.' + k, LABELS[k], c.p[k], RANGES[k][0], RANGES[k][1], 1, '');
    $('#tctl').innerHTML = h;
    segOn('#tbase', 'data-b', c.basedOn);
    $('#tbase').onclick = function (e) { var b = e.target.closest('button'); if (b) { c.basedOn = b.getAttribute('data-b'); segOn('#tbase', 'data-b', c.basedOn); } };
    $('#trand').onchange = function () { c.random = this.checked; };
    $('#tcurve').onchange = function () { var e = allEase().filter(function (x) { return x.id === this.value; }, this)[0]; if (e) c.curve = e.curve.slice(); };
    $$('#tctl input[type=range]').forEach(function (r) {
      fill(r);
      r.oninput = function () {
        var k = r.getAttribute('data-k'), v = Number(r.value); fill(r);
        r.nextElementSibling.textContent = fmt(v, r.getAttribute('data-u'));
        if (k === 'softness') c.softness = 101 - v; else if (k === 'layerDelay') text.layerDelay = v; else if (k === 'dur') c.dur = v; else c.p[k.slice(2)] = v;
      };
    });
  }
  function fill(r) { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); }
  function same(a, b) { return a && b && a.length === b.length && a.every(function (v, i) { return Math.abs(v - b[i]) < 1e-3; }); }
  function fmt(v, u) { return (u === 's' ? v.toFixed(2) : Math.round(v)) + u; }
  function rng(k, label, val, min, max, step, unit) {
    return '<div class="field"><label>' + label + '</label><input type="range" data-k="' + k + '" data-u="' + unit + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><output>' + fmt(Number(val), unit) + '</output></div>';
  }
  function splitHtml(str, basedOn) {
    if (basedOn === 'lines') return str.split('\n').map(function (l) { return '<span style="display:block">' + esc(l) + '</span>'; }).join('');
    if (basedOn === 'words') return str.split(/(\s+)/).map(function (w) { return /^\s+$/.test(w) ? w.replace(/\n/g, '<br>') : '<span>' + esc(w) + '</span>'; }).join('');
    return str.split('').map(function (ch) { return ch === '\n' ? '<br>' : '<span>' + (ch === ' ' ? '&nbsp;' : esc(ch)) + '</span>'; }).join('');
  }
  // Mirrors the After Effects range selector: ramp of width `softness` swept by Offset from -softness to 100.
  function applyAnim(el, c, dir, prog, k) {
    var spans = $$('span', el), n = spans.length, soft = Math.max(1, c.softness), y = E.bezier(c.curve[0], c.curve[1], c.curve[2], c.curve[3])(prog);
    var o = -soft + (100 + soft) * y, order = spans.map(function (_, i) { return i; });
    if (c.random) { var seed = 7; order.sort(function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 - 0.5; }); }
    spans.forEach(function (s, i) {
      var ctr = (order[i] + 0.5) / n * 100, a = E.clamp((ctr - o) / soft, 0, 1);
      var amt = dir === 'out' ? 1 - a : a, p = c.p;
      s.style.opacity = 1 + amt * (p.opacity / 100 - 1);
      s.style.transform = 'translate(' + (p.posX * amt * k) + 'px,' + (p.posY * amt * k) + 'px) scale(' + (1 + amt * (p.scale / 100 - 1)) + ') rotate(' + (p.rotation * amt) + 'deg) rotateX(' + (p.rotX * amt) + 'deg)';
      s.style.filter = p.blur ? 'blur(' + (p.blur * amt * k) + 'px)' : '';
      s.style.marginRight = p.tracking ? (p.tracking * amt / 1000) + 'em' : '';
    });
  }

  /* =================================================================
   *  LAYERS
   * ================================================================= */
  var lay = { alignTo: 'selection', frames: 2, order: 'selection', reverse: false, fromPlayhead: false, overlap: 0, cols: 0, gap: 40, base: 'Layer', start: 1, pad: 2, find: '', replace: '' };
  LABEL_COLORS = ['#000', '#b53838', '#e4d84c', '#a9cbc7', '#e5bcc9', '#a9a9ca', '#e7c19e', '#b3c7b3', '#677de0', '#4aa44c', '#8e2c9a', '#e8920d', '#7f452a', '#f46dd6', '#3da2a5', '#a89677', '#1e401e'];
  function renderLayers() {
    var al = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'];
    var sel = [['text', 'Text'], ['shape', 'Shapes'], ['null', 'Nulls'], ['solid', 'Solids'], ['adjustment', 'Adjustment'], ['precomp', 'Precomps'], ['footage', 'Footage'], ['similar', 'Similar'], ['label', 'Same label']];
    $('#v-layers').innerHTML =
      card('Align & Distribute', '01', '<div class="seg" id="lalign" style="margin-bottom:9px"><button data-a="selection">To selection</button><button data-a="comp">To composition</button></div><div class="tiles">' +
        al.map(function (a) { return tile(cmd('align.' + a)); }).join('') + tile(cmd('dist.h')) + tile(cmd('dist.v')) + '</div>' +
        '<hr style="margin:11px 0"><div class="field"><label>Grid columns</label><input type="number" min="0" id="lcols" value="' + lay.cols + '" title="0 = automatic"><label style="width:auto">Gap</label><input type="number" id="lgap" value="' + lay.gap + '"></div><button class="btn ghost block sm" data-cmd="layers.grid" style="margin-top:7px">' + icon('grid', 14) + ' Arrange in grid</button>') +
      card('Timing', '02', '<div class="field"><label>Offset</label><input type="number" min="0" id="lframes" value="' + lay.frames + '"><span class="hint">frames</span></div>' +
        '<div class="seg" id="lorder" style="margin:7px 0"><button data-o="selection">Selection order</button><button data-o="index">Layer order</button></div>' +
        '<div class="row" style="margin-bottom:9px;gap:14px"><label class="check"><input type="checkbox" id="lrev"><i></i>Reverse</label><label class="check"><input type="checkbox" id="lph"><i></i>Start at playhead</label></div>' +
        '<div class="split"><button class="btn primary sm" data-cmd="layers.stagger">Stagger →</button><button class="btn ghost sm" data-cmd="layers.sequence">Sequence</button></div>') +
      card('Rename', '03', '<div class="field"><label>Name</label><input type="text" id="lbase" value="' + esc(lay.base) + '"></div><div class="field"><label>Start / Digits</label><input type="number" id="lstart" value="' + lay.start + '"><input type="number" id="lpad" min="1" max="5" value="' + lay.pad + '"></div><button class="btn ghost block sm" data-cmd="layers.rename" style="margin:7px 0 10px">Rename numbered</button>' +
        '<div class="field"><label>Find</label><input type="text" id="lfind"></div><div class="field"><label>Replace</label><input type="text" id="lrepl"></div><button class="btn ghost block sm" data-cmd="layers.replace" style="margin-top:7px">Find &amp; replace</button>') +
      card('Select', '04', '<div class="chips">' + sel.map(function (s) { return '<button class="chip" data-cmd="select.' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>');
    segOn('#lalign', 'data-a', lay.alignTo); segOn('#lorder', 'data-o', lay.order);
    $('#lalign').onclick = function (e) { var b = e.target.closest('button'); if (b) { lay.alignTo = b.getAttribute('data-a'); segOn('#lalign', 'data-a', lay.alignTo); } };
    $('#lorder').onclick = function (e) { var b = e.target.closest('button'); if (b) { lay.order = b.getAttribute('data-o'); segOn('#lorder', 'data-o', lay.order); } };
    var bind = function (id, key, num) { var el = $('#' + id); el.oninput = el.onchange = function () { lay[key] = el.type === 'checkbox' ? el.checked : num ? Number(el.value) : el.value; }; };
    bind('lcols', 'cols', 1); bind('lgap', 'gap', 1); bind('lframes', 'frames', 1); bind('lrev', 'reverse'); bind('lph', 'fromPlayhead');
    bind('lbase', 'base'); bind('lstart', 'start', 1); bind('lpad', 'pad', 1); bind('lfind', 'find'); bind('lrepl', 'replace');
  }
  ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'].forEach(function (e, i) {
    var n = ['Align Left', 'Align Horizontal Center', 'Align Right', 'Align Top', 'Align Vertical Center', 'Align Bottom'][i];
    reg('align.' + e, n, 'Layers', ['alignL', 'alignHC', 'alignR', 'alignT', 'alignVC', 'alignB'][i], 'ae_align', function () { return { edge: e, to: lay.alignTo }; });
  });
  reg('dist.h', 'Distribute Horizontally', 'Layers', 'distH', 'ae_distribute', { axis: 'h' });
  reg('dist.v', 'Distribute Vertically', 'Layers', 'distV', 'ae_distribute', { axis: 'v' });
  reg('layers.grid', 'Arrange in Grid', 'Layers', 'grid', 'ae_grid', function () { return { cols: lay.cols, gap: lay.gap }; });
  reg('layers.stagger', 'Stagger Layers', 'Layers', 'stagger', 'ae_stagger', function () { return { frames: lay.frames, order: lay.order, reverse: lay.reverse, fromPlayhead: lay.fromPlayhead }; });
  reg('layers.sequence', 'Sequence Layers', 'Layers', 'sequence', 'ae_sequence', function () { return { overlap: 0, reverse: lay.reverse }; });
  reg('layers.rename', 'Batch Rename (Numbered)', 'Layers', 'rename', 'ae_rename', function () { return { mode: 'number', base: lay.base, start: lay.start, pad: lay.pad }; });
  reg('layers.replace', 'Find & Replace in Layer Names', 'Layers', 'rename', 'ae_rename', function () { return { mode: 'replace', find: lay.find, replace: lay.replace }; });
  [['text', 'Text Layers'], ['shape', 'Shape Layers'], ['null', 'Nulls'], ['solid', 'Solids'], ['adjustment', 'Adjustment Layers'], ['precomp', 'Precomps'], ['footage', 'Footage'], ['similar', 'Similar Layers'], ['label', 'Layers with Same Label']].forEach(function (s) {
    reg('select.' + s[0], 'Select ' + s[1], 'Layers', 'select', 'ae_select', { kind: s[0] });
  });
  for (var li = 0; li <= 16; li++) reg('label.' + li, 'Label Colour ' + li, 'Layers', 'layers', 'ae_label', { label: li });

  reg('ease.apply', 'Apply Current Curve', 'Ease', 'ease', 'ae_ease', function () { var p = allEase().filter(function (x) { return x.id === ease.id; })[0]; return { curve: ease.curve, mode: ease.mode, linear: !!(p && p.linear) }; });
  E.EASE_PRESETS.forEach(function (p) { reg('easeP.' + p.id, 'Ease: ' + p.name, 'Ease', 'ease', 'ae_ease', { curve: p.curve, mode: 'both', linear: !!p.linear }); });
  E.PHYSICS_PRESETS.forEach(function (p) { reg('phys.' + p.id, 'Physics: ' + p.name, 'Ease', 'physics', 'ae_physics', p); });
  reg('ease.removeExpr', 'Remove flow Expressions', 'Ease', 'clean', 'ae_removeExpr');
  reg('keys.clean', 'Remove Redundant Keyframes', 'Ease', 'clean', 'ae_cleanKeys');
  reg('text.apply', 'Apply Current Text Animation', 'Text', 'text', 'ae_text', function () { return textArgs(text.cfg, text.dir); });
  E.TEXT_PRESETS.forEach(function (p) {
    reg('textIn.' + p.id, 'Text In: ' + p.name, 'Text', 'text', 'ae_text', function () { return textArgs(cfgFrom(p), 'in'); });
    reg('textOut.' + p.id, 'Text Out: ' + p.name, 'Text', 'text', 'ae_text', function () { return textArgs(cfgFrom(p), 'out'); });
  });
  function textArgs(c, dir) { return { name: c.name, dir: dir, basedOn: c.basedOn, softness: c.softness, dur: c.dur, curve: c.curve, random: c.random, p: cleanP(c.p), layerDelay: text.layerDelay }; }

  /* =================================================================
   *  SHORTCUTS
   * ================================================================= */
  // Suggested set – letters with Alt so they never collide with typing; only active while the panel has focus.
  var RECOMMENDED = IS_AE
    ? { 'ease.easy': 'Alt+E', 'ease.apply': 'Alt+Shift+E', 'anchor.center': 'Alt+A', 'quick.nullParent': 'Alt+N', 'quick.precomp': 'Alt+P', 'quick.split': 'Alt+S', 'quick.trimIn': 'Alt+[', 'quick.trimOut': 'Alt+]', 'mb.on': 'Alt+M', 'text.apply': 'Alt+T', 'layers.stagger': 'Alt+G', 'quick.center': 'Alt+C' }
    : { 'pr.mb': 'Alt+M', 'pr.enable': 'Alt+D', 'pr.ripple': 'Alt+R', 'pr.addEdit': 'Alt+S', 'pr.marker': 'Alt+K' };
  var recording = null, shq = '';
  function hostCmds() { return CMDS.filter(function (c) { return c.host === HOST && !/^label\./.test(c.id); }); }
  function comboOf(e) {
    var k = e.key; if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].indexOf(k) >= 0) return null;
    if (e.altKey && e.code) { var mm = /^Key([A-Z])$/.exec(e.code) || /^Digit(\d)$/.exec(e.code); if (mm) k = mm[1]; else if (e.code === 'BracketLeft') k = '['; else if (e.code === 'BracketRight') k = ']'; } /* macOS: Option+Taste liefert Sonderzeichen/Dead-Keys */
    if (k === ' ') k = 'Space'; if (k.length === 1) k = k.toUpperCase();
    return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
  }
  function conflicts() { var seen = {}, dup = {}; for (var id in D.shortcuts) { var c = D.shortcuts[id]; if (seen[c]) { dup[c] = 1; } seen[c] = 1; } return dup; }
  function renderKeys() {
    var v = $('#v-keys');
    if (!v.innerHTML) {
      v.innerHTML = card('How shortcuts work', '01', '<h1>Your keys. <span class="g">Your flow.</span></h1>' +
        '<div class="how"><div><b>1</b><span>Click the <em>key field</em> next to a command</span></div><div><b>2</b><span>Press a combo, e.g. <em>Alt+E</em></span></div><div><b>3</b><span>Click into <em>flow</em> once, then use it</span></div></div>' +
        '<p class="hint">Adobe only passes keys to a panel while it has focus – so flow\'s shortcuts work when you clicked into the flow panel last. <b>Ctrl+K</b> always opens the search for every command.</p>' +
        '<div class="split" style="margin-top:10px"><button class="btn primary sm" id="shRec">Use recommended set →</button><button class="btn ghost sm" id="shReset">Clear all</button></div>') +
        card('Commands', '02', '<input class="inp" id="shq" placeholder="Search commands…" style="width:100%;margin-bottom:4px"><div id="shlist"></div>');
      $('#shq').oninput = function () { shq = this.value.toLowerCase(); renderKeys(); };
      $('#shRec').onclick = function () { var n = 0; for (var id in RECOMMENDED) { var used = false; for (var o in D.shortcuts) if (D.shortcuts[o] === RECOMMENDED[id] && o !== id) used = true; if (!used && !D.shortcuts[id]) { D.shortcuts[id] = RECOMMENDED[id]; n++; } } S.save(); renderKeys(); refreshTiles(); toast(n ? n + ' shortcuts set – click into flow and try Alt+E' : 'Recommended shortcuts are already set'); };
      $('#shReset').onclick = function () { D.shortcuts = {}; S.data.shortcuts = D.shortcuts; S.save(); renderKeys(); refreshTiles(); toast('All shortcuts cleared'); };
    }
    var dup = conflicts(), groups = {}, order = [];
    hostCmds().filter(function (c) { return !shq || (c.name + ' ' + c.module).toLowerCase().indexOf(shq) >= 0; })
      .sort(function (a, b) { return (D.shortcuts[b.id] ? 1 : 0) - (D.shortcuts[a.id] ? 1 : 0); })
      .forEach(function (c) { var g = D.shortcuts[c.id] ? 'Assigned' : c.module; if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(c); });
    $('#shlist').innerHTML = order.map(function (g) {
      return '<div class="grp">' + esc(g) + '</div><div class="list">' + groups[g].map(function (c) {
        var k = D.shortcuts[c.id], cls = recording === c.id ? 'rec' : (k && dup[k] ? 'conflict' : (k ? '' : 'unset'));
        return '<div class="li"><span class="grow">' + esc(c.name) + '</span><kbd class="' + cls + '" data-rec="' + c.id + '" title="' + (k && dup[k] ? 'Used by more than one command' : 'Click, then press keys') + '">' + (recording === c.id ? 'Press keys…' : (k ? esc(k) : 'Set')) + '</kbd></div>';
      }).join('') + '</div>';
    }).join('') || '<div class="empty">No command found.</div>';
    $$('#shlist [data-rec]').forEach(function (k) { k.onclick = function () { recording = k.getAttribute('data-rec'); renderKeys(); }; });
  }
  function refreshTiles() { if (current !== 'quick') return; }
  document.addEventListener('keydown', function (e) {
    if (recording) {
      e.preventDefault();
      if (e.key === 'Escape') { recording = null; renderKeys(); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') { delete D.shortcuts[recording]; recording = null; S.save(); renderKeys(); return; }
      var c = comboOf(e); if (!c) return;
      if (c === 'Ctrl+K') { toast('Ctrl+K is reserved for the command search.', true); return; }
      D.shortcuts[recording] = c; recording = null; S.save(); renderKeys();
      if (conflicts()[c]) toast(c + ' is now used twice – change one of them.', true); else toast('Saved ' + c);
      return;
    }
    var combo = comboOf(e); if (!combo) return;
    if (combo === 'Ctrl+K' || combo === 'Ctrl+Space') { e.preventDefault(); openPalette(); return; }
    if ($('#overlay').classList.contains('on')) return;
    var tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    for (var id in D.shortcuts) if (D.shortcuts[id] === combo) { var c2 = cmd(id); if (c2 && c2.host === HOST) { e.preventDefault(); run(c2); } return; }
  });

  /* =================================================================
   *  SETTINGS (about + backup)
   * ================================================================= */
  function renderSettings() {
    var v = $('#v-settings'); if (v.innerHTML) return;
    v.innerHTML = card('About', '01', '<div class="about"><canvas id="aboutRing" width="152" height="152"></canvas><div><div style="font-weight:700;font-size:18px;letter-spacing:-.05em">flow ' + VERSION + '</div><div class="hint">Creative Workflow Control<br>Less clicking. More creating.</div></div></div>') +
      card('Backup', '02', '<p class="hint" style="margin-bottom:10px">Your presets, favorites and shortcuts in one file – saved to ' + (S.isMac ? 'Documents/UBFlow' : 'Documents\\UBFlow') + '. Import it on another computer.</p><div class="split"><button class="btn ghost sm" id="bExp">Export backup</button><button class="btn ghost sm" id="bImp">Import backup</button></div>') +
      card('Info', '03', '<p class="hint">A UNIQUEBABY LAB product by Gelo Santino Mares · MARES Projects GmbH<br>flow.uniquebaby.de<br><br>User data: ' + esc(S.dir || 'browser storage') + '</p>');
    $('#bExp').onclick = function () { try { toast('Saved to ' + S.exportTo('flow-backup')); } catch (e) { toast(e.message, true); } };
    $('#bImp').onclick = function () { try { var p = S.pickFile(); if (!p) return; var n = S.importFrom(p); toast('Imported ' + n + ' presets'); if (IS_AE) { renderEaseList(); renderTextList(); } } catch (e) { toast('Import failed: ' + e.message, true); } };
  }

  /* =================================================================
   *  COMMAND PALETTE
   * ================================================================= */
  var pres = [], pi = 0;
  function openPalette() { $('#overlay').classList.add('on'); $('#pq').value = ''; filterPalette(); setTimeout(function () { $('#pq').focus(); }, 30); }
  function closePalette() { $('#overlay').classList.remove('on'); }
  function filterPalette() {
    var q = $('#pq').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    pres = hostCmds().filter(function (c) { var s = (c.name + ' ' + c.module).toLowerCase(); return q.every(function (t) { return s.indexOf(t) >= 0; }); }).slice(0, 40);
    pi = 0; drawPalette();
  }
  function drawPalette() {
    $('#pres').innerHTML = pres.length ? pres.map(function (c, i) { return '<div class="it' + (i === pi ? ' on' : '') + '" data-i="' + i + '">' + icon(c.icon, 16) + '<span>' + esc(c.name) + '</span><span class="m">' + esc(D.shortcuts[c.id] || c.module) + '</span></div>'; }).join('') : '<div class="empty">No command found.</div>';
    var on = $('#pres .on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  $('#pq').addEventListener('input', filterPalette);
  $('#pq').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { pi = Math.min(pres.length - 1, pi + 1); drawPalette(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { pi = Math.max(0, pi - 1); drawPalette(); e.preventDefault(); }
    else if (e.key === 'Enter' && pres[pi]) { closePalette(); run(pres[pi]); }
    else if (e.key === 'Escape') closePalette();
  });
  $('#pres').addEventListener('click', function (e) { var it = e.target.closest('.it'); if (it) { closePalette(); run(pres[Number(it.getAttribute('data-i'))]); } });
  $('#overlay').addEventListener('mousedown', function (e) { if (e.target.id === 'overlay') closePalette(); });
  $('#openPalette').onclick = openPalette;

  /* =================================================================
   *  ANIMATION LOOP (ring, 3D hero, previews) – paused while hidden
   * ================================================================= */
  var logoImg = new Image(); logoImg.src = 'img/un.png';
  var ring = { phase: 0, dur: 1300, last: 0, burst: false };
  function burst() { ring.phase = 0; ring.dur = 900; ring.burst = true; }
  function paint(id, size, mode) {
    var c = document.getElementById(id); if (!c || (!c.offsetParent && id !== 'splashRing')) return;
    var g = c.getContext('2d'); g.clearRect(0, 0, size, size);
    if (mode) UBFRing.drawIcon(g, size, ring.phase, logoImg, { tile: mode === 'tile', palette: 'purple' });
    else UBFRing.draw(g, ring.phase, { size: size, r: size * 0.34, wMin: size * 0.06, wMax: size * 0.18, handles: false, ruler: false, palette: 'purple' });
  }
  var prevText = '', prevBase = '';
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { ring.last = now; return; }
    var dt = ring.last ? Math.min(100, now - ring.last) : 16; ring.last = now;
    ring.phase += dt / ring.dur;
    if (ring.phase >= 1) { ring.phase -= 1; if (ring.burst) { ring.burst = false; ring.dur = 4200; } }
    paint('miniRing', 36, false);
    if (!$('#splash').classList.contains('gone')) paint('splashRing', 400, 'bare');
    if (current === 'settings') paint('aboutRing', 152, 'tile');
    if (current === 'quick' && hero) hero.frame(now, E.bezier(ease.curve[0], ease.curve[1], ease.curve[2], ease.curve[3]));
    var c = text.cfg;
    if (c && current === 'text') {
      var el = $('#tprev .t'), str = c.basedOn === 'lines' ? 'Less clicking.\nMore creating.' : 'Less clicking.';
      if (str !== prevText || c.basedOn !== prevBase) { el.innerHTML = splitHtml(str, c.basedOn); prevText = str; prevBase = c.basedOn; }
      var cyc = c.dur * 1000 + 900, t = (now % cyc) / (c.dur * 1000);
      applyAnim(el, c, text.dir, Math.min(1, t), 0.35);
      if (text.hover) { var hc = text.hover.p, ht = ((now - text.hoverStart) % (hc.dur * 1000 + 600)) / (hc.dur * 1000); applyAnim(text.hover.el, hc, 'in', Math.min(1, ht), 0.2); }
    }
    if (cv && current === 'ease') {
      var per = 1300, tt = (now % (per + 500)) / per; previewX = Math.min(1, tt);
      previewY = E.bezier(ease.curve[0], ease.curve[1], ease.curve[2], ease.curve[3])(previewX);
      var tr = $('#trk'); if (tr) { $('b', tr).style.transform = 'translateX(' + previewY * (tr.clientWidth - 28) + 'px)'; $('#scb b').style.transform = 'scale(' + (0.35 + 0.65 * previewY) + ')'; }
      drawGraph();
    }
  }

  /* ---------- boot ---------- */
  function hideSplash() { setTimeout(function () { $('#splash').classList.add('gone'); ring.dur = 4200; }, DEMO ? 500 : 1300); }
  if (document.readyState === 'complete') hideSplash(); else window.addEventListener('load', hideSplash);
  renderQuick();
  if (IS_AE) { renderEase(); renderText(); renderLayers(); }
  show(D.settings.lastTab === 'library' ? 'quick' : (D.settings.lastTab || 'quick'));
  pollCtx(); setInterval(pollCtx, 2000);
  requestAnimationFrame(loop);
  window.UBF_DEBUG = { show: show, toast: toast, openPalette: openPalette, setAngle: setAngle, selectText: selectText };
})();
