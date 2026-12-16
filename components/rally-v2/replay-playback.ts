import { roadHalfWidth } from "../rally-core/course-width";
import * as T from "three";
import { ReplayDirector } from "./director";
import { replayPose } from "../rally-core/replay";
import { elevationPose, type Ramp } from "../rally-core/jumps";
import type { RallyWorld } from "./world";
import type { RunRecording } from "./run-recording";
import type { SeasonalPresentation } from "./presentation";
import type { ControlSampler } from "./control-sampler";

export class ReplayPlayback {
  readonly director = new ReplayDirector();
  watching = false;
  frozen = false;
  constructor(
    private world: RallyWorld,
    private presentation: SeasonalPresentation,
    private floor: (x: number, z: number) => number,
    private playbackHeight: (x: number, z: number, y: number) => number,
    private resetDust: () => void,
    private invalidateStats: () => void,
  ) {}
  private backgroundReplay = !(
    typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  get enabled() {
    return this.watching || this.backgroundReplay;
  }
  elapsed(frameDt: number) {
    return this.watching && this.frozen
      ? 0
      : Math.min(frameDt, 0.04) *
          (this.world.directing && this.world.resultReplay
            ? this.director.rate(
                this.world.replayClock,
                this.world.resultReplay.time,
              )
            : 1);
  }
  stop() {
    this.watching = false;
    this.frozen = false;
    if (this.world.audio) this.world.audio.replayMotor = false;
  }
  private parkAfterReplay() {
    this.world.checkpointEffects.seek(Infinity);
    this.world.velocity.set(0, 0, 0);
    this.world.vehicle.position.copy(this.world.atmosphere.layout.center);
    this.world.vehicle.rotation.set(0, this.world.atmosphere.layout.angle, 0);
  }
  toggleReplay() {
    this.backgroundReplay = !this.backgroundReplay;
    if (!this.enabled) this.parkAfterReplay();
  }
  // Watching a run explicitly never changes the background autoplay preference.
  freezeReplay(value: boolean) {
    this.frozen = value;
    if (this.world.audio)
      this.world.audio.replayMotor = this.watching && !value;
  }
  highlight() {
    return Math.max(0, this.director.best - 1.65);
  }
  seekReplay(t: number) {
    if (!this.watching || !this.world.resultReplay || !Number.isFinite(t))
      return;
    this.world.replayClock = Math.max(
      0,
      Math.min(t, this.world.resultReplay.time - 0.001),
    );
    this.presentation?.clearTyres();
    this.presentation?.recover();
    this.resetDust();
    this.world.checkpointEffects?.seek(this.world.replayClock);
    this.invalidateStats();
  }
  setReplayView(watch: boolean) {
    if (watch && (this.world.mode !== "finished" || !this.world.resultReplay))
      return false;
    this.frozen = false;
    this.watching = watch;
    if (watch) {
      this.world.unlockAudio();
      if (this.world.resultReplay)
        this.director.prepare(
          this.world.resultReplay,
          this.floor,
          this.presentation?.clearance,
          this.world.obstacles,
          this.presentation?.submerged,
        );
    }
    if (this.world.audio) this.world.audio.replayMotor = watch;
    if (watch) {
      this.seekReplay(0);
    } else if (!this.backgroundReplay) this.parkAfterReplay();
    return true;
  }

  private applyPose(
    car: T.Group,
    ramps: Ramp[],
    pose: NonNullable<ReturnType<typeof replayPose>>,
  ) {
    let { y, pitch, roll } = pose;
    // Legacy ghosts only store planar coordinates and heading.
    if (y === undefined || pitch === undefined || roll === undefined) {
      const profile = elevationPose(
        this.world.routeProgress(pose),
        pose.speed,
        this.world.atmosphere.reduced,
        ramps,
      );
      const shoulder = T.MathUtils.clamp(
        (roadHalfWidth + 2.4 - this.world.nearest(pose.x, pose.z).distance) / 2.4,
        0,
        1,
      );
      y ??= profile.y * shoulder + 0.08;
      pitch ??= profile.pitch;
      roll ??= profile.roll;
    }
    car.position.set(pose.x, this.playbackHeight(pose.x, pose.z, y), pose.z);
    car.rotation.set(pitch, pose.angle, roll, "YXZ");
  }

  step(
    dt: number,
    controls: ReturnType<ControlSampler["sample"]>,
    recording: RunRecording,
    ramps: Ramp[],
  ) {
    let recordedSpeed: number | undefined;
    if (
      this.world.mode === "finished" &&
      this.enabled &&
      this.world.resultReplay
    ) {
      const next = this.world.replayClock + dt;
      if (
        next >= this.world.resultReplay.time ||
        recording.crossedCut?.(this.world.replayClock, next)
      ) {
        this.presentation?.clearTyres();
        this.presentation?.recover();
        this.resetDust();
      }
      this.world.replayClock = next % this.world.resultReplay.time;
      this.world.checkpointEffects.seek(this.world.replayClock);
      const pose = replayPose(this.world.resultReplay, this.world.replayClock);
      if (pose) {
        const motor = recording.motorAt(this.world.replayClock);
        controls.brake = motor?.brake ?? 0;
        controls.hand = motor?.hand ?? false;
        controls.steer = motor?.steer ?? 0;
        if (this.watching) {
          if (motor) {
            this.world.rpm = motor.rpm;
            this.world.limited = motor.limited;
            recordedSpeed = motor.speed;
            if (this.world.audio) Object.assign(this.world.audio.drive, motor);
          }
        }
        this.world.angle = pose.angle;
        this.world.velocity.set(pose.vx, 0, pose.vz).clampLength(0, 30);
        this.applyPose(this.world.vehicle, ramps, pose);
      }
    }

    if (this.world.ghostCar) {
      const pose =
        this.world.ghostReplay &&
        (this.world.mode === "race" || this.world.mode === "paused")
          ? replayPose(this.world.ghostReplay, this.world.time)
          : null;
      this.world.ghostCar.visible = Boolean(pose && this.world.ghostVisible);
      if (pose) this.applyPose(this.world.ghostCar, ramps, pose);
    }
    return recordedSpeed;
  }
}
