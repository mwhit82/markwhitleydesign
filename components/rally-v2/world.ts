import { RaceFlow } from "./race-flow";
import { CheckpointRecovery } from "./checkpoint-recovery";
import { CodriverSession } from "./codriver-session";
import { ControlSampler } from "./control-sampler";

import { WorldLoop } from "./world-loop";
import { RenderPipeline } from "./render-pipeline";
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
import * as T from "three";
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
import {
  initialStage,
  checkpointIndices,
  type StageSelection,
} from "../rally-core/stages";
import type { Atmosphere } from "./atmosphere";
import { type Replay, type GhostSource } from "../rally-core/replay";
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
  private readonly codriver: CodriverSession;
  get codriverEnabled() {
    return this.codriver.enabled;
  }
  private readonly simulation: RaceSimulation;
  toggleCodriver() {
    this.codriver.toggle();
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
  private readonly progress: StageProgress;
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
  private readonly flow: RaceFlow;
  private readonly recovery: CheckpointRecovery;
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
    this.codriver = new CodriverSession(this, this.pipeline);
    this.recovery = new CheckpointRecovery(
      this,
      this.stage,
      this.progress,
      this.rig,
      this.simulation,
      presentation,
      this.codriver,
    );
    this.flow = new RaceFlow(this, {
      progress: this.progress,
      playback: this.playback,
      haptics: this.haptics,
      pipeline: this.pipeline,
      presentation,
      ghosts: this.ghosts,
      session: this.session,
      stage: this.stage,
      vehicles: this.vehicles,
      codriver: this.codriver,
    });
    this.stage.mount();
    this.loop = new WorldLoop(this, this.updateFrame);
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
    this.flow.completeRun();
  }
  skipCelebration() {
    this.flow.skipCelebration();
  }
  setMode(mode: Mode, freshRun = false) {
    this.flow.setMode(mode, freshRun);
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
  private readonly rig = new CameraRig();
  resetPosition() {
    this.recovery.resetPosition();
  }
  uiCue(kind: "select" | "start" | "restart" = "select") {
    if (!this.muted) this.audio?.cue(kind);
  }
  start() {
    this.flow.start();
  }
  garage() {
    this.flow.garage();
  }
  pause() {
    this.flow.pause();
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
  private reportStats(now: number, dt: number, recordedSpeed?: number) {
    if (
      now - this.report > 70 ||
      (this.playback.watching && this.replayClock <= dt)
    ) {
      this.report = now;
      this.callbacks.stats({
        playhead: this.playback.watching ? this.replayClock : undefined,
        turn: this.codriver.guidance(),
        delta: this.flow.liveDelta(),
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
      this.flow.recording,
      this.progress,
      !!this.stage.ramps[0]?.compact,
      controls,
      dt,
    );
    const recordedSpeed = this.playback.step(
      dt,
      controls,
      this.flow.recording,
      this.stage.ramps,
    );

    const { steer, hand, brake } = controls;
    this.codriver.update();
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
