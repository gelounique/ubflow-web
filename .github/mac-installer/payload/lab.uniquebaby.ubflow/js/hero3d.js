/* UBFlow 3D hero – a chrome motion curve in deep purple.
   The tube follows the current Ease Studio curve, keyframes sit on both ends as polished spheres,
   a light orb rides along the curve. Renders only while visible, 30 fps, falls back silently without WebGL. */
(function (root) {
  'use strict';
  function Hero(canvas, getCurve) {
    this.canvas = canvas; this.getCurve = getCurve; this.ok = false; this.visible = true; this.mx = 0; this.my = 0;
    var T = root.THREE; if (!T) return;
    try {
      var r = this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
      r.setPixelRatio(Math.min(root.devicePixelRatio || 1, 1.75));
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    } catch (e) { return; }
    var s = this.scene = new T.Scene();
    if (T.RoomEnvironment) { var pm = new T.PMREMGenerator(this.renderer); s.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; }
    this.cam = new T.PerspectiveCamera(32, 2, 0.1, 50); this.cam.position.set(0, 0.15, 6.2);
    var key = new T.PointLight(0xb26bff, 2.2, 12); key.position.set(-2.5, 2, 3); s.add(key);
    var rim = new T.PointLight(0xffffff, 1.1, 12); rim.position.set(3, -1.5, 2); s.add(rim);
    s.add(new T.AmbientLight(0x2a1050, 0.6));
    this.group = new T.Group(); this.group.position.set(0.55, 0.32, 0); s.add(this.group);
    this.chrome = new T.MeshStandardMaterial({ color: 0x7a1cff, metalness: 0.85, roughness: 0.3, envMapIntensity: 0.5, emissive: 0x2a0a66, emissiveIntensity: 0.55 });
    this.white = new T.MeshStandardMaterial({ color: 0xf4f4f6, metalness: 0.6, roughness: 0.12, envMapIntensity: 1.2 });
    this.glow = new T.MeshBasicMaterial({ color: 0xffffff });
    var k1 = this.k1 = new T.Mesh(new T.SphereGeometry(0.16, 32, 24), this.white), k2 = this.k2 = k1.clone(); this.group.add(k1, k2);
    this.dot = new T.Mesh(new T.SphereGeometry(0.075, 20, 16), this.glow); this.group.add(this.dot);
    var dl = this.dotLight = new T.PointLight(0xd8b4ff, 1.6, 2.5); this.group.add(dl);
    // faint grid plane behind
    var grid = new T.GridHelper(8, 16, 0x8a2bff, 0x2a2a33); grid.rotation.x = Math.PI / 2; grid.position.z = -1.2; grid.material.transparent = true; grid.material.opacity = 0.22; s.add(grid);
    this.key = ''; this.t0 = performance.now(); this.ok = true;
    var self = this;
    canvas.addEventListener('pointermove', function (e) { var b = canvas.getBoundingClientRect(); self.mx = (e.clientX - b.left) / b.width - 0.5; self.my = (e.clientY - b.top) / b.height - 0.5; });
    canvas.addEventListener('pointerleave', function () { self.mx = 0; self.my = 0; });
  }
  Hero.prototype.build = function (c) {
    var T = root.THREE, k = c.map(function (v) { return v.toFixed(3); }).join(','); if (k === this.key) return; this.key = k;
    var W = 3.6, H = 1.7, P = function (x, y) { return new T.Vector3(-W / 2 + x * W, -H / 2 + y * H, 0); };
    this.path = new T.CubicBezierCurve3(P(0, 0), P(c[0], c[1]), P(c[2], c[3]), P(1, 1));
    if (this.tube) { this.group.remove(this.tube); this.tube.geometry.dispose(); }
    this.tube = new T.Mesh(new T.TubeGeometry(this.path, 160, 0.085, 20, false), this.chrome); this.group.add(this.tube);
    this.k1.position.copy(P(0, 0)); this.k2.position.copy(P(1, 1));
  };
  Hero.prototype.resize = function () {
    var w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return false;
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    return true;
  };
  Hero.prototype.frame = function (now, bezier) {
    if (!this.ok || !this.canvas.offsetParent) return;
    if (this.last && now - this.last < 32) return; this.last = now;
    if (!this.resize()) return;
    var c = this.getCurve(); this.build(c);
    var t = ((now - this.t0) % 2200) / 1600, u = Math.min(1, t), e = bezier(u);
    // ride along the curve using the eased progress mapped back to the bezier parameter (x ≈ time)
    var p = this.path.getPoint(e < 0 ? 0 : e > 1 ? 1 : e);
    this.dot.position.copy(p); this.dotLight.position.copy(p);
    var g = this.group, tx = -0.35 + this.my * 0.35, ty = 0.42 + this.mx * 0.6 + Math.sin(now / 2600) * 0.08;
    g.rotation.x += (tx - g.rotation.x) * 0.08; g.rotation.y += (ty - g.rotation.y) * 0.08;
    this.renderer.render(this.scene, this.cam);
  };
  root.UBFHero = Hero;
})(window);
