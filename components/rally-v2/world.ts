import { saveBest, personalReplay } from "./personal-best";
import { readPreference, savePreference } from "./preferences";
import { ControlSampler } from "./control-sampler";

import { WorldLoop } from "./world-loop";
import { RenderPipeline } from "./render-pipeline";
import { stageCalls, rejoin, nextTurn, type Turn } from "./navigation";
import { ReplayPlayback } from "./replay-playback";
import { StageSession } from "./stage-session";
import { VehicleSession } from "./vehicle-session";
import type { Site } from "./landmarks";
import { DriveInput } from "./drive-input";
import { RacePreparation } from "./race-preparation";
import { RaceSimulation } from "./race-simulation";
import { Crest } from "./crest";
import { CameraRig } from "./camera-rig";
import type { Graphics, MiniatureRenderer } from "./miniature";
import { releaseVisual } from "../rally-core/visual-resources";
import { GhostSession } from "./ghost-session";
import { paceNotes, PaceScheduler } from "../rally-core/codriver";
import * as T from "three";
import { rampHeight } from "./scenery";
import {
  RallyHaptics,
  defaultControls,
  type ControlSettings,
} from "../rally-core/controls";
import type { WeatherParticles } from "../rally-core/conditions";
import type { CheckpointEffects } from "../rally-core/checkpoint-effects";
import {
  type CheckpointNotice,
  type Eligibility,
  type RunReason,
} from "../rally-core/checkpoints";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Mode } from "../rally-core/data";
import { AudioSession } from "./audio-session";
import { StageProgress } from "./stage-progress";
import { RunRecording } from "./run-recording";
import {
  initialStage,
  checkpointIndices,
  type StageSelection,
} from "../rally-core/stages";
import type { Atmosphere } from "./atmosphere";
import {
  type Replay,
  type GhostSource,
  checkpointSplits,
} from "../rally-core/replay";
type SampledControls = ReturnType<ControlSampler["sample"]>;
type Callbacks = {
  preparation?: (text: string) => void;
  subtitle?: (text: string) => void;
  stats: (s: import("./hud-store").RaceStats) => void;
  mode: (m: Mode) => void;
  pad: (s: string) => void;
  select: (i: number) => void;
  best: (n: number | null) => void;
  track?: (title: string) => void;
  vehicleLoading?: (busy: boolean) => void;
  audioError?: () => void;
  audioPlayback?: (active: boolean) => void;
  start?: () => void;
  finish?: (
    time: number,
    trace: number[][],
    replay: Replay | undefined,
    eligibility: Eligibility,
  ) => void;
  checkpoints?: (notices: CheckpointNotice[]) => void;
  practice?: (reasons: RunReason[]) => void;
  menu?: (
    action: "next" | "previous" | "activate" | "back" | "left" | "right",
  ) => void;
  ghost?: (status: string) => void;
  ghostVisibility?: (visible: boolean) => void;
};
export class RallyWorld {
  private readonly vehicles: VehicleSession;
  private readonly stage: StageSession;
  private readonly preparation: RacePreparation;
  private viewport = { width: 1, height: 1 };
  private projectionKey = "";
  prepareRace() {
    return this.preparation.prepare(this.vehicles.pending);
  }
  cancelPreparation() {
    this.preparation.cancel();
  }
  requestStart() {
    return this.preparation.requestStart(this.vehicles.pending);
  }
  codriverEnabled = true;
  private pace: PaceScheduler | null = null;
  private routeDistances: number[] = [];
  private subtitleUntil = 0;
  private subtitleText = "";
  private showSubtitle(text: string) {
    if (text !== this.subtitleText) {
      this.subtitleText = text;
      this.callbacks.subtitle?.(text);
    }
  }
  private readonly simulation: RaceSimulation;
  private returning = false;
  private guidance(): Turn | undefined {
    if (!this.pace) return;
    const back = rejoin(
      this.points,
      this.checkpoints,
      this.checkpoint,
      this.vehicle.position,
      Math.abs(this.camera.matrixWorld.elements[9]),
    );
    if (this.returning !== !!back) {
      this.returning = !!back;
      if (back) {
        this.audio?.stopVoice();
        this.showSubtitle("");
      } else this.pace.resync(this.paceDistance(), true);
    }
    if (back)
      return {
        side: "right",
        grade: 0,
        metres: back.metres,
        returnAngle: back.angle,
      };
    return nextTurn(
      this.pace.notes,
      this.paceDistance(),
      this.velocity.length(),
    );
  }
  private paceDistance() {
    const index = Math.max(
        0,
        Math.min(650, this.routeProgress(this.vehicle.position)),
      ),
      i = Math.floor(index);
    return (
      (this.routeDistances[i] ?? 0) +
      ((this.routeDistances[Math.min(650, i + 1)] ?? 0) -
        (this.routeDistances[i] ?? 0)) *
        (index - i)
    );
  }
  toggleCodriver() {
    this.codriverEnabled = !this.codriverEnabled;
    savePreference("rally-codriver", String(this.codriverEnabled));
    this.audio?.stopVoice();
    this.showSubtitle("");
    this.pace?.resync(this.paceDistance());
  }
  controls: ControlSettings = { ...defaultControls };
  readonly driveInput = new DriveInput();
  touchSteer = 0;
  touchHeld = false;
  touchActive = false;
  private haptics = new RallyHaptics();
  inFlight = false;
  readonly crest = new Crest();
  private floor = (x: number, z: number) =>
    Math.max(
      this.roadHeightAt(x, z) + 0.04,
      this.presentation?.groundAt(x, z) ?? 0,
    );
  roadHeightAt(x: number, z: number) {
    return this.stage.roadHeightAt(x, z);
  }
  passAt(station: number) {
    return this.stage.passAt(station);
  }
  recoveryPenalty = 0;
  sites: Site[] = [];
  obstacles: {
    x: number;
    z: number;
    radius: number;
  }[] = [];
  scene = new T.Scene();
  camera = new T.OrthographicCamera();
  renderer: T.WebGLRenderer;
  root = new T.Group();
  vehicle = new T.Group();
  private readonly pipeline: RenderPipeline;
  private readonly loop: WorldLoop;
  readonly miniature: MiniatureRenderer;
  get performanceSession() {
    return this.pipeline?.performanceSession;
  }
  showPerformance(enabled: boolean) {
    this.pipeline.showPerformance(enabled);
  }
  setGraphics(g: Graphics) {
    this.miniature.set(g);
    this.resize();
  }
  mode: Mode = "garage";
  selected = 0;
  time = 0;
  countdown = 3;
  private progress: StageProgress;
  get checkpoint() {
    return this.progress.checkpoint;
  }
  get sectorGates() {
    return this.progress.sectorGates;
  }
  get cleanRun() {
    return this.progress.cleanRun;
  }
  resultReplay: Replay | null = null;
  replayClock = 0;
  captureFrame?: () => void;
  cinematic = true;
  private readonly playback: ReplayPlayback;
  get directing() {
    return this.cinematic && this.playback.watching && !this.atmosphere.reduced;
  }
  get replayEnabled() {
    return this.playback.enabled;
  }
  get director() {
    return this.playback.director;
  }
  points: T.Vector3[] = [];
  checkpoints: number[];
  keys = new Set<string>();
  private readonly sampler = new ControlSampler();
  velocity = new T.Vector3();
  angle = 0;
  rpm = 950;
  limited = false;
  report = 0;
  best: number | null = null;
  private readonly session: AudioSession;
  get audio() {
    return this.session?.audio;
  }
  get muted() {
    return this.session?.muted ?? false;
  }
  disposed = false;
  selection: StageSelection = { ...initialStage };
  precipitation: WeatherParticles | null = null;
  checkpointEffects!: CheckpointEffects;
  resumeMode: "race" | "countdown" = "race";
  menuOpen = false;
  atmosphere!: Atmosphere;
  arrival = 0;
  arrivalFrom = new T.Vector3();
  arrivalAngle = 0;
  challenge?: {
    run: Replay;
    name: string;
  };
  private readonly ghosts: GhostSession;
  get ghostSource() {
    return this.ghosts.source;
  }
  get ghostCar() {
    return this.ghosts.car;
  }
  get ghostReplay() {
    return this.ghosts.replay;
  }
  get ghostVisible() {
    return this.ghosts.visible;
  }
  set ghostVisible(value: boolean) {
    this.ghosts.visible = value;
  }
  private recording = new RunRecording();
  constructor(
    public host: HTMLDivElement,
    public callbacks: Callbacks,
    private presentation: import("./presentation").SeasonalPresentation,
  ) {
    this.progress = new StageProgress(callbacks);
    this.simulation = new RaceSimulation(this, presentation, this.floor);
    this.playback = new ReplayPlayback(
      this,
      presentation,
      this.floor,
      (x, z, y) => this.stage.playbackHeight(x, z, y),
      () => this.stage.effects.clearDust(),
    );
    this.selection = { ...presentation.initial };
    presentation.sound.onTrack = callbacks.track;
    this.session = new AudioSession(this, presentation.sound);
    this.pipeline = new RenderPipeline(
      host,
      this.scene,
      this.camera,
      this.root,
    );
    this.renderer = this.pipeline.renderer;
    this.miniature = this.pipeline.miniature;
    this.checkpoints = [...checkpointIndices];
    this.ghosts = new GhostSession(this);
    this.preparation = new RacePreparation(
      this,
      presentation,
      this.ghosts,
      this.session,
    );
    this.vehicles = new VehicleSession(
      this,
      presentation,
      this.simulation,
      this.ghosts,
    );
    this.stage = new StageSession(
      this,
      presentation,
      this.pipeline,
      this.vehicles,
      this.ghosts,
      this.progress,
      this.floor,
    );
    this.stage.mount();
    this.loop = new WorldLoop(this, this.updateFrame);
    this.codriverEnabled = readPreference("rally-codriver") !== "false";
    this.session.start();
    this.loop.start();
  }
  material(color: string) {
    return new T.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0 });
  }
  box(
    w: number,
    h: number,
    d: number,
    color: string,
    x = 0,
    y = 0,
    z = 0,
    parent: T.Object3D = this.root,
  ) {
    const mesh = new T.Mesh(
      this.miniature.mobile
        ? new T.BoxGeometry(w, h, d)
        : new RoundedBoxGeometry(w, h, d, 2, 0.12),
      this.material(color),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  configure(selection: StageSelection) {
    this.stage.configure(selection);
  }
  routeProgress(p: { x: number; z: number }) {
    return this.stage.routeProgress(p);
  }
  nearest(x: number, z: number) {
    return this.stage.nearest(x, z);
  }
  release(group: T.Object3D) {
    releaseVisual(group);
  }
  choose(index: number) {
    this.vehicles.choose(index);
  }
  toggleGhost() {
    this.ghosts.toggle();
  }
  setGhost(source: GhostSource) {
    this.cancelPreparation();
    this.ghosts.select(source);
    if (this.mode === "garage") void this.prepareRace();
  }
  completeRun() {
    if (this.mode !== "race") return;
    if (this.time > 600) this.progress.markPractice("time-limit");
    const { replay, resultReplay } = this.recording.finish(this, this.cleanRun);
    this.resultReplay = resultReplay;
    this.replayClock = 0;
    const personalBest = this.cleanRun && (!this.best || this.time < this.best);
    this.audio?.finishResult(this.cleanRun, Boolean(personalBest));
    if (personalBest) {
      this.best = this.time;
      saveBest(this, this.best, replay);
      this.callbacks.best(this.best);
    }
    this.callbacks.finish?.(
      this.time,
      this.cleanRun ? this.recording.trace : [],
      replay,
      { eligible: this.cleanRun, reasons: [...this.progress.reasons] },
    );
    this.arrival = 0;
    this.arrivalFrom.copy(this.vehicle.position);
    this.arrivalAngle = this.angle;
    this.velocity.set(0, 0, 0);
    this.setMode("celebrating");
  }
  skipCelebration() {
    if (this.mode !== "celebrating") return;
    this.vehicle.position.copy(this.atmosphere.layout.center);
    this.vehicle.rotation.set(0, this.atmosphere.layout.angle, 0);
    this.velocity.set(0, 0, 0);
    this.atmosphere.celebrate();
    this.setMode("finished");
  }
  setMode(mode: Mode, freshRun = false) {
    if (mode !== "finished") this.playback.stop();
    if (!(this.mode === "countdown" && mode === "race")) {
      this.keys.clear();
      this.driveInput?.reset();
      this.touchSteer = 0;
      this.touchHeld = false;
      this.touchActive = false;
    }
    this.haptics.stop();
    if (mode !== "race") this.showSubtitle("");
    if (mode === "race" && this.mode === "paused")
      this.pace?.resync(this.paceDistance());
    this.miniature?.setGarage?.(mode === "garage");
    this.pipeline?.changeMode(mode, freshRun);
    this.mode = mode;
    this.presentation?.sound.changeMode(mode, freshRun);
    this.audio?.setMode(mode);
    this.callbacks.mode(mode);
    if (mode === "finished") void this.ghosts.prepare();
  }
  toggleReplay() {
    this.playback.toggleReplay();
  }
  freezeReplay(value: boolean) {
    this.playback.freezeReplay(value);
  }
  highlight() {
    return this.playback.highlight();
  }
  seekReplay(time: number) {
    this.playback.seekReplay(time);
  }
  setReplayView(watch: boolean) {
    return this.playback.setReplayView(watch);
  }
  flightTime = 0;
  startBest: number | null = null;
  private referenceTimes: number[] = [];
  private buildReference(replay: Replay | null) {
    this.startBest = this.best;
    this.referenceTimes = [];
    if (!this.best || !replay) return;
    // Resample the PB by distance just once, even when racing another ghost.
    let last = 0,
      t = 0;
    this.referenceTimes[0] = 0;
    for (const [time, x, z] of replay.samples) {
      const p = this.routeProgress({ x, z });
      if (p <= last) continue;
      for (let i = Math.floor(last) + 1; i <= p; i++)
        this.referenceTimes[i] = t + ((time - t) * (i - last)) / (p - last);
      last = p;
      t = time;
    }
    for (let i = this.referenceTimes.length; i <= 650; i++)
      this.referenceTimes[i] = this.best;
  }
  private liveDelta() {
    if (!this.referenceTimes.length || !this.cleanRun || this.mode !== "race")
      return;
    const p = Math.max(0, this.routeProgress(this.vehicle.position)),
      i = Math.min(649, Math.floor(p));
    return (
      this.time -
      T.MathUtils.lerp(
        this.referenceTimes[i],
        this.referenceTimes[i + 1],
        p - i,
      )
    );
  }
  clearFeedback() {
    this.returning = false;
    this.progress = new StageProgress(this.callbacks);
    this.flightTime = 0;
    this.referenceTimes = [];
    this.recording = new RunRecording();
    this.presentation?.clearTyres();
    this.stage.effects.reset();
    this.resultReplay = null;
    this.replayClock = 0;
    this.checkpointEffects?.reset();
    this.callbacks.checkpoints?.([]);
    this.callbacks.practice?.([]);
  }
  private readonly rig = new CameraRig();
  resetPosition() {
    this.rig?.reset();
    this.crest?.reset();
    this.simulation?.reset();

    this.presentation?.recover();
    this.stage.effects.surface.drag.reset();
    if (this.mode === "race" && !this.selection.yard) {
      this.progress.markPractice("car-recovered");
      this.time += 1.5;
      this.recoveryPenalty += 1.5;
      this.callbacks.pad(
        `RECOVER +1.50s · Total penalty +${this.recoveryPenalty.toFixed(2)}s · Practice run`,
      );
    }
    const idx = this.checkpoint ? this.checkpoints[this.checkpoint - 1] : 0;
    const p = this.points[idx],
      next = this.points[Math.min(idx + 3, 650)];
    this.vehicle.position.copy(p);
    this.vehicle.position.y = rampHeight(idx, this.stage.ramps) + 0.08;
    this.angle = Math.atan2(next.x - p.x, next.z - p.z);
    this.vehicle.rotation.set(0, this.angle, 0, "XYZ");
    this.velocity.set(0, 0, 0);
    this.rpm = 950;
    this.limited = false;
    this.audio?.stopVoice();
    this.showSubtitle("");
    this.pace?.resync(this.paceDistance());
  }
  uiCue(kind: "select" | "start" | "restart" = "select") {
    if (!this.muted) this.audio?.cue(kind);
  }
  start() {
    this.uiCue(this.mode === "garage" ? "start" : "restart");
    if (this.selection.yard) {
      this.clearFeedback();
      this.time = 0;
      this.resetPosition();
      this.setMode("race", true);
      void this.ensureAudio().catch(() => this.session.audioFailed());
      return;
    }
    const retry = this.mode === "finished" || this.mode === "paused";
    this.setMode("countdown", true);
    this.clearFeedback();
    this.routeDistances = [0];
    for (let i = 1; i < this.points.length; i++)
      this.routeDistances.push(
        this.routeDistances[i - 1] +
          this.points[i].distanceTo(this.points[i - 1]),
      );
    this.pace = new PaceScheduler(
      this.selection.tour && !this.selection.yard
        ? stageCalls(this.points, this.routeDistances, this.stage.ramps)
        : paceNotes(this.selection),
    );
    this.time = 0;
    this.recoveryPenalty = 0;
    this.countdown = retry ? 1 : 3;
    this.atmosphere.reset();
    const personal =
      this.ghostSource === "personal" && !this.challenge && this.ghostReplay
        ? this.ghostReplay
        : this.best || (this.ghostSource === "off" && !this.challenge)
          ? personalReplay(this)
          : null;
    this.buildReference(personal);
    const reference = this.ghosts.reference(personal);
    this.progress.splitReference = reference ? checkpointSplits(reference) : [];

    this.ghosts.cancelPending();
    if (this.ghostSource !== "off" && !this.ghostReplay)
      this.callbacks.ghost?.("No ghost for this attempt");
    this.callbacks.start?.();
    this.resetPosition();
    this.setMode("countdown");
    void this.ensureAudio().catch(() => this.session.audioFailed());
  }
  garage() {
    this.miniature.set(this.miniature.graphics);
    this.cancelPreparation();
    this.clearFeedback();
    this.atmosphere.reset();
    this.setMode("garage");
    this.vehicles.retry();
    this.ghosts.clear();
    this.resetPosition();
    void this.ensureAudio().catch(() => this.session.audioFailed());
  }
  pause() {
    if (this.mode === "paused") {
      this.setMode(this.resumeMode);
      void this.ensureAudio().catch(() => this.session.audioFailed());
    } else if (this.mode === "race" || this.mode === "countdown") {
      this.resumeMode = this.mode;
      this.setMode("paused");
    }
  }
  sound(muted: boolean) {
    return this.session.sound(muted);
  }
  get musicVolume() {
    return this.presentation?.sound.volume ?? 1;
  }
  setMusicVolume(value: number) {
    this.presentation?.sound.setVolume(value);
  }
  get musicEnabled() {
    return this.presentation?.sound.musicEnabled ?? false;
  }
  setMusic(enabled: boolean) {
    this.presentation?.sound.setMusic(enabled);
  }
  unlockAudio() {
    this.session.unlockAudio();
  }
  ensureAudio() {
    return this.session.ensureAudio();
  }
  keydown = (event: KeyboardEvent) => {
    if (!event.repeat) this.unlockAudio();
    if (event.code === "Escape") {
      event.preventDefault();
      if (
        this.menuOpen ||
        this.mode === "paused" ||
        this.mode === "garage" ||
        this.mode === "finished"
      )
        this.callbacks.menu?.("back");
      else this.pause();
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
    this.keys.add(event.code);
    if (event.repeat) return;
    if (
      this.mode === "celebrating" &&
      (event.code === "Enter" || event.code === "Space")
    ) {
      this.skipCelebration();
      return;
    }
    if (event.code === "KeyG") {
      this.toggleGhost();
      return;
    }
    if (this.mode === "garage") {
      if (event.code === "ArrowLeft") this.choose(this.selected - 1);
      if (event.code === "ArrowRight") this.choose(this.selected + 1);
      if (event.code === "Enter") {
        void this.requestStart();
      }
    } else if (event.code === "Escape") this.pause();
    else if (event.code === "KeyR" && this.mode === "race")
      this.resetPosition();
    else if (
      event.code === "Enter" &&
      this.mode === "finished" &&
      !this.playback.watching
    )
      this.start();
  };
  keyup = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };
  blur = () => {
    this.keys.clear();
    this.driveInput?.reset();
    if (this.mode === "race" || this.mode === "countdown") this.pause();
  };
  visibility = () => {
    this.performanceSession?.interrupt();
    if (document.hidden) {
      this.audio?.pause();
      this.blur();
    } else if (this.mode !== "paused")
      void this.ensureAudio().catch(() => this.session.audioFailed());
  };
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.viewport = { width: w, height: h };
    this.projectionKey = "";

    this.miniature.resize(w, h);
    const span = this.mode === "garage" ? 17 : 31;
    this.camera.left = (-span * w) / h;
    this.camera.right = (span * w) / h;
    this.camera.top = span;
    this.camera.bottom = -span;
    this.camera.near = 0.1;
    this.camera.far = 350;
    this.camera.updateProjectionMatrix();
  }
  private updateCodriver() {
    if (
      this.mode === "race" &&
      !this.selection.yard &&
      this.codriverEnabled &&
      !this.returning
    ) {
      const note = this.pace?.update(
        this.paceDistance(),
        this.velocity.length(),
        this.time,
        true,
      );
      if (note) {
        this.showSubtitle(note.text);
        this.subtitleUntil = this.time + Math.max(2.5, note.clips.length * 1.7);
        if (!this.muted) {
          this.audio?.speak(note.clips);
          if (this.audio) this.pipeline.metrics.voice(this.audio.diagnostics);
        }
      }
      if (this.time >= this.subtitleUntil) this.showSubtitle("");
    }
  }
  private reportStats(now: number, dt: number, recordedSpeed?: number) {
    if (
      now - this.report > 70 ||
      (this.playback.watching && this.replayClock <= dt)
    ) {
      this.report = now;
      this.callbacks.stats({
        playhead: this.playback.watching ? this.replayClock : undefined,
        turn:
          this.mode === "race" && this.pace && !this.selection.yard
            ? this.guidance()
            : undefined,
        delta: this.liveDelta(),
        time: this.time,
        speed: Math.round((recordedSpeed ?? this.velocity.length()) * 4),
        rpm: Math.round(this.rpm / 50) * 50,
        limited: this.limited,
        progress: this.checkpoint / this.checkpoints.length,
        count: Math.ceil(this.countdown),
      });
    }
  }
  private updateInputFeedback(
    now: number,
    dt: number,
    { steer, throttle, brake, hand }: SampledControls,
    pad?: Gamepad | null,
  ) {
    this.haptics.update(
      now,
      dt,
      this.controls.haptics,
      this.mode === "race",
      this.velocity.length(),
      steer,
      pad ?? undefined,
      this.touchActive,
      this.crest.impact,
    );
    if (this.audio) {
      // Publish telemetry only; the audio mixer runs independently at 20 Hz.
      this.audio.crowdDistance = this.atmosphere.crowdDistance(
        this.vehicle.position,
      );
      this.audio.drive.speed = this.velocity.length();
      this.audio.drive.throttle = throttle;
      this.audio.drive.brake = brake;
      this.audio.drive.corner = Math.abs(steer);
      this.audio.drive.rpm = this.rpm;
      this.audio.drive.limited = this.limited;
      this.audio.drive.sliding =
        hand || (Math.abs(steer) > 0.6 && this.velocity.length() > 8);
    }
  }
  private updateFrame = (now: number, frameDt: number) => {
    this.stage.beginFrame();
    this.pipeline.metrics.cpuStart();
    const dt = this.playback.elapsed(frameDt);
    const pad = navigator.getGamepads?.()?.find((p) => p?.connected);
    const controls = this.sampler.sample(this, dt, pad);
    this.updateInputFeedback(now, dt, controls, pad);
    this.simulation.step(
      this.stage.effects.surface,
      this.recording,
      this.progress,
      !!this.stage.ramps[0]?.compact,
      controls,
      dt,
    );
    const recordedSpeed = this.playback.step(
      dt,
      controls,
      this.recording,
      this.stage.ramps,
    );

    const { steer, hand, brake } = controls;
    this.updateCodriver();
    this.progress.tick(dt, this.mode === "paused");
    const replaying = this.mode === "finished" && this.replayEnabled;
    const effectDt = this.mode === "paused" ? 0 : dt;
    const braking = (this.mode === "race" || replaying) && brake > 0.05;
    this.stage.effects.update(now, effectDt, replaying, steer, hand);

    this.vehicles.updateLights(braking, replaying, hand);
    this.rig.update(
      this,
      this.viewport,
      this.playback.watching,
      this.director,
      this.floor,
      now,
      dt,
    );
    this.resizeCamera();
    this.reportStats(now, dt, recordedSpeed);
    const activeCamera = this.camera;
    this.vehicles.update(dt, steer, braking);
    this.pipeline.begin(frameDt, this.mode, this.selection);
    this.presentation?.update(
      this,
      activeCamera,
      effectDt,
      braking || hand,
      steer,
      hand,
    );
    this.pipeline.render(activeCamera, frameDt, this.mode, replaying);
    this.captureFrame?.();
    this.vehicles.afterRender();
  };
  resizeCamera() {
    const span = this.mode === "garage" ? 17 : 31,
      ratio = this.viewport.width / Math.max(1, this.viewport.height);
    const key = span + "," + ratio + "," + this.camera.zoom;
    if (key === this.projectionKey) return;
    this.projectionKey = key;
    this.camera.left = -span * ratio;
    this.camera.right = span * ratio;
    this.camera.top = span;
    this.camera.bottom = -span;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.haptics.stop();
    this.loop.dispose();
    this.stage.clear();
    this.pipeline.dispose();
    this.session.dispose();
  }
}
