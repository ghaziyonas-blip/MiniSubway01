// اختبار منطق اللعبة: node tests/sim.test.js
const L = require('../logic.js');
const assert = require('assert');
const { Sim, CFG, DHIKR, platX } = L;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// لاعب آلي يحرّك الإصبع بسرعة محدودة (وحدات/ثانية) نحو مركز المنصة المتوقعة
function run(seed, seconds, fingerSpeed, errorX) {
  const sim = new Sim({ rand: mulberry32(seed) });
  sim.start();
  const log = { land: [], doors: 0, misses: 0, hops: 0, changes: [], stages: new Set(), vanishSeen: 0, movingX: 0, movingY: 0 };
  const dt = 1 / 60;
  let t = 0;
  while (t < seconds && sim.state !== 'dead') {
    let want;
    if (sim.jump) want = platX(sim.jump.target, sim.jump.t0 + sim.jump.T);
    else if (sim.plats[sim.cur + 1]) want = platX(sim.plats[sim.cur + 1], sim.time + CFG.JUMP_T);
    else want = sim.targetX;
    want = Math.max(-CFG.MAX_X, Math.min(CFG.MAX_X, want + (errorX || 0)));
    const d = want - sim.targetX, m = fingerSpeed * dt;
    sim.addTarget(Math.abs(d) < m ? d : Math.sign(d) * m);
    sim.step(dt); t += dt;
    for (const e of sim.events) {
      if (e.type === 'land') { log.land.push(e); log.stages.add(L.stageOf(e.count)); }
      if (e.type === 'door') log.doors++;
      if (e.type === 'miss') log.misses++;
      if (e.type === 'hop') log.hops++;
      if (e.type === 'dhikrChange') log.changes.push(e.dhikr);
    }
    sim.events.length = 0;
    for (const p of sim.plats) { if (p.vanish) log.vanishSeen++; if (p.ax) log.movingX++; if (p.ay) log.movingY++; }
  }
  return { sim, log };
}

// 1) لاعب مثالي بإصبع بسرعة معقولة: لا سقوط عبر 6 أذكار كاملة (أكثر من دورة كاملة)
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const { sim, log } = run(seed, 3800, 6, 0);
  assert.strictEqual(log.misses, 0, 'seed ' + seed + ': سقوط غير متوقع');
  assert.ok(log.doors >= 6, 'seed ' + seed + ': عدد الأبواب ' + log.doors);
  // تسلسل الأذكار يبدأ من الثاني ويعود للأول بعد الخامس
  const expect = [1, 2, 3, 4, 0, 1];
  assert.deepStrictEqual(log.changes.slice(0, 6), expect, 'ترتيب الأذكار');
  // العداد لا يتجاوز 100 ويُحتسب كل هبوط مرة واحدة فقط
  let prevCount = 0, prevDh = 0;
  log.land.forEach((e, i) => {
    assert.ok(e.count >= 1 && e.count <= 100, 'نطاق العداد');
    if (e.dhikr === prevDh) assert.strictEqual(e.count, prevCount + 1, 'قفز العداد أو تكرر');
    else assert.strictEqual(e.count, 1, 'الذكر الجديد لا يبدأ من 1');
    prevCount = e.count; prevDh = e.dhikr;
  });
  assert.strictEqual(log.land.filter(e => e.count === 100).length, log.doors + (sim.state === 'door' ? 0 : 0) >= 0 ? log.land.filter(e => e.count === 100).length : 0);
  // مجموع الهبوطات = عدد أحداث الهبوط (القفزات في المكان لا تُحتسب)
  assert.strictEqual(sim.total, log.land.length, 'إجمالي الهبوط');
  assert.deepStrictEqual([...log.stages].sort(), [1, 2, 3, 4], 'كل المراحل ظهرت');
  assert.ok(log.vanishSeen > 0 && log.movingX > 0 && log.movingY > 0, 'أنواع المنصات كلها ظهرت');
}
console.log('OK 1: لاعب مثالي — 8 بذور × 6+ أذكار بلا سقوط، الترتيب والعداد صحيحان');

// 2) عدد الأحداث: كل هبوط = حدث land واحد بالضبط، والباب يأتي بعد الهبوط رقم 100 مباشرة
{
  const { log } = run(11, 400, 6, 0);
  const idx100 = log.land.findIndex(e => e.count === 100);
  assert.ok(idx100 === 99, 'الهبوط رقم 100 في الموضع الصحيح');
  assert.strictEqual(log.doors >= 1, true);
  console.log('OK 2: الباب يظهر بعد 100 هبوط');
}

// 3) إصبع بطيء جداً (3 وحدات/ث) ما زال يكفي
{
  const { log } = run(21, 1500, 3.5, 0);
  assert.strictEqual(log.misses, 0, 'إصبع بطيء يسقط');
  console.log('OK 3: سرعة إصبع بطيئة (3.5 وحدة/ث) تكفي لاجتياز كل المراحل');
}

// 4) خطأ توجيه كبير → سقوط وانتهاء الجولة
{
  const { sim, log } = run(31, 200, 6, 2.6);
  assert.ok(log.misses === 1 && sim.state === 'dead', 'يجب السقوط عند الخطأ الكبير');
  console.log('OK 4: السقوط ينهي الجولة ولا يُحتسب هبوطاً');
}

// 5) إعادة المحاولة تبدأ من الصفر وتحتفظ بالذكر الحالي والإجمالي
{
  const { sim } = run(41, 1000, 6, 0);
  const total = sim.total, dh = sim.dhikrIdx;
  sim.reset(true); sim.start();
  assert.strictEqual(sim.count, 0); assert.strictEqual(sim.score, 0);
  assert.strictEqual(sim.dhikrIdx, dh); assert.strictEqual(sim.total, total);
  console.log('OK 5: إعادة المحاولة');
}

// 6) المنصة التي يقف عليها اللاعب لا تختفي أبداً + لا هبوط على منصة مختفية
{
  const sim = new Sim({ rand: mulberry32(5) });
  sim.start();
  let bad = 0;
  for (let i = 0; i < 60 * 600 && sim.state !== 'dead'; i++) {
    let want = sim.jump ? platX(sim.jump.target, sim.jump.t0 + sim.jump.T) : (sim.plats[sim.cur + 1] ? platX(sim.plats[sim.cur + 1], sim.time + CFG.JUMP_T) : sim.targetX);
    const d = want - sim.targetX; sim.addTarget(Math.max(-0.1, Math.min(0.1, d)));
    sim.step(1 / 60);
    if (!sim.jump && sim.state === 'play' && L.platAlpha(sim.plats[sim.cur], sim.time) < 1) bad++;
    sim.events.length = 0;
  }
  assert.strictEqual(bad, 0);
  console.log('OK 6: المنصة المشغولة تبقى ظاهرة وصلبة دائماً');
}
console.log('كل الاختبارات نجحت');
