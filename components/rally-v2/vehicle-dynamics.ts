import { roadHalfWidth } from "../rally-core/course-width";
import * as T from "three";
import { cars } from "../rally-core/data";
import {
  courseScale,
  surfaceGrip,
  type StageSelection,
} from "../rally-core/stages";
import { Transmission } from "./transmission";
import { handling } from "../rally-core/handling";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import {
  AxleLoad,
  roadGrip,
  character,
  tyreResponse,
  carrySlide,
  cornerGrip,
  frontBite,
  brakeForce,
  pace,
  powerGain,
  turnGain,
  vergeDrag,
  steeringAuthority,
  edgeTurn,
  deflect,
} from "./driving";

type Motion = {
  vehicle: T.Group;
  velocity: T.Vector3;
  angle: number;
  gear: number;
  rpm: number;
  limited: boolean;
  selected: number;
  selection: StageSelection;
  time: number;
  crest: { airborne: boolean };
  obstacles: readonly { x: number; z: number; radius: number }[];
};

// One instance per car. Reuse the frame vectors and keep weight transfer local
// to this run. Vertical pose is applied after collision resolution by Crest.
export class VehicleDynamics {
  private readonly forward = new T.Vector3();
  private readonly longitudinal = new T.Vector3();
  private readonly transmission = new Transmission();
  private readonly load = new AxleLoad();
  reset() {
    this.load.reset();
    this.transmission.reset();
  }
  step(
    state: Motion,
    road: { index: number; distance: number },
    surfaceEffects: Pick<SurfaceEffects, "drag" | "puddles">,
    presentation: { guide?: T.Vector3[]; impact: (strength: number) => void },
    dt: number,
    steer: number,
    throttle: number,
    brake: number,
    hand: boolean,
    sensitivity: number,
  ) {
    const c = cars[state.selected];
    const forward = this.forward.set(
      Math.sin(state.angle),
      0,
      Math.cos(state.angle),
    );
    const speed = state.velocity.dot(forward);
    const tuning = handling(
      speed,
      steer,
      c.grip * surfaceGrip(state.selection),
      hand,
      road.distance > roadHalfWidth,
    );
    const paceScale = pace;
    const lateral = state.velocity.x * forward.z - state.velocity.z * forward.x;
    {
      this.load.update(
        dt,
        state.selected,
        speed,
        lateral,
        steer,
        throttle,
        brake,
        !hand && !state.crest.airborne,
      );
      const guide = presentation.guide?.[road.index];
      if (guide && !hand && road.distance < roadHalfWidth)
        tuning.grip *=
          this.load.grip *
          roadGrip(
            state.selection.weather,
            state.time,
            Math.hypot(
              guide.x - state.vehicle.position.x,
              guide.z - state.vehicle.position.z,
            ),
          );
      tuning.drag = vergeDrag(
        state.selection.yard ? Math.min(roadHalfWidth + 1.4, road.distance) : road.distance,
        hand,
      );
      if (!hand)
        tuning.grip =
          cornerGrip(tuning.grip, speed, lateral, steer, throttle, brake) *
          tyreResponse(
            state.selected,
            state.selection.stage,
            state.selection.weather,
            speed,
            lateral,
            steer,
          );
    }
    const maxSpeed = 25 * paceScale;
    const motor = this.transmission;
    motor.step(speed / maxSpeed, throttle, state.crest.airborne, dt);
    state.gear = motor.gear;
    state.rpm = motor.rpm;
    state.limited = throttle > 0 && speed >= maxSpeed * 0.997;
    const yaw =
      -steer *
      c.steer *
      (Math.max(1, sensitivity) *
        turnGain *
        this.load.yaw *
        character(state.selected).rack *
        (steer * lateral < 0 ? 1.06 : 1)) *
      (state.crest.airborne ? 0.16 : 1) *
      steeringAuthority(speed, throttle, brake, road.distance > roadHalfWidth) *
      dt;
    state.angle += yaw;
    // Front axle bite redirects momentum immediately while leaving the rear free.
    if (!hand && !state.crest.airborne && speed > 3 && yaw) {
      const bite =
        yaw *
        this.load.bite *
        frontBite(speed, lateral, steer, throttle) *
        Math.min(1, (speed - 3) / 10);
      const { x, z } = state.velocity;
      state.velocity.x = x * Math.cos(bite) + z * Math.sin(bite);
      state.velocity.z = z * Math.cos(bite) - x * Math.sin(bite);
    }
    // Share the existing puddle test with the grip model.
    const water = state.crest.airborne
      ? 1
      : surfaceEffects.drag.step(
          dt,
          state.vehicle.position,
          surfaceEffects.puddles,
        );
    if (water < 1) tuning.grip *= 0.81;
    const longitudinal = this.longitudinal.copy(forward).multiplyScalar(speed);
    const rolling =
      !hand && !brake && throttle && speed > 6 ? state.velocity.length() : 0;
    state.velocity.lerp(
      longitudinal,
      state.crest.airborne ? 0 : 1 - Math.exp(-tuning.grip * dt),
    );
    if (rolling) carrySlide(state.velocity, rolling, throttle);
    const stopping = brakeForce(speed, throttle, road.distance);
    // A short mid-range pull as the tyres hook up. Taper torque into
    // top gear so long straights approach the cap without bouncing on it.
    const exit =
      T.MathUtils.smoothstep(speed, 5, 12) *
      (1 - T.MathUtils.smoothstep(speed, 18, 25)) *
      (1 - Math.min(1, Math.abs(steer)));
    const taper = T.MathUtils.smoothstep(speed, maxSpeed - 2.4, maxSpeed);
    const acceleration =
      motor.torque *
        throttle *
        c.power *
        paceScale *
        powerGain *
        (1 + 0.1 * exit - 0.82 * taper) -
      brake * stopping;
    if (!state.crest.airborne)
      state.velocity.addScaledVector(forward, acceleration * dt);
    state.velocity.multiplyScalar(water);
    state.velocity.multiplyScalar(Math.exp(-tuning.drag * dt));
    if (state.velocity.length() > maxSpeed) state.velocity.setLength(maxSpeed);
    state.vehicle.position.addScaledVector(state.velocity, dt);
    for (const obstacle of state.obstacles) {
      const dx = state.vehicle.position.x - obstacle.x,
        dz = state.vehicle.position.z - obstacle.z,
        radius = obstacle.radius + 1;
      if (Math.abs(dx) >= radius || Math.abs(dz) >= radius) continue;
      const d = Math.hypot(dx, dz);
      if (d < obstacle.radius + 1 && d > 0) {
        state.vehicle.position.x =
          obstacle.x + (dx / d) * (obstacle.radius + 1);
        state.vehicle.position.z =
          obstacle.z + (dz / d) * (obstacle.radius + 1);
        {
          const hit = deflect(state.velocity, dx / d, dz / d);
          if (hit > 2) presentation.impact(hit);
        }
      }
    }
    const extent = courseScale(state.selection),
      maxX = 81 * extent,
      maxZ = 76 * extent;
    if (
      Math.abs(state.vehicle.position.x) > maxX ||
      Math.abs(state.vehicle.position.z) > maxZ
    ) {
      state.vehicle.position.x = T.MathUtils.clamp(
        state.vehicle.position.x,
        -maxX,
        maxX,
      );
      state.vehicle.position.z = T.MathUtils.clamp(
        state.vehicle.position.z,
        -maxZ,
        maxZ,
      );
      {
        const { x, z } = state.vehicle.position;
        const nx = Math.abs(x) === maxX ? -Math.sign(x) : 0;
        const nz = Math.abs(z) === maxZ ? -Math.sign(z) : 0;
        if (nx) deflect(state.velocity, nx, 0);
        if (nz) deflect(state.velocity, 0, nz);
        if (throttle > 0 && Math.abs(steer) < 0.05 && road.distance > roadHalfWidth) {
          const length = Math.hypot(nx, nz);
          state.angle += edgeTurn(state.angle, nx / length, nz / length, dt);
        }
      }
    }
  }
}
