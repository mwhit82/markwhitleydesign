import { extraVerge, roadHalfWidth } from "../rally-core/course-width";
import * as T from "three";
import type { RallyWorld } from "./world";
import { courseScale } from "../rally-core/stages";
import type { Field } from "./landscape";
import type { SeasonalSound } from "./sound";
import type { StageEnvironment } from "./stage-environment";

export class SpatialAudio {
  private readonly cameraRight = new T.Vector3();
  constructor(private readonly sound: SeasonalSound) {}
  impact(speed: number) {
    this.sound.impact = Math.max(this.sound.impact, Math.min(1, speed / 19));
  }

  update(
    w: RallyWorld,
    camera: T.Camera,
    field: Pick<Field, "passBy" | "bridges" | "crowds"> | undefined,
    environment: Pick<StageEnvironment, "submerged">,
    driving: boolean,
    speed: number,
    slip: number,
    footprint: { readonly halfWidth: number; readonly axle: number },
  ) {
    const sound = this.sound,
      p = w.vehicle.position;
    if (w.directing) {
      const eye = camera.position;
      const radial =
        ((eye.x - p.x) * w.velocity.x + (eye.z - p.z) * w.velocity.z) /
        Math.max(1, eye.distanceTo(p));
      const rate=w.resultReplay && w.director ? w.director.rate(w.replayClock,w.resultReplay.time) : 1;
      sound.doppler = (343 / (343 - T.MathUtils.clamp(radial, -30, 30)))*Math.sqrt(rate);
    } else sound.doppler = 1;
    sound.reversing = driving && w.velocity.x*Math.sin(w.angle)+w.velocity.z*Math.cos(w.angle)<-0.8;
    sound.slip = slip / 7;
    const roadDistance = driving ? w.nearest(p.x, p.z).distance : 0;
    // Only sample four wheel patches near the verge. The centre-only test
    // otherwise mutes the first pair to cross from asphalt to loose ground.
    sound.edge = 0;
    sound.edgePan = 0;
    if (driving && !w.inFlight && roadDistance > 3.35 + extraVerge) {
      if (roadDistance > 7.9 + extraVerge) sound.edge = 1;
      else {
        const { halfWidth, axle } = footprint;
        const c = Math.cos(w.angle),
          s = Math.sin(w.angle);
        for (let i = 0; i < 4; i++) {
          const side = i & 1 ? 1 : -1;
          const x = side * halfWidth,
            z = (i < 2 ? 1 : -1) * axle;
          const distance = w.nearest(
            p.x + c * x + s * z,
            p.z - s * x + c * z,
          ).distance;
          const fraction = T.MathUtils.smoothstep(distance - extraVerge, 5.18, 5.96) * 0.25;
          sound.edge += fraction;
          sound.edgePan += side * fraction;
        }
      }
    }
    sound.shoulder = roadDistance > roadHalfWidth;

    const wet = driving && !w.inFlight && environment.submerged(p.x, p.z);
    if (wet && !sound.wet && !w.muted) w.performanceSession?.audioEvent("splash");
    sound.wet = wet;
    const across = this.cameraRight
      .set(1, 0, 0)
      .applyQuaternion(camera.quaternion);
    sound.passing = driving && speed > 9 ? (field?.passBy(p, across) ?? 0) : 0;
    const waterDistance = this.nearestSource(field?.bridges, p, 0.8);
    sound.waterPan = this.sourcePan;
    sound.stream = T.MathUtils.clamp(1 - waterDistance / 31, 0, 1);
    sound.traffic = field
      ? T.MathUtils.clamp(
          1 - Math.abs(p.x + 89 * courseScale(w.selection)) / 43,
          0,
          1,
        )
      : 0;
    const nearest = this.nearestSource(field?.crowds, p);
    sound.pan = T.MathUtils.clamp(this.sourcePan, -1, 1) * 0.78;
    if (w.audio)
      w.audio.crowdDistance = Math.min(w.audio.crowdDistance, nearest);

    return roadDistance;
  }

  // Reuse the pan result so each frame needs no temporary source objects.
  private sourcePan = 0;
  private nearestSource(
    points: readonly T.Vector3[] | undefined,
    p: T.Vector3,
    gain = 1,
  ) {
    let nearest = Infinity;
    this.sourcePan = 0;
    if (!points) return nearest;
    for (const point of points) {
      const distance = point.distanceToSquared(p);
      if (distance >= nearest) continue;
      nearest = distance;
      this.sourcePan =
        (point.x - p.x) * this.cameraRight.x +
        (point.z - p.z) * this.cameraRight.z;
    }
    const distance = Math.sqrt(nearest);
    this.sourcePan = (gain * this.sourcePan) / Math.max(1, distance);
    return distance;
  }
}
