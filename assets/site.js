/* flow.uniquebaby.de – loader, UNIQUEBABY hover/cursor/grain (same as uniquebaby.de), 3D hero with depth of field, focus pull, reveal. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var fine = matchMedia('(pointer:fine)').matches, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- loader ---------- */
  var imgs = $$('img'), done = 0, bar = $('#ldBar');
  function prog() { var p = Math.min(1, (done + 1) / (imgs.length + 1)); bar.style.strokeDashoffset = 339.3 * (1 - p); }
  imgs.forEach(function (im) { if (im.complete) { done++; } else { im.addEventListener('load', function () { done++; prog(); }); im.addEventListener('error', function () { done++; prog(); }); } });
  prog();
  function finish() { bar.style.strokeDashoffset = 0; setTimeout(function () { $('#loader').classList.add('done'); document.body.classList.add('ready'); }, 380); }
  if (document.readyState === 'complete') finish(); else addEventListener('load', finish);
  setTimeout(finish, 4500);

  /* ---------- difference hover + magnetic pull (port of uniquebaby.de ub-fx.js) ---------- */
  var SEL = '.btn';
  var g = document.createElement('div'); g.className = 'ub-grain'; g.setAttribute('aria-hidden', 'true'); document.body.appendChild(g);
  function pos(el, e) { var r = el.getBoundingClientRect(); el.style.setProperty('--x', (e.clientX - r.left) + 'px'); el.style.setProperty('--y', (e.clientY - r.top) + 'px'); el.style.setProperty('--d', (Math.hypot(r.width, r.height) * 2.2) + 'px'); return r; }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch') return;
    var el = e.target.closest && e.target.closest(SEL); if (!el || el.disabled || el.contains(e.relatedTarget)) return;
    if (!el.querySelector(':scope>.hx')) { var s = document.createElement('span'); s.className = 'hx'; s.setAttribute('aria-hidden', 'true'); el.appendChild(s); }
    pos(el, e); requestAnimationFrame(function () { el.classList.add('hx-on'); });
  });
  document.addEventListener('pointerout', function (e) {
    var el = e.target.closest && e.target.closest(SEL); if (!el || el.contains(e.relatedTarget)) return;
    pos(el, e); el.classList.remove('hx-on'); el.style.transform = '';
  });
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || reduce) return;
    var el = e.target.closest && e.target.closest(SEL); if (!el || el.disabled) return;
    var r = el.getBoundingClientRect(); if (r.width > 420) return;
    el.classList.add('mag');
    el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .18).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * .28).toFixed(1) + 'px)';
  }, { passive: true });

  if (fine && !reduce) {
    var c = document.createElement('div'); c.className = 'ubc'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<i class="r"></i><i class="d"></i>'; document.body.appendChild(c);
    var d = c.children[1], rg = c.children[0], x = -99, y = -99, rx = -99, ry = -99, on = 0;
    addEventListener('pointermove', function (e) {
      x = e.clientX; y = e.clientY; if (!on) { on = 1; document.documentElement.classList.add('has-ubc'); rx = x; ry = y; }
      var t = e.target.closest ? e.target : null;
      c.classList.toggle('btn-h', !!(t && t.closest(SEL)));
      c.classList.toggle('link', !!(t && !t.closest(SEL) && t.closest('a,button,[role=button],label,select,summary,.row,.tl-ruler,.ae-play')));
      c.classList.toggle('demo', !!(t && t.closest('.ae-flow')));
    }, { passive: true });
    document.addEventListener('pointerleave', function () { document.documentElement.classList.remove('has-ubc'); on = 0; });
    (function f() { rx += (x - rx) * .2; ry += (y - ry) * .2; d.style.transform = 'translate(' + x + 'px,' + y + 'px)'; rg.style.transform = 'translate(' + rx + 'px,' + ry + 'px)'; requestAnimationFrame(f); })();
  }

  /* ---------- 3D hero with depth of field ----------
     Each floating key has a depth (data-d, px toward the camera). Mouse tilts the scene; the further a key is
     from the focal plane (the panel), the more it blurs – like a shallow-focus lens. */
  var scene = $('#scene'), bg = $('#hbg'), flies = $$('.fly'), hero = $('#hero');
  var tx = 0, ty = 0, cx = 0, cy = 0, t0 = performance.now();
  var BASE = getComputedStyle(scene).transform; // keep layout transform on small screens
  var small = function () { return innerWidth <= 1100; };
  hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - .5; ty = (e.clientY - r.top) / r.height - .5; });
  hero.addEventListener('pointerleave', function () { tx = 0; ty = 0; });
  flies.forEach(function (f) { f.style.transform = 'translateZ(' + f.getAttribute('data-d') + 'px)'; });
  function heroFrame(now) {
    requestAnimationFrame(heroFrame);
    if (hero.getBoundingClientRect().bottom < 0) return;
    cx += (tx - cx) * .06; cy += (ty - cy) * .06;
    var bob = reduce ? 0 : Math.sin((now - t0) / 1700) * 6;
    var ry = -24 + cx * 16, rx = 9 - cy * 10;
    scene.style.transform = (small() ? 'translate(-50%,-50%)' : 'translateY(-50%)') + ' translateY(' + bob + 'px) rotateY(' + (small() ? ry + 6 : ry) + 'deg) rotateX(' + rx + 'deg) rotateZ(1.5deg)';
    bg.style.transform = 'scale(1.06) translate(' + (-cx * 18) + 'px,' + (-cy * 12) + 'px)';
    flies.forEach(function (f, i) {
      var dz = +f.getAttribute('data-d'), wob = reduce ? 0 : Math.sin((now - t0) / (1300 + i * 230) + i) * 8;
      var focus = 150 + cx * 60; // focal plane drifts slightly with the mouse
      var blur = Math.min(6, Math.abs(dz - focus) / 32);
      f.style.transform = 'translateZ(' + (dz + wob) + 'px) translateY(' + (wob * .6) + 'px)';
      f.style.filter = 'blur(' + blur.toFixed(2) + 'px)';
    });
  }
  requestAnimationFrame(heroFrame);

  /* ---------- focus pull on the live demo + reveal ---------- */
  var ae = $('#ae');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.target === ae) { if (e.intersectionRatio > .25) ae.classList.add('focus'); return; }
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { threshold: [0, .25, .5] });
  io.observe(ae);
  $$('.chap-h,.b,.specs div,.dl-card,.next').forEach(function (el) { el.classList.add('rv'); io.observe(el); });
})();
