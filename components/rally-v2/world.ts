import { SessionPerformance } from "./session-performance";
import { destination } from "../rally-core/destinations";
import { stageCalls, rejoin, nextTurn, type Turn } from "./navigation";
import { ReplayDirector, shower } from "./director";
import { mountainStage, courseScale } from "../rally-core/stages";
import { pacedFrame } from "../rally-core/frame-pacing";
import { RouteIndex } from "../rally-core/route-index";
import { gradeHeight } from "../rally-core/jumps";
import { sitesFor, climbs, type Site } from "./landmarks";
import { DriveInput } from "./drive-input";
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
import { Crest, Relief } from "./crest";
import { mobileRendering, raceZoom } from "./mobile";
import { RenderMetrics } from "../rally-core/render-metrics";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  groundGrain,
  clayMaps,
  textureClay,
  miniatureTrees,
  roadsideDetails,
} from "../rally-core/terrain-materials";
import { MiniatureRenderer, type Graphics } from "./miniature";
import { VehicleVisual, loadVehicle } from "./vehicle-visual";
import { releaseVisual, cloneGhost } from "../rally-core/visual-resources";
import { selectRamps, type Ramp } from "../rally-core/jumps";
import {
  RallyPlume,
  JumpFountains,
  internationalFlags,
  roughShoulders,
} from "../rally-core/rally-effects";
import { paceNotes, PaceScheduler } from "../rally-core/codriver";
import * as T from "three";
import { roadRelief } from "../rally-core/road-relief";
import { StageScenery, elevationPose, rampHeight } from "./scenery";
import { SurfaceEffects } from "../rally-core/surface-effects";
import {
  RallyHaptics,
  defaultControls,
  type ControlSettings,
} from "../rally-core/controls";
import { lighting, WeatherParticles } from "../rally-core/conditions";
import { CheckpointEffects } from "../rally-core/checkpoint-effects";
import {
  advanceCheckpoints,
  CheckpointNotifications,
  type CheckpointNotice,
  type Eligibility,
  type RunReason,
} from "../rally-core/checkpoints";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cars, type Mode } from "../rally-core/data";
import { RallyAudio } from "./audio";
import { handling, engine } from "../rally-core/handling";
import {
  initialStage,
  stageDefinition,
  stagePoints,
  checkpointIndices,
  boardKey,
  surfaceGrip,
  timeOfDay,
  type StageSelection,
} from "../rally-core/stages";
import { Atmosphere } from "./atmosphere";
import {
  type Replay,
  type MotorSample,
  replayMotor,
  type GhostSource,
  matchingReplay,
  replayKey,
  replayPose,
  headingBetween,
  checkpointSplits,
} from "../rally-core/replay";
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
  private preparationId = 0;
  private preparedKey = "";
  private preparation: Promise<boolean> | null = null;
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
  private renderedAt = 0;
  async prepareRace() {
    const key =
      (this.challenge?.run.time ?? "") +
      ":" +
      boardKey(this.selection) +
      ":" +
      this.selected +
      ":" +
      this.ghostSource;
    if (this.preparedKey === key) return true;
    if (this.preparation) return this.preparation;
    const id = ++this.preparationId;
    this.preparation = (async () => {
      this.callbacks.preparation?.("Loading car…");
      await Promise.all([this.modelPending, this.presentation?.ready]);
      if (id !== this.preparationId || this.disposed) return false;
      this.callbacks.preparation?.("Preparing ghost and sound…");
      await Promise.allSettled([this.prepareGhost(), this.ensureAudio()]);
      if (id !== this.preparationId || this.disposed) return false;
      this.callbacks.preparation?.("Warming lights and materials…");
      const textures = new Set<T.Texture>();
      this.scene.traverse((o) => {
        if (o instanceof T.Mesh)
          for (const material of Array.isArray(o.material)
            ? o.material
            : [o.material])
            for (const value of Object.values(material))
              if (value instanceof T.Texture) textures.add(value);
      });
      for (const texture of textures) this.renderer.initTexture(texture);
      this.checkpointEffects.warm(this.renderer);
      this.presentation?.warmEffects(this);
      await this.renderer.compileAsync(this.scene, this.camera);
      if (id !== this.preparationId || this.disposed) return false;
      this.presentation?.warmStart(this, this.checkpointEffects);
      {
        await this.miniature?.calibrate?.(
          () => id !== this.preparationId || this.disposed,
        );
        if (id !== this.preparationId || this.disposed) return false;
      }
      this.renderer.render(this.scene, this.camera);
      this.preparedKey = key;
      return true;
    })()
      .catch(() => false)
      .finally(() => {
        if (id === this.preparationId) {
          this.preparation = null;
          this.callbacks.preparation?.("");
        }
      });
    return this.preparation;
  }
  cancelPreparation() {
    this.preparedKey = "";
    this.preparationId++;
    this.preparation = null;
    this.callbacks.preparation?.("");
  }
  async requestStart() {
    if (!(await this.prepareRace())) return;
    // A garage preflight can finish before the first trusted audio gesture.
    // Start the audio unlock on that gesture, never in the timed driving loop.
    if (this.audioUnlocked && !this.muted) {
      const id = this.preparationId;
      const waiting = this.ensureAudio().catch(() => this.audioFailed());
      await Promise.race([
        waiting,
        new Promise<void>((resolve) => setTimeout(resolve, 650)),
      ]);
      if (
        this.disposed ||
        id !== this.preparationId ||
        this.mode === "countdown" ||
        this.mode === "race"
      )
        return;
    }
    this.start();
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
  private readonly load = new AxleLoad();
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
  private fountains?: JumpFountains;
  inFlight = false;
  private brakeLamps: T.Mesh[] = [];
  private brakeHalos: T.Sprite[] = [];
  private scenery!: StageScenery;
  private roadSurface: T.Mesh | null = null;
  readonly crest = new Crest();
  private relief?: Relief;
  private axle = 1.33;
  private wheelOffset = 0.89;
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
  wheels: T.Mesh[] = [];
  private visual: VehicleVisual | null = null;
  private visualGeneration = 0;
  private environmentMap: T.WebGLRenderTarget | null = null;
  miniature!: MiniatureRenderer;
  private metrics!: RenderMetrics;
  performanceSession?: SessionPerformance;
  private performanceStage = "";
  private counter?: HTMLOutputElement;
  private elapsedFrames = 0;
  private counterTime = 0;
  showPerformance(enabled: boolean) {
    this.counter?.remove();
    this.counter = undefined;
    this.performanceSession = enabled ? new SessionPerformance() : undefined;
    this.performanceStage = "";
    if (!enabled) return;
    const output = document.createElement("output");
    output.setAttribute("aria-label", "Graphics performance");
    output.setAttribute("aria-live", "off");
    output.dataset.performance = "true";
    this.counter = output;
    this.host.appendChild(output);
    this.elapsedFrames = this.counterTime = 0;
  }
  setGraphics(g: Graphics) {
    this.miniature.set(g);
    this.resize();
  }
  mode: Mode = "garage";
  selected = 0;
  time = 0;
  countdown = 3;
  checkpoint = 0;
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
  previousButtons: boolean[] = [];
  velocity = new T.Vector3();
  angle = 0;
  rpm = 950;
  limited = false;
  frame = 0;
  last = 0;
  report = 0;
  best: number | null = null;
  observer: ResizeObserver;
  audio: RallyAudio | null = null;
  muted = false;
  padConnected = false;
  disposed = false;
  selection: StageSelection = { ...initialStage };
  precipitation: WeatherParticles | null = null;
  checkpointEffects!: CheckpointEffects;
  splitReference: (number | undefined)[] = [];
  private hemisphere = new T.HemisphereLight();
  private sun = new T.DirectionalLight();
  trace: number[][] = [];
  traceAt = 0;
  cleanRun = true;
  reasons: RunReason[] = [];
  notifications = new CheckpointNotifications();
  resumeMode: "race" | "countdown" = "race";
  menuOpen = false;
  private movementFrom = new T.Vector3();
  atmosphere!: Atmosphere;
  arrival = 0;
  arrivalFrom = new T.Vector3();
  arrivalAngle = 0;
  challenge?: {
    run: Replay;
    name: string;
  };
  ghostSource: GhostSource = "personal";
  ghostVisible = true;
  ghostReplay: Replay | null = null;
  ghostCar: T.Group | null = null;
  ghostGeneration = 0;
  ghostAbort: AbortController | null = null;
  replaySamples: number[][] = [];
  private motorSamples: MotorSample[] = [];
  private get prefix() {
    return "rally2:";
  }
  constructor(
    public host: HTMLDivElement,
    public callbacks: Callbacks,
    private presentation: import("./presentation").SeasonalPresentation,
  ) {
    {
      this.selection = { ...presentation.initial };
      presentation.sound.onTrack = callbacks.track;
    }
    try {
      this.muted = localStorage.getItem(this.prefix + "rally-muted") === "true";
    } catch {}
    const mobile = mobileRendering();
    this.renderer = new T.WebGLRenderer({
      antialias: !mobile,
      powerPreference: "high-performance",
    });
    if (!mobile) this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    this.renderer.shadowMap.enabled = !mobile;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setClearColor("#c6c5a8");
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.host.appendChild(this.renderer.domElement);
    this.metrics = new RenderMetrics(this.renderer, this.host, true);
    this.scene.add(this.root);
    this.scene.add(this.hemisphere);
    const sun = this.sun;
    sun.position.set(-35, 75, 25);
    sun.castShadow = !mobile;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -130,
      right: 130,
      top: 130,
      bottom: -130,
      far: 200,
    });
    sun.shadow.bias = -0.001;
    this.scene.add(sun);
    const pmrem = new T.PMREMGenerator(this.renderer),
      room = new RoomEnvironment();
    this.environmentMap = pmrem.fromScene(
      room,
      0.05,
      0.1,
      100,
      mobile ? { size: 64 } : undefined,
    );
    this.scene.environment = this.environmentMap.texture;
    this.scene.environmentIntensity = 0.35;
    room.dispose();
    pmrem.dispose();
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.miniature = new MiniatureRenderer(
      this.renderer,
      this.scene,
      this.camera,
      mobile,
    );
    this.nearestCache.clear();
    this.points = stagePoints(this.selection);
    this.routeIndex = new RouteIndex(this.points);
    this.checkpoints = [...checkpointIndices];
    try {
      const stored = localStorage.getItem(this.prefix + "rally-ghost-source");
      if (
        stored === "off" ||
        stored === "personal" ||
        stored === "leader" ||
        stored === "rival"
      )
        this.ghostSource = stored;
    } catch {}
    this.buildStage();
    this.choose(0);
    this.miniature.set(this.miniature.graphics);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    window.addEventListener("keydown", this.keydown);
    window.addEventListener("keyup", this.keyup);
    window.addEventListener("blur", this.blur);
    document.addEventListener("visibilitychange", this.visibility);
    try {
      this.codriverEnabled =
        localStorage.getItem(this.prefix + "rally-codriver") !== "false";
    } catch {}
    this.prepareAudio();
    // Browsers that allow autoplay can start immediately. A blocked attempt
    // stays silent and the existing trusted-input handlers retry automatically.
    if (!this.muted && !document.hidden)
      void this.audio?.enable().catch(() => {});
    this.frame = requestAnimationFrame(this.tick);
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
    this.clearGhost();
    this.checkpointEffects?.dispose();
    this.presentation?.clearStage();
    this.release(this.root);
    this.root.clear();
    this.vehicle = new T.Group();
    this.visual = null;
    this.visualGeneration++;
    this.obstacles = [];
    this.precipitation = null;
    this.checkpoint = 0;
    this.nearestCache.clear();
    this.points = stagePoints(this.selection);
    this.routeIndex = new RouteIndex(this.points);
    this.buildStage();
    this.choose(this.selected);
    this.miniature.set(this.miniature.graphics);
    this.audio?.setEnvironment(selection.stage);
  }
  buildStage() {
    const yard = this.selection.yard,
      extent = courseScale(this.selection);
    this.ramps = selectRamps(this.points, this.selection);
    if (!this.ramps.length)
      this.ramps = selectRamps(this.points, this.selection, true);
    if (yard) this.ramps = this.ramps.slice(0, yard.features);
    this.atmosphere = new Atmosphere(
      this.points,
      this.selection,
      this.miniature.mobile,
      this.presentation?.createSupporters(),
      this.ramps,
    );
    this.sites = this.selection.tour
      ? sitesFor(this.points, this.atmosphere)
      : [];
    if (this.selection.tour)
      this.ramps = this.ramps.concat(
        climbs(this.points, this.selection, this.ramps),
      );
    const stage = stageDefinition(this.selection);
    const weather = this.selection.weather,
      preset = lighting(this.selection),
      sky = timeOfDay(this.selection) === "midday" ? stage.sky : preset.sky;
    const fogColor = new T.Color(sky);
    if (weather === "fog" || weather === "haze")
      fogColor.lerp(
        new T.Color(
          timeOfDay(this.selection) === "night" ? "#657487" : "#c2c9c4",
        ),
        0.55,
      );
    this.scene.background = fogColor;
    this.renderer.setClearColor(fogColor);
    this.scene.fog = new T.Fog(fogColor, preset.near, preset.far);
    this.hemisphere.color.set(preset.fill);
    this.hemisphere.groundColor.set(preset.ground);
    this.hemisphere.intensity = preset.ambient;
    this.sun.color.set(preset.sun);
    this.sun.intensity = preset.power;
    this.sun.position.set(...(preset.position as [number, number, number]));
    this.checkpointEffects = new CheckpointEffects(
      this.atmosphere.reduced,
      true,
    );
    this.root.add(this.checkpointEffects.group);
    const service = this.atmosphere.layout.center;
    let base: T.Mesh | undefined;
    {
      const ground = (base = this.box(
        Math.max(170, Math.abs(service.x) * 2 + 32),
        3,
        Math.max(160, Math.abs(service.z) * 2 + 32),
        "#ffffff",
        0,
        -1.8,
        0,
      ));
      (ground.material as T.MeshStandardMaterial).map = groundGrain(
        stage.ground,
      );
    }
    // A single stamped surface cannot fold over itself at tight bends, unlike the old ribbon triangles.
    const canvas = document.createElement("canvas");
    const roadSize = this.miniature.mobile && this.miniature.lean ? 1024 : 2048;
    canvas.width = canvas.height = roadSize;
    const paint = canvas.getContext("2d");
    if (!paint) throw new Error("Track texture could not be created");
    paint.scale(roadSize / (170 * extent), roadSize / (160 * extent));
    paint.translate(85 * extent, 80 * extent);
    if (!this.presentation?.paintSeasonal(paint, this.points, this.selection)) {
      paint.lineJoin = "round";
      paint.lineCap = "round";
      paint.beginPath();
      this.points.forEach((p, i) => {
        if (i === 0) paint.moveTo(p.x, p.z);
        else paint.lineTo(p.x, p.z);
      });
      // Feather the shoulder outwards while retaining the original 11.2-unit route.
      paint.strokeStyle = stage.ground;
      for (let width = 21; width >= 13; width -= 0.7) {
        paint.globalAlpha = 0.06;
        paint.lineWidth = width;
        paint.stroke();
      }
      paint.strokeStyle = stage.edge;
      for (let width = 15; width >= 11.4; width -= 0.45) {
        paint.globalAlpha = 0.09;
        paint.lineWidth = width;
        paint.stroke();
      }
      paint.globalAlpha = 1;
      paint.strokeStyle = stage.road;
      paint.lineWidth = 11.2;
      paint.stroke();

      for (let i = 0; i < this.points.length - 1; i += 2) {
        const p = this.points[i],
          q = this.points[i + 1],
          a = Math.atan2(q.x - p.x, q.z - p.z);
        for (const side of [-1, 1]) {
          const d = 5.6 + (Math.sin(i * 17) * 0.5 + 0.5) * 2;
          paint.fillStyle = stage.ground;
          paint.globalAlpha = 0.58;
          paint.beginPath();
          paint.ellipse(
            p.x + Math.cos(a) * side * d,
            p.z - Math.sin(a) * side * d,
            0.3 + (i % 5) * 0.17,
            0.55,
            a,
            0,
            Math.PI * 2,
          );
          paint.fill();
        }
      }
      paint.globalAlpha = 1;
      paint.globalCompositeOperation = "source-atop";
      paint.fillStyle = "#69583b28";
      let grain = 37;
      for (let i = 0; i < 14000; i++) {
        grain = (grain * 16807) % 2147483647;
        const x = (grain / 2147483647 - 0.5) * 170;
        grain = (grain * 16807) % 2147483647;
        const z = (grain / 2147483647 - 0.5) * 160;
        paint.fillRect(x, z, 0.13, 0.1);
      }
      this.presentation?.paint(paint, this.points, this.selection);
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(
      this.miniature.mobile ? 2 : 4,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    const relief = roadRelief(this.points, this.ramps, extent);
    const roadGeometry = relief?.road ?? new T.PlaneGeometry(170, 160);
    if (relief?.earth.attributes.position) {
      const terrain = new T.Mesh(
        relief.earth,
        new T.MeshStandardMaterial({ color: stage.ground, roughness: 1 }),
      );
      terrain.name = "jump-earth";
      terrain.rotation.x = -Math.PI / 2;
      terrain.receiveShadow = true;
      this.root.add(terrain);
    }
    const road = new T.Mesh(
      roadGeometry,
      new T.MeshStandardMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        alphaTest: 0.015,
        roughness: weather === "rain" ? 0.35 : 1,
      }),
    );
    road.renderOrder = -10; // Transparent road first, then decals/weather and ghosts.
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.04;
    road.receiveShadow = true;
    if (relief) {
      this.relief = new Relief();
      this.relief.add(relief.road, 0.04);
      this.relief.add(relief.earth, 0);
      this.crest.reset();
    }
    this.rampBounds = relief?.bounds;
    this.roadSurface = road;
    road.updateMatrixWorld(true);
    this.root.add(road);
    this.scenery = new StageScenery(
      this.selection,
      this.points,
      (x, z) =>
        !!yard ||
        this.atmosphere.reserved(x, z) ||
        this.ramps.some(
          (r) =>
            Math.hypot(x - this.points[r.index].x, z - this.points[r.index].z) <
            27,
        ),
    );
    this.root.add(this.scenery.group);
    this.surfaceEffects = new SurfaceEffects(
      this.selection,
      this.points,
      this.atmosphere.reduced,
      this.points,
      this.ramps,
      true,
    );
    this.root.add(this.surfaceEffects.group);
    const propsStart = this.root.children.length;
    this.obstacles.push(...this.sites);
    const treePlaces: {
      x: number;
      z: number;
      h: number;
    }[] = [];
    let seed = 42;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < (yard ? yard.features * 55 : 170); i++) {
      const x = (random() - 0.5) * 158 * extent,
        z = (random() - 0.5) * 148 * extent;
      if (
        this.sites.some((s) => Math.hypot(x - s.x, z - s.z) < 11) ||
        this.nearest(x, z).distance < 9 ||
        this.atmosphere.reserved(x, z)
      )
        continue;
      this.obstacles.push({ x, z, radius: 1.5 });
      const h = 3 + random() * 5;
      if (stage.id === "desert") {
        this.box(0.9, h, 0.9, "#74836a", x, h / 2, z);
        this.box(2.5, 0.6, 0.6, "#74836a", x + 0.6, h * 0.55, z);
        this.box(0.6, 1.6, 0.6, "#74836a", x + 1.5, h * 0.7, z);
        continue;
      }
      if (stage.id === "mountain") {
        const rock = new T.Mesh(
          new T.DodecahedronGeometry(2 + random() * 3, 0),
          this.material("#858984"),
        );
        rock.position.set(x, 1.5, z);
        rock.scale.y = 1.5;
        rock.castShadow = true;
        this.root.add(rock);
        continue;
      }
      treePlaces.push({ x, z, h });
    }
    this.root.add(miniatureTrees(treePlaces, stage.id === "alpine"));
    if (this.selection.stage !== "neon")
      this.root.add(
        roadsideDetails(
          this.points,
          (x, z) => this.atmosphere.reserved(x, z),
          stage.id === "desert"
            ? "#b39a70"
            : stage.id === "alpine"
              ? "#cbd4c9"
              : "#82905b",
        ),
      );
    for (let i = 0; i < 90; i++) {
      const x = (random() - 0.5) * 150,
        z = (random() - 0.5) * 140;
      if (this.nearest(x, z).distance < 7 || this.atmosphere.reserved(x, z))
        continue;
      const rock = new T.Mesh(
        new T.DodecahedronGeometry(0.5 + random(), 0),
        this.material(
          stage.id === "desert"
            ? "#b68057"
            : stage.id === "alpine"
              ? "#eceded"
              : "#a3a48e",
        ),
      );
      rock.position.set(x, 0.3, z);
      rock.scale.y = 0.65;
      rock.castShadow = true;
      this.root.add(rock);
    }
    const fallbackScenery = this.root.children.slice(propsStart);
    if (!yard)
      this.checkpoints.forEach((idx, i) => {
        const p = this.points[idx],
          a = this.points[Math.max(0, idx - 1)],
          dir = new T.Vector3(p.z - a.z, 0, a.x - p.x).normalize();
        for (const side of [-1, 1]) {
          const x = p.x + dir.x * 6 * side,
            z = p.z + dir.z * 6 * side;
          const rise = rampHeight(idx, this.ramps) * 0.82;
          const post = this.box(0.25, 1.7, 0.25, "#eee3ca", x, 0.85 + rise, z);
          const flag = this.box(
            2,
            1.5,
            0.12,
            i === 17 ? "#e4bb48" : "#d65c3f",
            x,
            2.3 + rise,
            z,
          );
          flag.rotation.y = Math.PI / 4;
          this.checkpointEffects.register(i, flag);
          this.presentation?.registerSign(flag, post);
        }
      });
    for (const idx of yard ? [] : [0, 650]) {
      const p = this.points[idx];
      const gate = new T.Group();
      gate.name = idx === 0 ? "start-gantry" : "finish-gantry";
      gate.position.copy(p);
      const tangent = this.points[Math.min(idx + 1, 650)]
        .clone()
        .sub(this.points[Math.max(0, idx - 1)]);
      gate.rotation.y = Math.atan2(tangent.x, tangent.z);
      this.root.add(gate);
      this.box(0.4, 5, 0.4, "#f1e3c7", -6, 2.5, 0, gate);
      this.box(0.4, 5, 0.4, "#f1e3c7", 6, 2.5, 0, gate);
      this.box(
        12.5,
        1.4,
        0.5,
        idx === 0 ? "#d65c3f" : "#263c32",
        0,
        5,
        0,
        gate,
      );
      const labelCanvas = document.createElement("canvas");
      labelCanvas.width = 512;
      labelCanvas.height = 64;
      const labelPaint = labelCanvas.getContext("2d");
      if (labelPaint) {
        labelPaint.fillStyle = idx === 0 ? "#d65c3f" : "#263c32";
        labelPaint.fillRect(0, 0, 512, 64);
        labelPaint.fillStyle = "#fff1d5";
        labelPaint.font = "900 42px sans-serif";
        labelPaint.textAlign = "center";
        labelPaint.textBaseline = "middle";
        labelPaint.fillText(idx === 0 ? "START" : "FINISH", 256, 34);
        const texture = new T.CanvasTexture(labelCanvas);
        texture.colorSpace = T.SRGBColorSpace;
        const label = new T.Mesh(
          new T.PlaneGeometry(10, 1.15),
          new T.MeshStandardMaterial({ map: texture }),
        );
        label.position.set(0, 5, -0.26);
        label.rotation.y = Math.PI;
        gate.add(label);
        const back = label.clone();
        back.position.z = 0.26;
        back.rotation.y = 0;
        gate.add(back);
      }
      for (let j = 0; j < 12; j++)
        this.box(
          1,
          0.04,
          1,
          j % 2 ? "#eddfc7" : "#344637",
          j - 5.5,
          0.09,
          0,
          gate,
        );
    }
    this.atmosphere.group.visible = !yard;
    this.root.add(this.atmosphere.group);
    if (!this.miniature.mobile) textureClay(this.root, clayMaps());
    if (["forest", "desert", "alpine"].includes(this.selection.stage))
      this.root.add(
        roughShoulders(this.points, stage.edge, (x, z) =>
          this.atmosphere.reserved(x, z),
        ),
      );
    const jumpFlags = this.ramps
      .flatMap((r) => {
        const p = this.points[r.index],
          d = this.points[r.index + 1]
            .clone()
            .sub(this.points[r.index - 1])
            .normalize();
        return [-1, 1].map((side) =>
          p.clone().add(new T.Vector3(d.z * side * 11, 0, -d.x * side * 11)),
        );
      })
      .filter(
        (p) =>
          this.points.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 7) &&
          !this.atmosphere.reserved(p.x, p.z),
      );
    this.root.add(
      internationalFlags(jumpFlags, this.atmosphere.supporters?.clock),
    );

    if (["rain", "snow", "wind", "haze"].includes(weather)) {
      this.precipitation = new WeatherParticles(
        weather,
        this.atmosphere.reduced || this.miniature.mobile,
      );
      this.root.add(this.precipitation.object);
    }
    this.presentation?.stage(
      this,
      road,
      base,
      fallbackScenery,
      this.surfaceEffects,
      this.sun,
      this.hemisphere,
    );
    this.plume = undefined;
    if (!this.presentation?.hasWake) {
      this.plume = new RallyPlume(
        weather === "rain"
          ? "#adbdc4"
          : weather === "snow"
            ? "#e7eeee"
            : stage.dust,
        weather === "rain",
        this.atmosphere.reduced,
      );
      this.root.add(this.plume.group);
    }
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
    this.clearGhost();
    this.visualGeneration++;
    this.visual = null;
    this.host.dataset.visualModel = "procedural";
    this.selected = ((index % 8) + 8) % 8;
    this.audio?.setCar(this.selected);
    this.callbacks.select(this.selected);
    this.root.remove(this.vehicle);
    this.release(this.vehicle);
    this.vehicle = new T.Group();
    this.root.add(this.vehicle);
    this.wheels = [];
    this.brakeLamps = [];
    this.brakeHalos = [];
    const c = cars[this.selected];
    {
      const compact = ["golf", "peugeot", "clio"].includes(c.shape);
      const bodyLength = compact ? 3.65 : c.shape === "sierra" ? 4.5 : 4.1;
      this.box(2.15, 0.8, bodyLength, c.color, 0, 0.95, 0, this.vehicle);
      this.box(
        1.8,
        0.8,
        compact || c.shape === "hatch" ? 2.25 : 1.9,
        c.color,
        0,
        1.65,
        -0.25,
        this.vehicle,
      );
      if (c.shape === "golf")
        this.box(1.9, 0.17, 0.12, "#d73529", 0, 0.98, 1.88, this.vehicle);
      if (c.shape === "peugeot")
        for (const x of [-1.08, 1.08])
          this.box(0.12, 0.24, 3.4, "#303632", x, 0.78, 0, this.vehicle);
      if (c.shape === "clio")
        this.box(1.5, 0.12, 0.2, c.accent, 0, 0.74, 1.88, this.vehicle);
      if (c.shape === "sierra")
        this.box(2.25, 0.16, 0.5, c.accent, 0, 1.58, -2.05, this.vehicle);
      this.box(1.83, 0.52, 1.5, "#344b50", 0, 1.67, -0.12, this.vehicle);
      this.box(1.82, 0.18, 1.6, c.color, 0, 2, -0.12, this.vehicle);
      this.box(
        0.44,
        0.05,
        bodyLength - 0.2,
        c.accent,
        -0.53,
        1.38,
        0,
        this.vehicle,
      );
      this.box(
        0.44,
        0.05,
        bodyLength - 0.2,
        c.accent,
        0.53,
        1.38,
        0,
        this.vehicle,
      );
      this.box(1.5, 0.14, 0.5, c.color, 0, 1.47, 1.08, this.vehicle);
      this.box(1.1, 0.13, 0.12, "#243b39", 0, 1.5, 1.31, this.vehicle);
      this.box(
        2.2,
        0.17,
        0.5,
        c.accent,
        0,
        c.shape === "wing" ? 2.05 : 1.45,
        -1.85,
        this.vehicle,
      );
      if (c.shape === "wing")
        for (const x of [-0.7, 0.7])
          this.box(0.12, 0.65, 0.15, c.color, x, 1.72, -1.85, this.vehicle);
      for (const x of [-0.7, 0.7]) {
        const lamps = lighting(this.selection).lamps;
        const front = this.box(
            0.55,
            0.25,
            0.08,
            "#fff1b8",
            x,
            1.05,
            bodyLength / 2 + 0.03,
            this.vehicle,
          ),
          rear = this.box(
            0.5,
            0.2,
            0.09,
            "#b93625",
            x,
            1.05,
            -bodyLength / 2 - 0.03,
            this.vehicle,
          );
        this.brakeLamps.push(rear);
        for (const [mesh, color] of [
          [front, "#fff1b8"],
          [rear, "#b93625"],
        ] as const) {
          const m = mesh.material as T.MeshStandardMaterial;
          m.emissive.set(color);
          m.emissiveIntensity = lamps ? 1.5 : 0;
        }
        if (lamps) {
          const light = new T.SpotLight(
            "#fff0cf",
            lamps,
            28,
            Math.PI / 5,
            0.65,
            1,
          );
          light.position.set(x, 1.2, 2.1);
          light.target.position.set(x, 0.05, 18);
          light.castShadow = false;
          this.vehicle.add(light, light.target);
        }
      }
    }
    for (const x of [-1.08, 1.08])
      for (const z of [-1.3, 1.3]) {
        const wheel = new T.Mesh(
          new T.CylinderGeometry(0.52, 0.52, 0.42, 12),
          this.material("#303530"),
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.54, z);
        wheel.castShadow = true;
        this.vehicle.add(wheel);
        this.wheels.push(wheel);
        const hub = new T.Mesh(
          new T.CylinderGeometry(0.29, 0.29, 0.44, 10),
          this.material("#d8c88f"),
        );
        hub.rotation.z = Math.PI / 2;
        hub.position.copy(wheel.position);
        this.vehicle.add(hub);
      }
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
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 32;
    const gp = glowCanvas.getContext("2d")!;
    const gradient = gp.createRadialGradient(16, 16, 1, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,80,50,.8)");
    gradient.addColorStop(1, "rgba(255,30,10,0)");
    gp.fillStyle = gradient;
    gp.fillRect(0, 0, 32, 32);
    const glowTexture = new T.CanvasTexture(glowCanvas);
    for (const rear of this.brakeLamps) {
      const halo = new T.Sprite(
        new T.SpriteMaterial({
          map: glowTexture,
          color: "#ff4935",
          transparent: true,
          depthWrite: false,
          opacity: 0,
        }),
      );
      halo.name = "brake-halo";
      halo.position.copy(rear.position);
      halo.position.z -= 0.08;
      halo.scale.set(1.6, 1.6, 1);
      this.vehicle.add(halo);
      this.brakeHalos.push(halo);
    }
    this.resetPosition();
    void this.prepareGhost();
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
    {
      this.waitingForCarFrame = false;
      fallback.visible = false;
      this.callbacks.vehicleLoading?.(true);
    }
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
      this.clearGhost();
      const visual = new VehicleVisual(model).bind();
      // Keep the existing effects and light positions in the unchanged gameplay coordinate system.
      const keep = fallback.children.filter(
        (o) =>
          o instanceof T.Light ||
          o.name === "car-mud" ||
          o.name === "car-snow" ||
          o.name === "brake-halo" ||
          fallback.children.some(
            (l) => l instanceof T.SpotLight && l.target === o,
          ),
      );
      for (const o of keep) {
        o.removeFromParent();
        model.add(o);
      }
      if (visual.wheels.length) {
        this.axle = Math.abs(visual.wheels[0].position.z);
        this.wheelOffset = Math.abs(visual.wheels[0].position.x);
      }
      model.position.copy(fallback.position);
      model.quaternion.copy(fallback.quaternion);
      this.root.remove(fallback);
      releaseVisual(fallback);
      this.vehicle = model;
      this.root.add(model);
      this.visual = visual;
      this.host.dataset.visualModel = String(index);
      this.brakeLamps = visual.rear;
      this.wheels = [];
      if (this.presentation?.finishCar(model)) visual.wheels.length = 0;
      void this.prepareGhost();
    } catch {
      /* Keep the local car when the detailed model cannot be loaded. */
    } finally {
      if (!this.disposed && generation === this.visualGeneration) {
        this.vehicle.visible = true;
        this.waitingForCarFrame = true;
      }
    }
  }
  clearGhost() {
    this.ghostGeneration++;
    this.ghostAbort?.abort();
    this.ghostAbort = null;
    if (this.ghostCar) {
      this.root.remove(this.ghostCar);
      this.release(this.ghostCar);
      this.ghostCar = null;
    }
    this.ghostReplay = null;
  }
  toggleGhost() {
    this.ghostVisible = !this.ghostVisible;
    this.callbacks.ghostVisibility?.(this.ghostVisible);
  }
  setGhost(source: GhostSource) {
    this.cancelPreparation();
    this.ghostSource = source;
    this.ghostVisible = true;
    this.callbacks.ghostVisibility?.(true);
    try {
      localStorage.setItem(this.prefix + "rally-ghost-source", source);
    } catch {}
    if (this.mode === "garage") void this.prepareGhost();
  }
  async prepareGhost() {
    this.clearGhost();
    if (this.selection.yard) return;
    if (!this.challenge && this.ghostSource === "off") {
      this.callbacks.ghost?.("Ghost off");
      return;
    }
    const generation = this.ghostGeneration;
    let replay: unknown = null,
      label = "My best";
    try {
      if (
        this.challenge &&
        matchingReplay(this.challenge.run, this.selection, this.selected)
      ) {
        replay = this.challenge.run;
        label = "Racing " + this.challenge.name;
      } else if (this.ghostSource === "personal") {
        replay = JSON.parse(
          localStorage.getItem(
            this.prefix + replayKey(this.selection, this.selected),
          ) || "null",
        );
        if (
          !matchingReplay(
            replay,
            this.selection,
            this.selected,
            this.best ?? undefined,
          )
        ) {
          this.callbacks.ghost?.(
            this.best
              ? "Set a new best to record your ghost"
              : "Complete a clean run to record your ghost",
          );
          return;
        }
      } else {
        const rival = this.ghostSource === "rival";
        this.callbacks.ghost?.(
          rival ? "Finding rival…" : "Loading leader’s ghost…",
        );
        const controller = new AbortController();
        this.ghostAbort = controller;
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const query = new URLSearchParams({
            edition: "v2",
            ...(this.selection.tour ? { tour: "2" } : {}),
            ...(this.selection.region ? { region: this.selection.region } : {}),
            stage: this.selection.stage,
            weather: this.selection.weather,
            reverse: String(this.selection.reverse),
            timeOfDay: timeOfDay(this.selection),
            track: String(this.selection.track ?? 1),
            car: String(this.selected),
          });
          if (rival) query.set("rival", "1");
          const response = await fetch(`/api/rally/ghost?${query}`, {
            signal: this.ghostAbort.signal,
          });
          if (!response.ok) throw new Error("unavailable");
          const data = await response.json();
          replay = data.replay;
          label = rival
            ? "Rival · " + data.name
            : data.name
              ? `Leader: ${data.name}`
              : "Leader";
        } finally {
          clearTimeout(timeout);
        }
      }
      if (
        generation !== this.ghostGeneration ||
        this.disposed ||
        (this.mode !== "garage" && this.mode !== "finished")
      )
        return;
      if (!matchingReplay(replay, this.selection, this.selected)) {
        this.callbacks.ghost?.(
          this.ghostSource === "rival"
            ? "No faster rival recording"
            : "Leader’s ghost unavailable",
        );
        return;
      }
      this.ghostReplay = replay;
      this.ghostCar = cloneGhost(this.vehicle, "#b6f7ed", 0.3);
      this.ghostCar.visible = false;
      this.root.add(this.ghostCar);
      this.callbacks.ghost?.(label);
    } catch {
      if (generation === this.ghostGeneration)
        this.callbacks.ghost?.("Ghost unavailable · racing still works");
    }
  }
  private replaySample(time: number) {
    const p = this.vehicle.position,
      s = [
        time,
        Number(p.x.toFixed(2)),
        Number(p.z.toFixed(2)),
        Number(this.angle.toFixed(4)),
      ];
    s.push(
      Number(p.y.toFixed(3)),
      Number(this.vehicle.rotation.x.toFixed(4)),
      Number(this.vehicle.rotation.z.toFixed(4)),
    );
    return s;
  }
  completeRun() {
    if (this.mode !== "race") return;
    if (this.time > 600) this.markPractice("time-limit");
    if ((this.trace.at(-1)?.[0] ?? -1) >= this.time) {
      this.trace.pop();
      this.replaySamples.pop();
    }
    this.trace.push([
      this.time,
      this.vehicle.position.x,
      this.vehicle.position.z,
    ]);
    this.replaySamples.push(this.replaySample(this.time));
    const replay: Replay | undefined =
      this.cleanRun && this.time <= 600 && this.replaySamples.length <= 2600
        ? {
            version: 2,
            selection: { ...this.selection },
            car: this.selected,
            time: this.time,
            samples: this.replaySamples,
          }
        : undefined;
    this.resultReplay = {
      version: 2,
      selection: { ...this.selection },
      car: this.selected,
      time: this.time,
      samples: this.replaySamples.map((s) => [...s]),
    };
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
      this.cleanRun ? this.trace : [],
      replay,
      { eligible: this.cleanRun, reasons: [...this.reasons] },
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
    if (this.performanceSession) {
      if (freshRun) {
        this.performanceSession.start();
        this.performanceStage = "";
      } else if (mode !== "race") this.performanceSession.interrupt();
    }
    this.mode = mode;
    this.presentation?.sound.changeMode(mode, freshRun);
    this.audio?.setMode(mode);
    this.callbacks.mode(mode);
    if (mode === "finished") void this.prepareGhost();
  }
  markPractice(reason: RunReason) {
    this.cleanRun = false;
    if (!this.reasons.includes(reason)) {
      this.reasons.push(reason);
      this.callbacks.practice?.([...this.reasons]);
    }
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
  sectorGates: number[] = [];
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
    this.sectorGates = [];
    this.flightTime = 0;
    this.referenceTimes = [];
    this.motorSamples = [];
    this.presentation?.clearTyres();
    this.plume?.reset();
    this.fountains?.reset();
    this.resultReplay = null;
    this.replayClock = 0;
    this.surfaceEffects?.reset();
    this.checkpointEffects?.reset();
    this.splitReference = [];
    this.notifications.clear();
    this.callbacks.checkpoints?.([]);
    this.reasons = [];
    this.callbacks.practice?.([]);
  }
  private readonly lead = new T.Vector3();
  private crestView = 0;
  private readonly chase = new T.Vector3();
  private followReady = false;
  resetPosition() {
    this.followReady = false;
    this.crest?.reset();
    this.load?.reset();
    this.presentation?.recover();
    this.surfaceEffects?.drag.reset();
    if (this.mode === "race" && !this.selection.yard) {
      this.markPractice("car-recovered");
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
      this.checkpoint = 0;
      this.time = 0;
      this.trace = [];
      this.replaySamples = [];
      this.resetPosition();
      this.setMode("race", true);
      void this.ensureAudio().catch(() => this.audioFailed());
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
    this.checkpoint = 0;
    this.time = 0;
    this.recoveryPenalty = 0;
    this.countdown = retry ? 1 : 3;
    this.cleanRun = true;
    this.replaySamples = [];
    this.atmosphere.reset();
    this.buildReference();
    let reference = this.ghostReplay;
    if (!this.challenge && this.ghostSource === "off") {
      try {
        const personal = JSON.parse(
          localStorage.getItem(
            this.prefix + replayKey(this.selection, this.selected),
          ) || "null",
        );
        if (
          matchingReplay(
            personal,
            this.selection,
            this.selected,
            this.best ?? undefined,
          )
        )
          reference = personal;
      } catch {}
    }
    this.splitReference = reference ? checkpointSplits(reference) : [];
    this.ghostGeneration++;
    this.ghostAbort?.abort();
    if (this.ghostSource !== "off" && !this.ghostReplay)
      this.callbacks.ghost?.("No ghost for this attempt");
    this.trace = [];
    this.traceAt = 0;
    this.callbacks.start?.();
    this.resetPosition();
    this.setMode("countdown");
    void this.ensureAudio().catch(() => this.audioFailed());
  }
  garage() {
    this.miniature.set(this.miniature.graphics);
    if (this.preparation) this.cancelPreparation();
    this.clearFeedback();
    this.atmosphere.reset();
    this.setMode("garage");
    if (!this.visual)
      this.modelPending = this.installVehicle(
        this.selected,
        this.visualGeneration,
        this.vehicle,
      );
    void this.prepareGhost();
    this.checkpoint = 0;
    this.resetPosition();
    void this.ensureAudio().catch(() => this.audioFailed());
  }
  pause() {
    if (this.mode === "paused") {
      this.setMode(this.resumeMode);
      void this.ensureAudio().catch(() => this.audioFailed());
    } else if (this.mode === "race" || this.mode === "countdown") {
      this.resumeMode = this.mode;
      this.setMode("paused");
    }
  }
  async sound(muted: boolean) {
    if (!muted) this.audioUnlocked = true;
    this.muted = muted;
    try {
      localStorage.setItem(this.prefix + "rally-muted", String(muted));
    } catch {}
    if (muted) {
      this.audio?.pause();
      return;
    }
    try {
      await this.ensureAudio();
    } catch (error) {
      this.audio?.pause();
      throw error;
    }
  }
  private audioFailed() {
    // Playback availability is separate from the player's remembered mute choice.
    if (!this.disposed && !this.muted && this.audioUnlocked)
      this.callbacks.audioError?.();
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
  private audioUnlocked = false;
  unlockAudio() {
    this.audioUnlocked = true;
    void this.ensureAudio().catch(() => this.audioFailed());
  }
  prepareAudio() {
    if (this.audio) return;
    this.audio = new RallyAudio(
      () => this.audioFailed(),
      (active) => this.callbacks.audioPlayback?.(active),
      this.presentation?.sound,
    );
    this.audio.setCar(this.selected);
    this.audio.setEnvironment(this.selection.stage);
    this.audio.setMode(this.mode);
    this.audio.replayMotor = this.watchingReplay;
  }
  async ensureAudio() {
    if (!this.audioUnlocked) return;
    if (
      this.muted ||
      this.disposed ||
      document.hidden ||
      this.mode === "paused"
    )
      return;
    this.prepareAudio();
    await this.audio?.enable();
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
      void this.ensureAudio().catch(() => this.audioFailed());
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
  tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    if (document.hidden) {
      this.last = now;
      return;
    }
    const interval =
      this.mode === "garage" || this.mode === "paused" ? 1000 / 30 : 1000 / 60;
    const nextFrame = pacedFrame(now, this.renderedAt, interval, true);
    if (nextFrame === null) return;
    this.renderedAt = nextFrame;
    this.nearestCache.clear();
    this.metrics.cpuStart();
    const frameDt = (now - (this.last || now)) / 1000;
    const dt =
      this.watchingReplay && this.frozen
        ? 0
        : Math.min(frameDt, 0.04) *
          (this.directing && this.resultReplay
            ? this.director.rate(this.replayClock, this.resultReplay.time)
            : 1);
    this.last = now;
    const pad = navigator.getGamepads?.()?.find((p) => p?.connected);
    let steer = 0,
      throttle = 0,
      brake = 0,
      hand = false;
    if (!!pad !== this.padConnected) {
      if (!pad && this.padConnected) this.blur();
      this.padConnected = !!pad;
      this.callbacks.pad(
        pad ? "Controller connected" : "Controller disconnected",
      );
    }
    if (pad) {
      const buttons = pad.buttons.map((b) => b.pressed),
        edge = (i: number) => buttons[i] && !this.previousButtons[i];
      steer = Math.abs(pad.axes[0] || 0) > 0.12 ? pad.axes[0] : 0;
      throttle = pad.buttons[7]?.value || 0;
      brake = pad.buttons[6]?.value || 0;
      hand = buttons[0];
      if (
        this.menuOpen ||
        this.mode === "garage" ||
        this.mode === "paused" ||
        this.mode === "finished"
      ) {
        if (edge(12)) this.callbacks.menu?.("previous");
        if (edge(13)) this.callbacks.menu?.("next");
        if (edge(14)) this.callbacks.menu?.("left");
        if (edge(15)) this.callbacks.menu?.("right");
        if (edge(0)) this.callbacks.menu?.("activate");
        if (edge(1) || edge(9)) this.callbacks.menu?.("back");
        if (this.mode === "garage" && !this.menuOpen) {
          if (edge(4)) this.choose(this.selected - 1);
          if (edge(5)) this.choose(this.selected + 1);
        }
      } else {
        if (edge(9)) this.pause();
        if (edge(3) && this.mode === "race") this.resetPosition();
        if (edge(2) && this.mode === "race") this.toggleGhost();
        if (edge(0) && this.mode === "celebrating") this.skipCelebration();
      }
      this.previousButtons = buttons;
    } else this.previousButtons = [];
    if (!this.touchHeld) this.touchSteer *= Math.exp(-dt * 13);
    if (this.touchHeld || Math.abs(this.touchSteer) > 0.005)
      steer = this.touchSteer;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) steer = -1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) steer = 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) throttle = 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) brake = 1;
    {
      if (this.driveInput.steer) steer = this.driveInput.steer;
      if (this.driveInput.go) throttle = 1;
      if (this.driveInput.brake) brake = 1;
    }
    hand = hand || this.keys.has("Space");
    // Keep full-lock inputs normalised for tyres, haptics and animation.
    // Gain above 1 belongs on yaw, or digital steering clips at 100%.
    const sensitivity = this.controls.sensitivity;
    steer = T.MathUtils.clamp(steer * Math.min(1, sensitivity), -1, 1);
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
    if (this.mode === "countdown") {
      this.countdown -= dt;
      if (this.countdown <= 0) this.setMode("race");
    }
    if (this.mode === "race") {
      this.movementFrom.copy(this.vehicle.position);
      this.time += dt;
      const c = cars[this.selected];
      const forward = new T.Vector3(
        Math.sin(this.angle),
        0,
        Math.cos(this.angle),
      );
      const speed = this.velocity.dot(forward);
      const road = this.nearest(
        this.vehicle.position.x,
        this.vehicle.position.z,
      );
      const tuning = handling(
        speed,
        steer,
        c.grip * surfaceGrip(this.selection),
        hand,
        road.distance > 5.6,
      );
      const paceScale = pace;
      const lateral = this.velocity.x * forward.z - this.velocity.z * forward.x;
      {
        this.load.update(
          dt,
          this.selected,
          speed,
          lateral,
          steer,
          throttle,
          brake,
          !hand && !this.crest.airborne,
        );
        const guide = this.presentation?.guide?.[road.index];
        if (guide && !hand && road.distance < 5.6)
          tuning.grip *=
            this.load.grip *
            roadGrip(
              this.selection.weather,
              this.time,
              Math.hypot(
                guide.x - this.vehicle.position.x,
                guide.z - this.vehicle.position.z,
              ),
            );
        tuning.drag = vergeDrag(
          this.selection.yard ? Math.min(7, road.distance) : road.distance,
          hand,
        );
        if (!hand)
          tuning.grip =
            cornerGrip(tuning.grip, speed, lateral, steer, throttle, brake) *
            tyreResponse(
              this.selected,
              this.selection.stage,
              this.selection.weather,
              speed,
              lateral,
              steer,
            );
      }
      const motor = engine(
        speed / paceScale,
        throttle,
        this.rpm,
        this.limited,
        dt,
        false,
      );
      this.rpm = motor.rpm;
      this.limited = motor.limited;
      const yaw =
        -steer *
        c.steer *
        (Math.max(1, sensitivity) *
          turnGain *
          this.load.yaw *
          character(this.selected).rack *
          (steer * lateral < 0 ? 1.06 : 1)) *
        (this.crest.airborne ? 0.16 : 1) *
        steeringAuthority(speed, throttle, brake, road.distance > 5.6) *
        dt;
      this.angle += yaw;
      // Front axle bite redirects momentum immediately while leaving the rear free.
      if (!hand && !this.crest.airborne && speed > 3 && yaw) {
        const bite =
          yaw *
          this.load.bite *
          frontBite(speed, lateral, steer, throttle) *
          Math.min(1, (speed - 3) / 10);
        const { x, z } = this.velocity;
        this.velocity.x = x * Math.cos(bite) + z * Math.sin(bite);
        this.velocity.z = z * Math.cos(bite) - x * Math.sin(bite);
      }
      const longitudinal = forward.clone().multiplyScalar(speed);
      const rolling =
        !hand && !brake && throttle && speed > 6 ? this.velocity.length() : 0;
      this.velocity.lerp(
        longitudinal,
        this.crest.airborne ? 0 : 1 - Math.exp(-tuning.grip * dt),
      );
      if (rolling) carrySlide(this.velocity, rolling, throttle);
      const stopping = brakeForce(speed, throttle);
      const acceleration =
        (this.limited ? 0 : throttle * c.power * paceScale * powerGain) -
        brake * stopping;
      if (!this.crest.airborne)
        this.velocity.addScaledVector(forward, acceleration * dt);
      this.velocity.multiplyScalar(
        this.surfaceEffects.drag.step(
          dt,
          this.vehicle.position,
          this.surfaceEffects.puddles,
        ),
      );
      this.velocity.multiplyScalar(Math.exp(-tuning.drag * dt));
      const maxSpeed = 25 * paceScale;
      if (this.velocity.length() > maxSpeed) this.velocity.setLength(maxSpeed);
      this.vehicle.position.addScaledVector(this.velocity, dt);
      for (const obstacle of this.obstacles) {
        const dx = this.vehicle.position.x - obstacle.x,
          dz = this.vehicle.position.z - obstacle.z,
          d = Math.hypot(dx, dz);
        if (d < obstacle.radius + 1 && d > 0) {
          this.vehicle.position.x =
            obstacle.x + (dx / d) * (obstacle.radius + 1);
          this.vehicle.position.z =
            obstacle.z + (dz / d) * (obstacle.radius + 1);
          {
            const hit = deflect(this.velocity, dx / d, dz / d);
            if (hit > 2) this.presentation.impact(hit);
          }
        }
      }
      this.vehicle.rotation.y = this.angle;
      this.vehicle.rotation.z = 0;
      this.vehicle.position.y =
        Math.sin(now * 0.033) * Math.min(Math.abs(speed) * 0.002, 0.035);
      const extent = courseScale(this.selection),
        maxX = 81 * extent,
        maxZ = 76 * extent;
      if (
        Math.abs(this.vehicle.position.x) > maxX ||
        Math.abs(this.vehicle.position.z) > maxZ
      ) {
        this.vehicle.position.x = T.MathUtils.clamp(
          this.vehicle.position.x,
          -maxX,
          maxX,
        );
        this.vehicle.position.z = T.MathUtils.clamp(
          this.vehicle.position.z,
          -maxZ,
          maxZ,
        );
        {
          const { x, z } = this.vehicle.position;
          const nx = Math.abs(x) === maxX ? -Math.sign(x) : 0;
          const nz = Math.abs(z) === maxZ ? -Math.sign(z) : 0;
          if (nx) deflect(this.velocity, nx, 0);
          if (nz) deflect(this.velocity, 0, nz);
          if (throttle > 0 && Math.abs(steer) < 0.05 && road.distance > 5.6) {
            const length = Math.hypot(nx, nz);
            this.angle += edgeTurn(this.angle, nx / length, nz / length, dt);
            this.vehicle.rotation.y = this.angle;
          }
        }
      }
      {
        const v = this.vehicle,
          p = v.position;
        this.crest.step(
          this.floor,
          p.x,
          p.z,
          this.angle,
          this.axle,
          this.wheelOffset,
          this.velocity.length(),
          dt,
          !!this.ramps[0]?.compact,
        );
        p.y = this.crest.y;
        v.rotation.set(this.crest.pitch, this.angle, this.crest.roll, "YXZ");
        if (this.crest.impact > 0.1)
          this.presentation?.impact(this.crest.impact * 14);
      }

      if (!this.selection.yard) {
        if (
          this.time <= 600 &&
          this.time - (this.motorSamples.at(-1)?.time ?? -1) >= 0.049
        ) {
          this.motorSamples.push({
            steer,
            hand,
            time: this.time,
            speed: this.velocity.length(),
            rpm: this.rpm,
            limited: this.limited,
            throttle,
            brake,
            corner: Math.abs(steer),
            sliding:
              hand || (Math.abs(steer) > 0.6 && this.velocity.length() > 8),
          });
        }
        if (
          this.time >= this.traceAt &&
          this.time <= 600 &&
          this.trace.length < 2599
        ) {
          this.trace.push([
            Number(this.time.toFixed(3)),
            Number(this.vehicle.position.x.toFixed(2)),
            Number(this.vehicle.position.z.toFixed(2)),
          ]);
          this.replaySamples.push(
            this.replaySample(Number(this.time.toFixed(3))),
          );
          this.traceAt = this.time + 0.25;
        }
        const passage = advanceCheckpoints(
          this.points,
          this.checkpoints,
          this.checkpoint,
          this.movementFrom,
          this.vehicle.position,
          this.time,
        );
        this.checkpoint = passage.cursor;
        if (passage.events.length) {
          if (passage.events.some((e) => e.outcome === "missed"))
            this.markPractice("missed-checkpoint");
          this.checkpointEffects.emit(passage.events);
          for (const event of passage.events) {
            if (event.outcome !== "accepted") continue;
            if (event.checkpoint === 6 || event.checkpoint === 12) {
              if (this.sectorGates.length === event.checkpoint / 6 - 1) {
                event.sectorTime = event.time - (this.sectorGates.at(-1) ?? 0);
                this.sectorGates.push(event.time);
              }
            }
            const reference = this.splitReference[event.checkpoint - 1];
            if (this.cleanRun && reference !== undefined)
              event.delta = event.time - reference;
          }
          this.notifications.push(passage.events);
          this.callbacks.checkpoints?.([...this.notifications.items]);
        }
        if (passage.finished) this.completeRun();
      }
    }
    if (this.mode === "celebrating") {
      const show = this.selection.tour && !this.atmosphere.reduced;
      const previous = this.arrival;
      this.arrival += dt;
      if (show && previous < 1.55 && this.arrival >= 1.55)
        this.atmosphere.celebrate();
      const t = Math.min(1, this.arrival / 3),
        ease = 1 - Math.pow(1 - t, 3);
      const { finish, approach } = this.atmosphere.layout;
      const lead = this.arrivalFrom.distanceTo(finish),
        length = approach.getLength(),
        travel = ease * (lead + length);
      const u = Math.max(0, Math.min(1, (travel - lead) / length));
      if (travel < lead)
        this.vehicle.position.lerpVectors(
          this.arrivalFrom,
          finish,
          travel / lead,
        );
      else this.vehicle.position.copy(approach.getPointAt(u));
      const tangent =
        travel < lead
          ? finish.clone().sub(this.arrivalFrom)
          : approach.getTangentAt(u);
      this.vehicle.rotation.set(
        0,
        headingBetween(
          this.arrivalAngle,
          Math.atan2(tangent.x, tangent.z),
          Math.min(1, t * 6),
        ),
        0,
        "XYZ",
      );
      if (t === 1 && (!show || this.arrival >= 4.9)) {
        if (!show) this.atmosphere.celebrate();
        this.setMode("finished");
      }
    }
    let recordedSpeed: number | undefined;
    if (this.mode === "finished" && this.replayEnabled && this.resultReplay) {
      this.replayClock = (this.replayClock + dt) % this.resultReplay.time;
      this.checkpointEffects.seek(this.replayClock);
      const pose = replayPose(this.resultReplay, this.replayClock);
      if (pose) {
        const motor = replayMotor(this.motorSamples, this.replayClock);
        brake = motor?.brake ?? 0;
        hand = motor?.hand ?? false;
        steer = motor?.steer ?? 0;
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
      }
      if (pose) {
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
        this.vehicle.position.set(
          pose.x,
          this.playbackHeight(pose.x, pose.z, profile.y * shoulder + 0.08) + 0,
          pose.z,
        );
        if (pose.y !== undefined)
          this.vehicle.position.y = this.playbackHeight(pose.x, pose.z, pose.y);
        this.vehicle.rotation.set(
          pose.pitch ?? profile.pitch,
          pose.angle,
          pose.roll ?? profile.roll,
          "YXZ",
        );
      }
    }

    if (this.ghostCar) {
      const pose =
        this.ghostReplay && (this.mode === "race" || this.mode === "paused")
          ? replayPose(this.ghostReplay, this.time)
          : null;
      this.ghostCar.visible = Boolean(pose && this.ghostVisible);
      if (pose) {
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
        this.ghostCar.position.set(
          pose.x,
          this.playbackHeight(pose.x, pose.z, profile.y * shoulder + 0.08) + 0,
          pose.z,
        );
        if (pose.y !== undefined)
          this.ghostCar.position.y = this.playbackHeight(
            pose.x,
            pose.z,
            pose.y,
          );
        this.ghostCar.rotation.set(
          pose.pitch ?? profile.pitch,
          pose.angle,
          pose.roll ?? profile.roll,
          "YXZ",
        );
      }
    }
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
          if (this.audio) this.metrics.voice(this.audio.diagnostics);
        }
      }
      if (this.time >= this.subtitleUntil) this.showSubtitle("");
    }
    if (this.notifications.tick(dt, this.mode === "paused"))
      this.callbacks.checkpoints?.([...this.notifications.items]);
    this.scenery.update(
      this.mode === "paused" ? 0 : dt,
      this.atmosphere.reduced,
      this.vehicle.position,
      this.points,
    );
    this.surfaceEffects.update(
      this.mode === "paused" ? 0 : dt,
      this.vehicle.position,
      this.angle,
      this.velocity.length(),
      this.mode === "race" && !this.crest.airborne,
    );

    const replaying = this.mode === "finished" && this.replayEnabled;
    this.inFlight = replaying
      ? this.vehicle.position.y -
          this.floor(this.vehicle.position.x, this.vehicle.position.z) >
        0.25
      : this.mode === "race" && this.crest.airborne;
    if (this.mode === "race" && this.inFlight) this.flightTime += dt;
    if (!this.selection.yard)
      this.atmosphere.update(
        this.mode === "paused" ? 0 : dt,
        now / 1000,
        this.vehicle.position,
        this.velocity.length(),
        this.mode === "race",
        this.inFlight,
      );
    this.checkpointEffects.update(this.mode === "paused" ? 0 : dt);
    if (this.mode !== "paused") this.updateWeather(dt);
    const effectDt = this.mode === "paused" ? 0 : dt;
    const spray =
        this.selection.weather === "rain" || this.selection.weather === "snow",
      dirt = this.selection.stage !== "mountain",
      emitting = this.mode === "race" && !this.inFlight && (dirt || spray);
    this.plume?.update(
      effectDt,
      this.vehicle.position,
      this.angle,
      this.velocity.length(),
      emitting ? (hand || Math.abs(steer) > 0.5 ? 1 : 0.8) : 0,
      false,
    );
    this.fountains?.update(
      effectDt,
      this.routeProgress(this.vehicle.position),
      this.mode === "race",
      this.atmosphere.reduced,
    );
    const braking = (this.mode === "race" || replaying) && brake > 0.05;
    for (const lamp of this.brakeLamps)
      (lamp.material as T.MeshStandardMaterial).emissiveIntensity = braking
        ? 3
        : timeOfDay(this.selection) === "midday"
          ? 0.15
          : 0.65;
    for (const halo of this.brakeHalos) {
      if (this.presentation?.hasWake) {
        const lit = (this.mode === "race" || replaying) && (braking || hand);
        halo.visible =
          replaying || this.mode === "race" || this.mode === "paused";
        halo.scale.setScalar(lit ? 2.6 : 1.68);
        const dim = spray || timeOfDay(this.selection) !== "midday";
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
    const target = this.vehicle.position.clone();
    const mountain = mountainStage(this.selection);
    const grade = mountain ? this.passAt(this.routeProgress(target)) : 0;
    // Keep the horizon steady so the car visibly rises away from its shadow.
    if (
      this.mode === "race" ||
      this.mode === "paused" ||
      (this.mode === "finished" && this.replayEnabled)
    )
      target.y -= Math.max(0, target.y - grade - 0.08) * 0.82;
    let desired: T.Vector3;
    if (this.mode === "garage") {
      const orbit = !this.atmosphere.reduced ? Math.sin(now * 0.00027) : 0;
      this.vehicle.rotation.y = this.atmosphere.reduced ? -0.32 : now * 0.00017;
      target.y = 0.5;
      const { width, height } = this.viewport;
      const compact = width > height && height <= 550;
      // Let the garage fill the free area beside the setup panel.
      const aspect = width / height;
      this.camera.zoom =
        Math.min(compact ? 3.5 : 3.25, aspect * (aspect > 1 ? 3.05 : 5.6)) +
        orbit * 0.045;
      if (width > height) {
        const offset =
          (Math.min(compact ? 465 : 510, width * 0.48) * 17) /
          (height * this.camera.zoom);
        target.add(
          new T.Vector3(18, 0, -14).normalize().multiplyScalar(offset),
        );
      } else target.y -= 5.75 / this.camera.zoom;
      desired = target
        .clone()
        .add(
          new T.Vector3(14 + orbit * 1.9, 9.3 + orbit * 1.4, 18 - orbit * 1.35),
        );
      this.camera.position.copy(desired);
    } else if (
      this.mode === "finished" &&
      this.replayEnabled &&
      this.resultReplay
    ) {
      {
        // Give the results panel room while the replay gently follows the next turn.
        const motion = this.atmosphere.reduced
          ? 0
          : Math.sin(this.replayClock * 0.42);
        if (!this.watchingReplay) {
          if (this.viewport.width > this.viewport.height)
            target.add(new T.Vector3(9, 0, -9));
          else target.y -= 8;
        }
        desired = target
          .clone()
          .add(
            new T.Vector3(26 + motion * 4, 29 - motion * 3, 29 - motion * 4),
          );
        if (
          this.watchingReplay &&
          !this.directing &&
          !this.atmosphere.reduced
        ) {
          const t = this.replayClock,
            r = this.resultReplay;
          const a = replayPose(r, Math.max(0, t - 0.55)),
            b = replayPose(r, Math.min(r.time, t + 0.55));
          const bend = a && b ? Math.sin((b.angle - a.angle) * 0.5) : 0;
          const finish = 1 - T.MathUtils.smoothstep(r.time - t, 0, 2.6);
          const air = T.MathUtils.smoothstep(
            this.vehicle.position.y -
              this.floor(this.vehicle.position.x, this.vehicle.position.z),
            0.2,
            2,
          );
          desired.x += bend * 5 + finish * 6;
          desired.z -= bend * 5;
          desired.y -= air * 8 + finish * 5;
        }
        // Cut to the start on entry and each loop instead of flying across the course.
        if (this.watchingReplay && this.replayClock <= dt)
          this.camera.position.copy(desired);
        this.camera.zoom = 1.45 + motion * 0.12;
        if (this.directing) {
          target.copy(this.vehicle.position);
          target.y += 0.74;
          const shot = this.director.frame(
            this.resultReplay,
            this.replayClock,
            target,
            this.viewport.width / Math.max(1, this.viewport.height),
          );
          desired = shot.position;
          this.camera.position.copy(desired);
          this.camera.zoom = shot.zoom;
        }
      }
    } else if (
      this.selection.tour &&
      this.mode === "celebrating" &&
      !this.atmosphere.reduced
    ) {
      const { center, angle } = this.atmosphere.layout;
      const reveal = T.MathUtils.smoothstep(this.arrival, 0, 1.65);
      target.lerp(center, reveal);
      target.y += 3.1 * reveal;
      // Arc around the approach at a constant radius instead of cutting through the overhead pole.
      const bearing = headingBetween(
        Math.PI / 4,
        angle + Math.atan2(7, -34),
        reveal,
      );
      const radius = T.MathUtils.lerp(
        Math.hypot(28, 28),
        Math.hypot(7, 34),
        reveal,
      );
      // Portrait shows more ground in front of the stand. Keep the near plane clear of it.
      const portrait =
        T.MathUtils.smoothstep(
          this.viewport.height / this.viewport.width,
          1.15,
          2,
        ) * reveal;
      desired = target
        .clone()
        .addScaledVector(
          new T.Vector3(
            Math.sin(bearing) * radius,
            36 - 14 * reveal + 5 * portrait,
            Math.cos(bearing) * radius,
          ),
          1 + 0.24 * portrait,
        );
      this.camera.position.copy(desired);
      const zoom = Math.min(
        1.95,
        (2.12 * this.viewport.width) / this.viewport.height,
      );
      this.camera.zoom = T.MathUtils.lerp(
        raceZoom(this.miniature.mobile),
        zoom,
        reveal,
      );
    } else if (this.mode === "celebrating" || this.mode === "finished") {
      target.lerp(this.atmosphere.layout.center, 0.6);
      if (this.mode === "finished") {
        if (this.host.clientWidth > this.host.clientHeight)
          target.add(new T.Vector3(8, 0, -8));
        else target.y -= 8;
      }
      desired = target.clone().add(new T.Vector3(20, 24, 20));
      this.camera.zoom = 1.3;
    } else {
      {
        // Move a fixed rig. Steering never changes the viewing angle.
        if (!this.followReady) {
          this.crestView = 0;
          this.chase.copy(target);
          this.lead.set(0, 0, 0);
          this.followReady = true;
        }
        const step = this.mode === "paused" ? 0 : dt;
        this.lead.lerp(this.velocity, 1 - Math.exp(-step * 5));
        this.chase.lerp(target, 1 - Math.exp(-step * 15));
        const airborne = this.inFlight && !this.atmosphere.reduced;
        this.crestView = T.MathUtils.damp(
          this.crestView,
          airborne ? 1 : 0,
          airborne ? 6 : 3.8,
          step,
        );
        target
          .copy(this.chase)
          .addScaledVector(this.lead, 0.23 + 0.052 * this.crestView);
      }
      const reveal =
        mountain && !this.atmosphere.reduced
          ? T.MathUtils.smoothstep(this.chase.y, 2, 19)
          : 0;
      desired = target
        .clone()
        .add(new T.Vector3(28, 36 - 6 * reveal - 3.8 * this.crestView, 28));
      this.camera.position.copy(desired);
      this.camera.zoom =
        raceZoom(this.miniature.mobile, reveal) * (1 - 0.037 * this.crestView);
    }
    this.camera.position.lerp(
      desired,
      this.mode === "garage" ? 0.05 : 1 - Math.exp(-dt * 7),
    );
    this.camera.lookAt(target);
    this.resizeCamera();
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
    const activeCamera = this.camera;
    this.visual?.update(
      this.mode === "paused" ? 0 : dt,
      this.velocity.x * Math.sin(this.angle) +
        this.velocity.z * Math.cos(this.angle),
      steer,
      braking,
      timeOfDay(this.selection) !== "midday",
    );
    if (this.performanceSession && this.mode === "race") {
      this.performanceStage ||=
        (this.selection.yard
          ? "Sandbox"
          : (destination(this.selection)?.name ?? this.selection.stage)) +
        " · " +
        this.selection.weather +
        " · " +
        timeOfDay(this.selection);
      this.performanceSession.sample(
        frameDt,
        this.performanceStage,
        this.miniature.profile,
      );
    }
    if (this.counter && frameDt > 0 && frameDt < 0.25) {
      this.elapsedFrames++;
      this.counterTime += frameDt;
      if (this.counterTime >= 0.7) {
        const canvas = this.renderer.domElement;
        this.counter.textContent =
          Math.round(this.elapsedFrames / this.counterTime) +
          " fps · " +
          ((1000 * this.counterTime) / this.elapsedFrames).toFixed(1) +
          " ms · " +
          this.miniature.profile +
          " · " +
          canvas.width +
          "×" +
          canvas.height;
        this.elapsedFrames = this.counterTime = 0;
      }
    }
    this.metrics.begin();
    this.presentation?.update(
      this,
      activeCamera,
      effectDt,
      braking || hand,
      steer,
      hand,
    );
    this.miniature.render(
      activeCamera,
      frameDt,
      this.mode === "race" || this.mode === "countdown" || replaying,
      this.metrics.gpuMs,
    );
    this.metrics.end(frameDt, this.mode === "race", this.miniature.profile);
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
    this.cancelPreparation();
    this.disposed = true;
    this.haptics.stop();
    this.clearGhost();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    window.removeEventListener("keydown", this.keydown);
    window.removeEventListener("keyup", this.keyup);
    window.removeEventListener("blur", this.blur);
    document.removeEventListener("visibilitychange", this.visibility);
    this.checkpointEffects?.dispose();
    this.presentation?.clearStage();
    this.release(this.root);
    this.showPerformance(false);
    this.metrics.dispose();
    this.miniature.dispose();
    this.environmentMap?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.audio?.dispose();
  }
}
