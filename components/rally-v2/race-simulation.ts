import * as T from "three";
import { VehicleDynamics } from "./vehicle-dynamics";
import { headingBetween } from "../rally-core/replay";
import type { RallyWorld } from "./world";
import type { SeasonalPresentation } from "./presentation";
import type { RunRecording } from "./run-recording";
import type { StageProgress } from "./stage-progress";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import type { ControlSampler } from "./control-sampler";

export class RaceSimulation {
  private readonly dynamics = new VehicleDynamics();
  private readonly movementFrom = new T.Vector3();
  axle = 1.33;
  wheelOffset = 0.89;
  reset() {
    this.dynamics.reset();
  }
  constructor(
    private world: RallyWorld,
    private presentation: SeasonalPresentation,
    private floor: (x: number, z: number) => number,
  ) {}
  private readonly tangent = new T.Vector3();
  step(
    surfaceEffects: SurfaceEffects,
    recording: RunRecording,
    progress: StageProgress,
    compact: boolean,
    controls: ReturnType<ControlSampler["sample"]>,
    dt: number,
  ) {
    const { world, presentation, floor } = this;
    const { steer, throttle, brake, hand, sensitivity } = controls;
    if (world.mode === "countdown") {
      world.countdown -= dt;
      if (world.countdown <= 1e-8) world.setMode("race");
    }
    if (world.mode === "race") {
      this.movementFrom.copy(world.vehicle.position);
      world.time += dt;
      this.dynamics.step(
        world,
        world.nearest(world.vehicle.position.x, world.vehicle.position.z),
        surfaceEffects,
        presentation,
        dt,
        steer,
        throttle,
        brake,
        hand,
        sensitivity,
      );
      {
        const v = world.vehicle,
          p = v.position;
        world.crest.step(
          floor,
          p.x,
          p.z,
          world.angle,
          this.axle,
          this.wheelOffset,
          world.velocity.length(),
          dt,
          compact,
        );
        p.y = world.crest.y;
        v.rotation.set(world.crest.pitch, world.angle, world.crest.roll, "YXZ");
        if (world.crest.impact > 0.1)
          presentation?.impact(world.crest.impact * 14);
      }

      if (!world.selection.yard) {
        recording.sample(world, steer, hand, throttle, brake);
        if (
          progress.advance(
            world.points,
            world.checkpoints,
            this.movementFrom,
            world.vehicle.position,
            world.time,
            world.checkpointEffects,
          )
        )
          world.completeRun();
      }
    }

    if (world.mode === "celebrating") this.arrive(world, dt);
  }
  private arrive(world: RallyWorld, dt: number) {
    const show = world.selection.tour && !world.atmosphere.reduced;
    const previous = world.arrival;
    world.arrival += dt;
    if (show && previous < 1.55 && world.arrival >= 1.55)
      world.atmosphere.celebrate();
    const t = Math.min(1, world.arrival / 3),
      ease = 1 - Math.pow(1 - t, 3);
    const { finish, approach } = world.atmosphere.layout;
    const lead = world.arrivalFrom.distanceTo(finish),
      length = approach.getLength(),
      travel = ease * (lead + length);
    const u = Math.max(0, Math.min(1, (travel - lead) / length));
    if (travel < lead)
      world.vehicle.position.lerpVectors(
        world.arrivalFrom,
        finish,
        travel / lead,
      );
    else approach.getPointAt(u, world.vehicle.position);
    const tangent =
      travel < lead
        ? this.tangent.subVectors(finish, world.arrivalFrom)
        : approach.getTangentAt(u, this.tangent);
    world.vehicle.rotation.set(
      0,
      headingBetween(
        world.arrivalAngle,
        Math.atan2(tangent.x, tangent.z),
        Math.min(1, t * 6),
      ),
      0,
      "XYZ",
    );
    if (t === 1 && (!show || world.arrival >= 4.9)) {
      if (!show) world.atmosphere.celebrate();
      world.setMode("finished");
    }
  }
}
