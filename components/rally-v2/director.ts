import { MathUtils, Vector3 } from "three";
import { replayPose, type Replay } from "../rally/replay";

// Fixed roadside camera stations. Pan from one position through the pass.
// Choose the outside of each bend from the recorded path.
export class ReplayDirector {
  private shot = -1;
  private station = new Vector3();
  private apex = new Vector3();
  private highlights: number[] = [];

  prepare(run: Replay, floor: (x: number, z: number) => number) {
    this.shot = -1;
    this.highlights = [];
    let last = -4;
    for (const [t, x, z, , height] of run.samples) {
      if (t - last < 3 || !(height > 0.65) || height - floor(x, z) < 0.58)
        continue;
      this.highlights.push(t + 0.15);
      last = t;
    }
  }

  rate(t: number, end: number) {
    const jump = this.highlights.find((time) => Math.abs(t - time) < 0.8);
    const distance = jump === undefined ? end - t : Math.abs(t - jump);
    return 0.52 + 0.48 * MathUtils.smoothstep(distance, 0.24, 0.8);
  }

  frame(run: Replay, t: number, target: Vector3, aspect: number) {
    const shot = Math.floor(t / 2.8);
    if (shot !== this.shot) {
      this.shot = shot;
      const middle = (2.8 * shot + Math.min(run.time, 2.8 * (shot + 1))) / 2;
      const a = replayPose(run, Math.max(0, middle - 0.6))!;
      const b = replayPose(run, Math.min(run.time, middle + 0.6))!;
      const m = replayPose(run, middle)!;
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      const side = Math.sin(b.angle - a.angle) > 0 ? -1 : 1;
      this.apex.set(m.x, m.y ?? 0, m.z);
      this.station
        .set(
          side * 23 * Math.cos(angle),
          shot % 2 ? 22 : 16,
          -side * 23 * Math.sin(angle),
        )
        .add(this.apex);
    }
    // Keep the sight line above roadside trees on steep uphill approaches.
    const position = this.station.clone();
    position.y = Math.max(position.y, target.y + 14);
    const distance = target.distanceTo(this.apex);
    const zoom =
      (3.95 - 1.65 * MathUtils.smoothstep(distance, 0, 37)) *
      Math.min(1, aspect * 1.65);
    return { position, zoom };
  }
}

// A passing shower affects visibility and sound, never ranked handling.
export function shower(t: number) {
  return 0.72 + 0.19 * Math.cos(t * 0.48) + 0.09 * Math.sin(t * 1.19);
}
