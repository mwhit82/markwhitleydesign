import * as T from 'three';
import { centre, floor, solid, type Run } from '@/lib/mine/simulation';

// Keep the hand-drawn silhouette, including the two detached hands. Only
// deform the black eye vertices during a blink, never the worried mouth.
export function companion(buddy: T.Mesh, body: T.Group, root: T.Group, glow: T.Texture) {
  const geometry = (buddy.geometry = buddy.geometry.clone());
  const p = geometry.getAttribute('position'),
    color = geometry.getAttribute('color');
  const eyes: number[] = [],
    hands: number[] = [];
  for (let j = 0; j < p.count; j++) {
    if (p.getY(j) > 0 && color.getX(j) < 0.15 && p.getZ(j) > 0.14) eyes.push(j);
    if (Math.abs(p.getX(j)) > 0.47) hands.push(j);
  }
  const base = p.clone();
  const shade = new T.Mesh(
    new T.PlaneGeometry(2.8, 1.55),
    new T.MeshBasicMaterial({ color: 0x090300, transparent: true, map: glow, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  root.add(shade);
  const track = new T.Vector3(),
    anchor = new T.Vector3(),
    turn = new T.Quaternion(),
    back = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
  let mounted = 0,
    prev = 0,
    cheer = 0,
    initialized = false,
    beat = 0;
  return function follow(g: Run, dt: number, reduced: boolean, transfer: number, tuck: number) {
    const t = g.time,
      speed = Math.min(1, Math.hypot(g.vx, g.vz) / 7);
    const fork = g.rooms.find(
      (r) =>
        !r.found &&
        (!g.waypoint || g.waypoint === r.name) &&
        Math.abs(g.z - r.z) < 8 &&
        Math.abs(g.x - r.origin) < 7,
    );
    const dx = fork ? fork.dir * 2.55 : 1.78 * Math.cos(g.yaw) - 0.65 * Math.sin(g.yaw);
    const dz = fork
      ? T.MathUtils.clamp(fork.z - g.z, -1.4, 1.4)
      : -1.78 * Math.sin(g.yaw) - 0.65 * Math.cos(g.yaw);
    const x = g.x + dx,
      z = g.z + dz;
    const ride =
      g.phase !== 'dig' ||
      g.alert > 0 ||
      !g.ground ||
      !!g.rollDirection ||
      transfer > 0 ||
      g.gates.some((v) => Math.abs(v - g.z) < 5.5) ||
      g.gaps.some((v) => Math.abs(v.z - g.z) < 6) ||
      (Math.abs(g.x - centre(g.i, g.z)) > 8 &&
        !g.rooms.some((r) => r.found && Math.abs(g.x - r.x) < 3.5)) ||
      solid(g, x, z, floor(g.i, z), false);
    mounted = T.MathUtils.clamp(mounted + (ride ? 1 : -1) * dt * 3.25, 0, 1);
    const blend = T.MathUtils.smootherstep(mounted, 0, 1);
    const treasure = g.bag.length + g.cores;
    if (treasure > prev) cheer = 0.8;
    prev = treasure;
    cheer = Math.max(0, cheer - dt);
    beat += dt * (speed * 4.2 + 2.8 + (fork || cheer ? 2 : 0));
    const hop = reduced ? 0 : Math.abs(Math.sin(beat));
    const height = hop * (0.14 + speed * 0.41 + cheer * 0.79 + (fork ? 0.27 : 0));
    const stretch = reduced ? 0 : 0.13 * (2 * hop - 1);

    track.lerp(anchor.set(x, floor(g.i, z) + 0.5, -z), initialized ? 1 - Math.exp(-dt * 11) : 1);
    initialized = true;
    body.localToWorld(anchor.set(0, 1.4 - 0.23 * tuck, -0.78 - 0.31 * tuck));
    buddy.position.copy(track).lerp(anchor, blend);
    buddy.position.y += height * (1 - blend) + (reduced ? 0 : 0.75 * Math.sin(blend * Math.PI));
    buddy.rotation.set(
      -0.23,
      -g.yaw + (fork ? -0.36 * fork.dir : 0.21 * Math.sin(t * 2)),
      reduced ? 0 : Math.cos(beat) * 0.11,
    );
    body.getWorldQuaternion(turn);
    buddy.quaternion.slerp(turn.multiply(back), blend);
    const shake = !reduced && g.alert > 0 ? 0.16 * Math.sin(t * 25) : 0;
    buddy.scale
      .set(1.65 - stretch - 0.51 * blend, 1.64 + stretch - 0.52 * blend + shake, 1.52 - 0.54 * blend)
      .multiplyScalar((1 - transfer) * (1 - 0.45 * tuck));
    shade.visible = blend < 0.85 && transfer < 0.8;
    shade.material.opacity = (1 - blend) * (0.92 - 0.44 * height);
    shade.position.set(track.x, floor(g.i, -track.z) + 0.07, track.z);
    const blink = reduced ? 1 : Math.min(1, Math.abs((t % 3.8) - 3.4) * 10 + 0.04);
    for (const j of eyes) p.setY(j, 0.079 + (base.getY(j) - 0.079) * blink);
    for (const j of hands)
      p.setY(j, base.getY(j) + (reduced ? 0 : Math.cos(beat) * (0.045 + 0.2 * cheer)));
    p.needsUpdate = true;
  };
}
