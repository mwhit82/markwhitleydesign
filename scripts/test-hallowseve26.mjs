import test from 'node:test';
import assert from 'node:assert/strict';
import { moduleUrl } from './rally-test-loader.mjs';
import { resolve } from 'node:path';
const s = await import(await moduleUrl(resolve('components/hallowseve26/simulation.ts')));
// Isolated daytime fixture for existing economy/navigation regressions.
const fixture = () => {
  const g = s.newGame();
  g.intro = 3;
  g.phase = 'day';
  g.day = 2;
  g.time = -10000;
  g.pending = [];
  g.troops = [];
  g.tip = null;
  g.tipQuiet = 0;
  g.buildings = g.buildings.filter((b) => b.kind !== 'nutcracker');
  return g;
};
const staff = (g) => {
  for (const kind of ['lumber', 'quarry', 'sawmill', 'workshop']) {
    const b = g.buildings.find((b) => b.kind === kind && b.progress === 1);
    if (!b) continue;
    const harvest = ['lumber', 'quarry'].includes(kind);
    s.assignCrew(
      g,
      {
        type: harvest ? 'harvest' : 'operate',
        buildingId: b.id,
        ...(harvest ? { depositId: kind === 'lumber' ? 1 : 4 } : {}),
      },
      harvest ? 2 : 1,
    );
  }
};
const advance = (g, seconds) => {
  for (let i = 0; i < seconds * 20; i++) s.tick(g, 0.05);
};
const rich = (g) => {
  g.stock = { wood: 10000, planks: 10000, stone: 10000, toys: 10000 };
};
const build = (g, kind, x, z) => {
  assert.equal(s.place(g, kind, x, z), true, `${kind} ${x},${z}: ${g.message}`);
  const b = g.buildings.at(-1);
  s.assignCrew(g, { type: 'build', buildingId: b.id }, Math.min(1, s.idleElves(g).length));
  return b;
};
const complete = (g, kind, x, z) => {
  const b = build(g, kind, x, z);
  b.progress = 1;
  return b;
};

test('Halloween intro waits; daylight has a sunset deadline and resources never replenish', () => {
  const g = s.newGame();
  advance(g, 300);
  assert.equal(g.phase, 'night');
  assert.equal(g.elapsed, 0);
  for (let i = 0; i < 3; i++) s.advanceIntro(g);
  advance(g, 180);
  assert.equal(g.phase, 'day');
  assert.equal(g.day, 2);
  const n = g.deposits[0].amount;
  g.time = s.dayDuration(g) - 0.05;
  advance(g, 0.1);
  assert.equal(g.phase, 'night');
  assert.equal(g.deposits[0].amount, n);
});
test('construction pays once, rejects overlap, water, camp territory; removal refunds half', () => {
  const g = fixture();
  const before = g.stock.stone;
  const b = build(g, 'wall', 5, 1);
  assert.equal(g.stock.stone, before - 8);
  assert.equal(s.place(g, 'wall', 5, 1), false);
  assert.equal(s.place(g, 'wall', Math.round(s.riverX(0)), 0), false);
  assert.equal(s.place(g, 'wall', 23, -5), false);
  assert.equal(s.demolish(g, b.id), true);
  assert.equal(g.stock.stone, before - 4);
  assert.equal(s.demolish(g, g.buildings[0].id), false);
});
test('physical harvesting and delivery conserve raw materials', () => {
  const g = fixture();
  g.buildings = g.buildings.filter((b) => !['sawmill', 'workshop'].includes(b.kind));
  const total = () =>
    g.stock.wood +
    g.stock.stone +
    g.deposits.reduce((n, d) => n + d.amount, 0) +
    g.elves.reduce((n, e) => n + e.cargo.wood + e.cargo.stone, 0);
  const before = total();
  staff(g);
  advance(g, 90);
  assert.ok(Math.abs(total() - before) < 0.00001);
  assert.ok(g.stock.wood > 100);
  assert.ok(g.stock.stone > 160);
  assert.ok(g.elves.some((e) => Object.values(e.cargo).some((n) => n > 0)));
});
test('elves construct and run delivered-log to plank to toy chain', () => {
  const g = fixture();
  const b = build(g, 'workshop', 3, -7);
  const toys = g.stock.toys;
  advance(g, 100);
  staff(g);
  advance(g, 140);
  assert.equal(b.progress, 1);
  assert.ok(
    g.stock.toys > toys,
    JSON.stringify({ stock: g.stock, jobs: g.elves.map((e) => e.job), inv: b.inventory }),
  );
  assert.ok(g.deposits.some((d) => d.amount < 900));
});
test('recruitment reserves capacity, spends supplies, and pauses at night', () => {
  const g = fixture();
  rich(g);
  const b = complete(g, 'workshop', 3, -7);
  assert.equal(s.recruit(g, b.id, 'infantry'), true);
  assert.equal(g.stock.toys, 9992);
  g.phase = 'night';
  g.pending = ['king'];
  g.spawnTimer = 10000;
  advance(g, 10);
  assert.equal(g.troops.length, 0);
  g.phase = 'day';
  advance(g, 10);
  assert.equal(g.troops.length, 1);
  assert.equal(b.queue.length, 0);
  for (let i = 0; i < 30; i++) s.recruit(g, b.id, 'ranger');
  assert.ok(s.population(g) <= s.capacity(g));
  assert.ok(b.queue.length <= 5);
});
test('homes welcome workers; shrines restore once and respect housing', () => {
  const g = fixture();
  rich(g);
  const b = build(g, 'home', -8, 5);
  advance(g, 90);
  assert.equal(b.progress, 1);
  assert.equal(g.elves.length, 10);
  g.enemies = [];
  s.restoreShrine(g, 1);
  advance(g, 40);
  assert.equal(g.shrines[0].restored, true);
  assert.equal(g.elves.length, 12);
  s.restoreShrine(g, 1);
  advance(g, 2);
  assert.equal(g.elves.length, 12);
});
test('bridges are traversable and river water is not', () => {
  const g = fixture();
  const path = s.route(g, { x: 5, z: 0 }, { x: 18, z: 0 });
  assert.ok(path.length > 15);
  assert.ok(path.every((p) => !s.water(p.x, p.z)));
  assert.ok(path.some((p) => s.bridge(p.x, p.z)));
});
test('gates admit followers but sealed castles require enemy breach routes', () => {
  const g = fixture();
  rich(g);
  g.elves = [];
  for (let x = -3; x <= 3; x++)
    for (let z = -3; z <= 3; z++)
      if (x === -3 || x === 3 || z === -3 || z === 3) {
        const b = s.buildingAt(g, x, z);
        if (b && b.kind !== 'hearth') s.demolish(g, b.id);
        if (!s.buildingAt(g, x, z)) complete(g, x === -3 && z === 0 ? 'gate' : 'wall', x, z);
      }
  assert.ok(s.route(g, { x: -10, z: 0 }, { x: -3, z: 0 }).length);
  assert.equal(s.route(g, { x: -10, z: 0 }, { x: -3, z: 0 }, 0, true).length, 0);
  assert.ok(s.route(g, { x: -10, z: 0 }, { x: 0, z: 1 }, 0, true, true).length);
});
test('camp destruction suppresses reinforcements and cannot replay rewards', () => {
  const g = fixture();
  const baseline = s.wave(6).length;
  g.day = 6;
  g.camps[0].hp = 0;
  advance(g, 0.05);
  assert.equal(g.camps[0].cleared, true);
  const toys = g.stock.toys;
  advance(g, 0.05);
  assert.equal(g.stock.toys, toys);
  assert.ok(!g.enemies.some((e) => e.campId === 1));
  s.startNight(g);
  assert.ok(g.pending.length < baseline);
});
test('attack orders clear camps, while move and guard orders retain their destinations', () => {
  const g = fixture();
  rich(g);
  const b = complete(g, 'workshop', 3, -7);
  for (let i = 0; i < 5; i++) s.recruit(g, b.id, 'artillery');
  advance(g, 100);
  const c = g.camps[0];
  g.enemies = [];
  for (const t of g.troops) {
    t.x = c.x - 6;
    t.z = c.z;
  }
  s.command(
    g,
    g.troops.map((t) => t.id),
    'attack',
    c,
  );
  advance(g, 40);
  assert.equal(c.cleared, true);
  s.command(
    g,
    g.troops.map((t) => t.id),
    'guard',
    { x: 20, z: 0 },
  );
  advance(g, 15);
  assert.ok(g.troops.every((t) => t.order.type === 'guard' && s.distance(t, t.order.target) < 1));
});
test('cheer heals and blessing reduces nearby incoming damage with cooldowns', () => {
  const g = fixture();
  g.santa.hp = 100;
  assert.equal(s.cheerBurst(g), true);
  assert.equal(g.santa.hp, 190);
  assert.equal(s.cheerBurst(g), false);
  assert.equal(s.blessing(g), true);
  assert.equal(s.blessing(g), false);
  assert.equal(g.santa.shield, 10);
  advance(g, 11);
  assert.equal(g.santa.shield, 0);
});
test('v3 saves resume deterministically; v1, malformed orders and missing stock fail safely', () => {
  const g = fixture();
  build(g, 'workshop', 3, -7);
  advance(g, 30);
  const copy = s.loadGame(s.saveGame(g));
  assert.ok(copy);
  advance(g, 40);
  advance(copy, 40);
  assert.deepEqual(copy.stock, g.stock);
  assert.deepEqual(JSON.parse(JSON.stringify(copy.elves)), JSON.parse(JSON.stringify(g.elves)));
  assert.deepEqual(copy.buildings, g.buildings);
  for (const raw of [
    'null',
    'bad',
    '{}',
    JSON.stringify({ ...g, version: 1 }),
    JSON.stringify({ ...g, stock: { wood: 1 } }),
    JSON.stringify({ ...g, santa: { ...g.santa, shield: 'bad' } }),
  ])
    assert.equal(s.loadGame(raw), null);
});
test('final siege alone does not win: all three camps must be cleared', () => {
  const g = fixture();
  g.day = 12;
  g.phase = 'night';
  g.pending = [];
  advance(g, 0.05);
  assert.equal(g.finalSiegeWon, true);
  assert.equal(g.phase, 'day');
  for (const c of g.camps) c.hp = 0;
  advance(g, 0.05);
  assert.equal(g.phase, 'won');
  const before = s.saveGame(g);
  advance(g, 10);
  assert.equal(s.saveGame(g), before);
});
test('undefended keep falls; terminal state stops the simulation', () => {
  const g = fixture();
  g.elves = [];
  g.santa.recovering = 10000;
  g.day = 8;
  s.startNight(g);
  advance(g, 400);
  assert.equal(g.phase, 'lost');
  const before = s.saveGame(g);
  advance(g, 2);
  assert.equal(s.saveGame(g), before);
});
test('expanded defences survive all twelve waves with a complete Christmas victory', () => {
  const g = fixture();
  g.day = 1;
  rich(g);
  g.elves = [];
  g.santa.recovering = 10000;
  for (const c of g.camps) c.hp = 0;
  advance(g, 0.05);
  const sites = [
    [-6, -2],
    [-6, 5],
    [4, 1],
    [3, -5],
    [-3, -7],
    [5, 5],
    [-8, 0],
    [-1, 7],
  ];
  for (const [x, z] of sites) {
    const b = complete(g, 'nutcracker', x, z);
    s.upgrade(g, b.id);
  }
  const report = [];
  for (let day = 1; day <= 12; day++) {
    assert.equal(g.day, day);
    for (const b of g.buildings) b.hp = b.maxHp;
    s.startNight(g);
    let t = 0;
    while (g.phase === 'night' && t < 400) {
      advance(g, 1);
      t++;
    }
    report.push({ day, t, hp: g.buildings[0].hp });
    assert.notEqual(g.phase, 'lost', JSON.stringify(report));
    assert.ok(t < 400, JSON.stringify(report));
  }
  assert.equal(g.phase, 'won');
  console.log('Campaign validation:', JSON.stringify(report));
});

test('starting supplies can build a workshop and two towers and survive the first night', () => {
  const g = fixture();
  build(g, 'workshop', 3, -7);
  build(g, 'nutcracker', -6, -2);
  build(g, 'nutcracker', -1, 7);
  advance(g, 120);
  const w = g.buildings.find((b) => b.kind === 'workshop');
  for (let i = 0; i < 3; i++) assert.equal(s.recruit(g, w.id, 'infantry'), true);
  advance(g, 30);
  s.command(
    g,
    g.troops.map((t) => t.id),
    'guard',
    { x: -4, z: 1 },
  );
  s.startNight(g);
  let t = 0;
  while (g.phase === 'night' && t < 300) {
    if (g.santa.burst === 0) s.cheerBurst(g);
    advance(g, 1);
    t++;
  }
  assert.equal(g.phase, 'day');
  assert.equal(g.day, 3);
  assert.ok(g.buildings[0].hp > 0);
});
test('a saved siege resumes with matching damage, kills and wave progress', () => {
  const g = fixture();
  build(g, 'nutcracker', -6, -2);
  advance(g, 30);
  s.startNight(g);
  advance(g, 18);
  const copy = s.loadGame(s.saveGame(g));
  assert.ok(copy);
  advance(g, 80);
  advance(copy, 80);
  assert.equal(g.kills, copy.kills);
  assert.equal(g.phase, copy.phase);
  assert.equal(g.day, copy.day);
  assert.deepEqual(g.buildings, copy.buildings);
  assert.deepEqual(JSON.parse(JSON.stringify(g.enemies)), JSON.parse(JSON.stringify(copy.enemies)));
});
test('blocked workshop exits retain queued recruits until a friendly gate opens', () => {
  const g = fixture();
  rich(g);
  g.elves = [];
  const w = complete(g, 'workshop', 3, -7);
  for (let x = 2; x <= 6; x++)
    for (let z = -8; z <= -4; z++)
      if ((x === 2 || x === 6 || z === -8 || z === -4) && !s.buildingAt(g, x, z)) complete(g, 'wall', x, z);
  s.recruit(g, w.id, 'infantry');
  advance(g, 12);
  assert.equal(g.troops.length, 0);
  assert.equal(w.queue.length, 1);
  s.demolish(g, s.buildingAt(g, 2, -7).id);
  complete(g, 'gate', 2, -7);
  advance(g, 1);
  assert.equal(g.troops.length, 1);
  assert.equal(w.queue.length, 0);
});

test('audio events fire once, never survive saves, and rejected actions are silent', () => {
  const g = fixture();
  rich(g);
  const b = build(g, 'workshop', 3, -7);
  assert.deepEqual(
    s.drainEvents(g).map((e) => e.type),
    ['place'],
  );
  assert.equal(s.place(g, 'workshop', 3, -7), false);
  assert.deepEqual(s.drainEvents(g), []);
  const events = [];
  for (let i = 0; i < 100; i++) {
    advance(g, 1);
    events.push(...s.drainEvents(g));
  }
  assert.equal(b.progress, 1);
  assert.equal(events.filter((e) => e.type === 'complete').length, 1);
  assert.ok(events.some((e) => e.type === 'hammer'));
  advance(g, 20);
  assert.equal(s.drainEvents(g).filter((e) => e.type === 'complete').length, 0);
  assert.equal(s.upgrade(g, b.id), true);
  assert.equal(s.upgrade(g, b.id), false);
  assert.deepEqual(
    s
      .drainEvents(g)
      .filter((e) => e.type !== 'step')
      .map((e) => e.type),
    ['upgrade'],
  );
  s.recruit(g, b.id, 'infantry');
  advance(g, 10);
  assert.equal(s.drainEvents(g).filter((e) => e.type === 'recruit').length, 1);
  build(g, 'wall', 5, 1);
  assert.deepEqual(s.drainEvents(s.loadGame(s.saveGame(g))), []);
  assert.equal(s.drainEvents(g).length, 1);
});

test('unassigned elves never gather; explicit crew counts cannot double-book workers', () => {
  const g = fixture();
  const before = { ...g.stock };
  advance(g, 20);
  assert.deepEqual(g.stock, before);
  const lumber = g.buildings.find((b) => b.kind === 'lumber');
  assert.equal(s.assignCrew(g, { type: 'harvest', buildingId: lumber.id, depositId: 1 }, 3), true);
  assert.equal(s.crewFor(g, lumber.id).length, 3);
  assert.equal(s.idleElves(g).length, 5);
  assert.equal(s.assignCrew(g, { type: 'harvest', buildingId: lumber.id, depositId: 4 }, 3), false);
  assert.equal(s.assignCrew(g, { type: 'harvest', buildingId: lumber.id, depositId: 1 }, 4), false);
  advance(g, 50);
  assert.ok(g.stock.wood > before.wood);
  assert.equal(g.stock.stone, before.stone);
});
test('recall preserves carried supplies and returns the elf to idle after delivery', () => {
  const g = fixture(),
    b = g.buildings.find((b) => b.kind === 'lumber');
  s.assignCrew(g, { type: 'harvest', buildingId: b.id, depositId: 1 }, 1);
  const e = s.crewFor(g, b.id)[0];
  for (let i = 0; i < 1000 && e.cargo.wood < 2; i++) s.tick(g, 0.05);
  assert.ok(e.cargo.wood > 0);
  const total = g.stock.wood + g.deposits[0].amount + e.cargo.wood;
  s.recallCrew(g, b.id);
  assert.equal(s.crewFor(g, b.id).length, 0);
  advance(g, 30);
  assert.equal(e.assignment, undefined);
  assert.equal(e.cargo.wood, 0);
  assert.ok(s.idleElves(g).includes(e));
  assert.ok(Math.abs(g.stock.wood + g.deposits[0].amount - total) < 1e-6);
});
test('finite deposits release crews; night shelter retains valid assignments', () => {
  const g = fixture(),
    b = g.buildings.find((b) => b.kind === 'lumber');
  s.assignCrew(g, { type: 'harvest', buildingId: b.id, depositId: 1 }, 2);
  g.phase = 'night';
  g.pending = ['king'];
  g.spawnTimer = 999;
  advance(g, 3);
  assert.equal(s.crewFor(g, b.id).length, 2);
  assert.ok(s.crewFor(g, b.id).every((e) => e.job === 'Sheltering'));
  g.phase = 'day';
  g.deposits[0].amount = 1;
  advance(g, 30);
  assert.equal(s.crewFor(g, b.id).length, 0);
  assert.equal(g.deposits[0].amount, 0);
  assert.equal(g.stock.wood, 101);
});
test('builders are explicit and multiple builders use diminishing work rates', () => {
  const g = fixture();
  rich(g);
  const b = build(g, 'workshop', 3, -7);
  s.recallCrew(g, b.id);
  advance(g, 20);
  assert.equal(b.progress, 0);
  assert.equal(s.constructionStatus(g, b), 'Waiting for builders');
  assert.equal(s.assignCrew(g, { type: 'build', buildingId: b.id }, 3), true);
  const crew = s.crewFor(g, b.id);
  for (const e of crew) {
    e.x = b.x - 1;
    e.z = b.z + 1;
  }
  advance(g, 10);
  assert.ok(Math.abs(b.progress - 20 / 75) < 0.0001);
  assert.match(s.constructionStatus(g, b, 2), /14s work remaining/);
});
test('destroyed workplace releases workers without deleting their cargo', () => {
  const g = fixture(),
    b = g.buildings.find((b) => b.kind === 'lumber');
  s.assignCrew(g, { type: 'harvest', buildingId: b.id, depositId: 1 }, 1);
  const e = s.crewFor(g, b.id)[0];
  e.cargo.wood = 3;
  e.x = -3;
  e.z = 3;
  g.buildings = g.buildings.filter((x) => x.id !== b.id);
  advance(g, 20);
  assert.equal(e.assignment, undefined);
  assert.equal(g.stock.wood, 103);
});
test('timed chapters use configured dates and emit warnings without granting resources', () => {
  const g = fixture();
  g.time = 179.95;
  g.day = 2;
  g.tip = null;
  g.tipQuiet = 0;
  advance(g, 0.1);
  assert.equal(g.tip, 'sunset');
  const stock = { ...g.stock };
  g.time = 239.95;
  advance(g, 0.1);
  assert.equal(g.phase, 'night');
  assert.ok(g.pending.length > 0);
  g.pending = [];
  g.enemies = g.enemies.filter((e) => e.campId);
  advance(g, 0.05);
  assert.equal(g.day, 3);
  assert.equal(s.CHAPTERS[g.day - 1][0], 'November 5');
  assert.deepEqual(g.stock, stock);
});
test('dismissed story tips persist and nonessential tips stay out of battles', () => {
  const g = fixture();
  s.offerTip(g, 'road');
  assert.equal(g.tip, 'road');
  s.dismissTip(g);
  g.tipQuiet = 0;
  s.offerTip(g, 'road');
  assert.equal(g.tip, null);
  g.phase = 'night';
  s.offerTip(g, 'idle');
  assert.equal(g.tip, null);
  s.offerTip(g, 'wounded');
  assert.equal(g.tip, 'wounded');
  const copy = s.loadGame(s.saveGame(g));
  assert.ok(copy.lessons.includes('road'));
});
test('v2 migration preserves the old payload and converts existing workplace assignments', () => {
  const g = fixture(),
    lumber = g.buildings.find((b) => b.kind === 'lumber');
  g.elves[0].source = lumber.id;
  const legacy = { ...g, version: 2 };
  for (const key of ['intro', 'lessons', 'tip', 'tipQuiet', 'delivered', 'migrated']) delete legacy[key];
  const raw = JSON.stringify(legacy),
    copy = s.loadGame(raw);
  assert.ok(copy);
  assert.equal(copy.version, 4);
  assert.equal(copy.migrated, true);
  assert.equal(copy.intro, 3);
  assert.equal(copy.time, 0);
  assert.deepEqual(copy.stock, g.stock);
  assert.equal(copy.elves[0].assignment.type, 'harvest');
  assert.equal(JSON.parse(raw).version, 2);
  assert.notEqual(s.SAVE_KEY, s.LEGACY_SAVE_KEY);
});
test('flying witches cross river cells and only anti-air weapons target them', () => {
  const g = fixture();
  g.enemies = [];
  g.elves = [];
  g.santa.x = 17;
  g.santa.z = 0;
  g.santa.cooldown = 999;
  const witch = { id: 999, clan: 'witch', x: 8, z: 0, hp: 200, maxHp: 200, cooldown: 999, slow: 0, path: [] };
  g.enemies.push(witch);
  const guard = {
    id: 998,
    kind: 'infantry',
    x: 8,
    z: 1,
    hp: 190,
    maxHp: 190,
    cooldown: 0,
    path: [],
    order: { type: 'guard', target: { x: 8, z: 1 } },
  };
  g.troops.push(guard);
  advance(g, 0.5);
  assert.equal(witch.hp, 200);
  g.troops = [];
  g.santa.recovering = 999;
  g.buildings = [g.buildings[0]];
  g.buildings[0].x = 18;
  g.buildings[0].z = 0;
  advance(g, 4);
  assert.ok(witch.x > 11, JSON.stringify(witch));
  const ranger = { ...guard, kind: 'ranger', x: witch.x, z: witch.z + 1 };
  g.troops.push(ranger);
  advance(g, 0.1);
  assert.ok(witch.hp < 200);
});
test('fixed simulation results match different render grouping at all speed options', () => {
  const a = fixture();
  staff(a);
  const b = s.loadGame(s.saveGame(a));
  advance(a, 20);
  for (let frame = 0; frame < 100; frame++) for (let step = 0; step < 4; step++) s.tick(b, 0.05);
  assert.deepEqual(b.stock, a.stock);
  assert.deepEqual(JSON.parse(JSON.stringify(b.elves)), JSON.parse(JSON.stringify(a.elves)));
});
test('building metadata and readiness expose useful requirements and anti-air warnings', () => {
  const g = fixture();
  g.day = 5;
  const r = s.readiness(g);
  assert.equal(r.label, 'Underprepared');
  assert.ok(r.warnings.some((x) => x.includes('rangers')));
  assert.equal(s.BUILD_INFO.workshop.seconds, 75);
  assert.match(s.BUILD_INFO.road.goal, /Optional/);
  assert.match(s.BUILD_INFO.nutcracker.produces, /air/);
});

test('chapter recommendations hold the Keep against all twelve uncleared wave mixes', () => {
  const report = [];
  for (let day = 1; day <= 12; day++) {
    for (const seed of [17, 83, 261225]) {
      const g = fixture();
      g.day = day;
      g.seed = seed;
      g.elves = [];
      g.santa.recovering = 9999;
      const target = s.readiness(g).target;
      const keep = g.buildings[0];
      for (let i = 0; i < target.towers; i++) {
        const [x, z] = [
          [-6, -2],
          [4, 1],
          [-1, 7],
          [-3, -7],
        ][i];
        const b = build(g, 'nutcracker', x, z);
        b.progress = 1;
        g.stock = { wood: 1000, planks: 1000, stone: 1000, toys: 1000 };
      }
      for (let i = 0; i < target.mortars; i++) {
        const b = build(g, 'jackbox', i ? 5 : -6, 5);
        b.progress = 1;
      }
      for (const [kind, count] of [
        ['infantry', target.guards],
        ['ranger', target.rangers],
      ])
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2,
            pos = { x: Math.sin(angle) * 4, z: Math.cos(angle) * 4 };
          g.troops.push({
            ...pos,
            id: g.nextId++,
            kind,
            hp: s.TROOPS[kind].hp,
            maxHp: s.TROOPS[kind].hp,
            cooldown: 0,
            path: [],
            order: { type: 'guard', target: pos },
          });
        }
      s.startNight(g);
      for (let t = 0; t < 600 && g.phase === 'night'; t++) advance(g, 1);
      assert.notEqual(g.phase, 'lost', `chapter ${day}, seed ${seed}`);
      assert.notEqual(g.phase, 'night', `wave stalled at ${day}`);
      report.push({ day, seed, keep: Math.round(keep.hp) });
    }
  }
  console.log('Readiness calibration: 36 waves, lowest Keep HP', Math.min(...report.map((r) => r.keep)));
});

test('v3 kingdom migrates without altering original, invalid holiday payloads are rejected', () => {
  const old = fixture();
  delete old.village;
  old.version = 3;
  const raw = JSON.stringify(old),
    g = s.loadGame(raw);
  assert.equal(g.version, 4);
  assert.deepEqual(g.stock, old.stock);
  assert.equal(g.village.auto, false);
  assert.equal(JSON.stringify(old), raw);
  for (const patch of [
    { coins: -1 },
    { families: [{}] },
    { groups: [1, 2, 3] },
    { difficulty: 'Impossible' },
    { spirit: null },
  ]) {
    assert.equal(s.loadGame(JSON.stringify({ ...g, village: { ...g.village, ...patch } })), null);
  }
});
test('first dawn, automatic crews, visits and save continuity use real stocks', () => {
  const g = s.newGame();
  g.village.auto = true;
  for (let i = 0; i < 3; i++) s.advanceIntro(g);
  while (g.phase === 'night' && g.elapsed < 90) s.tick(g, 0.05);
  assert.equal(g.day, 2);
  const checkpoint = s.saveGame(g);
  const p = s.suggestedSite(g, 'cocoa');
  assert.ok(s.place(g, 'cocoa', p.x, p.z));
  const rewards = [];
  const playAndCollect = (seconds) => {
    for (let i = 0; i < seconds * 20; i++) {
      s.tick(g, 0.05);
      rewards.push(...s.drainEvents(g).filter((event) => event.reward));
    }
  };
  playAndCollect(15);
  assert.equal(g.buildings.at(-1).progress, 1);
  const saved = s.loadGame(s.saveGame(g));
  assert.ok(saved);
  playAndCollect(75);
  advance(saved, 75);
  assert.equal(s.saveGame(g), s.saveGame(saved));
  assert.equal(rewards.length, 1);
  assert.equal(rewards[0].reward.venue, 'cocoa');
  assert.equal(rewards[0].reward.coins, 3);
  assert.equal(rewards[0].reward.spirit, 2);
  assert.ok(g.village.happy >= 2 && g.village.coins > 10 && g.village.spirit >= 4);
  s.startNight(g);
  assert.equal(g.village.families.length, 0);
  assert.equal(s.loadGame(checkpoint).village.happy, 0);
});
test('seasonal venues enforce both unlocks and coin costs, declining a placement costs nothing', () => {
  const g = fixture(),
    balance = g.village.coins;
  assert.match(s.placementError(g, 'rink', 5, 1), /chapter/);
  g.day = 5;
  assert.match(s.placementError(g, 'rink', 5, 1), /coins/);
  assert.equal(g.village.coins, balance);
  g.village.coins = 22;
  const p = s.suggestedSite(g, 'rink');
  assert.ok(s.place(g, 'rink', p.x, p.z));
  assert.equal(g.village.coins, 10);
  assert.equal(s.place(g, 'rink', p.x, p.z), false);
  assert.equal(g.village.coins, 10);
});
test('Spirit celebrations spend once, expire and can protect a night', () => {
  const g = fixture();
  g.village.spirit = 20;
  s.useSpirit(g);
  s.useSpirit(g);
  assert.equal(g.village.spirit, 10);
  assert.ok(g.village.lit);
  advance(g, 46);
  assert.equal(g.village.festivalTime, 0);
  s.startNight(g);
  s.useSpirit(g);
  assert.equal(g.village.spirit, 0);
  assert.equal(g.village.ward, 20);
});
test('postgame renews supplies, retains buildings, and allows optional nights', () => {
  const g = fixture();
  g.day = 12;
  g.phase = 'night';
  g.pending = [];
  for (const c of g.camps) c.cleared = true;
  advance(g, 0.1);
  assert.equal(g.phase, 'won');
  const before = g.buildings.length;
  s.continueKingdom(g);
  g.deposits[0].amount = 0;
  advance(g, 301);
  assert.equal(g.village.season, 2);
  assert.equal(g.phase, 'day');
  assert.equal(g.buildings.length, before);
  assert.ok(g.deposits[0].amount > 0);
  const copy = s.loadGame(s.saveGame(g));
  assert.ok(copy.village.endless);
  s.startNight(copy);
  assert.equal(copy.phase, 'night');
  assert.ok(copy.pending.length);
});
test('manual staffing overrides and squad destinations survive automation', () => {
  const g = fixture();
  const mill = g.buildings.find((b) => b.kind === 'sawmill');
  g.village.auto = true;
  g.village.manual = [mill.id];
  s.staff(g);
  assert.equal(s.crewFor(g, mill.id).length, 0);
  const team = s.newGame();
  team.village.line = true;
  team.village.groups[0] = team.troops.map((t) => t.id);
  s.command(team, team.village.groups[0], 'guard', { x: 0, z: 3 });
  assert.deepEqual(
    team.troops.map((t) => t.order.target.z),
    [3, 3, 3],
  );
  assert.deepEqual(s.loadGame(s.saveGame(team)).village.groups, team.village.groups);
});
test('scouts report distinct opening waves and locked recruits do not spend materials', () => {
  const g = fixture(),
    w = complete(g, 'workshop', 3, -7);
  const before = { ...g.stock };
  assert.equal(s.recruit(g, w.id, 'mage'), false);
  assert.deepEqual(g.stock, before);
  g.day = 5;
  assert.ok(s.recruit(g, w.id, 'mage'));
  assert.deepEqual(s.wave(5).slice(0, 4), Array(4).fill('witch'));
  assert.deepEqual(s.wave(7).slice(0, 6), Array(6).fill('zombie'));
  assert.equal(s.wave(12).at(-1), 'king');
});
test('dawn records lost venues, affordable emergency supplies restore a broken chain', () => {
  const g = fixture(),
    b = complete(g, 'cocoa', -3, 6);
  b.hp = 0;
  s.startNight(g);
  g.pending = [];
  advance(g, 0.05);
  assert.match(g.village.report, /Lost Hot chocolate/);
  const resumed = s.loadGame(s.saveGame(g));
  assert.deepEqual(resumed.village.rebuild, ['cocoa']);
  assert.equal(s.place(resumed, 'cocoa', 2, 1), false);
  assert.deepEqual(resumed.village.rebuild, ['cocoa']);
  const site = s.suggestedSite(resumed, 'cocoa');
  const wood = resumed.stock.wood;
  assert.ok(s.place(resumed, 'cocoa', site.x, site.z));
  assert.equal(resumed.stock.wood, wood - s.CATALOG.cocoa.cost.wood);
  assert.deepEqual(resumed.village.rebuild, []);
  const old = JSON.parse(s.saveGame(g));
  delete old.village.rebuild;
  assert.deepEqual(s.loadGame(JSON.stringify(old)).village.rebuild, []);
  g.stock.wood = 0;
  g.village.coins = 12;
  assert.ok(s.relief(g));
  assert.equal(g.village.coins, 0);
  assert.equal(g.stock.wood, 20);
  assert.equal(s.relief(g), false);
});
test('individual venue service, queued visits and destroyed destinations never strand a family', () => {
  const g = fixture();
  g.day = 10;
  g.village.coins = 100;
  const ice = complete(g, 'rink', -5, 6);
  advance(g, 18);
  assert.ok(g.village.visits >= 1);
  ice.hp = 0;
  advance(g, 60);
  assert.ok(!g.village.families.some((f) => f.target === ice.id));
  assert.ok(s.loadGame(s.saveGame(g)));
});
test('guild repairs spend one fee on damaged buildings and cannot be repeated at full health', () => {
  const g = fixture();
  g.village.coins = 100;
  g.buildings[0].hp -= 50;
  g.buildings[1].hp -= 60;
  assert.ok(s.restoreVillage(g));
  assert.equal(g.buildings[0].hp, g.buildings[0].maxHp);
  assert.equal(g.village.coins, 60);
  assert.equal(s.restoreVillage(g), false);
});

test('scouting counts match the night after camp captures and commander reinforcements', () => {
  for (const day of [2, 5, 9, 12]) {
    const g = fixture();
    g.day = day;
    g.village.difficulty = 'Commander';
    g.camps[0].cleared = true;
    const before = s.saveGame(g);
    const incoming = s.forecast(g);
    assert.equal(s.saveGame(g), before);
    s.startNight(g);
    assert.deepEqual(g.pending, incoming);
    assert.deepEqual(s.forecast(g), incoming);
    advance(g, 1.1);
    assert.equal(s.forecast(g).length, incoming.length);
  }
});

const holiday = () => {
  const g = fixture();
  g.day = 12;
  g.phase = 'won';
  g.finalSiegeWon = true;
  for (const c of g.camps) c.cleared = true;
  g.enemies = [];
  s.continueKingdom(g);
  g.village.spirit = 5000;
  g.village.coins = 500;
  rich(g);
  return g;
};
test('Older v4 kingdoms open with an empty book and corrupt projects are refused', () => {
  const g = holiday();
  delete g.village.book;
  const old = s.loadGame(s.saveGame(g));
  assert.deepEqual(old.village.book.built, []);
  old.village.book.built = [1, 1];
  assert.equal(s.loadGame(s.saveGame(old)), null);
  old.village.book.built = [2];
  old.village.book.route = [
    { x: 0, z: 0 },
    { x: 9, z: 0 },
  ];
  assert.equal(s.loadGame(s.saveGame(old)), null);
});
test('Spirit purchases require a completed site and never charge twice', () => {
  const g = holiday();
  assert.equal(s.buyMagic(g, 'built', 3), false);
  assert.ok(s.buyMagic(g, 'built', 1));
  assert.equal(s.buyMagic(g, 'built', 1), false);
  assert.equal(g.village.spirit, 4850);
  g.village.spirit = 59;
  assert.equal(s.buyMagic(g, 'hired', 0), false);
  for (let i = 0; i < 6; i++) {
    g.village.spirit = 100;
    assert.ok(s.buyMagic(g, 'hosted', i));
    assert.equal(s.buyMagic(g, 'hosted', i), false);
    advance(g, 46);
    assert.equal(g.village.book.party, -1);
  }
  assert.equal(g.village.book.hosted.length, 6);
});
test('Free landscaping can be repainted, saved and erased', () => {
  const g = holiday(),
    p = { x: 6, z: 1 };
  for (let i = 0; i < 7; i++) assert.equal(s.paint(g, p, i), '');
  assert.equal(g.village.book.marks.length, 1);
  assert.equal(s.loadGame(s.saveGame(g)).village.book.marks[0].kind, 6);
  assert.ok(s.placementError(g, 'road', 6, 1));
  assert.equal(s.paint(g, p, 7), '');
  assert.equal(g.village.spirit, 5000);
  assert.equal(g.village.book.marks.length, 0);
});
test('Express routes cross the river, survive reload and deliver freight and passengers', () => {
  const g = holiday();
  complete(g, 'station', -7, 6);
  assert.ok(s.buyMagic(g, 'built', 2));
  assert.ok(s.buyMagic(g, 'hired', 1));
  assert.equal(s.paint(g, { x: 6, z: 7 }, 8), '');
  assert.equal(s.paint(g, { x: 18, z: 7 }, 8), '');
  assert.ok(g.village.book.route.some((p) => s.water(p.x, p.z)));
  const copy = s.loadGame(s.saveGame(g));
  copy.village.book.service = 1;
  const before = copy.stock.stone;
  advance(copy, 40);
  assert.ok(copy.stock.stone > before);
  const trips = copy.village.book.trips;
  copy.village.book.service = 0;
  advance(copy, 40);
  assert.ok(copy.village.book.trips > trips);
  assert.ok(copy.village.spirit > 4740);
});
test('New land admits builders, grants one treasure and supplies renewable resources', () => {
  const g = holiday();
  assert.ok(!s.inKingdom(g, -24, -22));
  assert.ok(s.buyMagic(g, 'lands', 0));
  assert.ok(s.inKingdom(g, -24, -22));
  complete(g, 'home', -24, -22);
  advance(g, 2);
  assert.deepEqual(g.village.book.found, [0]);
  assert.equal(g.village.spirit, 4975);
  const copy = s.loadGame(s.saveGame(g));
  const before = copy.stock.wood;
  advance(copy, 30);
  assert.ok(copy.stock.wood > before);
  assert.equal(copy.village.spirit, 4975);
});
test('Midnight choices change the forecast and award medals only after survival', () => {
  for (const i of [0, 1, 2]) {
    const g = holiday();
    g.village.book.trial = i;
    const checkpoint = s.saveGame(g);
    s.startNight(g);
    assert.equal(g.pending.length, [16, 12, 3][i]);
    assert.deepEqual(s.loadGame(checkpoint).village.book.medals, [0, 0, 0]);
    g.pending = [];
    advance(g, 0.1);
    assert.equal(g.village.book.medals[i], 1);
    assert.equal(g.village.spirit, 5000 + [35, 60, 100][i]);
  }
});
test('Optional wins bring every building and troop home and account for ward costs', () => {
  const g = holiday();
  const save = s.saveGame(g);
  const original = JSON.parse(save);
  s.startNight(g);
  s.useSpirit(g);
  g.buildings = g.buildings.filter((b) => b.kind === 'hearth');
  g.troops = [];
  g.pending = [];
  advance(g, 0.1);
  const back = s.finishChallenge(g, save);
  assert.deepEqual(back.buildings, original.buildings);
  assert.equal(back.village.spirit, 5025);
  assert.equal(back.village.book.medals[0], 1);
  assert.equal(back.village.season, 2);
  assert.ok(s.loadGame(s.saveGame(back)));
});

test('Map jobs send the selected elf or summon an idle worker without redirecting the crew', () => {
  const g = fixture(),
    d = g.deposits[3],
    worker = g.elves.at(-1);
  const job = s.mapJob(g, undefined, d);
  assert.equal(job.depositId, d.id);
  assert.ok(s.dispatchElf(g, worker.id, d, job));
  assert.deepEqual(worker.assignment, job);
  assert.ok(s.dispatchElf(g, undefined, d, job));
  assert.equal(s.crewFor(g, job.buildingId).length, 2);
  assert.ok(s.dispatchElf(g, undefined, d, job));
  assert.equal(s.dispatchElf(g, undefined, d, job), false);
  advance(g, 9);
  assert.ok(d.amount < 900);
});
test('Specific elf orders return cargo, survive reload and yield to shelter at night', () => {
  const g = fixture(),
    e = g.elves[2],
    target = { x: 6, z: 0 };
  e.cargo.wood = 3;
  const before = g.stock.wood;
  assert.ok(s.dispatchElf(g, e.id, target));
  assert.ok(!s.idleElves(g).includes(e));
  const copy = s.loadGame(s.saveGame(g));
  advance(copy, 15);
  assert.equal(copy.stock.wood, before + 3);
  assert.ok(s.distance(copy.elves[2], target) < 0.2);
  s.startNight(g);
  assert.equal(e.destination, undefined);
  assert.equal(s.dispatchElf(g, e.id, target), false);
});
test('An individual guard goes to the marked tile and Santa casts only on arrival', () => {
  const g = fixture(),
    t = s.newGame().troops[0],
    p = { x: 6, z: 1 };
  g.troops = [t];
  s.command(g, [t.id], 'guard', p);
  assert.deepEqual(t.order.target, p);
  s.moveSanta(g, p, 'blessing');
  assert.equal(g.santa.shield, 0);
  const copy = s.loadGame(s.saveGame(g));
  advance(copy, 4);
  assert.ok(copy.santa.shield > 0);
  assert.equal(copy.santa.arrival, undefined);
  s.moveSanta(g, { x: 3, z: 4 });
  assert.equal(g.santa.arrival, undefined);
});
test('Choosing a particular operator relieves the previous one without losing supplies', () => {
  const g = fixture(),
    mill = g.buildings.find((b) => b.kind === 'sawmill'),
    job = s.mapJob(g, mill);
  assert.ok(s.dispatchElf(g, g.elves[0].id, mill, job));
  g.elves[0].cargo.planks = 2;
  assert.ok(!s.dispatchElf(g, undefined, mill, job));
  assert.ok(s.dispatchElf(g, g.elves[1].id, mill, job));
  assert.deepEqual(
    s.crewFor(g, mill.id).map((e) => e.id),
    [g.elves[1].id],
  );
  advance(g, 10);
  assert.equal(g.elves[0].cargo.planks, 0);
});

test('Skipping starts the real first night and keeps later tips off for this save only', () => {
  const g = s.newGame();
  s.skipTutorial(g);
  assert.equal(g.intro, 3);
  assert.equal(g.tip, null);
  advance(g, 1);
  assert.ok(g.elapsed > 0);
  assert.equal(g.phase, 'night');
  const copy = s.loadGame(s.saveGame(g));
  copy.tipQuiet = 0;
  copy.phase = 'day';
  for (const id of Object.keys(s.TIP_KEYS)) s.offerTip(copy, id);
  assert.equal(copy.tip, null);
  assert.equal(s.newGame().tip, 'welcome');
});

test('Early magic survives a reload and valid map orders skip both guard lessons', () => {
  const g = s.newGame();
  s.command(g, [], 'guard', g.santa);
  s.command(g, [g.troops[0].id], 'guard', { x: 999, z: 999 });
  assert.deepEqual(g.lessons, []);
  assert.equal(s.cheerBurst(g), true);
  assert.equal(g.tip, 'welcome');
  const copy = s.loadGame(s.saveGame(g));
  s.command(copy, [copy.troops[0].id], 'guard', copy.santa);
  assert.equal(copy.intro, 3);
  assert.equal(copy.tip, null);
  assert.deepEqual(
    copy.lessons.filter((id) => ['welcome', 'orders', 'powers'].includes(id)),
    ['powers', 'welcome', 'orders'],
  );
});

test('Only manual work teaches staffing and clears an active crew hint', () => {
  const g = fixture();
  s.staff(g);
  assert.ok(!g.lessons.includes('idle'));
  assert.ok(!g.lessons.includes('planks'));
  s.offerTip(g, 'idle');
  const mill = g.buildings.find((b) => b.kind === 'sawmill');
  const job = { type: 'operate', buildingId: mill.id };
  assert.equal(s.assignCrew(g, job, 9), false);
  assert.equal(g.tip, 'idle');
  assert.equal(s.assignCrew(g, job, 1), true);
  assert.equal(g.tip, null);
  assert.ok(g.lessons.includes('planks'));
});
