import type { BufferGeometry } from "three";

// Cache the actual triangles in world XZ. Road and earth have different
// shoulder tapers and can overlap on hairpins, where the higher triangle wins.
type Triangle = {
  x: number;
  z: number;
  y: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
  a: number;
  b: number;
};
export class Relief {
  private cells = new Map<number, Triangle[]>();
  add(geometry: BufferGeometry, offset: number) {
    const p = geometry.getAttribute("position"),
      indices = geometry.index;
    if (!indices) return;
    for (let j = 0; j < indices.count; j += 3) {
      const i = indices.getX(j),
        k = indices.getX(j + 1),
        l = indices.getX(j + 2);
      const x = p.getX(i),
        z = -p.getY(i),
        y = p.getZ(i) + offset;
      const dx = p.getX(k) - x,
        dz = -p.getY(k) - z,
        ex = p.getX(l) - x,
        ez = -p.getY(l) - z;
      const det = dx * ez - dz * ex;
      if (
        Math.abs(det) < 1e-9 ||
        Math.max(y, p.getZ(k) + offset, p.getZ(l) + offset) <= 0.04
      )
        continue;
      const tri = {
        x,
        z,
        y,
        ux: ez / det,
        uz: -ex / det,
        vx: -dz / det,
        vz: dx / det,
        a: p.getZ(k) + offset - y,
        b: p.getZ(l) + offset - y,
      };
      for (
        let cx = Math.floor(x + Math.min(0, dx, ex));
        cx <= Math.floor(x + Math.max(0, dx, ex));
        cx++
      ) {
        for (
          let cz = Math.floor(z + Math.min(0, dz, ez));
          cz <= Math.floor(z + Math.max(0, dz, ez));
          cz++
        ) {
          const key = cx * 512 + cz;
          const list = this.cells.get(key);
          if (list) list.push(tri);
          else this.cells.set(key, [tri]);
        }
      }
    }
  }
  height(x: number, z: number) {
    let h = 0.04;
    const list = this.cells.get(Math.floor(x) * 512 + Math.floor(z));
    if (list)
      for (const t of list) {
        const dx = x - t.x,
          dz = z - t.z,
          u = t.ux * dx + t.uz * dz,
          v = t.vx * dx + t.vz * dz;
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
          h = Math.max(h, t.y + t.a * u + t.b * v);
      }
    return h;
  }
}

type Floor = (x: number, z: number) => number;
const clamp = (v: number, limit: number) =>
  Math.max(-limit, Math.min(limit, v));
export class Crest {
  y = 0;
  pitch = 0;
  roll = 0;
  airborne = false;
  impact = 0;
  compression = 0;
  private valid = false;
  private previous = 0;
  private velocity = 0;
  private rebound = 0;
  private lock = 0;
  private lastX = 0;
  private lastZ = 0;
  private readonly heights = new Float64Array(4);
  reset() {
    this.valid = this.airborne = false;
    this.lock =
      this.velocity =
      this.rebound =
      this.impact =
      this.compression =
      this.pitch =
      this.roll =
        0;
  }
  step(
    floor: Floor,
    x: number,
    z: number,
    heading: number,
    axle: number,
    side: number,
    speed: number,
    dt: number,
    compact = false,
  ) {
    const c = Math.cos(heading),
      s = Math.sin(heading),
      h = this.heights;
    for (let i = 0; i < 4; i++) {
      const a = i & 1 ? side : -side,
        b = i < 2 ? axle : -axle;
      h[i] = floor(x + c * a + s * b, z - s * a + c * b);
    }
    const forward = clamp((h[0] + h[1] - h[2] - h[3]) / (4 * axle), 0.72);
    const lateral = clamp((h[1] + h[3] - h[0] - h[2]) / (4 * side), 0.75);
    let ground = floor(x, z);
    for (let i = 0; i < 4; i++)
      ground = Math.max(
        ground,
        h[i] -
          forward * (i < 2 ? axle : -axle) -
          lateral * (i & 1 ? side : -side),
      );
    for (const sign of [-1, 1]) {
      const nose = sign * (axle + 0.79);
      ground = Math.max(
        ground,
        floor(x + s * nose, z + c * nose) - forward * nose - 0.2,
      );
    }
    const tangent = -Math.atan(forward),
      bank = Math.atan(lateral);
    const gravity = 21;
    this.impact = 0;
    if (!this.valid || dt <= 0) {
      this.y = ground;
      this.pitch = tangent;
      this.roll = bank;
      this.velocity = 0;
    } else {
      const gradient = clamp((ground - this.previous) / dt, 10);

      this.lock = Math.max(0, this.lock - dt);
      const limit = compact ? 5.15 : 6.1;
      const leave =
        this.lock === 0 &&
        // Ignore the little discontinuities where the apron meets the road.
        ground > 0.88 &&
        gradient < limit - 0.6 &&
        speed > 10 &&
        this.velocity > 2.3 &&
        this.velocity - gradient > gravity * dt;
      if (!this.airborne && leave)
        this.velocity = Math.min(
          limit,
          this.velocity + Math.min(1.25, (speed - 10) * 0.1),
        );
      const next = this.y + this.velocity * dt - 0.5 * gravity * dt * dt;
      const along = clamp(
        ((x - this.lastX) * s + (z - this.lastZ) * c) /
          (Math.max(1, speed) * dt),
        1,
      );
      if ((this.airborne || leave) && next > ground) {
        this.airborne = true;
        this.y = next;
        this.velocity -= gravity * dt;
        this.pitch +=
          (-Math.atan2(this.velocity * along, Math.max(speed, 8)) -
            this.pitch) *
          (1 - Math.exp(-dt * 4));
        this.roll *= Math.exp(-dt * 2);
        // Keep following the surface near take-off and just before touchdown.
        const free = Math.min(1, (next - ground) / 1.1);
        this.pitch = tangent + (this.pitch - tangent) * free;
        this.roll = bank + (this.roll - bank) * free;
      } else {
        if (this.airborne) {
          this.impact = Math.min(
            1,
            Math.max(0, (gradient - this.velocity + gravity * dt) / 11),
          );
          this.rebound = -this.impact * 4.1;
          this.lock = 0.38;
        }
        this.airborne = false;
        this.y = ground;
        this.velocity = gradient;
        this.pitch = tangent;
        this.roll = bank;
      }
    }
    const step = Math.min(0.04, dt) / 3;
    for (let i = 0; i < 3; i++) {
      this.rebound -= step * (314 * this.compression + 14 * this.rebound);
      this.compression += step * this.rebound;
    }
    this.lastX = x;
    this.lastZ = z;
    this.previous = ground;
    this.valid = true;
  }
}
