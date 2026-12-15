import {coverage} from "./coverage";
import { createRange } from "./range-sky";
import { Supporters } from "./supporters";
import { daylight, followHaze } from "./daylight";
import { shareGroundShade } from "./undergrowth";
import { StageFinish } from "./finish";
import { ContactShadow } from "./contact";
import * as T from "three";
import { courseScale, mountainStage } from "../rally-core/stages";
import {
  planLights,
  bakeLights,
  illuminate,
  floodlightRig,
  lightCrowds,
  reflectivity,
} from "./floodlights";
import { Shallows } from "./water";
import { TrialWater } from "../rally-core/clay-trial-water";
import { insidePuddle } from "../rally-core/puddles";
import type { StageSelection } from "../rally-core/stages";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import type { CheckpointEffects } from "../rally-core/checkpoint-effects";
import type { RallyWorld } from "./world";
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
import { saturation } from "./driving";
import { seasonalRoad, surfaces } from "./road";
import { valueNoise } from "./noise";
import { RunningGear } from "./running-gear";
import { ghostOpacity } from "../rally-core/visual-resources";
import { servicePark, fireworks } from "./park";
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

// The run-out extends beyond the main road texture. Give the existing ribbon
// its own baked shoulder and ruts so it doesn't light up like a white slab.
function finishSurface(
  lane: RallyWorld["atmosphere"]["finishLane"],
  stage: keyof typeof surfaces,
  wet: boolean,
) {
  const [base, bank] = surfaces[stage];
  const width = 128,
    height = 256;
  const rgba = new Uint8Array(width * height * 4),
    noise = valueNoise(173);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const broad = noise(x * 0.09, y * 0.12),
        grit = noise(x, y);
      const offset = Math.abs((x + 0.5) / width - 0.5) * 11.2;
      const edge = T.MathUtils.smoothstep(
        offset + 0.34 * broad + 0.16 * grit,
        3.1,
        5.45,
      );
      const wear =
        1 - T.MathUtils.smoothstep(Math.abs(offset - 1 - 0.16 * broad), 0, 0.7);
      const grain = 12 * broad + 9 * grit - 14 * wear - (wet ? 16 : 0);
      for (let c = 0; c < 3; c++)
        rgba[i + c] = T.MathUtils.clamp(
          T.MathUtils.lerp(base[c], bank[c], edge) + grain,
          0,
          255,
        );
      rgba[i + 3] = 255 * (1 - edge) * T.MathUtils.smoothstep(y, 0, 25);
    }
  const map = new T.DataTexture(rgba, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  const count = lane.geometry.attributes.position.count;
  const uv = new T.BufferAttribute(new Float32Array(count * 2), 2);
  for (let i = 0; i < count; i++)
    uv.setXY(i, i % 2, Math.floor(i / 2) / (count / 2 - 1));
  lane.geometry.setAttribute("uv", uv);
  const mat = lane.material;
  mat.color.set(0xffffff);
  mat.map = map;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.roughness = wet ? 0.57 : 0.94;
  mat.envMapIntensity = wet ? 0.52 : 0.13;
  lane.receiveShadow = true;
}

export class SeasonalPresentation {
  createSupporters() {
    return new Supporters();
  }
  guide?: T.Vector3[];
  private readonly moisture={value:0};
  private pools:{face:T.Mesh;rx:number;rz:number}[]=[];
  private crew?:ReturnType<typeof coverage>;
  private generation = 0;
  private field?: Field;
  private fx?: SurfaceEffects;
  private height?: (x: number, z: number) => number;
  private tracks?: WheelTracks;
  private rearAxle = new T.Vector3();
  private lastReplayTime = -1;
  private air?: Air;
  private surface?: (x: number, z: number) => number;
  private fireworks?: (time: number) => void;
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
  readonly clearance = (x:number,z:number) => this.field?.clearance(x,z) ?? -Infinity;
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
    this.air?.resetScatter();
    this.shallows?.reset();
    this.tracks?.disconnect();
    this.wake?.reset();
    this.gear?.reset();
  }
  clearTyres() {
    this.finish?.film.reset();
    this.tracks?.reset();
    this.wake?.reset();
  }
  private water?: TrialWater;
  private hidden: T.Object3D[] = [];
  private clock = 0;
  private readonly powder = { value: 0 };
  private lampDriver = new T.Vector3();
  private lightTime = { value: 0 };

  private sky?: T.Mesh;
  private range?: ReturnType<typeof createRange>;
  private haze?: {fog: T.Fog; near:number; far:number};
  private sunlight = 1;
  private sun?: T.DirectionalLight;
  private sunDirection = new T.Vector3();
  private contact?: ContactShadow;
  private finish?: StageFinish;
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
    this.guide=seasonalRoad(ctx, points, s, s.stage);
    return true;
  }
  get hasWake() {
    return !!this.wake;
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
    fallback: T.Object3D[],
    fx: SurfaceEffects,
    sun: T.DirectionalLight,
    hemi: T.HemisphereLight,
  ) {
    const stage = w.selection.stage;
    const wet = w.selection.weather === "rain",
      night = w.selection.timeOfDay === "night";
    if(!w.selection.yard && !w.atmosphere.reduced && !night && (mountainStage(w.selection)||stage==="desert"&&!w.selection.region)){
      this.crew=coverage();w.root.add(this.crew.body);
    }
    this.fx = fx;
    this.sound.selection = w.selection;
    this.clock = 0;

    roadFinish(road, wet, w.miniature.mobile);

    this.moisture.value=this.powder.value = 0;
    if (isScenic(stage)) {
      const layer = road.material as T.MeshStandardMaterial;
      const mobile=w.miniature.mobile;
      const extent={value:courseScale(w.selection)};
      layer.customProgramCacheKey = () => (wet ? "wet-gravel" : "dry-course")+(mobile?"-mobile":"");
      layer.onBeforeCompile = (shader) => {
        shader.uniforms.roadWear={value:this.tracks?.wear};
        shader.uniforms.elapsed = this.lightTime;
        shader.uniforms.rainDepth=this.moisture;shader.uniforms.courseExtent=extent;
        // The base plane has only four vertices. Evaluate the same moving
        // cloud cover as the terrain using continuous world-space road UVs.
        shader.fragmentShader =
          "uniform sampler2D roadWear; uniform float elapsed,rainDepth,courseExtent;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            vec2 ground=(vMapUv-.5)*vec2(170.,-160.)*courseExtent;
            float shade=.90+.091*sin(ground.x*.087+ground.y*.17+elapsed*.24)+.04*cos(ground.y*.207-elapsed*.18);
            shade*=1.-rainDepth*(.12+.065*sin(ground.x*.44+ground.y*.36));
            float pressed=texture2D(roadWear,vMapUv).r;
            shade*=1.-pressed*.35;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.084,.039,.018),rainDepth*pressed*.42);
            diffuseColor.rgb*=shade;`,
          );
        if(wet&&mobile)shader.fragmentShader=shader.fragmentShader.replace(
          "diffuseColor.rgb*=shade;",
          `diffuseColor.rgb*=shade;
           float rainFilm=(1.-smoothstep(.025,.114,diffuseColor.g))*(.52+.48*sin(ground.y*1.3+sin(ground.x*.8)+elapsed*.86));
           diffuseColor.rgb+=vec3(.038,.062,.091)*rainFilm*rainFilm*(.45+rainDepth);`);
        if (wet&&!mobile)
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
            // Darker pockets in the baked gravel catch a broken sky reflection.
            float film=1.-smoothstep(.031,.095,diffuseColor.g+.055*(texelRoughness.r-.49));
            float ripple=.87+.13*sin(ground.y*2.3+sin(ground.x*1.4)+elapsed*1.12);
            film*=ripple*(.55+.45*rainDepth);
            roughnessFactor=mix(.69,roughnessFactor*.56,film);
            totalEmissiveRadiance+=vec3(.068,.093,.129)*film*film*shade;`,
          );
      };
    }
    if (w.selection.weather === "snow") {
      const layer = road.material as T.MeshStandardMaterial;
      const previous = layer.onBeforeCompile;
      const cacheKey = layer.customProgramCacheKey();
      layer.customProgramCacheKey = () => cacheKey + "-snowfall";
      layer.onBeforeCompile = (shader, renderer) => {
        previous.call(layer, shader, renderer);
        shader.uniforms.powder = this.powder;
        shader.fragmentShader =
          "uniform float powder;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `
          #include <color_fragment>
          float bank=smoothstep(.23,.73,diffuseColor.b);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.87,.94),powder*(.12+.38*bank));`,
          );
      };
    }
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
    this.sun = sun;
    const light = daylight(w.selection);
    const scenic = isScenic(stage);
    if (scenic) sun.position.copy(light.direction);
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
    w.renderer.toneMappingExposure = scenic ? light.exposure : 1.07;
    w.scene.environmentIntensity = scenic ? light.environment : 0.39;
    if (!scenic || !base) return;
    const height = (this.height = terrain(w, base, stage));
    if (mountainStage(w.selection))
      w.root.traverse((o) => {
        if (o.name === "sponsor-gantry")
          o.position.y = w.roadHeightAt(o.position.x, o.position.z) - 0.04;
      });
    // Bake the exposure difference between the high crest and the shaded
    // approach, fading back to the flat road at each seam.
    if (w.selection.tour) {
      const { position, normal } = road.geometry.attributes;
      const shades = new T.BufferAttribute(
        new Float32Array(position.count * 3),
        3,
      );
      for (let i = 0; i < position.count; i++) {
        const lift = T.MathUtils.smoothstep(position.getZ(i), 0.05, 4.8);
        const along = normal.getX(i) * 0.66 + normal.getY(i) * 0.74;
        const gain = 1 + lift * (0.12 + along * 0.53);
        shades.setXYZ(i, gain, gain, gain);
      }
      road.geometry.setAttribute("color", shades);
      (road.material as T.MeshStandardMaterial).vertexColors = true;
    }
    const snowy = stage === "alpine" || w.selection.weather === "snow";
    finishSurface(w.atmosphere.finishLane, snowy ? "alpine" : stage, wet);
    if (w.selection.tour) {
      const park = servicePark(w.atmosphere,night||w.selection.timeOfDay==="sunset");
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
    // Reflective gate faces stay readable outside the headlamp cone. Only
    // treat the initial material, leaving checkpoint result graphics intact.
    if (night)
      for (const { flag, post } of this.signs) {
        for (const piece of [flag, post]) {
          const mat = piece.material;
          if (mat instanceof T.MeshStandardMaterial) {
            mat.emissive.copy(mat.color);
            mat.emissiveIntensity = piece === flag ? 0.52 : 0.17;
          }
        }
      }
    this.surface = (x, z) => Math.max(height(x, z), w.roadHeightAt(x, z));
    this.tracks = new WheelTracks(w.selection, this.surface);
    fx.tracks.visible = false;
    w.root.add(this.tracks.mesh);
    if (!w.atmosphere.reduced) {
      this.air = new Air();
      w.root.add(this.air.mesh);
      this.wake = new WheelWake(w, fx.puddles);
      w.root.add(this.wake.mesh);
    }
    sun.color.copy(light.sun);
    sun.intensity = this.sunlight = light.power;
    hemi.color.copy(light.sky);
    hemi.groundColor.copy(light.ground);
    hemi.intensity = light.fill;
    const fog = w.scene.fog;
    if (fog instanceof T.Fog) {
      fog.near = light.near;
      fog.far =
        light.far +
        (mountainStage(w.selection)
          ? w.selection.weather === "fog"
            ? 20
            : 10
          : 0);
      fog.color.copy(light.horizon);
      this.haze = { fog, near: fog.near, far: fog.far };
    }
    const sky = (this.sky = new T.Mesh(
      new T.SphereGeometry(257, 32, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: {
          horizon: { value: light.horizon },
          zenith: {
            value: light.zenith,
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
    if (mountainStage(w.selection)) {
      this.range = createRange(w.selection, light);
      w.root.add(this.range.mesh);
    }
    const span = 208 * courseScale(w.selection);
    const towers = night ? planLights(w.points, w.obstacles, footing) : [];
    const lamps = towers.length ? bakeLights(towers, span) : undefined;
    if (lamps) {
      const intensity = snowy
        ? 1.65
        : stage === "mountain"
          ? wet
            ? 9
            : 7
          : 3.75;
      illuminate(road, lamps, span, intensity);
      illuminate(w.atmosphere.finishLane, lamps, span, intensity);
      illuminate(base, lamps, span, Math.min(4, intensity * 0.74));
      const bank = w.root.getObjectByName("jump-earth");
      if (bank instanceof T.Mesh)
        illuminate(bank, lamps, span, Math.min(4, intensity * 0.74));
      w.root.add(
        ...floodlightRig(
          towers,
          wet ||
            w.selection.weather === "fog" ||
            w.selection.weather === "snow",
          this.lampDriver,
        ),
      );
    }
    const finish = (this.finish = new StageFinish(
      w.selection,
      stage,
      this.sunDirection,
      sky.material.uniforms.horizon.value,
      sky.material.uniforms.zenith.value,
      lamps,
      span,
    ));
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
        ...(this.range ? [this.range.mesh] : []),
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
      this.pools=faces.map((face,i)=>({face,rx:fx.puddles[i].rx,rz:fx.puddles[i].rz}));
      this.shallows = new Shallows(faces, night, mirror?.material);
      fx.useWheelSpray = !w.atmosphere.reduced;
      w.root.add(this.shallows.sheets);
      this.hidden.push(this.shallows.sheets);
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
        this.field = new Field(
          w,
          stage,
          lib,
          footing,
          base,
          finish,
          towers,
          this.powder,
          this.tracks?.wear,
        );
        if (lamps) {
          lightCrowds(lamps, span, [...this.field.crowds, w.atmosphere.layout.center]);
          w.atmosphere.supporters?.illuminate(lamps, span);
        }
        const shade = (base.material as T.MeshStandardMaterial).aoMap;
        if (w.miniature.mobile && shade && light.shadow) {
          const extent = courseScale(w.selection);
          shareGroundShade(road, shade, extent);
          const bank = w.root.getObjectByName("jump-earth");
          if (bank instanceof T.Mesh) shareGroundShade(bank, shade, extent);
        }
        finish.map.needsUpdate = true;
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
    const restoreRims = this.gear?.warmRims();
    const shadows = r.shadowMap.autoUpdate;
    try {
      r.setScissor(0, 0, 8, 8);
      r.setScissorTest(true);
      r.shadowMap.autoUpdate = false;
      for (const o of effects) o.visible = true;
      tracks.setDrawRange(0, 12);
      this.range?.update(camera, 17);
      if(this.crew){this.crew.body.position.copy(focus);this.crew.body.visible=true;}
      // Stage the start and upcoming scenery batches while the loading UI is up.
      for (const index of this.field ? [35, 105, 175, 252, 325, 415, 510, 604] : [35]) {
        const point = w.points[index];
        camera.position.copy(point).add(new T.Vector3(28, 36, 28));
        camera.updateMatrixWorld();
        this.field?.update(point, w.miniature.low, 0, camera);
        checkpoints.preview(() => r.render(w.scene, camera));
      }
    } finally {
      if(this.crew)this.crew.body.visible=false;
      restoreRims?.();
      r.shadowMap.autoUpdate = shadows;
      r.setScissor(scissor);
      r.setScissorTest(test);
      effects.forEach((o, i) => (o.visible = visible[i]));
      tracks.setDrawRange(range.start, range.count);
      this.range?.update(camera, 0);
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
      low = w.miniature.low || w.miniature.lean,
      reduced = w.atmosphere.reduced;
    const speed = w.velocity.length();
    this.clock += dt;
    const raceTime=w.mode==="finished"&&w.replayEnabled?w.replayClock:w.mode==="garage"?0:w.time;
    this.lightTime.value = reduced ? 0 : raceTime;
    if(this.field)this.field.cloudTime.value=this.lightTime.value;
    this.moisture.value=w.selection.weather==="rain"?saturation(raceTime):0;
    if(this.fx)for(let i=0;i<this.pools.length;i++){
      const {face,rx,rz}=this.pools[i],pool=this.fx.puddles[i];
      const spread=.73+.27*this.moisture.value;
      pool.rx=rx*spread;pool.radius=pool.rz=rz*spread;
      face.scale.set(pool.rx,pool.rz,1);
    }
    if (this.haze) {
      const { fog, near, far } = this.haze;
      if (w.mode === "garage") {
        fog.near = near;
        fog.far = far;
      } else {
        const mist=/rain|fog|snow/.test(w.selection.weather);
        const bank=reduced?0:(.5+.5*Math.sin(raceTime*.39+p.z*.023))*(mist?.19:.045);
        followHaze(fog,camera,p,near-bank*9,far-(far-near)*bank);
      }
    }
    this.sky?.position.copy(camera.position);
    this.range?.update(
      camera,
      w.mode === "garage" ? 0 : w.passAt(w.routeProgress(p)),this.lightTime.value,
    );
    this.crew?.update(camera,p,raceTime,!low&&!reduced&&(w.mode==="race"||w.mode==="finished"&&w.replayEnabled&&!w.directing));
    this.clearSightline(p, camera);
    if (w.selection.timeOfDay === "night") {
      this.lampDriver.copy(p);
      const dx = Math.sin(w.angle), dz = Math.cos(w.angle);
      for (const {post} of this.signs) {
        if (post.material instanceof T.MeshStandardMaterial) {
          const strength = reflectivity(post.position.x-p.x, post.position.z-p.z, dx,dz);
          post.material.emissiveIntensity = .17 + 1.7*strength;
        }
      }
    }
    this.fireworks?.(w.mode === "celebrating" ? w.arrival - 1.45 : -1);
    for (const gate of this.gates) gate.update(p, camera, w.mode === "garage");
    if (this.sun) {
      this.sun.intensity =
        this.sunlight *
        (reduced ? 1 : 0.94 + 0.06 * Math.cos(this.lightTime.value * 0.38));
      const target = this.sun.target;
      target.position.set(Math.round(p.x / 3) * 3, 0, Math.round(p.z / 3) * 3);
      this.sun.position.copy(target.position).add(this.sunDirection);
    }
    if (this.contact) {
      const wheel = this.gear?.wheels[0];
      // The service pad is level. In the race project the patch onto the hill.
      const level = w.mode === "garage";
      const side = Math.abs(wheel?.x || 0.85);
      const axle = Math.abs(wheel?.z || 1.33);
      if (level || !this.surface)
        this.contact.place(w.vehicle, this.surface?.(p.x,p.z) ?? w.roadHeightAt(p.x,p.z), 0, 0, side, axle);
      else this.contact.sample(w.vehicle, side, axle, this.surface);
    }

    w.atmosphere.supporters?.update(
      camera,
      reduced?0:this.clock,
      !reduced &&
        (w.mode === "race" || w.mode === "celebrating" || w.mode === "finished")
        ? p
        : undefined, w.inFlight ? 1 : Math.min(1,speed/24)*.6,
    );
    const racing = w.mode === "race",
      sound = this.sound;
    const slip = Math.abs(
      w.velocity.x * Math.cos(w.angle) - w.velocity.z * Math.sin(w.angle),
    );
    if(w.directing){
      const eye=camera.position;
      const radial=((eye.x-p.x)*w.velocity.x+(eye.z-p.z)*w.velocity.z)/Math.max(1,eye.distanceTo(p));
      sound.doppler=343/(343-T.MathUtils.clamp(radial,-30,30));
    }else sound.doppler=1;
    sound.slip = slip / 7;
    const driving =
      racing || (w.mode === "finished" && w.replayEnabled && !!w.resultReplay);
    const roadDistance = driving ? w.nearest(p.x, p.z).distance : 0;
    // Only sample four wheel patches near the verge. The centre-only test
    // otherwise mutes the first pair to cross from asphalt to loose ground.
    sound.edge=0;
    sound.edgePan=0;
    if (driving && !w.inFlight && roadDistance>3.35) {
      if(roadDistance>7.9) sound.edge=1;
      else {
        const c=Math.cos(w.angle),s=Math.sin(w.angle);
        const wheel=this.gear?.wheels[0];
        for(let i=0;i<4;i++){
          const side=i&1?1:-1;
          const x=side*Math.abs(wheel?.x || .85),z=(i<2?1:-1)*Math.abs(wheel?.z || 1.33);
          const distance=w.nearest(p.x+c*x+s*z,p.z-s*x+c*z).distance;
          const fraction=T.MathUtils.smoothstep(distance,5.18,5.96)*.25;
          sound.edge+=fraction;
          sound.edgePan+=side*fraction;
        }
      }
    }
    sound.shoulder = roadDistance > 5.6;
    sound.wet =
      driving &&
      !!this.fx?.puddles.some((pool) => insidePuddle(pool, p.x, p.z));
    const airborne = w.inFlight;
    if (airborne) sound.wet = false;
    const replaying = driving && !racing;
    if (
      replaying &&
      (this.lastReplayTime < 0 || w.replayClock < this.lastReplayTime)
    ) {
      this.tracks?.reset();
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
    this.powder.value = saturation(raceTime);
    const bladeTime = replaying
      ? w.replayClock
      : racing || w.mode === "paused"
        ? w.time
        : this.clock;
    this.finish?.setTime(this.lightTime.value, reduced ? 0 : bladeTime);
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
    this.tracks?.advance(dt);
    if (!driving || airborne) this.tracks?.disconnect();
    else if (dt > 0 && this.tracks) {
      const offset = Math.abs(this.gear?.wheels[0]?.z ?? 1.33);
      this.rearAxle.set(
        p.x - Math.sin(w.angle) * offset,
        p.y,
        p.z - Math.cos(w.angle) * offset,
      );
      const submerged = this.fx?.puddles.some((pool) =>
        insidePuddle(pool, this.rearAxle.x, this.rearAxle.z),
      );
      this.tracks.update(this.rearAxle, w.angle, slip, submerged, sound.edge);
    }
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
    this.air?.update(
      w,
      this.field,
      dt,
      this.height,
      groundMotion ? roadDistance : -1,
    );
    let waterDistance = Infinity;
    const across = this.lastCamera
      .set(1, 0, 0)
      .applyQuaternion(camera.quaternion);
    sound.passing = driving && speed>9 ? (this.field?.passBy(p,across) ?? 0) : 0;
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

    this.gear?.update(w, dt, steer, hand, airborne, sound.shoulder, this.contact?.heights);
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
        driving && !airborne ? speed : 0,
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
    this.crew=undefined;this.pools=[];this.guide=undefined;
    this.generation++;
    this.ready = Promise.resolve();
    this.water?.group.removeFromParent();
    this.water?.dispose();
    this.water = undefined;
    this.surface = undefined;
    this.height = undefined;
    this.air = undefined;
    this.tracks?.wear.dispose();
    this.tracks = undefined;
    this.fireworks = undefined;
    this.wake = undefined;
    this.signs.length = 0;
    this.gates = [];
    this.contact = undefined;
    this.finish?.dispose();
    this.finish = undefined;
    this.sun = undefined;
    this.shallows?.dispose();
    this.shallows = undefined;
    this.field = undefined;
    this.range = undefined;
    this.sky = undefined;
    this.haze = undefined;
    this.fx = undefined;
    this.hidden = [];
    this.gear = undefined;
  }
}
