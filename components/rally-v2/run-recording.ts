import type { RallyWorld } from "./world";
import {
  type Replay,
  type MotorSample,
  replayMotor,
} from "../rally-core/replay";
type CarFrame = Pick<
  RallyWorld,
  | "vehicle"
  | "velocity"
  | "angle"
  | "gear"
  | "rpm"
  | "limited"
  | "time"
  | "selection"
  | "selected"
>;

export class RunRecording {
  readonly trace: number[][] = [];
  private traceAt = 0;
  private replaySamples: number[][] = [];
  // Denser local playback keeps small steering movements and jump arcs.
  // The submission trace and saved ghost stay at the original cadence.
  private localPoses: number[][] = [];
  private motorSamples: (MotorSample & { gear: number })[] = [];
  private replaySample(car: CarFrame, time: number) {
    const p = car.vehicle.position,
      s = [
        time,
        Number(p.x.toFixed(2)),
        Number(p.z.toFixed(2)),
        Number(car.angle.toFixed(4)),
      ];
    s.push(
      Number(p.y.toFixed(3)),
      Number(car.vehicle.rotation.x.toFixed(4)),
      Number(car.vehicle.rotation.z.toFixed(4)),
    );
    return s;
  }

  sample(
    car: CarFrame,
    steer: number,
    hand: boolean,
    throttle: number,
    brake: number,
  ) {
    if (
      car.time <= 600 &&
      car.time - (this.motorSamples.at(-1)?.time ?? -1) >= 0.049
    ) {
      if (this.localPoses.length < 2599)
        this.localPoses.push(this.replaySample(car, car.time));
      const speed = car.velocity.length();
      this.motorSamples.push({
        steer,
        hand,
        time: car.time,
        speed,
        gear: car.gear,
        rpm: car.rpm,
        limited: car.limited,
        throttle,
        brake,
        corner: Math.abs(steer),
        sliding: hand || (Math.abs(steer) > 0.6 && speed > 8),
      });
    }
    if (
      car.time >= this.traceAt &&
      car.time <= 600 &&
      this.trace.length < 2599
    ) {
      const sample = this.replaySample(car, Number(car.time.toFixed(3)));
      this.trace.push(sample.slice(0, 3));
      this.replaySamples.push(sample);
      this.traceAt = car.time + 0.25;
    }
  }
  motorAt(time: number) {
    return replayMotor(this.motorSamples, time);
  }
  finish(car: CarFrame, clean: boolean) {
    if ((this.trace.at(-1)?.[0] ?? -1) >= car.time) {
      this.trace.pop();
      this.replaySamples.pop();
    }
    this.trace.push([car.time, car.vehicle.position.x, car.vehicle.position.z]);
    this.replaySamples.push(this.replaySample(car, car.time));
    const replay: Replay | undefined =
      clean && car.time <= 600 && this.replaySamples.length <= 2600
        ? {
            version: 2,
            selection: { ...car.selection },
            car: car.selected,
            time: car.time,
            samples: this.replaySamples,
          }
        : undefined;
    const poses = this.localPoses.length < 2599
      ? this.localPoses
      : this.replaySamples.map((s) => [...s]);
    if (poses.at(-1)?.[0] !== car.time)
      poses.push(this.replaySample(car, car.time));
    const resultReplay: Replay = {
      version: 2,
      selection: { ...car.selection },
      car: car.selected,
      time: car.time,
      samples: poses,
    };
    return { replay, resultReplay };
  }
}
