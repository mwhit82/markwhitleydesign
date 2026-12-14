import { arms, letGo, pull, type Palms, type Surface } from './arms';
// Positive z points into the mine. Rendering converts this to Three's negative Z.
export const levels = [
  {
    name: 'The Old Works',
    foe: 'The Knocker',
    depth: 124,
    need: 5,
    tint: '#ffae4e',
    ores: ['Copper', 'Iron', 'Gold'],
    colors: ['#ff762e', '#b1d8ef', '#ffcd27'],
  },
  {
    name: 'Crystal Depths',
    foe: 'The Skitter',
    depth: 168,
    need: 7,
    tint: '#59faff',
    ores: ['Emerald', 'Sapphire', 'Diamond'],
    colors: ['#19ffa5', '#478cff', '#b7ffff'],
  },
  {
    name: 'The Hollow',
    foe: 'The Maw',
    depth: 212,
    need: 9,
    tint: '#ff684b',
    ores: ['Obsidian', 'Ruby', 'Voidstone'],
    colors: ['#b056ff', '#ff274a', '#ffade5'],
  },
  {
    name: 'Spore Gardens',
    foe: 'The Skitter',
    depth: 183,
    need: 8,
    tint: '#9cff72',
    ores: ['Jade', 'Amber', 'Mooncap'],
    colors: ['#5cf9a1', '#ff9c22', '#f982fa'],
  },
  {
    name: 'Sunken Ruins',
    foe: 'The Maw',
    depth: 228,
    need: 10,
    tint: '#ffd375',
    ores: ['Turquoise', 'Amethyst', 'Sunstone'],
    colors: ['#12dfdc', '#bd70ff', '#ffcc43'],
  },
  {
    name: 'Frostline',
    foe: 'The Skitter',
    depth: 152,
    need: 6,
    tint: '#8dfbff',
    ores: ['Silver', 'Aquamarine', 'Frost opal'],
    colors: ['#c9e6ff', '#28ebe3', '#9768ff'],
  },
  {
    name: 'Honeycomb',
    foe: 'The Knocker',
    depth: 174,
    need: 7,
    tint: '#ffbb37',
    ores: ['Sulphur', 'Citrine', 'Honey quartz'],
    colors: ['#ffef65', '#ff9534', '#ff5094'],
  },
  {
    name: 'Storm Forge',
    foe: 'The Maw',
    depth: 196,
    need: 8,
    tint: '#ff7356',
    ores: ['Nickel', 'Cobalt', 'Thunderite'],
    colors: ['#92ddcd', '#5975ff', '#ff5850'],
  },
  {
    name: 'Coral Rift',
    foe: 'The Skitter',
    depth: 214,
    need: 9,
    tint: '#ff779a',
    ores: ['Pearl', 'Spinel', 'Sea glass'],
    colors: ['#ffdbd3', '#ff407e', '#35ffad'],
  },
  {
    name: 'Starfall',
    foe: 'The Maw',
    depth: 245,
    need: 10,
    tint: '#bf87ff',
    ores: ['Meteorite', 'Alexandrite', 'Starlight'],
    colors: ['#999aff', '#31ffce', '#fff59e'],
  },
];
export const upgrades = ['Swift swing', 'Ore pack', 'Slime slide', 'Echo scanner'];
export const gear = ['Pickaxe', 'Drill', 'Frost wand', 'Echo bell'];
export const waters = [8, 38, 73, 120, 153];
export const inShop = (g: Point) => g.z < -3;
export const counter = (g: Point) => g.z <= -5.25 && Math.abs(g.x) < 4.6;
export const stock = [
  {
    name: 'Copper pick',
    price: 90,
    detail: 'Cracks exposed ore twice as hard',
    color: '#ff9952',
  },
  {
    name: 'Tidal pick',
    price: 3500,
    detail: 'Double strength on ore and seams',
    color: '#45e5ff',
  },
  {
    name: 'Nova pick',
    price: 350000,
    detail: 'One strike · double speed',
    color: '#ed93ff',
  },
  {
    name: 'Hush soles',
    price: 180,
    detail: 'Mining noise travels half as far',
    color: '#9dffb4',
  },
  {
    name: 'Deep frost',
    price: 18000,
    detail: 'Freeze spirits for two extra seconds',
    color: '#8aaaff',
  },
  {
    name: 'Echo lure',
    price: 60,
    detail: 'Next scan distracts patrols for 6s',
    color: '#ffcf54',
  },
];
export const shelfX = (j: number) => (j < 3 ? -1 : 1) * (6.6 + 3.7 * (j % 3));
export function shelf(g: Point) {
  return g.z < -6.25 ? stock.findIndex((_, j) => Math.abs(g.x - shelfX(j)) <= 1.82) : -1;
}
export const owned = (s: Save, j: number) =>
  j < 3 ? s.pick > j : j === 3 ? s.hush : j === 4 ? s.frost : false;
export function purchase(s: Save, j: number) {
  const item = stock[j];
  if (!item || owned(s, j) || s.cash < item.price || (j === 5 && s.lures >= 9)) return false;
  s.cash -= item.price;
  if (j < 3) s.pick = j + 1;
  else if (j === 3) s.hush = true;
  else if (j === 4) s.frost = true;
  else s.lures++;
  return true;
}
export const dungeonLevel = (i: number) => 3 + access[i];
export function daily(day = Math.floor(Date.now() / 86400000)) {
  const mine = [0, 6, 1, 7, 5, 8, 2, 9, 3, 4][day % 10];
  const room = sites[mine][Math.floor(day / 10) % sites[mine].length];
  return { day, mine, room: room.name, reward: 150 + 25 * (day % 5) };
}

export const looks = [
  { name: 'Lemon drop', color: '#ffdc16', mine: -1 },
  { name: 'Blue raspberry', color: '#36caff', mine: 0 },
  { name: 'Candy floss', color: '#ff80c2', mine: 1 },
  { name: 'Dragon fruit', color: '#ff4832', mine: 2 },
  { name: 'Glow moss', color: '#85ff5e', mine: 3 },
  { name: 'Royal jelly', color: '#b980ff', mine: 4 },
  { name: 'Mint ice', color: '#8dfbff', mine: 5 },
  { name: 'Marmalade', color: '#ffbb37', mine: 6 },
  { name: 'Steel blue', color: '#598ace', mine: 7 },
  { name: 'Guava', color: '#ff779a', mine: 8 },
  { name: 'Moonlight', color: '#bf87ff', mine: 9 },
];
export const rank = (s: Save) => 1 + Math.floor(s.xp / 100);
export const access = [1, 1, 1, 2, 4, 1, 2, 3, 4, 5];
export const limit = (s: Save) => 3 + Math.max(0, s.visited.length - 1);
export function discover(s: Save, i: number) {
  if (!levels[i] || rank(s) < access[i]) return false;
  if (!s.visited.includes(i)) s.visited.push(i);
  return true;
}
export function wear(s: Save, i: number) {
  if (!looks[i] || (i !== 0 && !s.visited.includes(looks[i].mine))) return false;
  s.skin = i;
  return true;
}
export const relics = [
  'Spiral fossil',
  'Frozen pearl',
  'Ember heart',
  'Glow moth',
  'Tidal idol',
  'Ice fang',
  'Queen bee',
  'Storm coil',
  'Nautilus',
  'Comet heart',
];
export const auras = [
  { name: 'None', color: '#acbfd4', price: 0 },
  { name: 'Firefly', color: '#ffb34c', price: 650 },
  { name: 'Aurora', color: '#50ffdf', price: 38000 },
  { name: 'Supernova', color: '#ef8cff', price: 525000 },
];
export function equipAura(s: Save, i: number) {
  const item = auras[i];
  if (!item) return false;
  if (!s.auras.includes(i)) {
    if (s.cash < item.price) return false;
    s.cash -= item.price;
    s.auras.push(i);
  }
  s.aura = i;
  return true;
}
export const atMirror = (g: Point) => g.z <= -5.25 && Math.abs(g.x) > 2.57 && Math.abs(g.x) < 4.8;
export const outfits = ['Bare', 'Hard hat', 'Star crown', 'Spore cap'];
export const canDress = (s: Save, n: number) =>
  [true, s.orders > 0, s.relics.length > 0, s.orders >= 3][n];
export function dress(s: Save, n: number) {
  if (!canDress(s, n)) return false;
  s.outfit = n;
  return true;
}
export type Quality = 'Auto' | 'High' | 'Performance';
export type Save = {
  version: 1;
  firstShift: 'new' | 'skipped' | 'complete' | 'legacy';
  wardenTip: boolean;
  magicTip: boolean;
  unlocked: number;
  pick: number;
  hush: boolean;
  frost: boolean;
  lures: number;
  lastDrop: number;
  dungeons: number[];
  cash: number;
  sales: number;
  xp: number;
  visited: number[];
  skin: number;
  aura: number;
  auras: number[];
  outfit: number;
  pattern: number;
  orders: number;
  relics: string[];
  mods: number[];
  book: string[];
  charted: string[];
  best: number[];
  gentle: boolean;
  reduced: boolean;
  volume: number;
  music: number;
  quality: Quality;
  stats: boolean;
};
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export function readSave(value: string | null): Save {
  let s: Partial<Save> = {};
  try {
    const v = JSON.parse(value || 'null');
    if (v?.version === 1) s = v;
  } catch {}
  const num = (n: unknown, limit: number, def = 0) =>
    typeof n === 'number' && Number.isFinite(n) ? clamp(Math.round(n), 0, limit) : def;
  const sales = num(s.sales, 999999999);
  const xp = num(s.xp, 1e12, sales * 50);
  // Preserve earlier players' discoveries and the existing three workshop tiers.
  const visited = levels.flatMap((l, i) =>
    access[i] <= 1 + Math.floor(xp / 100) &&
    (Array.isArray(s.visited)
      ? s.visited.includes(i)
      : s.best?.[i] || l.ores.some((o) => Array.isArray(s.book) && s.book.includes(o)))
      ? [i]
      : [],
  );
  const skin = num(s.skin, looks.length - 1);
  // Saves from before First shift play the lesson as practice without another payout.
  const firstShift =
    s.firstShift === 'new' || s.firstShift === 'skipped' || s.firstShift === 'complete'
      ? s.firstShift
      : s.version === 1
        ? 'legacy'
        : 'new';
  const save: Save = {
    version: 1,
    firstShift,
    wardenTip: typeof s.wardenTip === 'boolean' ? s.wardenTip : firstShift === 'new',
    magicTip: typeof s.magicTip === 'boolean' ? s.magicTip : firstShift === 'new',
    orders: num(s.orders, sales),
    relics: relics.filter((name) => Array.isArray(s.relics) && s.relics.includes(name)),
    aura: num(s.aura, auras.length - 1),
    auras: [
      0,
      ...new Set<number>(
        Array.isArray(s.auras)
          ? s.auras.filter((i: number) => Number.isInteger(i) && i > 0 && i < auras.length)
          : [],
      ),
    ],
    outfit: 0,
    pattern: num(s.pattern, 2),
    sales,
    xp,
    visited,
    skin: visited.includes(looks[skin].mine) ? skin : 0,
    unlocked: num(s.unlocked, 2),

    pick: num(s.pick, 3),
    hush: s.hush === true,
    frost: s.frost === true,
    lures: num(s.lures, 9),
    lastDrop: num(s.lastDrop, 1e8),
    dungeons: levels.flatMap((_, j) => (Array.isArray(s.dungeons) && s.dungeons.includes(j) ? [j] : [])),
    cash: num(s.cash, 9999999),
    mods: upgrades.map((_, i) => num(s.mods?.[i], 3 + Math.max(0, visited.length - 1))),
    charted: sites
      .flat()
      .map((r) => r.name)
      .filter((name) => Array.isArray(s.charted) && s.charted.includes(name)),
    best: levels.map((_, i) => num(s.best?.[i], 86400000)),
    book: levels.flatMap((l) => l.ores).filter((n) => Array.isArray(s.book) && s.book.includes(n)),
    gentle: s.gentle === true,
    reduced: s.reduced === true,
    volume: num(s.volume, 100, 50),
    music: num(s.music, 100, 55),
    quality: s.quality === 'High' || s.quality === 'Performance' ? s.quality : 'Auto',
    stats: s.stats === true,
  };
  if (!save.auras.includes(save.aura)) save.aura = 0;
  if (save.pattern > save.charted.length) save.pattern = 0;
  dress(save, num(s.outfit, outfits.length - 1));
  return save;
}
export const cost = (tier: number) =>
  [60, 150, 400, 900, 2200, 5000, 11000, 24000, 48000, 96000, 180000, 320000][tier] ?? Infinity;
export function buy(s: Save, i: number) {
  const price = cost(s.mods[i]);
  if (s.mods[i] < limit(s) && s.cash >= price) {
    s.mods[i]++;
    s.cash -= price;
    return true;
  }
  return false;
}
export type Point = { x: number; z: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const centre = (i: number, z: number) =>
  [4, 8, 10, 6, 9, 5, 7, 6, 9, 10][i] *
  Math.sin(Math.max(0, z - 12) / [17, 19, 22, 14, 17, 19, 15, 17, 21, 23][i]);
export const floor = (i: number, z: number) =>
  Math.max(0, z - 6) * [0.075, 0.093, 0.111, 0.065, 0.084, 0.052, 0.073, 0.096, 0.058, 0.101][i] +
  1.5 * Math.sin(Math.max(0, z - 6) / 12);
export const vault = (i: number) => levels[i].depth - 19;
export const side = (i: number) => (i % 2 ? -1 : 1);
export const width = (i: number, z: number) => 14 + 2.25 * Math.cos(z / 7 + i) + (i === 1 ? 2 : 0);
const depositZ = (l: (typeof levels)[number], j: number) =>
  Math.round(7 + ((l.depth - 17) * j) / (l.need + 2));
export const coreQuota = (i: number) => (i >= 2 && i !== 5 && i !== 6 ? 3 : 2);
export const sites = levels.map((l, i) =>
  [
    ['Foundry', 'Pump house', 'Railhead'],
    ['Grotto', 'Ice shelf', 'Blue lake', 'Prism'],
    ['Caldera', 'Kiln', 'Fault', 'Crater', 'Ash pit'],
    ['Firefly grove', 'Root cellar', 'Dewfall', 'Glowcap'],
    ['East temple', 'Aqueduct', 'Oracle', 'Oasis', 'Star vault'],
    ['Snowdrift', 'Glacier', 'Cold snap', 'Polar star'],
    ['Waxworks', 'Hive', 'Nectar', 'Queen\u2019s hall'],
    ['Dynamo', 'Bellows', 'Furnace', 'Anvil', 'Power core'],
    ['Shallows', 'Kelp maze', 'Tide pool', 'Reef', 'Shipwreck'],
    ['Orbit', 'Eclipse', 'Nebula', 'Dark side', 'Zenith'],
  ][i].map((name, index) => {
    const z = depositZ(l, index * 2 + 1),
      dir = (index + (i === 3 || i === 6 || i === 8 ? 1 : 0)) % 2 ? -1 : 1,
      origin = centre(i, z);
    const rows = 3 + Math.min(i, 2) + (index % 2);
    return {
      name,
      z,
      dir,
      origin,
      rows,
      exit: index % 2 === 0 ? z + 15 : 0,
      x: origin + dir * (15 + rows * 2.8),
    };
  }),
);
export function bounds(i: number, z: number, training = false) {
  const c = centre(i, z),
    w = width(i, z),
    d = Math.abs(z - vault(i));
  const extra = d < 7 ? 11 - Math.max(0, d - 4) * 3.66 : 0;
  if (training) return [c - 7, c + 7];
  const room = sites[i].find((r) => Math.abs(r.z - z) <= 5);
  const edges = [c - w - (side(i) < 0 ? extra : 0), c + w + (side(i) > 0 ? extra : 0)];
  if (room) edges[room.dir === 1 ? 1 : 0] = room.x + room.dir * (room === sites[i].at(-1) ? 40 : 19);
  const passage = sites[i].find((r) => r.exit && Math.abs(z - r.exit) <= 3.5);
  if (passage) edges[passage.dir === 1 ? 1 : 0] = passage.x + passage.dir * 4;
  return edges;
}
export function layout(i: number, shift = 0) {
  const l = levels[i],
    rock: { x: number; z: number; r: number; h: number }[] = [],
    gaps: { z: number; size: number; safe: number; brokenAt: number }[] = [],
    gates: number[] = [];
  const nodes = Array.from({ length: l.need + 3 }, (_, j) => {
    const z = depositZ(l, j);
    const x = centre(i, z) + (j === 0 ? -1.65 : (j % 2 ? 1 : -1) * (2.8 + (j % 3)));
    const kind = (j + shift) % 3 === 1 || (!shift && j === l.need + 2) ? 1 : 0;
    return { x, z, kind, hp: 3 + kind, full: 3 + kind };
  });
  nodes.push({
    z: vault(i),
    x: centre(i, vault(i)) + side(i) * 14,
    kind: 2,
    hp: 5,
    full: 5,
  });
  for (let j = 1; j < l.need + 3; j++) {
    const z = Math.floor((nodes[j - 1].z + nodes[j].z) / 2);
    if (j % 4 === 2)
      gaps.push({
        z,
        brokenAt: -1,
        size: 3 + Math.min(i, 2) * 0.62,
        safe: (j + i) % 3 === 0 ? -1 : 1,
      });
    else if (j % 4 === 3) gates.push(z);
    else
      rock.push({
        z,
        x: centre(i, z) + (j % 4 === 0 ? -1 : 1) * 2.25,
        r: 1.68,
        h: j % 4 === 0 ? 1.95 : 5.65,
      });
  }
  for (const z of [9, l.depth - 9]) rock.push({ x: centre(i, z) + 9, z, h: 5, r: 2.15 });
  const rooms = sites[i].map((r) => ({
    ...r,
    found: false,
    seen: false,
    unearthed: false,
  }));
  const tiles = rooms.flatMap((r, index) =>
    Array.from({ length: (r.rows + 4) * 3 }, (_, j) => {
      const row = Math.floor(j / 3),
        lane = (j % 3) - 1;
      // A rich seam meanders through each wall. Softer shale is a faster way through.
      const deep = row >= r.rows;
      const depth = row - r.rows;
      const seed = index * 7 + i * 13 + shift;
      // Past the core, two open pockets change lanes on every shift.
      const pocket = (depth === 1 || depth === 2) && (seed + depth) % 3 === lane + 1;
      const relic = depth === 3 && (seed * 2 + 1) % 3 === lane + 1;
      const rich = (row + index + shift) % 3 === lane + 1;
      const treasure = row === r.rows - 2 && lane === ((index + shift) % 2 === 0 ? 1 : -1);
      const kind =
        relic || treasure || (deep && (seed + lane + row) % 5 === 0)
          ? 2
          : rich
            ? 1
            : lane === 0 || (row + index + lane + shift) % 2 === 0
              ? 0
              : -1;
      const full = kind + 3;
      return {
        deep,
        relic,
        pocket,
        x: deep ? r.x + r.dir * (4.8 + depth * 2.8) : r.origin + r.dir * (12 + row * 2.8),
        z: r.z + lane * 2.8,
        kind,
        hp: pocket ? 0 : full,
        full,
        index,
      };
    }),
  );
  // A rich deposit off the rails at each refuge. Keep the vault last.
  if (i >= 5)
    for (const r of rooms.filter((_, j) => j % 2 === 0)) {
      const z = r.z - 10;
      nodes.splice(-1, 0, {
        x: centre(i, z) - 4.45,
        z,
        kind: 1,
        hp: 4,
        full: 4,
      });
    }
  return {
    rooms,
    tiles,
    nodes,
    gaps,
    rock,
    gates,
    bell: { x: centre(i, l.depth), z: l.depth },
  };
}
export type Input = {
  palms?: Palms;
  strike?: { node: number; tile: number };
  forward: number;
  right: number;
  jump: boolean;
  slide: boolean;
  mine: boolean;
  use: boolean;
};
export const idle: Input = {
  forward: 0,
  right: 0,
  slide: false,
  jump: false,
  mine: false,
  use: false,
};
export type Sound =
  | 'step'
  | 'jump'
  | 'slide'
  | 'crumble'
  | 'hit'
  | 'gem'
  | 'knock'
  | 'wake'
  | 'caught'
  | 'clear'
  | 'fall'
  | 'roll'
  | 'land'
  | 'wind'
  | 'spring'
  | 'sale'
  | 'drill'
  | 'ice'
  | 'echo'
  | 'splash'
  | 'stomp'
  | 'spotted';
export type Phase = 'dig' | 'chase' | 'caught' | 'clear';
export const dt = 1 / 60;
export function start(i: number, sales = 0, random?: () => number) {
  const g = {
    i,
    lesson: null as { practice: boolean; scanned: boolean } | null,
    ...layout(i, sales),
    refuges: sites[i]
      .filter((_, j) => j % 2 === 0)
      .map((r) => ({ z: r.z - 10, x: centre(i, r.z - 10) - 4.45 })),
    arms: arms(),
    dungeonOpen: false,
    treasure: false,
    lure: 0,
    lurePoint: { x: 0, z: 0 },
    walkers: sites[i]
      .filter((_, j) => j % 2 === 0)
      .map((r) => ({
        kind: 0,
        banished: false,
        frozen: 0,
        x: r.origin - r.dir * 1.3,
        z: r.z,
        home: r.z,
        side: -r.dir,
        dir: -1,
        yaw: Math.PI,
        stride: 0,
        investigate: 0,
        search: 0,
        hunting: false,
        notice: 0,
        lost: 0,
        rest: 0,
        lastX: 0,
        lastZ: 0,
        trail: [] as Point[],
      })),
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.14,
    tool: 0,
    swing: 0,
    cast: 0,
    cool: 0,
    ice: 0,
    echo: 0,
    swingPeriod: 0.39,
    order: (sales + 1) % 3,
    receipt: 0,
    water: 0,
    hunter: 0,
    hunterX: 0,
    hunterZ: 0,
    rampage: 0,
    cycle: sales,
    furthest: 0,
    scan: 0,
    recharge: 0,
    contract: false,
    finds: 0,
    findTime: 0,

    face: 0,
    phase: 'dig' as Phase,
    time: 0,
    clock: 0,
    bag: [] as number[],
    banked: 0,
    earned: 0,
    levelUp: false,
    ground: true,
    slide: false,
    roll: 0,
    rollDirection: 0,
    rollGate: 0,
    palmDelay: 0,
    coyote: 0,
    buffer: 0,
    wall: 0,
    wasJump: false,
    last: { x: 0, z: 0 },
    mined: -1,
    chipped: -1,
    cores: 0,
    waypoint: '',
    bonus: 0,
    hit: 0,
    steps: 0,
    alert: 0,
    boost: 0,
    enemyX: 0,
    enemy: levels[i].depth + 12,
    chaseTime: 0,
    tries: 0,
    msg: '',
    ttl: 0,
    sounds: [] as Sound[],
    falls: 0,
    record: false,
  };
  if (random) populate(g, random);
  return g;
}
export type Run = ReturnType<typeof start>;

// A short branch of the Old Works, separate from the numbered mines and their records.
export function firstShift(s: Save): Run {
  const g = start(0);
  g.lesson = { practice: s.firstShift !== 'new', scanned: false };
  g.nodes = [{ x: 0, z: 7, kind: 0, hp: 3, full: 3 }];
  g.rooms = [];
  g.tiles = [
    {
      x: 0,
      z: 31,
      hp: 4,
      full: 4,
      kind: 1,
      index: 0,
      relic: false,
      pocket: false,
      deep: false,
    },
  ];
  g.rock = [];
  g.refuges = [];
  g.walkers = [];
  g.gates = [14];
  g.gaps = [{ z: 22, size: 2, safe: 1, brokenAt: -1 }];
  g.bell = { x: centre(0, 31), z: 31 };
  g.order = 1;
  return g;
}

export function claimDrop(g: Run, s: Save, drop = daily()) {
  if (
    g.lesson ||
    drop.day <= s.lastDrop ||
    g.i !== drop.mine ||
    !g.rooms.some((r) => r.name === drop.room && r.found && dist(g, r) < 2.7)
  )
    return false;
  s.lastDrop = drop.day;
  s.cash += drop.reward;
  message(g, 'Daily drop · +' + drop.reward + ' credits', 4);
  return true;
}
export const payday = (g: Run) => g.bag.includes(0) && g.bag.includes(1);

export const capacity = (g: Run, s: Save) => levels[g.i].need + 1 + s.mods[1];
export const multiplier = (i: number) => (i < 5 ? i + 1 : i - 4);
export const value = (g: Run) =>
  g.bonus + g.bag.reduce((sum, k) => sum + [12, 23, 80][k] * multiplier(g.i), 0);
// Orders follow the haul, even through a retry at the alarm.
export const premium = (g: Run) => [18, 30, 75][g.order] * multiplier(g.i);
export const quote = (g: Run) => value(g) + (g.bag.includes(g.order) ? premium(g) : 0);
export const rushBonus = (g: Run) => Math.ceil(quote(g) * 0.25);
export const scanRange = (s: Save) => 17 + s.mods[3] * 4;
export function scan(g: Run, s: Save) {
  if (g.phase !== 'dig' || inShop(g) || g.recharge > 0) return;
  if (g.lesson) {
    if (g.nodes[0].hp || g.z < 23 || !g.tiles[0].hp) return;
    g.lesson.scanned = true;
  }
  if (s.lures && !g.lesson) {
    s.lures--;
    g.lure = 6;
    g.lurePoint = { x: g.x, z: g.z };
  }
  g.scan = 6;
  g.recharge = Math.max(6, 12 - s.mods[3]);
  g.sounds.push('echo');
  for (const r of g.rooms) if (Math.abs(r.z - g.z) < scanRange(s)) r.seen = true;
  message(g, (g.lure ? 'Lure active · ' : 'Scanning · ') + scanRange(s) + 'm', 1);
}
export const nearest = (g: Run) => g.nodes.findIndex((n) => n.hp > 0 && dist(n, g) < 2.9);
export const timeString = (t: number) =>
  Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export const ready = (g: Run) => g.cores >= coreQuota(g.i) && g.bag.length >= levels[g.i].need;
export const inGallery = (g: Run) =>
  g.rooms.find((r) => Math.abs(g.z - r.z) <= 5 && (g.x - r.origin) * r.dir > 6);
// Sweep the actual tool head, independent of the gaze and of player velocity.
export function toolContact(g: Run, from: Point & { y: number }, to: Point & { y: number }) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / 0.08));
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      x = from.x + (to.x - from.x) * t,
      z = from.z + (to.z - from.z) * t,
      y = from.y + (to.y - from.y) * t - floor(g.i, z);
    if (y < -0.2 || y > 4.3) continue;
    if (y < 1.66) {
      const node = g.nodes.findIndex((n) => n.hp > 0 && Math.hypot(x - n.x, z - n.z) < 0.94);
      if (node >= 0) return { node, tile: -1 };
    }
    const tile = g.tiles.findIndex(
      (n) => n.hp > 0 && Math.abs(x - n.x) < 1.86 && Math.abs(z - n.z) < 1.86,
    );
    if (tile >= 0) return { node: -1, tile };
  }
}
export function targetTile(g: Run) {
  let score = 3.65,
    best = -1;
  for (const [j, n] of g.tiles.entries()) {
    if (!n.hp) continue;
    const dx = n.x - g.x,
      dz = n.z - g.z;
    const cost = Math.hypot(dx, dz);
    if (cost > 3.55) continue;
    const dot = (dx * Math.sin(g.face) + dz * Math.cos(g.face)) / cost;
    if (dot < 0.56) continue;
    const weight = cost + 1 - dot;
    if (weight < score) {
      best = j;
      score = weight;
    }
  }
  return best;
}
export function closestOre(g: Run, kind: number) {
  let closest: Run['nodes'][number] | undefined;
  for (const n of g.nodes)
    if (n.hp && n.kind === kind && (!closest || dist(g, n) < dist(g, closest))) closest = n;
  return closest;
}
export function objective(g: Run) {
  if (g.lesson) {
    if (inShop(g) || payday(g)) return { x: 0, z: -6.4, label: 'Shop' };
    if (g.nodes[0].hp) return { ...g.nodes[0], label: 'Copper' };
    if (g.z < 16) return { x: centre(0, 14), z: 16, label: 'Beam' };
    if (g.z < 23) return { x: centre(0, 22), z: 24, label: 'Jump' };
    return { ...g.tiles[0], label: g.lesson.scanned ? 'Iron' : 'Seam' };
  }
  if (g.phase === 'chase') return { x: 0, z: 0, label: 'Lift' };
  if (inShop(g)) return { x: 0, z: -10, label: 'Counter' };
  const route = g.rooms.find(
    (r) => r.exit && r.found && g.z >= r.z - 4 && g.z < r.exit + 3.5 && Math.abs(g.x - r.x) < 3.7,
  );
  if (route) {
    if (g.z < route.exit - 1.6) return { x: route.x, z: route.exit, label: 'Bypass' };
    return { x: centre(g.i, route.exit), z: route.exit, label: 'Main shaft' };
  }
  const inside = inGallery(g);
  const pin = g.rooms.find((r) => r.name === g.waypoint && !r.found);
  const entrance = (r: Run['rooms'][number]) => ({
    x: r.origin + (Math.abs(g.z - r.z) < 4 ? r.dir * 10 : 0),
    z: r.z,
    label: r.name,
  });
  const orePin = levels[g.i].ores.indexOf(g.waypoint);
  if (inside?.found && inside === g.rooms.at(-1) && g.dungeonOpen && !g.treasure) {
    const d = (g.x - inside.x) * inside.dir;
    const wall = [21, 27, 33].findIndex((x) => x + 1 > d);
    return {
      x: inside.x + inside.dir * (wall < 0 ? 37 : 21 + wall * 6),
      z: inside.z + (wall < 0 ? 0 : wall % 2 ? -2 : 2),
      label: 'Dungeon',
    };
  }
  if (inside?.found && (g.x - inside.x) * inside.dir > 2) return { ...inside, label: 'Core room' };
  if (inside)
    return inside.found || orePin >= 0 || (pin && pin !== inside)
      ? { x: inside.origin, z: inside.z, label: 'Main shaft' }
      : { ...inside, label: 'Core' };
  if (pin) return entrance(pin);
  if (orePin >= 0) {
    const n = closestOre(g, orePin);
    if (n) return { ...n, label: g.waypoint };
  }
  if (ready(g)) return { ...g.bell, label: 'Alarm' };
  const n = g.nodes.filter((n) => n.hp).sort((a, b) => dist(a, g) - dist(b, g))[0];
  if (g.cores < coreQuota(g.i)) {
    const entry = g.rooms
      .filter((r) => !r.found)
      .map(entrance)
      .sort((a, b) => dist(a, g) - dist(b, g))[0];
    if (g.bag.length >= levels[g.i].need || !n || dist(g, n) > Math.min(8, dist(g, entry))) return entry;
  }
  return n ? { ...n, label: levels[g.i].ores[n.kind] } : { ...g.bell, label: 'Alarm' };
}
function message(g: Run, msg: string, t = 2) {
  g.msg = msg;
  g.ttl = t;
}
function alarm(g: Run) {
  letGo(g.arms);
  g.phase = 'chase';
  g.hunter = g.ice = g.echo = 0;
  g.yaw = Math.PI;
  g.pitch = 0.12;
  g.face = Math.PI;
  g.roll = g.rollDirection = 0;
  g.enemyX = g.bell.x;
  g.enemy = g.bell.z + 14;
  g.chaseTime = 0;
  g.vz = g.vx = g.vy = 0;
  g.sounds.push('wake');
  message(g, 'Run to the lift', 2.4);
}
export function retry(g: Run) {
  if (g.phase !== 'caught') return;
  g.tries++;
  g.clock += 5;
  g.z = g.bell.z;
  g.x = g.bell.x;
  g.y = floor(g.i, g.z);
  g.ground = true;
  g.boost = 0;
  g.last = { ...g.bell };
  alarm(g);
}
// A second walkable strip beside the ravine connects the core room
// to the next stretch of track. Its inner door opens from the core side.
function passageAt(g: Run, x: number, z: number) {
  return g.rooms.find((r) => r.exit && z >= r.z + 3.5 && z <= r.exit && Math.abs(r.x - x) < 2.66);
}
export function solid(g: Run, x: number, z: number, y: number, slide: boolean) {
  if (z < -1) return Math.abs(x) > (z > -4.7 ? 2.65 : 15.5) || z < -9.45;
  const vaultRoom = g.rooms.at(-1);
  if (vaultRoom && Math.abs(z - vaultRoom.z) < 5) {
    const d = (x - vaultRoom.x) * vaultRoom.dir;
    if (d > 17 && (!g.dungeonOpen || !vaultRoom.found || Math.abs(z - vaultRoom.z) > 3.5)) return true;
    if (
      d > 17 &&
      [21, 27, 33].some((p, j) => Math.abs(d - p) < 0.9 && (z - vaultRoom.z) * (j % 2 ? -1 : 1) < 0.75)
    )
      return true;
  }
  const passage = passageAt(g, x, z);
  if (passage) return !passage.found && z < passage.z + 5.15;
  const [a, b] = bounds(g.i, z, !!g.lesson);
  return (
    x < a + 0.48 ||
    x > b - 0.48 ||
    g.rooms.some(
      (r) => Math.abs(z - r.z) > 3.75 && Math.abs(z - r.z) <= 5 && (x - r.origin) * r.dir > 9.4,
    ) ||
    g.tiles.some(
      (n) => n.hp > 0 && Math.abs(x - n.x) < 2.18 && Math.abs(z - n.z) < (g.lesson ? 2.65 : 1.95),
    ) ||
    z > g.bell.z + 3 ||
    (!!g.lesson && g.nodes[0].hp > 0 && Math.hypot(x - g.nodes[0].x, z - g.nodes[0].z) < 1.65) ||
    g.rock.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.41 && y < floor(g.i, p.z) + p.h - 0.12) ||
    g.gates.some(
      (d) =>
        Math.abs(d - z) < 1.12 &&
        Math.abs(x - centre(g.i, d)) < (g.lesson ? 7.6 : 9.4) &&
        (!slide || y > floor(g.i, z) + 0.32),
    )
  );
}
function terrain(g: Run, x: number, z: number, padding = 0.41) {
  if (passageAt(g, x, z)) return floor(g.i, z);
  for (const gap of g.gaps) {
    if (g.i === 2 && gap.brokenAt < 0) continue;
    const lip = Math.abs(z - gap.z) - gap.size / 2;
    if (lip < 0 && (x - centre(g.i, z)) * gap.safe < 3.6) return -12;
    if (lip >= 0 && lip <= 2 && Math.abs(x - centre(g.i, gap.z)) < 2.5)
      return floor(g.i, z) + 0.4 - lip * 0.2;
  }
  for (const p of g.rock) if (Math.hypot(p.x - x, p.z - z) < p.r + padding) return floor(g.i, p.z) + p.h;
  return floor(g.i, z);
}

// Palm collisions use the same mine layout as the body with a smaller radius.
// Gates, locked dungeon doors and the sell room cannot be climbed.
export function handSurface(g: Run, { x, y, z }: Point & { y: number }): Surface | null {
  if (z < 0 || z > g.bell.z + 2.5) return null;
  const radius = 0.09;
  const [a, b] = bounds(g.i, z, !!g.lesson);
  if (x <= a + radius || x >= b - radius) return 'wall';
  if (
    g.tiles.some(
      (n) => n.hp && Math.abs(x - n.x) < 1.85 && Math.abs(z - n.z) < 1.65 && y < floor(g.i, z) + 4.3,
    )
  )
    return 'seam';
  const top = terrain(g, x, z, radius);
  if (top < -5 || y > top + radius) return null;
  return top > floor(g.i, z) + 0.5 ? 'rock' : 'floor';
}

function bank(g: Run, s: Save) {
  const i = g.i,
    l = levels[i];
  const before = rank(s);
  g.contract = g.bag.includes(g.order);
  if (g.contract) s.orders++;
  const discoveries = g.rooms.filter((r) => r.found && !s.charted.includes(r.name)).length;
  // Small hauls always pay. Discoveries and cores are the fastest route to new mines.
  g.earned =
    g.bag.reduce((sum, k) => sum + [3, 5, 12][k], 0) +
    42 * g.cores +
    46 * discoveries +
    42 * g.finds +
    (g.contract ? 8 : 0) +
    (g.phase === 'clear' ? 65 : 0);
  if (g.finds && !s.relics.includes(relics[i])) s.relics.push(relics[i]);
  s.xp += g.earned;
  g.levelUp = rank(s) > before;
  if (g.treasure && !s.dungeons.includes(i)) s.dungeons.push(i);
  s.cash += g.banked;
  s.sales++;
  s.unlocked = Math.max(s.unlocked, Math.min(2, i + 1));
  s.charted = Array.from(new Set([...s.charted, ...g.rooms.filter((r) => r.found).map((r) => r.name)]));
  s.book = Array.from(new Set([...s.book, ...g.bag.map((k) => l.ores[k])]));
}
// The market is a real room behind the tracks. A recall also works from a dead end.
export function market(g: Run) {
  if (g.phase !== 'dig') return;
  relocate(g, !inShop(g));
}
function relocate(g: Run, toShop: boolean) {
  letGo(g.arms);
  for (const w of g.walkers) {
    w.hunting = false;
    w.lost = w.search = w.investigate = 0;
  }
  Object.assign(g, {
    x: 0,
    z: toShop ? -6.4 : 0,
    y: 0,
    yaw: toShop ? Math.PI : 0,
    pitch: toShop ? 0.02 : 0.14,
    vx: 0,
    vy: 0,
    vz: 0,
    hit: 0,
    swing: 0,
    cast: 0,
    ice: 0,
    cool: 0,
    rampage: 0,
    receipt: 0,
    scan: 0,
    findTime: 0,
    roll: 0,
    rollDirection: 0,
    ground: true,
    alert: 0,
    hunter: 0,
    boost: 0,
    water: 0,
    ttl: 0,
    palmDelay: 0,
    last: { x: 0, z: 0 },
  });
}
export function sell(g: Run, s: Save) {
  if (!counter(g) || g.phase !== 'dig' || !value(g)) return false;
  if (g.lesson) {
    if (!payday(g)) return false;
    g.banked = quote(g);
    if (!g.lesson.practice && s.firstShift === 'new') {
      bank(g, s);
      s.firstShift = 'complete';
    }
    g.bag = [];
    g.sounds.push('sale');
    return true;
  }
  g.banked = quote(g);
  const extra = g.banked - value(g);
  bank(g, s);
  g.order = (s.sales + 1) % 3;
  g.receipt = 1.4;
  restock(g, s);
  g.sounds.push('sale');
  message(g, 'Sold for ' + g.banked + ' credits' + (extra ? ' · +' + extra + ' included' : ''), 2.5);
  return true;
}
function restock(g: Run, s: Save) {
  // Restock away from the player. Return patrols to the open shaft before the walls grow back.
  for (const w of g.walkers) {
    w.x = centre(g.i, w.home) + w.side * 1.3;
    w.z = w.home;
    w.trail = [];
    w.hunting = false;
    w.lost = 0;
  }
  g.bag = [];
  g.bonus = g.cores = g.clock = g.hunter = g.alert = 0;
  for (const gap of g.gaps) gap.brokenAt = -1;
  g.cycle = s.sales;
  g.findTime = g.finds = g.scan = g.recharge = g.furthest = 0;
  // The shift changes at the counter, away from the player. Vary the buried
  // seams and surface minerals while preserving the gallery entrances.
  const fresh = layout(g.i, g.cycle);
  for (const [j, n] of g.nodes.entries()) Object.assign(n, fresh.nodes[j]);
  for (const [j, r] of g.rooms.entries()) Object.assign(r, fresh.rooms[j]);
  // Preserve references used by the renderer.
  for (const [j, n] of g.tiles.entries()) Object.assign(n, fresh.tiles[j]);
  g.waypoint = '';
  g.treasure = false;
  g.lure = 0;
  if (g.walkers.length === 10) populate(g, Math.random);
}
export const hunterRange = (g: Run) => Math.hypot(g.x - g.hunterX, g.z - g.hunterZ);
function magic(g: Run, s: Save) {
  if (g.cool > 0 && !(g.tool === 3 && g.ice > 0)) return;
  const cold = g.tool === 2;
  g.cast = 0.5;
  g.cool = cold ? 3 : 2;
  g.sounds.push(cold ? 'ice' : 'echo');
  if (cold) g.ice = s.frost ? 4.65 : 2.65;
  else g.echo = 0.55;
  if (g.phase === 'chase') {
    if (!cold) g.enemy += 7;
    message(g, cold ? 'Frozen!' : 'Pushed back!', 1);
  } else if (g.hunter > 0) {
    if (cold) message(g, 'Frozen!', 1);
    else {
      const prize = (g.ice > 0 ? 30 : 10) * multiplier(g.i);
      g.bonus += prize;
      g.hunter = 0;
      g.ice = 0;
      message(g, 'Monster banished  +' + prize, 1.6);
    }
  } else if (g.walkers.some((w) => w.kind && !w.banished && dist(g, w) < 11)) {
    const spirit = g.walkers
      .filter((w) => w.kind && !w.banished && dist(g, w) < 11)
      .sort((a, b) => dist(a, g) - dist(b, g))[0];
    if (cold) {
      spirit.frozen = g.ice;
      message(g, 'Frozen · Ring the bell');
    } else if (spirit.kind === 2 && !spirit.frozen) message(g, 'Violet shade · Frost first');
    else {
      spirit.banished = true;
      spirit.hunting = false;
      g.bonus += 25;
      message(g, 'Spirit banished · +25 cr');
    }
  } else message(g, cold ? 'Frost shield' : 'Echo pulse', 0.65);
}
// Stop short of walls, including an unbroken seam in front of the player.
function summon(g: Run) {
  for (const offset of [0, 0.52, -0.52, 1, -1, Math.PI]) {
    const dx = Math.sin(g.yaw + offset),
      dz = Math.cos(g.yaw + offset);
    let distance = 0;
    for (let d = 0.5; d <= 8; d += 0.5) {
      const z = g.z + dz * d;
      if (solid(g, g.x + dx * d, z, floor(g.i, z), true)) break;
      distance = d;
    }
    if (distance < 4) continue;
    g.hunter = 12;
    g.hunterX = g.x + dx * (distance - 0.75);
    g.hunterZ = g.z + dz * (distance - 0.75);
    return;
  }
}
function stalk(g: Run, s: Save) {
  if (g.hunter <= 0 || g.ice > 0) return;
  g.hunter -= dt;
  const d = hunterRange(g);
  if (d > 22 || g.z < 2) {
    g.hunter = 0;
    return;
  }
  if (g.hunter < 10 && d > 1.5) {
    const v = (dt * (1.15 + 0.29 * (multiplier(g.i) - 1))) / d;
    const x = g.hunterX + (g.x - g.hunterX) * v,
      z = g.hunterZ + (g.z - g.hunterZ) * v;
    if (!solid(g, x, z, floor(g.i, z), true)) {
      g.hunterX = x;
      g.hunterZ = z;
    }
  } else if (d <= 1.5) {
    g.hunter = 0;
    g.sounds.push('caught');
    g.rampage = s.gentle || s.reduced ? 0 : 0.48;
    g.vy = 5.2;
    g.ground = false;
    message(g, 'Boo! You kept your haul.', 1.7);
  }
}
export function tick(g: Run, s: Save, input: Input) {
  if (g.phase === 'clear' || g.phase === 'caught') return;
  const i = g.i,
    l = levels[i],
    chase = g.phase === 'chase';
  if (!chase && Math.floor(g.time / 4) !== Math.floor((g.time + dt) / 4)) g.sounds.push('wind');
  g.boost = Math.max(0, g.boost - dt);
  g.time += dt;
  if (i === 2 && g.z > 0)
    for (const gap of g.gaps) {
      if (gap.brokenAt < 0 && Math.abs(g.z - gap.z) < 10) {
        gap.brokenAt = g.time;
        g.sounds.push('crumble');
      }
    }
  g.furthest = Math.max(g.furthest, g.z);
  g.recharge = Math.max(0, g.recharge - dt);
  g.scan = Math.max(0, g.scan - dt);
  g.findTime = Math.max(0, g.findTime - dt);
  for (const room of g.rooms) if (Math.abs(room.z - g.z) < 9) room.seen = true;
  g.clock += dt;
  g.hit = Math.max(0, g.hit - dt);
  for (const key of ['ice', 'echo', 'cool', 'cast', 'swing', 'rampage', 'receipt'] as const)
    g[key] = Math.max(0, g[key] - dt);
  const wasWet = g.water;
  g.water = Math.max(
    0,
    ...waters
      .filter((z) => z < l.depth)
      .map((z) => 1 - Math.hypot(g.x - centre(i, z) + 4.6, g.z - z) / 10),
  );
  if (wasWet < 0.8 && g.water >= 0.8) g.sounds.push('splash');
  if (input.mine && g.tool >= 2 && !inShop(g)) magic(g, s);
  if (!chase) {
    stalk(g, s);
    if (patrol(g, s)) return;
  }
  g.ttl -= dt;
  g.alert -= dt;
  g.lure = Math.max(0, g.lure - dt);
  g.dungeonOpen = rank(s) >= dungeonLevel(i);
  const tunnel = g.gates.some((d) => Math.abs(d - g.z) < 1.11 && Math.abs(g.x - centre(i, d)) < 9.4);
  const hands = input.palms;
  // A tap or a push toward a beam starts an assisted tuck. Use actual momentum
  // as well as the stick, since a released hand supplies no directional input.
  const intent = input.forward * Math.cos(g.yaw) - input.right * Math.sin(g.yaw);
  const travel = Math.abs(intent) > 0.12 ? intent : Math.abs(g.vz) > 0.7 ? g.vz : 0;
  const autoGate =
    hands && g.ground && !g.rollDirection && travel
      ? g.gates.find((z) => {
          const ahead = (z - g.z) * Math.sign(travel);
          return ahead > 0 && ahead < 3.2 && Math.abs(g.x - centre(i, z)) < 9.4;
        })
      : undefined;
  const slide =
    !!(hands && (g.rollDirection || autoGate !== undefined)) || (input.slide && !(input.mine && !chase));
  if (slide && !g.slide) g.sounds.push('slide');
  g.slide = slide;
  const jumpRelease = hands && input.jump && !g.wasJump && g.arms.holds.some(Boolean);
  g.palmDelay = Math.max(0, g.palmDelay - dt);
  const freeHands =
    !hands || g.z < 0 || g.rollDirection || tunnel || autoGate !== undefined || jumpRelease;
  if (freeHands) {
    if (g.arms.holds.some(Boolean)) {
      g.vx = g.vy = g.vz = 0;
    }
    if (g.arms.last.some(Boolean) || g.arms.carry) letGo(g.arms);
  }
  const anchored = !freeHands && g.palmDelay <= 0 && pull(g, hands, (p) => handSurface(g, p), dt);
  const norm = Math.max(1, Math.hypot(input.forward, input.right));
  const dx = (input.forward * Math.sin(g.yaw) + input.right * Math.cos(g.yaw)) / norm;
  let dz = (input.forward * Math.cos(g.yaw) - input.right * Math.sin(g.yaw)) / norm;
  // Guide a straight mining approach off the timber jamb and into the outer lane.
  // Deliberate sideways steering always wins.
  if (input.mine && g.tool < 2 && Math.abs(dx) > 0.65 && Math.abs(dz) < 0.13) {
    const entry = g.rooms.find(
      (r) =>
        dx * r.dir > 0 &&
        Math.abs(g.z - r.z) < 5 &&
        (g.x - r.origin) * r.dir > 4 &&
        (g.x - r.origin) * r.dir < 10.3,
    );
    if (entry && Math.abs(g.z - entry.z) > 3) dz = -Math.sign(g.z - entry.z) * 0.42;
  }
  const dir = Math.sign(autoGate !== undefined ? travel : dz);
  if (
    !anchored &&
    slide &&
    !g.rollDirection &&
    dir &&
    g.ground &&
    (!input.jump || autoGate !== undefined)
  ) {
    const gate =
      autoGate ??
      g.gates.find(
        (z) => (z - g.z) * dir > 0 && (z - g.z) * dir < 3.25 && Math.abs(g.x - centre(i, z)) < 9.4,
      );
    if (gate !== undefined) {
      g.rollDirection = dir;
      g.rollGate = gate;
      g.sounds.push('roll');
    }
  }
  if (g.rollDirection) g.face = g.rollDirection === 1 ? 0 : Math.PI;
  else if (dx || dz) g.face = Math.atan2(dx, dz);
  else g.face = g.yaw;
  const downhill = clamp((floor(i, g.z) - floor(i, g.z + dz)) * 14, -1, 3);
  const speed = slide ? 11.6 + downhill + s.mods[2] * 0.88 + g.boost * 3.9 : 7.3;
  const accel = g.ground ? (slide ? 0.105 : 0.24) : 0.054;
  if (!anchored) {
    if (g.arms.carry > 0) {
      g.arms.carry -= dt;
      const drag = g.ground ? 0.93 : 0.994;
      const steer = Math.min(1, Math.hypot(dx, dz)) * (g.ground ? 0.14 : 0.028);
      g.vx = g.vx * drag * (1 - steer) + dx * speed * steer;
      g.vz = g.vz * drag * (1 - steer) + dz * speed * steer;
    } else {
      g.vx += (dx * speed - g.vx) * accel;
      g.vz += (dz * speed - g.vz) * accel;
    }
  }
  if (g.rollDirection) {
    // Finish the roll even if the player lifts their thumb halfway through.
    g.vz = g.rollDirection * clamp(g.vz * g.rollDirection, 9, 14.5);
    g.vx *= 0.55;
    g.buffer = 0;
  }
  if (input.jump && !g.wasJump && !g.rollDirection) g.buffer = hands ? 0.28 : 0.16;
  // After a fall, give a learner who keeps moving a hand at the lip.
  if (
    g.lesson &&
    g.falls &&
    g.ground &&
    Math.abs(dz) > 0.3 &&
    (22 - g.z) * dir > 1 &&
    (22 - g.z) * dir < 2.25
  )
    g.buffer = 0.16;
  // In VR a forward stroke near either lip commits enough momentum to clear the gap.
  const approach = Math.sign(
    travel || (g.buffer > 0 && Math.abs(Math.cos(g.yaw)) > 0.6 ? Math.cos(g.yaw) : 0),
  );
  const assist =
    hands &&
    !anchored &&
    (g.ground || g.coyote > 0) &&
    !g.rollDirection &&
    approach &&
    g.gaps.some((p) => {
      const lip = (p.z - g.z) * approach - p.size / 2;
      return lip >= -0.55 && lip < (g.buffer > 0 ? 3.6 : 1.35) && (g.x - centre(i, p.z)) * p.safe < 3.6;
    });
  if (assist) g.buffer = 0.16;
  g.wasJump = input.jump;
  if (g.ground || jumpRelease) g.coyote = hands ? 0.22 : 0.13;
  if (anchored) g.buffer = g.coyote = g.wall = 0;
  if (g.buffer > 0 && (g.coyote > 0 || g.wall > 0) && !tunnel) {
    if (g.coyote <= 0) {
      g.vx *= -1.1;
      g.vz *= -1.1;
      message(g, 'Wall bounce!', 0.7);
    }
    if (
      slide &&
      g.gaps.some((p) => Math.abs(g.x - centre(i, p.z)) < 2.55 && Math.abs(g.z - p.z) < p.size / 2 + 2.9)
    ) {
      g.boost = 1.35;
      g.sounds.push('spring');
      message(g, 'Perfect launch!', 0.85);
    }
    if (assist) {
      g.vz = approach * 12;
      g.arms.carry = 0.96;
      g.vx *= 0.45;
    }
    if (hands && !assist && Math.abs(travel) > 0.12) {
      g.vz = Math.sign(travel) * Math.max(Math.abs(g.vz), Math.min(7.3, Math.abs(travel) * 7.3));
      g.arms.carry = 0.55;
    }
    if (hands) {
      g.arms.last.fill(null);
      g.palmDelay = assist ? 0.92 : 0.34;
    }
    g.vy = assist ? 11 : hands ? 10.7 : slide ? 10.6 : 9.9;
    g.ground = false;
    g.coyote = g.buffer = g.wall = 0;
    g.sounds.push('jump');
  }
  g.coyote -= dt;
  g.buffer -= dt;
  g.wall -= dt;
  if (!anchored) g.vy -= 25 * dt;
  g.y += g.vy * dt;
  const prevX = g.x,
    prevZ = g.z;
  for (const axis of ['x', 'z'] as const) {
    const x = g.x + (axis === 'x' ? g.vx * dt : 0),
      z = g.z + (axis === 'z' ? g.vz * dt : 0);
    if (!solid(g, x, z, g.y, slide || tunnel || !!g.rollDirection)) {
      g.x = x;
      g.z = z;
    } else if (!g.ground) {
      if (hands && g.arms.carry > 0) {
        if (axis === 'x') g.vx = 0;
        else g.vz = 0;
      }
      const top = terrain(g, x, z);
      if (g.vy <= 0 && top - g.y < (hands ? 1.15 : 0.65) && top > g.y && !solid(g, x, z, top, slide)) {
        g.y = top;
        g.x = x;
        g.z = z;
      } else g.wall = 0.09;
    }
  }
  if (g.rollDirection) {
    g.roll = clamp(0.5 + ((g.z - g.rollGate) * g.rollDirection) / 6.5, 0, 1);
    if (g.roll >= 1) g.roll = g.rollDirection = 0;
  }
  if (g.z < -0.4 && g.y > 1.1) {
    g.y = 1.1;
    g.vy = Math.min(g.vy, 0);
  }
  if (hands) {
    const cap = floor(i, g.z) + (inGallery(g) ? 2.6 : 6.15);
    if (g.y > cap) {
      g.y = cap;
      g.vy = Math.min(0, g.vy);
    }
  }
  const base = terrain(g, g.x, g.z);
  // A failed landing must not snap the player up through the far wall.
  const missed = g.y < base - 0.56 && g.vy < 0;
  if (!g.ground && !missed && g.y <= base + 0.085 && g.vy < -4) g.sounds.push('land');
  g.ground = !missed && g.y <= base + 0.085 && g.vy <= 0;
  if (g.ground) {
    g.y = base;
    g.vy = 0;
    if (
      !tunnel &&
      g.gaps.every((p) => Math.abs(p.z - g.z) > p.size / 2 + 4) &&
      !g.rock.some((p) => dist(p, g) < p.r + 1)
    )
      g.last = { x: g.x, z: g.z };
    g.steps += Math.hypot(g.x - prevX, g.z - prevZ);
    if (g.steps > 2.35) {
      g.steps = 0;
      if (!slide && !g.rollDirection) g.sounds.push('step');
    }
  }
  if (missed || g.y < floor(i, g.z) - 1.8) {
    g.roll = g.rollDirection = 0;
    g.boost = 0;
    g.x = g.last.x;
    g.z = g.last.z;
    g.y = floor(i, g.z);
    g.vy = g.vx = g.vz = 0;
    letGo(g.arms);
    g.falls++;
    g.sounds.push('fall');
    message(g, 'Jump or go around');
  }
  if (!chase) {
    const room = inGallery(g);
    if (room && !room.found && dist(room, g) < 2.55) {
      room.found = true;
      if (g.waypoint === room.name) g.waypoint = '';
      g.cores++;
      g.bonus += 35 * multiplier(i);
      g.sounds.push('gem');
      message(
        g,
        room.name +
          ' core  +' +
          35 * multiplier(i) +
          (room.exit ? ' · Bypass open' : ready(g) ? ' · Alarm ready' : ''),
        2.5,
      );
    }
    if (
      room?.found &&
      room === g.rooms.at(-1) &&
      g.dungeonOpen &&
      !g.treasure &&
      (g.x - room.x) * room.dir > 36
    ) {
      g.treasure = true;
      g.bonus += 400 * multiplier(i);
      message(g, 'Dungeon cache · +' + 400 * multiplier(i) + ' cr', 3);
      g.sounds.push('gem');
    }
    if (input.mine && g.tool < 2 && g.hit <= 0 && !g.rollDirection && !inShop(g)) {
      if (g.swing <= 0) g.swing = 0.36;
      const j = input.strike?.node ?? nearest(g),
        k = input.strike?.tile ?? (j < 0 ? targetTile(g) : -1);
      const n = j >= 0 ? g.nodes[j] : g.tiles[k];
      if (n?.hp && (!g.lesson || (j >= 0 ? g.tool === 0 : g.lesson.scanned && g.tool === 1))) {
        const full = g.bag.length >= capacity(g, s),
          replace = full && n.kind > Math.min(...g.bag);
        if (j >= 0 && full && !replace) {
          message(g, 'Pack full · Visit shop', 0.5);
        } else {
          g.mined = j;
          g.chipped = k;
          g.hit = g.swingPeriod =
            (g.tool === 1 ? (k >= 0 ? 0.18 : 0.49) : 0.39) -
            (0.035 * Math.min(s.mods[0], 3) + 0.006 * Math.max(0, s.mods[0] - 3));
          if (!g.lesson && g.tool === 0 && s.pick === 3) g.hit = g.swingPeriod = g.hit / 2;
          g.swing = g.hit;
          g.face = Math.atan2(n.x - g.x, n.z - g.z);
          const strength =
            g.lesson || g.tool !== 0
              ? 1
              : s.pick === 3
                ? n.hp
                : s.pick === 2 || (s.pick === 1 && j >= 0)
                  ? 2
                  : 1;
          n.hp = Math.max(0, n.hp - strength);
          // A drill carries further than a pick. Noise draws a patrol but cannot grant sight.
          for (const w of g.walkers)
            if (
              !w.hunting &&
              w.rest <= 0 &&
              dist(w, g) < (g.tool === 1 ? 22 : 13) * (s.hush ? 0.5 : 1)
            ) {
              w.investigate = 3.6;
              w.lastX = g.x;
              w.lastZ = g.z;
            }
          g.sounds.push(g.tool === 1 ? 'drill' : 'hit');
          if (n.hp === 0) {
            if (j >= 0 && g.waypoint === l.ores[n.kind]) g.waypoint = '';
            if (k >= 0) g.sounds.push('crumble');
            const buried = g.tiles[k];
            if (buried?.relic) {
              g.rooms[buried.index].unearthed = true;
              g.finds++;
              g.findTime = 2.6;
              g.bonus += 100 * multiplier(i);
            }
            if (n.kind >= 0) {
              if (replace) g.bag.splice(g.bag.indexOf(Math.min(...g.bag)), 1);
              if (!full || replace) g.bag.push(n.kind);
              else g.bonus += 4 * multiplier(i);
              g.sounds.push('gem');
              message(
                g,
                (buried?.relic ? relics[i] + '  +' + 100 * multiplier(i) + ' cr · ' : '+ ') +
                  l.ores[n.kind] +
                  (full && !replace ? ' dust' : '') +
                  (ready(g) ? ' · Alarm ready' : ''),
                buried?.relic ? 3 : 1,
              );
              if (!g.lesson && !full && (g.bag.length === 2 || g.bag.length === l.need - 1)) {
                g.alert = 2.6;
                if (!room && g.z >= 3) summon(g);
                g.sounds.push('knock');
              }
            }
          }
        }
      }
    }
    if (!g.lesson && input.use && dist(g, g.bell) < 4) {
      if (ready(g)) alarm(g);
      else
        message(
          g,
          g.cores < coreQuota(i)
            ? 'Dig into the side tunnels for cores'
            : 'Mine ' + (l.need - g.bag.length) + ' more deposits',
          1,
        );
    }
    return;
  }
  g.chaseTime += dt;
  // A noisy haul attracts the Knocker. Skitter alternates sprints and pauses.
  const noise = i === 0 ? Math.max(0, g.bag.length - l.need) * 0.55 : 0;
  g.enemyX += clamp(g.x - g.enemyX, -dt * (6 + i), dt * (6 + i));
  const v =
    [8.8, 9.65, 10.75, 10.15, 10.9, 9, 9.65, 10.3, 10.6, 11.1][i] +
    noise +
    (i === 1 ? Math.sin(g.chaseTime * 3) * 1.7 : 0);
  g.enemy = Math.min(
    g.z + 22,
    g.enemy -
      (g.ice > 0 ? 0 : v) * dt * clamp(g.chaseTime / 2, 0.1, 1) * (1 - Math.min(0.3, 0.09 * g.tries)),
  );
  if (g.z < 2.7 && Math.abs(g.x) < 4.4) {
    g.phase = 'clear';
    g.banked = quote(g) + rushBonus(g);
    bank(g, s);
    const ms = Math.round(g.clock * 1000);
    g.record = !s.best[i] || ms < s.best[i];
    if (g.record) s.best[i] = ms;
    g.sounds.push('clear');
  } else if (g.enemy - g.z < 1.65 && Math.abs(g.enemyX - g.x) < 3) {
    g.phase = 'caught';
    g.sounds.push('caught');
  }
}

// Spread each shift across ten bands, rejecting obstructed or unsafe starts.
export function populate(g: Run, random: () => number) {
  const base = g.walkers[0];
  const walkers: Run['walkers'] = [];
  const span = (levels[g.i].depth - 17) / 10;
  for (let j = 0; j < 10; j++) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const z = 17 + (j + random()) * span,
        side = random() < 0.5 ? -1 : 1,
        x = centre(g.i, z) + side * (2 + random() * 7);
      if (
        solid(g, x, z, floor(g.i, z), false) ||
        terrain(g, x, z) < -5 ||
        sheltered(g, { x, z }) ||
        walkers.some((w) => dist(w, { x, z }) < 5)
      )
        continue;
      walkers.push({
        ...base,
        x,
        z,
        home: z,
        side,
        dir: random() < 0.5 ? -1 : 1,
        yaw: random() * Math.PI * 2,
        kind: j % 3,
        banished: false,
        frozen: 0,
        hunting: false,
        notice: 0,
        lost: 0,
        investigate: 0,
        rest: 0,
        search: 0,
        trail: [],
      });
      break;
    }
  }
  g.walkers = walkers;
}
export function danger(g: Run) {
  if (g.lesson || sheltered(g)) return 0;
  const closest = g.walkers.reduce(
    (d, w) => (w.banished || w.frozen ? d : Math.min(d, dist(g, w))),
    g.hunter ? hunterRange(g) : 15,
  );
  return clamp(1 - closest / 15, 0, 1);
}
export type Walker = Run['walkers'][number];
export const sheltered = (g: Run, p: Point = g) =>
  p.z <= 2.5 || g.refuges.some((r) => dist(r, p) <= 2.55);
export const pursuing = (g: Run) => g.walkers.find((w) => w.hunting);

// Sample between the eyes, so bends, support rocks, low beams and undug walls
// can all break sight. A pit is visible across but cannot be walked across.
export function sees(g: Run, w: Walker) {
  if (sheltered(g)) return false;
  const d = dist(w, g);
  if (d > (w.hunting ? 21 : 14)) return false;
  if (!w.hunting && d > 2 && (g.x - w.x) * Math.sin(w.yaw) + (g.z - w.z) * Math.cos(w.yaw) < 0.45 * d)
    return false;
  const eye = floor(g.i, w.z) + 2.2;
  for (let j = 0.36; j < d; j += 0.36) {
    const t = j / d,
      x = w.x + (g.x - w.x) * t,
      z = w.z + (g.z - w.z) * t;
    if (solid(g, x, z, eye + (g.y + 1.18 - eye) * t, false)) return false;
  }
  return true;
}

function patrol(g: Run, s: Save) {
  const safe = sheltered(g);
  for (const w of g.walkers) {
    if (w.banished) continue;
    if (w.frozen > 0) {
      w.frozen = Math.max(0, w.frozen - dt);
      w.hunting = false;
      continue;
    }
    if (g.lure > 0 && dist(g.lurePoint, w) < 24) {
      w.rest = 0.5;
      w.hunting = false;
      w.investigate = 0.5;
      w.lastX = g.lurePoint.x;
      w.lastZ = g.lurePoint.z;
    }
    w.investigate = Math.max(0, w.investigate - dt);
    w.search = Math.max(0, w.search - dt);
    w.rest = Math.max(0, w.rest - dt);
    const d = dist(g, w);
    const visible = !safe && w.rest === 0 && sees(g, w);
    if (visible) {
      if (!w.hunting) {
        g.sounds.push('spotted');
        w.notice = s.gentle ? 1.7 : 1.08;
        w.yaw = Math.atan2(g.x - w.x, g.z - w.z);
        w.hunting = true;
      }
      w.investigate = w.search = 0;
      w.lastX = g.x;
      w.lastZ = g.z;
      w.lost = 0;
    } else if (w.hunting) {
      w.lost += dt;
      if (safe || d > 21 || w.lost > 0.95) {
        w.hunting = false;
        w.rest = 2.4;
        if (!safe && d <= 21) w.search = 2.2;
        message(g, safe ? 'You’re safe' : w.kind ? 'Lost pursuit' : 'Warden lost you', 1.7);
      }
    }
    // A flash and a growl give a player time to react before the first stride.
    if (w.hunting && w.notice > 0) {
      w.notice -= dt;
      continue;
    }
    if (w.hunting && visible && d < 1.55 && Math.abs(g.y - floor(g.i, w.z)) < 1.95) {
      w.hunting = false;
      w.rest = 6;
      g.sounds.push('caught');
      if (w.kind === 0) {
        relocate(g, false);
        restock(g, s);
        g.slide = false;
        g.buffer = g.rollGate = g.wall = 0;
        message(g, 'Warden · Ore lost', 2.6);
        return true;
      }
      g.vy = 4;
      g.ground = false;
      message(g, 'Tagged · Haul safe', 1.8);
    }
    const seeking = w.investigate > 0 || w.search > 0;
    const back = w.trail.at(-1);
    const span = [5, 4, 5, 3.5, 5, 4, 5, 4, 3.5, 5][g.i];
    const turn = w.z < w.home - span - 1 || w.z > w.home + span;
    if (!w.hunting && !back && turn) w.dir = w.z < w.home ? 1 : -1;
    const tz = w.hunting || seeking ? w.lastZ : (back?.z ?? w.z + w.dir);
    const sweep = g.i === 1 || g.i === 3 ? 1.7 * Math.sin(w.stride * 0.4) : 0;
    const tx =
      w.hunting || seeking
        ? w.lastX
        : (back?.x ?? centre(g.i, tz) + (w.kind ? 7 : 1.3) * w.side + sweep);
    const len = Math.hypot(tx - w.x, tz - w.z);
    if (!w.hunting && !seeking && back && len < 0.08) {
      w.trail.pop();
      continue;
    }
    if (seeking && len < 0.65) {
      w.yaw += dt * 2.5;
      continue;
    }
    if (len < 0.01) continue;
    const speed = w.hunting
      ? s.gentle
        ? 4.7
        : 6.1 + (multiplier(g.i) - 1) * 0.34
      : seeking
        ? 2.85
        : back
          ? 3.4
          : 1.6 + 0.15 * (multiplier(g.i) - 1);
    const step = Math.min(speed * dt, len);
    const x = w.x + ((tx - w.x) * step) / len,
      z = w.z + ((tz - w.z) * step) / len;
    w.yaw = Math.atan2(tx - w.x, tz - w.z);
    if (sheltered(g, { x, z }) || solid(g, x, z, floor(g.i, z), false) || terrain(g, x, z) < -5) {
      // Never phase through a wall or into a refuge. Keep watching across
      // ravines until the player disappears or leaves the pursuit radius.
      if (!w.hunting && !seeking) {
        if (back) w.trail.pop();
        else w.dir *= -1;
      }
      continue;
    }
    // Remember the route through a player-dug tunnel, then walk it back to the patrol.
    if ((w.hunting || seeking) && (!back || dist(w, back) > 0.33)) {
      // Remove loops when the player doubles back.
      const loop = w.trail.findIndex((p) => dist(p, w) < 0.3);
      if (loop >= 0) w.trail.length = loop;
      w.trail.push({ x: w.x, z: w.z });
    }
    w.x = x;
    w.z = z;
    const foot = Math.floor(w.stride / Math.PI);
    w.stride += step * 2.25;
    if (d < 11 && Math.floor(w.stride / Math.PI) !== foot) g.sounds.push('stomp');
  }
}
