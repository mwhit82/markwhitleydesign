// Mine coordinates: metres relative to the feet, positive Z into the mine.
type Vec = { x: number; y: number; z: number };
export type Palm = Vec & { grip: boolean };
export type Palms = [Palm | null, Palm | null];
export type Surface = 'floor' | 'wall' | 'rock' | 'seam';
export type Contact = Vec & { surface: Surface };
type Hold = { anchor: Contact; offset: Vec };
const zero = () => ({ x: 0, y: 0, z: 0 });
export function arms() {
  return {
    holds: [null, null] as [Hold | null, Hold | null],
    last: [null, null] as Palms,
    speed: zero(),
    carry: 0,
  };
}
type Arms = ReturnType<typeof arms>;
const difference = (a: Vec, b: Vec) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const length = (p: Vec) => Math.hypot(p.x, p.y, p.z);
const maxSpeed = (v: number, limit: number) => Math.min(limit, Math.max(-limit, v));

export function letGo(state: Arms) {
  state.holds.fill(null);
  state.last.fill(null);
  state.speed = zero();
  state.carry = 0;
}

// Trace from the shoulder so a quick reach cannot hook the back of a wall.
export function trace(body: Vec, palm: Vec, probe: (p: Vec) => Surface | null): Contact | null {
  const sample = (t: number) => ({
    x: body.x + palm.x * t,
    y: body.y + 1.12 + (palm.y - 1.12) * t,
    z: body.z + palm.z * t,
  });
  const steps = Math.ceil(Math.hypot(palm.x, palm.y - 1.12, palm.z) / 0.12);
  for (let j = 1; j <= steps; j++) {
    let hi = j / steps,
      lo = (j - 1) / steps;
    const surface = probe(sample(hi));
    if (!surface) continue;
    for (let k = 0; k < 5; k++) {
      const mid = (lo + hi) / 2;
      if (probe(sample(mid))) hi = mid;
      else lo = mid;
    }
    return { ...sample(hi), surface };
  }
  return null;
}

type Body = Vec & { vx: number; vy: number; vz: number; ground: boolean; arms: Arms };
// Resolve both constraints together. Averaging avoids doubling the launch impulse
// or moving the player when the second hand takes over a stationary grip.
export function pull(body: Body, palms: Palms, probe: (p: Vec) => Surface | null, dt: number) {
  const state = body.arms,
    delta = zero();
  let count = 0,
    released = false,
    lost = false;
  // An open palm can push off on first impact. Measure only controller travel,
  // so falling onto a resting hand or brushing the wall never adds energy.
  const hit = zero();
  let impacts = 0;
  for (const i of [0, 1] as const) {
    const p = palms[i],
      hold = state.holds[i],
      last = state.last[i];
    state.last[i] = p;
    if (p && last && !p.grip && !last.grip && !hold && state.carry <= 0) {
      const motion = difference(last, p);
      const distance = length(motion);
      if (distance > dt * 1.35 && distance < 0.24) {
        const point = { x: body.x + p.x, y: body.y + p.y, z: body.z + p.z };
        if (probe(point) && !probe({ x: body.x + last.x, y: body.y + last.y, z: body.z + last.z })) {
          hit.x += motion.x / dt;
          hit.y += motion.y / dt;
          hit.z += motion.z / dt;
          impacts++;
        }
      }
    }
    if (!p?.grip) {
      if (hold) {
        if (p) released = true;
        else lost = true;
      }
      state.holds[i] = null;
      continue;
    }
    const world = { x: body.x + p.x, y: body.y + p.y, z: body.z + p.z };
    if (!hold) {
      const anchor = trace(body, p, probe);
      if (!anchor) continue;
      state.holds[i] = { anchor, offset: difference(world, anchor) };
    }
    const h = state.holds[i]!;
    const error = difference(h.offset, difference(world, h.anchor));
    // A tracking discontinuity or mined-away block must never catapult the player.
    if (length(error) > 0.52 || probe(h.anchor) !== h.anchor.surface) {
      state.holds[i] = null;
      lost = true;
      continue;
    }
    delta.x += error.x;
    delta.y += error.y;
    delta.z += error.z;
    count++;
  }
  if (count) {
    state.carry = 0;
    const scale = Math.min(1 / (count * dt), 6 / Math.max(0.001, length(delta)));
    for (const k of ['x', 'y', 'z'] as const) {
      delta[k] *= scale;
      state.speed[k] += (delta[k] - state.speed[k]) * 0.4;
    }
    body.vx = delta.x;
    body.vy = delta.y;
    body.vz = delta.z;
    return true;
  }
  if (impacts && !released && !lost) {
    const speed = Math.min(1.65 / impacts, 7.5 / length(hit));
    body.vx = hit.x * speed;
    body.vz = hit.z * speed;
    body.vy = Math.max(0, hit.y * speed);
    if (body.vy > 0) body.ground = false;
    state.carry = 0.42;
  }
  if (released && !lost) {
    const { x, y, z } = state.speed;
    const horizontal = Math.hypot(x, z);
    const gain = horizontal > 0.45 ? Math.min(2.5, 10 / horizontal) : 0;
    body.vx = x * gain;
    body.vz = z * gain;
    body.vy = y > 0.65 ? maxSpeed(y * 2.8, 10.5) : Math.min(0, y);
    if (body.vy > 0) body.ground = false;
    if (gain || body.vy > 0) state.carry = 0.85;
  }
  if (lost) {
    body.vx = body.vy = body.vz = 0;
    state.carry = 0;
  }
  state.speed = zero();
  return false;
}
