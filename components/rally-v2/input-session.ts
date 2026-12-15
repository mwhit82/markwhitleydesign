import type { RallyWorld } from "./world";
import type { ReplayPlayback } from "./replay-playback";
import type { AudioSession } from "./audio-session";
import type { RallyHaptics } from "../rally-core/controls";
import { ControlSampler } from "./control-sampler";

type SampledControls = ReturnType<ControlSampler["sample"]>;

export class InputSession {
  private readonly sampler = new ControlSampler();
  constructor(
    private world: RallyWorld,
    private playback: ReplayPlayback,
    private session: AudioSession,
    private haptics: RallyHaptics,
  ) {}

  keydown = (event: KeyboardEvent) => {
    if (!event.repeat) this.world.unlockAudio();
    if (event.code === "Escape") {
      event.preventDefault();
      if (
        this.world.menuOpen ||
        this.world.mode === "paused" ||
        this.world.mode === "garage" ||
        this.world.mode === "finished"
      )
        this.world.callbacks.menu?.("back");
      else this.world.pause();
      return;
    }
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.matches("input,select,textarea,button,summary") ||
        target.isContentEditable)
    )
      return;
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
        event.code,
      )
    )
      event.preventDefault();
    this.world.keys.add(event.code);
    if (event.repeat) return;
    if (
      this.world.mode === "celebrating" &&
      (event.code === "Enter" || event.code === "Space")
    ) {
      this.world.skipCelebration();
      return;
    }
    if (event.code === "KeyG") {
      this.world.toggleGhost();
      return;
    }
    if (this.world.menuOpen) return;
    if (this.world.mode === "garage") {
      if (event.code === "ArrowLeft")
        this.world.choose(this.world.selected - 1);
      if (event.code === "ArrowRight")
        this.world.choose(this.world.selected + 1);
      if (event.code === "Enter") {
        void this.world.requestStart();
      }
    } else if (event.code === "KeyR" && this.world.mode === "race")
      this.world.resetPosition();
    else if (
      event.code === "Enter" &&
      this.world.mode === "finished" &&
      !this.playback.watching
    )
      this.world.callbacks.menu?.("activate");
  };
  keyup = (event: KeyboardEvent) => {
    this.world.keys.delete(event.code);
  };
  blur = () => {
    this.world.keys.clear();
    this.world.driveInput?.reset();
    if (this.world.mode === "race" || this.world.mode === "countdown")
      this.world.pause();
  };
  visibility = () => {
    this.world.performanceSession?.interrupt();
    if (document.hidden) {
      this.world.audio?.pause();
      this.blur();
    } else if (this.world.mode !== "paused")
      void this.world.ensureAudio().catch(() => this.session.audioFailed());
  };

  sample(now: number, dt: number, pads = navigator.getGamepads?.()) {
    const pad = pads?.find((p) => p?.connected);
    const controls = this.sampler.sample(this.world, dt, pad);
    // Replay may overwrite the reused sample later in the frame.
    this.updateInputFeedback(now, dt, controls, pad);
    return controls;
  }
  private updateInputFeedback(
    now: number,
    dt: number,
    { steer, throttle, brake, hand }: SampledControls,
    pad?: Gamepad | null,
  ) {
    const w = this.world,
      speed = w.velocity.length(),
      audio = w.audio;
    this.haptics.update(
      now,
      dt,
      w.controls.haptics,
      w.mode === "race",
      speed,
      steer,
      pad ?? undefined,
      w.touchActive,
      w.crest.impact,
    );
    if (audio) {
      // Publish telemetry only; the audio mixer runs independently at 20 Hz.
      audio.crowdDistance = w.atmosphere.crowdDistance(w.vehicle.position);
      audio.drive.speed = speed;
      audio.drive.throttle = throttle;
      audio.drive.brake = brake;
      audio.drive.corner = Math.abs(steer);
      audio.drive.gear = w.gear;
      audio.drive.rpm = w.rpm;
      audio.drive.limited = w.limited;
      audio.drive.sliding = hand || (Math.abs(steer) > 0.6 && speed > 8);
    }
  }
}
