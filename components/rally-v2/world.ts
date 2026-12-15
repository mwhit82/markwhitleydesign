import { ControlSampler } from "./control-sampler";
import { WorldLoop } from "./world-loop";
import { RenderPipeline } from "./render-pipeline";
import { stageCalls, rejoin, nextTurn, type Turn } from "./navigation";
import { ReplayDirector, shower } from "./director";
import { mountainStage, courseScale } from "../rally-core/stages";
import { RouteIndex } from "../rally-core/route-index";
import { gradeHeight } from "../rally-core/jumps";
import type { Site } from "./landmarks";
import { DriveInput } from "./drive-input";
import { RacePreparation } from "./race-preparation";
import { loadStage, attachStage } from "./stage-loader";
import { RaceSimulation } from "./race-simulation";
import { Crest, type Relief } from "./crest";
import { CameraRig } from "./camera-rig";
import type { Graphics, MiniatureRenderer } from "./miniature";
import { VehicleVisual, loadVehicle } from "./vehicle-visual";
import { releaseVisual } from "../rally-core/visual-resources";
import { buildLocalCar, bindDetailedCar } from "./vehicle-builder";
import { GhostSession } from "./ghost-session";
import type { Ramp } from "../rally-core/jumps";
import type { RallyPlume } from "../rally-core/rally-effects";
import { paceNotes, PaceScheduler } from "../rally-core/codriver";
import * as T from "three";
import { type StageScenery, elevationPose, rampHeight } from "./scenery";
import type { SurfaceEffects } from "../rally-core/surface-effects";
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
  stagePoints,
  checkpointIndices,
  boardKey,
  timeOfDay,
  type StageSelection,
} from "../rally-core/stages";
import type { Atmosphere } from "./atmosphere";
import {
  type Replay,
  type GhostSource,
  matchingReplay,
  replayKey,
  replayPose,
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
  private waitingForCarFrame = false;
  private modelPending: Promise<void> = Promise.resolve();
  private readonly preparation: RacePreparation;
  private routeIndex: RouteIndex | null = null;
  private nearestCache = new Map<
    string,
    {
      index: number;
      distance: number;
    }
  >();
  private viewport = { width: 1, height: 1 };
  private projectionKey = "";
  prepareRace() {
    return this.preparation.prepare(this.modelPending);
  }
  cancelPreparation() {
    this.preparation.cancel();
  }
  requestStart() {
    return this.preparation.requestStart(this.modelPending);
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
    try {
      localStorage.setItem(
        this.prefix + "rally-codriver",
        String(this.codriverEnabled),
      );
    } catch {}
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
  private ramps: Ramp[] = [];
  private plume?: RallyPlume;
  inFlight = false;
  private brakeLamps: T.Mesh[] = [];
  private brakeHalos: T.Sprite[] = [];
  private scenery!: StageScenery;
  private roadSurface: T.Mesh | null = null;
  readonly crest = new Crest();
  private relief?: Relief;
  private floor = (x: number, z: number) =>
    Math.max(
      this.roadHeightAt(x, z) + 0.04,
      this.presentation?.groundAt(x, z) ?? 0,
    );
  private rampBounds?: T.Box3[];
  private surfaceRay = new T.Raycaster(
    new T.Vector3(),
    new T.Vector3(0, -1, 0),
  );
  roadHeightAt(x: number, z: number) {
    if (this.relief) return this.relief.height(x, z);
    const near = this.nearest(x, z);
    return (
      0.04 +
      rampHeight(near.index, this.ramps) *
        T.MathUtils.clamp((8 - near.distance) / 2.4, 0, 1)
    );
  }
  passAt(station: number) {
    return gradeHeight(station, this.ramps);
  }
  private playbackHeight(x: number, z: number, desired: number) {
    const floor = Math.max(desired, this.presentation?.groundAt(x, z) ?? 0);
    if (mountainStage(this.selection) && this.relief)
      return Math.max(floor, this.relief.height(x, z) + 0.04);
    if (
      this.rampBounds &&
      Math.abs(x) < 85 * courseScale(this.selection) &&
      Math.abs(z) < 80 * courseScale(this.selection)
    ) {
      let raised = false;
      for (const { min, max } of this.rampBounds) {
        if (x >= min.x && x <= max.x && -z >= min.y && -z <= max.y) {
          raised = true;
          break;
        }
      }
      // Elsewhere the only surface is the flat road plane at y=.04.
      if (!raised) return Math.max(floor, 0.08);
    }
    this.surfaceRay.ray.origin.set(x, 20, z);
    const hit = this.roadSurface
      ? this.surfaceRay.intersectObject(this.roadSurface, false)[0]
      : null;
    return Math.max(floor, (hit?.point.y ?? 0) + 0.04);
  }
  private surfaceEffects!: SurfaceEffects;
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
  private visual: VehicleVisual | null = null;
  private visualGeneration = 0;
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
  private director = new ReplayDirector();
  get directing() {
    return this.cinematic && this.watchingReplay && !this.atmosphere.reduced;
  }
  private watchingReplay = false;
  get replayEnabled() {
    return this.watchingReplay || this.backgroundReplay;
  }
  private backgroundReplay = !(
    typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  points: T.Vector3[];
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
  private get prefix() {
    return "rally2:";
  }
  constructor(
    public host: HTMLDivElement,
    public callbacks: Callbacks,
    private presentation: import("./presentation").SeasonalPresentation,
  ) {
    this.progress = new StageProgress(callbacks);
    this.simulation = new RaceSimulation(this, presentation, this.floor);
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
    this.nearestCache.clear();
    this.points = stagePoints(this.selection);
    this.routeIndex = new RouteIndex(this.points);
    this.checkpoints = [...checkpointIndices];
    this.ghosts = new GhostSession(this);
    this.preparation = new RacePreparation(
      this,
      presentation,
      this.ghosts,
      this.session,
    );
    this.buildStage();
    this.choose(0);
    this.miniature.set(this.miniature.graphics);
    this.loop = new WorldLoop(this, this.updateFrame);
    try {
      this.codriverEnabled =
        localStorage.getItem(this.prefix + "rally-codriver") !== "false";
    } catch {}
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
    if (this.mode !== "garage") return;
    this.selection = {
      ...selection,
      laps: undefined,
      circuitVersion: undefined,
    };
    this.ghosts.clear();
    this.checkpointEffects?.dispose();
    this.presentation?.clearStage();
    this.release(this.root);
    this.root.clear();
    this.vehicle = new T.Group();
    this.visual = null;
    this.visualGeneration++;
    this.obstacles = [];
    this.precipitation = null;
    this.progress.checkpoint = 0;
    this.nearestCache.clear();
    this.points = stagePoints(this.selection);
    this.routeIndex = new RouteIndex(this.points);
    this.buildStage();
    this.choose(this.selected);
    this.miniature.set(this.miniature.graphics);
    this.audio?.setEnvironment(selection.stage);
  }
  private buildStage() {
    const stage = loadStage(this, this.presentation, this.pipeline);
    this.ramps = stage.ramps;
    this.relief = stage.heights;
    this.rampBounds = stage.bounds;
    this.roadSurface = stage.road;
    this.scenery = stage.scenery;
    this.surfaceEffects = stage.surfaceEffects;
    this.plume = attachStage(this, this.presentation, this.pipeline, stage);
  }
  updateWeather(dt: number) {
    if (!this.precipitation) return;
    const wet =
      this.selection.weather === "rain" || this.selection.weather === "snow";
    const replay = this.mode === "finished" && this.replayEnabled;
    const intensity =
      wet && !this.atmosphere.reduced
        ? shower(
            replay ? this.replayClock : this.mode === "race" ? this.time : 0,
          )
        : 1;
    this.presentation.sound.shower = intensity;
    const count = Math.round(
      this.precipitation.count * (this.miniature.low ? 0.5 : 1) * intensity,
    );
    this.precipitation.object.geometry.setDrawRange(
      0,
      count * (this.precipitation.object instanceof T.LineSegments ? 2 : 1),
    );
    this.precipitation.update(dt, this.vehicle.position, count);
  }
  routeProgress(p: { x: number; z: number }) {
    const i = this.nearest(p.x, p.z).index,
      a = this.points[Math.min(i, 649)],
      b = this.points[Math.min(i + 1, 650)],
      dx = b.x - a.x,
      dz = b.z - a.z;
    return (
      Math.min(i, 649) +
      T.MathUtils.clamp(
        ((p.x - a.x) * dx + (p.z - a.z) * dz) /
          Math.max(0.0001, dx * dx + dz * dz),
        -0.5,
        1,
      )
    );
  }
  nearest(x: number, z: number) {
    const key = x + "," + z,
      cached = this.nearestCache.get(key);
    if (cached) return cached;
    const { index, distance } = this.routeIndex!.nearest(x, z);
    const result = { index, distance };
    if (this.nearestCache.size > 64) this.nearestCache.clear();
    this.nearestCache.set(key, result);
    return result;
  }
  release(group: T.Object3D) {
    releaseVisual(group);
  }
  choose(index: number) {
    this.cancelPreparation();
    this.ghosts.clear();
    this.visualGeneration++;
    this.visual = null;
    this.host.dataset.visualModel = "procedural";
    this.selected = ((index % 8) + 8) % 8;
    this.audio?.setCar(this.selected);
    this.callbacks.select(this.selected);
    this.root.remove(this.vehicle);
    this.release(this.vehicle);
    const car = buildLocalCar(this);
    this.vehicle = car.vehicle;
    this.brakeLamps = car.brakeLamps;
    this.brakeHalos = car.brakeHalos;
    this.simulation.axle = 1.33;
    this.simulation.wheelOffset = 0.89;

    this.root.add(this.vehicle);
    try {
      const value = Number(
        localStorage.getItem(
          this.prefix +
            `pocket-rally-best-${boardKey(this.selection)}-${this.selected}`,
        ),
      );
      this.best = Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      this.best = null;
    }
    this.callbacks.best(this.best);
    this.resetPosition();
    this.modelPending = this.installVehicle(
      this.selected,
      this.visualGeneration,
      this.vehicle,
    );
  }
  private async installVehicle(
    index: number,
    generation: number,
    fallback: T.Group,
  ) {
    this.waitingForCarFrame = false;
    fallback.visible = false;
    this.callbacks.vehicleLoading?.(true);
    try {
      const model = await loadVehicle(index);
      if (
        this.disposed ||
        generation !== this.visualGeneration ||
        this.vehicle !== fallback
      ) {
        releaseVisual(model);
        return;
      }
      // Never change visible models halfway through a timed attempt.
      if (this.mode !== "garage") {
        releaseVisual(model);
        return;
      }
      this.ghosts.clear();
      const visual = bindDetailedCar(model, fallback);
      if (visual.wheels.length) {
        this.simulation.axle = Math.abs(visual.wheels[0].position.z);
        this.simulation.wheelOffset = Math.abs(visual.wheels[0].position.x);
      }
      this.root.remove(fallback);
      releaseVisual(fallback);
      this.vehicle = model;
      this.root.add(model);
      this.visual = visual;
      this.host.dataset.visualModel = String(index);
      this.brakeLamps = visual.rear;
      if (this.presentation?.finishCar(model)) visual.wheels.length = 0;
    } catch {
      /* Keep the local car when the detailed model cannot be loaded. */
    } finally {
      if (!this.disposed && generation === this.visualGeneration) {
        this.vehicle.visible = true;
        this.waitingForCarFrame = true;
      }
    }
  }
  toggleGhost() {
    this.ghosts.toggle();
  }
  setGhost(source: GhostSource) {
    this.cancelPreparation();
    this.ghosts.select(source);
    if (this.mode === "garage") void this.prepareRace();
  }
  private applyPose(
    car: T.Group,
    pose: NonNullable<ReturnType<typeof replayPose>>,
  ) {
    let { y, pitch, roll } = pose;
    // Legacy ghosts only store planar coordinates and heading.
    if (y === undefined || pitch === undefined || roll === undefined) {
      const profile = elevationPose(
        this.routeProgress(pose),
        pose.speed,
        this.atmosphere.reduced,
        this.ramps,
      );
      const shoulder = T.MathUtils.clamp(
        (8 - this.nearest(pose.x, pose.z).distance) / 2.4,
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
      try {
        localStorage.setItem(
          this.prefix +
            `pocket-rally-best-${boardKey(this.selection)}-${this.selected}`,
          String(this.best),
        );
        if (replay)
          localStorage.setItem(
            this.prefix + replayKey(this.selection, this.selected),
            JSON.stringify(replay),
          );
      } catch {}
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
    if (mode !== "finished") {
      this.watchingReplay = false;
      if (this.audio) this.audio.replayMotor = false;
    }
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
  private parkAfterReplay() {
    {
      this.checkpointEffects.seek(Infinity);
      this.velocity.set(0, 0, 0);
    }
    this.vehicle.position.copy(this.atmosphere.layout.center);
    this.vehicle.rotation.set(0, this.atmosphere.layout.angle, 0);
  }
  toggleReplay() {
    this.backgroundReplay = !this.backgroundReplay;
    if (!this.replayEnabled) this.parkAfterReplay();
  }
  // Watching a run explicitly never changes the background autoplay preference.
  private frozen = false;
  freezeReplay(value: boolean) {
    this.frozen = value;
    if (this.audio) this.audio.replayMotor = this.watchingReplay && !value;
  }
  highlight() {
    return Math.max(0, this.director.best - 1.65);
  }
  seekReplay(t: number) {
    if (!this.watchingReplay || !this.resultReplay || !Number.isFinite(t))
      return;
    this.replayClock = Math.max(0, Math.min(t, this.resultReplay.time - 0.001));
    this.presentation?.clearTyres();
    this.presentation?.recover();
    this.plume?.reset();
    this.checkpointEffects?.seek(this.replayClock);
    this.report = -Infinity;
  }
  setReplayView(watch: boolean) {
    if (watch && (this.mode !== "finished" || !this.resultReplay)) return false;
    this.frozen = false;
    this.watchingReplay = watch;
    if (watch) {
      this.unlockAudio();
      if (this.resultReplay && this.director)
        this.director.prepare(
          this.resultReplay,
          this.floor,
          this.presentation.clearance,
        );
    }
    if (this.audio) this.audio.replayMotor = watch;
    if (watch) {
      this.replayClock = 0;
      this.report = -Infinity;
      this.checkpointEffects?.seek(0);
    } else if (!this.backgroundReplay) this.parkAfterReplay();
    return true;
  }
  flightTime = 0;
  startBest: number | null = null;
  private referenceTimes: number[] = [];
  private buildReference() {
    this.startBest = this.best;
    this.referenceTimes = [];
    if (!this.best) return;
    try {
      const replay = JSON.parse(
        localStorage.getItem(
          this.prefix + replayKey(this.selection, this.selected),
        ) || "null",
      );
      if (!matchingReplay(replay, this.selection, this.selected, this.best))
        return;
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
    } catch {}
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
    this.plume?.reset();
    this.resultReplay = null;
    this.replayClock = 0;
    this.surfaceEffects?.reset();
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
    this.surfaceEffects?.drag.reset();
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
    this.vehicle.position.y = rampHeight(idx, this.ramps) + 0.08;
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
        ? stageCalls(this.points, this.routeDistances, this.ramps)
        : paceNotes(this.selection),
    );
    this.time = 0;
    this.recoveryPenalty = 0;
    this.countdown = retry ? 1 : 3;
    this.atmosphere.reset();
    this.buildReference();
    const reference = this.ghosts.reference();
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
    if (!this.visual)
      this.modelPending = this.installVehicle(
        this.selected,
        this.visualGeneration,
        this.vehicle,
      );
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
      !this.watchingReplay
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
  private updatePlayback(dt: number, controls: SampledControls) {
    let recordedSpeed: number | undefined;
    if (this.mode === "finished" && this.replayEnabled && this.resultReplay) {
      this.replayClock = (this.replayClock + dt) % this.resultReplay.time;
      this.checkpointEffects.seek(this.replayClock);
      const pose = replayPose(this.resultReplay, this.replayClock);
      if (pose) {
        const motor = this.recording.motorAt(this.replayClock);
        controls.brake = motor?.brake ?? 0;
        controls.hand = motor?.hand ?? false;
        controls.steer = motor?.steer ?? 0;
        if (this.watchingReplay) {
          if (motor) {
            this.rpm = motor.rpm;
            this.limited = motor.limited;
            recordedSpeed = motor.speed;
            if (this.audio) Object.assign(this.audio.drive, motor);
          }
        }
        this.angle = pose.angle;
        this.velocity.set(pose.vx, 0, pose.vz).clampLength(0, 30);
        this.applyPose(this.vehicle, pose);
      }
    }

    if (this.ghostCar) {
      const pose =
        this.ghostReplay && (this.mode === "race" || this.mode === "paused")
          ? replayPose(this.ghostReplay, this.time)
          : null;
      this.ghostCar.visible = Boolean(pose && this.ghostVisible);
      if (pose) this.applyPose(this.ghostCar, pose);
    }
    return recordedSpeed;
  }
  private updateStageEffects(
    now: number,
    dt: number,
    replaying: boolean,
    steer: number,
    hand: boolean,
  ) {
    const speed = this.velocity.length();
    this.scenery.update(
      dt,
      this.atmosphere.reduced,
      this.vehicle.position,
      this.points,
    );
    this.surfaceEffects.update(
      dt,
      this.vehicle.position,
      this.angle,
      speed,
      this.mode === "race" && !this.crest.airborne,
    );

    this.inFlight = replaying
      ? this.vehicle.position.y -
          this.floor(this.vehicle.position.x, this.vehicle.position.z) >
        0.25
      : this.mode === "race" && this.crest.airborne;
    if (this.mode === "race" && this.inFlight) this.flightTime += dt;
    if (!this.selection.yard)
      this.atmosphere.update(
        dt,
        now / 1000,
        this.vehicle.position,
        speed,
        this.mode === "race",
        this.inFlight,
      );
    this.checkpointEffects.update(dt);
    if (this.mode !== "paused") this.updateWeather(dt);
    const spray =
        this.selection.weather === "rain" || this.selection.weather === "snow",
      dirt = this.selection.stage !== "mountain",
      emitting = this.mode === "race" && !this.inFlight && (dirt || spray);
    this.plume?.update(
      dt,
      this.vehicle.position,
      this.angle,
      speed,
      emitting ? (hand || Math.abs(steer) > 0.5 ? 1 : 0.8) : 0,
      false,
    );
  }
  private updateLights(braking: boolean, replaying: boolean, hand: boolean) {
    const spray =
        this.selection.weather === "rain" || this.selection.weather === "snow",
      dirt = this.selection.stage !== "mountain",
      midday = timeOfDay(this.selection) === "midday";
    for (const lamp of this.brakeLamps)
      (lamp.material as T.MeshStandardMaterial).emissiveIntensity = braking
        ? 3
        : midday
          ? 0.15
          : 0.65;
    for (const halo of this.brakeHalos) {
      if (this.presentation?.hasWake) {
        const lit = (this.mode === "race" || replaying) && (braking || hand);
        halo.visible =
          replaying || this.mode === "race" || this.mode === "paused";
        halo.scale.setScalar(lit ? 2.6 : 1.68);
        const dim = spray || !midday;
        halo.material.opacity = lit ? 0.95 : dim ? 0.49 : 0.32;
        halo.renderOrder = 6;
        continue;
      }
      halo.visible = braking;
      (halo.material as T.SpriteMaterial).opacity = braking
        ? dirt || spray || this.selection.weather === "fog"
          ? 0.3
          : 0.14
        : 0;
    }
  }
  private reportStats(now: number, dt: number, recordedSpeed?: number) {
    if (
      now - this.report > 70 ||
      (this.watchingReplay && this.replayClock <= dt)
    ) {
      this.report = now;
      this.callbacks.stats({
        playhead: this.watchingReplay ? this.replayClock : undefined,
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
    this.nearestCache.clear();
    this.pipeline.metrics.cpuStart();
    const dt =
      this.watchingReplay && this.frozen
        ? 0
        : Math.min(frameDt, 0.04) *
          (this.directing && this.resultReplay
            ? this.director.rate(this.replayClock, this.resultReplay.time)
            : 1);
    const pad = navigator.getGamepads?.()?.find((p) => p?.connected);
    const controls = this.sampler.sample(this, dt, pad);
    this.updateInputFeedback(now, dt, controls, pad);
    this.simulation.step(
      this.surfaceEffects,
      this.recording,
      this.progress,
      !!this.ramps[0]?.compact,
      controls,
      dt,
    );
    const recordedSpeed = this.updatePlayback(dt, controls);
    const { steer, hand, brake } = controls;
    this.updateCodriver();
    this.progress.tick(dt, this.mode === "paused");
    const replaying = this.mode === "finished" && this.replayEnabled;
    const effectDt = this.mode === "paused" ? 0 : dt;
    const braking = (this.mode === "race" || replaying) && brake > 0.05;
    this.updateStageEffects(now, effectDt, replaying, steer, hand);
    this.updateLights(braking, replaying, hand);
    this.rig.update(
      this,
      this.viewport,
      this.watchingReplay,
      this.director,
      this.floor,
      now,
      dt,
    );
    this.resizeCamera();
    this.reportStats(now, dt, recordedSpeed);
    const activeCamera = this.camera;
    this.visual?.update(
      this.mode === "paused" ? 0 : dt,
      this.velocity.x * Math.sin(this.angle) +
        this.velocity.z * Math.cos(this.angle),
      steer,
      braking,
      timeOfDay(this.selection) !== "midday",
    );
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
    if (this.waitingForCarFrame) {
      this.waitingForCarFrame = false;
      this.callbacks.vehicleLoading?.(false);
    }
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
    this.cancelPreparation();
    this.disposed = true;
    this.haptics.stop();
    this.ghosts.clear();
    this.loop.dispose();
    this.checkpointEffects?.dispose();
    this.presentation?.clearStage();
    this.release(this.root);
    this.pipeline.dispose();
    this.session.dispose();
  }
}
