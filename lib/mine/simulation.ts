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
];
export const upgrades = ['Power gloves', 'Ore pack', 'Slide wax'];
export type Quality = 'Auto' | 'High' | 'Performance';
export type Save = {
  version: 1;
  unlocked: number;
  cash: number;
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
  return {
    version: 1,
    unlocked: num(s.unlocked, 2),
    cash: num(s.cash, 9999999),
    mods: levels.map((_, i) => num(s.mods?.[i], 3)),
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
}
export const cost = (tier: number) => 60 * (tier + 1);
export function buy(s: Save, i: number) {
  const price = cost(s.mods[i]);
  if (s.mods[i] < 3 && s.cash >= price) {
    s.mods[i]++;
    s.cash -= price;
    return true;
  }
  return false;
}
export type Point = { x: number; z: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const centre = (i: number, z: number) =>
  [4, 8, 10][i] * Math.sin(Math.max(0, z - 12) / [17, 19, 22][i]);
export const floor = (i: number, z: number) =>
  Math.max(0, z - 6) * (0.075 + 0.018 * i) + 1.5 * Math.sin(Math.max(0, z - 6) / 12);
export const vault = (i: number) => levels[i].depth - 19;
export const side = (i: number) => (i === 1 ? -1 : 1);
export const width = (i: number, z: number) => 7.5 + 1.75 * Math.cos(z / 7 + i) + (i === 1 ? 2 : 0);
const depositZ = (l: (typeof levels)[number], j: number) =>
  Math.round(7 + ((l.depth - 17) * j) / (l.need + 2));
export const coreQuota = (i: number) => (i === 2 ? 3 : 2);
export const sites = levels.map((l, i) =>
  [
    ['Foundry', 'Pump house', 'Railhead'],
    ['Grotto', 'Ice shelf', 'Blue lake', 'Prism'],
    ['Caldera', 'Kiln', 'Fault', 'Crater', 'Ash pit'],
  ][i].map((name, index) => {
    const z = depositZ(l, index * 2 + 1),
      dir = index % 2 ? -1 : 1,
      origin = centre(i, z);
    const rows = 3 + i + (index % 2);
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
export function bounds(i: number, z: number) {
  const c = centre(i, z),
    w = width(i, z),
    d = Math.abs(z - vault(i));
  const extra = d < 7 ? 11 - Math.max(0, d - 4) * 3.66 : 0;
  const room = sites[i].find((r) => Math.abs(r.z - z) <= 5);
  const edges = [c - w - (side(i) < 0 ? extra : 0), c + w + (side(i) > 0 ? extra : 0)];
  if (room) edges[room.dir === 1 ? 1 : 0] = room.x + room.dir * 4;
  const passage = sites[i].find((r) => r.exit && Math.abs(z - r.exit) <= 3.5);
  if (passage) edges[passage.dir === 1 ? 1 : 0] = passage.x + passage.dir * 4;
  return edges;
}
export function layout(i: number) {
  const l = levels[i],
    rock: { x: number; z: number; r: number; h: number }[] = [],
    gaps: { z: number; size: number; safe: number }[] = [],
    gates: number[] = [];
  const nodes = Array.from({ length: l.need + 3 }, (_, j) => {
    const z = depositZ(l, j);
    const x = centre(i, z) + (j === 0 ? -1.65 : (j % 2 ? 1 : -1) * (2.8 + (j % 3)));
    const kind = j % 3 === 1 || j === l.need + 2 ? 1 : 0;
    return { x, z, kind, hp: 3 + kind, full: 3 + kind };
  });
  nodes.push({ z: vault(i), x: centre(i, vault(i)) + side(i) * 14, kind: 2, hp: 5, full: 5 });
  for (let j = 1; j < l.need + 3; j++) {
    const z = Math.floor((nodes[j - 1].z + nodes[j].z) / 2);
    if (j % 4 === 2) gaps.push({ z, size: 3 + i * 0.62, safe: (j + i) % 3 === 0 ? -1 : 1 });
    else if (j % 4 === 3) gates.push(z);
    else
      rock.push({
        z,
        x: centre(i, z) + (j % 4 === 0 ? -1 : 1) * 2.25,
        r: 1.68,
        h: j % 4 === 0 ? 1.95 : 5.65,
      });
  }
  const rooms = sites[i].map((r) => ({ ...r, found: false }));
  const tiles = rooms.flatMap((r, index) =>
    Array.from({ length: r.rows * 3 }, (_, j) => {
      const row = Math.floor(j / 3),
        lane = (j % 3) - 1;
      // A rich seam meanders through each wall. Softer shale is a faster way through.
      const rich = (row + index) % 3 === lane + 1;
      const treasure = row === r.rows - 2 && lane === (index % 2 === 0 ? 1 : -1);
      const kind = treasure ? 2 : rich ? 1 : lane === 0 || (row + index + lane) % 2 === 0 ? 0 : -1;
      const full = kind + 3;
      return {
        x: r.origin + r.dir * (12 + row * 2.8),
        z: r.z + lane * 2.8,
        kind,
        hp: full,
        full,
        index,
      };
    }),
  );
  return { rooms, tiles, nodes, gaps, rock, gates, bell: { x: centre(i, l.depth), z: l.depth } };
}
export type Input = {
  forward: number;
  right: number;
  jump: boolean;
  slide: boolean;
  mine: boolean;
  use: boolean;
};
export const idle: Input = { forward: 0, right: 0, slide: false, jump: false, mine: false, use: false };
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
  | 'spring';
export type Phase = 'dig' | 'chase' | 'caught' | 'clear';
export const dt = 1 / 60;
export function start(i: number) {
  return {
    i,
    ...layout(i),
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.38,
    face: 0,
    phase: 'dig' as Phase,
    time: 0,
    clock: 0,
    bag: [] as number[],
    banked: 0,
    ground: true,
    slide: false,
    roll: 0,
    rollDirection: 0,
    rollGate: 0,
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
}
export type Run = ReturnType<typeof start>;
export const capacity = (g: Run, s: Save) => levels[g.i].need + 1 + s.mods[1];
export const value = (g: Run) =>
  g.bonus + g.bag.reduce((sum, k) => sum + [12, 23, 80][k] * (g.i + 1), 0);
export const nearest = (g: Run) => g.nodes.findIndex((n) => n.hp > 0 && dist(n, g) < 2.9);
export const timeString = (t: number) =>
  Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export const ready = (g: Run) => g.cores >= coreQuota(g.i) && g.bag.length >= levels[g.i].need;
export const inGallery = (g: Run) =>
  g.rooms.find((r) => Math.abs(g.z - r.z) <= 5 && (g.x - r.origin) * r.dir > 6);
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
export function objective(g: Run) {
  if (g.phase === 'chase') return { x: 0, z: 0, label: 'Lift' };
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
  if (inside)
    return inside.found || (pin && pin !== inside)
      ? { x: inside.origin, z: inside.z, label: 'Main shaft' }
      : { ...inside, label: 'Core' };
  if (pin) return entrance(pin);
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
  g.phase = 'chase';
  g.yaw = Math.PI;
  g.pitch = 0.36;
  g.face = Math.PI;
  g.roll = g.rollDirection = 0;
  g.enemyX = g.bell.x;
  g.enemy = g.bell.z + 14;
  g.chaseTime = 0;
  g.vz = g.vx = g.vy = 0;
  g.sounds.push('wake');
  message(g, 'RUN!  Get back to the lift', 2.4);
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
  const passage = passageAt(g, x, z);
  if (passage) return !passage.found && z < passage.z + 5.15;
  const [a, b] = bounds(g.i, z);
  return (
    x < a + 0.48 ||
    x > b - 0.48 ||
    g.rooms.some(
      (r) => Math.abs(z - r.z) > 3.75 && Math.abs(z - r.z) <= 5 && (x - r.origin) * r.dir > 9.4,
    ) ||
    g.tiles.some((n) => n.hp > 0 && Math.abs(x - n.x) < 1.78 && Math.abs(z - n.z) < 1.78) ||
    z < -2 ||
    z > g.bell.z + 3 ||
    g.rock.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.41 && y < floor(g.i, p.z) + p.h - 0.12) ||
    g.gates.some(
      (d) =>
        Math.abs(d - z) < 1.12 &&
        Math.abs(x - centre(g.i, d)) < 4.3 &&
        (!slide || y > floor(g.i, z) + 0.32),
    )
  );
}
function terrain(g: Run, x: number, z: number) {
  if (passageAt(g, x, z)) return floor(g.i, z);
  for (const gap of g.gaps) {
    const lip = Math.abs(z - gap.z) - gap.size / 2;
    if (lip < 0 && (x - centre(g.i, z)) * gap.safe < 3.6) return -12;
    if (lip >= 0 && lip <= 2 && Math.abs(x - centre(g.i, gap.z)) < 2.5)
      return floor(g.i, z) + 0.4 - lip * 0.2;
  }
  for (const p of g.rock) if (Math.hypot(p.x - x, p.z - z) < p.r + 0.41) return floor(g.i, p.z) + p.h;
  return floor(g.i, z);
}
export function tick(g: Run, s: Save, input: Input) {
  if (g.phase === 'clear' || g.phase === 'caught') return;
  const i = g.i,
    l = levels[i],
    chase = g.phase === 'chase';
  if (!chase && Math.floor(g.time / 4) !== Math.floor((g.time + dt) / 4)) g.sounds.push('wind');
  g.boost = Math.max(0, g.boost - dt);
  g.time += dt;
  g.clock += dt;
  g.hit = Math.max(0, g.hit - dt);
  g.ttl -= dt;
  g.alert -= dt;
  const tunnel = g.gates.some((d) => Math.abs(d - g.z) < 1.16 && Math.abs(g.x - centre(i, d)) < 4.32);
  const slide = input.slide && !(input.mine && !chase);
  if (slide && !g.slide) g.sounds.push('slide');
  g.slide = slide;
  const norm = Math.max(1, Math.hypot(input.forward, input.right));
  const dx = (input.forward * Math.sin(g.yaw) + input.right * Math.cos(g.yaw)) / norm;
  const dz = (input.forward * Math.cos(g.yaw) - input.right * Math.sin(g.yaw)) / norm;
  // Start the tuck just before the beam. Tie rotation to travel, so both
  // walking and fast board approaches put the shoulders under its centre.
  const dir = Math.sign(dz);
  if (!g.rollDirection && dir && g.ground && !input.jump) {
    const gate = g.gates.find(
      (z) => (z - g.z) * dir > 0 && (z - g.z) * dir < 3.25 && Math.abs(g.x - centre(i, z)) < 4.26,
    );
    if (gate !== undefined) {
      g.rollDirection = dir;
      g.rollGate = gate;
      g.sounds.push('roll');
    }
  }
  if (g.rollDirection) g.face = g.rollDirection === 1 ? 0 : Math.PI;
  else if (dx || dz) g.face = Math.atan2(dx, dz);
  const downhill = clamp((floor(i, g.z) - floor(i, g.z + dz)) * 14, -1, 3);
  const speed = slide ? 11.6 + downhill + s.mods[2] * 0.88 + g.boost * 3.9 : 7.3;
  const accel = g.ground ? (slide ? 0.105 : 0.24) : 0.054;
  g.vx += (dx * speed - g.vx) * accel;
  g.vz += (dz * speed - g.vz) * accel;
  if (g.rollDirection) {
    // Finish the roll even if the player lifts their thumb halfway through.
    g.vz = g.rollDirection * clamp(g.vz * g.rollDirection, 9, 14.5);
    g.vx *= 0.55;
    g.buffer = 0;
  }
  if (input.jump && !g.wasJump && !g.rollDirection) g.buffer = 0.16;
  g.wasJump = input.jump;
  if (g.ground) g.coyote = 0.13;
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
    g.vy = slide ? 10.6 : 9.9;
    g.ground = false;
    g.coyote = g.buffer = g.wall = 0;
    g.sounds.push('jump');
  }
  g.coyote -= dt;
  g.buffer -= dt;
  g.wall -= dt;
  g.vy -= 25 * dt;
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
      const top = terrain(g, x, z);
      if (g.vy <= 0 && top - g.y < 0.65 && top > g.y && !solid(g, x, z, top, slide)) {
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
    g.falls++;
    g.sounds.push('fall');
    message(g, 'Jump the gap or take the side path');
  }
  if (!chase) {
    const room = inGallery(g);
    if (room && !room.found && dist(room, g) < 2.55) {
      room.found = true;
      if (g.waypoint === room.name) g.waypoint = '';
      g.cores++;
      g.bonus += 35 * (i + 1);
      g.sounds.push('gem');
      message(
        g,
        room.name +
          ' core  +' +
          35 * (i + 1) +
          (room.exit
            ? '   /   Bypass open'
            : ready(g)
              ? '   /   Alarm ready'
              : '   /   Back to the shaft'),
        2.5,
      );
    }
    if (input.mine && g.hit <= 0 && !g.rollDirection) {
      const j = nearest(g),
        k = j < 0 ? targetTile(g) : -1;
      const n = j >= 0 ? g.nodes[j] : g.tiles[k];
      if (n) {
        const full = g.bag.length >= capacity(g, s),
          replace = full && n.kind > Math.min(...g.bag);
        if (j >= 0 && full && !replace) {
          message(g, ready(g) ? 'Pack full. Find the alarm.' : 'Pack full. Dig for cores.', 0.5);
        } else {
          g.mined = j;
          g.chipped = k;
          g.hit = 0.39 - 0.06 * s.mods[0];
          g.face = Math.atan2(n.x - g.x, n.z - g.z);
          n.hp--;
          g.sounds.push('hit');
          if (n.hp === 0) {
            if (k >= 0) g.sounds.push('crumble');
            if (n.kind >= 0) {
              if (replace) g.bag.splice(g.bag.indexOf(Math.min(...g.bag)), 1);
              if (!full || replace) g.bag.push(n.kind);
              else g.bonus += 4 * (i + 1);
              g.sounds.push('gem');
              message(
                g,
                '+ ' +
                  l.ores[n.kind] +
                  (full && !replace ? ' dust' : '') +
                  (ready(g) ? '   /   Alarm ready' : ''),
                1,
              );
              if (!full && (g.bag.length === 2 || g.bag.length === l.need - 1)) {
                g.alert = 2.6;
                g.sounds.push('knock');
              }
            }
          }
        }
      }
    }
    if (input.use && dist(g, g.bell) < 4) {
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
  const v = [8.8, 9.65, 10.75][i] + noise + (i === 1 ? Math.sin(g.chaseTime * 3) * 1.7 : 0);
  g.enemy = Math.min(
    g.z + 22,
    g.enemy - v * dt * clamp(g.chaseTime / 2, 0.1, 1) * (1 - Math.min(0.3, 0.09 * g.tries)),
  );
  if (g.z < 2.7 && Math.abs(g.x) < 4.4) {
    g.phase = 'clear';
    g.banked = value(g);
    s.cash += g.banked;
    s.unlocked = Math.max(s.unlocked, Math.min(2, i + 1));
    s.charted = Array.from(
      new Set([...s.charted, ...g.rooms.filter((r) => r.found).map((r) => r.name)]),
    );
    s.book = Array.from(new Set([...s.book, ...g.bag.map((k) => l.ores[k])]));
    const ms = Math.round(g.clock * 1000);
    g.record = !s.best[i] || ms < s.best[i];
    if (g.record) s.best[i] = ms;
    g.sounds.push('clear');
  } else if (g.enemy - g.z < 1.65 && Math.abs(g.enemyX - g.x) < 3) {
    g.phase = 'caught';
    g.sounds.push('caught');
  }
}
