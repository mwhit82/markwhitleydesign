import * as T from "three";
import { Shallows } from "./water";
import { TrialWater } from "../rally/clay-trial-water";
import { insidePuddle } from "../rally/puddles";
import type { StageSelection } from "../rally/stages";
import type { SurfaceEffects } from "../rally/surface-effects";
import type { CheckpointEffects } from "../rally/checkpoint-effects";
import type { RallyWorld } from "../rally/world";
import {
  Field,
  discardField,
  fieldLibrary,
  isScenic,
  paintRoad,
  terrain,
} from "./landscape";
import { Air } from "./air";
import { WheelTracks } from "./tracks";
import { seasonalRoad } from "./road";
import { RunningGear } from "./running-gear";
import { ghostOpacity } from "../rally/visual-resources";
import { WheelWake } from "./wake";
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

function finishMaterials(model: T.Object3D) {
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

function roadFinish(road: T.Mesh, wet: boolean, mobile: boolean) {
  const mat = road.material as T.MeshStandardMaterial;
  mat.roughness = wet ? 0.57 : 0.94;
  mat.envMapIntensity = wet ? 0.52 : 0.13;
  if (mobile) return;
  const pixels = new Uint8Array(256 * 256 * 4);
  let seed = 173;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const grain = (seed >>> 24) / 255;
    pixels.set(
      [grain * 255, wet ? 48 + grain * 195 : 210 + grain * 45, 222, 255],
      i,
    );
  }
  const tex = new T.DataTexture(pixels, 256, 256);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(21, 20);
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  mat.bumpMap = tex;
  mat.bumpScale = wet ? 0.035 : 0.055;
  mat.roughnessMap = tex;
}

export class SeasonalPresentation {
  private generation = 0;
  private field?: Field;
  private fx?: SurfaceEffects;
  private height?: (x: number, z: number) => number;
  private tracks?: WheelTracks;
  private air?: Air;
  private wake?: WheelWake;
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
  private nearPool = new T.Vector3();
  private waterView = new T.Matrix4();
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
    this.shallows?.reset();
    this.tracks?.disconnect();
    this.wake?.reset();
    this.gear?.reset();
  }
  clearTyres() {
    this.tracks?.reset();
    this.wake?.reset();
  }
  private water?: TrialWater;
  private hidden: T.Object3D[] = [];
  private clock = 0;
  private lightTime = { value: 0 };

  private motes?: T.Points;
  private sky?: T.Mesh;
  private sun?: T.DirectionalLight;
  private sunDirection = new T.Vector3();
  private contact?: T.Mesh;
  private gates: Gantry[] = [];
  private shallows?: Shallows;
  private lastCamera = new T.Vector3();
  readonly sound: SeasonalSound;
  ready: Promise<void> = Promise.resolve();
  paint = paintRoad;
  paintSeasonal(
    ctx: CanvasRenderingContext2D,
    points: T.Vector3[],
    s: StageSelection,
  ) {
    if (!isScenic(s.stage)) return false;
    seasonalRoad(ctx, points, s, s.stage);
    return true;
  }
  get hasWake() {
    return !!this.wake;
  }
  constructor(readonly initial: StageSelection) {
    this.sound = new SeasonalSound(initial);
  }

  finishCar(model: T.Group) {
    finishMaterials(model);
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
    return true;
  }

  stage(
    w: RallyWorld,
    road: T.Mesh,
    base: T.Mesh | undefined,
    fallback: T.Object3D[],
    fx: SurfaceEffects,
    sun: T.DirectionalLight,
    hemi: T.HemisphereLight,
  ) {
    const stage = w.selection.stage;
    const wet = w.selection.weather === "rain",
      night = w.selection.timeOfDay === "night";
    this.fx = fx;
    this.sound.selection = w.selection;
    this.clock = 0;

    roadFinish(road, wet, w.miniature.mobile);
    if (isScenic(stage) && !w.miniature.mobile) {
      const layer = road.material as T.MeshStandardMaterial;
      layer.customProgramCacheKey = () => (wet ? "wet-gravel" : "dry-course");
      layer.onBeforeCompile = (shader) => {
        shader.uniforms.elapsed = this.lightTime;
        // The base plane has only four vertices. Evaluate the same moving
        // cloud cover as the terrain using continuous world-space road UVs.
        shader.fragmentShader =
          "uniform float elapsed;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            vec2 ground=(vMapUv-.5)*vec2(170.,-160.);
            float shade=.91+.065*sin(ground.x*.087+ground.y*.17+elapsed*.24)+.04*cos(ground.y*.207-elapsed*.18);
            diffuseColor.rgb*=shade;`,
          );
        if (wet)
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
            // Darker pockets in the baked gravel catch a broken sky reflection.
            float film=1.-smoothstep(.031,.095,diffuseColor.g+.055*(texelRoughness.r-.49));
            roughnessFactor=mix(.72,roughnessFactor*.7,film);
            totalEmissiveRadiance+=vec3(.068,.093,.129)*film*film*shade;`,
          );
      };
    }
    const shadow = document.createElement("canvas");
    shadow.width = shadow.height = 96;
    const ctx = shadow.getContext("2d")!;
    const falloff = ctx.createRadialGradient(48, 48, 10, 48, 48, 48);
    falloff.addColorStop(0, "#100c07db");
    falloff.addColorStop(0.58, "#100c07a8");
    falloff.addColorStop(1, "#100c0700");
    ctx.fillStyle = falloff;
    ctx.fillRect(0, 0, 96, 96);
    // Bake tyre contact and the occluded underside into the same shadow draw.
    ctx.filter = "blur(4px)";
    ctx.fillStyle = "rgba(12,10,12,0.82)";
    ctx.fillRect(25, 16, 46, 64);
    ctx.filter = "blur(1.4px)";
    ctx.fillStyle = "rgba(7,6,5,0.96)";
    for (const x of [24, 63])
      for (const y of [23, 63]) ctx.fillRect(x, y, 9, 10);
    ctx.filter = "none";
    this.contact = new T.Mesh(
      new T.PlaneGeometry(4.1, 6.35),
      new T.MeshBasicMaterial({
        transparent: true,
        map: new T.CanvasTexture(shadow),
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.contact.renderOrder = 2;
    w.root.add(this.contact);
    w.root.traverse((o) => {
      if (
        o.name === "start-gantry" ||
        o.name === "finish-gantry" ||
        o.name === "sponsor-gantry"
      )
        this.gates.push(new Gantry(o));
    });
    this.sun = sun;
    this.sunDirection.copy(sun.position).normalize().multiplyScalar(121);
    w.root.add(sun.target);
    Object.assign(sun.shadow.camera, {
      left: -60,
      right: 60,
      top: 60,
      bottom: -60,
      near: 1,
      far: 260,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.1;
    const scenic = isScenic(stage);
    w.renderer.toneMappingExposure = scenic
      ? night
        ? 1.03
        : stage === "alpine"
          ? 0.78
          : 0.96
      : 1.07;
    w.scene.environmentIntensity = scenic ? 0.52 : 0.39;
    if (!scenic || !base) return;
    const height = (this.height = terrain(w, base, stage));
    this.tracks = new WheelTracks(w.selection, (x, z) => {
      return Math.max(height(x, z), w.roadHeightAt(x, z));
    });
    fx.tracks.visible = false;
    w.root.add(this.tracks.mesh);
    if (!w.atmosphere.reduced) {
      this.air = new Air();
      w.root.add(this.air.mesh);
      this.wake = new WheelWake(w, fx.puddles);
      w.root.add(this.wake.mesh);
    }
    if (!night) {
      hemi.color.set(stage === "alpine" ? 0xc4dcff : 0xd2e3f7);
      hemi.groundColor.set(stage === "desert" ? 0xc78157 : 0x625342);
      const golden =
        w.selection.timeOfDay === "sunset" ||
        w.selection.timeOfDay === "sunrise";
      hemi.intensity = stage === "alpine" ? 1.12 : golden ? 1.31 : 1.54;
      if (golden) hemi.groundColor.set(0x9b5846);
      sun.intensity = wet ? 2.5 : stage === "alpine" ? 2.6 : 3.9;
      sun.color.set(
        stage === "mountain"
          ? 0xffc186
          : golden
            ? 0xffcf99
            : stage === "desert"
              ? 0xffe4c3
              : 0xfff0dc,
      );
    }
    const fog = w.scene.fog;
    if (fog instanceof T.Fog) {
      if (w.selection.weather !== "fog" && w.selection.weather !== "haze") {
        fog.near = 68;
        fog.far = 159;
      }
      if (!night)
        fog.color.set(
          stage === "desert"
            ? 0xf5c499
            : stage === "mountain"
              ? 0xf8bf90
              : 0xc4d8e6,
        );
    }
    const sky = (this.sky = new T.Mesh(
      new T.SphereGeometry(257, 32, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: {
          horizon: { value: fog?.color ?? new T.Color(0xb5cee0) },
          zenith: {
            value: new T.Color(night ? 0x09112b : wet ? 0x79889b : 0x4775aa),
          },
        },
        vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 v;uniform vec3 horizon,zenith;
        void main(){gl_FragColor=vec4(mix(horizon,zenith,smoothstep(0.,.67,normalize(v).y)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      }),
    ));
    sky.renderOrder = -100;
    sky.frustumCulled = false;
    w.root.add(sky);
    if (fx.puddles.length && !w.miniature.mobile) {
      const water = (this.water = new TrialWater(
        fx.puddles.map((p) => ({ ...p, depth: 0.02, level: 0.078 })),
        true,
      ));
      water.lighting(night, wet);
      water.group.children.forEach(
        (o, i) => (o.rotation.z = fx.puddles[i].angle),
      );
      water.group.visible = false;
      w.root.add(water.group);
      this.hidden = [
        road,
        base,
        fx.group,
        w.atmosphere.group,
        ...(w.precipitation ? [w.precipitation.object] : []),
        this.tracks.mesh,
        ...(this.air ? [this.air.mesh] : []),
        ...(this.wake ? [this.wake.mesh] : []),
      ];
    }
    if (fx.puddles.length) {
      const faces = fx.group.children.filter(
        (o): o is T.Mesh =>
          o instanceof T.Mesh && o.geometry.type === "CircleGeometry",
      );
      const mirror = this.water?.group.children[0] as
        T.Mesh<T.BufferGeometry, T.ShaderMaterial> | undefined;
      this.shallows = new Shallows(faces, night, mirror?.material);
      fx.useWheelSpray = !w.atmosphere.reduced;
      w.root.add(this.shallows.sheets);
      this.hidden.push(this.shallows.sheets);
    }
    if (!w.atmosphere.reduced && !w.miniature.mobile && stage !== "alpine") {
      const pos = new T.BufferAttribute(new Float32Array(180 * 3), 3);
      for (let i = 0; i < pos.count; i++)
        pos.setXYZ(
          i,
          ((i * 17.37) % 58) - 29,
          (i * 2.391) % 10,
          ((i * 7.19) % 58) - 29,
        );
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", pos);
      this.motes = new T.Points(
        geo,
        new T.PointsMaterial({
          color: stage === "mountain" ? 0xff9516 : 0xffecae,
          size: stage === "mountain" ? 0.135 : 0.064,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
        }),
      );
      this.motes.frustumCulled = false;
      w.root.add(this.motes);
    }
    const generation = this.generation;
    this.ready = fieldLibrary()
      .then((lib) => {
        if (
          generation !== this.generation ||
          w.disposed ||
          w.mode !== "garage"
        ) {
          discardField(lib);
          return;
        }
        this.field = new Field(w, stage, lib, height, base);
        for (const o of fallback) {
          if (w.miniature.mobile) {
            o.removeFromParent();
            w.release(o);
          } else o.visible = false;
        }
        w.root.add(this.field.group);
        // Tiny roadside debris is subpixel in the reflected camera.
        for (const cell of this.field.cells)
          if (cell.detail) this.hidden.push(cell.mesh);
        w.host.dataset.scenery = stage;
        // Include the active biome in pre-race preparation. A stalled image
        // must never keep the fallback mesh from starting the race.
        return Promise.race([
          Promise.all(this.field.foliage),
          new Promise<void>((resolve) => setTimeout(resolve, 1800)),
        ]).then(() => {});
      })
      .catch(() => {
        if (generation === this.generation) w.host.dataset.scenery = "fallback";
      });
  }

  warmStart(w: RallyWorld, checkpoints: CheckpointEffects) {
    if (!this.tracks || !w.points.length) return;
    // CompileAsync doesn't upload vertex buffers or issue a draw. Use the
    // same framebuffer and colour conversion as a race, but shade one tiny
    // rectangle. The garage redraw immediately afterwards covers it.
    const r = w.renderer;
    const camera = new T.OrthographicCamera(-62, 62, 42, -42, 0.1, 350);
    const focus = w.points[35];
    camera.position.copy(focus).add(new T.Vector3(28, 36, 28));
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    const effects = [this.wake?.mesh, this.shallows?.sheets].filter(
      (o): o is T.InstancedMesh => !!o,
    );
    const visible = effects.map((o) => o.visible);
    const tracks = this.tracks.mesh.geometry;
    const range = { ...tracks.drawRange };
    const scissor = r.getScissor(new T.Vector4()),
      test = r.getScissorTest();
    const shadows = r.shadowMap.autoUpdate;
    try {
      r.setScissor(0, 0, 8, 8);
      r.setScissorTest(true);
      r.shadowMap.autoUpdate = false;
      for (const o of effects) o.visible = true;
      tracks.setDrawRange(0, 12);
      this.field?.update(focus, w.miniature.low, 0, camera);
      checkpoints.preview(() => r.render(w.scene, camera));
    } finally {
      r.shadowMap.autoUpdate = shadows;
      r.setScissor(scissor);
      r.setScissorTest(test);
      effects.forEach((o, i) => (o.visible = visible[i]));
      tracks.setDrawRange(range.start, range.count);
      this.field?.update(w.vehicle.position, w.miniature.low, 0, w.camera);
    }
  }

  warmEffects(w: RallyWorld) {
    this.wake?.warm(w.renderer);
    if (!this.water || w.miniature.low) return;
    // The garage camera only covers the service area. Use the existing
    // offscreen warm-up to touch the clipped geometry around every puddle.
    // During driving the mirror still contracts to the visible pools.
    const preview = new T.OrthographicCamera(-130, 130, 130, -130, 0.1, 350);
    preview.position.set(92, 118, 92);
    preview.lookAt(0, 0, 0);
    preview.updateMatrixWorld();
    this.water.update(1 / 15, [], w.renderer, w.scene, preview, this.hidden);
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
      low = w.miniature.low,
      reduced = w.atmosphere.reduced;
    const speed = w.velocity.length();
    this.clock += dt;
    this.lightTime.value = reduced ? 0 : this.clock;
    this.sky?.position.copy(camera.position);
    this.clearSightline(p, camera);
    for (const gate of this.gates) gate.update(p, camera, w.mode === "garage");
    if (this.sun) {
      const target = this.sun.target;
      target.position.set(Math.round(p.x / 3) * 3, 0, Math.round(p.z / 3) * 3);
      this.sun.position.copy(target.position).add(this.sunDirection);
    }
    if (this.contact) {
      this.contact.position.set(
        p.x,
        Math.max(0.085, p.y - 0.013 - (w.selected === 9 ? 0.85 : 0)),
        p.z,
      );
      this.contact.rotation.set(-Math.PI / 2, 0, w.vehicle.rotation.y);
      if (this.height) {
        const ground = Math.max(
          this.height(p.x, p.z),
          w.roadHeightAt(p.x, p.z),
        );
        this.contact.position.y = ground + 0.048;
        (this.contact.material as T.MeshBasicMaterial).opacity =
          0.86 - Math.min(0.68, Math.max(0, p.y - ground - 0.08) * 0.38);
        this.contact.rotation.x += Math.atan(
          (w.roadHeightAt(p.x, p.z - 1) - w.roadHeightAt(p.x, p.z + 1)) * 0.5,
        );
        this.contact.rotation.y = Math.atan(
          (w.roadHeightAt(p.x + 1, p.z) - w.roadHeightAt(p.x - 1, p.z)) * 0.5,
        );
      }
      const wheels = this.gear?.wheels;
      this.contact.scale.x = wheels?.length ? Math.abs(wheels[0].x) / 0.845 : 1;
      this.contact.scale.y = wheels?.length ? Math.abs(wheels[0].z) / 1.33 : 1;
    }
    this.field?.update(p, low, reduced ? 0 : dt, camera);
    if (this.motes) {
      this.motes.visible = !low;
      const attr = this.motes.geometry.attributes.position;
      const x = Math.floor(p.x / 58) * 58,
        z = Math.floor(p.z / 58) * 58;
      for (let i = 0; i < attr.count; i++) {
        const dx =
          attr.getX(i) + x - p.x + dt * (1.7 + 0.6 * Math.sin(this.clock + i));
        const dz = attr.getZ(i) + z - p.z;
        const dist = dx * dx + dz * dz;
        const kick =
          dist < 42 && attr.getY(i) < 2.8 ? speed * dt * (1 - dist / 42) : 0;
        attr.setXYZ(
          i,
          p.x -
            x +
            T.MathUtils.euclideanModulo(dx + 29 + kick * dx * 0.42, 58) -
            29,
          (attr.getY(i) + 10 - dt * 0.88 + kick * 0.88) % 10,
          p.z -
            z +
            T.MathUtils.euclideanModulo(dz + 29 + kick * dz * 0.42, 58) -
            29,
        );
      }
      attr.needsUpdate = true;
      this.motes.position.set(x, 0, z);
    }
    const racing = w.mode === "race",
      sound = this.sound;
    const slip = Math.abs(
      w.velocity.x * Math.cos(w.angle) - w.velocity.z * Math.sin(w.angle),
    );
    sound.slip = slip / 7;
    const roadDistance = racing ? w.nearest(p.x, p.z).distance : 0;
    sound.shoulder = roadDistance > 5.6;
    sound.wet =
      racing && !!this.fx?.puddles.some((pool) => insidePuddle(pool, p.x, p.z));
    const airborne = racing && !!w.crest?.airborne;
    if (airborne) sound.wet = false;
    if (airborne) this.tracks?.disconnect();
    else if (racing && dt > 0) this.tracks?.update(p, w.angle, slip);
    this.wake?.update(
      w,
      dt,
      slip + (w.crest?.impact ?? 0) * 9,
      sound.wet,
      braking,
      sound.shoulder,
      airborne,
      roadDistance,
    );
    this.air?.update(w, this.field, dt);
    let waterDistance = Infinity;
    const across = this.lastCamera
      .set(1, 0, 0)
      .applyQuaternion(camera.quaternion);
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
      ? T.MathUtils.clamp(1 - Math.abs(p.x + 89) / 43, 0, 1)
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

    this.gear?.update(w, dt, steer, hand, airborne, sound.shoulder);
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
    if (this.fx)
      this.shallows?.update(
        reduced ? 0 : dt,
        !!this.water && !low,
        this.fx.puddles,
        p,
        w.angle,
        racing && !airborne ? speed : 0,
        w.velocity,
      );
    if (this.water && this.fx) {
      this.waterView.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      const water = this.water;
      const visible =
        !low &&
        this.fx.puddles.some((pool) => {
          const pt = this.nearPool
            .set(pool.x, pool.y, pool.z)
            .applyMatrix4(this.waterView);
          const e = camera.projectionMatrix.elements;
          return Math.abs(pt.x) < 1 + 6 * e[0] && Math.abs(pt.y) < 1 + 6 * e[5];
        });
      if (visible && dt > 0) {
        water.update(dt, [], w.renderer, w.scene, camera, this.hidden);
      }
    }
  }
  clearStage() {
    this.generation++;
    this.ready = Promise.resolve();
    this.water?.group.removeFromParent();
    this.water?.dispose();
    this.water = undefined;
    this.height = undefined;
    this.air = undefined;
    this.tracks = undefined;
    this.wake = undefined;
    this.signs.length = 0;
    this.gates = [];
    this.contact = undefined;
    this.sun = undefined;
    this.shallows?.dispose();
    this.shallows = undefined;
    this.field = undefined;
    this.motes = undefined;
    this.sky = undefined;
    this.fx = undefined;
    this.hidden = [];
    this.gear = undefined;
  }
}
