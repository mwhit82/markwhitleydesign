import type { RallyWorld } from "./world";
import { saveBest, personalReplay } from "./personal-best";
import { goldSchedule } from "./competition";
import * as T from "three";
import type { Mode } from "../rally-core/data";
import { RunRecording } from "./run-recording";
import { checkpointSplits, type Replay } from "../rally-core/replay";
import type { StageProgress } from "./stage-progress";
import type { ReplayPlayback } from "./replay-playback";
import type { RallyHaptics } from "../rally-core/controls";
import type { RenderPipeline } from "./render-pipeline";
import type { SeasonalPresentation } from "./presentation";
import type { GhostSession } from "./ghost-session";
import type { AudioSession } from "./audio-session";
import type { StageSession } from "./stage-session";
import type { VehicleSession } from "./vehicle-session";
import type { CodriverSession } from "./codriver-session";

type RaceServices = {
  progress: StageProgress;
  playback: ReplayPlayback;
  haptics: RallyHaptics;
  pipeline: RenderPipeline;
  presentation: SeasonalPresentation;
  ghosts: GhostSession;
  session: AudioSession;
  stage: StageSession;
  vehicles: VehicleSession;
  codriver: CodriverSession;
};
export class RaceFlow {
  constructor(
    private world: RallyWorld,
    private services: RaceServices,
  ) {}
  recording = new RunRecording();
  private resumeMode: "race" | "countdown" = "race";
  completeRun() {
    if (this.world.mode !== "race") return;
    if (this.world.time > 600)
      this.services.progress.markPractice("time-limit");
    const { replay, resultReplay } = this.recording.finish(
      this.world,
      this.world.cleanRun,
    );
    this.world.resultReplay = resultReplay;
    this.world.replayClock = 0;
    const personalBest =
      this.world.cleanRun &&
      (!this.world.best || this.world.time < this.world.best);
    this.world.audio?.finishResult(this.world.cleanRun, Boolean(personalBest));
    if (personalBest) {
      this.world.best = this.world.time;
      saveBest(this.world, this.world.best, replay);
      this.world.callbacks.best(this.world.best);
    }
    this.world.callbacks.finish?.(
      this.world.time,
      this.world.cleanRun ? this.recording.trace : [],
      replay,
      {
        eligible: this.world.cleanRun,
        reasons: [...this.services.progress.reasons],
      },
    );
    this.world.arrival = 0;
    this.world.arrivalFrom.copy(this.world.vehicle.position);
    this.world.arrivalAngle = this.world.angle;
    this.world.velocity.set(0, 0, 0);
    this.setMode("celebrating");
  }
  skipCelebration() {
    if (this.world.mode !== "celebrating") return;
    this.world.vehicle.position.copy(this.world.atmosphere.layout.center);
    this.world.vehicle.rotation.set(0, this.world.atmosphere.layout.angle, 0);
    this.world.velocity.set(0, 0, 0);
    this.world.atmosphere.celebrate();
    this.setMode("finished");
  }
  setMode(mode: Mode, freshRun = false) {
    if (mode !== "finished") this.services.playback.stop();
    if (!(this.world.mode === "countdown" && mode === "race")) {
      this.world.keys.clear();
      this.world.driveInput?.reset();
      this.world.touchSteer = 0;
      this.world.touchHeld = false;
      this.world.touchActive = false;
    }
    this.services.haptics.stop();
    this.services.codriver.onMode(mode);
    this.world.miniature?.setGarage?.(mode === "garage");
    this.services.pipeline?.changeMode(mode, freshRun);
    this.world.mode = mode;
    this.services.presentation?.sound.changeMode(mode, freshRun);
    this.world.audio?.setMode(mode);
    this.world.callbacks.mode(mode);
    if (mode === "finished") void this.services.ghosts.prepare();
  }
  private goldTimes: number[] = [];
  private referenceTimes: number[] = [];
  private buildReference(replay: Replay | null) {
    this.world.startBest = this.world.best;
    this.referenceTimes = [];
    if (!this.world.best || !replay) return;
    // Resample the PB by distance just once, even when racing another ghost.
    let last = 0,
      t = 0;
    this.referenceTimes[0] = 0;
    for (const [time, x, z] of replay.samples) {
      const p = this.world.routeProgress({ x, z });
      if (p <= last) continue;
      for (let i = Math.floor(last) + 1; i <= p; i++)
        this.referenceTimes[i] = t + ((time - t) * (i - last)) / (p - last);
      last = p;
      t = time;
    }
    for (let i = this.referenceTimes.length; i < this.world.points.length; i++)
      this.referenceTimes[i] = this.world.best;
  }
  // Restrict pace to the active gate corridor on hairpins and parallel roads.
  paceIndex() {
    const w = this.world;
    if (w.mode !== "race" || !w.cleanRun || w.selection.yard) return;
    const start = w.checkpoints[w.checkpoint - 1] ?? 0;
    const end = w.checkpoints[w.checkpoint] ?? w.points.length - 1;
    return T.MathUtils.clamp(w.routeProgress(w.vehicle.position), start, end);
  }
  private compare(times: number[], p?: number) {
    if (p === undefined || !times.length) return;
    const i = Math.floor(p);
    return (
      this.world.time -
      T.MathUtils.lerp(
        times[i],
        times[Math.min(i + 1, times.length - 1)],
        p - i,
      )
    );
  }
  goldDelta(p = this.paceIndex()) {
    return this.compare(this.goldTimes, p);
  }
  liveDelta(p = this.paceIndex()) {
    return this.compare(this.referenceTimes, p);
  }
  private clearFeedback() {
    this.services.codriver.clear();
    this.services.progress.reset();
    this.world.recoveryPenalty = 0;
    this.world.startBest = null;
    this.world.flightTime = 0;
    this.goldTimes.length = 0;
    this.referenceTimes = [];
    this.recording = new RunRecording();
    this.services.presentation?.clearTyres();
    this.services.stage.effects.reset();
    this.world.resultReplay = null;
    this.world.replayClock = 0;
    this.world.checkpointEffects?.reset();
    this.world.callbacks.checkpoints?.([]);
    this.world.callbacks.practice?.([]);
  }
  private resumeAudio() {
    void this.world
      .ensureAudio()
      .catch(() => this.services.session.audioFailed());
  }
  start() {
    this.world.uiCue(this.world.mode === "garage" ? "start" : "restart");
    if (this.world.selection.yard) {
      this.clearFeedback();
      this.world.time = 0;
      this.world.resetPosition();
      this.setMode("race", true);
      this.resumeAudio();
      return;
    }
    const retry =
      this.world.mode === "finished" || this.world.mode === "paused";
    this.setMode("countdown", true);
    this.clearFeedback();

    this.services.codriver.start(this.services.stage.ramps);
    this.world.time = 0;
    this.world.countdown = retry ? 1 : 3;
    this.world.atmosphere.reset();
    const personal =
      this.world.ghostSource === "personal" &&
      !this.world.challenge &&
      this.world.ghostReplay
        ? this.world.ghostReplay
        : this.world.best ||
            (this.world.ghostSource === "off" && !this.world.challenge)
          ? personalReplay(this.world)
          : null;
    this.buildReference(personal);
    goldSchedule(this.world.selection, this.world.points, this.goldTimes);
    const reference = this.services.ghosts.reference(personal);
    this.services.progress.splitReference = reference
      ? checkpointSplits(reference)
      : [];

    this.services.ghosts.cancelPending();
    if (this.world.ghostSource !== "off" && !this.world.ghostReplay)
      this.world.callbacks.ghost?.("No ghost for this attempt");
    this.world.callbacks.start?.();
    this.world.resetPosition();
    this.resumeAudio();
  }
  garage() {
    this.world.miniature.set(this.world.miniature.graphics);
    this.world.cancelPreparation();
    this.clearFeedback();
    this.world.atmosphere.reset();
    this.setMode("garage");
    this.services.vehicles.retry();
    this.services.ghosts.clear();
    this.world.resetPosition();
    this.resumeAudio();
  }
  pause() {
    if (this.world.mode === "paused") {
      this.setMode(this.resumeMode);
      this.resumeAudio();
    } else if (this.world.mode === "race" || this.world.mode === "countdown") {
      this.resumeMode = this.world.mode;
      this.setMode("paused");
    }
  }
}
