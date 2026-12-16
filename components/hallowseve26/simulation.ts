import {
  active,
  newBook,
  validBook,
  holidayStep,
  wonders,
  trials,
  parties,
  partyCost,
  magic,
  rank,
  regions,
  specialists,
  decor,
} from './wonders';
import { CHAPTERS, BUILD_INFO, POWERS, type TipId } from './campaign';
export { CHAPTERS, BUILD_INFO, POWERS, TIPS } from './campaign';
import {
  festival,
  isVenue,
  attractions,
  venues,
  dailyWish,
  type Festival,
  type Venue,
  type Difficulty,
} from './festival';
/** HallowsEve26 v4. Fixed-step, deterministic simulation; no renderer or browser dependencies. */
export const LIMIT = 30;
export const SAVE_KEY = 'hallowseve26-save-v4';
export const PREVIOUS_SAVE_KEY = 'hallowseve26-save-v3';
export const LEGACY_SAVE_KEY = 'hallowseve26-save-v2';
export const DAY_SECONDS = Infinity;
export type Point = { x: number; z: number };
export type Resource = 'wood' | 'planks' | 'stone' | 'toys';
export type Stock = Record<Resource, number>;
export type Kind =
  | Venue
  | 'hearth'
  | 'home'
  | 'store'
  | 'lumber'
  | 'quarry'
  | 'sawmill'
  | 'workshop'
  | 'wall'
  | 'gate'
  | 'road'
  | 'nutcracker'
  | 'snowglobe'
  | 'jackbox';
export type Clan = 'pumpkin' | 'skeleton' | 'witch' | 'king' | 'zombie';
export type Phase = 'day' | 'night' | 'won' | 'lost';
export type TroopKind = 'bear' | 'mage' | 'bell' | 'rider' | 'engineer' | 'infantry' | 'ranger' | 'artillery';
export type Order = { type: 'move' | 'attack' | 'guard'; target: Point };
export type Actor = Point & {
  path: Point[];
  goal?: string;
  retry?: number;
  heading?: number;
  activity?: 'idle' | 'walk' | 'carry' | 'chop' | 'mine' | 'build' | 'saw' | 'craft' | 'attack' | 'cast';
  actionTime?: number;
};
export type Building = Point & {
  id: number;
  kind: Kind;
  level: number;
  rotation: number;
  hp: number;
  maxHp: number;
  progress: number;
  cooldown: number;
  inventory: Stock;
  rally?: Point;
  queue: TroopKind[];
};
export type Assignment = { type: 'harvest' | 'operate' | 'build'; buildingId: number; depositId?: number };
export type Elf = Actor & {
  id: number;
  job: string;
  work: number;
  cargo: Stock;
  source?: number;
  delivery?: number;
  assignment?: Assignment;
  recall?: boolean;
  destination?: Point;
};
export type Enemy = Actor & {
  id: number;
  clan: Clan;
  hp: number;
  maxHp: number;
  cooldown: number;
  slow: number;
  campId?: number;
};
export type Troop = Actor & {
  id: number;
  kind: TroopKind;
  hp: number;
  maxHp: number;
  cooldown: number;
  order: Order;
};
export type Shrine = Point & { id: number; name: string; restored: boolean; progress: number };
export type Deposit = Point & { id: number; resource: 'wood' | 'stone'; amount: number };
export type Camp = Point & { id: number; clan: Clan; name: string; hp: number; maxHp: number; cleared: boolean };
export type Effect = {
  id: number;
  from: Point;
  to: Point;
  color: string;
  life: number;
  total: number;
  kind?: 'particle' | 'completion';
};
export type Game = {
  version: 4;
  village: Festival;
  intro: number;
  lessons: TipId[];
  tip: TipId | null;
  tipQuiet: number;
  delivered: boolean;
  migrated: boolean;
  seed: number;
  nextId: number;
  day: number;
  phase: Phase;
  time: number;
  nightTime: number;
  elapsed: number;
  stock: Stock;
  buildings: Building[];
  elves: Elf[];
  troops: Troop[];
  enemies: Enemy[];
  shrines: Shrine[];
  deposits: Deposit[];
  camps: Camp[];
  santa: Actor & {
    hp: number;
    recovering: number;
    cooldown: number;
    burst: number;
    blessing: number;
    shield: number;
    shrineId?: number;
    arrival?: 'cheer' | 'blessing';
  };
  pending: Clan[];
  spawnTimer: number;
  effects: Effect[];
  kills: number;
  message: string;
  messageTime: number;
  finalSiegeWon: boolean;
  workforce: 'balanced' | 'materials' | 'industry';
};
export const emptyStock = (): Stock => ({ wood: 0, planks: 0, stone: 0, toys: 0 });
const cost = (wood = 0, planks = 0, stone = 0, toys = 0): Stock => ({ wood, planks, stone, toys });
export const CATALOG: Record<
  Kind,
  { name: string; cost: Stock; hp: number; size: number; description: string; category: string }
> = {
  ...(Object.fromEntries(
    attractions.map((k) => [
      k,
      {
        name: venues[k][0],
        cost: cost(6, k === 'cocoa' ? 2 : 8, 4),
        hp: 350,
        size: venues[k][3],
        description: venues[k][4],
        category: 'Market',
      },
    ]),
  ) as Record<
    Venue,
    { name: string; cost: Stock; hp: number; size: number; description: string; category: string }
  >),
  hearth: {
    name: 'Christmas Keep',
    cost: cost(),
    hp: 2400,
    size: 3,
    description: 'The heart of Christmas. Protect it through all twelve nights.',
    category: 'Town',
  },
  home: {
    name: 'Elf cottage',
    cost: cost(12, 18, 8),
    hp: 420,
    size: 2,
    description: 'Room for 6 more followers. Two elves join when construction finishes.',
    category: 'Town',
  },
  store: {
    name: 'Storehouse',
    cost: cost(15, 15, 12),
    hp: 550,
    size: 2,
    description: 'A local delivery point. Elves unload here instead of walking to the keep.',
    category: 'Town',
  },
  lumber: {
    name: 'Lumber camp',
    cost: cost(20, 0, 8),
    hp: 350,
    size: 2,
    description: 'Up to three assigned woodcutters harvest nearby finite forests and carry logs home.',
    category: 'Industry',
  },
  quarry: {
    name: 'Stone quarry',
    cost: cost(20, 0, 10),
    hp: 450,
    size: 2,
    description: 'Up to three assigned miners gather nearby stone deposits.',
    category: 'Industry',
  },
  sawmill: {
    name: 'Sawmill',
    cost: cost(25, 10, 15),
    hp: 420,
    size: 2,
    description: 'One elf converts 4 delivered logs into 3 planks. Goods must be carried to storage.',
    category: 'Industry',
  },
  workshop: {
    name: 'Toy workshop',
    cost: cost(15, 35, 25),
    hp: 650,
    size: 3,
    description: 'Turns 3 planks and 1 stone into 4 toys. Recruit your army here.',
    category: 'Industry',
  },
  wall: {
    name: 'Castle wall',
    cost: cost(0, 0, 8),
    hp: 450,
    size: 1,
    description: 'Blocks raiders. Leave a gate for your followers.',
    category: 'Defence',
  },
  gate: {
    name: 'Castle gate',
    cost: cost(0, 8, 12),
    hp: 600,
    size: 1,
    description: 'Opens for Santa, elves and troops; blocks Halloween.',
    category: 'Defence',
  },
  road: {
    name: 'Cobblestone road',
    cost: cost(0, 0, 1),
    hp: 1,
    size: 1,
    description: 'Optional paths. Followers move 50% faster; buildings work without them.',
    category: 'Town',
  },
  nutcracker: {
    name: 'Watchtower',
    cost: cost(0, 20, 20, 10),
    hp: 400,
    size: 1,
    description: 'Long-range nutcracker defender. Targets raiders and hostile camp guards.',
    category: 'Defence',
  },
  snowglobe: {
    name: 'Frost beacon',
    cost: cost(0, 15, 20, 20),
    hp: 350,
    size: 1,
    description: 'Enchanted snow slows groups of attackers.',
    category: 'Defence',
  },
  jackbox: {
    name: 'Toy mortar',
    cost: cost(0, 25, 15, 30),
    hp: 350,
    size: 1,
    description: 'Explosive presents damage groups of enemies.',
    category: 'Defence',
  },
};
export const TROOPS: Record<
  TroopKind,
  { name: string; cost: Stock; hp: number; damage: number; range: number; speed: number; seconds: number }
> = {
  bear: {
    name: 'Clockwork bear',
    cost: cost(0, 6, 4, 18),
    hp: 420,
    damage: 26,
    range: 1.8,
    speed: 2,
    seconds: 16,
  },
  mage: { name: 'Frost mage', cost: cost(0, 4, 0, 16), hp: 110, damage: 16, range: 6, speed: 3, seconds: 14 },
  bell: { name: 'Bell ringer', cost: cost(0, 3, 0, 14), hp: 145, damage: 12, range: 4, speed: 3, seconds: 12 },
  rider: { name: 'Reindeer rider', cost: cost(0, 5, 0, 16), hp: 180, damage: 28, range: 2, speed: 5, seconds: 13 },
  engineer: {
    name: 'Toy engineer',
    cost: cost(0, 4, 2, 12),
    hp: 120,
    damage: 10,
    range: 3,
    speed: 3,
    seconds: 10,
  },
  infantry: {
    name: 'Nutcracker guard',
    cost: cost(0, 2, 0, 8),
    hp: 190,
    damage: 23,
    range: 1.7,
    speed: 2.7,
    seconds: 9,
  },
  ranger: {
    name: 'Snowball ranger',
    cost: cost(0, 3, 0, 12),
    hp: 100,
    damage: 18,
    range: 6,
    speed: 2.8,
    seconds: 12,
  },
  artillery: {
    name: 'Present cannon',
    cost: cost(0, 8, 4, 24),
    hp: 160,
    damage: 48,
    range: 9,
    speed: 1.6,
    seconds: 18,
  },
};
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const tileKey = (p: Point) => `${Math.round(p.x)},${Math.round(p.z)}`;
export const onIsland = (x: number, z: number) =>
  Math.abs(x) <= LIMIT && Math.abs(z) <= LIMIT && (x * x) / 1024 + (z * z) / 900 < 1;
export const territory = (lands: number[], x: number, z: number) =>
  onIsland(x, z) || lands.some((i) => regions[i] && Math.hypot(x - regions[i][1], z - regions[i][2]) <= 6.4);
export const inKingdom = (g: Game, x: number, z: number) => territory(g.village?.book?.lands ?? [], x, z);
export const riverX = (z: number) => 10 + Math.sin(z * 0.13) * 3;
export const bridge = (x: number, z: number) =>
  Math.abs(x - riverX(z)) < 2.3 && (Math.abs(z + 12) < 1.5 || Math.abs(z - 9) < 1.5);
export const water = (x: number, z: number) => Math.abs(x - riverX(z)) < 1.3 && !bridge(x, z);
export function heightAt(x: number, z: number) {
  if (bridge(x, z)) return 0.2;
  if (Math.abs(x - riverX(z)) < 1.3) return -0.32;
  const r = Math.hypot(x, z);
  return (
    0.12 +
    Math.max(0, r - 9) * 0.035 +
    Math.sin(x * 0.18) * Math.cos(z * 0.17) * Math.min(0.7, Math.max(0, r - 7) * 0.06)
  );
}
export function biome(x: number, z: number) {
  if (Math.hypot(x + 2, z) < 10) return 'snow';
  if (z < -6 && x < 7) return 'forest';
  if (x > 7) return 'pumpkin';
  if (z > 9) return 'marsh';
  return 'snow';
}
export const sizeOf = (b: Building) => CATALOG[b.kind].size;
export const centre = (b: Building) => ({ x: b.x + (sizeOf(b) - 1) / 2, z: b.z + (sizeOf(b) - 1) / 2 });
export const cells = (b: Building) =>
  Array.from({ length: sizeOf(b) ** 2 }, (_, i) => ({
    x: b.x + (i % sizeOf(b)),
    z: b.z + Math.floor(i / sizeOf(b)),
  }));
export const buildingAt = (g: Game, x: number, z: number) =>
  g.buildings.find((b) => x >= b.x && x < b.x + sizeOf(b) && z >= b.z && z < b.z + sizeOf(b));
export function say(g: Game, message: string) {
  g.message = message;
  g.messageTime = 7;
}
export const capacity = (g: Game) =>
  Math.min(120, 12 + g.buildings.filter((b) => b.kind === 'home' && b.progress === 1).length * 6);
export const population = (g: Game) =>
  g.elves.length + g.troops.length + g.buildings.reduce((n, b) => n + b.queue.length, 0);
function makeBuilding(g: Game, kind: Kind, x: number, z: number, complete = false): Building {
  return {
    id: g.nextId++,
    kind,
    x,
    z,
    level: 1,
    rotation: 0,
    hp: CATALOG[kind].hp,
    maxHp: CATALOG[kind].hp,
    progress: complete ? 1 : 0,
    cooldown: 0,
    inventory: emptyStock(),
    queue: [],
  };
}
function addElf(g: Game, p: Point) {
  g.elves.push({ ...p, id: g.nextId++, path: [], job: 'Ready', work: 0, cargo: emptyStock() });
}
export function newGame(seed = 261225, difficulty: Difficulty = 'Adventurer'): Game {
  const g: Game = {
    version: 4,
    village: festival(difficulty),
    intro: 0,
    lessons: [],
    tip: 'welcome',
    tipQuiet: 0,
    delivered: false,
    migrated: false,
    seed,
    nextId: 10,
    day: 1,
    phase: 'night',
    time: 0,
    nightTime: 0,
    elapsed: 0,
    stock: cost(100, 95, 160, 65),
    buildings: [],
    elves: [],
    troops: [],
    enemies: [],
    shrines: [
      { id: 1, x: -17, z: -14, name: 'Pinewatch sanctuary', restored: false, progress: 0 },
      { id: 2, x: 21, z: -12, name: 'Harvest lantern', restored: false, progress: 0 },
      { id: 3, x: -12, z: 22, name: 'Moonwater shrine', restored: false, progress: 0 },
      { id: 4, x: 21, z: 12, name: 'The lost carollers', restored: false, progress: 0 },
    ],
    deposits: [
      { id: 1, x: -9, z: -7, resource: 'wood', amount: 900 },
      { id: 2, x: -19, z: -6, resource: 'wood', amount: 1400 },
      { id: 3, x: -12, z: -21, resource: 'wood', amount: 1500 },
      { id: 4, x: 3, z: 8, resource: 'stone', amount: 900 },
      { id: 5, x: -19, z: 10, resource: 'stone', amount: 1300 },
      { id: 6, x: 22, z: 5, resource: 'stone', amount: 1400 },
    ],
    camps: [
      {
        id: 1,
        x: 23,
        z: -5,
        name: 'Jack-o’-lantern Court',
        clan: 'pumpkin',
        hp: 1000,
        maxHp: 1000,
        cleared: false,
      },
      { id: 2, x: -22, z: -15, name: 'The Bone Company', clan: 'skeleton', hp: 1400, maxHp: 1400, cleared: false },
      { id: 3, x: -9, z: 25, name: 'Witchwater Coven', clan: 'witch', hp: 1600, maxHp: 1600, cleared: false },
    ],
    santa: { x: -1, z: 4, hp: 240, recovering: 0, cooldown: 0, burst: 0, blessing: 0, shield: 0, path: [] },
    pending: [],
    spawnTimer: 0,
    effects: [],
    kills: 0,
    message: 'Halloween night. Keep the first lantern burning; your kingdom begins at dawn.',
    messageTime: 12,
    finalSiegeWon: false,
    workforce: 'balanced',
  };
  for (const [kind, x, z] of [
    ['hearth', -2, -2],
    ['home', -6, 1],
    ['store', 2, -3],
    ['lumber', -7, -5],
    ['sawmill', -5, -5],
    ['quarry', 2, 5],
  ] as [Kind, number, number][])
    g.buildings.push(makeBuilding(g, kind, x, z, true));
  for (let x = -7; x < 7; x++) g.buildings.push(makeBuilding(g, 'road', x, 3, true));
  for (let z = -6; z < 8; z++)
    if (z !== 3 && !buildingAt(g, 0, z)) g.buildings.push(makeBuilding(g, 'road', 0, z, true));
  for (let i = 0; i < 8; i++) addElf(g, { x: i === 2 ? -4 : -3 + (i % 4), z: 4 + Math.floor(i / 4) });
  for (const c of g.camps)
    for (let i = 0; i < 4; i++)
      makeEnemy(g, c.clan, { x: c.x - 2 + (i % 2) * 3, z: c.z - 2 + Math.floor(i / 2) * 3 }, c.id);
  g.buildings.push(makeBuilding(g, 'nutcracker', -4, -1, true));
  for (let i = 0; i < 3; i++) {
    const pos = { x: -4 + i * 1.4, z: 1 };
    g.troops.push({
      ...pos,
      id: g.nextId++,
      kind: 'infantry',
      hp: 150,
      maxHp: 190,
      cooldown: 0,
      path: [],
      order: { type: 'guard', target: pos },
    });
  }
  g.pending = ['pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'pumpkin'];
  g.spawnTimer = 3;
  return g;
}
export const canAfford = (g: Game, c: Stock) => (Object.keys(c) as Resource[]).every((k) => g.stock[k] >= c[k]);
function spend(g: Game, c: Stock) {
  for (const k of Object.keys(c) as Resource[]) g.stock[k] -= c[k];
}
export function placementError(g: Game, kind: Kind, x: number, z: number) {
  if (g.phase !== 'day') return 'Build during daylight.';
  if (isVenue(kind)) {
    if (g.day < venues[kind][1]) return 'Unlocks in chapter ' + venues[kind][1];
    if (g.village.coins < venues[kind][2]) return 'Earn more coins from visitors.';
  }
  if (g.buildings.length >= 450) return 'Settlement building limit reached.';
  for (let dx = 0; dx < CATALOG[kind].size; dx++)
    for (let dz = 0; dz < CATALOG[kind].size; dz++) {
      const p = { x: x + dx, z: z + dz };
      if (!inKingdom(g, p.x, p.z) || water(p.x, p.z) || bridge(p.x, p.z))
        return 'Choose dry land clear of the bridges.';
      if (p.x === 2 && p.z === 1) return 'Leave room for the Christmas tree.';
      if (
        g.village.book.route.some((t) => t.x === p.x && t.z === p.z) ||
        g.village.book.marks.some((t) => t.x === p.x && t.z === p.z)
      )
        return 'Erase the decoration or track first.';
      if (buildingAt(g, p.x, p.z)) return 'Another building or road is here.';
      if (
        g.deposits.some((d) => d.amount > 0 && distance(d, p) < 1.8) ||
        g.shrines.some((s) => distance(s, p) < 1.7)
      )
        return 'Keep resources and shrines accessible.';
      if (g.camps.some((c) => !c.cleared && distance(c, p) < 7))
        return 'Clear this Halloween camp before settling here.';
      if (
        kind !== 'road' &&
        (distance(g.santa, p) < 0.7 ||
          g.elves.some((e) => distance(e, p) < 0.5) ||
          g.troops.some((t) => distance(t, p) < 0.5))
      )
        return 'A follower is standing here.';
    }
  return '';
}
export function place(g: Game, kind: Kind, x: number, z: number, rotation = 0) {
  if (kind === 'hearth') return false;
  const err = placementError(g, kind, x, z);
  if (err) {
    say(g, err);
    return false;
  }
  if (!canAfford(g, CATALOG[kind].cost)) {
    say(g, 'Not enough materials. Check your production chain.');
    return false;
  }
  const replacement = g.village.rebuild.indexOf(kind);
  if (replacement >= 0) g.village.rebuild.splice(replacement, 1);
  if (kind === 'cocoa') learn(g, 'crews');
  if (kind === 'road') learn(g, 'road');
  if (kind === 'nutcracker') learn(g, 'witches');
  if (isVenue(kind)) g.village.coins -= venues[kind][2];
  spend(g, CATALOG[kind].cost);
  const b = makeBuilding(g, kind, x, z, kind === 'road');
  b.rotation = rotation;
  g.buildings.push(b);
  invalidate(g);
  emit(g, 'place', b);
  say(g, `${CATALOG[kind].name} ${kind === 'road' ? 'laid' : 'queued for construction'}.`);
  return true;
}
export const upgradeCost = (b: Building) => cost(0, b.kind === 'workshop' ? 40 : 18, 25, 15);
export function upgrade(g: Game, id: number) {
  const b = g.buildings.find((b) => b.id === id);
  if (
    !b ||
    b.kind === 'road' ||
    b.kind === 'hearth' ||
    b.level >= 2 ||
    b.progress < 1 ||
    g.phase !== 'day' ||
    !canAfford(g, upgradeCost(b))
  )
    return false;
  spend(g, upgradeCost(b));
  b.level = 2;
  b.maxHp *= 1.6;
  b.hp = b.maxHp;
  emit(g, 'upgrade', b);
  say(g, `${CATALOG[b.kind].name} upgraded.`);
  return true;
}
export function demolish(g: Game, id: number) {
  const b = g.buildings.find((b) => b.id === id);
  if (!b || b.kind === 'hearth' || g.phase !== 'day') return false;
  if (b.queue.length) {
    say(g, 'Wait for recruitment to finish before removing this workshop.');
    return false;
  }
  if (b.kind === 'home' && population(g) > capacity(g) - 6) {
    say(g, 'Build replacement housing first.');
    return false;
  }
  for (const k of Object.keys(g.stock) as Resource[])
    g.stock[k] += Math.floor(CATALOG[b.kind].cost[k] * 0.5) + b.inventory[k];
  g.buildings = g.buildings.filter((b) => b.id !== id);
  invalidate(g);
  return true;
}
const navCache = new WeakMap<Game, { count: number; map: Map<string, Building> }>();
function invalidate(g: Game) {
  navCache.delete(g);
  for (const a of [...g.elves, ...g.troops, ...g.enemies]) {
    a.path = [];
    a.goal = undefined;
  }
  g.santa.path = [];
}
function occupancy(g: Game) {
  let c = navCache.get(g);
  if (!c || c.count !== g.buildings.length) {
    const map = new Map<string, Building>();
    for (const b of g.buildings) for (const p of cells(b)) map.set(tileKey(p), b);
    c = { count: g.buildings.length, map };
    navCache.set(g, c);
  }
  return c.map;
}
function blocked(g: Game, x: number, z: number, enemy = false, breach = false) {
  if (!inKingdom(g, x, z) || water(x, z)) return true;
  const b = occupancy(g).get(`${x},${z}`);
  return !!b && b.kind !== 'road' && (enemy || b.kind !== 'gate') && !breach;
}
export function route(g: Game, a: Point, target: Point, reach = 0, enemy = false, breach = false): Point[] {
  const start = { x: Math.round(a.x), z: Math.round(a.z) },
    q = [start],
    parents = new Map<string, Point | null>([[tileKey(start), null]]);
  let end: Point | undefined;
  for (let i = 0; i < q.length; i++) {
    const p = q[i];
    if (distance(p, target) <= reach + 0.1) {
      end = p;
      break;
    }
    const dirs = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ].sort(
      (a, b) =>
        distance({ x: p.x + a[0], z: p.z + a[1] }, target) - distance({ x: p.x + b[0], z: p.z + b[1] }, target),
    );
    for (const [dx, dz] of dirs) {
      const n = { x: p.x + dx, z: p.z + dz },
        key = tileKey(n);
      if (parents.has(key) || blocked(g, n.x, n.z, enemy, breach)) continue;
      parents.set(key, p);
      q.push(n);
    }
  }
  if (!end) return [];
  const path: Point[] = [];
  let p: Point | null = end;
  while (p && tileKey(p) !== tileKey(start)) {
    path.push(p);
    p = parents.get(tileKey(p)) ?? null;
  }
  return path.reverse();
}
function walk(
  g: Game,
  a: Actor,
  target: Point,
  speed: number,
  dt: number,
  reach = 0,
  enemy = false,
  breach = false,
) {
  if (distance(a, target) <= reach + 0.1) return;
  a.heading = Math.atan2(target.x - a.x, target.z - a.z);
  a.activity = 'walk';
  if ('clan' in a && a.clan === 'witch') {
    const d = distance(a, target),
      step = Math.min(speed * dt, Math.max(0, d - reach));
    a.x += ((target.x - a.x) / d) * step;
    a.z += ((target.z - a.z) / d) * step;
    a.path = [];
    return;
  }
  const key = `${tileKey(target)}:${reach}:${breach}`;
  a.retry = Math.max(0, (a.retry ?? 0) - dt);
  if (a.goal !== key || (!a.path.length && distance(a, target) > reach + 0.2 && a.retry === 0)) {
    a.path = route(g, a, target, reach, enemy, breach);
    a.goal = key;
    a.retry = 1.5;
  }
  const p = a.path[0];
  if (!p) return;
  const beforeTile = tileKey(a);
  if (blocked(g, p.x, p.z, enemy, breach)) {
    a.path = [];
    return;
  }
  const road =
    occupancy(g).get(tileKey(a))?.kind === 'road' ||
    (g.village.endless &&
      g.village.book.marks.some((m) => m.kind < 2 && m.x === Math.round(a.x) && m.z === Math.round(a.z)));
  const step = speed * dt * (road && !enemy ? 1.5 : 1),
    d = distance(a, p);
  if (d <= step) {
    a.x = p.x;
    a.z = p.z;
    a.path.shift();
  } else {
    a.x += ((p.x - a.x) / d) * step;
    a.z += ((p.z - a.z) / d) * step;
  }
  if (tileKey(a) !== beforeTile) emit(g, 'step', a);
}
export function moveSanta(g: Game, p: Point, arrival?: 'cheer' | 'blessing') {
  if (arrival && (arrival === 'cheer' ? g.santa.burst : g.santa.blessing) > 0) return;
  const path = route(g, g.santa, p);
  if (!path.length && tileKey(g.santa) !== tileKey(p)) {
    say(g, 'Santa needs a clear path.');
    return;
  }
  if (g.santa.recovering > 0 || blocked(g, p.x, p.z)) return;
  say(g, 'Santa is on his way.');
  g.santa.shrineId = undefined;
  g.santa.path = path;
  g.santa.arrival = arrival;
  if (arrival) learn(g, 'powers');
}
export function restoreShrine(g: Game, id: number) {
  const s = g.shrines.find((s) => s.id === id);
  if (!s || s.restored || g.phase !== 'day') return;
  if (capacity(g) - population(g) < 2) {
    say(g, 'Build another cottage to welcome two rescued elves.');
    return;
  }
  g.santa.arrival = undefined;
  g.santa.path = [];
  g.santa.shrineId = id;
  g.santa.goal = undefined;
  say(g, `Santa is travelling to ${s.name}.`);
}
export function recruit(g: Game, id: number, kind: TroopKind) {
  const b = g.buildings.find((b) => b.id === id);
  if (g.day < unlock[kind] || !b || b.kind !== 'workshop' || b.progress < 1 || g.phase !== 'day') return false;
  if (population(g) >= capacity(g)) {
    say(g, 'Build cottages for more followers.');
    return false;
  }
  if (b.queue.length >= 5 || !canAfford(g, TROOPS[kind].cost)) {
    say(g, 'Recruitment queue full or not enough supplies.');
    return false;
  }
  spend(g, TROOPS[kind].cost);
  b.queue.push(kind);
  if (kind === 'ranger') learn(g, 'witches');
  return true;
}
export function command(g: Game, ids: number[], type: Order['type'], target: Point) {
  if (!inKingdom(g, target.x, target.z) || water(target.x, target.z)) return;
  const troops = g.troops.filter((t) => ids.includes(t.id));
  if (!troops.length) return;
  learn(g, 'welcome', 'orders');
  if (type === 'attack' && g.camps.some((c) => !c.cleared && distance(c, target) < 3)) learn(g, 'liberate');
  troops.forEach((t, i) => {
    const p =
      type === 'attack' || troops.length === 1
        ? target
        : {
            x: target.x + (g.village.line ? i - (troops.length - 1) / 2 : (i % 3) - 1) * 0.8,
            z: target.z + (g.village.line ? 0 : Math.floor(i / 3) * 0.8),
          };
    t.order = {
      type,
      target:
        !inKingdom(g, Math.round(p.x), Math.round(p.z)) || blocked(g, Math.round(p.x), Math.round(p.z))
          ? target
          : p,
    };
    t.goal = undefined;
    t.path = [];
  });
  say(
    g,
    `${troops.length} ${troops.length === 1 ? 'guard' : 'guards'} · ${type === 'guard' ? 'hold position' : type === 'attack' ? 'advance and engage' : 'move out'}.`,
  );
}
export function cheerBurst(g: Game) {
  if (g.santa.burst > 0 || g.santa.recovering > 0) return false;
  learn(g, 'powers');
  if (g.troops.some((t) => t.hp < t.maxHp && distance(t, g.santa) < POWERS.cheer.radius)) learn(g, 'wounded');
  g.santa.burst = POWERS.cheer.cooldown;
  g.santa.activity = 'cast';
  g.santa.actionTime = 0.8;
  g.santa.hp = Math.min(240, g.santa.hp + POWERS.cheer.heal);
  for (const t of g.troops)
    if (distance(t, g.santa) < POWERS.cheer.radius) t.hp = Math.min(t.maxHp, t.hp + POWERS.cheer.heal);
  for (const e of g.enemies)
    if (distance(e, g.santa) < POWERS.cheer.damageRadius) {
      e.hp -= POWERS.cheer.damage;
      e.slow = 4;
    }
  effect(g, g.santa, g.santa, '#ffe7a0', 1);
  say(g, 'Christmas cheer restores nearby troops.');
  return true;
}
export function blessing(g: Game) {
  if (g.santa.blessing > 0 || g.santa.recovering > 0) return false;
  learn(g, 'powers');
  g.santa.blessing = POWERS.blessing.cooldown;
  g.santa.shield = POWERS.blessing.duration;
  g.santa.activity = 'cast';
  g.santa.actionTime = 0.8;
  say(g, 'Winter blessing: nearby allies and buildings take half damage for 10 seconds.');
  return true;
}
function effect(g: Game, from: Point, to: Point, color: string, life = 0.4) {
  if (g.effects.length > 100) g.effects.shift();
  g.effects.push({
    id: g.nextId++,
    from: { x: from.x, z: from.z },
    to: { x: to.x, z: to.z },
    color,
    life,
    total: life,
  });
}
export function wave(day: number): Clan[] {
  const result: Clan[] = [];
  for (let i = 0; i < 9 + day * 3; i++)
    result.push(
      day === 5 && i < 4
        ? 'witch'
        : day === 7 && i < 6
          ? 'zombie'
          : day === 9 && i % 4 === 1
            ? 'witch'
            : day === 10 && i % 3 === 1
              ? 'skeleton'
              : day >= 5 && i % 5 === 0
                ? 'witch'
                : day >= 4 && i % 4 === 0
                  ? 'zombie'
                  : day >= 3 && i % 3 === 0
                    ? 'skeleton'
                    : 'pumpkin',
    );
  if (day === 12) result.push('king');
  return result;
}
export function forecast(g: Game): Clan[] {
  if (g.phase === 'night') return [...g.pending, ...g.enemies.filter((e) => !e.campId).map((e) => e.clan)];
  if (g.finalSiegeWon && !g.village.endless) return [];
  if (g.village.endless) {
    const [, , clan, count] = trials[g.village.book.trial];
    return Array.from({ length: count }, (_, i) => (clan === 'witch' && i % 2 ? 'skeleton' : clan));
  }
  const cleared = new Set(g.camps.filter((c) => c.cleared).map((c) => c.clan));
  const pending = wave(g.day).filter((c, i) => !cleared.has(c === 'zombie' ? 'skeleton' : c) || i % 3 === 0);
  if (g.village.difficulty === 'Commander' && g.day > 2) pending.unshift(...wave(g.day).slice(0, g.day));
  return pending;
}
export function startNight(g: Game) {
  if (g.phase !== 'day' || (g.finalSiegeWon && !g.village.endless)) return;
  for (const e of g.elves) e.destination = undefined;
  g.village.families = [];
  g.pending = forecast(g);
  g.phase = 'night';
  g.nightTime = 0;
  if (g.tip) dismissTip(g);
  g.spawnTimer = 1;
  g.santa.shrineId = undefined;
  say(g, `Night ${g.day}: light the lanterns. Halloween is marching.`);
}
function random(g: Game) {
  g.seed = (Math.imul(1664525, g.seed) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
function makeEnemy(g: Game, clan: Clan, p: Point, campId?: number) {
  const hp =
    (clan === 'king' ? 2200 : clan === 'zombie' ? 210 : clan === 'skeleton' ? 180 : clan === 'witch' ? 130 : 100) *
    (campId ? 1 : 1 + (g.day - 1) * 0.09) *
    (g.village.difficulty === 'Commander' ? 1.45 : g.village.difficulty === 'Storybook' ? 0.55 : 1);
  g.enemies.push({ ...p, id: g.nextId++, clan, hp, maxHp: hp, cooldown: 1, slow: 0, path: [], campId });
}
function spawn(g: Game) {
  const c = g.pending.shift();
  if (!c) return;
  if (g.day === 1) {
    makeEnemy(g, c, { x: -13, z: 1 });
    return;
  }
  const points = [
    { x: -26, z: 0 },
    { x: 25, z: 8 },
    { x: -9, z: 27 },
  ];
  makeEnemy(g, c, points[g.day === 2 ? 2 : g.day === 6 ? 1 : g.day === 9 ? 0 : Math.floor(random(g) * 3)]);
}
const cargoTotal = (s: Stock) => Object.values(s).reduce((a, b) => a + b, 0);
function elfStep(g: Game, dt: number) {
  const stores = g.buildings.filter((b) => (b.kind === 'hearth' || b.kind === 'store') && b.progress === 1);
  const storeFor = (e: Elf) =>
    [...stores]
      .sort((a, b) => distance(e, centre(a)) - distance(e, centre(b)))
      .find(
        (b) =>
          distance(e, centre(b)) < sizeOf(b) * 0.5 + 0.9 ||
          route(g, e, centre(b), sizeOf(b) * 0.5 + 0.7).length > 0,
      );
  const used = new Map<number, number>();
  for (const e of g.elves) {
    e.activity = 'idle';
    const job = e.assignment,
      site = job && g.buildings.find((b) => b.id === job.buildingId);
    if (job && !site) {
      e.recall = true;
      e.assignment = undefined;
      offerTip(g, 'blocked');
    }
    if (e.recall && cargoTotal(e.cargo) === 0) {
      e.assignment = undefined;
      e.source = undefined;
      e.delivery = undefined;
      e.recall = false;
      e.path = [];
    }
    if (
      cargoTotal(e.cargo) > 0 &&
      (e.delivery !== undefined || cargoTotal(e.cargo) >= 7.99 || g.phase === 'night' || e.recall)
    ) {
      const destination = e.recall ? undefined : g.buildings.find((b) => b.id === e.delivery && b.progress === 1);
      const storage = destination ?? storeFor(e);
      if (!storage) {
        e.job = 'Route blocked';
        offerTip(g, 'blocked');
        continue;
      }
      e.delivery = storage.id;
      e.job = 'Delivering supplies';
      walk(g, e, centre(storage), 2.6, dt, sizeOf(storage) * 0.5 + 0.7);
      e.activity = e.path.length ? 'carry' : 'idle';
      if (distance(e, centre(storage)) < sizeOf(storage) * 0.5 + 0.9) {
        const shared = storage.kind === 'hearth' || storage.kind === 'store';
        if (shared) g.village.daily.toys += e.cargo.toys;
        const stock = shared ? g.stock : storage.inventory;
        for (const k of Object.keys(g.stock) as Resource[]) stock[k] += e.cargo[k];
        e.cargo = emptyStock();
        e.delivery = undefined;
        e.work = 0;
        if (shared && !g.delivered) {
          g.delivered = true;
          offerTip(g, 'delivery');
        }
        if (e.recall) {
          e.assignment = undefined;
          e.source = undefined;
          e.recall = false;
        }
      } else if (!e.path.length) {
        e.job = 'Route blocked';
        e.recall = true;
        offerTip(g, 'blocked');
      }
      continue;
    }
    if (g.phase === 'night') {
      e.job = 'Sheltering';
      walk(g, e, { x: -3, z: 3 }, 3, dt, 2);
      continue;
    }
    if (e.destination) {
      const target = e.destination;
      walk(g, e, target, 2.6, dt);
      e.job = 'On the way';
      if (distance(e, target) < 0.2 || !e.path.length) {
        if (distance(e, target) >= 0.2) say(g, 'The path is blocked.');
        e.destination = undefined;
      }
      continue;
    }
    if (!job || !site) {
      e.job = 'Awaiting orders';
      if (g.village.auto) {
        const stalls = g.buildings.filter((b) => isVenue(b.kind) && b.progress === 1);
        const stall = stalls[e.id % stalls.length];
        if (stall) {
          const p = centre(stall);
          e.job =
            stall.kind === 'station'
              ? 'Welcoming arrivals'
              : stall.kind === 'bakery'
                ? 'Carrying biscuits'
                : 'Helping at ' + CATALOG[stall.kind].name;
          walk(g, e, p, 2.1, dt, sizeOf(stall) * 0.5 + 0.82);
          if (distance(e, p) < sizeOf(stall) * 0.5 + 1.1) {
            e.activity = 'craft';
            e.heading = Math.atan2(p.x - e.x, p.z - e.z);
          }
        }
      }
      continue;
    }
    if (job.type === 'build') {
      if (site.progress === 1 && site.hp >= site.maxHp) {
        e.assignment = undefined;
        e.job = 'Awaiting orders';
        continue;
      }
      const p = centre(site);
      e.job = 'Travelling to build';
      walk(g, e, p, 2.5, dt, sizeOf(site) * 0.5 + 0.7);
      if (distance(e, p) >= sizeOf(site) * 0.5 + 0.9) {
        if (!e.path.length) {
          e.assignment = undefined;
          e.job = 'Route blocked';
          offerTip(g, 'blocked');
        }
        continue;
      }
      e.activity = 'build';
      e.heading = Math.atan2(p.x - e.x, p.z - e.z);
      e.job = site.progress < 1 ? 'Constructing' : 'Repairing';
      const index = used.get(site.id) ?? 0;
      used.set(site.id, index + 1);
      const rate = [1, 0.6, 0.4][index] ?? 0;
      if (site.progress < 1) {
        const previous = site.progress;
        site.progress = Math.min(
          1,
          previous +
            (dt *
              rate *
              (g.village.book.hired.includes(0) ? 1.25 : 1) *
              (g.village.festivalTime > 0 || distance(g.santa, p) < 3 ? 1.5 : 1)) /
              BUILD_INFO[site.kind].seconds,
        );
        if (site.progress === 1) {
          emit(g, 'complete', site);
          say(g, `${CATALOG[site.kind].name} is ready!`);
          if (site.kind === 'home')
            for (let i = 0; i < 2 && population(g) < capacity(g); i++) addElf(g, { x: site.x - 1, z: site.z + i });
        } else if (Math.floor(previous * 20) !== Math.floor(site.progress * 20)) emit(g, 'hammer', e);
      } else if (g.stock.wood >= dt * 0.4 && g.stock.stone >= dt * 0.2) {
        g.stock.wood -= dt * 0.4;
        g.stock.stone -= dt * 0.2;
        site.hp = Math.min(site.maxHp, site.hp + dt * 12 * rate);
      } else {
        e.activity = 'idle';
        e.job = 'Waiting for repair wood and stone';
      }
      continue;
    }
    if (job.type === 'harvest') {
      const deposit = g.deposits.find((d) => d.id === job.depositId);
      if (
        deposit &&
        g.village.auto &&
        !g.village.manual.includes(site.id) &&
        g.stock[deposit.resource] >= 250 &&
        !cargoTotal(e.cargo)
      ) {
        e.job = 'Reserve met · resting';
        continue;
      }
      if (!deposit || deposit.amount <= 0) {
        e.job = 'Deposit exhausted';
        e.recall = true;
        offerTip(g, 'exhausted');
        continue;
      }
      e.job = 'Travelling to resource';
      walk(g, e, deposit, 2.5, dt, 1.8);
      if (distance(e, deposit) >= 2) {
        if (!e.path.length) {
          e.recall = true;
          e.job = 'Route blocked';
          offerTip(g, 'blocked');
        }
        continue;
      }
      e.heading = Math.atan2(deposit.x - e.x, deposit.z - e.z);
      e.activity = deposit.resource === 'wood' ? 'chop' : 'mine';
      e.job = deposit.resource === 'wood' ? 'Felling timber' : 'Quarrying stone';
      const n = Math.min(deposit.amount, dt * 1.5 * site.level, 8 - cargoTotal(e.cargo));
      deposit.amount -= n;
      e.cargo[deposit.resource] += n;
      const previous = e.work;
      e.work += dt;
      if (Math.floor(e.work / 1.1) !== Math.floor(previous / 1.1))
        emit(g, deposit.resource === 'wood' ? 'chop' : 'mine', e);
      if (cargoTotal(e.cargo) >= 7.99) e.delivery = storeFor(e)?.id;
      continue;
    }
    const output: Resource = site.kind === 'sawmill' ? 'planks' : 'toys',
      recipe = site.kind === 'sawmill' ? cost(4) : cost(0, 3, 1);
    const stocked = (Object.keys(recipe) as Resource[]).every((k) => site.inventory[k] >= recipe[k]);
    if (!stocked && site.inventory[output] === 0) {
      if (
        g.village.auto &&
        !g.village.manual.includes(site.id) &&
        (output === 'toys'
          ? g.stock.toys >= 100 || g.stock.planks < 15
          : g.stock.planks >= 140 || g.stock.wood < 16)
      ) {
        e.job = 'Reserve met · saving materials';
        continue;
      }
      const storage = storeFor(e);
      if (!storage) {
        e.job = 'Route blocked';
        offerTip(g, 'blocked');
        continue;
      }
      e.job = 'Collecting workshop supplies';
      walk(g, e, centre(storage), 2.6, dt, sizeOf(storage) * 0.5 + 0.7);
      if (distance(e, centre(storage)) < sizeOf(storage) * 0.5 + 0.9) {
        if (canAfford(g, recipe)) {
          spend(g, recipe);
          e.cargo = { ...recipe };
          e.delivery = site.id;
        } else {
          e.job = site.kind === 'sawmill' ? 'Waiting for logs' : 'Waiting for planks / stone';
          if (site.kind === 'workshop') offerTip(g, 'planks');
        }
      }
      continue;
    }
    e.job = 'Travelling to workplace';
    walk(g, e, centre(site), 2.5, dt, sizeOf(site) * 0.5 + 0.7);
    if (distance(e, centre(site)) >= sizeOf(site) * 0.5 + 0.9) {
      if (!e.path.length) {
        e.recall = true;
        e.job = 'Route blocked';
        offerTip(g, 'blocked');
      }
      continue;
    }
    if (site.inventory[output] > 0) {
      const n = Math.min(8, site.inventory[output]);
      site.inventory[output] -= n;
      e.cargo[output] = n;
      e.delivery = storeFor(e)?.id;
      continue;
    }
    e.job = site.kind === 'sawmill' ? 'Sawing planks' : 'Making toys';
    e.activity = site.kind === 'sawmill' ? 'saw' : 'craft';
    const previous = e.work;
    e.work += dt * site.level * (site.kind === 'workshop' && g.village.book.hired.includes(3) ? 1.5 : 1);
    if (Math.floor(e.work) !== Math.floor(previous)) emit(g, site.kind === 'sawmill' ? 'saw' : 'craft', e);
    if (e.work >= 5) {
      e.work = 0;
      for (const k of Object.keys(recipe) as Resource[]) site.inventory[k] -= recipe[k];
      site.inventory[output] += site.kind === 'sawmill' ? 3 : active(g, 6) ? 8 : 4;
    }
  }
  for (const b of g.buildings) {
    if (b.kind !== 'workshop' || b.progress < 1 || !b.queue.length || g.phase !== 'day') continue;
    b.cooldown += dt * b.level;
    const kind = b.queue[0];
    if (b.cooldown >= TROOPS[kind].seconds) {
      const start = cells(b)
        .flatMap((c) => [
          { x: c.x - 1, z: c.z },
          { x: c.x + 1, z: c.z },
          { x: c.x, z: c.z - 1 },
          { x: c.x, z: c.z + 1 },
        ])
        .find((p) => !blocked(g, p.x, p.z));
      if (!start) {
        b.cooldown = TROOPS[kind].seconds;
        continue;
      }
      b.cooldown = 0;
      b.queue.shift();
      emit(g, 'recruit', b);
      const p = route(g, start, b.rally ?? { x: b.x - 2, z: b.z + 3 }, 1);
      g.troops.push({
        ...start,
        id: g.nextId++,
        kind,
        hp: TROOPS[kind].hp,
        maxHp: TROOPS[kind].hp,
        cooldown: 0,
        path: p,
        order: { type: 'guard', target: b.rally ?? { x: b.x - 2, z: b.z + 3 } },
      });
    }
  }
}
function attack(g: Game, from: Point, target: { hp: number } & Point, power: number, color: string) {
  const actor = from as Actor;
  actor.heading = Math.atan2(target.x - from.x, target.z - from.z);
  actor.activity = 'attack';
  actor.actionTime = 0.45;
  emit(
    g,
    'clan' in from && (from as Enemy).clan === 'witch'
      ? 'magic'
      : 'kind' in from && (from as Troop).kind === 'artillery'
        ? 'cannon'
        : 'clash',
    from,
  );
  const protectedTarget =
    (g.village.ward > 0 || (g.santa.shield > 0 && distance(target, g.santa) < 8)) &&
    !g.enemies.includes(target as Enemy) &&
    !g.camps.includes(target as Camp);
  target.hp -= power * (protectedTarget ? 0.5 : 1);
  effect(g, from, target, color);
}
function combat(g: Game, dt: number) {
  const hearth = g.buildings.find((b) => b.kind === 'hearth')!;
  for (const b of g.buildings) {
    if (!['nutcracker', 'snowglobe', 'jackbox'].includes(b.kind) || b.progress < 1) continue;
    b.cooldown -= dt;
    const p = centre(b);
    const e = g.enemies.find(
      (e) =>
        e.hp > 0 &&
        (e.clan !== 'witch' || b.kind === 'nutcracker') &&
        distance(e, p) < (b.kind === 'nutcracker' ? 9 : 7),
    );
    if (!e || b.cooldown > 0) continue;
    const power = (b.kind === 'nutcracker' ? 28 : b.kind === 'snowglobe' ? 10 : 48) * b.level;
    for (const target of g.enemies)
      if (
        (target.clan !== 'witch' || b.kind === 'nutcracker') &&
        (target.id === e.id || (b.kind !== 'nutcracker' && distance(target, e) < 2.5))
      ) {
        attack(g, p, target, power, b.kind === 'snowglobe' ? '#a9f0ff' : '#ffd577');
        if (b.kind === 'snowglobe') target.slow = 4;
      }
    b.cooldown = b.kind === 'jackbox' ? 2.5 : 1;
  }
  for (const t of g.troops) {
    t.cooldown -= dt;
    const spec = TROOPS[t.kind];
    if (t.kind === 'engineer') {
      const site = g.buildings.find(
        (b) => b.hp > 0 && b.hp < b.maxHp && b.progress === 1 && distance(t, centre(b)) < 4,
      );
      if (site) site.hp = Math.min(site.maxHp, site.hp + dt * 9);
    }
    const guard = t.order.type === 'guard';
    let target: (Enemy | Camp) | undefined = g.enemies
      .filter(
        (e) =>
          e.hp > 0 &&
          (e.clan !== 'witch' || t.kind === 'ranger') &&
          distance(e, t) < (guard ? spec.range + 2 : 10),
      )
      .sort((a, b) => distance(a, t) - distance(b, t))[0];
    if (!target && t.order.type === 'attack')
      target = g.camps.find((c) => !c.cleared && distance(c, t.order.target) < 5 && distance(c, t) < 12);
    if (target) {
      if (distance(t, target) <= spec.range + ('cleared' in target ? 1.3 : 0)) {
        if (t.cooldown <= 0) {
          if (t.kind === 'mage' && 'slow' in target) target.slow = 3;
          attack(
            g,
            t,
            target,
            spec.damage * (g.troops.some((a) => a.kind === 'bell' && distance(a, t) < 5) ? 1.3 : 1),
            '#fff0ba',
          );
          if (t.kind === 'artillery')
            for (const e of g.enemies)
              if (e.clan !== 'witch' && e !== target && distance(e, target) < 2.4) e.hp -= spec.damage * 0.7;
          t.cooldown = t.kind === 'artillery' ? 2.8 : 1;
        }
      } else walk(g, t, target, spec.speed, dt, spec.range * 0.85);
    } else walk(g, t, t.order.target, spec.speed, dt, 0.5);
  }
  if (g.santa.recovering <= 0 && g.santa.cooldown <= 0) {
    const e = g.enemies.find((e) => e.hp > 0 && distance(e, g.santa) < 5);
    if (e) {
      attack(g, g.santa, e, 32 + g.shrines.filter((s) => s.restored).length * 3, '#ffe9a2');
      g.santa.cooldown = 0.9;
    }
  }
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    e.cooldown -= dt;
    e.slow = Math.max(0, e.slow - dt);
    const camp = e.campId ? g.camps.find((c) => c.id === e.campId) : undefined;
    const speed =
      (e.clan === 'zombie' ? 0.8 : e.clan === 'king' ? 0.75 : e.clan === 'skeleton' ? 1 : 1.3) *
      (e.slow > 0 ? 0.45 : 1);
    const range = e.clan === 'witch' ? 5 : 1.6;
    const actors = [...g.troops, ...(g.santa.recovering <= 0 ? [g.santa] : [])];
    const victim = actors
      .filter((t) => distance(t, e) < (camp ? 7 : 8))
      .sort((a, b) => distance(a, e) - distance(b, e))[0];
    if (victim) {
      if (distance(e, victim) <= range) {
        if (e.cooldown <= 0) {
          attack(
            g,
            e,
            victim,
            e.clan === 'king' ? 55 : e.clan === 'zombie' ? 24 : e.clan === 'skeleton' ? 20 : 14,
            '#c590ef',
          );
          e.cooldown = 1.3;
        }
      } else walk(g, e, victim, speed, dt, range * 0.8, true);
      continue;
    }
    if (camp && g.phase === 'day') {
      if (distance(e, camp) > 5) walk(g, e, camp, speed, dt, 3, true);
      continue;
    }
    // Camp guards stay at their camp until approached, even at night.
    if (camp) continue;
    const building = g.buildings
      .filter((b) => b.kind !== 'road' && distance(e, centre(b)) < range + sizeOf(b) * 0.45)
      .sort((a, b) => distance(e, centre(a)) - distance(e, centre(b)))[0];
    if (building) {
      if (e.cooldown <= 0) {
        const p = centre(building);
        const shield = g.village.ward > 0 || (g.santa.shield > 0 && distance(p, g.santa) < 8);
        building.hp -= (e.clan === 'king' ? 95 : e.clan === 'skeleton' ? 26 : 16) * (shield ? 0.5 : 1);
        e.activity = 'attack';
        e.actionTime = 0.5;
        emit(g, e.clan === 'witch' ? 'magic' : 'clash', e);
        effect(g, e, p, '#c590ef');
        e.cooldown = 1.3;
      }
      continue;
    }
    if (e.clan === 'witch') {
      walk(g, e, centre(hearth), speed, dt, 3.5, true);
      continue;
    }
    if (!e.path.length && (e.retry ?? 0) <= 0) {
      e.path = route(g, e, centre(hearth), 2.4, true);
      e.goal = 'siege';
      if (!e.path.length) {
        e.path = route(g, e, centre(hearth), 2.4, true, true);
        e.goal = 'breach';
      }
      e.retry = 2;
    }
    e.retry = Math.max(0, (e.retry ?? 0) - dt);
    const next = e.path[0];
    if (next) {
      const obstacle = occupancy(g).get(tileKey(next));
      if (obstacle && obstacle.kind !== 'road' && distance(e, next) < 1.7) {
        if (e.cooldown <= 0) {
          obstacle.hp -= e.clan === 'king' ? 95 : 24;
          e.cooldown = 1.3;
          e.activity = 'attack';
          e.actionTime = 0.5;
          emit(g, 'clash', e);
        }
      } else {
        e.heading = Math.atan2(next.x - e.x, next.z - e.z);
        e.activity = 'walk';
        const d = distance(e, next);
        if (d < speed * dt) {
          Object.assign(e, next);
          e.path.shift();
        } else {
          e.x += ((next.x - e.x) / d) * speed * dt;
          e.z += ((next.z - e.z) / d) * speed * dt;
        }
      }
    }
  }
  for (const c of g.camps)
    if (!c.cleared && c.hp <= 0) {
      c.cleared = true;
      c.hp = 0;
      g.stock.toys += 45;
      g.stock.planks += 25;
      for (const e of g.enemies) if (e.campId === c.id) e.hp = 0;
      say(g, `${c.name} liberated. Its nightly reinforcements are weakened!`);
    }
  const dead = g.enemies.filter((e) => e.hp <= 0);
  g.kills += dead.length;
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  g.troops = g.troops.filter((t) => t.hp > 0);
  const destroyed = g.buildings.filter((b) => b.hp <= 0 && b.kind !== 'hearth');
  if (destroyed.length) {
    g.village.lost.push(...destroyed.map((b) => b.kind));
    g.buildings = g.buildings.filter((b) => b.hp > 0 || b.kind === 'hearth');
    invalidate(g);
  }
  if (g.santa.hp <= 0 && g.santa.recovering <= 0) {
    g.santa.arrival = undefined;
    g.santa.recovering = 18;
    g.santa.path = [];
    g.santa.shrineId = undefined;
    say(g, 'Santa is recovering at the keep. Hold the line.');
  }
}
export function tick(g: Game, dt: number) {
  if (g.phase === 'won' || g.phase === 'lost' || g.intro < 3) return;
  for (const a of [g.santa, ...g.troops, ...g.enemies]) {
    a.actionTime = Math.max(0, (a.actionTime ?? 0) - dt);
    if (!a.actionTime) a.activity = 'idle';
  }
  g.tipQuiet = Math.max(0, g.tipQuiet - dt);
  g.elapsed += dt;
  g.time += dt;
  g.messageTime = Math.max(0, g.messageTime - dt);
  g.effects = g.effects.filter((e) => (e.life -= dt) > 0);
  for (const k of ['burst', 'blessing', 'shield', 'cooldown'] as const) g.santa[k] = Math.max(0, g.santa[k] - dt);
  const keep = g.buildings.find((b) => b.kind === 'hearth');
  if (!keep || keep.hp <= 0) {
    g.phase = 'lost';
    return;
  }
  if (g.santa.recovering > 0) {
    g.santa.recovering -= dt;
    if (g.santa.recovering <= 0) {
      g.santa.hp = 240;
      g.santa.x = -3;
      g.santa.z = 3;
    }
  } else if (g.santa.shrineId && g.phase === 'day') {
    const s = g.shrines.find((s) => s.id === g.santa.shrineId)!;
    walk(g, g.santa, s, 3.5, dt, 1.6);
    if (distance(g.santa, s) < 1.9 && !g.enemies.some((e) => distance(e, s) < 6)) {
      s.progress += dt;
      if (s.progress >= 6 && capacity(g) - population(g) >= 2) {
        s.restored = true;
        g.santa.shrineId = undefined;
        for (let i = 0; i < 2; i++) addElf(g, { x: s.x - 1, z: s.z + i });
        say(g, `${s.name} restored. Two elves join Christmas.`);
      }
    }
  } else if (g.santa.path.length) {
    const p = g.santa.path[0];
    if (blocked(g, p.x, p.z)) {
      g.santa.path = [];
      g.santa.arrival = undefined;
      say(g, 'Santa’s path is blocked.');
    } else {
      g.santa.heading = Math.atan2(p.x - g.santa.x, p.z - g.santa.z);
      g.santa.activity = 'walk';
      const d = distance(g.santa, p),
        n = dt * 3.5;
      if (d < n) {
        Object.assign(g.santa, p);
        g.santa.path.shift();
      } else {
        g.santa.x += ((p.x - g.santa.x) / d) * n;
        g.santa.z += ((p.z - g.santa.z) / d) * n;
      }
    }
  }
  if (g.santa.arrival && !g.santa.path.length && g.santa.recovering <= 0) {
    if (g.santa.arrival === 'cheer') cheerBurst(g);
    else blessing(g);
    g.santa.arrival = undefined;
  }
  if (g.phase === 'day' && !g.enemies.some((e) => distance(e, g.santa) < 7))
    g.santa.hp = Math.min(240, g.santa.hp + dt * 3);
  if (g.phase === 'day' && !g.finalSiegeWon) {
    const remaining = dayRemaining(g);
    if (remaining <= 30 && g.time - dt < dayDuration(g) - 30) emit(g, 'sunset', { x: -1, z: -1 });
    if (remaining <= 60) offerTip(g, 'sunset');
    if (remaining <= 15 && g.time - dt < dayDuration(g) - 15)
      say(g, '15 seconds until nightfall. Halloween is approaching!');
    if (remaining <= 0) startNight(g);
  }
  villageStep(g, dt);
  elfStep(g, dt);
  combat(g, dt);
  if (g.phase === 'day' && g.day === 2 && !g.buildings.some((b) => b.kind === 'cocoa')) offerTip(g, 'crews');
  if (!g.village.auto && g.phase === 'day' && g.time > 40 && idleElves(g).length >= 3) offerTip(g, 'idle');
  if (g.phase === 'day' && g.day >= 3) offerTip(g, 'road');
  if (g.day >= 5) offerTip(g, 'witches');
  if (g.day >= 4 && g.phase === 'day') offerTip(g, 'liberate');
  if (g.phase === 'night' && g.troops.some((t) => t.hp < t.maxHp * 0.5)) offerTip(g, 'wounded');
  if (keep.hp <= 0) {
    g.phase = 'lost';
    say(g, 'The Christmas light has fallen.');
    return;
  }
  if (g.phase === 'night') {
    g.nightTime += dt;
    g.spawnTimer -= dt;
    if (g.pending.length && g.spawnTimer <= 0) {
      spawn(g);
      g.spawnTimer = g.day === 2 ? 1.25 : g.day === 7 || g.day === 11 ? 1.45 : Math.max(1.2, 3 - g.day * 0.1);
    }
    if (!g.pending.length && !g.enemies.some((e) => !e.campId)) {
      g.phase = 'day';
      g.time = 0;
      dawn(g);
      if (g.village.endless) {
        g.village.season++;
        const v = g.village,
          i = v.book.trial,
          [name, bonus] = trials[i];
        v.book.medals[i]++;
        v.spirit += bonus;
        say(g, name + ' won · +' + bonus + ' Spirit');
        emit(g, 'carol', g.santa);
      } else if (g.day === 12) {
        g.finalSiegeWon = true;
        say(g, 'The final siege is over. Liberate the remaining clan camps to secure Christmas.');
      } else {
        g.day++;
        say(
          g,
          `${CHAPTERS[g.day - 1][0]} — ${CHAPTERS[g.day - 1][1]}. Quiet days have passed; no supplies were added.`,
        );
      }
    }
  }
  if (!g.village.endless && g.finalSiegeWon && g.camps.every((c) => c.cleared)) {
    g.phase = 'won';
    g.village.lit = true;
    emit(g, 'carol', g.santa);
    say(g, 'Christmas belongs to everyone. The Northlands are free.');
  }
}
export function saveGame(g: Game) {
  return JSON.stringify({ ...g, effects: [] });
}
export function loadGame(raw: string): Game | null {
  try {
    if (raw.length > 2000000) return null;
    const g = JSON.parse(raw) as Game;
    const finite = (v: unknown): boolean =>
      typeof v === 'number'
        ? Number.isFinite(v)
        : v === null || typeof v !== 'object' || Object.values(v).every(finite);
    const nums = (o: object, keys: string[]) =>
      !!o && keys.every((k) => typeof (o as Record<string, unknown>)[k] === 'number');
    const point = (p: Point) => !!p && nums(p, ['x', 'z']) && inKingdom(g, Math.round(p.x), Math.round(p.z));
    const actor = (a: Actor) => point(a) && Array.isArray(a.path) && a.path.length < 5000 && a.path.every(point);
    const stock = (s: Stock) =>
      s &&
      ['wood', 'planks', 'stone', 'toys'].every(
        (k) => typeof s[k as Resource] === 'number' && s[k as Resource] >= 0,
      );
    if (
      !g ||
      ![2, 3, 4].includes(g.version) ||
      !finite(g) ||
      !Number.isInteger(g.day) ||
      g.day < 1 ||
      g.day > 12 ||
      !['day', 'night', 'won', 'lost'].includes(g.phase) ||
      !stock(g.stock) ||
      !nums(g, ['seed', 'nextId', 'time', 'nightTime', 'elapsed', 'spawnTimer', 'kills', 'messageTime']) ||
      typeof g.finalSiegeWon !== 'boolean' ||
      !['balanced', 'materials', 'industry'].includes(g.workforce)
    )
      return null;
    if (
      !Array.isArray(g.buildings) ||
      g.buildings.length > 450 ||
      g.buildings.filter((b) => b.kind === 'hearth').length !== 1 ||
      !g.buildings.every(
        (b) =>
          point(b) &&
          Object.hasOwn(CATALOG, b.kind) &&
          nums(b, ['id', 'level', 'rotation', 'hp', 'maxHp', 'progress', 'cooldown']) &&
          [1, 2].includes(b.level) &&
          b.progress >= 0 &&
          b.progress <= 1 &&
          b.maxHp > 0 &&
          stock(b.inventory) &&
          Array.isArray(b.queue) &&
          b.queue.length <= 5 &&
          b.queue.every((t) => Object.hasOwn(TROOPS, t)) &&
          (!b.rally || point(b.rally)),
      )
    )
      return null;
    if (
      !Array.isArray(g.elves) ||
      g.elves.length > 200 ||
      !g.elves.every(
        (e) =>
          actor(e) &&
          (e.destination === undefined || point(e.destination)) &&
          nums(e, ['id', 'work']) &&
          stock(e.cargo) &&
          typeof e.job === 'string',
      )
    )
      return null;
    if (
      !Array.isArray(g.troops) ||
      g.troops.length > 200 ||
      !g.troops.every(
        (t) =>
          actor(t) &&
          nums(t, ['id', 'hp', 'maxHp', 'cooldown']) &&
          Object.hasOwn(TROOPS, t.kind) &&
          t.order &&
          ['move', 'attack', 'guard'].includes(t.order.type) &&
          point(t.order.target),
      )
    )
      return null;
    if (
      !Array.isArray(g.enemies) ||
      g.enemies.length > 150 ||
      !g.enemies.every(
        (e) =>
          actor(e) &&
          nums(e, ['id', 'hp', 'maxHp', 'cooldown', 'slow']) &&
          ['pumpkin', 'skeleton', 'witch', 'king', 'zombie'].includes(e.clan),
      )
    )
      return null;
    if (
      (g.santa.arrival !== undefined && !['cheer', 'blessing'].includes(g.santa.arrival)) ||
      !actor(g.santa) ||
      !nums(g.santa, ['hp', 'recovering', 'cooldown', 'burst', 'blessing', 'shield'])
    )
      return null;
    if (
      !Array.isArray(g.shrines) ||
      g.shrines.length !== 4 ||
      !g.shrines.every((s) => point(s) && nums(s, ['id', 'progress']) && typeof s.restored === 'boolean')
    )
      return null;
    if (g.santa.shrineId !== undefined && !g.shrines.some((s) => s.id === g.santa.shrineId)) return null;
    if (
      !Array.isArray(g.camps) ||
      g.camps.length !== 3 ||
      !g.camps.every((c) => point(c) && nums(c, ['id', 'hp', 'maxHp']) && typeof c.cleared === 'boolean')
    )
      return null;
    if (
      !Array.isArray(g.deposits) ||
      g.deposits.length !== 6 ||
      !g.deposits.every(
        (d) => point(d) && nums(d, ['id', 'amount']) && d.amount >= 0 && ['wood', 'stone'].includes(d.resource),
      )
    )
      return null;
    if (
      !Array.isArray(g.pending) ||
      g.pending.length > 100 ||
      !g.pending.every((c) => ['pumpkin', 'skeleton', 'witch', 'king', 'zombie'].includes(c))
    )
      return null;
    g.effects = [];
    if ((g.version as number) === 2) {
      g.intro = 3;
      g.lessons = ['welcome', 'orders', 'powers'];
      g.tip = 'crews';
      g.tipQuiet = 0;
      g.delivered = false;
      g.migrated = true;
      g.time = 0;
      for (const e of g.elves) {
        const b = g.buildings.find((b) => b.id === e.source);
        if (b && ['lumber', 'quarry'].includes(b.kind)) {
          const d = g.deposits.find(
            (d) =>
              d.amount > 0 &&
              d.resource === (b.kind === 'lumber' ? 'wood' : 'stone') &&
              distance(d, centre(b)) < 13,
          );
          if (d) e.assignment = { type: 'harvest', buildingId: b.id, depositId: d.id };
        } else if (b && ['sawmill', 'workshop'].includes(b.kind))
          e.assignment = { type: 'operate', buildingId: b.id };
      }
    }
    if (g.version !== 4) {
      g.version = 4;
      g.village = festival();
      g.migrated = true;
    }
    const v = g.village;
    if (v && v.book === undefined) v.book = newBook();
    if (
      !v ||
      !validBook(v.book, (x, z) => inKingdom(g, x, z)) ||
      !v.book.guests.every(isVenue) ||
      (!v.endless && JSON.stringify(v.book) !== JSON.stringify(newBook()))
    )
      return null;
    if (v && v.rebuild === undefined) v.rebuild = [];
    if (
      !v ||
      !Array.isArray(v.rebuild) ||
      v.rebuild.length > 450 ||
      !v.rebuild.every((k) => typeof k === 'string' && k !== 'hearth' && Object.hasOwn(CATALOG, k)) ||
      (v.endless && (!g.finalSiegeWon || g.day !== 12 || !g.camps.every((c) => c.cleared))) ||
      !Array.isArray(v.lost) ||
      !v.lost.every((k) => Object.hasOwn(CATALOG, k)) ||
      !['Adventurer', 'Commander', 'Storybook'].includes(v.difficulty) ||
      !nums(v, ['coins', 'spirit', 'happy', 'visits', 'nextTrain', 'festivalTime', 'ward', 'season']) ||
      v.coins < 0 ||
      v.spirit < 0 ||
      !nums(v.daily, ['happy', 'toys', 'spirit']) ||
      typeof v.report !== 'string' ||
      [v.lit, v.endless, v.auto, v.line].some((x) => typeof x !== 'boolean') ||
      !Array.isArray(v.groups) ||
      v.groups.length !== 3 ||
      ![...v.groups, v.manual].every((a) => Array.isArray(a) && a.every(Number.isInteger)) ||
      !Array.isArray(v.families) ||
      v.families.length > 24 ||
      !v.families.every(
        (f) =>
          actor(f) &&
          isVenue(f.wish) &&
          nums(f, ['id', 'target', 'wait', 'joy']) &&
          ['arriving', 'playing', 'leaving', 'queuing'].includes(f.state) &&
          Array.isArray(f.visited) &&
          f.visited.every(Number.isInteger),
      )
    )
      return null;
    if (
      !Number.isInteger(g.intro) ||
      g.intro < 0 ||
      g.intro > 3 ||
      !Array.isArray(g.lessons) ||
      g.lessons.length > 40 ||
      !g.lessons.every((t) => Object.hasOwn(TIP_KEYS, t)) ||
      typeof g.tipQuiet !== 'number' ||
      typeof g.delivered !== 'boolean' ||
      typeof g.migrated !== 'boolean'
    )
      return null;
    if (g.tip !== null && !Object.hasOwn(TIP_KEYS, g.tip)) return null;
    for (const e of g.elves)
      if (e.assignment) {
        const a = e.assignment;
        if (
          !['harvest', 'operate', 'build'].includes(a.type) ||
          !Number.isInteger(a.buildingId) ||
          (a.type === 'harvest' && !g.deposits.some((d) => d.id === a.depositId))
        )
          return null;
      }
    return g;
  } catch {
    return null;
  }
}

/** Transient notifications are deliberately excluded from saves and replays. */
export type VisitReward = { family: number; coins: number; spirit: number; venue: Kind };
export type GameEvent = Point & {
  reward?: VisitReward;
  type:
    | 'hearth'
    | 'skates'
    | 'merry'
    | 'carol'
    | 'sunset'
    | 'train'
    | 'visit'
    | 'place'
    | 'hammer'
    | 'complete'
    | 'upgrade'
    | 'recruit'
    | 'chop'
    | 'mine'
    | 'saw'
    | 'craft'
    | 'clash'
    | 'magic'
    | 'step'
    | 'cannon';
};
const eventQueues = new WeakMap<Game, GameEvent[]>();
function emit(g: Game, type: GameEvent['type'], position: Point, reward?: VisitReward) {
  const queue = eventQueues.get(g) ?? [];
  if (queue.length < 64) queue.push({ type, x: position.x, z: position.z, ...(reward ? { reward } : {}) });
  if (['chop', 'mine', 'hammer', 'complete', 'clash', 'cannon'].includes(type) && g.effects.length < 72) {
    const n = type === 'complete' ? 7 : type === 'cannon' ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const angle = i * 2.4 + g.elapsed;
      const radius = type === 'complete' ? 1.8 : 0.45;
      g.effects.push({
        id: g.nextId++,
        from: { ...position },
        to: { x: position.x + Math.sin(angle) * radius, z: position.z + Math.cos(angle) * radius },
        color:
          type === 'chop' ? '#dab47e' : type === 'mine' ? '#cfdfdf' : type === 'clash' ? '#ffce80' : '#fff1ae',
        life: 0.65,
        total: 0.65,
        kind: type === 'complete' ? 'completion' : 'particle',
      });
    }
  }
  eventQueues.set(g, queue);
}
export function drainEvents(g: Game) {
  const queue = eventQueues.get(g) ?? [];
  eventQueues.delete(g);
  return queue;
}

export const TIP_KEYS = {
  welcome: 1,
  orders: 1,
  powers: 1,
  crews: 1,
  delivery: 1,
  builders: 1,
  planks: 1,
  road: 1,
  idle: 1,
  blocked: 1,
  exhausted: 1,
  sunset: 1,
  wounded: 1,
  witches: 1,
  liberate: 1,
};
export function offerTip(g: Game, id: TipId) {
  if (g.village.endless || g.intro < 3) return;
  if (
    id === 'planks' &&
    g.elves.some(
      (e) =>
        e.assignment?.type === 'operate' &&
        g.buildings.some((b) => b.kind === 'sawmill' && b.id === e.assignment?.buildingId),
    )
  )
    return;
  if (
    !g.tip &&
    g.tipQuiet === 0 &&
    !g.lessons.includes(id) &&
    !(g.phase === 'night' && !['wounded', 'witches'].includes(id))
  )
    g.tip = id;
}
const opening: TipId[] = ['welcome', 'orders', 'powers'];

// A later lesson may be completed first. Only advance past consecutive known steps.
export function learn(g: Game, ...ids: TipId[]) {
  for (const id of ids) if (!g.lessons.includes(id)) g.lessons.push(id);
  if (g.intro < opening.length) {
    while (g.intro < opening.length && g.lessons.includes(opening[g.intro])) g.intro++;
    g.tip = opening[g.intro] ?? null;
    if (!g.tip) g.tipQuiet = 35;
  } else if (g.tip && ids.includes(g.tip)) {
    g.tip = null;
    g.tipQuiet = 35;
  }
}
export function skipTutorial(g: Game) {
  learn(g, ...(Object.keys(TIP_KEYS) as TipId[]));
}
export function dismissTip(g: Game) {
  if (g.tip) learn(g, g.tip);
}
export function advanceIntro(g: Game) {
  if (g.intro < opening.length) learn(g, opening[g.intro]);
}
export const dayDuration = (g: Game) => CHAPTERS[g.day - 1][2] || 240;
export const dayRemaining = (g: Game) => Math.max(0, dayDuration(g) - g.time);
export const idleElves = (g: Game) =>
  g.elves.filter((e) => !e.destination && !e.assignment && !e.recall && cargoTotal(e.cargo) === 0);
export const crewFor = (g: Game, id: number) =>
  g.elves.filter((e) => e.assignment?.buildingId === id && !e.recall);
function learnWork(g: Game, b: Building, job: Assignment) {
  learn(g, 'idle');
  if (job.type === 'build' && b.progress < 1) learn(g, 'builders');
  if (job.type === 'operate' && b.kind === 'sawmill') learn(g, 'planks');
  if (job.type === 'harvest' && g.tip === 'exhausted') learn(g, 'exhausted');
}
export function assignCrew(g: Game, assignment: Assignment, count: number, automatic = false) {
  const b = g.buildings.find((b) => b.id === assignment.buildingId);
  if (!b || !Number.isInteger(count) || count < 0 || count > 3) return false;
  const harvesting = assignment.type === 'harvest',
    operating = assignment.type === 'operate';
  if (
    (harvesting && (!['lumber', 'quarry'].includes(b.kind) || b.progress < 1)) ||
    (operating && (!['sawmill', 'workshop'].includes(b.kind) || b.progress < 1 || count > 1)) ||
    (assignment.type === 'build' && (b.kind === 'road' || (b.progress === 1 && b.hp >= b.maxHp)))
  )
    return false;
  if (harvesting) {
    const d = g.deposits.find((d) => d.id === assignment.depositId);
    if (
      !d ||
      d.amount <= 0 ||
      d.resource !== (b.kind === 'lumber' ? 'wood' : 'stone') ||
      distance(d, centre(b)) >= 13
    )
      return false;
  }
  const current = crewFor(g, b.id);
  if (count > current.length + idleElves(g).length) {
    say(g, 'Recall another crew or welcome more elves first.');
    return false;
  }
  if (!automatic && count > 0) learnWork(g, b, assignment);
  for (const e of current.slice(count)) {
    e.recall = true;
    e.delivery = undefined;
    if (!cargoTotal(e.cargo)) {
      e.assignment = undefined;
      e.source = undefined;
      e.recall = false;
      e.path = [];
    }
  }
  for (const e of current.slice(0, count)) {
    if (e.assignment?.depositId !== assignment.depositId && cargoTotal(e.cargo) > 0) {
      e.delivery = g.buildings.find((b) => b.kind === 'hearth')?.id;
    }
    e.assignment = { ...assignment };
    e.source = b.id;
  }
  for (const e of idleElves(g).slice(0, Math.max(0, count - current.length))) {
    e.assignment = { ...assignment };
    e.source = b.id;
    e.path = [];
    e.goal = undefined;
    e.work = 0;
  }
  say(g, `${count} ${count === 1 ? 'elf' : 'elves'} assigned to ${CATALOG[b.kind].name}.`);
  return true;
}
export function recallCrew(g: Game, id: number) {
  for (const e of crewFor(g, id)) {
    e.recall = true;
    e.delivery = undefined;
    if (!cargoTotal(e.cargo)) {
      e.assignment = undefined;
      e.source = undefined;
      e.recall = false;
      e.path = [];
    }
  }
  say(g, 'Crew recalled. Carriers will deliver their supplies first.');
}
export function constructionStatus(g: Game, b: Building, speed = 1) {
  const crew = crewFor(g, b.id);
  if (g.phase === 'night') return 'Sheltered until dawn';
  if (!crew.length) return 'Waiting for builders';
  const active = crew.filter((e) => e.activity === 'build');
  if (!active.length)
    return crew.some((e) => e.job === 'Route blocked')
      ? 'Route blocked'
      : 'Builders travelling · work has not started';
  const rate = active.length === 1 ? 1 : active.length === 2 ? 1.6 : 2;
  return `${Math.ceil(((1 - b.progress) * BUILD_INFO[b.kind].seconds) / rate / (g.village.book.hired.includes(0) ? 1.25 : 1) / speed / (g.village.festivalTime > 0 || distance(g.santa, centre(b)) < 3 ? 1.5 : 1))}s work remaining at ${speed}×`;
}
export function readiness(g: Game) {
  const target = {
    guards: Math.max(3, g.day + 1),
    rangers: g.day < 5 ? 0 : Math.ceil(g.day / 2),
    towers: Math.max(1, Math.ceil(g.day / 3)),
    mortars: g.day < 6 ? 0 : Math.floor(g.day / 6),
  };
  const count = (k: TroopKind) => g.troops.filter((t) => t.kind === k && t.hp > t.maxHp * 0.5).length;
  const towers = g.buildings.filter(
    (b) => b.kind === 'nutcracker' && b.progress === 1 && distance(centre(b), { x: 0, z: 0 }) < 12,
  ).length;
  const mortars = g.buildings.filter((b) => b.kind === 'jackbox' && b.progress === 1).length;
  const warnings: string[] = [];
  if (count('infantry') < target.guards)
    warnings.push(`${target.guards - count('infantry')} more healthy guards recommended`);
  if (count('ranger') < target.rangers)
    warnings.push(`${target.rangers - count('ranger')} more rangers for flying witches`);
  if (towers < target.towers) warnings.push(`${target.towers - towers} more watchtowers near the Keep`);
  if (mortars < target.mortars) warnings.push(`${target.mortars - mortars} more mortars for groups`);
  if (g.buildings.some((b) => b.progress < 1)) warnings.push('Some defences or workplaces are unfinished');
  if (g.troops.some((t) => t.hp < t.maxHp * 0.5)) warnings.push('Wounded soldiers need Santa’s Cheer');
  if (g.buildings.find((b) => b.kind === 'hearth')!.hp < 1800) warnings.push('Assign repair elves to the Keep');
  if (!g.buildings.some((b) => b.kind === 'wall'))
    warnings.push('Open approaches: ground raiders can reach your settlement');
  const score =
    (Math.min(1, count('infantry') / target.guards) +
      Math.min(1, towers / target.towers) +
      (target.rangers ? Math.min(1, count('ranger') / target.rangers) : 1)) /
    3;
  return {
    target,
    warnings,
    label:
      !g.troops.length && towers <= target.towers
        ? 'Underprepared'
        : score >= 0.95 &&
            g.buildings.find((b) => b.kind === 'hearth')!.hp >= 1800 &&
            !g.troops.some((t) => t.hp < t.maxHp * 0.5)
          ? 'Prepared'
          : score >= 0.5
            ? 'Developing'
            : 'Underprepared',
  };
}

export const unlock: Record<TroopKind, number> = {
  infantry: 2,
  ranger: 2,
  artillery: 2,
  bear: 3,
  mage: 5,
  bell: 6,
  rider: 7,
  engineer: 4,
};
export function continueKingdom(g: Game) {
  if (g.phase !== 'won') return;
  g.phase = 'day';
  g.time = 0;
  g.village.endless = true;
  g.village.season = 1;
  g.tip = null;
  g.village.lit = true;
  dawn(g);
}
export function useSpirit(g: Game) {
  const v = g.village;
  if (
    v.spirit < 10 ||
    g.santa.recovering > 0 ||
    (g.phase === 'night' && v.ward > 0) ||
    (g.phase === 'day' && v.festivalTime > 0)
  )
    return;
  learn(g, 'powers');
  v.spirit -= 10;
  if (g.phase === 'night') {
    v.ward = 20;
    g.santa.shield = 20;
    say(g, 'Star ward · the whole village is protected for 20 seconds.');
  } else {
    v.lit = true;
    v.festivalTime = 45;
    if (v.endless) {
      v.book.party = 0;
      if (!v.book.hosted.includes(0)) v.book.hosted.push(0);
    }
    say(g, 'Lights aglow! Faster building and delighted visitors for 45 seconds.');
  }
  emit(g, 'carol', g.santa);
  g.santa.activity = 'cast';
  g.santa.actionTime = 2;
  emit(g, 'complete', g.santa);
}
export function relief(g: Game) {
  if (
    g.phase !== 'day' ||
    (g.stock.wood >= 20 && g.stock.stone >= 12 && g.stock.planks >= 10) ||
    g.village.coins < 12
  )
    return false;
  g.village.coins -= 12;
  g.stock.wood += 20;
  g.stock.stone += 12;
  g.stock.planks += 10;
  say(g, 'The market guild sent building materials.');
  return true;
}
function dawn(g: Game) {
  const v = g.village;
  v.report = `${v.daily.happy} happy families · ${v.daily.toys} toys delivered · +${v.daily.spirit} Spirit · ${g.buildings.filter((b) => b.kind !== 'road').length} standing · ${g.buildings.filter((b) => b.hp < b.maxHp).length} need repairs`;
  if (v.lost.length) v.report += ' · Lost ' + v.lost.map((k) => CATALOG[k].name).join(', ');
  v.rebuild = [...v.lost.filter((k) => k !== 'hearth' && k !== 'road' && k !== 'wall'), ...v.rebuild].slice(
    0,
    450,
  );
  v.lost = [];
  v.daily = { happy: 0, toys: 0, spirit: 0 };
  v.nextTrain = 0;
  v.families = [];
  v.ward = 0;
  if (g.day >= 7 || v.endless) for (const d of g.deposits) d.amount = Math.max(d.amount, 240);
}
export function staff(g: Game) {
  for (const b of [...g.buildings].sort((a, b) => a.progress - b.progress)) {
    if (!idleElves(g).length) break;
    if (g.village.manual.includes(b.id) || crewFor(g, b.id).length || b.kind === 'road') continue;
    const buildingId = b.id;
    if (b.progress < 1) assignCrew(g, { buildingId, type: 'build' }, Math.min(2, idleElves(g).length), true);
    else if (b.kind === 'sawmill' || b.kind === 'workshop')
      assignCrew(g, { buildingId, type: 'operate' }, 1, true);
    else if (b.kind === 'lumber' || b.kind === 'quarry') {
      const d = g.deposits.find(
        (d) =>
          d.amount > 0 && d.resource === (b.kind === 'lumber' ? 'wood' : 'stone') && distance(d, centre(b)) < 13,
      );
      if (d) assignCrew(g, { buildingId, type: 'harvest', depositId: d.id }, 1, true);
    }
  }
}
function villageStep(g: Game, dt: number) {
  const v = g.village;
  v.ward = Math.max(0, v.ward - dt);
  if (g.phase !== 'day') return;
  if (Math.floor(g.time / 12) > Math.floor((g.time - dt) / 12)) emit(g, 'hearth', { x: -1, z: -1 });
  if (v.endless && g.time >= 300) {
    g.time = 0;
    v.season++;
    dawn(g);
  }
  if (
    g.santa.recovering <= 0 &&
    !g.santa.path.length &&
    g.santa.shield === 0 &&
    Math.floor(g.time / 8) !== Math.floor((g.time - dt) / 8)
  ) {
    const child = v.families.find((f) => distance(g.santa, f) < 4);
    if (child) {
      g.santa.activity = 'cast';
      g.santa.actionTime = 1.5;
      g.santa.heading = Math.atan2(child.x - g.santa.x, child.z - g.santa.z);
      effect(g, g.santa, child, '#fff4aa', 1.3);
    }
  }
  if (v.auto && Math.floor(g.time) !== Math.floor(g.time - dt)) staff(g);
  v.festivalTime = Math.max(0, v.festivalTime - dt);
  holidayStep(g, dt);
  const book = v.book;
  if (!v.festivalTime) book.party = -1;
  v.nextTrain -= dt * (active(g, 5) ? 2 : 1) * (book.party === 3 ? 2 : 1);
  const open = g.buildings.filter((b) => isVenue(b.kind) && b.progress === 1 && b.hp > 0);
  const has = (k: Venue) => open.some((b) => b.kind === k);
  const closing = !g.finalSiegeWon && dayRemaining(g) < 18;
  const station = open.find((b) => b.kind === 'station');
  if (!closing && v.nextTrain <= 0) {
    v.nextTrain = (station ? 12 : 24) / (has('inn') ? 1.5 : 1);
    if (station) g.stock.wood += 3;
    if (v.families.length < Math.min(16, 3 + rank(book) + 4 * open.filter((b) => b.kind === 'inn').length)) {
      const id = g.nextId++,
        wish = dailyWish(g.day, v);
      const start = station
        ? (cells(station)
            .flatMap((c) => [
              { x: c.x - 1, z: c.z },
              { x: c.x + 1, z: c.z },
              { x: c.x, z: c.z + 1 },
              { x: c.x, z: c.z - 1 },
            ])
            .find((p) => !blocked(g, p.x, p.z)) ?? { x: -7, z: 3 })
        : { x: -7, z: 3 };
      v.families.push({
        ...start,
        id,
        wish: v.visits % 2 && open.length ? (open[id % open.length].kind as Venue) : wish,
        target: 0,
        state: 'arriving',
        wait: 0,
        visited: [],
        joy: 40 + Math.min(20, Math.floor(magic(book) / 4)),
        path: [],
      });
      emit(g, 'train', start);
    }
  }
  for (const f of v.families) {
    f.wait += dt;
    if (closing || f.wait > 30 || f.visited.length >= 3) f.state = 'leaving';
    if (f.state === 'leaving') {
      const inn = open.find((b) => b.kind === 'inn');
      const dest = inn ? centre(inn) : { x: -7, z: 3 };
      walk(g, f, dest, 2.5, dt, inn ? 2 : 0);
      if (distance(f, dest) < (inn ? 2.4 : 0.4) || f.wait > 45) f.target = -1;
      continue;
    }
    let b = open.find((b) => b.id === f.target);
    if (!b) {
      const score = (b: Building) =>
        distance(f, centre(b)) +
        (b.kind === f.wish ? -50 : 0) +
        v.families.filter((a) => a.target === b.id).length * 2;
      b = open
        .filter((b) => !f.visited.includes(b.id) && (b.kind !== 'toyshelf' || g.stock.toys >= 1))
        .sort((a, b) => score(a) - score(b))[0];
      if (!b) {
        if (f.visited.length) f.state = 'leaving';
        else walk(g, f, { x: -2, z: 3 }, 1.6, dt, 1);
        continue;
      }
      f.target = b.id;
      f.state = 'arriving';
      f.wait = 0;
    }
    const p = centre(b),
      reach = sizeOf(b) / 2 + 0.65;
    if (f.state === 'arriving') {
      walk(g, f, p, 1.9, dt, reach);
      if (distance(f, p) > reach + 0.25) continue;
      f.state = 'queuing';
      f.wait = 0;
    }
    if (f.state === 'queuing') {
      if (
        v.families.filter((a) => a.target === b.id && a.state === 'playing').length >=
        (b.kind === 'rink' ? (active(g, 3) ? 6 : 3) : b.kind === 'carousel' && active(g, 0) ? 3 : b.level)
      ) {
        f.joy = Math.max(0, f.joy - dt);
        continue;
      }
      f.wait = 0;
      f.state = 'playing';
    }
    if (f.wait < 6) continue;
    const k = b.kind,
      matched = k === f.wish;
    if (k === 'toyshelf' && g.stock.toys < 1) {
      f.state = 'leaving';
      continue;
    }
    if (k === 'toyshelf') g.stock.toys--;
    const santa = distance(g.santa, p) < 4;
    f.joy = Math.min(
      100,
      f.joy +
        20 +
        (matched ? 15 : 0) +
        (has('baubles') ? 6 : 0) +
        (has('bakery') ? 5 : 0) +
        (santa || v.festivalTime > 0 ? 12 : 0),
    );
    if (v.endless) {
      if (matched) book.wishes++;
      if (!book.guests.includes(k)) book.guests.push(k);
    }
    const bonus =
      (matched ? (active(g, 1) ? 3 : 0) + (book.hired.includes(2) ? 2 : 0) + (book.party === 5 ? 20 : 0) : 0) +
      (k === 'rink' ? (active(g, 3) ? 4 : 0) + (book.party === 2 ? 5 : 0) : 0) +
      (active(g, 4) ? 1 : 0) +
      (book.party === 4 ? 3 : 0);
    const spirit =
      (active(g, 7) ? 2 : 1) *
      (bonus +
        (f.joy >= 60 ? 2 : 1) *
          (matched && has('post') ? 2 : 1) *
          (['parade', 'grotto', 'maze', 'snowball', 'deer'].includes(k) ? 2 : 1));
    v.spirit += spirit;
    v.daily.spirit += spirit;
    const coins =
      (book.party === 1 ? 2 : 1) *
      ((k === 'carousel' && active(g, 0) ? 6 : 0) +
        (k === 'toyshelf' && active(g, 6) ? 8 : 0) +
        b.level +
        (['toyshelf', 'railway', 'carousel'].includes(k) || (k === 'icing' && has('bakery')) ? 6 : 2));
    v.coins += coins;
    const firstHappy = f.joy >= 60 && !f.visited.length && v.daily.happy === 0;
    if (f.joy >= 60 && !f.visited.length) {
      v.happy++;
      v.daily.happy++;
    }
    v.visits++;
    f.visited.push(b.id);
    f.state = 'arriving';
    f.target = 0;
    f.wait = 0;
    emit(
      g,
      k === 'rink' ? 'skates' : k === 'grotto' || k === 'carousel' ? 'merry' : k === 'parade' ? 'carol' : 'visit',
      p,
      firstHappy ? { family: f.id, spirit, coins, venue: k } : undefined,
    );
    if (matched) emit(g, 'complete', p);
    if (v.visits === 1) say(g, 'First sale! Your visitors brought coins and Christmas Spirit.');
  }
  v.families = v.families.filter((f) => f.target !== -1);
}

/** Prefer open frontage on an existing street, then search outward. */
export function suggestedSite(g: Game, k: Kind) {
  const s = CATALOG[k].size;
  const sites: Point[] = [];
  for (let z = -12; z <= 12; z++)
    for (let x = -12; x <= 12; x++) {
      const p = { x, z };
      if (x <= 2 && x + s > 2 && z <= 1 && z + s > 1) continue;
      sites.push(p);
    }
  const score = (p: Point) =>
    distance(
      p,
      k === 'rink'
        ? { x: 4, z: 4 }
        : k === 'station'
          ? { x: -3, z: 7 }
          : isVenue(k)
            ? { x: -3, z: 4 }
            : k === 'nutcracker'
              ? { x: 1, z: 2 }
              : { x: -4, z: -3 },
    );
  return sites
    .sort((a, b) => score(a) - score(b))
    .find(
      (p) =>
        !placementError(g, k, p.x, p.z) &&
        route(g, g.elves[0] ?? g.santa, { x: p.x + (s - 1) / 2, z: p.z + (s - 1) / 2 }, s / 2 + 0.7).length > 0,
    );
}

export function restoreVillage(g: Game) {
  if (g.phase !== 'day' || g.village.coins < 40) return false;
  const damaged = g.buildings.filter((b) => b.progress === 1 && b.hp < b.maxHp);
  if (!damaged.length) return false;
  g.village.coins -= 40;
  for (const b of damaged) {
    b.hp = Math.min(b.hp + 150, b.maxHp);
    emit(g, 'complete', b);
  }
  say(g, 'Market guild volunteers repaired the village.');
  return true;
}

export function buyMagic(g: Game, group: 'built' | 'lands' | 'hired' | 'hosted', i: number) {
  const v = g.village,
    b = v.book;
  if (
    !v.endless ||
    g.phase !== 'day' ||
    !Number.isInteger(i) ||
    i < 0 ||
    i >= { built: wonders.length, lands: regions.length, hired: specialists.length, hosted: parties.length }[group]
  )
    return false;
  const cost =
    group === 'built' ? wonders[i][1] : group === 'lands' ? 75 : group === 'hired' ? 60 : partyCost(b, i);
  if (v.spirit < cost || (group === 'hosted' ? v.festivalTime > 0 : b[group].includes(i))) return false;
  if (
    group === 'built' &&
    !g.buildings.some((site) => site.kind === wonders[i][2] && site.progress === 1 && site.hp > 0)
  )
    return false;
  v.spirit -= cost;
  if (!b[group].includes(i)) b[group] = [...b[group], i];
  if (group === 'hosted') {
    b.party = i;
    v.festivalTime = 45;
  }
  b.best = Math.max(b.best, magic(b));
  emit(g, 'carol', g.santa);
  emit(g, 'complete', g.santa);
  say(
    g,
    (group === 'built' ? wonders : group === 'lands' ? regions : group === 'hired' ? specialists : parties)[i][0] +
      (group === 'hosted' ? ' · 45s' : ' · Welcome to the kingdom!'),
  );
  return true;
}
export function paint(g: Game, p: Point, kind: number) {
  const b = g.village.book;
  if (
    !g.village.endless ||
    g.phase !== 'day' ||
    !Number.isInteger(p.x) ||
    !Number.isInteger(p.z) ||
    !inKingdom(g, p.x, p.z) ||
    !Number.isInteger(kind) ||
    kind < 0 ||
    kind > decor.length
  )
    return 'Choose a tile on the island.';
  const same = (a: Point) => a.x === p.x && a.z === p.z;
  const marks = b.marks.filter((m) => !same(m));
  if (kind === 7) {
    b.marks = marks;
    return '';
  }
  const clear = (a: Point) =>
    !buildingAt(g, a.x, a.z) &&
    !(a.x === 2 && a.z === 1) &&
    !g.deposits.some((d) => distance(d, a) < 1.5) &&
    !g.shrines.some((s) => distance(s, a) < 1.5);
  if (kind === 8) {
    const station = g.buildings.find((s) => s.kind === 'station' && s.progress === 1);
    if (!station || !active(g, 2)) return 'Restore the Express station.';
    const route = b.route.slice(),
      last = route.at(-1);
    if (last && same(last)) return 'Tap another tile to extend the line.';
    // Search back from the tap to a platform or to the last rail. Commit only a complete segment.
    const taken = new Set([...route, ...b.marks].map(tileKey));
    const seen = new Set<string>();
    const queue: Point[][] = [[p]];
    let segment: Point[] | undefined;
    const start = centre(station);
    for (let i = 0; i < queue.length && i < 3000; i++) {
      const path = queue[i],
        a = path[0],
        key = tileKey(a);
      if (seen.has(key) || taken.has(key) || !inKingdom(g, a.x, a.z) || !clear(a)) continue;
      seen.add(key);
      if (last ? distance(last, a) === 1 : distance(start, a) <= 2.3) {
        segment = path;
        break;
      }
      if (path.length >= 32) continue;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        queue.push([{ x: a.x + dx, z: a.z + dz }, ...path]);
      }
    }
    if (!segment) return 'Choose open ground closer to the line.';
    if (route.length + segment.length > 128) return 'Track limit reached.';
    route.push(...segment);
    b.route = route;
    b.miles = 0;
  } else {
    if (!clear(p) || water(p.x, p.z) || bridge(p.x, p.z) || b.route.some(same)) return 'Choose clear snow.';
    if (marks.length >= 256) return 'Erase a decoration to make space.';
    b.marks = [...marks, { x: p.x, z: p.z, kind }];
  }
  emit(g, 'complete', p);
  return '';
}

// A specialist stays by the relevant workplace without using a regular crew slot.
export function specialistPost(g: Game, i: number) {
  const site = g.buildings.find((b) =>
    i === 0 ? b.progress < 1 : b.progress === 1 && b.kind === ['', 'station', 'grotto', 'workshop'][i],
  );
  const start = site ? centre(site) : { x: 2, z: 1 };
  const radius = site ? sizeOf(site) / 2 + 0.5 : 2;
  for (let j = 0; j < 8; j++) {
    const angle = ((i * 2 + j) * Math.PI) / 4;
    const p = {
      x: Math.round(start.x + radius * Math.cos(angle)),
      z: Math.round(start.z + radius * Math.sin(angle)),
    };
    if (!blocked(g, p.x, p.z)) return { ...p, heading: Math.atan2(start.x - p.x, start.z - p.z) };
  }
  return { ...start, heading: 0 };
}

// Optional nights take place in a copy of the settlement. Carry forward the result,
// including any Spirit spent on wards, without making the player rebuild a holiday park.
export function finishChallenge(result: Game, raw: string) {
  const home = loadGame(raw);
  const v = result.village;
  if (
    !home ||
    !home.village.endless ||
    home.phase !== 'day' ||
    !v.endless ||
    result.phase !== 'day' ||
    home.village.season + 1 !== v.season ||
    home.village.book.trial !== v.book.trial ||
    home.village.book.medals[v.book.trial] + 1 !== v.book.medals[v.book.trial]
  )
    return result;
  home.village.season = v.season;
  home.village.spirit = v.spirit;
  home.village.book.medals = [...v.book.medals];
  home.kills = result.kills;
  home.seed = result.seed;
  home.time = 0;
  dawn(home);
  say(home, result.message + ' · Village restored');
  return home;
}

// A direct order targets one worker. Crew sliders still manage the whole workplace.
export function mapJob(g: Game, site?: Building, deposit?: Deposit): Assignment | undefined {
  if (g.phase !== 'day') return;
  if (deposit && !site) {
    site = g.buildings
      .filter(
        (b) =>
          b.progress === 1 &&
          b.kind === (deposit.resource === 'wood' ? 'lumber' : 'quarry') &&
          distance(centre(b), deposit) < 13,
      )
      .sort(
        (a, b) =>
          crewFor(g, a.id).length - crewFor(g, b.id).length ||
          distance(centre(a), deposit) - distance(centre(b), deposit),
      )[0];
  }
  if (!site || site.kind === 'road') return;
  const buildingId = site.id;
  if (!deposit && (site.progress < 1 || site.hp < site.maxHp)) return { type: 'build', buildingId };
  if (site.kind === 'sawmill' || site.kind === 'workshop') return { type: 'operate', buildingId };
  if (site.kind !== 'lumber' && site.kind !== 'quarry') return;
  const c = centre(site);
  const d =
    deposit ??
    g.deposits
      .filter((d) => d.resource === (site.kind === 'lumber' ? 'wood' : 'stone') && d.amount > 0)
      .sort((a, b) => distance(c, a) - distance(c, b))[0];
  if (d && d.amount > 0 && distance(c, d) < 13 && d.resource === (site.kind === 'lumber' ? 'wood' : 'stone'))
    return { type: 'harvest', buildingId, depositId: d.id };
}
export function dispatchElf(g: Game, id: number | undefined, p: Point, job?: Assignment) {
  const fail = (reason: string) => {
    say(g, reason);
    return false;
  };
  if (g.phase !== 'day') return fail('Elves shelter at night.');
  const site = job && g.buildings.find((b) => b.id === job.buildingId);
  const deposit = job?.type === 'harvest' ? g.deposits.find((d) => d.id === job.depositId) : undefined;
  if (job) {
    if (!site || mapJob(g, site, deposit)?.type !== job.type || (job.type === 'harvest' && !deposit))
      return fail('That job is no longer available.');
    if (
      crewFor(g, site.id).filter((e) => e.id !== id).length >= (job.type === 'operate' ? 1 : 3) &&
      !(id !== undefined && job.type === 'operate')
    )
      return fail('Crew full. Open Details to change staffing.');
  } else if (blocked(g, p.x, p.z)) return fail('Choose clear ground.');
  const target = deposit ?? (site ? centre(site) : p),
    reach = deposit ? 1.8 : site ? sizeOf(site) * 0.5 + 0.7 : 0;
  const available =
    id === undefined
      ? idleElves(g).sort((a, b) => distance(a, target) - distance(b, target))
      : g.elves.filter((e) => e.id === id);
  if (!available.length) return fail('No free elves. Select a worker to reassign.');
  const elf = available.find(
    (e) =>
      distance(e, target) <= reach + 0.1 || tileKey(e) === tileKey(target) || route(g, e, target, reach).length,
  );
  if (!elf) return fail('No clear route.');
  if (job?.type === 'operate' && site && elf.assignment?.buildingId !== site.id) recallCrew(g, site.id);
  // Carry existing goods home before switching tasks.
  elf.delivery = cargoTotal(elf.cargo) ? g.buildings.find((b) => b.kind === 'hearth')?.id : undefined;
  if (site && job) learnWork(g, site, job);
  elf.assignment = job;
  elf.source = site?.id;
  elf.destination = job ? undefined : { x: p.x, z: p.z };
  elf.path = [];
  elf.goal = undefined;
  elf.work = 0;
  elf.recall = false;
  if (site && job?.type !== 'build' && !g.village.manual.includes(site.id)) g.village.manual.push(site.id);
  say(
    g,
    elf.delivery
      ? 'Delivering supplies first.'
      : site
        ? 'Assigned to ' + CATALOG[site.kind].name + '.'
        : 'Elf on the way.',
  );
  return true;
}

export function approach(g: Game, b: Building) {
  const c = centre(b);
  return cells(b)
    .flatMap(({ x, z }) => [
      { x, z: z + 1 },
      { x: x + 1, z },
      { x: x - 1, z },
      { x, z: z - 1 },
    ])
    .filter((p) => !blocked(g, p.x, p.z))
    .sort((a, b) => distance(a, c) - distance(b, c))[0];
}
