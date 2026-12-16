import { Field } from "./landscape";
import { coverage } from "./coverage";
import { StageLighting, lightField } from "./stage-lighting";
import { StageEnvironment } from "./stage-environment";
import { RenderLifecycle } from "./render-lifecycle";
import { prepareRoad, finishSurface, shadeCrests } from "./road-materials";
import { Supporters } from "./supporters";
import { VehiclePresentation } from "./vehicle-presentation";
import { SpatialAudio } from "./spatial-audio";
import * as T from "three";
import { mountainStage } from "../rally-core/stages";
import type { StageSelection } from "../rally-core/stages";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import type { CheckpointEffects } from "../rally-core/checkpoint-effects";
import type { RallyWorld } from "./world";
import { isScenic, paintRoad, buildTerrain } from "./terrain";
import { seasonalRoad } from "./road";
import { servicePark, fireworks } from "./park";
import { SeasonalSound } from "./sound";

// Project the car towards the isometric camera at banner height. This also
// works on reverse routes and leaves distant signs and the timing strip solid.
export class Gantry {
  private readonly panels: T.Material[] = [];
  private readonly sponsor: boolean;
  private readonly cos: number;
  private readonly sin: number;
  constructor(private readonly gate: T.Object3D) {
    this.sponsor = gate.name === "sponsor-gantry";
    this.cos = Math.cos(gate.rotation.y);
    this.sin = Math.sin(gate.rotation.y);
    for (const mesh of gate.children) {
      if (!(mesh instanceof T.Mesh) || mesh.position.y < 1) continue;
      const mat = mesh.material;
      if (this.sponsor && mat.map && mesh.geometry instanceof T.PlaneGeometry) {
        // Each side of the bridge has its own sign. Face each outwards.
        mat.side = T.FrontSide;
        mesh.rotation.y = mesh.position.z < 0 ? Math.PI : 0;
      }
      if (this.sponsor) {
        // A solid truss and two outward faces occlude both the car and water.
        mat.transparent = false;
        mat.depthWrite = true;
        continue;
      }
      mat.transparent = true;
      mat.depthWrite = false;
      mat.forceSinglePass = true;
      this.panels.push(mat);
    }
  }
  update(p: T.Vector3, camera: T.Camera, garage: boolean, time = 0) {
    this.gate.visible = !garage;
    if (garage || this.sponsor) return;
    if (this.gate.userData.finishWind) {
      this.gate.userData.finishWind.value = time;
      return;
    }
    const e = camera.matrixWorld.elements;
    const lift =
      (this.gate.position.y + 5 - p.y - 0.8) /
      Math.max(0.1, e[9]);
    const x = p.x + e[8] * lift - this.gate.position.x,
      z = p.z + e[10] * lift - this.gate.position.z;
    const distance = Math.max(
      Math.abs(x * this.cos - z * this.sin) - 6.25 * this.gate.scale.x,
      Math.abs(x * this.sin + z * this.cos) - 0.26,
    );
    const opacity = 0.08 + 0.92 * T.MathUtils.smoothstep(distance, 2.4, 5);
    for (const mat of this.panels) mat.opacity = opacity;
  }
}

export class SeasonalPresentation {
  createSupporters() {
    return new Supporters();
  }
  guide?: T.Vector3[];
  private readonly lighting = new StageLighting();
  private readonly environment = new StageEnvironment();
  private readonly lifecycle = new RenderLifecycle();
  private get field() {
    return this.lifecycle.field;
  }
  get ready() {
    return this.lifecycle.ready;
  }
  private crew?: ReturnType<typeof coverage>;
  private height?: (x: number, z: number) => number;
  private lastReplayTime = -1;
  private surface?: (x: number, z: number) => number;
  private fireworks?: (time: number) => void;
  private readonly car = new VehiclePresentation();
  private readonly spatial: SpatialAudio;
  private signs: { flag: T.Mesh; post: T.Mesh }[] = [];
  registerSign(flag: T.Mesh, post: T.Mesh) {
    this.signs.push({ flag, post });
  }
  // Shrink the boards only when they are between the player and camera.
  // Flags share materials and must keep their accepted / missed state.
  private clearSightline(p: T.Vector3, camera: T.Camera) {
    const e = camera.matrixWorld.elements;
    for (const { flag, post } of this.signs) {
      const x = flag.position.x - p.x,
        z = flag.position.z - p.z;
      const along = x * e[8] + z * e[10];
      const dx = x * e[0] + z * e[2],
        dy = x * e[4] + z * e[6] + (flag.position.y - p.y - 0.8) * e[5];
      const scale =
        along > 0 ? T.MathUtils.smoothstep(dx * dx + dy * dy, 3.8, 13) : 1;
      if (scale === flag.scale.y) continue;
      flag.visible = post.visible = scale > 0.02;
      flag.scale.setScalar(scale);
      post.scale.setScalar(scale);
    }
  }
  readonly submerged = (x: number, z: number) => this.environment.submerged(x, z);
  readonly clearance = (x: number, z: number) =>
    this.field?.clearance(x, z) ?? -Infinity;
  groundAt(x: number, z: number) {
    if (!this.height) return 0;
    const h = this.height;
    return (
      Math.max(
        h(x, z),
        0.25 *
          (h(x - 1, z - 1) +
            h(x + 1, z + 1) +
            h(x + 1, z - 1) +
            h(x - 1, z + 1)),
      ) + 0.08
    );
  }
  recover() {
    this.field?.resetTrail();
    this.environment.recover();
    this.car.recover();
  }
  clearTyres() {
    this.car.resetFilm();
    this.environment.clearTyres();
  }
  private clock = 0;
  private gates: Gantry[] = [];
  readonly sound: SeasonalSound;
  paint = paintRoad;
  *paintSeasonal(
    ctx: CanvasRenderingContext2D,
    points: T.Vector3[],
    s: StageSelection,
  ) {
    if (!isScenic(s.stage)) return false;
    this.guide = yield* seasonalRoad(ctx, points, s, s.stage);
    return true;
  }
  get wakeInstances() {
    const mesh = this.environment.wake?.mesh;
    return mesh?.visible ? mesh.count : 0;
  }
  get hasWake() {
    return !!this.environment.wake;
  }
  constructor(readonly initial: StageSelection) {
    this.sound = new SeasonalSound(initial);
    this.spatial = new SpatialAudio(this.sound);
  }

  detachCar() {
    this.car.detach();
  }
  finishCar(model: T.Group) {
    return this.car.finishCar(model);
  }

  *stage(
    w: RallyWorld,
    road: T.Mesh,
    base: T.Mesh | undefined,
    fallback: T.Group,
    fx: SurfaceEffects,
    sun: T.DirectionalLight,
    hemi: T.HemisphereLight,
  ) {
    const stage = w.selection.stage;
    const wet = w.selection.weather === "rain",
      night = w.selection.timeOfDay === "night";
    if (
      !w.selection.yard &&
      !w.atmosphere.reduced &&
      !night &&
      (mountainStage(w.selection) ||
        (stage === "desert" && !w.selection.region))
    ) {
      this.crew = coverage();
      w.root.add(this.crew.body);
    }
    this.sound.selection = w.selection;
    this.clock = 0;

    prepareRoad(w, road, this.environment, this.lighting.lightTime);
    this.car.attach(w.root);
    w.root.traverse((o) => {
      if (
        o.name === "start-gantry" ||
        o.name === "finish-gantry" ||
        o.name === "sponsor-gantry"
      )
        this.gates.push(new Gantry(o));
    });
    const scenic = isScenic(stage);
    const light = this.lighting.setup(w, sun, scenic);
    if (!scenic || !base) return;
    const height = (this.height = yield* buildTerrain(w, base, stage));
    yield "Setting up the service park";
    if (mountainStage(w.selection))
      w.root.traverse((o) => {
        if (o.name === "sponsor-gantry")
          o.position.y = w.roadHeightAt(o.position.x, o.position.z) - 0.04;
      });
    if (w.selection.tour) shadeCrests(road);
    const snowy = stage === "alpine" || w.selection.weather === "snow";
    finishSurface(w.atmosphere.finishLane, snowy ? "alpine" : stage, wet);
    if (w.selection.tour) {
      const park = servicePark(
        w.atmosphere,
        night || w.selection.timeOfDay === "sunset",
      );
      if (!w.atmosphere.reduced)
        this.fireworks = fireworks(park, w.miniature.mobile);
    }
    // Trees, fans, flags and fences share the raised earth already sampled by
    // the suspension. Retain natural ground below the flat road on the verge.
    const footing = (x: number, z: number) => {
      const road = w.roadHeightAt(x, z);
      return road > 0.05 ? Math.max(height(x, z), road) : height(x, z);
    };
    if (w.atmosphere.supporters) w.atmosphere.supporters.ground = footing;
    if (w.selection.tour) {
      for (const { flag, post } of this.signs) {
        const { x, z } = post.position,
          y = footing(x, z);
        post.position.y = y + 0.85;
        flag.position.y = y + 2.3;
      }
      w.root.traverse((o) => {
        if (o.name !== "supporter-flags") return;
        const [fabric, poles] = o.children as T.InstancedMesh[];
        const m = new T.Matrix4();
        for (let i = 0; i < poles.count; i++) {
          poles.getMatrixAt(i, m);
          const y = footing(m.elements[12], m.elements[14]);
          m.elements[13] = y + 2;
          poles.setMatrixAt(i, m);
          fabric.getMatrixAt(i, m);
          m.elements[13] = y + 3.1;
          fabric.setMatrixAt(i, m);
        }
      });
    }
    this.surface = (x, z) => Math.max(height(x, z), w.roadHeightAt(x, z));
    this.environment.setup(w, fx, this.surface);
    yield "Lighting the stage";
    const rig = yield* this.lighting.illuminate(
      w,
      road,
      base,
      hemi,
      light,
      footing,
      this.signs,
    );
    yield "Preparing paint and reflections";
    const { lamps, span, towers } = rig;
    if (w.performanceSession) w.performanceSession.timings.towers = towers.length;
    const finish = this.car.prepareFinish(
      w.selection,
      stage,
      this.lighting.sunDirection,
      light.horizon,
      light.zenith,
      lamps,
      span,
    );
    this.environment.setupWater(w, road, base, this.lighting.range?.mesh, lamps, span);
    this.environment.shallows?.reflections(finish.map, w.selection.weather === "rain");
    yield "Planting the roadside";
    this.lifecycle.load(w, stage, fallback, (lib) => {
      const field = new Field(
        w,
        stage,
        lib,
        footing,
        base,
        finish,
        towers,
        this.environment.powder,
        this.environment.tracks?.wear,
      );
      lightField(w, base, road, field.crowds, rig);
      finish.map.needsUpdate = true;
      this.environment.shallows?.shade((base.material as T.MeshStandardMaterial).aoMap);
      this.environment.excludeDetails(field);
      return field;
    });
  }

  get sceneryRevision() {
    return this.field?.visibility.revision ?? 0;
  }

  warmGhost(w: RallyWorld, ghost: T.Group) {
    this.lifecycle.warmGhost(w, ghost);
  }

  warmStart(w: RallyWorld, checkpoints: CheckpointEffects, openingOnly = false) {
    this.lifecycle.warmStart(
      w,
      checkpoints,
      this.environment,
      this.lighting,
      this.car.gear,
      this.crew,
      openingOnly,
    );
  }

  warmEffects(w: RallyWorld) {
    this.environment.warmEffects(w, this.field);
  }

  impact(speed: number) {
    this.spatial.impact(speed);
  }
  update(
    w: RallyWorld,
    camera: T.Camera,
    dt: number,
    braking = false,
    steer = 0,
    hand = false,
  ) {
    if (w.mode === "countdown" && w.countdown <= 0.25)
      this.sound.cueRace(w.countdown);
    const p = w.vehicle.position,
      low = w.miniature.low || w.miniature.lean,
      reduced = w.atmosphere.reduced;
    const speed = w.velocity.length();
    this.clock += dt;
    const raceTime =
      w.mode === "finished" && w.replayEnabled
        ? w.replayClock
        : w.mode === "garage"
          ? 0
          : w.time;
    this.lighting.update(w, camera, raceTime, this.signs);
    if (this.field) this.field.cloudTime.value = this.lighting.lightTime.value;
    this.environment.updateWeather(w, raceTime);
    this.crew?.update(
      camera,
      p,
      raceTime,
      !low &&
        !reduced &&
        (w.mode === "race" ||
          (w.mode === "finished" && w.replayEnabled && !w.directing)),
    );
    this.clearSightline(p, camera);
    this.fireworks?.(w.mode === "celebrating" ? w.arrival - 1.45 : -1);
    for (const gate of this.gates)
      gate.update(p, camera, w.mode === "garage", reduced ? 0 : raceTime);
    this.car.projectShadow(w, this.surface);

    w.atmosphere.supporters?.update(
      camera,
      reduced ? 0 : this.clock,
      !reduced &&
        (w.mode === "race" || w.mode === "celebrating" || w.mode === "finished")
        ? p
        : undefined,
      w.inFlight ? 1 : Math.min(1, speed / 24) * 0.6,
    );
    const racing = w.mode === "race",
      sound = this.sound;
    const slip = Math.abs(
      w.velocity.x * Math.cos(w.angle) - w.velocity.z * Math.sin(w.angle),
    );
    const driving =
      racing || (w.mode === "finished" && w.replayEnabled && !!w.resultReplay);
    const airborne = w.inFlight;
    const roadDistance = this.spatial.update(
      w,
      camera,
      this.field,
      this.environment,
      driving,
      speed,
      slip,
      this.car,
    );
    const replaying = driving && !racing;
    if (
      replaying &&
      (this.lastReplayTime < 0 || w.replayClock < this.lastReplayTime)
    ) {
      this.environment.tracks?.reset();
      this.recover();
      this.car.resetFilm();
    }
    const groundMotion = driving && !airborne && !reduced;
    this.field?.update(
      p,
      w.miniature.mobile ? w.miniature.low : low,
      reduced ? 0 : dt,
      camera,
      groundMotion || w.mode === "paused" ? w.velocity : undefined,
      w.miniature.lean,
      w.mode === "garage",
    );
    const bladeTime = replaying
      ? w.replayClock
      : racing || w.mode === "paused"
        ? w.time
        : this.clock;
    this.car.updateFinish(
      this.lighting.lightTime.value,
      reduced ? 0 : bladeTime,
      dt,
      driving,
      speed,
      slip,
      sound,
      airborne,
      w.mode === "garage",
    );
    this.lastReplayTime = replaying ? w.replayClock : -1;
    this.environment.updateMotion(
      w,
      dt,
      driving,
      slip,
      sound,
      braking,
      roadDistance,
      this.car.axle,
      this.field,
      this.height,
    );
    this.car.update(w, dt, steer, hand, sound.shoulder);
    this.environment.updateWater(
      w,
      camera,
      dt,
      low,
      driving && !airborne ? speed : 0,
    );
  }
  clearStage() {
    this.lifecycle.clear();
    this.environment.clear();
    this.lighting.clear();
    this.crew = undefined;
    this.guide = undefined;
    this.lastReplayTime = -1;
    this.surface = undefined;
    this.height = undefined;
    this.fireworks = undefined;
    this.signs.length = 0;
    this.gates = [];
    this.car.clear();
  }
}
