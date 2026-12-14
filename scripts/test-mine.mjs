import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { moduleUrl } from './rally-test-loader.mjs';
const {
  start,
  bounds,
  handSurface,
  dungeonLevel,
  stock,
  auras,
  equipAura,
  purchase,
  shelfX,
  shelf,
  daily,
  claimDrop,
  danger,
  firstShift,
  rank,
  access,
  discover,
  limit,
  wear,
  sees,
  sheltered,
  dist,
  quote,
  premium,
  rushBonus,
  dress,
  scan,
  scanRange,
  relics,
  market,
  sell,
  levels,
  readSave,
  dt,
  tick,
  idle,
  solid,
  centre,
  floor,
  capacity,
  coreQuota,
  objective,
  buy,
  cost,
  retry,
  value,
} = await import(await moduleUrl(resolve('lib/mine/simulation.ts')));
function advance(g, s, frames, input = {}) {
  for (let j = 0; j < frames; j++) tick(g, s, { ...idle, ...input });
}
function place(g, n) {
  Object.assign(g, {
    x: n.x,
    z: n.z,
    y: floor(g.i, n.z),
    vx: 0,
    vy: 0,
    vz: 0,
    ground: true,
  });
}
test('movement, slide momentum, jump, release, landing and diagonal limit', () => {
  const walk = start(0),
    slide = start(0),
    diag = start(0),
    s = readSave(null);
  for (const g of [walk, slide, diag])
    advance(g, s, 35, {
      forward: 1,
      slide: g === slide,
      right: g === diag ? 1 : 0,
    });
  assert(walk.z > 3 && slide.z > walk.z + 1);
  assert(Math.hypot(diag.x, diag.z) <= walk.z + 0.01);
  const v = slide.vz;
  advance(slide, s, 1, { slide: true, jump: true, forward: 1 });
  assert(slide.y > 0 && slide.vz >= v - 0.1);
  advance(slide, s, 65, { jump: true });
  assert(slide.ground);
});
test('walls, pillars and low clearances respect player size', () => {
  const g = start(1),
    p = g.rock[0],
    z = g.gates[0];
  assert(solid(g, 45, 0, 0, true));
  assert(solid(g, p.x, p.z, 0, true));
  assert(solid(g, centre(1, z), z, floor(1, z), false));
  assert(!solid(g, centre(1, z), z, floor(1, z), true));
});
test('fall returns to safe ground and keeps ore', () => {
  const g = start(2),
    s = readSave(null);
  g.bag = [1];
  const z = g.gaps[0].z;
  place(g, { x: centre(2, z), z });
  advance(g, s, 36);
  assert.equal(g.falls, 1);
  assert.equal(g.z, 0);
  assert.deepEqual(g.bag, [1]);
});
test('deposit rewards only once and a rare ore replaces cheaper ore when full', () => {
  const g = start(0),
    s = readSave(null);
  place(g, g.nodes[0]);
  advance(g, s, 180, { mine: true });
  assert.deepEqual(g.bag, [0]);
  g.bag = Array(capacity(g, s)).fill(0);
  place(g, g.nodes.at(-1));
  const before = value(g);
  advance(g, s, 180, { mine: true });
  assert(value(g) > before);
  assert.equal(g.bag.length, capacity(g, s));
  assert(g.bag.includes(2));
});
test('versions, malformed storage, costs and upgrade maximum', () => {
  const s = readSave('}');
  assert.deepEqual(readSave('{"version":2}'), s);
  assert.deepEqual(
    readSave(
      JSON.stringify({
        version: 1,
        mods: [90, -1],
        book: ['Gold', 'Gold', 'Alien'],
      }),
    ).book,
    ['Gold'],
  );
  assert(!buy(s, 0));
  s.cash = 1000;
  for (let j = 0; j < 3; j++) {
    const cash = s.cash;
    assert(buy(s, 1));
    assert.equal(s.cash, cash - cost(j));
  }
  assert(!buy(s, 1));
  assert.equal(capacity(start(1), s), 11);
  assert.deepEqual(readSave(JSON.stringify(s)), s);
});
for (const [i, l] of levels.entries())
  test(l.name + ' requires a quota, wakes, catches, retries and banks once', () => {
    const s = readSave(null),
      g = start(i);
    g.walkers = []; // Isolate stationary mining from the warden penalty.
    place(g, g.bell);
    advance(g, s, 1, { use: true });
    assert.equal(g.phase, 'dig');
    for (const n of g.nodes.slice(0, l.need)) {
      place(g, n);
      advance(g, s, 120, { mine: true });
    }
    assert.equal(g.bag.length, l.need);
    place(g, g.bell);
    advance(g, s, 1, { use: true });
    assert.equal(g.phase, 'dig');
    for (const r of g.rooms.slice(0, coreQuota(i))) {
      place(g, { x: r.origin + 8 * r.dir, z: r.z });
      advance(g, s, 720, { right: r.dir, mine: true });
      assert(r.found);
    }
    place(g, g.bell);
    advance(g, s, 1, { use: true });
    assert.equal(g.phase, 'chase');
    advance(g, s, 5 / dt);
    assert.equal(g.phase, 'caught');
    assert.equal(s.cash, 0);
    assert.deepEqual(s.charted, []);
    retry(g);
    assert.equal(g.phase, 'chase');
    assert.equal(g.bag.length, capacity(g, s));
    assert.equal(g.tries, 1);
    place(g, { x: 0, z: 1 });
    advance(g, s, 90);
    assert.equal(g.phase, 'clear');
    assert.equal(s.cash, quote(g) + Math.ceil(quote(g) * 0.25));
    assert.equal(s.cash, g.banked);
    assert.equal(s.unlocked, Math.min(2, i + 1));
    assert(s.best[i] > 0);
    assert.deepEqual(new Set(s.book), new Set(g.bag.map((n) => l.ores[n])));
    assert.deepEqual(
      readSave(JSON.stringify(s)).charted,
      g.rooms.slice(0, coreQuota(i)).map((r) => r.name),
    );
  });
test('all original GLB pieces include vertex pigments', async () => {
  const b = await readFile('public/mine/slime.glb'),
    j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  for (const name of ['Slime', 'Pick', 'Paw', 'Knocker', 'Skitter', 'Maw', 'Gem', 'Basalt0'])
    assert(j.meshes.some((m) => m.name === name && 'COLOR_0' in m.primitives[0].attributes));
});
test('timed slide jumps trigger a launch boost, unlike a missed jump', () => {
  const s = readSave(null),
    g = start(0),
    z = g.gaps[0].z;
  place(g, { x: centre(0, z), z: z - 3.8 });
  advance(g, s, 1, { forward: 1, jump: true, slide: true });
  assert(g.boost > 0);
  assert(g.sounds.includes('spring'));
  advance(g, s, 56, { forward: 1, slide: true });
  assert(g.z > z + 2);
  assert.equal(g.falls, 0);
});
test('fast slides cannot snap upwards onto the far side of a ravine', () => {
  const s = readSave(null),
    g = start(2),
    z = g.gaps[0].z;
  place(g, { x: centre(2, z), z: z - 6 });
  g.last = { x: g.x, z: g.z };
  advance(g, s, 65, { forward: 1, slide: true });
  assert.equal(g.falls, 1);
});
test('roll carries the player through a beam after the movement button is released', () => {
  for (const forward of [1, -1]) {
    const g = start(0),
      s = readSave(null),
      z = g.gates[0];
    place(g, { z: z - forward * 3, x: centre(0, z) });
    advance(g, s, 1, { forward, slide: true });
    assert(g.roll > 0);
    advance(g, s, 60);
    assert.equal(g.roll, 0);
    assert((g.z - z) * forward > 3);
  }
});
test('all side galleries block passage until mined, keep the hole open and give one core even with a full pack', () => {
  for (const i of levels.keys())
    for (const [index, r] of start(i).rooms.entries()) {
      const g = start(i),
        s = readSave(null);
      g.walkers = []; // Isolate stationary mining from the warden penalty.
      g.bag = Array(capacity(g, s)).fill(1);
      place(g, { x: r.origin + r.dir * 8, z: r.z });
      advance(g, s, 100, { right: r.dir, jump: true });
      assert((g.x - r.origin) * r.dir < 10.3);
      advance(g, s, 680, { right: r.dir, mine: true });
      assert.equal(g.cores, 1);
      assert(g.rooms[index].found);
      assert.equal(g.tiles.filter((n) => n.index === index && !n.deep && !n.hp).length, r.rows);
      advance(g, s, 460, { right: -r.dir });
      assert((g.x - r.origin) * r.dir < 10.3);
      assert.equal(g.cores, 1);
    }
});
test('core gates block shortcuts from the far side, then open across ravines without a jump', () => {
  for (const i of levels.keys()) {
    const g = start(i),
      s = readSave(null);
    for (const r of g.rooms.filter((r) => r.exit)) {
      place(g, { x: r.x, z: r.exit });
      advance(g, s, 135, { forward: -1 });
      assert(!r.found && g.z > r.z + 5);
      place(g, r);
      advance(g, s, 1);
      assert(r.found);
      advance(g, s, 126, { forward: 1 });
      assert(Math.abs(g.z - r.exit) < 1);
      advance(g, s, 190, { right: -r.dir });
      assert((g.x - r.origin) * r.dir < 10);
      assert.equal(g.falls, 0);
    }
  }
});
test('a deliberate turn inside the wall reveals a rare seam', () => {
  const g = start(0),
    s = readSave(null),
    r = g.rooms[0];
  g.walkers = []; // Isolate stationary mining from the warden penalty.
  place(g, { x: r.origin + 8, z: r.z });
  for (let j = 0; j < 210 && g.x - r.origin < 14.1; j++) advance(g, s, 1, { right: 1, mine: true });
  advance(g, s, 150, { forward: 1, mine: true });
  assert(g.bag.includes(2));
  assert(g.z > r.z + 1.85);
});
test('pinning a later gallery overrides the nearest ore until the core is picked up', () => {
  const s = readSave('{"version":1,"charted":["Crater","Crater","unknown"]}'),
    g = start(0);
  g.walkers = []; // Isolate stationary mining from the warden penalty.
  assert.deepEqual(s.charted, ['Crater']);
  const r = g.rooms.at(-1);
  g.waypoint = r.name;
  assert.equal(objective(g).label, r.name);
  place(g, { x: r.origin + 9, z: r.z });
  assert.equal(objective(g).label, 'Core');
  advance(g, s, 420, { right: 1, mine: true });
  assert.equal(g.waypoint, '');
  assert.equal(g.cores, 1);
});
test('the shop refreshes all caves, saves the sale once and renews seams indefinitely', () => {
  const s = readSave(null);
  for (const i of [0, 1, 2]) {
    const g = start(i);
    g.walkers = []; // Isolate stationary mining from the warden penalty.
    const old = g.tiles.map((n) => n.kind);
    for (let j = 0; j < 12; j++) {
      const n = g.nodes[0];
      place(g, n);
      advance(g, s, 240, { mine: true });
      const price = quote(g),
        cash = s.cash;
      assert(price > 0);
      assert(!sell(g, s));
      market(g);
      assert(sell(g, s));
      assert(!sell(g, s));
      assert.equal(s.cash, cash + price);
      assert.equal(value(g), 0);
      assert(g.tiles.every((n) => n.hp === (n.pocket ? 0 : n.full) && Number.isFinite(n.x)));
      assert(g.nodes.every((n) => n.hp === n.full));
      if (!j)
        assert.notDeepEqual(
          g.tiles.map((n) => n.kind),
          old,
        );
      market(g);
      assert.equal(g.z, 0);
      assert.equal(g.phase, 'dig');
    }
  }
  assert.equal(readSave(JSON.stringify(s)).sales, 36);
  assert.equal(s.book.length, 6);
});
test('a visible monster can be frozen and banished for a single bonus', () => {
  const g = start(0),
    s = readSave(null);
  g.walkers = []; // Isolate stationary mining from the warden penalty.
  g.bag = [0];
  place(g, g.nodes[1]);
  g.yaw = Math.PI / 2;
  advance(g, s, 174, { mine: true });
  assert(g.hunter > 0);
  assert(!solid(g, g.hunterX, g.hunterZ, floor(0, g.hunterZ), true));
  const x = g.hunterX;
  g.tool = 2;
  advance(g, s, 60, { mine: true });
  assert.equal(g.hunterX, x);
  assert(g.ice > 0);
  g.tool = 3;
  advance(g, s, 1, { mine: true });
  assert.equal(g.bonus, 30);
  assert.equal(g.hunter, 0);
  advance(g, s, 300, { mine: true });
  assert.equal(g.bonus, 30);
});
test('the drill clears a wall faster than the pick, even when aiming from a standstill', () => {
  const s = readSave(null);
  for (const tool of [0, 1]) {
    const g = start(0),
      t = g.tiles[1];
    place(g, { x: t.x - 2.25, z: t.z });
    g.tool = tool;
    g.yaw = Math.PI / 2;
    advance(g, s, 34, { mine: true });
    assert.equal(t.hp === 0, tool === 1);
  }
});
test('one shop order bonus per sale, then a new request that survives re-entry', () => {
  const s = readSave(null),
    g = start(1);
  g.bag = [g.order, g.order];
  const base = value(g),
    bonus = premium(g),
    first = g.order;
  assert.equal(quote(g), base + bonus);
  market(g);
  assert(sell(g, s));
  assert.equal(s.cash, base + bonus);
  assert.notEqual(g.order, first);
  assert.equal(g.order, start(1, readSave(JSON.stringify(s)).sales).order);
  assert.equal(quote(g), 0);
});
test('drilling into the outside edges of every gallery clears the entrance jamb', () => {
  for (const i of levels.keys())
    for (const dir of [-1, 1])
      for (const room of start(i).rooms) {
        const g = start(i),
          s = readSave(null);
        place(g, { x: room.origin + room.dir * 7, z: room.z + dir * 4.25 });
        g.yaw = (room.dir * Math.PI) / 2;
        g.tool = 1;
        advance(g, s, 590, { mine: true, forward: 1 });
        assert((g.x - room.origin) * room.dir > 18, room.name + ' ' + dir);
      }
});
test('older saves keep equipment, records and unlocks. XP and first visits control progression', () => {
  const old = readSave(
    JSON.stringify({
      version: 1,
      book: ['Copper', 'Emerald'],
      sales: 3,
      best: [1120],
      mods: [3, 2, 1],
    }),
  );
  assert.equal(rank(old), 2);
  assert.deepEqual(old.visited, [0, 1]);
  assert.equal(limit(old), 4);
  assert.equal(old.best[0], 1120);
  assert.deepEqual(old.mods, [3, 2, 1, 0]);
  const s = readSave(null);
  assert(!discover(s, 3));
  assert(!wear(s, 4));
  assert.equal(s.skin, 0);
  assert(discover(s, 0));
  assert(discover(s, 0));
  assert.equal(limit(s), 3);
  const g = start(0);
  for (let j = 0; j < 6; j++) {
    g.bag = [0];
    market(g);
    assert(sell(g, s));
    market(g);
  }
  assert(rank(s) < access[3]);
  assert(!discover(s, 3));
  for (const r of g.rooms) {
    place(g, r);
    advance(g, s, 2);
    g.bag = [0, 1, 2];
    market(g);
    assert(sell(g, s));
    market(g);
  }
  assert(discover(s, 3));
  assert.equal(limit(s), 4);
  assert(wear(s, 4));
  assert(discover(s, 4));
  assert(discover(s, 1));
  assert(discover(s, 2));
  assert.equal(limit(s), 7);
  s.cash = 25000;
  for (let t = 0; t < 7; t++) assert(buy(s, 0));
  assert(!buy(s, 0));
  assert(wear(s, 5));
  const loaded = readSave(JSON.stringify(s));
  assert.equal(loaded.skin, 5);
  assert.equal(loaded.mods[0], 7);
  assert.equal(loaded.xp, s.xp);
  assert.equal(limit(loaded), 7);
  assert(!wear(loaded, 12));
});
test('all patrols walk on solid floors and every safe circle can be entered', () => {
  for (const i of levels.keys()) {
    const g = start(i),
      s = readSave(null);
    for (const r of g.refuges) {
      assert(sheltered(g, r));
      assert(!solid(g, r.x, r.z, floor(i, r.z), false), levels[i].name);
    }
    advance(g, s, 480);
    for (const w of g.walkers) {
      assert(w.stride > 8, levels[i].name + ' ' + w.home);
      assert(!w.hunting);
      assert(!sheltered(g, w));
    }
  }
});
test('wardens see ahead, pursue through spells, disengage at safety and resume patrolling', () => {
  const g = start(0),
    s = readSave(null),
    w = g.walkers[0];
  place(g, { x: w.x, z: w.z + 4 });
  assert(!sees(g, w));
  place(g, { x: w.x, z: w.z - 5 });
  assert(sees(g, w));
  advance(g, s, 1);
  assert(w.hunting);
  assert(g.sounds.includes('spotted'));
  g.tool = 2;
  advance(g, s, 1, { mine: true });
  g.tool = 3;
  advance(g, s, 1, { mine: true });
  const d = dist(w, g);
  advance(g, s, 78);
  assert(w.hunting);
  assert(dist(w, g) < d);
  assert.equal(g.bonus, 0);
  place(g, g.refuges[0]);
  advance(g, s, 1);
  assert(!w.hunting);
  const stride = w.stride;
  advance(g, s, 260);
  assert(!w.hunting);
  assert(w.stride > stride);
  assert.equal(g.walkers[0], w);
});
test('actual walls break sight, distance ends a chase and a warden sends you home empty', () => {
  const g = start(0),
    s = readSave(null),
    w = g.walkers[0],
    rock = g.rock[0];
  Object.assign(w, { x: rock.x, z: rock.z + 4, yaw: Math.PI, hunting: true });
  place(g, { x: rock.x, z: rock.z - 4 });
  assert(!sees(g, w));
  advance(g, s, 65);
  assert(!w.hunting);
  w.hunting = true;
  place(g, { x: 0, z: w.z + 24 });
  advance(g, s, 1);
  assert(!w.hunting);
  g.bag = [1];
  g.cores = 1;
  g.bonus = 80;
  s.cash = 130;
  w.rest = 0;
  place(g, { x: w.x, z: w.z + 0.65 });
  advance(g, s, 70);
  assert(!w.hunting);
  assert(g.sounds.includes('caught'));
  assert.deepEqual([g.x, g.z, g.cores, value(g), s.cash], [0, 0, 0, 0, 130]);
  assert.deepEqual(g.bag, []);
});
test('sliding out of range ends a pursuit in the open without using a sanctuary', () => {
  const g = start(0),
    s = readSave(null),
    w = g.walkers[0];
  Object.assign(w, { x: 0, z: 3.6, yaw: 0 });
  place(g, { x: 0, z: 12 });
  advance(g, s, 5, { forward: 1, slide: true });
  assert(w.hunting);
  advance(g, s, 97, { forward: 1, slide: true });
  assert(!w.hunting);
  assert(!sheltered(g));
  assert(dist(w, g) > 21);
  assert.equal(g.falls, 0);
  assert.equal(g.msg, 'Warden lost you');
});

test('rush retains the quoted order and adds 25 percent exactly once after a retry', () => {
  for (const kind of [0, 1]) {
    const g = start(2),
      s = readSave(null);
    g.bag = Array(10).fill(kind);
    g.cores = 3;
    const amount = quote(g);
    assert.equal(amount, value(g) + (kind === 1 ? 90 : 0));
    place(g, g.bell);
    advance(g, s, 1, { use: true });
    advance(g, s, 240);
    retry(g);
    place(g, { x: 0, z: 1 });
    advance(g, s, 120);
    assert.equal(s.cash, amount + rushBonus(g));
    assert.equal(s.orders, kind);
    assert.equal(s.sales, 1);
  }
});
test('deep pockets move and relics are diggable, bankable and wearable on every shift', () => {
  for (const i of levels.keys()) {
    const g = start(i),
      s = readSave(null),
      r = g.rooms[0];
    const deep = g.tiles.find((n) => n.index === 0 && n.relic);
    const old = deep.z;
    assert(!dress(s, 2));
    place(g, { x: r.x, z: old });
    g.tool = 1;
    advance(g, s, 420, { right: r.dir, mine: true });
    assert.equal(g.finds, 1);
    assert.equal(deep.hp, 0);
    market(g);
    assert(sell(g, s));
    assert.deepEqual(s.relics, [relics[i]]);
    assert.notEqual(old, g.tiles.find((n) => n.index === 0 && n.relic).z);
    assert.equal(g.finds, 0);
    assert(dress(s, 2));
    assert.equal(readSave(JSON.stringify(s)).outfit, 2);
  }
});
test('scanner has a cooldown and respects shop and upgrade limits', () => {
  const g = start(0),
    s = readSave(null);
  s.cash = 100;
  assert(buy(s, 3));
  assert.equal(scanRange(s), 21);
  place(g, { x: 0, z: 11 });
  scan(g, s);
  assert(g.rooms[0].seen);
  advance(g, s, 150);
  scan(g, s);
  assert(g.scan < 4 && g.scan > 3);
  market(g);
  advance(g, s, 900);
  scan(g, s);
  assert.equal(g.scan, 0);
});
test('a Warden can investigate a drill behind its back before seeing the player', () => {
  const g = start(0),
    s = readSave(null),
    w = g.walkers[0];
  place(g, g.nodes[0]);
  g.tool = 1;
  w.yaw = 0;
  assert(!sees(g, w));
  advance(g, s, 1, { mine: true });
  assert(!w.hunting && w.investigate > 0);
  market(g);
  assert(!w.investigate && !w.search);
});

test('first shift starts in practice mode for completed, skipped and older saves', () => {
  const fresh = readSave(null);
  fresh.music = 17;
  assert.equal(readSave(JSON.stringify(fresh)).firstShift, 'new');
  for (const status of ['skipped', 'complete', 'legacy']) {
    const returning = readSave(JSON.stringify({ ...fresh, firstShift: status }));
    assert.equal(returning.firstShift, status);
    assert.equal(firstShift(returning).lesson.practice, true);
  }
  const old = readSave(JSON.stringify({ version: 1, cash: 123, visited: [0], xp: 222, sales: 4 }));
  assert.equal(old.firstShift, 'legacy');
  assert.equal(old.cash, 123);
  assert.equal(old.wardenTip, false);
  assert.equal(old.magicTip, false);
});

test('first shift uses real tools, has no threats and pays the iron order once', () => {
  const s = readSave(null);
  const g = firstShift(s);
  assert(!g.walkers.length);
  scan(g, s);
  assert(!g.lesson.scanned);
  place(g, { x: 0, z: 5 });
  g.tool = 1;
  advance(g, s, 120, { mine: true });
  assert.equal(g.bag.length, 0);
  g.tool = 0;
  advance(g, s, 90, { mine: true });
  assert.deepEqual(g.bag, [0]);
  market(g);
  assert(!sell(g, s));
  market(g);
  place(g, { x: 0, z: 28 });
  g.tool = 1;
  advance(g, s, 90, { mine: true });
  assert.deepEqual(g.bag, [0]);
  scan(g, s);
  assert(g.lesson.scanned);
  g.tool = 0;
  advance(g, s, 90, { mine: true });
  assert.deepEqual(g.bag, [0]);
  g.tool = 1;
  advance(g, s, 90, { mine: true });
  assert(!g.hunter);
  assert.deepEqual(g.bag, [0, 1]);
  assert.equal(quote(g), 65);
  market(g);
  assert(sell(g, s));
  assert(!sell(g, s));
  assert.equal(s.cash, 65);
  assert.equal(s.sales, 1);
  assert.equal(s.xp, 16);
  assert.equal(s.firstShift, 'complete');
  assert.deepEqual(s.visited, []);
  assert.deepEqual(s.book, ['Copper', 'Iron']);
  const replay = firstShift(s);
  assert(replay.lesson.practice);
  replay.bag = [0, 1];
  market(replay);
  const before = structuredClone(s);
  assert(sell(replay, s));
  assert.deepEqual(s, before);
});

test('first shift helps a learner cross the gap after a missed jump', () => {
  const s = readSave(null),
    g = firstShift(s);
  place(g, { x: 0, z: 16 });
  g.nodes[0].hp = 0;
  g.bag.push(0);
  advance(g, s, 290, { forward: 1 });
  assert.equal(g.falls, 1);
  assert(g.z > 26);
  assert.deepEqual(g.bag, [0]);
});

test('all ten destinations preserve discoveries, colours and upgrades across reloads', () => {
  const s = readSave('{"version":1,"xp":400,"best":[88000],"book":["Copper"]}');
  assert.equal(levels.length, 10);
  assert.equal(new Set(levels.flatMap((l) => l.ores)).size, 30);
  assert.equal(new Set(levels.flatMap((_, i) => start(i).rooms.map((r) => r.name))).size, 44);
  for (const i of levels.keys()) {
    assert(discover(s, i));
    assert(wear(s, i + 1));
  }
  assert.equal(limit(s), 12);
  s.mods.fill(12);
  assert.equal(s.best[0], 88000);
  assert.deepEqual(readSave(JSON.stringify(s)), s);
});

test('pin an ore, mine it in safety and restock after a sale in each new shaft', () => {
  for (let i = 5; i < levels.length; i++) {
    const s = readSave('{"version":1,"xp":400}'),
      g = start(i);
    assert(discover(s, i));
    g.waypoint = levels[i].ores[1];
    const n = objective(g);
    assert.equal(n.label, g.waypoint);
    assert(sheltered(g, n));
    assert(!solid(g, n.x, n.z, floor(i, n.z), false));
    place(g, n);
    advance(g, s, 130, { mine: true });
    assert.deepEqual(g.bag, [1]);
    assert.equal(g.waypoint, '');
    market(g);
    assert(sell(g, s));
    assert(s.book.includes(levels[i].ores[1]));
    for (const r of g.refuges)
      assert(g.nodes.some((d) => d.hp === 4 && d.kind === 1 && dist(d, r) === 0));
    assert.equal(g.nodes.at(-1).kind, 2);
  }
});

test('walking stops before the beam, sliding commits even from rest', () => {
  for (const dir of [1, -1]) {
    const g = firstShift(readSave(null)),
      s = readSave(null);
    place(g, { x: 0, z: 14 - dir * 4 });
    advance(g, s, 80, { forward: dir });
    assert((14 - g.z) * dir > 1);
    assert(!g.roll);
    advance(g, s, 26, { slide: true, forward: dir });
    assert((g.z - 14) * dir > 1);
  }
});
test('shop floor, roof, stock and upgraded strikes survive re-entry', () => {
  const s = readSave('{"version":1,"cash":500000}'),
    g = start(0);
  market(g);
  advance(g, s, 22, { jump: true });
  assert(g.y <= 1.1);
  for (const [j, item] of stock.entries()) {
    const pos = { x: shelfX(j), z: -7 };
    assert(!solid(g, pos.x, pos.z, 0, false));
    assert.equal(shelf(pos), j);
    assert(solid(g, pos.x, -10, 0, false));
    const before = s.cash;
    assert(purchase(s, j));
    assert.equal(s.cash, before - item.price);
    if (j !== 5) assert(!purchase(s, j));
  }
  const saved = readSave(JSON.stringify(s));
  assert.deepEqual(saved, s);
  market(g);
  place(g, g.nodes[0]);
  advance(g, saved, 1, { mine: true });
  assert.equal(g.nodes[0].hp, 0);
  scan(g, saved);
  assert.equal(saved.lures, 0);
  assert(g.lure > 5);
});
test('daily target rotates, pays once on discovery and respects stored collection', () => {
  const seen = new Set();
  for (let day = 110; day < 120; day++) {
    const d = daily(day),
      g = start(d.mine),
      s = readSave(null);
    seen.add(d.mine);
    const r = g.rooms.find((r) => r.name === d.room);
    place(g, r);
    assert(!claimDrop(g, s, d));
    r.found = true;
    assert(claimDrop(g, s, d));
    assert.equal(s.cash, d.reward);
    assert(!claimDrop(g, readSave(JSON.stringify(s)), d));
  }
  assert.equal(seen.size, 10);
});
test('ten patrols spawn clear of walls and safety on each seeded shift', () => {
  let seed = 1123;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const i of levels.keys())
    for (let k = 0; k < 30; k++) {
      const g = start(i, k, rnd);
      assert.equal(g.walkers.length, 10);
      assert.equal(new Set(g.walkers.map((w) => w.kind)).size, 3);
      assert.equal(danger(g), 0);
      for (const w of g.walkers) {
        assert(!sheltered(g, w));
        assert(!solid(g, w.x, w.z, floor(i, w.z), false));
      }
    }
});
test('ghosts respond to the bell and shades require frost first', () => {
  for (const kind of [1, 2]) {
    const g = start(0),
      s = readSave(null);
    g.walkers.length = 1;
    const w = g.walkers[0];
    Object.assign(w, { kind, x: 1, z: 8 });
    place(g, { x: 0, z: 6 });
    assert(danger(g) > 0.6);
    g.tool = 3;
    advance(g, s, 1, { mine: true });
    if (kind === 2) {
      assert(!w.banished);
      g.cool = 0;
      g.tool = 2;
      advance(g, s, 1, { mine: true });
      assert(w.frozen);
      g.tool = 3;
      advance(g, s, 1, { mine: true });
    }
    assert(w.banished);
    assert.equal(danger(g), 0);
    assert.equal(g.bonus, 25);
  }
});
test('all ten secret dungeons need rank and core, have a walkable route and award one cache', () => {
  for (const i of levels.keys()) {
    const g = start(i),
      s = readSave(null),
      r = g.rooms.at(-1);
    const x = (d) => r.x + r.dir * d;
    assert(solid(g, x(18), r.z, 0, false));
    s.xp = (dungeonLevel(i) - 1) * 100;
    advance(g, s, 1);
    assert(solid(g, x(18), r.z, 0, false));
    r.found = true;
    for (let d = 17; d <= 37; d += 0.25) {
      const z = r.z + (d < 24 || d > 30 ? 2 : -2);
      assert(!solid(g, x(d), z, floor(i, z), false), levels[i].name + ' at ' + d);
    }
    place(g, { x: x(37), z: r.z });
    advance(g, s, 20);
    assert(g.treasure);
    const bonus = g.bonus;
    advance(g, s, 10);
    assert.equal(g.bonus, bonus);
    market(g);
    assert(sell(g, s));
    assert(s.dungeons.includes(i));
  }
});

test('VR grip strokes, trigger release, crouch, tracking loss and exit with synthetic headset poses', async () => {
  const { headset } = await import(await moduleUrl(resolve('components/mine/vr.ts')));
  const { PerspectiveCamera, Group } = await import('three');
  const buttons = Array.from({ length: 6 }, () => ({ pressed: false }));
  const source = {
    handedness: 'right',
    gripSpace: {},
    gamepad: { buttons, axes: [] },
  };
  const xr = Object.assign(new EventTarget(), {
    inputSources: [source],
    visibilityState: 'visible',
    end: async () => xr.dispatchEvent(new Event('end')),
  });
  const orientation = { x: 0, y: 0, z: 0, w: 1 };
  const head = { transform: { position: { x: 0, y: 1.5, z: 0 }, orientation } };
  const hand = {
    transform: { position: { x: 0.3, y: 1, z: -0.4 }, orientation },
  };
  const frame = { getViewerPose: () => head, getPose: () => hand };
  const gl = {
    xr: {
      getReferenceSpace: () => ({}),
      getFrame: () => frame,
      setReferenceSpaceType() {},
      setFramebufferScaleFactor() {},
      async setSession() {},
    },
  };
  const s = {
    g: start(0),
    save: readSave(null),
    audio: { open() {} },
    panel: 'title',
    launch(i) {
      this.launched = i;
    },
    refresh() {},
    open(name) {
      this.panel = name;
    },
    reset() {},
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const oldXR = Object.getOwnPropertyDescriptor(navigator, 'xr');
  try {
    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: { requestSession: async () => xr },
    });
    globalThis.document = {
      createElement: () => ({
        getContext: () => ({
          clearRect() {},
          fillRect() {},
          fillText() {},
          beginPath() {},
          roundRect() {},
          fill() {},
        }),
      }),
    };
    const camera = new PerspectiveCamera();
    const vr = headset(gl, camera, s);
    await vr.enter();
    assert.equal(s.panel, 'play');
    vr.read(1 / 90);
    assert.equal(s.launched, 0);
    assert(s.vrPaused);
    buttons[4].pressed = true;
    vr.read(1 / 90);
    buttons[4].pressed = false;
    vr.read(1 / 90);
    assert(!s.vrPaused && !s.xrInput.jump);
    buttons[0].pressed = buttons[1].pressed = true;
    hand.transform.position.z += 0.09;
    vr.read(1 / 90);
    assert(s.xrInput.forward > 0.2 && !s.xrInput.mine);
    vr.draw(new Group(), new Group());
    assert(camera.parent);
    buttons[0].pressed = false;
    head.transform.position.y = 0.87;
    vr.read(1 / 90);
    assert(!s.xrInput.mine && s.xrInput.slide);
    // At the right wall, a real controller lowering should lift the rig,
    // but the rendered palm must remain on the actual controller.
    s.g.walkers = [];
    place(s.g, { x: bounds(0, 3)[1] - 0.76, z: 3 });
    const scene = new Group(),
      overlay = new Group();
    hand.transform.position.x = 0.55;
    head.transform.position.y = 1.5;
    for (let n = 0; n <= 12; n++) {
      hand.transform.position.y = 1.52 - n * 0.024;
      vr.read(1 / 60);
      tick(s.g, s.save, s.xrInput);
      vr.draw(scene, overlay);
    }
    assert(s.g.y > 0.45);
    assert(s.g.arms.holds[1]);
    const visual = camera.parent.children.at(-1);
    assert.deepEqual(visual.position.toArray(), Object.values(hand.transform.position));
    buttons[1].pressed = false;
    const n = s.g.nodes[0];
    market(s.g);
    market(s.g);
    place(s.g, { x: n.x - 0.3, z: n.z - 1.1 });
    hand.transform.position.x = 0.3;
    hand.transform.position.y = 1.4;
    vr.read(1 / 72);
    for (let i = 0; i < 5; i++) {
      hand.transform.position.y -= 0.06;
      vr.read(1 / 72);
    }
    assert.deepEqual(s.strike, { node: 0, tile: -1 });
    const hp = n.hp;
    tick(s.g, s.save, { ...s.xrInput, mine: true, strike: s.strike });
    assert(n.hp < hp);
    s.strike = undefined;
    for (let i = 0; i < 60; i++) vr.read(1 / 72);
    assert(!s.strike);
    s.g.hit = 0;
    for (let i = 0; i < 5; i++) {
      hand.transform.position.y += 0.06;
      vr.read(1 / 72);
    }
    for (let i = 0; i < 5; i++) {
      hand.transform.position.y -= 0.06;
      vr.read(1 / 72);
    }
    assert.deepEqual(s.strike, { node: 0, tile: -1 });
    const leftButtons = Array.from({ length: 6 }, () => ({ pressed: false }));
    xr.inputSources.push({ ...source, handedness: 'left', gamepad: { buttons: leftButtons, axes: [] } });
    market(s.g);
    s.g.x = 3.75;
    const saved = JSON.stringify(s.save);
    leftButtons[4].pressed = true;
    vr.read(1 / 72);
    assert.equal(vr.preview().outfit, 1);
    assert(!s.xrInput.use);
    leftButtons[4].pressed = false;
    leftButtons[5].pressed = true;
    vr.read(1 / 72);
    assert.deepEqual(vr.preview(), {});
    assert.equal(JSON.stringify(s.save), saved);
    market(s.g);
    leftButtons[5].pressed = false;
    leftButtons[3].pressed = true;
    vr.read(1 / 72);
    leftButtons[3].pressed = false;
    vr.read(1 / 72);
    assert(s.xrInput.slide && s.xrInput.forward > 0);
    assert.equal(vr.preview(), undefined);
    buttons[3].pressed = true;
    vr.read(1 / 72);
    assert(s.vrPaused);
    s.g.vy = 0;
    xr.visibilityState = 'hidden';
    vr.read(1 / 90);
    assert.deepEqual(s.xrInput, idle);
    assert(!s.g.arms.holds.some(Boolean));
    assert.equal(s.g.vy, 0);
    await xr.end();
    assert.equal(s.panel, 'paused');
    assert.equal(camera.parent, null);
    vr.dispose();
  } finally {
    if (old) Object.defineProperty(globalThis, 'document', old);
    else delete globalThis.document;
    if (oldXR) Object.defineProperty(navigator, 'xr', oldXR);
    else delete navigator.xr;
  }
});

function hand(x, y, z, grip = true) {
  return { x, y, z, grip };
}
function stroke(g, s, left, right = null) {
  tick(g, s, { ...idle, palms: [left, right] });
}
test('VR hands plant on the floor, share the load and carry forward off a strong release', () => {
  const g = start(0),
    s = readSave(null);
  g.walkers = [];
  g.z = 2;
  const push = (n, grip) =>
    stroke(
      g,
      s,
      hand(-0.25, 0.06 - n * 0.063, 0.65 - n * 0.06, grip),
      hand(0.25, 0.06 - n * 0.063, 0.65 - n * 0.06, grip),
    );
  push(0);
  assert.equal(g.arms.holds[0].anchor.surface, 'floor');
  const origin = g.arms.holds[0].anchor;
  for (let n = 1; n <= 7; n++) push(n);
  assert.equal(g.arms.holds[0].anchor, origin);
  assert(Math.abs(g.z - 2.42) < 0.01);
  assert(Math.abs(g.y - 0.441) < 0.01);
  push(7, false);
  assert(g.vy > 8 && g.vz > 7 && g.vz <= 10 && !g.ground);
  const from = g.z;
  advance(g, s, 18, { palms: [null, null] });
  assert(g.z > from + 2);
  assert(g.y > 1.2);
  advance(g, s, 100, { palms: [null, null] });
  assert(g.ground && !g.falls);
});
test('VR hands climb a cave wall in alternating strokes, hang and drop without a launch', () => {
  const s = readSave(null);
  for (const i of levels.keys()) {
    const g = start(i);
    g.walkers = [];
    const edge = bounds(i, 3)[1];
    place(g, { x: edge - 0.79, z: 3 });
    for (let j = 0; j < 4; j++) {
      for (let n = 0; n <= 12; n++) {
        const p = hand(0.9, 1.74 - n * 0.06, 0);
        stroke(g, s, j % 2 ? null : p, j % 2 ? p : null);
        assert.equal(g.arms.holds[j % 2].anchor.surface, 'wall');
      }
    }
    const y = g.y;
    assert(Math.abs(y - 2.88) < 0.02);
    advance(g, s, 45, { palms: [null, hand(0.9, 1.02, 0)] });
    assert(Math.abs(y - g.y) < 0.001);
    stroke(g, s, null, hand(0.9, 1.02, 0, false));
    assert.equal(g.arms.carry, 0);
    advance(g, s, 52, { palms: [null, null] });
    assert(g.ground && g.x < edge && !g.falls);
  }
});
test('VR grips catch pillars and kick away, tracking loss and teleport cancel holds', () => {
  const s = readSave(null);
  for (const kind of ['kick', 'loss', 'shop', 'recenter']) {
    const g = start(0);
    g.walkers = [];
    const rock = g.rock[0];
    place(g, { x: rock.x - rock.r - 0.66, z: rock.z });
    for (let j = 0; j <= 5; j++) stroke(g, s, hand(0.69 + j * 0.05, 1.52 - j * 0.045, 0));
    assert.equal(g.arms.holds[0].anchor.surface, 'rock');
    if (kind === 'shop') market(g);
    if (kind === 'loss') stroke(g, s, null);
    if (kind === 'recenter') stroke(g, s, hand(-1, 0, 0));
    if (kind === 'kick') {
      stroke(g, s, hand(0.94, 1.3, 0, false));
      assert(g.vx < -5 && g.vy > 5);
    } else {
      assert.equal(g.arms.carry, 0);
      assert.equal(g.vx, 0);
      assert(g.vy <= 0);
    }
    assert(!g.arms.holds[0]);
  }
});
test('VR never anchors in a spike pit, on a removed seam, or in the shop', () => {
  const g = start(0),
    s = readSave(null);
  const z = g.gaps[0].z;
  assert.equal(handSurface(g, { x: centre(0, z), y: floor(0, z), z }), null);
  const n = g.tiles[0],
    target = { x: n.x, z: n.z, y: floor(0, n.z) + 1 };
  assert.equal(handSurface(g, target), 'seam');
  n.hp = 0;
  assert.equal(handSurface(g, target), null);
  market(g);
  stroke(g, s, hand(0, -0.1, 0));
  assert(!g.arms.holds[0]);
});

test('an open hand can push off the ground without a grip or a repeated impulse', () => {
  const g = start(0),
    s = readSave(null);
  g.walkers = [];
  g.z = 3;
  stroke(g, s, hand(0.25, 0.13, 0.42, false));
  stroke(g, s, hand(0.25, 0.05, 0.37, false));
  assert(g.vy > 5 && g.vz > 3);
  const up = g.vy;
  stroke(g, s, hand(0.25, 0.05, 0.37, false));
  assert(g.vy < up && g.arms.holds.every((p) => p === null));
});

test('sparkles cost once and cannot be equipped by a preview', () => {
  const s = readSave(null);
  assert(!equipAura(s, 3));
  s.cash = auras[3].price;
  assert(equipAura(s, 3));
  assert.equal(s.cash, 0);
  const loaded = readSave(JSON.stringify(s));
  assert.equal(loaded.aura, 3);
  assert(equipAura(loaded, 0) && equipAura(loaded, 3));
  assert(!equipAura(loaded, 4));
  assert.equal(readSave('{"version":1,"aura":3}').aura, 0);
});

test('a live warden hit restocks every depth without a sale or stranded cores', () => {
  for (const i of levels.keys()) {
    let seed = 1123;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const g = start(i, 0, random);
    const s = readSave(null);
    const w = g.walkers.find((walker) => walker.kind === 0);
    place(g, w);
    w.hunting = true;
    g.nodes[0].hp = 0;
    g.rooms[0].found = true;
    g.bag.push(2);
    g.cores = 1;
    g.bonus = 500;
    advance(g, s, 1);
    assert.deepEqual([g.x, g.z, g.cores, quote(g), s.sales, s.cash], [0, 0, 0, 0, 0, 0]);
    assert.equal(g.walkers.length, 10);
    assert(g.nodes[0].hp > 0 && !g.rooms[0].found);
  }
});

test('Nova breaks even a hard deposit on the first swing', () => {
  const g = start(4);
  const s = readSave(null);
  s.cash = stock[2].price;
  assert(purchase(s, 2));
  const ore = g.nodes[0];
  ore.hp = 8;
  place(g, ore);
  advance(g, s, 1, { mine: true });
  assert.equal(ore.hp, 0);
  assert(g.swingPeriod < 0.2);
});

test('Quest pit assistance clears the first jump in each mine in both directions', () => {
  for (const i of levels.keys())
    for (const dir of [1, -1]) {
      const g = start(i),
        gap = g.gaps[0];
      g.walkers = [];
      place(g, { x: centre(i, gap.z), z: gap.z - dir * (gap.size / 2 + 2) });
      advance(g, readSave(null), 58, { palms: [null, null], forward: dir });
      assert.equal(g.falls, 0);
      assert((g.z - gap.z) * dir > gap.size / 2);
    }
});

test('Quest auto-roll clears every beam after a single stroke in both directions', () => {
  for (const i of levels.keys())
    for (const z of start(i).gates)
      for (const dir of [-1, 1]) {
        const g = start(i),
          s = readSave(null);
        g.walkers = [];
        place(g, { x: centre(i, z), z: z - dir * 2.4 });
        advance(g, s, 1, { palms: [null, null], forward: dir });
        assert.equal(g.rollDirection, dir);
        advance(g, s, 55, { palms: [null, null] });
        assert.equal(g.rollDirection, 0);
        assert((g.z - z) * dir > 3);
      }
});
test('Quest jump from still near a pit and held grip cannot interrupt flight', () => {
  for (const i of levels.keys())
    for (const gap of start(i).gaps)
      for (const dir of [-1, 1]) {
        const g = start(i),
          s = readSave(null);
        g.walkers = [];
        place(g, { x: centre(i, gap.z), z: gap.z - dir * (gap.size / 2 + 3.4) });
        g.yaw = dir === 1 ? 0 : Math.PI;
        advance(g, s, 1, { palms: [null, null], jump: true });
        advance(g, s, 51, { palms: [hand(0, -0.1, 0.3), null] });
        assert.equal(g.falls, 0);
        assert((g.z - gap.z) * dir > gap.size / 2);
      }
});
test('Quest mirror restores avatar, target and XR after a portrait pass', async () => {
  const { questMirror } = await import(await moduleUrl(resolve('components/mine/quest-mirror.ts')));
  const T = await import('three');
  const parent = new T.Group(),
    avatar = new T.Mesh();
  parent.add(avatar);
  avatar.visible = false;
  avatar.position.set(4, 5, 6);
  const target = {};
  let current = target,
    rendered = false;
  const gl = {
    xr: { enabled: true },
    getRenderTarget: () => current,
    setRenderTarget: (t) => (current = t),
    render: (scene) => {
      assert(!gl.xr.enabled && avatar.visible && avatar.parent === scene);
      assert.notEqual(current, target);
      rendered = true;
    },
  };
  const mirror = questMirror();
  mirror.update(gl, avatar, 0, 1 / 72);
  assert(rendered && gl.xr.enabled && !avatar.visible && avatar.parent === parent);
  assert.deepEqual(avatar.position.toArray(), [4, 5, 6]);
  assert.equal(current, target);
  mirror.dispose();
});
