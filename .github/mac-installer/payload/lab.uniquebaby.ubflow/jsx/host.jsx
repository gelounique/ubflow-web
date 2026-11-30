/*
 * UBFlow host script – runs inside After Effects (AEFT) or Premiere Pro (PPRO).
 * ExtendScript = ES3: no JSON, no Array.forEach, no let/const.
 * Entry point: ubf(command, args) -> JSON string {ok, msg?, error?, ...}
 * Every After Effects command runs inside one undo group, so Ctrl+Z reverts it in one step.
 */

/* ---------- serialization ---------- */
function _q(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '').replace(/\n/g, '\\n') + '"'; }
function _j(o) {
  if (o === null || o === undefined) return 'null';
  var t = typeof o;
  if (t === 'number') return isFinite(o) ? String(o) : 'null';
  if (t === 'boolean') return String(o);
  if (t === 'string') return _q(o);
  if (isArr(o)) { var a = []; for (var i = 0; i < o.length; i++) a.push(_j(o[i])); return '[' + a.join(',') + ']'; }
  var p = []; for (var k in o) { if (o.hasOwnProperty(k)) p.push(_q(k) + ':' + _j(o[k])); }
  return '{' + p.join(',') + '}';
}

var UBF = {};
function isArr(v) { return v instanceof Array || (v !== null && typeof v === 'object' && typeof v.length === 'number'); }

function ubf(cmd, args) {
  try {
    var fn = UBF[cmd];
    if (!fn) return _j({ ok: false, error: 'Unknown command: ' + cmd });
    var r = fn(args || {});
    if (r === undefined || r === null) r = {};
    if (r.ok === undefined) r.ok = true;
    return _j(r);
  } catch (e) {
    return _j({ ok: false, error: String(e.message || e) + (e.line ? ' (line ' + e.line + ')' : '') });
  }
}

/* =====================================================================
 *  AFTER EFFECTS
 * ===================================================================== */
function aeComp() {
  var c = app.project.activeItem;
  if (!(c && c instanceof CompItem)) throw new Error('Open a composition first.');
  return c;
}
function aeSel(c, min) {
  var s = c.selectedLayers;
  min = min || 1;
  if (s.length < min) throw new Error(min > 1 ? 'Select at least ' + min + ' layers.' : 'Select at least one layer.');
  return s;
}
function aeUndo(name, f) {
  app.beginUndoGroup('UBFlow: ' + name);
  try { return f(); } finally { app.endUndoGroup(); }
}
function isAV(l) { return (l instanceof AVLayer) || (l instanceof TextLayer) || (l instanceof ShapeLayer); }
function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

/* Transform helpers (2D math in parent space; parent transforms are respected because
   position lives in parent space and scale/rotation map layer space into it). */
function tr(l) { return l.property('ADBE Transform Group'); }
function rotZ(l) { var g = tr(l); var r = g.property('ADBE Rotate Z'); return r ? r.value : 0; }
function layerToParent(l, x, y, t) {
  var g = tr(l), a = g.property('ADBE Anchor Point').valueAtTime(t, false);
  var s = g.property('ADBE Scale').valueAtTime(t, false), p = getPos(l, t);
  var r = rotZ(l) * Math.PI / 180;
  var dx = (x - a[0]) * s[0] / 100, dy = (y - a[1]) * s[1] / 100;
  return [p[0] + dx * Math.cos(r) - dy * Math.sin(r), p[1] + dx * Math.sin(r) + dy * Math.cos(r)];
}
function getPos(l, t) {
  var g = tr(l), pos = g.property('ADBE Position');
  if (pos.dimensionsSeparated) return [g.property('ADBE Position_0').valueAtTime(t, false), g.property('ADBE Position_1').valueAtTime(t, false)];
  return pos.valueAtTime(t, false);
}
function shiftProp(p, d) { // adds d (array) to a property, keyframes included
  if (p.numKeys > 0) {
    for (var k = 1; k <= p.numKeys; k++) { p.setValueAtKey(k, addv(p.keyValue(k), d)); }
  } else { p.setValue(addv(p.value, d)); }
}
function addv(v, d) {
  if (!isArr(v)) return v + d[0];
  var o = []; for (var i = 0; i < v.length; i++) o.push(v[i] + (i < d.length ? d[i] : 0)); return o;
}
function shiftPos(l, dx, dy) {
  var g = tr(l), pos = g.property('ADBE Position');
  if (pos.dimensionsSeparated) { shiftProp(g.property('ADBE Position_0'), [dx]); shiftProp(g.property('ADBE Position_1'), [dy]); }
  else shiftProp(pos, [dx, dy]);
}
/* Axis-aligned bounds of a layer in its parent space (comp space if unparented). */
function bounds(l, t) {
  var r = l.sourceRectAtTime(t, false);
  var pts = [[r.left, r.top], [r.left + r.width, r.top], [r.left, r.top + r.height], [r.left + r.width, r.top + r.height]];
  var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (var i = 0; i < 4; i++) {
    var q = layerToParent(l, pts[i][0], pts[i][1], t);
    minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]);
  }
  return { l: minX, t: minY, r: maxX, b: maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
}

/* ---------- Quick Tools ---------- */
UBF.ae_anchor = function (a) {
  return aeUndo('Anchor Point', function () {
    var c = aeComp(), s = aeSel(c), t = c.time, done = 0, skipped = [];
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (!isAV(l)) { skipped.push(l.name); continue; }
      var g = tr(l), ap = g.property('ADBE Anchor Point');
      if (ap.numKeys > 0) { skipped.push(l.name + ' (anchor has keyframes)'); continue; }
      var r = l.sourceRectAtTime(t, false);
      var nx = r.left + r.width * a.x, ny = r.top + r.height * a.y;
      var old = ap.value, from = layerToParent(l, old[0], old[1], t), to = layerToParent(l, nx, ny, t);
      ap.setValue(old.length > 2 ? [nx, ny, old[2]] : [nx, ny]);
      shiftPos(l, to[0] - from[0], to[1] - from[1]);
      done++;
    }
    return { msg: 'Anchor moved on ' + plural(done, 'layer') + (skipped.length ? '. Skipped: ' + skipped.join(', ') : '') };
  });
};

UBF.ae_center = function () {
  return aeUndo('Center Layer', function () {
    var c = aeComp(), s = aeSel(c), n = 0, skipped = [];
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (!isAV(l)) { skipped.push(l.name); continue; }
      if (l.parent) { skipped.push(l.name + ' (parented)'); continue; }
      var b = bounds(l, c.time);
      shiftPos(l, c.width / 2 - b.cx, c.height / 2 - b.cy); n++;
    }
    return { msg: 'Centered ' + plural(n, 'layer') + (skipped.length ? '. Skipped: ' + skipped.join(', ') : '') };
  });
};

UBF.ae_precompose = function () {
  return aeUndo('Pre-compose', function () {
    var c = aeComp(), s = aeSel(c), idx = [];
    for (var i = 0; i < s.length; i++) idx.push(s[i].index);
    var name = (s.length === 1 ? s[0].name : 'Precomp') + ' Comp';
    c.layers.precompose(idx, name, true);
    return { msg: 'Pre-composed ' + plural(idx.length, 'layer') + ' into "' + name + '"' };
  });
};

UBF.ae_duplicate = function () {
  return aeUndo('Duplicate', function () {
    var c = aeComp(), s = aeSel(c);
    for (var i = 0; i < s.length; i++) s[i].duplicate();
    return { msg: 'Duplicated ' + plural(s.length, 'layer') };
  });
};

UBF.ae_split = function () {
  return aeUndo('Split Layer', function () {
    var c = aeComp(), s = aeSel(c), t = c.time, n = 0;
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (t <= l.inPoint || t >= l.outPoint) continue;
      var d = l.duplicate();
      l.outPoint = t; d.inPoint = t; n++;
    }
    return { msg: n ? 'Split ' + plural(n, 'layer') + ' at playhead' : 'Playhead is not inside any selected layer.' };
  });
};

UBF.ae_trim = function (a) {
  return aeUndo(a.side === 'in' ? 'Trim In' : 'Trim Out', function () {
    var c = aeComp(), s = aeSel(c), t = c.time, n = 0;
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (a.side === 'in' && t < l.outPoint) { l.inPoint = t; n++; }
      if (a.side === 'out' && t > l.inPoint) { l.outPoint = t; n++; }
    }
    return { msg: 'Trimmed ' + plural(n, 'layer') };
  });
};

UBF.ae_toPlayhead = function (a) {
  var out = a && a.edge === 'out';
  return aeUndo(out ? 'Out Point to Playhead' : 'In Point to Playhead', function () {
    var c = aeComp(), s = aeSel(c);
    for (var i = 0; i < s.length; i++) s[i].startTime += c.time - (out ? s[i].outPoint : s[i].inPoint);
    return { msg: (out ? 'Out' : 'In') + ' point of ' + plural(s.length, 'layer') + ' moved to playhead' };
  });
};

UBF.ae_freeze = function () {
  return aeUndo('Freeze Frame', function () {
    var c = aeComp(), s = aeSel(c), t = c.time, n = 0, skipped = 0;
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (!(l instanceof AVLayer) || !l.canSetTimeRemapEnabled) { skipped++; continue; }
      l.timeRemapEnabled = true;
      var tr = l.property('ADBE Time Remapping'), v = tr.valueAtTime(t, false);
      for (var k = tr.numKeys; k >= 1; k--) tr.removeKey(k);
      tr.setValueAtTime(t, v);
      tr.setInterpolationTypeAtKey(1, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
      n++;
    }
    return { msg: n ? 'Froze ' + plural(n, 'layer') + ' at the playhead' + (skipped ? ' (' + skipped + ' skipped)' : '') : 'Select footage or precomp layers to freeze.' };
  });
};

UBF.ae_fit = function (a) {
  return aeUndo(a.mode === 'fill' ? 'Fill Composition' : 'Fit to Composition', function () {
    var c = aeComp(), s = aeSel(c), t = c.time, n = 0, skipped = [];
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (!isAV(l) || l.parent) { skipped.push(l.name); continue; }
      var r = l.sourceRectAtTime(t, false); if (!r.width || !r.height) { skipped.push(l.name); continue; }
      var f = a.mode === 'fill' ? Math.max(c.width / r.width, c.height / r.height) : Math.min(c.width / r.width, c.height / r.height);
      var sc = tr(l).property('ADBE Scale'); if (sc.numKeys > 0) { skipped.push(l.name + ' (scale keyed)'); continue; }
      var old = sc.value, sx = old[0] < 0 ? -1 : 1, sy = old[1] < 0 ? -1 : 1;
      sc.setValue(old.length > 2 ? [sx * f * 100, sy * f * 100, old[2]] : [sx * f * 100, sy * f * 100]);
      var b = bounds(l, t); shiftPos(l, c.width / 2 - b.cx, c.height / 2 - b.cy); n++;
    }
    return { msg: (a.mode === 'fill' ? 'Filled' : 'Fitted') + ' ' + plural(n, 'layer') + (skipped.length ? '. Skipped: ' + skipped.join(', ') : '') };
  });
};

UBF.ae_newLayer = function (a) {
  return aeUndo('New ' + a.kind, function () {
    var c = aeComp(), L = c.layers, sel = c.selectedLayers, ref = sel.length ? sel[0] : null, l, name;
    var mid = [c.width / 2, c.height / 2];
    if (a.kind === 'adjust') { l = L.addSolid([1, 1, 1], 'Adjustment Layer', c.width, c.height, c.pixelAspect, c.duration); l.adjustmentLayer = true; }
    else if (a.kind === 'solid') l = L.addSolid([0.54, 0.17, 1], 'Solid', c.width, c.height, c.pixelAspect, c.duration);
    else if (a.kind === 'bg') { l = L.addSolid([0.02, 0.02, 0.024], 'Background', c.width, c.height, c.pixelAspect, c.duration); l.moveToEnd(); ref = null; }
    else if (a.kind === 'text') l = L.addText('flow');
    else if (a.kind === 'shape') { l = L.addShape(); l.name = 'Shape'; }
    else if (a.kind === 'camera') l = L.addCamera('Camera', mid);
    else if (a.kind === 'light') l = L.addLight('Light', mid);
    else throw new Error('Unknown layer type.');
    if (ref && l !== ref) l.moveBefore(ref);
    return { msg: l.name + ' created' };
  });
};

UBF.ae_null = function (a) {
  return aeUndo('Create Null', function () {
    var c = aeComp(), s = c.selectedLayers, nl = c.layers.addNull();
    nl.name = 'Control';
    nl.label = 14;
    if (s.length && a.parent) {
      var top = s[0], i;
      for (i = 1; i < s.length; i++) if (s[i].index < top.index) top = s[i];
      // place the null on the visual center of the selection
      var b = null;
      for (i = 0; i < s.length; i++) {
        if (!isAV(s[i]) || s[i].parent) continue;
        var bb = bounds(s[i], c.time);
        b = b ? { l: Math.min(b.l, bb.l), t: Math.min(b.t, bb.t), r: Math.max(b.r, bb.r), b: Math.max(b.b, bb.b) } : bb;
      }
      if (b) tr(nl).property('ADBE Position').setValue([(b.l + b.r) / 2, (b.t + b.b) / 2]);
      nl.inPoint = c.time < top.inPoint ? c.time : top.inPoint;
      nl.moveBefore(top);
      for (i = 0; i < s.length; i++) if (s[i] !== nl && !s[i].locked) s[i].parent = nl;
      return { msg: 'Null created and ' + plural(s.length, 'layer') + ' parented' };
    }
    return { msg: 'Null created' };
  });
};

UBF.ae_parent = function () {
  return aeUndo('Parent', function () {
    var c = aeComp(), s = aeSel(c, 2), p = s[0], n = 0;
    for (var i = 1; i < s.length; i++) { if (s[i] !== p) { s[i].parent = p; n++; } }
    return { msg: 'Parented ' + plural(n, 'layer') + ' to "' + p.name + '" (first selected)' };
  });
};

UBF.ae_unparent = function () {
  return aeUndo('Unparent', function () {
    var c = aeComp(), s = aeSel(c);
    for (var i = 0; i < s.length; i++) s[i].parent = null;
    return { msg: 'Unparented ' + plural(s.length, 'layer') };
  });
};

UBF.ae_toggle = function (a) {
  return aeUndo('Toggle ' + a.what, function () {
    var c = aeComp(), s = aeSel(c), on = !s[0][a.what];
    for (var i = 0; i < s.length; i++) s[i][a.what] = on;
    if (a.what === 'shy' && on) c.hideShyLayers = true;
    return { msg: a.what.charAt(0).toUpperCase() + a.what.slice(1) + ' ' + (on ? 'on' : 'off') + ' for ' + plural(s.length, 'layer') };
  });
};

/* ---------- Align / Distribute / Grid ---------- */
UBF.ae_align = function (a) {
  return aeUndo('Align', function () {
    var c = aeComp(), s = aeSel(c), t = c.time, list = [], i;
    for (i = 0; i < s.length; i++) if (isAV(s[i]) && !s[i].parent) list.push({ l: s[i], b: bounds(s[i], t) });
    if (!list.length) throw new Error('No alignable layers (parented layers are skipped).');
    var ref;
    if (a.to === 'comp' || list.length === 1) ref = { l: 0, t: 0, r: c.width, b: c.height, cx: c.width / 2, cy: c.height / 2 };
    else {
      ref = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
      for (i = 0; i < list.length; i++) { var b = list[i].b; ref.l = Math.min(ref.l, b.l); ref.t = Math.min(ref.t, b.t); ref.r = Math.max(ref.r, b.r); ref.b = Math.max(ref.b, b.b); }
      ref.cx = (ref.l + ref.r) / 2; ref.cy = (ref.t + ref.b) / 2;
    }
    for (i = 0; i < list.length; i++) {
      var q = list[i].b, dx = 0, dy = 0;
      if (a.edge === 'left') dx = ref.l - q.l; else if (a.edge === 'hcenter') dx = ref.cx - q.cx; else if (a.edge === 'right') dx = ref.r - q.r;
      else if (a.edge === 'top') dy = ref.t - q.t; else if (a.edge === 'vcenter') dy = ref.cy - q.cy; else if (a.edge === 'bottom') dy = ref.b - q.b;
      shiftPos(list[i].l, dx, dy);
    }
    return { msg: 'Aligned ' + plural(list.length, 'layer') + ' to ' + (a.to === 'comp' || list.length === 1 ? 'composition' : 'selection') };
  });
};

UBF.ae_distribute = function (a) {
  return aeUndo('Distribute', function () {
    var c = aeComp(), s = aeSel(c, 3), t = c.time, list = [], i;
    for (i = 0; i < s.length; i++) if (isAV(s[i]) && !s[i].parent) list.push({ l: s[i], b: bounds(s[i], t) });
    if (list.length < 3) throw new Error('Select at least 3 unparented layers.');
    var h = a.axis === 'h', key = h ? 'cx' : 'cy';
    list.sort(function (p, q) { return p.b[key] - q.b[key]; });
    var first = list[0].b[key], last = list[list.length - 1].b[key], step = (last - first) / (list.length - 1);
    for (i = 1; i < list.length - 1; i++) {
      var d = first + step * i - list[i].b[key];
      shiftPos(list[i].l, h ? d : 0, h ? 0 : d);
    }
    return { msg: 'Distributed ' + plural(list.length, 'layer') + (h ? ' horizontally' : ' vertically') };
  });
};

UBF.ae_grid = function (a) {
  return aeUndo('Arrange in Grid', function () {
    var c = aeComp(), s = aeSel(c, 2), t = c.time, list = [], i;
    for (i = 0; i < s.length; i++) if (isAV(s[i]) && !s[i].parent) list.push({ l: s[i], b: bounds(s[i], t) });
    var cols = Math.max(1, Math.min(a.cols || Math.ceil(Math.sqrt(list.length)), list.length));
    var rows = Math.ceil(list.length / cols), gap = a.gap || 0, cw = 0, ch = 0;
    for (i = 0; i < list.length; i++) { cw = Math.max(cw, list[i].b.w); ch = Math.max(ch, list[i].b.h); }
    var W = cols * cw + (cols - 1) * gap, H = rows * ch + (rows - 1) * gap;
    var x0 = (c.width - W) / 2 + cw / 2, y0 = (c.height - H) / 2 + ch / 2;
    for (i = 0; i < list.length; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      shiftPos(list[i].l, x0 + col * (cw + gap) - list[i].b.cx, y0 + row * (ch + gap) - list[i].b.cy);
    }
    return { msg: 'Arranged ' + plural(list.length, 'layer') + ' in a ' + cols + '×' + rows + ' grid' };
  });
};

/* ---------- Timing ---------- */
UBF.ae_stagger = function (a) {
  return aeUndo('Stagger Layers', function () {
    var c = aeComp(), s = aeSel(c, 2), fd = c.frameDuration, step = (a.frames || 2) * fd, list = [], i;
    for (i = 0; i < s.length; i++) list.push(s[i]);
    if (a.order === 'index') list.sort(function (p, q) { return p.index - q.index; });
    if (a.reverse) list.reverse();
    var base = a.fromPlayhead ? c.time : list[0].inPoint;
    for (i = 0; i < list.length; i++) list[i].startTime += (base + i * step) - list[i].inPoint;
    return { msg: 'Staggered ' + plural(list.length, 'layer') + ' by ' + (a.frames || 2) + ' frames' };
  });
};

UBF.ae_sequence = function (a) {
  return aeUndo('Sequence Layers', function () {
    var c = aeComp(), s = aeSel(c, 2), ov = (a.overlap || 0) * c.frameDuration, list = [], i;
    for (i = 0; i < s.length; i++) list.push(s[i]);
    list.sort(function (p, q) { return p.index - q.index; });
    if (a.reverse) list.reverse();
    for (i = 1; i < list.length; i++) list[i].startTime += (list[i - 1].outPoint - ov) - list[i].inPoint;
    return { msg: 'Sequenced ' + plural(list.length, 'layer') };
  });
};

/* ---------- Naming / selection / labels ---------- */
UBF.ae_rename = function (a) {
  return aeUndo('Batch Rename', function () {
    var c = aeComp(), s = aeSel(c), list = [], i, n = 0;
    for (i = 0; i < s.length; i++) list.push(s[i]);
    list.sort(function (p, q) { return p.index - q.index; });
    for (i = 0; i < list.length; i++) {
      var l = list[i];
      if (a.mode === 'replace') {
        if (!a.find) throw new Error('Enter text to find.');
        var nn = l.name.split(a.find).join(a.replace || '');
        if (nn !== l.name) { l.name = nn; n++; }
      } else {
        var num = String((a.start === undefined ? 1 : a.start) + i);
        while (num.length < (a.pad || 2)) num = '0' + num;
        l.name = (a.base || 'Layer') + ' ' + num; n++;
      }
    }
    return { msg: 'Renamed ' + plural(n, 'layer') };
  });
};

function layerKind(l) {
  if (l instanceof TextLayer) return 'text';
  if (l instanceof ShapeLayer) return 'shape';
  if (l instanceof CameraLayer) return 'camera';
  if (l instanceof LightLayer) return 'light';
  if (l.nullLayer) return 'null';
  if (l.adjustmentLayer) return 'adjustment';
  if (l instanceof AVLayer && l.source) {
    if (l.source instanceof CompItem) return 'precomp';
    if (l.source.mainSource && l.source.mainSource instanceof SolidSource) return 'solid';
    return 'footage';
  }
  return 'other';
}

UBF.ae_select = function (a) {
  var c = aeComp(), L = c.layers, i, n = 0, ref = c.selectedLayers, kinds = {}, labels = {}, srcs = {};
  if (a.kind === 'similar') {
    if (!ref.length) throw new Error('Select a reference layer first.');
    for (i = 0; i < ref.length; i++) { kinds[layerKind(ref[i])] = 1; if (ref[i].source) srcs[ref[i].source.id] = 1; }
  }
  if (a.kind === 'label') { if (!ref.length) throw new Error('Select a layer with the label you want.'); for (i = 0; i < ref.length; i++) labels[ref[i].label] = 1; }
  for (i = 1; i <= L.length; i++) {
    var l = L[i], k = layerKind(l), hit;
    if (a.kind === 'similar') hit = l.source ? !!srcs[l.source.id] || (kinds[k] && k !== 'footage' && k !== 'precomp') : !!kinds[k];
    else if (a.kind === 'label') hit = !!labels[l.label];
    else hit = (k === a.kind);
    if (l.locked) hit = false;
    l.selected = hit;
    if (hit) n++;
  }
  return { msg: 'Selected ' + plural(n, 'layer') };
};

UBF.ae_label = function (a) {
  return aeUndo('Label Color', function () {
    var c = aeComp(), s = aeSel(c);
    for (var i = 0; i < s.length; i++) s[i].label = a.label;
    return { msg: 'Label set on ' + plural(s.length, 'layer') };
  });
};

/* ---------- Keyframes / Ease ---------- */
function selectedKeyProps(c) {
  var out = [], p = c.selectedProperties;
  for (var i = 0; i < p.length; i++) {
    if (p[i].propertyType === PropertyType.PROPERTY && p[i].canVaryOverTime && p[i].selectedKeys && p[i].selectedKeys.length) out.push(p[i]);
  }
  if (!out.length) throw new Error('Select keyframes in the timeline first.');
  return out;
}
function easeDims(p) {
  var t = p.propertyValueType;
  if (t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL) return { n: 1, spatial: true };
  if (t === PropertyValueType.TwoD) return { n: 2 };
  if (t === PropertyValueType.ThreeD) return { n: 3 };
  if (t === PropertyValueType.COLOR) return { n: 4 };
  if (t === PropertyValueType.OneD) return { n: 1 };
  if (t === PropertyValueType.SHAPE) return { n: 1, shape: true };
  return null;
}
function segDelta(p, a, b, d) { // per-dimension value change between key a and key b
  var va = p.keyValue(a), vb = p.keyValue(b), out = [], i;
  if (d.shape) return [0];
  if (d.spatial) { var s = 0; for (i = 0; i < va.length; i++) s += (vb[i] - va[i]) * (vb[i] - va[i]); return [Math.sqrt(s)]; }
  if (!isArr(va)) return [vb - va];
  for (i = 0; i < d.n; i++) out.push(vb[i] - va[i]);
  return out;
}
function makeEase(curve, dvs, dt, spatial, side) {
  var x1 = Math.max(0.001, Math.min(1, curve[0])), y1 = curve[1], x2 = Math.max(0, Math.min(0.999, curve[2])), y2 = curve[3], arr = [];
  for (var i = 0; i < dvs.length; i++) {
    var avg = dt > 0 ? dvs[i] / dt : 0, sp, inf;
    if (side === 'out') { sp = (y1 / x1) * avg; inf = x1 * 100; } else { sp = ((1 - y2) / (1 - x2)) * avg; inf = (1 - x2) * 100; }
    if (spatial && sp < 0) sp = 0;
    arr.push(new KeyframeEase(sp, Math.max(0.1, Math.min(100, inf))));
  }
  return arr;
}

UBF.ae_ease = function (a) {
  return aeUndo('Ease', function () {
    var c = aeComp(), props = selectedKeyProps(c), n = 0, skipped = 0;
    var mode = a.mode || 'both', curve = a.curve;
    for (var i = 0; i < props.length; i++) {
      var p = props[i], d = easeDims(p), keys = p.selectedKeys;
      if (!d) { skipped++; continue; }
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j];
        if (a.linear) {
          var inT = (mode === 'out') ? p.keyInInterpolationType(k) : KeyframeInterpolationType.LINEAR;
          var outT = (mode === 'in') ? p.keyOutInterpolationType(k) : KeyframeInterpolationType.LINEAR;
          p.setInterpolationTypeAtKey(k, inT, outT); n++; continue;
        }
        var inE = p.keyInTemporalEase(k), outE = p.keyOutTemporalEase(k);
        var inType = p.keyInInterpolationType(k), outType = p.keyOutInterpolationType(k);
        if (mode !== 'in' && k < p.numKeys) {
          outE = makeEase(curve, segDelta(p, k, k + 1, d), p.keyTime(k + 1) - p.keyTime(k), d.spatial, 'out');
          outType = KeyframeInterpolationType.BEZIER;
        }
        if (mode !== 'out' && k > 1) {
          inE = makeEase(curve, segDelta(p, k - 1, k, d), p.keyTime(k) - p.keyTime(k - 1), d.spatial, 'in');
          inType = KeyframeInterpolationType.BEZIER;
        }
        p.setInterpolationTypeAtKey(k, inType, outType);
        p.setTemporalEaseAtKey(k, inE, outE);
        n++;
      }
    }
    return { msg: 'Eased ' + plural(n, 'keyframe') + (skipped ? ' (' + skipped + ' unsupported properties skipped)' : '') };
  });
};

/* Reads the curve between the first two selected keyframes (1D / first dimension). */
UBF.ae_readEase = function () {
  var c = aeComp(), p = selectedKeyProps(c)[0], d = easeDims(p), k = p.selectedKeys[0];
  if (!d) throw new Error('This property type has no editable ease.');
  if (k >= p.numKeys) throw new Error('Select a keyframe that has a following keyframe.');
  var dt = p.keyTime(k + 1) - p.keyTime(k), dv = segDelta(p, k, k + 1, d)[0], avg = dt > 0 ? dv / dt : 0;
  var o = p.keyOutTemporalEase(k)[0], ie = p.keyInTemporalEase(k + 1)[0];
  if (Math.abs(avg) < 1e-9) throw new Error('Keyframes have the same value – no curve to read.');
  var x1 = o.influence / 100, x2 = 1 - ie.influence / 100;
  return { curve: [x1, (o.speed / avg) * x1, x2, 1 - (ie.speed / avg) * (1 - x2)] };
};

UBF.ae_cleanKeys = function () {
  return aeUndo('Clean Keyframes', function () {
    var c = aeComp(), props = selectedKeyProps(c), removed = 0;
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (p.propertyValueType === PropertyValueType.SHAPE || p.propertyValueType === PropertyValueType.TEXT_DOCUMENT) continue;
      for (var k = p.numKeys - 1; k >= 2; k--) {
        if (same(p.keyValue(k - 1), p.keyValue(k)) && same(p.keyValue(k), p.keyValue(k + 1))) { p.removeKey(k); removed++; }
      }
    }
    return { msg: removed ? 'Removed ' + plural(removed, 'redundant keyframe') : 'No redundant keyframes found.' };
  });
};
function same(a, b) {
  if (isArr(a)) { for (var i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return false; return true; }
  return Math.abs(a - b) < 1e-6;
}

/* ---------- Physics (expression presets with editable sliders) ---------- */
function slider(layer, name, val) {
  var fx = layer.property('ADBE Effect Parade'), e = fx.property(name);
  if (!e) { e = fx.addProperty('ADBE Slider Control'); e.name = name; e.property(1).setValue(val); }
  return name;
}
var EXPR_TAG = '// UBFlow';
UBF.ae_physics = function (a) {
  return aeUndo('Physics: ' + a.name, function () {
    var c = aeComp(), sel = c.selectedProperties, props = [], i;
    for (i = 0; i < sel.length; i++) if (sel[i].propertyType === PropertyType.PROPERTY && sel[i].canSetExpression && sel[i].numKeys > 0) props.push(sel[i]);
    if (!props.length) throw new Error('Select keyframed properties (e.g. Position, Scale) first.');
    var n = 0, layers = [];
    for (i = 0; i < props.length; i++) layers.push(layerOf(props[i]));
    // add sliders first (adding effects invalidates property references), then re-resolve
    var paths = []; for (i = 0; i < props.length; i++) paths.push(propPath(props[i]));
    for (i = 0; i < layers.length; i++) {
      var L = layers[i], pre = 'UBF ' + a.name + ' – ';
      if (a.kind === 'bounce') { slider(L, pre + 'Elasticity', a.elasticity); slider(L, pre + 'Gravity', a.gravity); slider(L, pre + 'Bounces', a.bounces); }
      else { slider(L, pre + 'Amplitude', a.amp); slider(L, pre + 'Frequency', a.freq); slider(L, pre + 'Decay', a.decay); }
    }
    for (i = 0; i < paths.length; i++) {
      var p = resolve(layers[i], paths[i]), pre2 = 'UBF ' + a.name + ' – ', ex;
      if (a.kind === 'bounce') {
        ex = EXPR_TAG + ' Bounce\n' +
          'var e=effect("' + pre2 + 'Elasticity")(1)/100, g=effect("' + pre2 + 'Gravity")(1), nMax=effect("' + pre2 + 'Bounces")(1);\n' +
          'var n=0; if(numKeys>0){n=nearestKey(time).index; if(key(n).time>time) n--;}\n' +
          'if(n>0){ var t=time-key(n).time, v=-velocityAtTime(key(n).time-.001)*e, vl=length(v), vu;\n' +
          ' if(value instanceof Array){vu=(vl>0)?normalize(v):value*0;} else {vu=(v<0)?-1:1;}\n' +
          ' var tCur=0, segDur=2*vl/g, tNext=segDur, nb=1;\n' +
          ' while(tNext<t && nb<=nMax){vl*=e; segDur*=e; tCur=tNext; tNext+=segDur; nb++;}\n' +
          ' if(nb<=nMax){var d=t-tCur; value+vu*d*(vl-g*d/2);} else value;\n' +
          '} else value;';
      } else {
        ex = EXPR_TAG + ' ' + a.name + '\n' +
          'var amp=effect("' + pre2 + 'Amplitude")(1)/100, freq=effect("' + pre2 + 'Frequency")(1), decay=effect("' + pre2 + 'Decay")(1);\n' +
          'var n=0; if(numKeys>0){n=nearestKey(time).index; if(key(n).time>time) n--;}\n' +
          'var t=(n==0)?0:time-key(n).time;\n' +
          'if(n>0 && t<3){ var v=velocityAtTime(key(n).time-thisComp.frameDuration/10); value+v*amp*Math.sin(freq*t*2*Math.PI)/Math.exp(decay*t); } else value;';
      }
      p.expression = ex; n++;
    }
    return { msg: a.name + ' added to ' + plural(n, 'property') + '. Tweak it with the sliders in Effect Controls.' };
  });
};
UBF.ae_removeExpr = function () {
  return aeUndo('Remove UBFlow Expressions', function () {
    var c = aeComp(), sel = c.selectedProperties, n = 0;
    for (var i = 0; i < sel.length; i++) {
      var p = sel[i];
      if (p.propertyType === PropertyType.PROPERTY && p.canSetExpression && p.expression.indexOf(EXPR_TAG) === 0) { p.expression = ''; n++; }
    }
    return { msg: n ? 'Removed ' + plural(n, 'UBFlow expression') : 'No UBFlow expressions on the selected properties.' };
  });
};
function layerOf(p) { var x = p; while (x.parentProperty) x = x.parentProperty; return x; }
function propPath(p) { var path = []; var x = p; while (x.parentProperty) { path.unshift(x.propertyIndex); x = x.parentProperty; } return path; }
function resolve(layer, path) { var x = layer; for (var i = 0; i < path.length; i++) x = x.property(path[i]); return x; }

/* ---------- Text Studio (native, editable text animators) ---------- */
var BASED_ON = { chars: 1, charsNoSpace: 2, words: 3, lines: 4 };
UBF.ae_text = function (a) {
  return aeUndo('Text ' + (a.dir === 'out' ? 'Out' : 'In') + ': ' + a.name, function () {
    var c = aeComp(), s = aeSel(c), list = [], i, warn = [];
    for (i = 0; i < s.length; i++) if (s[i] instanceof TextLayer) list.push(s[i]);
    if (!list.length) throw new Error('Select one or more text layers.');
    for (i = 0; i < list.length; i++) applyText(c, list[i], a, warn, i);
    return { msg: (a.dir === 'out' ? 'Out' : 'In') + ' animation "' + a.name + '" applied to ' + plural(list.length, 'text layer') + (warn.length ? '. Note: ' + warn.join('; ') : '') };
  });
};
function applyText(c, layer, a, warn, idx) {
  var p = a.p || {};
  if (p.rotX) layer.threeDPerChar = true;
  var anims = layer.property('ADBE Text Properties').property('ADBE Text Animators');
  var an = anims.addProperty('ADBE Text Animator');
  an.name = 'UBF ' + (a.dir === 'out' ? 'Out' : 'In') + ' – ' + a.name;
  var ai = an.propertyIndex;
  function A() { return layer.property('ADBE Text Properties').property('ADBE Text Animators').property(ai); }
  function add(match, val) {
    try { var pr = A().property('ADBE Text Animator Properties').addProperty(match); pr.setValue(val); }
    catch (e) { warn.push(match + ' not available'); }
  }
  if (p.opacity !== undefined) add('ADBE Text Opacity', p.opacity);
  if (p.posX || p.posY) add('ADBE Text Position 3D', [p.posX || 0, p.posY || 0, 0]);
  if (p.scale !== undefined) add('ADBE Text Scale 3D', [p.scale, p.scale, 100]);
  if (p.rotation) add('ADBE Text Rotation', p.rotation);
  if (p.rotX) add('ADBE Text Rotation X', p.rotX);
  if (p.blur) add('ADBE Text Blur', [p.blur, p.blur]);
  if (p.tracking) { add('ADBE Text Tracking Type', 1); add('ADBE Text Tracking Amount', p.tracking); }

  A().property('ADBE Text Selectors').addProperty('ADBE Text Selector');
  function S() { return A().property('ADBE Text Selectors').property(1); }
  function adv(match, val) { try { S().property('ADBE Text Range Advanced').property(match).setValue(val); } catch (e) { warn.push(match + ' could not be set'); } }
  var soft = Math.max(1, Math.min(100, a.softness || 30));
  adv('ADBE Text Range Type2', BASED_ON[a.basedOn] || 1);
  adv('ADBE Text Range Shape', a.dir === 'out' ? 3 : 2); // 2 = Ramp Up, 3 = Ramp Down
  if (a.random) adv('ADBE Text Randomize Order', 1);
  S().property('ADBE Text Percent Start').setValue(0);
  S().property('ADBE Text Percent End').setValue(soft);
  var off = S().property('ADBE Text Percent Offset');
  var t0 = c.time + (a.layerDelay || 0) * c.frameDuration * idx, t1 = t0 + (a.dur || 0.8);
  // Offset sweeps the ramp across the text: -soft = all characters selected, 100 = none selected.
  // In: characters start in the animator state (hidden) and land on their real values.
  off.setValueAtTime(t0, -soft);
  off.setValueAtTime(t1, 100);
  var k1 = off.nearestKeyIndex(t0), k2 = off.nearestKeyIndex(t1), cv = a.curve || [0.16, 1, 0.3, 1];
  var dt = t1 - t0, dv = 100 + soft;
  var x1 = Math.max(0.001, Math.min(1, cv[0])), x2 = Math.max(0, Math.min(0.999, cv[2]));
  off.setInterpolationTypeAtKey(k1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
  off.setInterpolationTypeAtKey(k2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
  off.setTemporalEaseAtKey(k1, [new KeyframeEase(0, 33.33)], [new KeyframeEase((cv[1] / x1) * dv / dt, Math.max(0.1, x1 * 100))]);
  off.setTemporalEaseAtKey(k2, [new KeyframeEase(((1 - cv[3]) / (1 - x2)) * dv / dt, Math.max(0.1, (1 - x2) * 100))], [new KeyframeEase(0, 33.33)]);
}

UBF.ae_textInfo = function () {
  var c = app.project.activeItem, n = 0;
  if (c && c instanceof CompItem) for (var i = 0; i < c.selectedLayers.length; i++) if (c.selectedLayers[i] instanceof TextLayer) n++;
  return { textLayers: n };
};

/* ---------- Motion blur ---------- */
function clampAngle(a) { a = Number(a); if (isNaN(a)) a = 180; return Math.max(0, Math.min(720, Math.round(a))); }
UBF.ae_shutter = function (a) {
  return aeUndo('Shutter Angle', function () {
    var c = aeComp(), ang = clampAngle(a.angle);
    c.shutterAngle = ang; c.shutterPhase = -ang / 2;
    return { msg: 'Shutter angle ' + ang + '° (phase ' + (-ang / 2) + '°) set in Composition Settings' };
  });
};
UBF.ae_compMotionBlur = function (a) {
  return aeUndo('Composition Motion Blur', function () {
    var c = aeComp(); c.motionBlur = !!a.on;
    return { on: c.motionBlur, msg: 'Composition motion blur ' + (c.motionBlur ? 'on' : 'off') };
  });
};
UBF.ae_motionBlur = function (a) {
  return aeUndo(a.on ? 'Motion Blur On' : 'Motion Blur Off', function () {
    var c = aeComp(), s = aeSel(c), n = 0, skipped = 0;
    for (var i = 0; i < s.length; i++) {
      var l = s[i];
      if (!(l instanceof AVLayer) && !(l instanceof TextLayer) && !(l instanceof ShapeLayer)) { skipped++; continue; }
      if (l.locked) { skipped++; continue; }
      try { l.motionBlur = !!a.on; n++; } catch (e) { skipped++; }
    }
    var extra = '';
    if (a.on) {
      c.motionBlur = true;
      if (a.angle !== undefined) { var ang = clampAngle(a.angle); c.shutterAngle = ang; c.shutterPhase = -ang / 2; extra = ' · ' + ang + '° shutter'; }
    }
    return { msg: 'Motion blur ' + (a.on ? 'on' : 'off') + ' for ' + plural(n, 'layer') + extra + (skipped ? ' (' + skipped + ' skipped)' : '') };
  });
};

/* ---------- context ---------- */
UBF.ctx = function () {
  if (typeof CompItem !== 'undefined') {
    var c = app.project.activeItem, comp = (c && c instanceof CompItem);
    return { host: 'AEFT', version: app.version, comp: comp ? c.name : '', layers: comp ? c.selectedLayers.length : 0,
      motionBlur: comp ? c.motionBlur : null, shutterAngle: comp ? c.shutterAngle : null };
  }
  var s = app.project ? app.project.activeSequence : null, sel = 0;
  if (s && s.getSelection) { try { sel = s.getSelection().length; } catch (e) {} }
  return { host: 'PPRO', version: app.version, sequence: s ? s.name : '', clips: sel };
};

/* =====================================================================
 *  PREMIERE PRO
 * ===================================================================== */
function prSeq() {
  var s = app.project.activeSequence;
  if (!s) throw new Error('Open a sequence first.');
  return s;
}
function prSel(s) {
  var sel = s.getSelection(), out = [];
  for (var i = 0; i < sel.length; i++) if (sel[i] && sel[i].name !== undefined) out.push(sel[i]);
  if (!out.length) throw new Error('Select clips in the timeline first.');
  return out;
}

UBF.pr_toggleEnable = function () {
  var s = prSeq(), sel = prSel(s), on = !!sel[0].disabled;
  for (var i = 0; i < sel.length; i++) sel[i].disabled = !on;
  return { msg: (on ? 'Enabled ' : 'Disabled ') + plural(sel.length, 'clip') };
};

UBF.pr_rippleDelete = function () {
  var s = prSeq(), sel = prSel(s);
  // remove from last to first so earlier positions stay valid
  sel.sort(function (a, b) { return b.start.seconds - a.start.seconds; });
  for (var i = 0; i < sel.length; i++) sel[i].remove(true, true);
  return { msg: 'Ripple deleted ' + plural(sel.length, 'clip') };
};

UBF.pr_marker = function () {
  var s = prSeq(), t = s.getPlayerPosition().seconds, m = s.markers.createMarker(t);
  m.name = 'UBFlow';
  return { msg: 'Marker added at playhead' };
};

/* Uses Premiere's QE DOM (undocumented by Adobe, but stable across versions). */
UBF.pr_addEdit = function () {
  prSeq();
  app.enableQE();
  var q = qe.project.getActiveSequence(), tc = q.CTI.timecode, n = 0, i;
  for (i = 0; i < q.numVideoTracks; i++) { q.getVideoTrackAt(i).razor(tc); n++; }
  for (i = 0; i < q.numAudioTracks; i++) { q.getAudioTrackAt(i).razor(tc); n++; }
  return { msg: 'Add Edit on ' + plural(n, 'track') + ' at ' + tc };
};

/* Motion blur in Premiere: a Transform effect with its own shutter angle (Premiere has no global shutter).
   Adding effects needs the QE DOM; the angle is then set through the regular DOM. */
var TRANSFORM_MATCH = 'AE.ADBE Geometry2';
function prTransform(item) {
  var cs = item.components;
  for (var i = cs.numItems - 1; i >= 0; i--) if (cs[i].matchName === TRANSFORM_MATCH) return cs[i];
  return null;
}
function prSetShutter(comp, angle) {
  var props = comp.properties, useComp = null, ang = null, i;
  for (i = 0; i < props.numItems; i++) {
    var n = String(props[i].displayName).toLowerCase();
    if (/(shutter|verschluss)/.test(n) && /(use|verwenden|composition|komposition|sequen)/.test(n)) useComp = props[i];
    else if (/(shutter angle|verschlusswinkel)/.test(n)) ang = props[i];
  }
  if (!ang && props.numItems >= 11) { useComp = props[9]; ang = props[10]; } // documented parameter order of Transform
  if (!ang) return false;
  if (useComp) { try { useComp.setValue(false, true); } catch (e) {} }
  ang.setValue(angle, true);
  return true;
}
function prQEItem(q, item) {
  var tracks = q.numVideoTracks, st = item.start.ticks;
  for (var t = 0; t < tracks; t++) {
    var tr = q.getVideoTrackAt(t);
    for (var j = 0; j < tr.numItems; j++) {
      var qi = tr.getItemAt(j);
      if (!qi || qi.type === 'Empty') continue;
      if (qi.name === item.name && qi.start && String(qi.start.ticks) === String(st)) return qi;
    }
  }
  return null;
}
UBF.pr_motionBlur = function (a) {
  var s = prSeq(), sel = prSel(s), ang = clampAngle(a.angle), done = 0, added = 0, skipped = 0, fx = null, i;
  for (i = 0; i < sel.length; i++) {
    var item = sel[i];
    if (item.mediaType !== 'Video') { skipped++; continue; }
    var comp = prTransform(item);
    if (!comp) {
      if (ang === 0) { continue; }
      if (!fx) {
        app.enableQE();
        var names = ['Transform', 'Transformieren', 'Transformer', 'Transformar', 'Trasforma'];
        for (var k = 0; k < names.length && !fx; k++) { try { fx = qe.project.getVideoEffectByName(names[k]); } catch (e) { fx = null; } }
        if (!fx) throw new Error('Premiere\'s Transform effect was not found.');
      }
      var qi = prQEItem(qe.project.getActiveSequence(), item);
      if (!qi) { skipped++; continue; }
      qi.addVideoEffect(fx); added++;
      comp = prTransform(item);
    }
    if (comp && prSetShutter(comp, ang)) done++; else skipped++;
  }
  if (!done && ang === 0) return { msg: 'No flow motion blur on the selected clips.' };
  return { msg: (ang === 0 ? 'Motion blur off on ' : 'Motion blur ' + ang + '° on ') + plural(done, 'clip') + (added ? ' (' + added + ' Transform effect' + (added === 1 ? '' : 's') + ' added)' : '') + (skipped ? ' · ' + skipped + ' skipped' : '') };
};
