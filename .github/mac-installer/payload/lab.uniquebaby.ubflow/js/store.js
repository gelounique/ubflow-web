/* UBFlow – user data store. Lives outside the extension folder so updates keep presets: %APPDATA%\UBFlow (Windows) · ~/Library/Application Support/UBFlow (macOS). */
(function (root) {
  'use strict';
  var req = (root.cep_node && root.cep_node.require) || root.require, fs = null, path = null;
  try { fs = req('fs'); path = req('path'); } catch (e) { fs = null; }
  var env = (typeof process !== 'undefined' && process.env) || {};
  var isMac = false; try { isMac = (typeof process !== 'undefined' && process.platform === 'darwin') || /Mac/i.test(navigator.platform || ''); } catch (e) {}
  var base = env.APPDATA || (isMac && env.HOME ? path.join(env.HOME, 'Library', 'Application Support') : (env.HOME || '.'));
  var dir = fs ? path.join(base, env.APPDATA || isMac ? 'UBFlow' : '.ubflow') : null;
  var file = dir ? path.join(dir, 'userdata.json') : null;
  var DEFAULT = { version: 1, easePresets: [], textPresets: [], favorites: {}, shortcuts: {}, settings: { lastTab: 'quick' } };

  function load() {
    var raw = null;
    try { raw = fs ? fs.readFileSync(file, 'utf8') : root.localStorage.getItem('ubflow'); } catch (e) { raw = null; }
    var d; try { d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
    d = d || {};
    for (var k in DEFAULT) if (d[k] === undefined) d[k] = JSON.parse(JSON.stringify(DEFAULT[k]));
    return d;
  }
  var data = load();

  function save() {
    var s = JSON.stringify(data, null, 1);
    try {
      if (fs) {
        try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
        fs.writeFileSync(file + '.tmp', s); fs.renameSync(file + '.tmp', file);
      } else root.localStorage.setItem('ubflow', s);
    } catch (e) { if (root.UBFToast) root.UBFToast('Could not save user data: ' + e.message, true); }
  }

  function exportTo(name) {
    if (!fs) throw new Error('Export needs the Adobe host (file access).');
    var docs = path.join(env.USERPROFILE || env.HOME || '.', 'Documents', 'UBFlow');
    try { fs.mkdirSync(docs, { recursive: true }); } catch (e) {}
    var stamp = new Date().toISOString().slice(0, 10);
    var out = path.join(docs, name + '-' + stamp + '.ubflow.json');
    fs.writeFileSync(out, JSON.stringify({ ubflow: 1, easePresets: data.easePresets, textPresets: data.textPresets, favorites: data.favorites, shortcuts: data.shortcuts }, null, 1));
    return out;
  }

  function importFrom(p) {
    var d = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!d.ubflow) throw new Error('Not a UBFlow export file.');
    var n = 0;
    ['easePresets', 'textPresets'].forEach(function (k) {
      (d[k] || []).forEach(function (pr) {
        if (!data[k].some(function (x) { return x.id === pr.id; })) { data[k].push(pr); n++; }
      });
    });
    if (d.shortcuts) for (var s in d.shortcuts) data.shortcuts[s] = d.shortcuts[s];
    if (d.favorites) for (var f in d.favorites) data.favorites[f] = d.favorites[f];
    save();
    return n;
  }

  function pickFile() {
    var cep = root.cep;
    if (!cep || !cep.fs || !cep.fs.showOpenDialogEx) throw new Error('File dialog needs the Adobe host.');
    var r = cep.fs.showOpenDialogEx(false, false, 'Import UBFlow presets', '', ['json']);
    return r && r.data && r.data[0];
  }

  root.UBFStore = { isMac: isMac, data: data, save: save, exportTo: exportTo, importFrom: importFrom, pickFile: pickFile, hasFs: !!fs, dir: dir };
})(window);
