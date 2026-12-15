import { Field } from "./landscape";
import { coverage } from "./coverage";
import { StageLighting, lightField } from "./stage-lighting";
import { StageEnvironment } from "./stage-environment";
import { RenderLifecycle } from "./render-lifecycle";
import { prepareRoad, finishSurface, shadeCrests } from "./road-materials";
import { Supporters } from "./supporters";
import { StageFinish } from "./finish";
import { ContactShadow } from "./contact";
import * as T from "three";
import { courseScale, mountainStage } from "../rally-core/stages";
import type { StageSelection } from "../rally-core/stages";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import type { CheckpointEffects } from "../rally-core/checkpoint-effects";
import type { RallyWorld } from "./world";
import { isScenic, paintRoad, terrain } from "./terrain";
import { seasonalRoad } from "./road";
import { RunningGear } from "./running-gear";
import { ghostOpacity } from "../rally-core/visual-resources";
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
      mat.transparent = true;
      mat.depthWrite = false;
      mat.forceSinglePass = true;
      this.panels.push(mat);
    }
  }
  update(p: T.Vector3, camera: T.Camera, garage: boolean) {
    this.gate.visible = !garage;
    if (garage) return;
    const e = camera.matrixWorld.elements;
    const lift =
      (this.gate.position.y + (this.sponsor ? 5.6 : 5) - p.y - 0.8) /
      Math.max(0.1, e[9]);
    const x = p.x + e[8] * lift - this.gate.position.x,
      z = p.z + e[10] * lift - this.gate.position.z;
    const distance = Math.max(
      Math.abs(x * this.cos - z * this.sin) - (this.sponsor ? 8.5 : 6.25),
      Math.abs(x * this.sin + z * this.cos) - (this.sponsor ? 1.65 : 0.26),
    );
    const opacity = 0.08 + 0.92 * T.MathUtils.smoothstep(distance, 2.4, 5);
    for (const mat of this.panels) mat.opacity = opacity;
  }
}

function finishMaterials(model: T.Object3D, finish?: StageFinish) {
  // Preserve the imported textures and material sharing across body panels.
  const paintwork = new Map<T.MeshStandardMaterial, T.MeshPhysicalMaterial>();
  const coat = (original: T.Material) => {
    if (
      !(original instanceof T.MeshStandardMaterial) ||
      !/body|blue clay|clay_blue|livery|paint|fairing|shell|bonnet/i.test(
        original.name,
      )
    )
      return original;
    const prior = paintwork.get(original);
    if (prior) return prior;
    const panel = new T.MeshPhysicalMaterial();
    T.MeshStandardMaterial.prototype.copy.call(panel, original);
    panel.defines = { STANDARD: "", PHYSICAL: "" };
    panel.clearcoat = 0.74;
    panel.clearcoatRoughness = 0.15;
    paintwork.set(original, panel);
    return panel;
  };
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.material = Array.isArray(o.material)
      ? o.material.map(coat)
      : coat(o.material);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof T.MeshStandardMaterial)) continue;
      const paint =
        /body|blue clay|clay_blue|livery|paint|fairing|shell|bonnet/i.test(
          m.name,
        );
      if (paint || /glaz|glass|visor|window/i.test(m.name)) {
        finish?.bind(m, !paint);
        m.roughness = paint ? 0.26 : 0.13;
        m.metalness = paint ? 0.37 : 0.52;
        m.envMapIntensity = paint ? 1.33 : 2.15;
        m.normalScale.setScalar(0.014);
        if (!paint) {
          m.color.set(0x233643);
          m.depthWrite = false;
          m.forceSinglePass = true;
        }
      } else if (/alloy|chrome|gold|metal/i.test(m.name)) {
        m.roughness = 0.29;
        m.metalness = 0.72;
        m.envMapIntensity = 1.5;
      } else if (/tyre|rubber/i.test(m.name)) {
        m.color.set(0x1b1b1c);
        m.roughness = 0.82;
        m.normalScale.setScalar(0.37);
      } else if (/lens|lamp/i.test(m.name)) m.roughness = 0.14;
      else if (/trim|charcoal|grille/i.test(m.name)) {
        m.roughness = 0.54;
        m.metalness = 0.16;
      } else if (/instrument_light/i.test(m.name)) {
        m.color.set(0xffe6b2);
        m.roughness = 0.23;
      }
    }
  });
  for (const original of paintwork.keys()) original.dispose();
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
  private gear?: RunningGear;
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
    this.gear?.reset();
  }
  clearTyres() {
    this.finish?.film.reset();
    this.environment.clearTyres();
  }
  private clock = 0;
  private contact?: ContactShadow;
  private finish?: StageFinish;
  private gates: Gantry[] = [];
  private lastCamera = new T.Vector3();
  readonly sound: SeasonalSound;
  paint = paintRoad;
  paintSeasonal(
    ctx: CanvasRenderingContext2D,
    points: T.Vector3[],
    s: StageSelection,
  ) {
    if (!isScenic(s.stage)) return false;
    this.guide = seasonalRoad(ctx, points, s, s.stage);
    return true;
  }
  get hasWake() {
    return !!this.environment.wake;
  }
  constructor(readonly initial: StageSelection) {
    this.sound = new SeasonalSound(initial);
  }

  finishCar(model: T.Group) {
    finishMaterials(model, this.finish);
    this.gear = undefined;
    const pivots: T.Object3D[] = [];
    model.traverse((o) => {
      if (/^wheel_(front|rear)_(left|right)$/.test(o.name)) pivots.push(o);
    });
    const hero = !!model.getObjectByName("approved_impreza");
    if (
      pivots.length !== 4 ||
      (!hero && !model.children.some((o) => /^vehicle_[0-7]$/.test(o.name)))
    )
      return false;
    this.gear = new RunningGear(model, pivots, hero);
    const coated = new Set<T.MeshStandardMaterial>();
    model.traverse((o) => {
      if (
        !(o instanceof T.Mesh) ||
        !(o.material instanceof T.MeshStandardMaterial)
      )
        return;
      const rim = o.name === "rolling-rim";
      if ((rim || o.material.name === "tyre") && !coated.has(o.material)) {
        this.finish?.bindWheel(o.material, rim);
        coated.add(o.material);
      }
    });
    this.finish?.setAxle(Math.abs(this.gear.wheels[0].z));
    return true;
  }

  stage(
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
    this.contact = new ContactShadow();
    w.root.add(this.contact.mesh);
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
    const height = (this.height = terrain(w, base, stage));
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
    const rig = this.lighting.illuminate(
      w,
      road,
      base,
      hemi,
      light,
      footing,
      this.signs,
    );
    const { lamps, span, towers } = rig;
    const finish = (this.finish = new StageFinish(
      w.selection,
      stage,
      this.lighting.sunDirection,
      light.horizon,
      light.zenith,
      lamps,
      span,
    ));
    this.environment.setupWater(w, road, base, this.lighting.range?.mesh);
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
      this.environment.excludeDetails(field);
      return field;
    });
  }

  warmStart(w: RallyWorld, checkpoints: CheckpointEffects) {
    this.lifecycle.warmStart(
      w,
      checkpoints,
      this.environment,
      this.lighting,
      this.gear,
      this.crew,
    );
  }

  warmEffects(w: RallyWorld) {
    this.environment.warmEffects(w);
  }

  impact(speed: number) {
    this.sound.impact = Math.max(this.sound.impact, Math.min(1, speed / 19));
  }
  update(
    w: RallyWorld,
    camera: T.Camera,
    dt: number,
    braking = false,
    steer = 0,
    hand = false,
  ) {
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
    for (const gate of this.gates) gate.update(p, camera, w.mode === "garage");
    if (this.contact) {
      const wheel = this.gear?.wheels[0];
      // The service pad is level. In the race project the patch onto the hill.
      const level = w.mode === "garage";
      const side = Math.abs(wheel?.x || 0.85);
      const axle = Math.abs(wheel?.z || 1.33);
      if (level || !this.surface)
        this.contact.place(
          w.vehicle,
          this.surface?.(p.x, p.z) ?? w.roadHeightAt(p.x, p.z),
          0,
          0,
          side,
          axle,
        );
      else this.contact.sample(w.vehicle, side, axle, this.surface);
    }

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
    if (w.directing) {
      const eye = camera.position;
      const radial =
        ((eye.x - p.x) * w.velocity.x + (eye.z - p.z) * w.velocity.z) /
        Math.max(1, eye.distanceTo(p));
      sound.doppler = 343 / (343 - T.MathUtils.clamp(radial, -30, 30));
    } else sound.doppler = 1;
    sound.slip = slip / 7;
    const driving =
      racing || (w.mode === "finished" && w.replayEnabled && !!w.resultReplay);
    const roadDistance = driving ? w.nearest(p.x, p.z).distance : 0;
    // Only sample four wheel patches near the verge. The centre-only test
    // otherwise mutes the first pair to cross from asphalt to loose ground.
    sound.edge = 0;
    sound.edgePan = 0;
    if (driving && !w.inFlight && roadDistance > 3.35) {
      if (roadDistance > 7.9) sound.edge = 1;
      else {
        const c = Math.cos(w.angle),
          s = Math.sin(w.angle);
        const wheel = this.gear?.wheels[0];
        for (let i = 0; i < 4; i++) {
          const side = i & 1 ? 1 : -1;
          const x = side * Math.abs(wheel?.x || 0.85),
            z = (i < 2 ? 1 : -1) * Math.abs(wheel?.z || 1.33);
          const distance = w.nearest(
            p.x + c * x + s * z,
            p.z - s * x + c * z,
          ).distance;
          const fraction = T.MathUtils.smoothstep(distance, 5.18, 5.96) * 0.25;
          sound.edge += fraction;
          sound.edgePan += side * fraction;
        }
      }
    }
    sound.shoulder = roadDistance > 5.6;
    sound.wet = driving && this.environment.submerged(p.x, p.z);
    const airborne = w.inFlight;
    if (airborne) sound.wet = false;
    const replaying = driving && !racing;
    if (
      replaying &&
      (this.lastReplayTime < 0 || w.replayClock < this.lastReplayTime)
    ) {
      this.environment.tracks?.reset();
      this.recover();
      this.finish?.film.reset();
    }
    const groundMotion = driving && !airborne && !reduced;
    this.field?.update(
      p,
      low,
      reduced ? 0 : dt,
      camera,
      groundMotion || w.mode === "paused" ? w.velocity : undefined,
    );
    const bladeTime = replaying
      ? w.replayClock
      : racing || w.mode === "paused"
        ? w.time
        : this.clock;
    this.finish?.setTime(
      this.lighting.lightTime.value,
      reduced ? 0 : bladeTime,
    );
    if (driving)
      this.finish?.film.advance(
        dt,
        speed,
        slip,
        sound.shoulder,
        sound.wet,
        airborne,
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
      Math.abs(this.gear?.wheels[0]?.z ?? 1.33),
      this.field,
      this.height,
    );
    let waterDistance = Infinity;
    const across = this.lastCamera
      .set(1, 0, 0)
      .applyQuaternion(camera.quaternion);
    sound.passing =
      driving && speed > 9 ? (this.field?.passBy(p, across) ?? 0) : 0;
    for (const bridge of this.field?.bridges ?? []) {
      const distance = bridge.distanceTo(p);
      if (distance < waterDistance) {
        waterDistance = distance;
        sound.waterPan =
          (0.8 * ((bridge.x - p.x) * across.x + (bridge.z - p.z) * across.z)) /
          Math.max(1, distance);
      }
    }
    sound.stream = T.MathUtils.clamp(1 - waterDistance / 31, 0, 1);
    sound.traffic = this.field
      ? T.MathUtils.clamp(
          1 - Math.abs(p.x + 89 * courseScale(w.selection)) / 43,
          0,
          1,
        )
      : 0;
    let nearest = Infinity,
      pan = 0;
    const right = across;
    for (const crowd of this.field?.crowds ?? []) {
      const dist = crowd.distanceTo(p);
      if (dist < nearest) {
        nearest = dist;
        pan =
          ((crowd.x - p.x) * right.x + (crowd.z - p.z) * right.z) /
          Math.max(1, dist);
      }
    }
    sound.pan = T.MathUtils.clamp(pan, -1, 1) * 0.78;
    if (w.audio)
      w.audio.crowdDistance = Math.min(w.audio.crowdDistance, nearest);

    this.gear?.update(
      w,
      dt,
      steer,
      hand,
      airborne,
      sound.shoulder,
      this.contact?.heights,
    );
    const ghost = w.ghostCar;
    if (ghost?.visible) {
      const opacity =
        0.3 *
        T.MathUtils.smoothstep(ghost.position.distanceToSquared(p), 0.75, 21);
      if (ghost.userData.fade !== opacity) {
        ghostOpacity(ghost, opacity);
        ghost.userData.fade = opacity;
      }
      if (!opacity) ghost.visible = false;
    }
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
    this.contact = undefined;
    this.finish?.dispose();
    this.finish = undefined;

    this.gear = undefined;
  }
}
