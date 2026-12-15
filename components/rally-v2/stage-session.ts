import * as T from "three";
import type { RallyWorld } from "./world";
import type { GhostSession } from "./ghost-session";
import type { SeasonalPresentation } from "./presentation";
import { StageEffects } from "./stage-effects";
import { mountainStage, courseScale } from "../rally-core/stages";
import { RouteIndex } from "../rally-core/route-index";
import { gradeHeight } from "../rally-core/jumps";
import { loadStage, attachStage } from "./stage-loader";
import type { Ramp } from "../rally-core/jumps";
import { rampHeight } from "./scenery";
import { stagePoints, type StageSelection } from "../rally-core/stages";
import type { Relief } from "./crest";
import type { RenderPipeline } from "./render-pipeline";
import type { VehicleSession } from "./vehicle-session";
import type { StageProgress } from "./stage-progress";
export class StageSession {
  private routeIndex: RouteIndex | null = null;
  private nearestCache = new Map<
    string,
    {
      index: number;
      distance: number;
    }
  >();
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
  configure(selection: StageSelection) {
    const w = this.world;
    if (w.disposed || w.mode !== "garage") return;
    this.clear();
    w.selection = { ...selection, laps: undefined, circuitVersion: undefined };
    this.mount();
    w.audio?.setEnvironment(selection.stage);
  }
  mount() {
    const w = this.world;
    w.points = stagePoints(w.selection);
    this.routeIndex = new RouteIndex(w.points);
    const stage = loadStage(w, this.presentation, this.pipeline);
    this.ramps = stage.ramps;
    this.relief = stage.heights;
    this.rampBounds = stage.bounds;
    this.roadSurface = stage.road;
    const plume = attachStage(w, this.presentation, this.pipeline, stage);
    this.activeEffects = new StageEffects(
      w,
      this.presentation,
      this.floor,
      stage.scenery,
      stage.surfaceEffects,
      plume,
    );

    this.vehicles.mount(w.selected);
    w.miniature.set(w.miniature.graphics);
  }
  clear() {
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
    this.progress.checkpoint = 0;
    this.activeEffects = undefined;
    this.routeIndex = null;
    this.nearestCache.clear();
    this.roadSurface = null;
    this.relief = undefined;
    this.ramps = [];
    this.rampBounds = undefined;
  }
  beginFrame() {
    this.nearestCache.clear();
  }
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
      a = this.world.points[Math.min(i, 649)],
      b = this.world.points[Math.min(i + 1, 650)],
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
}
