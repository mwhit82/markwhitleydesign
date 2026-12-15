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
  | "selection"
  | "passAt"
  | "routeProgress"
  | "mode"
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
  private crestView = 0;
  private readonly chase = new T.Vector3();
  private followReady = false;

  reset() {
    this.followReady = false;
  }
  update(
    world: CameraScene,
    viewport: { width: number; height: number },
    watchingReplay: boolean,
    director: ReplayDirector,
    floor: (x: number, z: number) => number,
    now: number,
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
      const orbit = !world.atmosphere.reduced ? Math.sin(now * 0.00027) : 0;
      world.vehicle.rotation.y = world.atmosphere.reduced
        ? -0.32
        : now * 0.00017;
      target.y = 0.5;
      const { width, height } = viewport;
      const compact = width > height && height <= 550;
      // Let the garage fill the free area beside the setup panel.
      const aspect = width / height;
      world.camera.zoom =
        Math.min(compact ? 3.5 : 3.25, aspect * (aspect > 1 ? 3.05 : 5.6)) +
        orbit * 0.045;
      if (width > height) {
        const offset =
          (Math.min(compact ? 465 : 510, width * 0.48) * garageHalfHeight) /
          (height * world.camera.zoom);
        target.add(
          this.offset.set(18, 0, -14).normalize().multiplyScalar(offset),
        );
      } else target.y -= 5.75 / world.camera.zoom;
      desired = this.desired
        .copy(target)
        .add(
          this.offset.set(
            14 + orbit * 1.9,
            9.3 + orbit * 1.4,
            18 - orbit * 1.35,
          ),
        );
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
          else target.y -= 8;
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
            viewport.width / Math.max(1, viewport.height),
          );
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
          this.crestView = 0;
          this.chase.copy(target);
          this.lead.set(0, 0, 0);
          this.followReady = true;
        }
        const step = world.mode === "paused" ? 0 : dt;
        this.lead.lerp(world.velocity, 1 - Math.exp(-step * 5));
        this.chase.lerp(target, 1 - Math.exp(-step * 15));
        const airborne = world.inFlight && !world.atmosphere.reduced;
        this.crestView = T.MathUtils.damp(
          this.crestView,
          airborne ? 1 : 0,
          airborne ? 6 : 3.8,
          step,
        );
        target
          .copy(this.chase)
          .addScaledVector(this.lead, 0.23 + 0.052 * this.crestView);
      }
      const reveal =
        mountain && !world.atmosphere.reduced
          ? T.MathUtils.smoothstep(this.chase.y, 2, 19)
          : 0;
      desired = this.desired
        .copy(target)
        .add(this.offset.set(28, 36 - 6 * reveal - 3.8 * this.crestView, 28));
      world.camera.position.copy(desired);
      world.camera.zoom =
        raceZoom(world.miniature.mobile, reveal) * (1 - 0.037 * this.crestView);
    }
    world.camera.position.lerp(
      desired,
      world.mode === "garage" ? 0.05 : 1 - Math.exp(-dt * 7),
    );
    world.camera.lookAt(target);
  }
}
