/* قفزة وذكر — العرض ثلاثي الأبعاد والواجهة والصوت (Three.js) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  if (typeof THREE === 'undefined' || !window.JDLogic) { $('fatal').hidden = false; return; }

  var L = window.JDLogic, CFG = L.CFG, DHIKR = L.DHIKR;
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/\d/g, function (d) { return AR_DIGITS[d]; }); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { }
    return null;
  }

  /* ---------- الحالة ---------- */
  var sim = new L.Sim();
  sim.total = parseInt(ls('jd_total'), 10) || 0;
  var best = parseInt(ls('jd_best'), 10) || 0;
  var running = false, paused = false;

  /* ---------- Three.js ---------- */
  var canvas = $('c'), renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: (window.devicePixelRatio || 1) < 2, powerPreference: 'high-performance' });
  } catch (e) { $('fatal').hidden = false; $('fatal').textContent = 'متصفحك لا يدعم WebGL.'; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a0503);
  scene.fog = new THREE.Fog(0x2a0803, 16, 54);
  var camera = new THREE.PerspectiveCamera(62, 1, 0.1, 90);
  var camDist = 9, camH = 5, baseFov = 62, visW = 8, SENS = 0.02;

  function resize() {
    var w = window.innerWidth, h = window.innerHeight, a = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = a;
    if (a < 1) { camDist = 9 + (1 - a) * 8; camH = 5.2 + (1 - a) * 3.5; baseFov = 62; }
    else { camDist = 9; camH = 5; baseFov = 58; }
    camera.fov = baseFov; camera.updateProjectionMatrix();
    visW = 2 * camDist * Math.tan(baseFov * Math.PI / 360) * a;
    SENS = visW / w * 1.15;
  }
  window.addEventListener('resize', resize);
  resize();

  /* إضاءة */
  scene.add(new THREE.AmbientLight(0x995544, 0.85));
  var sun = new THREE.DirectionalLight(0xffd9b0, 0.55); sun.position.set(3, 8, 5); scene.add(sun);
  var lavaLight = new THREE.PointLight(0xff5a1a, 1.5, 28); scene.add(lavaLight);
  var ballLight = new THREE.PointLight(0x66ff88, 0.7, 9); scene.add(ballLight);

  /* ---------- ثيمات الأذكار ---------- */
  var THEMES = [
    { acc: '#ff7a2f', light: 0xff5a1a, fog: 0x2a0803, lava: 0xffffff },
    { acc: '#ffc83a', light: 0xffb000, fog: 0x2a1a03, lava: 0xfff0b0 },
    { acc: '#ff5c9a', light: 0xff2a6a, fog: 0x2a0314, lava: 0xffb0d0 },
    { acc: '#43e0ff', light: 0x2ac8ff, fog: 0x03182a, lava: 0xb0e8ff },
    { acc: '#8bff6a', light: 0x7aff3a, fog: 0x0c2a03, lava: 0xd0ffb0 }
  ];
  var themeNow = { light: new THREE.Color(THEMES[0].light), fog: new THREE.Color(THEMES[0].fog), lava: new THREE.Color(THEMES[0].lava) };
  var themeTo = { light: new THREE.Color(THEMES[0].light), fog: new THREE.Color(THEMES[0].fog), lava: new THREE.Color(THEMES[0].lava) };
  function setTheme(idx, instant) {
    var t = THEMES[idx];
    themeTo.light.setHex(t.light); themeTo.fog.setHex(t.fog); themeTo.lava.setHex(t.lava);
    document.documentElement.style.setProperty('--acc', t.acc);
    if (instant) { themeNow.light.copy(themeTo.light); themeNow.fog.copy(themeTo.fog); themeNow.lava.copy(themeTo.lava); }
  }

  /* ---------- نسيج (Canvas) ---------- */
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function lavaTexture() {
    var c = mkCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#4a0800'; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 70; i++) {
      var x = Math.random() * 256, y = Math.random() * 256, r = 18 + Math.random() * 46;
      for (var ox = -256; ox <= 256; ox += 256) for (var oy = -256; oy <= 256; oy += 256) {
        var gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, 'rgba(255,' + (140 + Math.random() * 90 | 0) + ',30,0.75)');
        gr.addColorStop(0.5, 'rgba(230,60,10,0.35)');
        gr.addColorStop(1, 'rgba(120,10,0,0)');
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    for (i = 0; i < 90; i++) {
      g.fillStyle = 'rgba(255,230,120,' + (0.2 + Math.random() * 0.5) + ')';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2 + Math.random() * 3);
    }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function stoneTexture(base, rune) {
    var c = mkCanvas(128, 128), g = c.getContext('2d'), i, j;
    g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    for (i = 0; i < 480; i++) {
      g.fillStyle = Math.random() < 0.55 ? 'rgba(0,0,0,' + Math.random() * 0.18 + ')' : 'rgba(255,255,255,' + Math.random() * 0.08 + ')';
      g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 6, 2 + Math.random() * 6);
    }
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5;
    for (i = 0; i < 4; i++) {
      var x = Math.random() * 128, y = Math.random() * 128; g.beginPath(); g.moveTo(x, y);
      for (j = 0; j < 4; j++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
    if (rune) { g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 5; g.strokeRect(9, 9, 110, 110); g.lineWidth = 2; g.strokeRect(20, 20, 88, 88); }
    return new THREE.CanvasTexture(c);
  }
  function glowTexture(inner, outer) {
    var c = mkCanvas(128, 128), g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.55, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  /* ---------- الحمم ---------- */
  var lavaTex1 = lavaTexture(), lavaTex2 = lavaTex1.clone();
  lavaTex2.needsUpdate = true;
  lavaTex1.repeat.set(4, 4); lavaTex2.repeat.set(6, 6);
  var lavaMat1 = new THREE.MeshBasicMaterial({ map: lavaTex1 });
  var lavaMat2 = new THREE.MeshBasicMaterial({ map: lavaTex2, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false });
  var lavaGeo = new THREE.PlaneGeometry(80, 120);
  var lava1 = new THREE.Mesh(lavaGeo, lavaMat1), lava2 = new THREE.Mesh(lavaGeo, lavaMat2);
  lava1.rotation.x = lava2.rotation.x = -Math.PI / 2;
  lava1.position.y = CFG.LAVA_Y; lava2.position.y = CFG.LAVA_Y + 0.06;
  scene.add(lava1); scene.add(lava2);

  /* صخور بعيدة */
  var rocks = [], rockGeo = new THREE.ConeGeometry(3, 9, 5), rockMat = new THREE.MeshLambertMaterial({ color: 0x1b0c0a, emissive: 0x120403 });
  for (var ri = 0; ri < 12; ri++) {
    var rk = new THREE.Mesh(rockGeo, rockMat);
    rk.userData.side = ri % 2 ? 1 : -1; rk.userData.off = ri * 11;
    rk.userData.sx = 0.8 + Math.random() * 1.2; rk.userData.sy = 0.7 + Math.random() * 1.3; rk.userData.dx = 14 + Math.random() * 14;
    rk.scale.set(rk.userData.sx, rk.userData.sy, rk.userData.sx);
    scene.add(rk); rocks.push(rk);
  }

  /* ---------- المنصات ---------- */
  var boxGeo = new THREE.BoxGeometry(1, 1, 1);
  var sideTex = stoneTexture('#8d8378', false), topTex = stoneTexture('#a59c90', true);
  var TOP_COL = [0xb4aa9d, 0xe8a574, 0x93cfc0, 0xe58f8f, 0x9fd8ff, 0xffd978];
  function buildMesh() {
    function side() { return new THREE.MeshLambertMaterial({ map: sideTex, color: 0x9a8f84, transparent: true }); }
    var top = new THREE.MeshLambertMaterial({ map: topTex, color: 0xffffff, transparent: true });
    var m = new THREE.Mesh(boxGeo, [side(), side(), top, side(), side(), side()]);
    m.userData.a = 1; m.userData.em = 0; return m;
  }
  var meshes = {}, pool = [];
  function setupMesh(m, p) {
    m.scale.set(p.w, CFG.PLAT_H, p.d);
    var col = TOP_COL[p.kind] || TOP_COL[0], top = m.material[2];
    top.color.setHex(col);
    m.userData.em = new THREE.Color(col).multiplyScalar(0.22).getHex();
    top.emissive.setHex(m.userData.em);
    m.userData.a = p.vanish ? 0 : 1;
    m.userData.bump = 0;
  }
  function syncPlats(dt) {
    var t = sim.time, seen = {}, i, p, m, k, a, w;
    for (i = 0; i < sim.plats.length; i++) {
      p = sim.plats[i]; seen[p.id] = 1; m = meshes[p.id];
      if (!m) { m = pool.pop() || buildMesh(); setupMesh(m, p); meshes[p.id] = m; scene.add(m); }
      m.position.set(L.platX(p, t), L.platY(p, t) - m.userData.bump * 0.12, p.z);
      m.userData.bump *= Math.max(0, 1 - dt * 8);
      a = L.platAlpha(p, t);
      m.userData.a += (a - m.userData.a) * Math.min(1, dt * 14);
      a = m.userData.a; m.visible = a > 0.03;
      for (k = 0; k < 6; k++) m.material[k].opacity = a;
      w = L.platWarn(p, t);
      m.material[2].emissive.setHex(w ? 0x8a2410 : m.userData.em);
    }
    for (var id in meshes) {
      if (!seen[id]) { scene.remove(meshes[id]); pool.push(meshes[id]); delete meshes[id]; }
    }
  }

  /* ---------- الكرة والظل والحلقات ---------- */
  var ball = new THREE.Mesh(new THREE.SphereGeometry(CFG.BALL_R, 24, 16),
    new THREE.MeshPhongMaterial({ color: 0x35e05a, emissive: 0x0c4a1a, shininess: 90, specular: 0xbbffcc }));
  scene.add(ball);
  var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  var squash = 0;

  var rings = [], ringGeo = new THREE.RingGeometry(0.55, 0.75, 28);
  for (var q = 0; q < 4; q++) {
    var rg = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    rg.rotation.x = -Math.PI / 2; rg.userData.t = 9; rg.visible = false; scene.add(rg); rings.push(rg);
  }
  var ringI = 0;
  function spawnRing(x, y, z, color) {
    var r = rings[ringI++ % rings.length];
    r.position.set(x, y, z); r.material.color.set(color); r.userData.t = 0; r.visible = true;
  }

  /* ---------- جمرات وانفجارات ---------- */
  var EMB = 90, embGeo = new THREE.BufferGeometry(), embPos = new Float32Array(EMB * 3), embSpd = new Float32Array(EMB);
  for (var ei = 0; ei < EMB; ei++) { embPos[ei * 3] = (Math.random() - 0.5) * 26; embPos[ei * 3 + 1] = CFG.LAVA_Y + Math.random() * 13; embPos[ei * 3 + 2] = -Math.random() * 44; embSpd[ei] = 0.6 + Math.random() * 1.4; }
  embGeo.setAttribute('position', new THREE.BufferAttribute(embPos, 3));
  var embMat = new THREE.PointsMaterial({ color: 0xff8a3a, size: 0.16, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  var embers = new THREE.Points(embGeo, embMat); embers.frustumCulled = false; scene.add(embers);

  var BUR = 48, burGeo = new THREE.BufferGeometry(), burPos = new Float32Array(BUR * 3), burVel = new Float32Array(BUR * 3), burT = 9;
  burGeo.setAttribute('position', new THREE.BufferAttribute(burPos, 3));
  var burMat = new THREE.PointsMaterial({ color: 0xffcc66, size: 0.3, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
  var burst = new THREE.Points(burGeo, burMat); burst.frustumCulled = false; burst.visible = false; scene.add(burst);
  function fireBurst(x, y, z, color, power) {
    for (var i = 0; i < BUR; i++) {
      burPos[i * 3] = x; burPos[i * 3 + 1] = y; burPos[i * 3 + 2] = z;
      var a = Math.random() * 6.283, s = (0.4 + Math.random()) * power;
      burVel[i * 3] = Math.cos(a) * s; burVel[i * 3 + 1] = (1 + Math.random() * 1.6) * power; burVel[i * 3 + 2] = Math.sin(a) * s;
    }
    burMat.color.set(color); burT = 0; burst.visible = true; burGeo.attributes.position.needsUpdate = true;
  }

  /* ---------- الباب المضيء ---------- */
  var door = new THREE.Group();
  var doorStone = new THREE.MeshLambertMaterial({ color: 0xd9b45a, emissive: 0x6a4a10 });
  var pillarGeo = new THREE.BoxGeometry(0.55, 5.2, 0.55);
  var pl1 = new THREE.Mesh(pillarGeo, doorStone), pl2 = new THREE.Mesh(pillarGeo, doorStone);
  pl1.position.set(-1.7, 2.6, 0); pl2.position.set(1.7, 2.6, 0);
  var lintel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.6, 0.6), doorStone); lintel.position.set(0, 5.3, 0);
  var portalMat = new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,255,230,1)', 'rgba(255,200,90,0.75)'), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  var portal = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 5.0), portalMat); portal.position.set(0, 2.55, 0);
  var halo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,230,150,0.65)', 'rgba(255,160,40,0.25)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.set(0, 2.8, -0.2);
  var doorLight = new THREE.PointLight(0xffcc66, 1.6, 16); doorLight.position.set(0, 3, 1.5);
  door.add(pl1); door.add(pl2); door.add(lintel); door.add(portal); door.add(halo); door.add(doorLight);
  door.visible = false; scene.add(door);
  var doorPlat = null;

  /* ---------- الصوت ---------- */
  var Snd = {
    ctx: null, master: null, muted: ls('jd_muted') === '1',
    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(this.ctx.destination);
    },
    tone: function (f0, f1, dur, type, vol, delay) {
      if (!this.ctx || this.muted) return;
      var c = this.ctx, t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.03);
    },
    jump: function () { this.tone(260, 520, 0.13, 'sine', 0.12); },
    hop: function () { this.tone(300, 420, 0.07, 'sine', 0.05); },
    land: function () { this.tone(170, 70, 0.14, 'triangle', 0.28); },
    fall: function () { this.tone(520, 70, 0.65, 'sawtooth', 0.1); },
    transition: function () { var n = [523, 659, 784, 1047, 1319]; for (var i = 0; i < n.length; i++) this.tone(n[i], n[i] * 1.01, 0.5, 'sine', 0.13, i * 0.13); },
    setMuted: function (m) { this.muted = m; ls('jd_muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.8; if (m) Voice.cancel(); }
  };

  /* صوت الذكر: ملفات audio/dhikr1..5.mp3 إن وُجدت، وإلا نطق عربي من الجهاز */
  var Voice = {
    files: [], voice: null, pending: 0, lastAt: 0, warned: false, cur: null,
    init: function () {
      var self = this, i;
      for (i = 0; i < DHIKR.length; i++) (function (n) {
        var a = new Audio(); a.preload = 'auto';
        a.addEventListener('canplaythrough', function () { self.files[n] = a.src; }, { once: true });
        a.src = 'audio/dhikr' + (n + 1) + '.mp3';
      })(i);
      if (window.speechSynthesis) {
        this.pick();
        if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', function () { self.pick(); });
      }
    },
    pick: function () {
      var vs = speechSynthesis.getVoices(); this.voicesLoaded = vs.length > 0; this.voice = null;
      for (var i = 0; i < vs.length; i++) if ((vs[i].lang || '').toLowerCase().indexOf('ar') === 0) { this.voice = vs[i]; break; }
    },
    prime: function () { if (window.speechSynthesis) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) { } } },
    speak: function (i) {
      if (Snd.muted) return;
      if (this.files[i]) { var a = new Audio(this.files[i]), pr = a.play(); if (pr && pr.catch) pr.catch(function () { }); return; }
      if (!window.speechSynthesis) return;
      if (this.voicesLoaded && !this.voice && !this.warned) {
        this.warned = true;
        toast('لم يُعثر على صوت عربي في جهازك. ثبّت صوتاً عربياً من إعدادات «تحويل النص إلى كلام»، أو ضع ملفات mp3 في مجلد audio.', 7000);
      }
      var now = Date.now(); if (now - this.lastAt > 3500) this.pending = 0;
      if (this.pending >= 2) return;
      var u = new SpeechSynthesisUtterance(DHIKR[i]), self = this;
      u.lang = 'ar-SA'; if (this.voice) u.voice = this.voice; u.rate = 1.0; u.pitch = 1; u.volume = 1;
      var done = false;
      function fin() { if (!done) { done = true; self.pending = Math.max(0, self.pending - 1); } }
      u.onend = u.onerror = fin; setTimeout(fin, 3000); // احتياط: بعض المتصفحات لا تُطلق onend
      this.pending++; this.lastAt = now; this.cur = u;
      try { speechSynthesis.speak(u); } catch (e) { this.pending = 0; }
    },
    cancel: function () { this.pending = 0; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { } }
  };

  /* ---------- الواجهة ---------- */
  var toastTimer = 0;
  function toast(msg, ms) {
    var el = $('toast'); el.textContent = msg; el.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 3000);
  }
  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function updateHud() {
    setText('dhikr', DHIKR[sim.dhikrIdx]);
    setText('cnt', ar(sim.count) + ' / ' + ar(CFG.GOAL));
    setText('total', ar(sim.total)); setText('score', ar(sim.score));
    if (sim.score > best) best = sim.score;
    setText('best', ar(best));
    $('bar').style.width = (sim.count / CFG.GOAL * 100) + '%';
  }
  function popText(txt) {
    var el = $('pop'); el.textContent = txt; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }
  function saveStats() { ls('jd_total', String(sim.total)); if (best > (parseInt(ls('jd_best'), 10) || 0)) ls('jd_best', String(best)); }

  $('mute').textContent = Snd.muted ? '🔇' : '🔊';
  $('mute').addEventListener('click', function (e) {
    e.stopPropagation(); Snd.init(); Snd.setMuted(!Snd.muted); this.textContent = Snd.muted ? '🔇' : '🔊';
  });

  function beginRound(keep) {
    sim.reset(keep); sim.start();
    camSnap = true; ballOverride = null; trans = false; burst.visible = false;
    $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.remove('hidden');
    setTheme(sim.dhikrIdx, true); hudCache = {}; updateHud(); running = true;
  }
  $('startBtn').addEventListener('click', function () {
    Snd.init(); Voice.init(); Voice.prime(); beginRound(false);
  });
  $('retryBtn').addEventListener('click', function () {
    Snd.init(); Voice.cancel(); beginRound(true);
  });

  /* ---------- التحكم باللمس ---------- */
  var dragging = false, lastX = 0, keys = { l: false, r: false };
  window.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('button')) return;
    dragging = true; lastX = e.clientX;
  });
  window.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lastX; lastX = e.clientX;
    if (running) sim.addTarget(dx * SENS);
  });
  window.addEventListener('pointerup', function () { dragging = false; });
  window.addEventListener('pointercancel', function () { dragging = false; });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = true;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.r = true;
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = false;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.r = false;
  });
  document.addEventListener('visibilitychange', function () {
    paused = document.hidden; if (paused) Voice.cancel(); else last = performance.now();
  });

  /* ---------- الأحداث ---------- */
  var trans = false, ballOverride = null, camSnap = true, deadTimer = 0;
  function onEvent(e) {
    var b = sim.ball, th = THEMES[sim.dhikrIdx];
    switch (e.type) {
      case 'jump': Snd.jump(); break;
      case 'hop': Snd.hop(); break;
      case 'hoplanded': Snd.land(); squash = 0.6; break;
      case 'land':
        Snd.land(); Voice.speak(e.dhikr); popText(DHIKR[e.dhikr]);
        squash = 1; var pm = meshes[e.plat]; if (pm) pm.userData.bump = 1;
        spawnRing(b.x, b.y - CFG.BALL_R + 0.05, b.z, th.acc);
        updateHud(); if (e.total % 10 === 0) saveStats();
        break;
      case 'door':
        Snd.transition(); trans = true;
        $('t1').textContent = 'أتممتَ ' + ar(CFG.GOAL) + ' — ' + DHIKR[e.dhikr];
        $('t2').textContent = 'التالي: ' + DHIKR[e.next];
        fireBurst(b.x, b.y + 2, b.z - 1.5, '#ffd978', 4);
        updateHud(); saveStats();
        break;
      case 'dhikrChange':
        trans = false; ballOverride = null; camera.fov = baseFov; camera.updateProjectionMatrix();
        setTheme(sim.dhikrIdx, false); hudCache = {}; updateHud();
        $('flash').style.opacity = 0; $('trans').style.opacity = 0;
        break;
      case 'miss': Snd.fall(); break;
      case 'dead':
        fireBurst(e.x, CFG.LAVA_Y + 0.3, e.z, '#ff8a3a', 5); Voice.cancel(); saveStats(); updateHud();
        clearTimeout(deadTimer);
        deadTimer = setTimeout(function () {
          $('oScore').textContent = ar(sim.score); $('oTotal').textContent = ar(sim.total);
          $('oBest').textContent = ar(best); $('oDhikr').textContent = DHIKR[sim.dhikrIdx];
          $('over').classList.remove('hidden');
        }, 750);
        break;
    }
  }

  /* ---------- الإطار ---------- */
  var last = performance.now(), camPos = new THREE.Vector3(0, camH, camDist);
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  function render(dt, now) {
    var b = sim.ball, t = sim.time, i;

    syncPlats(dt);

    /* الكرة */
    var bx = b.x, by = b.y, bz = b.z, sc = 1;
    if (trans && sim.state === 'door' && doorPlat) {
      var u = ease(sim.transT / CFG.TRANS_DUR / 0.35);
      bz = lerp(b.z, doorPlat.z - doorPlat.d / 2 + 0.2, u); by = b.y + u * 1.4; bx = lerp(b.x, doorPlat.baseX, u); sc = 1 - 0.85 * u;
    }
    ball.position.set(bx, by, bz);
    squash *= Math.max(0, 1 - dt * 9);
    var st = squash * 0.35, stretch = 0;
    if (sim.jump) { var js = (t - sim.jump.t0) / sim.jump.T; stretch = Math.sin(Math.max(0, Math.min(1, js)) * Math.PI) * 0.12; }
    ball.scale.set(sc * (1 + st - stretch * 0.5), sc * (1 - st + stretch), sc * (1 + st - stretch * 0.5));
    ball.visible = sim.state !== 'dead';
    ballLight.position.set(bx, by + 0.5, bz + 0.5);

    /* ظل الكرة على المنصة الهدف */
    var tg = sim.jump ? sim.jump.target : null;
    if (tg && Math.abs(bz - tg.z) < tg.d / 2 + 0.3) {
      shadow.visible = true; shadow.position.set(b.x, L.platY(tg, t) + CFG.PLAT_H / 2 + 0.02, b.z);
    } else if (!sim.jump && sim.state === 'play') {
      shadow.visible = true; shadow.position.set(b.x, by - CFG.BALL_R + 0.02, b.z);
    } else shadow.visible = false;

    /* حلقات */
    for (i = 0; i < rings.length; i++) {
      var r = rings[i]; if (r.userData.t > 1) { r.visible = false; continue; }
      r.userData.t += dt * 2.4; var k = r.userData.t; r.scale.setScalar(1 + k * 2.2); r.material.opacity = Math.max(0, 0.8 * (1 - k));
    }

    /* الباب */
    doorPlat = null;
    for (i = 0; i < sim.plats.length; i++) if (sim.plats[i].isDoor) { doorPlat = sim.plats[i]; break; }
    if (doorPlat) {
      door.visible = true;
      door.position.set(doorPlat.baseX, L.platY(doorPlat, t) + CFG.PLAT_H / 2, doorPlat.z - doorPlat.d / 2 + 0.2);
      var pulse = 0.78 + 0.22 * Math.sin(now * 0.005);
      portalMat.opacity = pulse; halo.scale.setScalar(0.92 + 0.12 * Math.sin(now * 0.004)); doorLight.intensity = 1.2 + 0.8 * pulse;
    } else door.visible = false;

    /* الثيم والحمم */
    var f = Math.min(1, dt * 2);
    themeNow.light.lerp(themeTo.light, f); themeNow.fog.lerp(themeTo.fog, f); themeNow.lava.lerp(themeTo.lava, f);
    lavaLight.color.copy(themeNow.light); lavaLight.intensity = 1.4 + 0.35 * Math.sin(now * 0.008) + 0.2 * Math.sin(now * 0.021);
    lavaLight.position.set(bx, CFG.LAVA_Y + 2.2, bz - 3);
    scene.fog.color.copy(themeNow.fog); scene.background.copy(themeNow.fog).multiplyScalar(0.8);
    lavaMat1.color.copy(themeNow.lava); lavaMat2.color.copy(themeNow.light); embMat.color.copy(themeNow.light);
    lava1.position.z = Math.round(b.z / 30) * 30 - 30; lava2.position.z = Math.round(b.z / 20) * 20 - 30;
    lava1.position.x = lava2.position.x = 0;
    lavaTex1.offset.y = (now * 0.00005) % 1; lavaTex1.offset.x = Math.sin(now * 0.0002) * 0.05;
    lavaTex2.offset.y = (-now * 0.00008) % 1; lavaTex2.offset.x = Math.cos(now * 0.00015) * 0.08;

    /* صخور */
    for (i = 0; i < rocks.length; i++) {
      var rk = rocks[i], span = 132; // تدوير الصخور حول موضع الكرة
      var zz = b.z - 70 + ((((rk.userData.off - b.z) % span) + span) % span);
      rk.position.set(rk.userData.side * rk.userData.dx, CFG.LAVA_Y + 2.5 * rk.userData.sy, zz);
    }

    /* جمرات */
    for (i = 0; i < EMB; i++) {
      embPos[i * 3 + 1] += embSpd[i] * dt;
      if (embPos[i * 3 + 1] > 10 || embPos[i * 3 + 2] > b.z + 10) {
        embPos[i * 3] = b.x + (Math.random() - 0.5) * 26; embPos[i * 3 + 1] = CFG.LAVA_Y; embPos[i * 3 + 2] = b.z - Math.random() * 44;
      }
    }
    embGeo.attributes.position.needsUpdate = true;

    /* انفجار */
    if (burst.visible) {
      burT += dt;
      for (i = 0; i < BUR; i++) {
        burPos[i * 3] += burVel[i * 3] * dt; burPos[i * 3 + 1] += burVel[i * 3 + 1] * dt; burPos[i * 3 + 2] += burVel[i * 3 + 2] * dt;
        burVel[i * 3 + 1] -= 7 * dt;
      }
      burGeo.attributes.position.needsUpdate = true; burMat.opacity = Math.max(0, 1 - burT / 1.3);
      if (burT > 1.3) burst.visible = false;
    }

    /* مرحلة الانتقال */
    if (trans && sim.state === 'door') {
      var p = sim.transT / CFG.TRANS_DUR;
      camera.fov = baseFov + 26 * ease(p / 0.4) * (1 - ease((p - 0.8) / 0.2)); camera.updateProjectionMatrix();
      var fl = p < 0.35 ? p / 0.35 : (p < 0.55 ? 1 : Math.max(0, 1 - (p - 0.55) / 0.35));
      $('flash').style.opacity = fl;
      $('trans').style.opacity = p < 0.3 ? 0 : (p < 0.4 ? (p - 0.3) / 0.1 : (p < 0.85 ? 1 : Math.max(0, 1 - (p - 0.85) / 0.15)));
    }

    /* الكاميرا خلف الشخصية */
    var cyBase = Math.max(-1, Math.min(3, b.y)), cx = b.x * 0.7;
    var target = new THREE.Vector3(cx, cyBase + camH, bz + camDist);
    if (trans && doorPlat) target.z = doorPlat.z + camDist - 1.5;
    if (camSnap) { camPos.copy(target); camSnap = false; } else camPos.lerp(target, 1 - Math.exp(-dt * 5));
    camera.position.copy(camPos);
    camera.lookAt(camPos.x * 0.9, Math.max(0, by * 0.5), bz - 6);

    renderer.render(scene, camera);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused) return;
    if (running) {
      if (keys.l || keys.r) sim.addTarget(((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * 8 * dt);
      sim.step(dt);
      var ev = sim.events; sim.events = [];
      for (var i = 0; i < ev.length; i++) onEvent(ev[i]);
    } else { sim.events.length = 0; }
    render(dt, now);
  }

  setTheme(0, true); updateHud();
  window.__JD = { sim: sim, onEvent: onEvent };
  requestAnimationFrame(frame);
})();
