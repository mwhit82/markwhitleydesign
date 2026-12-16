import { MathUtils, Vector3 } from "three";
import { replayPose, type Replay } from "../rally-core/replay";

const shotLength = 2.85;

// Fixed roadside camera stations. Pan from one position through the pass.
// Choose the outside of each bend from the recorded path.
export class ReplayDirector {
  private shot = -1;
  private aerial = false;
  private bearing = 0;
  private clearance?: (x: number, z: number) => number;
  private station = new Vector3();
  private apex = new Vector3();
  private accents: number[] = [];
  best = 0;
  private sequence: number[] = [];
  moment(index: number) {
    return this.sequence[index % this.sequence.length] ?? this.best;
  }
  private low = new Set<number>();
  private floor?: (x: number, z: number) => number;

  prepare(
    run: Replay,
    floor: (x: number, z: number) => number,
    clearance?: (x: number, z: number) => number,
    obstacles: readonly { x: number; z: number; radius: number }[] = [],
    submerged?: (x: number, z: number) => boolean,
  ) {
    this.clearance = clearance;
    this.shot = -1;
    this.accents = [];
    this.floor = floor;
    this.low.clear();
    const candidates: { t: number; score: number }[] = [];
    // Index expanded obstacle bounds once per viewing, then visit only
    // candidates in the current camera sample's cell.
    const grid = new Map<number, (typeof obstacles)[number][]>();
    const key = (x: number, z: number) => x * 65536 + z;
    for (const o of obstacles) {
      const r = 12 + o.radius;
      for (
        let x = Math.floor((o.x - r) / 32);
        x <= Math.floor((o.x + r) / 32);
        x++
      )
        for (
          let z = Math.floor((o.z - r) / 32);
          z <= Math.floor((o.z + r) / 32);
          z++
        ) {
          const id = key(x, z);
          const bucket = grid.get(id);
          if (bucket) bucket.push(o);
          else grid.set(id, [o]);
        }
    }
    const empty: typeof obstacles = [];
    let inWater = false;
    let peak = 0;
    const impacts: { t: number; score: number }[] = [];
    this.best = run.time * 0.55;
    // Measure sideways travel against the body heading. Rank sustained
    // slides and jumps once, without modifying the recorded trajectory.
    for (let i = 1; i < run.samples.length; i++) {
      const [t, x, z, yaw, h] = run.samples[i],
        [t0, x0, z0] = run.samples[i - 1];
      if (t - t0 < 0.005 || t - t0 > 1) continue;
      const slip =
        Math.abs((x - x0) * Math.cos(yaw) - (z - z0) * Math.sin(yaw)) /
        Math.max(0.05, t - t0);
      const air = h === undefined ? 0 : Math.max(0, h - floor(x, z));
      // Measure closest approach along the sample segment, not just its ends.
      const dx = x - x0,
        dz = z - z0,
        length = dx * dx + dz * dz;
      let pass = 0;
      if (length > 0.25 && air < 0.5)
        for (const o of grid.get(key(Math.floor(x / 32), Math.floor(z / 32))) ??
          empty) {
          if (
            Math.abs(o.x - x) > 12 + o.radius ||
            Math.abs(o.z - z) > 12 + o.radius
          )
            continue;
          const u = MathUtils.clamp(
            ((o.x - x0) * dx + (o.z - z0) * dz) / length,
            0,
            1,
          );
          const margin =
            Math.hypot(x0 + dx * u - o.x, z0 + dz * u - o.z) - o.radius - 1;
          if (margin > 0 && margin < 1.6)
            pass = Math.max(
              pass,
              (1 - margin / 1.6) *
                Math.min(
                  12,
                  (Math.sqrt(length) / Math.max(0.05, t - t0)) * 0.48,
                ),
            );
        }
      const score = Math.max(slip, air * 7, pass);
      if (score > 4) candidates.push({ t, score });
      // Only actual airtime and fast front-tyre water entries change
      // playback speed. Slides and near misses still get highlight cuts.
      const speed = Math.sqrt(length) / (t - t0);
      if (air > 0.58) impacts.push({ t, score: 2 + air });
      if (submerged && speed > 11 && air < 0.24) {
        const fx = Math.sin(yaw),
          fz = Math.cos(yaw);
        const tx = x + fx * 1.33,
          tz = z + fz * 1.33;
        const wet =
          submerged(tx + 0.94 * fz, tz - 0.94 * fx) ||
          submerged(tx - 0.94 * fz, tz + 0.94 * fx);
        if (wet && !inWater) {
          impacts.push({
            t: t + 0.13,
            score: Math.min(2, Math.round(speed) / 17),
          });
          this.low.add(Math.floor(t / shotLength));
        }
        inWater = wet;
      } else inWater = false;
      const turn =
        Math.abs(Math.sin(yaw - run.samples[i - 1][3])) /
        Math.max(0.05, t - t0);
      if (air > 0.52 || turn > 2.1 || slip > 8 || pass > 5)
        this.low.add(Math.floor(t / shotLength));
      if (score > peak) {
        peak = score;
        this.best = t;
      }
    }
    // Reserve at least six seconds of full-speed driving between accents.
    for (const hit of impacts.sort((a, b) => b.score - a.score)) {
      if (hit.t < 0.45 || hit.t > run.time - 0.45) continue;
      if (this.accents.every((t) => Math.abs(t - hit.t) > 7))
        this.accents.push(hit.t);
      if (
        this.accents.length >=
        Math.min(3, Math.max(1, Math.floor(run.time / 10)))
      )
        break;
    }
    this.sequence = [this.best];
    for (const event of candidates.sort((a, b) => b.score - a.score)) {
      if (this.sequence.every((time) => Math.abs(event.t - time) > 3.5))
        this.sequence.push(event.t);
      if (this.sequence.length === 4) break;
    }
  }

  rate(t: number, end: number) {
    if (t <= 0 || t >= end) return 1;
    let distance = Infinity;
    for (const time of this.accents)
      distance = Math.min(distance, Math.abs(t - time));
    return 0.58 + 0.42 * MathUtils.smoothstep(distance, 0.24, 0.41);
  }

  frame(run: Replay, t: number, target: Vector3, aspect: number) {
    const shot = Math.floor(t / shotLength);
    if (shot !== this.shot) {
      this.shot = shot;
      const middle =
        (shotLength * shot + Math.min(run.time, shotLength * (shot + 1))) / 2;
      const a = replayPose(run, Math.max(0, middle - 0.6))!;
      const b = replayPose(run, Math.min(run.time, middle + 0.6))!;
      const m = replayPose(run, middle)!;
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      const side = Math.sin(b.angle - a.angle) > 0 ? -1 : 1;
      this.aerial =
        !!run.selection &&
        (shot === 0 || (shot % 4 === 3 && !this.low.has(shot)));
      this.bearing = angle;
      this.apex.set(m.x, m.y ?? 0, m.z);
      this.station
        .set(
          side * 23 * Math.cos(angle) +
            (shot % 3 === 2 ? 13 * Math.sin(angle) : 0),
          shot % 3 === 2 ? 30 : shot % 2 ? 22 : 16,
          -side * 23 * Math.sin(angle) +
            (shot % 3 === 2 ? 13 * Math.cos(angle) : 0),
        )
        .add(this.apex);
      // Compare both banks once per cut. Do not jerk the camera upwards
      // every time a branch crosses the line of sight.
      if (this.clearance && !this.aerial) {
        const dx = this.station.x - m.x,
          dz = this.station.z - m.z;
        const score = (sign: number) => {
          let top = 0;
          for (let i = 2; i <= 10; i++) {
            const u = i / 10;
            const h = this.clearance!(m.x + sign * dx * u, m.z + sign * dz * u);
            top = Math.max(top, (h - this.apex.y + 0.7) / u);
          }
          return top;
        };
        const first = score(1),
          opposite = score(-1);
        if (first > 9 && opposite + 3 < first) {
          this.station.x = m.x - dx;
          this.station.z = m.z - dz;
        }
        if (
          run.selection &&
          Math.min(first, opposite) > (this.low.has(shot) ? 8 : 15)
        )
          this.aerial = true;
      }
    }
    // Keep the sight line above roadside trees on steep uphill approaches.
    const position = this.station.clone();
    const close = this.low.has(shot);
    if (this.aerial) {
      const s = run.selection;
      const [azimuth, altitude] =
        s.region === "scotland"
          ? [-1.08, 38]
          : s.region === "japan"
            ? [0.55, 28]
            : s.region === "namibia"
              ? [-0.66, 31]
              : s.stage === "mountain"
                ? [1.22, 29]
                : s.stage === "desert"
                  ? [-1.32, 33]
                  : s.stage === "alpine"
                    ? [0.78, 40]
                    : [-0.38, 34];
      // Ease both the boom and orbit into each cut, including a short final shot.
      const u = MathUtils.smoothstep(
        t - shotLength * shot,
        0,
        Math.min(shotLength, run.time - shotLength * shot),
      );
      const orbit = this.bearing + azimuth + 0.32 * (u - 0.5);
      position.set(
        target.x - 27 * Math.sin(orbit),
        target.y + altitude - 7 * u,
        target.z - 27 * Math.cos(orbit),
      );
      return {
        position,
        zoom: (1.74 + 0.48 * u) * Math.min(1, aspect * 1.95),
      };
    }
    if (close) {
      // A short tracking movement keeps the foreground moving past the lens.
      const follow = MathUtils.smoothstep(t - shot * shotLength, 0, shotLength);
      position.lerp(this.apex, 0.28 + follow * 0.15);
      position.x += Math.sin(this.bearing) * (follow - 0.5) * 3;
      position.z += Math.cos(this.bearing) * (follow - 0.5) * 3;
      position.y =
        Math.max(this.apex.y + 4.7, target.y + 4.1) +
        11 * MathUtils.smoothstep(target.distanceTo(this.apex), 9, 39);
    } else position.y = Math.max(position.y, target.y + 14);
    // Orthographic sight lines continue beyond the nominal lens. Sample
    // terrain along the ray and use the scenery mask for nearby branches.
    if (this.floor) {
      for (let i = 1; i <= 10; i++) {
        const u = i / 10;
        const x = target.x + (position.x - target.x) * u,
          z = target.z + (position.z - target.z) * u;
        const ground = this.floor(x, z);
        position.y = Math.max(
          position.y,
          target.y + (ground + 0.45 - target.y) / u,
        );
      }
    }
    const distance = target.distanceTo(this.apex);
    const zoom =
      (4.12 - 1.45 * MathUtils.smoothstep(distance, 0, 37)) *
      Math.min(1, aspect * 1.65);
    return { position, zoom: close ? zoom * 1.13 : zoom };
  }
}

// A passing shower affects visibility and sound, never ranked handling.
export function shower(t: number) {
  return 0.72 + 0.19 * Math.cos(t * 0.48) + 0.09 * Math.sin(t * 1.19);
}
