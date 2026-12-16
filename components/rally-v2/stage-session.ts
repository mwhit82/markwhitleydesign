import { roadHalfWidth } from "../rally-core/course-width";
import * as T from "three";
import type { RallyWorld } from "./world";
import type { GhostSession } from "./ghost-session";
import type { SeasonalPresentation } from "./presentation";
import { StageEffects } from "./stage-effects";
import { mountainStage, courseScale } from "../rally-core/stages";
import { stageRoute } from "./stage-route";
import type { RouteIndex } from "../rally-core/route-index";
import { gradeHeight, rampHeight, type Ramp } from "../rally-core/jumps";
import { loadStage, attachStage } from "./stage-loader";
import { runStageWork } from "./stage-work";
import { stagePoints, type StageSelection } from "../rally-core/stages";
import type { Relief } from "./crest";
import type { RenderPipeline } from "./render-pipeline";
import type { VehicleSession } from "./vehicle-session";
import type { StageProgress } from "./stage-progress";
export class StageSession {
  private routeIndex: RouteIndex | null = null;
  // Reuse the last few wheel, centre and camera probes without string keys.
  private samples: {
    x: number;
    z: number;
    hit: { index: number; distance: number };
  }[] = [];
  private used = 0;
  ramps: Ramp[] = [];
  private activeEffects?: StageEffects;
  get effects() {
    return this.activeEffects!;
  }
  private roadSurface: T.Mesh | null = null;
  private relief?: Relief;
  private rampBounds?: T.Box3[];
  private surfaceRay = new T.Raycaster(
    new T.Vector3(),
    new T.Vector3(0, -1, 0),
  );

  constructor(
    private world: RallyWorld,
    private presentation: SeasonalPresentation,
    private pipeline: RenderPipeline,
    private vehicles: VehicleSession,
    private ghosts: GhostSession,
    private progress: StageProgress,
    private floor: (x: number, z: number) => number,
  ) {}
  private generation = 0;
  private nextCar = 0;
  private loading = false;
  get mounted() {
    return !this.loading && !!this.activeEffects;
  }

  selectCar(index: number) {
    if (this.mounted) return this.vehicles.choose(index);
    this.nextCar = ((index % 8) + 8) % 8;
    this.world.selected = this.nextCar;
    this.world.callbacks.select(this.nextCar);
  }

  async configure(selection: StageSelection, car = this.world.selected) {
    const w = this.world;
    if (w.disposed || w.mode !== "garage") return false;
    this.clear();
    const generation = this.generation;
    const current = () => !w.disposed && generation === this.generation;
    w.selection = { ...selection, laps: undefined, circuitVersion: undefined };
    this.nextCar = car;
    this.loading = true;
    w.callbacks.vehicleLoading?.(true);
    try {
      const timing = w.performanceSession?.newStage();
      const work = this.mount();
      const mounted = await runStageWork(
        timing ? timing.measure(work) : work,
        current,
        (phase) => w.callbacks.preparation?.(phase),
        (elapsed, longest) => w.performanceSession?.built(elapsed, longest),
      );
      if (!mounted || !current()) return false;
      w.audio?.setEnvironment(selection.stage);
      return true;
    } catch (error) {
      if (current()) {
        this.clear();
        w.callbacks.vehicleLoading?.(false);
        w.callbacks.preparation?.("");
      }
      throw error;
    } finally {
      if (current()) this.loading = false;
    }
  }
  private *mount() {
    const w = this.world;
    w.points = stagePoints(w.selection);
    this.routeIndex = stageRoute(w.points);
    const stage = yield* loadStage(w, this.presentation, this.pipeline);
    this.ramps = stage.ramps;
    this.relief = stage.heights;
    this.rampBounds = stage.bounds;
    this.roadSurface = stage.road;
    yield "Shaping terrain";
    const plume = yield* attachStage(
      w,
      this.presentation,
      this.pipeline,
      stage,
    );
    this.activeEffects = new StageEffects(
      w,
      this.presentation,
      this.floor,
      stage.scenery,
      stage.surfaceEffects,
      plume,
    );

    this.vehicles.mount(this.nextCar);
    w.miniature.set(w.miniature.graphics);
  }
  clear() {
    this.generation++;
    this.loading = false;
    const w = this.world;
    if (!this.routeIndex) return;
    w.cancelPreparation();
    this.vehicles.clear();
    this.ghosts.clear();
    w.checkpointEffects?.dispose();
    this.presentation.clearStage();
    w.release(w.root);
    w.root.clear();
    w.vehicle = new T.Group();
    w.obstacles = [];
    w.sites = [];
    w.precipitation = null;
    this.progress.reset();
    this.activeEffects = undefined;
    this.routeIndex = null;
    this.used = 0;
    this.roadSurface = null;
    this.relief = undefined;
    this.ramps = [];
    this.rampBounds = undefined;
  }
  beginFrame() {
    this.used = 0;
  }
  roadHeightAt(x: number, z: number) {
    if (this.relief) return this.relief.height(x, z);
    const near = this.nearest(x, z);
    return (
      0.04 +
      rampHeight(near.index, this.ramps) *
        T.MathUtils.clamp((roadHalfWidth + 2.4 - near.distance) / 2.4, 0, 1)
    );
  }
  passAt(station: number) {
    return gradeHeight(station, this.ramps);
  }
  playbackHeight(x: number, z: number, desired: number) {
    const floor = Math.max(desired, this.presentation?.groundAt(x, z) ?? 0);
    if (mountainStage(this.world.selection) && this.relief)
      return Math.max(floor, this.relief.height(x, z) + 0.04);
    if (
      this.rampBounds &&
      Math.abs(x) < 85 * courseScale(this.world.selection) &&
      Math.abs(z) < 80 * courseScale(this.world.selection)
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
  routeProgress(p: { x: number; z: number }) {
    const i = this.nearest(p.x, p.z).index,
      a = this.world.points[Math.min(i, this.world.points.length - 2)],
      b = this.world.points[Math.min(i + 1, this.world.points.length - 1)],
      dx = b.x - a.x,
      dz = b.z - a.z;
    return (
      Math.min(i, this.world.points.length - 2) +
      T.MathUtils.clamp(
        ((p.x - a.x) * dx + (p.z - a.z) * dz) /
          Math.max(0.0001, dx * dx + dz * dz),
        -0.5,
        1,
      )
    );
  }
  nearest(x: number, z: number) {
    for (let i = this.used - 1; i >= 0; i--) {
      const s = this.samples[i];
      if (s.x === x && s.z === z) return s.hit;
    }
    const hit = this.routeIndex!.nearest(x, z);
    if (this.used === 16) this.used = 0;
    const slot = (this.samples[this.used++] ??= { x, z, hit });
    slot.x = x;
    slot.z = z;
    slot.hit = hit;
    return hit;
  }
}
