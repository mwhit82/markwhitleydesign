import * as T from "three";
import type { RallyWorld } from "./world";
import type { ReplayDirector } from "./director";
import { headingBetween, replayPose } from "../rally-core/replay";
import { mountainStage } from "../rally-core/stages";
import { garageHalfHeight } from "./camera-viewport";
import { raceZoom } from "./mobile";

type CameraScene = Pick<
  RallyWorld,
  | "vehicle"
  | "angle"
  | "selection"
  | "passAt"
  | "routeProgress"
  | "mode"
  | "captureFrame"
  | "replayEnabled"
  | "atmosphere"
  | "camera"
  | "resultReplay"
  | "replayClock"
  | "directing"
  | "arrival"
  | "miniature"
  | "host"
  | "velocity"
  | "inFlight"
>;

export class CameraRig {
  private readonly target = new T.Vector3();
  private readonly desired = new T.Vector3();
  private readonly offset = new T.Vector3();
  private readonly lead = new T.Vector3();
  private orbitTime = 0;
  private speedView = 0;
  private crestView = 0;
  private readonly chase = new T.Vector3();
  private followReady = false;

  reset() {
    this.orbitTime = 0;
    this.followReady = false;
  }
  update(
    world: CameraScene,
    viewport: { width: number; height: number },
    watchingReplay: boolean,
    director: ReplayDirector,
    floor: (x: number, z: number) => number,
    _now: number,
    dt: number,
  ) {
    const target = this.target.copy(world.vehicle.position);
    const mountain = mountainStage(world.selection);
    const grade = mountain ? world.passAt(world.routeProgress(target)) : 0;
    // Keep the horizon steady so the car visibly rises away from its shadow.
    if (
      world.mode === "race" ||
      world.mode === "paused" ||
      (world.mode === "finished" && world.replayEnabled)
    )
      target.y -= Math.max(0, target.y - grade - 0.08) * 0.82;
    let desired: T.Vector3;
    if (world.mode === "garage") {
      // Move the lens around the parked car, keeping the screen-space
      // offset perpendicular to the view as its bearing changes.
      if (!world.atmosphere.reduced) this.orbitTime += Math.min(dt, 0.06);
      const phase = world.atmosphere.reduced ? 0 : this.orbitTime * 0.115;
      const bearing = world.angle + 0.86 + phase;
      const sin = Math.sin(bearing),
        cos = Math.cos(bearing);
      const { width, height } = viewport;
      const aspect = width / height;
      const compact = width > height && height <= 550;
      world.camera.zoom = Math.min(
        compact ? 3.05 : 2.75,
        aspect * (aspect > 1 ? 2.75 : 4.55),
      );
      target.y += 0.65;
      if (width > height) {
        const offset =
          (Math.min(compact ? 465 : 400, width * (compact ? 0.55 : 0.44)) *
            garageHalfHeight) /
          (height * world.camera.zoom);
        target.addScaledVector(this.offset.set(cos, 0, -sin), offset);
      } else target.y -= 5.65 / world.camera.zoom;
      desired = this.desired
        .copy(target)
        .add(this.offset.set(21 * sin, 9.9 + 1.4 * Math.sin(phase), 21 * cos));
      world.camera.position.copy(desired);
    } else if (
      world.mode === "finished" &&
      world.replayEnabled &&
      world.resultReplay
    ) {
      {
        // Give the results panel room while the replay gently follows the next turn.
        const motion = world.atmosphere.reduced
          ? 0
          : Math.sin(world.replayClock * 0.42);
        if (!watchingReplay) {
          if (viewport.width > viewport.height)
            target.add(this.offset.set(9, 0, -9));
          else {
            // Keep the car in the clear strip above portrait results.
            const fraction=T.MathUtils.clamp(460/viewport.height,.42,.72);
            target.y -= (fraction*.5-.035)*62/(1.45+motion*.12)/.8;
          }
        }
        desired = this.desired
          .copy(target)
          .add(
            this.offset.set(26 + motion * 4, 29 - motion * 3, 29 - motion * 4),
          );
        if (watchingReplay && !world.directing && !world.atmosphere.reduced) {
          const t = world.replayClock,
            r = world.resultReplay;
          const a = replayPose(r, Math.max(0, t - 0.55)),
            b = replayPose(r, Math.min(r.time, t + 0.55));
          const bend = a && b ? Math.sin((b.angle - a.angle) * 0.5) : 0;
          const finish = 1 - T.MathUtils.smoothstep(r.time - t, 0, 2.6);
          const air = T.MathUtils.smoothstep(
            world.vehicle.position.y -
              floor(world.vehicle.position.x, world.vehicle.position.z),
            0.2,
            2,
          );
          desired.x += bend * 5 + finish * 6;
          desired.z -= bend * 5;
          desired.y -= air * 8 + finish * 5;
        }
        // Cut to the start on entry and each loop instead of flying across the course.
        if (watchingReplay && world.replayClock <= dt)
          world.camera.position.copy(desired);
        world.camera.zoom = 1.45 + motion * 0.12;
        if (world.directing) {
          target.copy(world.vehicle.position);
          target.y += 0.74;
          const shot = director.frame(
            world.resultReplay,
            world.replayClock,
            target,
            world.captureFrame ? 9 / 16 : viewport.width / Math.max(1, viewport.height),
          );
          // Pan just ahead of travel so the car crosses the frame at a
          // hairpin instead of being locked to the centre on every cut.
          const lead = Math.min(.066, .18 * viewport.width / viewport.height);
          target.x += world.velocity.x * lead;
          target.z += world.velocity.z * lead;
          desired = shot.position;
          world.camera.position.copy(desired);
          world.camera.zoom = shot.zoom;
        }
      }
    } else if (
      world.selection.tour &&
      world.mode === "celebrating" &&
      !world.atmosphere.reduced
    ) {
      const { center, angle } = world.atmosphere.layout;
      const reveal = T.MathUtils.smoothstep(world.arrival, 0, 1.65);
      target.lerp(center, reveal);
      target.y += 3.1 * reveal;
      // Arc around the approach at a constant radius instead of cutting through the overhead pole.
      const bearing = headingBetween(
        Math.PI / 4,
        angle + Math.atan2(7, -34),
        reveal,
      );
      const radius = T.MathUtils.lerp(
        Math.hypot(28, 28),
        Math.hypot(7, 34),
        reveal,
      );
      // Portrait shows more ground in front of the stand. Keep the near plane clear of it.
      const portrait =
        T.MathUtils.smoothstep(viewport.height / viewport.width, 1.15, 2) *
        reveal;
      desired = this.desired
        .copy(target)
        .addScaledVector(
          this.offset.set(
            Math.sin(bearing) * radius,
            36 - 14 * reveal + 5 * portrait,
            Math.cos(bearing) * radius,
          ),
          1 + 0.24 * portrait,
        );
      world.camera.position.copy(desired);
      const zoom = Math.min(1.95, (2.12 * viewport.width) / viewport.height);
      world.camera.zoom = T.MathUtils.lerp(
        raceZoom(world.miniature.mobile),
        zoom,
        reveal,
      );
    } else if (world.mode === "celebrating" || world.mode === "finished") {
      target.lerp(world.atmosphere.layout.center, 0.6);
      if (world.mode === "finished") {
        if (world.host.clientWidth > world.host.clientHeight)
          target.add(this.offset.set(8, 0, -8));
        else target.y -= 8;
      }
      desired = this.desired.copy(target).add(this.offset.set(20, 24, 20));
      world.camera.zoom = 1.3;
    } else {
      {
        // Move a fixed rig. Steering never changes the viewing angle.
        if (!this.followReady) {
          this.speedView = 0;
          this.crestView = 0;
          this.chase.copy(target);
          this.lead.set(0, 0, 0);
          this.followReady = true;
        }
        const step = world.mode === "paused" ? 0 : dt;
        this.lead.lerp(world.velocity, 1 - Math.exp(-step * 5));
        this.chase.lerp(target, 1 - Math.exp(-step * 15));
        this.speedView = world.atmosphere.reduced
          ? 0
          : T.MathUtils.damp(
              this.speedView,
              T.MathUtils.smoothstep(world.velocity.length(), 9, 29),
              2.4,
              step,
            );
        const airborne = world.inFlight && !world.atmosphere.reduced;
        this.crestView = T.MathUtils.damp(
          this.crestView,
          airborne ? 1 : 0,
          airborne ? 6 : 3.8,
          step,
        );
        target
          .copy(this.chase)
          .addScaledVector(
            this.lead,
            0.23 + 0.055 * this.speedView + 0.052 * this.crestView,
          );
      }
      const reveal =
        mountain && !world.atmosphere.reduced
          ? T.MathUtils.smoothstep(this.chase.y, 2, 19)
          : 0;
      desired = this.desired
        .copy(target)
        .add(
          this.offset.set(
            28,
            36 - 1.55 * this.speedView - 6 * reveal - 3.8 * this.crestView,
            28,
          ),
        );
      world.camera.position.copy(desired);
      world.camera.zoom =
        raceZoom(world.miniature.mobile, reveal) * (1 - 0.037 * this.crestView - (world.miniature.mobile ? 0.026 : 0.043) * this.speedView);
    }
    world.camera.position.lerp(
      desired,
      world.mode === "garage" ? 0.05 : 1 - Math.exp(-dt * 7),
    );
    world.camera.lookAt(target);
  }
}
