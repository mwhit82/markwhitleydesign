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
  private cuts: number[] = [];
  beforeRejoin(car: CarFrame) {
    // Pin the departure so even a reset between trace ticks pays exactly
    // the same penalty. A second tap may share the preceding arrival sample.
    if (car.time <= 600 && (this.trace.at(-1)?.[0] ?? -1) < car.time - 0.0005)
      this.tracePose(car, car.time);
  }
  recover(car: CarFrame, checkpoint: number) {
    if (car.time <= 600) {
      this.tracePose(car, car.time);
      // The fourth value identifies a reset, including gate zero (start).
      this.trace[this.trace.length - 1].push(checkpoint);
    }
    // Hold the last pose through the penalty and cut on the reset frame.
    const last = this.localPoses.at(-1);
    if (last && car.time > last[0] + 0.001 && car.time <= 600) {
      this.localPoses.push(
        [car.time - 0.001, ...last.slice(1)],
        this.replaySample(car, car.time),
      );
      this.cuts.push(car.time);
    }
  }
  crossedCut(from: number, to: number) {
    return this.cuts.some((t) => from < t && t <= to);
  }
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

  // The clock charges stalls beyond the catch-up budget. No physics was
  // integrated in this interval, so record the stationary transform at the
  // usual trace cadence instead of bridging the gap with a moving segment.
  hold(car: CarFrame, seconds: number) {
    const end = Math.min(600, car.time + seconds);
    while (this.traceAt <= end && this.trace.length < 2599) {
      this.tracePose(car, Math.max(this.traceAt, car.time));
    }
    if (end > car.time) this.localPoses.push(this.replaySample(car, end));
  }
  private tracePose(car: CarFrame, time: number) {
    const sample = this.replaySample(car, Number(time.toFixed(3)));
    this.trace.push(sample.slice(0, 3));
    this.replaySamples.push(sample);
    this.traceAt = time + 0.25;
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
      if ((this.localPoses.at(-1)?.[0] ?? -1) < car.time)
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
      this.tracePose(car, car.time);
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
    // Local-only samples are bounded by the ten-minute clock, independent
    // of the 2,600 sample upload limit. No quality cliff on longer runs.
    const poses = this.localPoses;
    if (poses.at(-1)?.[0] !== car.time || poses.length < 2)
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
