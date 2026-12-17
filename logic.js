/* قفزة وذكر — منطق اللعبة (بدون أي اعتماد على المتصفح أو Three.js) */
(function (root) {
  'use strict';

  var CFG = {
    PLAT_W: 2.6, PLAT_D: 2.6, PLAT_H: 0.5, BALL_R: 0.5,
    START_W: 4, DOOR_W: 5, DOOR_D: 4,
    JUMP_T: 1.15,      // زمن القفزة (يكفي لإتمام نطق الذكر)
    HOP_T: 0.6,        // قفزة الانتظار في المكان
    GAP_MIN: 3.4, GAP_MAX: 4.4,
    LAVA_Y: -4.2, TOL: 0.22, MAX_X: 5.0, BASE_X: 2.4,
    GOAL: 100, AHEAD: 9, GRAVITY: 16, TRANS_DUR: 2.6
  };
  var DHIKR = ['أستغفر الله', 'الحمد لله', 'سبحان الله', 'الله أكبر', 'صلي على محمد'];
  var VANISH_P = 3.0;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function stageOf(k) { return Math.min(4, Math.floor((k - 1) / 25) + 1); }

  function platX(p, t) { return p.baseX + p.ax * Math.sin(p.wx * t + p.px); }
  function platY(p, t) { return p.baseY + p.ay * Math.sin(p.wy * t + p.py); }
  function phaseOf(p, t) { return (((t + p.vOff) % VANISH_P) + VANISH_P) % VANISH_P; }
  // صلبة: المنصة التي يقف عليها اللاعب لا تختفي أبداً
  function platSolid(p, t) {
    if (p.occupied || !p.vanish) return true;
    var ph = phaseOf(p, t);
    return ph < 2.0 || ph >= 2.85;
  }
  function platSolidSafe(p, t) {
    return platSolid(p, t - 0.25) && platSolid(p, t) && platSolid(p, t + 0.25);
  }
  function platWarn(p, t) {
    if (p.occupied || !p.vanish) return false;
    var ph = phaseOf(p, t);
    return ph >= 1.4 && ph < 2.0;
  }
  function platAlpha(p, t) {
    if (p.occupied || !p.vanish) return 1;
    var ph = phaseOf(p, t);
    if (ph < 1.4) return 1;
    if (ph < 2.0) return (Math.floor(ph * 8) % 2) ? 0.3 : 1;
    if (ph < 2.85) return 0;
    return (ph - 2.85) / 0.15;
  }

  function Sim(opts) {
    opts = opts || {};
    this.rand = opts.rand || Math.random;
    this.events = [];
    this.nextId = 1;
    this.dhikrIdx = 0;
    this.total = 0;
    this.reset(false);
  }

  Sim.prototype.reset = function (keepDhikr) {
    if (!keepDhikr) this.dhikrIdx = 0;
    this.time = 0; this.state = 'ready';
    this.count = 0; this.score = 0;
    this.plats = []; this.cur = 0;
    this.doorGenerated = false; this.toDoor = false;
    this.jump = null; this.delay = 0.8; this.transT = 0;
    this.vy = 0; this.vz = 0;
    this.plats.push({
      id: this.nextId++, z: 0, baseX: 0, baseY: 0, w: CFG.START_W, d: CFG.PLAT_D + 0.6,
      ax: 0, wx: 0, px: 0, ay: 0, wy: 0, py: 0, vanish: false, vOff: 0,
      isDoor: false, occupied: true, kind: 0
    });
    this.ball = { x: 0, y: CFG.PLAT_H / 2 + CFG.BALL_R, z: 0 };
    this.targetX = 0;
    this.ensureAhead();
    this.events.push({ type: 'reset' });
  };

  Sim.prototype.start = function () { if (this.state === 'ready') this.state = 'play'; };

  Sim.prototype.addTarget = function (dx) {
    if (this.state === 'play' && !this.toDoor) {
      this.targetX = clamp(this.targetX + dx, -CFG.MAX_X, CFG.MAX_X);
    }
  };

  Sim.prototype.genPlatform = function (k) {
    var r = this.rand, prev = this.plats[this.plats.length - 1];
    var st = stageOf(k), p = clamp((k - 1 - (st - 1) * 25) / 24, 0, 1);
    var gap = lerp(CFG.GAP_MIN, CFG.GAP_MAX, r());
    var step = st === 1 ? 2.0 : 1.6;
    var plat = {
      id: this.nextId++, z: prev.z - gap,
      baseX: clamp(prev.baseX + (r() * 2 - 1) * step, -CFG.BASE_X, CFG.BASE_X),
      baseY: 0, w: CFG.PLAT_W, d: CFG.PLAT_D,
      ax: 0, wx: 0, px: 0, ay: 0, wy: 0, py: 0,
      vanish: false, vOff: r() * VANISH_P, isDoor: false, occupied: false, kind: 0
    };
    var dir = r() < 0.5 ? 1 : -1;
    if (st === 1) {
      if (k > 6 && !prev.vanish && r() < lerp(0.2, 0.5, p)) { plat.vanish = true; plat.kind = 4; }
    } else if (st === 2) {
      if (r() < 0.85) { plat.ax = lerp(0.6, 1.4, p); plat.wx = dir * lerp(0.9, 1.8, p); plat.px = r() * 6.28; plat.kind = 1; }
    } else if (st === 3) {
      if (r() < 0.85) { plat.ay = lerp(0.4, 1.1, p); plat.wy = lerp(0.9, 1.6, p); plat.py = r() * 6.28; plat.kind = 2; }
    } else {
      if (r() < 0.7) {
        plat.ax = lerp(0.7, 1.3, p); plat.wx = dir * lerp(1.0, 1.7, p); plat.px = r() * 6.28;
        plat.ay = lerp(0.4, 1.0, p); plat.wy = lerp(0.9, 1.5, p); plat.py = r() * 6.28; plat.kind = 3;
      } else if (!prev.vanish && r() < 0.4) { plat.vanish = true; plat.kind = 4; }
    }
    return plat;
  };

  Sim.prototype.genDoor = function () {
    var prev = this.plats[this.plats.length - 1];
    return {
      id: this.nextId++, z: prev.z - (CFG.GAP_MAX + 0.4), baseX: 0, baseY: 0,
      w: CFG.DOOR_W, d: CFG.DOOR_D, ax: 0, wx: 0, px: 0, ay: 0, wy: 0, py: 0,
      vanish: false, vOff: 0, isDoor: true, occupied: false, kind: 5
    };
  };

  Sim.prototype.ensureAhead = function () {
    while (!this.doorGenerated && this.plats.length - 1 - this.cur < CFG.AHEAD) {
      var k = this.count + (this.plats.length - this.cur); // رقم الهبوط الذي ستمنحه هذه المنصة
      if (k > CFG.GOAL) { this.plats.push(this.genDoor()); this.doorGenerated = true; break; }
      this.plats.push(this.genPlatform(k));
    }
  };

  Sim.prototype.step = function (dt) {
    this.time += dt;
    var b = this.ball;
    if (this.state === 'play') {
      if (this.toDoor) { var nd = this.plats[this.cur + 1]; if (nd) this.targetX = nd.baseX; }
      b.x += (this.targetX - b.x) * Math.min(1, dt * 12);
      if (this.jump) {
        this._flight();
      } else {
        var cp = this.plats[this.cur];
        b.y = platY(cp, this.time) + CFG.PLAT_H / 2 + CFG.BALL_R;
        this.delay -= dt;
        if (this.delay <= 0) this._startJump();
      }
    } else if (this.state === 'falling') {
      b.y += this.vy * dt; this.vy -= CFG.GRAVITY * dt; b.z += this.vz * dt;
      if (b.y <= CFG.LAVA_Y + 0.2) {
        this.state = 'dead';
        this.events.push({ type: 'dead', x: b.x, z: b.z, score: this.score, total: this.total });
      }
    } else if (this.state === 'door') {
      this.transT += dt;
      if (this.transT >= CFG.TRANS_DUR) this._finishDoor();
    }
  };

  Sim.prototype._startJump = function () {
    this.ensureAhead();
    var cp = this.plats[this.cur], nx = this.plats[this.cur + 1];
    var T = CFG.JUMP_T, tl = this.time + T, tg = nx, hop = false;
    if (!platSolidSafe(nx, tl)) { tg = cp; hop = true; T = CFG.HOP_T; tl = this.time + T; }
    var y0 = this.ball.y, y1 = platY(tg, tl) + CFG.PLAT_H / 2 + CFG.BALL_R;
    this.jump = {
      t0: this.time, T: T, y0: y0, y1: y1, z0: this.ball.z, z1: tg.z,
      H: hop ? 0.9 : 1.4 + 0.2 * Math.abs(y1 - y0), target: tg, hop: hop
    };
    this.events.push({ type: hop ? 'hop' : 'jump' });
  };

  Sim.prototype._flight = function () {
    var j = this.jump, s = (this.time - j.t0) / j.T, b = this.ball;
    if (s < 1) {
      b.y = lerp(j.y0, j.y1, s) + 4 * j.H * s * (1 - s);
      b.z = lerp(j.z0, j.z1, s);
      return;
    }
    this._land();
  };

  Sim.prototype._land = function () {
    var j = this.jump, p = j.target, b = this.ball, t = this.time;
    var ok = Math.abs(b.x - platX(p, t)) <= p.w / 2 + CFG.TOL && platSolid(p, t);
    if (!ok) {
      this.state = 'falling';
      this.vy = ((j.y1 - j.y0) - 4 * j.H) / j.T;
      this.vz = (j.z1 - j.z0) / j.T;
      this.jump = null;
      this.plats[this.cur].occupied = false;
      this.events.push({ type: 'miss', x: b.x, z: b.z });
      return;
    }
    b.z = p.z; b.y = platY(p, t) + CFG.PLAT_H / 2 + CFG.BALL_R;
    this.jump = null; this.delay = 0.04;
    if (j.hop) { this.events.push({ type: 'hoplanded', plat: p.id }); return; }

    this.plats[this.cur].occupied = false;
    this.cur++; p.occupied = true;
    if (p.isDoor) {
      this.state = 'door'; this.transT = 0; this.score += 50;
      this.events.push({ type: 'door', dhikr: this.dhikrIdx, next: (this.dhikrIdx + 1) % DHIKR.length, plat: p.id });
    } else {
      this.count++; this.total++; this.score += 10;
      if (this.count >= CFG.GOAL) this.toDoor = true;
      this.events.push({ type: 'land', count: this.count, total: this.total, score: this.score, dhikr: this.dhikrIdx, plat: p.id });
    }
    if (this.cur > 4) { var n = this.cur - 4; this.plats.splice(0, n); this.cur -= n; }
    this.ensureAhead();
  };

  Sim.prototype._finishDoor = function () {
    this.dhikrIdx = (this.dhikrIdx + 1) % DHIKR.length;
    this.count = 0; this.toDoor = false; this.doorGenerated = false;
    this.plats[this.cur].isDoor = false;
    this.state = 'play'; this.delay = 0.5; this.targetX = this.ball.x;
    this.events.push({ type: 'dhikrChange', dhikr: this.dhikrIdx });
    this.ensureAhead();
  };

  root.JDLogic = {
    CFG: CFG, DHIKR: DHIKR, Sim: Sim, stageOf: stageOf,
    platX: platX, platY: platY, platSolid: platSolid, platAlpha: platAlpha, platWarn: platWarn
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.JDLogic;
})(typeof window !== 'undefined' ? window : globalThis);
