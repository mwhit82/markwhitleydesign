import { RaceClock } from "./race-clock";
import { RaceFlow } from "./race-flow";
import { CheckpointRecovery } from "./checkpoint-recovery";
import { CodriverSession } from "./codriver-session";
import { InputSession } from "./input-session";
import { FrameStats } from "./frame-stats";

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
import { CameraViewport } from "./camera-viewport";
import { MeshBuilder } from "./mesh-builder";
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
  private readonly viewport: CameraViewport;
  readonly meshes: MeshBuilder;
  prepareRace() {
    if (!this.stage.mounted) return Promise.resolve(false);
    return this.preparation.prepare(this.vehicles.pending);
  }
  prepareRetry() {
    this.preparation.refreshGhost();
  }
  cancelPreparation() {
    this.preparation.cancel();
  }
  requestStart() {
    if (!this.stage.mounted) return Promise.resolve();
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
  showPerformance(enabled: boolean, silent = false) {
    this.pipeline.showPerformance(enabled, silent);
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
  get watchingReplay() {
    return this.playback.watching;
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
  private readonly input: InputSession;
  private readonly stats: FrameStats;
  blur() {
    this.input.blur();
  }
  velocity = new T.Vector3();
  angle = 0;
  gear = 1;
  rpm = 950;
  limited = false;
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
  readonly checkpointPanels = new Map<string, T.CanvasTexture>();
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
      () => this.stats.invalidate(),
    );
    this.selection = { ...presentation.initial };
    presentation.sound.onTrack = (title) => {
      this.performanceSession?.audioEvent("music change");
      callbacks.track?.(title);
    };
    this.session = new AudioSession(this, presentation.sound);
    this.pipeline = new RenderPipeline(
      host,
      this.scene,
      this.camera,
      this.root,
    );
    this.renderer = this.pipeline.renderer;
    this.miniature = this.pipeline.miniature;
    this.viewport = new CameraViewport(this.camera, this.miniature);
    this.meshes = new MeshBuilder(this.root, this.miniature.mobile);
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
    this.input = new InputSession(
      this,
      this.playback,
      this.session,
      this.haptics,
    );
    this.stats = new FrameStats(this, this.playback, this.codriver, this.flow);
    this.loop = new WorldLoop(this, this.updateFrame, this.input);
    this.renderer.domElement.addEventListener("webglcontextlost", this.lost);
    this.renderer.domElement.addEventListener(
      "webglcontextrestored",
      this.restored,
    );
    this.session.start();
  }
  async initialize() {
    if (await this.stage.configure(this.selection)) this.loop.start();
  }
  configure(selection: StageSelection, car?: number) {
    return this.stage.configure(selection, car).catch(() => {
      this.callbacks.pad(
        "Stage could not load. Choose a destination to retry.",
      );
      return false;
    });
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
    this.stage.selectCar(index);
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
    this.clock.reset();
    const rejoin = this.mode === "race" && !this.selection.yard;
    if (rejoin) this.flow.recording.beforeRejoin(this);
    this.recovery.resetPosition();
    if (rejoin) this.flow.recording.recover(this, this.checkpoint);
    this.previousPosition.copy(this.vehicle.position);
    this.previousRotation.copy(this.vehicle.quaternion);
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
  resize() {
    this.viewport.resize(this.host, this.mode);
  }
  private contextLost = false;
  private lost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.input.blur();
    this.callbacks.pad("Graphics interrupted");
  };
  private restored = () => {
    this.preparation.resetTextures();
    this.contextLost = false;
    this.resize();
    this.callbacks.pad("Graphics restored");
  };
  private clock = new RaceClock();
  private previousPosition = new T.Vector3();
  private actualPosition = new T.Vector3();
  private previousRotation = new T.Quaternion();
  private actualRotation = new T.Quaternion();
  private updateFrame = (now: number, frameDt: number) => {
    if (!this.stage.mounted || this.contextLost) return;
    const countdown = this.mode === "countdown";
    const diagnostics = countdown || this.mode === "race" ? this.performanceSession : undefined;
    diagnostics?.beginFrame(performance.now(), now);
    this.stage.beginFrame();
    this.pipeline.metrics.cpuStart();
    const dt =
      this.mode === "finished"
        ? this.playback.elapsed(frameDt)
        : Math.min(frameDt, 0.1);
    const controls = this.input.sample(now, dt);
    const racing = this.mode === "race" || this.mode === "countdown";
    const ticks = racing ? this.clock.advance(frameDt) : 1;
    if (!racing) {
      this.clock.reset();
      this.previousPosition.copy(this.vehicle.position);
      this.previousRotation.copy(this.vehicle.quaternion);
    }
    if (this.mode === "race" && this.clock.lost > 0) {
      if (!this.selection.yard) this.flow.recording.hold(this, this.clock.lost);
      this.time += this.clock.lost;
    }
    for (let i = 0; i < ticks; i++) {
      if (i === ticks - 1 && racing) {
        this.previousPosition.copy(this.vehicle.position);
        this.previousRotation.copy(this.vehicle.quaternion);
      }
      this.simulation.step(
        this.stage.effects.surface,
        this.flow.recording,
        this.progress,
        !!this.stage.ramps[0]?.compact,
        controls,
        racing ? RaceClock.tick : dt,
      );
    }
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
      this.viewport.dimensions,
      this.playback.watching,
      this.director,
      this.floor,
      now,
      dt,
    );
    this.viewport.project(this.mode);
    this.stats.publish(now, dt, recordedSpeed);
    const activeCamera = this.camera;
    // Interpolate only the rendered transform. Physics, timing and recordings
    // always see the authoritative pose, including after a recovery.
    const interpolate = this.mode === "race" && racing;
    if (interpolate) {
      const alpha = this.clock.remainder / RaceClock.tick;
      this.actualPosition.copy(this.vehicle.position);
      this.actualRotation.copy(this.vehicle.quaternion);
      this.vehicle.position.lerpVectors(
        this.previousPosition,
        this.actualPosition,
        alpha,
      );
      this.vehicle.quaternion.slerpQuaternions(
        this.previousRotation,
        this.actualRotation,
        alpha,
      );
    }
    try {
      this.vehicles.update(dt, steer, braking);
      const sceneStart = diagnostics ? performance.now() : 0;
      this.pipeline.begin(frameDt, this.mode, this.selection);
      this.presentation?.update(
        this,
        activeCamera,
        effectDt,
        braking || hand,
        steer,
        hand,
      );
      const renderStart = diagnostics ? performance.now() : 0;
      this.pipeline.render(activeCamera, frameDt, this.mode, replaying);
      this.captureFrame?.();
      this.vehicles.afterRender();
      if (diagnostics && (this.mode === "race" || this.mode === "countdown")) {
        const weather = this.precipitation?.object;
        const info = this.renderer.info.render;
        diagnostics.submission(sceneStart, renderStart, info.calls, info.triangles);
        diagnostics.environment(
          weather?.visible ? weather.geometry.drawRange.count / (weather instanceof T.LineSegments ? 2 : 1) : 0,
          this.presentation.wakeInstances,
          this.renderer.shadowMap.enabled,
        );
        diagnostics.endFrame(
          performance.now(),
          !!this.ghostCar?.visible,
          this.presentation.sceneryRevision,
          this.renderer.info.programs?.length ?? 0,
          this.checkpoint,
          countdown ? (this.mode === "race" ? "go" : "countdown") : "race",
        );
      }
    } finally {
      if (interpolate) {
        this.vehicle.position.copy(this.actualPosition);
        this.vehicle.quaternion.copy(this.actualRotation);
      }
    }
  };
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.haptics.stop();
    this.renderer.domElement.removeEventListener("webglcontextlost", this.lost);
    this.renderer.domElement.removeEventListener(
      "webglcontextrestored",
      this.restored,
    );
    this.loop.dispose();
    this.stage.clear();
    for (const map of this.checkpointPanels.values()) map.dispose();
    this.checkpointPanels.clear();
    this.vehicles.dispose();
    this.pipeline.dispose();
    this.session.dispose();
  }
}
