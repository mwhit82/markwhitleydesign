import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { moduleUrl } from './rally-test-loader.mjs';
const {
  start,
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
  Object.assign(g, { x: n.x, z: n.z, y: floor(g.i, n.z), vx: 0, vy: 0, vz: 0, ground: true });
}
test('movement, slide momentum, jump, release, landing and diagonal limit', () => {
  const walk = start(0),
    slide = start(0),
    diag = start(0),
    s = readSave(null);
  for (const g of [walk, slide, diag])
    advance(g, s, 35, { forward: 1, slide: g === slide, right: g === diag ? 1 : 0 });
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
    readSave(JSON.stringify({ version: 1, mods: [90, -1], book: ['Gold', 'Gold', 'Alien'] })).book,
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
    advance(g, s, 1, { forward });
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
  place(g, { x: r.origin + 8, z: r.z });
  for (let j = 0; j < 210 && g.x - r.origin < 14.1; j++) advance(g, s, 1, { right: 1, mine: true });
  advance(g, s, 150, { forward: 1, mine: true });
  assert(g.bag.includes(2));
  assert(g.z > r.z + 1.85);
});
test('pinning a later gallery overrides the nearest ore until the core is picked up', () => {
  const s = readSave('{"version":1,"charted":["Crater","Crater","unknown"]}'),
    g = start(0);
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
    JSON.stringify({ version: 1, book: ['Copper', 'Emerald'], sales: 3, best: [1120], mods: [3, 2, 1] }),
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
  s.cash = 8000;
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
test('actual walls break sight, distance ends a chase and a caught slime keeps its ore', () => {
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
  w.rest = 0;
  place(g, { x: w.x, z: w.z + 0.65 });
  advance(g, s, 70);
  assert(!w.hunting);
  assert(g.sounds.includes('caught'));
  assert.deepEqual(g.bag, [1]);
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
