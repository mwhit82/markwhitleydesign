import { animal, graze, species } from "./wildlife";
import { stageCalls } from "./navigation";
import { roadside, chevrons } from "./roadside";
import { windScale } from "./air";
import { canyonLandmark, desertProp, sandstoneGrain, shadeCanyon } from "./badlands";
import { Model,spectatorRail } from "./park";
import { groundContacts, shadeDirect, sunlightShadows, tuft } from "./undergrowth";
import { TerrainWindow } from "./terrain-window";
import { valueNoise } from "./noise";
import { landmark, hillsideDetails } from "./landmarks";
import { courseScale, mountainStage } from "../rally-core/stages";
import { regions } from "../rally-core/destinations";
import { daylight } from "./daylight";
import * as T from "three";
import { streams, serviceRoad } from "./verges";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { RallyWorld } from "./world";
import { RouteIndex } from "../rally-core/route-index";
import { type StageSelection } from "../rally-core/stages";
import { releaseVisual } from "../rally-core/visual-resources";

const ground = {
  forest: 0x6c813b,
  desert: 0xb76841,
  alpine: 0xd5e3f2,
  mountain: 0x81613b,
};
type Biome = keyof typeof ground;
export function isScenic(stage: string): stage is Biome {
  return Object.hasOwn(ground, stage);
}

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function paintRoad(
  p: CanvasRenderingContext2D,
  points: T.Vector3[],
  selection: StageSelection,
) {
  const random = randomSource(1993);
  const { weather } = selection;
  p.save();
  p.globalCompositeOperation = "source-atop";
  if (weather === "rain") {
    p.fillStyle = "#262e38";
    p.globalAlpha = 0.25;
    p.fillRect(-170, -160, 340, 320);
  }
  p.lineCap = "round";
  p.lineJoin = "round";
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const base = 0.76 + random() * 0.85;
      p.strokeStyle = "#312920";
      p.lineWidth = 0.055 + random() * 0.19;
      p.globalAlpha = 0.034;
      p.beginPath();
      points.forEach((pt, i) => {
        const prev = points[Math.max(0, i - 1)],
          next = points[Math.min(650, i + 1)];
        const a = Math.atan2(next.x - prev.x, next.z - prev.z);
        const w = side * (base + random() * 0.15) + Math.sin(i * 0.089) * 0.48;
        p.lineTo(pt.x + Math.cos(a) * w, pt.z - Math.sin(a) * w);
      });
      p.stroke();
    }
  }
  p.restore();
}

// Continuous skirt outside the play bounds. All offsets are cosmetic.
export function terrain(world: RallyWorld, base: T.Mesh, stage: Biome) {
  const index = new RouteIndex(world.points),
    random = randomSource(51);
  // Keep the two-unit grid across the playable area, stretching just the distant skirt.
  const size = 240,
    segments = 120,
    geo = new T.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position,
    colors = new Float32Array(pos.count * 3);
  const extent = courseScale(world.selection);
  const color = new T.Color(
      world.selection?.region
        ? regions[world.selection.region].ground
        : ground[stage],
    ),
    c = new T.Color();
  const mountain = mountainStage(world.selection);
  const grades = mountain ? world.points.map((_, i) => world.passAt(i)) : null;
  const highland = world.selection?.region === "scotland";
  const cliffs = stage === "mountain" && !world.selection?.region;
  const dunes = world.selection?.region === "namibia";
  const rise = highland
    ? 13
    : cliffs
      ? 10
      : dunes
        ? 6
        : stage === "mountain"
          ? 8
          : 4;
  const stone = new T.Color(cliffs ? 0xb4957b : 0x626663),
    snow = new T.Color(0xdbdee1);
  const variation = valueNoise(418);
  const highRock = new T.Color(cliffs ? 0xd6ae84 : 0x80857c);
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const stretch = (a: number) =>
      a + Math.sign(a) * Math.max(0, Math.abs(a) - 100) * 5;
    const x = extent * stretch(pos.getX(i)),
      z = extent * stretch(pos.getZ(i));
    pos.setX(i, x);
    pos.setZ(i, z);
    const outer = Math.max(Math.abs(x), Math.abs(z)) / extent;
    const near = mountain && outer < 114 ? index.nearest(x, z) : null;
    const clearance = world.atmosphere.reserved(x, z)
      ? 0
      : outer > 96
        ? outer - 70
        : (near ?? index.nearest(x, z)).distance;
    const slope = T.MathUtils.smoothstep(clearance, 8, 24);
    const hum =
      0.6 +
      0.22 * Math.sin(x * 0.22 + z * 0.087) +
      0.18 * Math.cos(z * 0.25 - x * 0.08);
    const far = T.MathUtils.smoothstep(outer, 83, 175);
    // Keep both shoulders clear, then raise rock faces and broken ridgelines.
    const crag =
      variation(x * 0.095, z * 0.095) + 0.42 * variation(x * 0.25, z * 0.25);
    let ridge = world.selection?.tour
      ? T.MathUtils.smoothstep(clearance, cliffs ? 11 : 12, cliffs ? 19 : 34) *
        rise *
        (0.68 +
          0.32 * Math.sin(x * 0.12 + z * 0.08) +
          0.17 * hum +
          (dunes ? 0.06 : 0.17) * crag)
      : 0;
    const grade = near && grades ? grades[near.index] : 0;
    // Fold a broad ridge with smaller gullies running down its flanks.
    // The foreground falls away so a peak cannot hide the racing line.
    if (mountain) {
      const facing = near
        ? (world.points[near.index].x - x + world.points[near.index].z - z) /
          Math.max(1, near.distance * 1.414)
        : 1;
      const backing = T.MathUtils.smoothstep(facing, -0.25, 0.75);
      const spine = variation(x * 0.031, z * 0.031);
      const gully =
        1 - Math.abs(variation(0.061 * x + 0.021 * z, 0.034 * z) - 0.13);
      const massif =
        (highland ? 33 : 38) *
        (0.62 + 0.24 * spine + 0.24 * gully + 0.14 * crag);
      const wall = T.MathUtils.smoothstep(
        clearance,
        highland ? 15 : 12,
        highland ? 45 : 37,
      );
      const saddle = 0.62 + 0.38 * Math.sin(0.054 * x - 0.042 * z + spine);
      ridge =
        wall *
        T.MathUtils.lerp(
          Math.min(0.34 * clearance, 9),
          massif * saddle,
          backing,
        );
    }
    let height =
      -0.27 +
      T.MathUtils.smoothstep(Math.abs(x + 89 * extent), 5, 11) *
        (ridge +
          slope *
            (hum * (stage === "desert" ? 2.35 : 1.55) + random() * 0.095) +
          far * (8 + 6 * hum + 5 * Math.sin(z * 0.12) * Math.sin(x * 0.09)));
    if (mountain && grade > 0 && near) {
      // Carry the road bench into the hillside. The last few metres meet
      // the valley floor at different distances on either side of the road.
      const taper = 1 - T.MathUtils.smoothstep(near.distance, 6, 25 + crag * 3);
      height += Math.max(0, grade * 0.88 - 0.45) * taper;
    }
    // Carve a level terrace under buildings so the uphill face cannot
    // swallow a roof or leave foundations hanging over the downhill edge.
    if (clearance > 8 && world.sites)
      for (const [j, site] of world.sites.entries()) {
        const d2 = (x - site.x) ** 2 + (z - site.z) ** 2;
        if (d2 > 121 || j % 3 === 1) continue;
        const shelf =
          (cliffs ? 4 : highland ? 2.8 : 1) +
          (grades?.[site.anchor] ?? 0) * 0.47;
        const blend =
          T.MathUtils.smoothstep(clearance, 8, 12) *
          (1 - T.MathUtils.smoothstep(d2, 36, 121));
        height = T.MathUtils.lerp(height, shelf, blend);
      }
    // Continue the shoulder into a natural slope beyond the road mesh.
    // Leave the wheel surface and the service apron completely untouched.
    if (world.selection?.tour && clearance > 8 && clearance < 20) {
      const nearness = index.nearest(x, z);
      const center = world.points[nearness.index];
      const lift = world.roadHeightAt(center.x, center.z) - grade - 0.06;
      if (lift > 0.08) {
        const falloff =
          (1 - T.MathUtils.smoothstep(clearance, 7, 20)) *
          T.MathUtils.smoothstep(clearance, 8, 12);
        height += falloff * lift * 0.43;
      }
    }
    pos.setY(i, height);
    heights[i] = height;
    c.copy(color).multiplyScalar(0.61 + hum * 0.48 + random() * 0.21);
    if (stage === "alpine") c.lerp(color, 0.57);
    if (ridge > 1 && (highland || cliffs || stage === "mountain"))
      c.lerp(stone, Math.min(0.93, ridge * 0.15));
    if (highland && ridge > 10)
      c.lerp(snow, Math.min(0.86, (ridge - 10) * 0.21));
    if (world.selection?.tour) {
      if (mountain && ridge > 3) {
        const band = Math.sin(height * 2.3 + 0.28 * x + crag);
        c.multiplyScalar(
          0.93 + 0.11 * band + 0.12 * variation(x * 0.16, z * 0.12),
        );
      }
      if ((highland || stage === "mountain") && ridge > 1) {
        const layer = Math.sin(height * 3 + 0.14 * x + 0.08 * z + crag);
        c.lerp(highRock, 0.19 + 0.14 * layer);
      }
      c.multiplyScalar(1 + 0.13 * crag);
    }
    c.toArray(colors, i * 3);
  }
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // Bake light occlusion in concave ground and tint exposed rock on steep faces.
  if (world.selection?.tour) {
    const normals = geo.attributes.normal;
    for (let i = 121; i < pos.count - 121; i++) {
      const hollow =
        (heights[i - 1] +
          heights[i + 1] +
          heights[i - 121] +
          heights[i + 121]) *
          0.25 -
        heights[i];
      c.fromArray(colors, 3 * i);
      if (highland || cliffs || world.selection.region === "japan")
        c.lerp(
          stone,
          0.66 * T.MathUtils.smoothstep(1 - normals.getY(i), 0.1, 0.42),
        );
      c.multiplyScalar(T.MathUtils.clamp(1 - 0.29 * hollow, 0.61, 1.1)).toArray(
        colors,
        i * 3,
      );
    }
  }
  // Bake the weather into the existing vertex colours before the raised
  // jump banks take their samples. Steep rock faces shed most of the snow.
  if (world.selection?.weather === "snow" || world.selection?.weather === "rain") {
    const icy = world.selection.weather === "snow";
    const powder = new T.Color(0xe4efff);
    for (let i=0;i<pos.count;i++) {
      const patch = variation(pos.getX(i)*.11, pos.getZ(i)*.11);
      c.fromArray(colors, 3*i);
      if (icy) {
        const settle = T.MathUtils.smoothstep(geo.attributes.normal.getY(i),.42,.97);
        c.lerp(powder, T.MathUtils.clamp((.85 + .18*patch)*settle,0,.98));
      } else c.multiplyScalar(.78+.12*patch);
      c.toArray(colors,3*i);
    }
  }
  const mat = base.material as T.MeshStandardMaterial;
  mat.vertexColors = true;
  mat.color.set(0xffffff);
  mat.map?.dispose();
  const grain = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < grain.length; i += 4) {
    const a = (i / 4) % 256,
      b = Math.floor(i / 1024);
    const patches =
      14 * Math.sin(0.09817477 * a + 1.8 * Math.cos(0.049087 * b)) +
      11 * Math.sin(0.122718 * b + 0.9 * Math.cos(0.07363 * a));
    const fibres =
      variation(a * 0.25, b * 0.25, 63) * 14 +
      variation(a * 0.0625, b * 0.0625, 15) * 13;
    const v = T.MathUtils.clamp(173 + random() * 55 + patches + fibres, 0, 255);
    grain.set([v, v, v, 255], i);
  }
  const map = (mat.map = new T.DataTexture(grain, 256, 256));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(24, 24);
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  base.geometry.dispose();
  base.geometry = geo;
  base.position.set(0, 0, 0);
  base.castShadow = false;
  // Sample the same terrain grid and grain on the raised embankments. Their
  // source vertices are in road coordinates (X, -Z, elevation).
  const jump = world.root?.getObjectByName("jump-earth");
  if (jump instanceof T.Mesh) {
    const geometry = jump.geometry as T.BufferGeometry;
    const points = geometry.attributes.position;
    const shades = new T.BufferAttribute(new Float32Array(points.count * 3), 3);
    for (let i = 0; i < points.count; i++) {
      const a = gridPosition(points.getX(i) / extent),
        b = gridPosition(-points.getY(i) / extent);
      const ix = Math.floor(a),
        iz = Math.floor(b),
        n = ix + 121 * iz;
      const u = a - ix,
        v = b - iz;
      for (let j = 0; j < 3; j++) {
        const k = n * 3 + j;
        shades.array[i * 3 + j] =
          u + v <= 1
            ? colors[k] * (1 - u - v) + colors[k + 3] * u + colors[k + 363] * v
            : colors[k + 366] * (u + v - 1) +
              colors[k + 363] * (1 - u) +
              colors[k + 3] * (1 - v);
      }
      if (world.selection?.tour) {
        const slope = 1 - Math.abs(geometry.attributes.normal.getZ(i));
        const lift = points.getZ(i);
        const shade =
          1 -
          0.68 * slope +
          0.04 * variation(a, b) +
          0.05 * T.MathUtils.smoothstep(lift, 0.4, 4);
        for (let channel = 0; channel < 3; channel++)
          shades.array[3 * i + channel] *= shade;
      }
      geometry.attributes.uv.setXY(i, a / 120, 1 - b / 120);
    }
    geometry.setAttribute("color", shades);
    jump.material.dispose();
    jump.material = mat;
  }
  // Interpolate the same diagonal as PlaneGeometry, including the outer skirt.
  return (x: number, z: number) => {
    const a = gridPosition(x / extent),
      b = gridPosition(z / extent),
      ix = Math.floor(a),
      iz = Math.floor(b);
    const i = ix + 121 * iz,
      u = a - ix,
      v = b - iz;
    return u + v <= 1
      ? heights[i] * (1 - u - v) + heights[i + 1] * u + heights[i + 121] * v
      : heights[i + 122] * (u + v - 1) +
          heights[i + 121] * (1 - u) +
          heights[i + 1] * (1 - v);
  };
}
function gridPosition(value: number) {
  const edge = Math.max(0, Math.abs(value) - 100);
  return T.MathUtils.clamp(
    60 + (value - (Math.sign(value) * edge * 5) / 6) / 2,
    0,
    119.99999,
  );
}

let library: Promise<ArrayBuffer> | undefined;
export async function fieldLibrary() {
  if (!library)
    library = fetch("/rally-v2/field.glb", {
      signal: AbortSignal.timeout(9000),
    })
      .then((r) => {
        if (!r.ok) throw Error("No V2 assets");
        return r.arrayBuffer();
      })
      .catch((e) => {
        library = undefined;
        throw e;
      });
  return (await new GLTFLoader().parseAsync((await library).slice(0), ""))
    .scene;
}

type Placement = {
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
  tint: number;
};
type Cell = {
  mesh: T.InstancedMesh;
  canopy?: T.InstancedMesh;
  x: number;
  z: number;
  detail: boolean;
  count: number;
  shadow: boolean;
  scatter?: Scatter;
};
// One GPU batch per ground-cover species. Compact the original transforms
// into the visible prefix, leaving a margin for camera lead and steering.
class Scatter {
  private transforms: Float32Array;
  private colors: Float32Array;
  private bounds: Float32Array;
  private order: Int32Array;
  constructor(
    private mesh: T.InstancedMesh,
    useBounds = false,
  ) {
    this.transforms = new Float32Array(mesh.instanceMatrix.array);
    this.colors = new Float32Array(mesh.instanceColor!.array);
    // Large props vary widely in size. Bake individual bounds once so a
    // single tall cactus doesn't expand the whole batch's visibility margin.
    this.bounds = new Float32Array(mesh.count * 4);
    this.order = new Int32Array(mesh.count).fill(-1);
    const sphere = new T.Sphere(), matrix = new T.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      if (useBounds) {
        mesh.getMatrixAt(i, matrix);
        sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
        sphere.center.toArray(this.bounds, i * 4);
        this.bounds[i * 4 + 3] = sphere.radius + 3;
      } else {
        this.bounds.set(this.transforms.subarray(i * 16 + 12, i * 16 + 15), i * 4);
        this.bounds[i * 4 + 3] = 4.9;
      }
    }
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
  }
  select(projection: T.Matrix4, stride: number, leadX=0, leadY=0) {
    const m = projection.elements,
      src = this.transforms,
      dst = this.mesh.instanceMatrix;
    const rgb = this.mesh.instanceColor!,
      scaleX = Math.hypot(m[0], m[4], m[8]),
      scaleY = Math.hypot(m[1], m[5], m[9]);
    let count = 0, first = Infinity, last = -1;
    const bounds = this.bounds;
    for (let k = 0; k < bounds.length; k += stride * 4) {
      const x = bounds[k], y = bounds[k + 1], z = bounds[k + 2], margin = bounds[k + 3];
      if (
        Math.abs(x * m[0] + y * m[4] + z * m[8] + m[12]-leadX) > 1 + Math.abs(leadX) + margin * scaleX ||
        Math.abs(x * m[1] + y * m[5] + z * m[9] + m[13]-leadY) > 1 + Math.abs(leadY) + margin * scaleY
      )
        continue;
      // Static placements keep the same matrix and tint until a different
      // instance takes their slot. Avoid uploading untouched batches.
      if (this.order[count] === k) {
        count++;
        continue;
      }
      this.order[count] = k;
      first = Math.min(first, count);
      last = count;
      const i = k * 4;
      for (let j = 0; j < 16; j++) dst.array[16 * count + j] = src[i + j];
      const c = (i / 16) * 3;
      rgb.setXYZ(
        count++,
        this.colors[c],
        this.colors[c + 1],
        this.colors[c + 2],
      );
    }
    this.mesh.count = count;
    if (last < 0) return;
    for (const attr of [dst, rgb]) {
      // A culled mesh can still have a pending upload from a previous frame.
      const pending = attr.updateRanges[0];
      const start = Math.min(first * attr.itemSize, pending?.start ?? Infinity);
      const end = Math.max((last + 1) * attr.itemSize, pending ? pending.start + pending.count : 0);
      attr.clearUpdateRanges();
      attr.addUpdateRange(start, end - start);
      attr.needsUpdate = true;
    }
  }
}
const groundCover = /^(grass|sedge|straw|flowers|agave|grit|bracken|fern)$/;
const botanical =
  /^(beech|fir|frost|maple|grass|sedge|straw|flowers|agave|bracken|fern)$/;

export class Field {
  group = new T.Group();
  cells: Cell[] = [];
  crowds: T.Vector3[] = [];
  wind = { value: 0 };
  readonly cloudTime={value:0};
  private driver = { value: new T.Vector3() };
  private projection = new T.Matrix4();
  private currentProjection = new T.Matrix4();
  private lastX = Infinity;
  private groundWindow?: TerrainWindow;
  private lastZ = Infinity;
  private traffic?: (time: number, x: number) => void;
  readonly chimneys: T.Vector3[] = [];
  readonly bridges: T.Vector3[] = [];
  readonly foliage: Promise<void>[] = [];
  // Short history in world space, shared by all verge instances. Timestamps
  // keep the spring-back independent of frame rate, even if the car stops.
  private trail = { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, -1, 0)) };
  resetTrail() {
    for (const sample of this.trail.value) sample.w = 0;
  }
  private low = false;
  // Static sightline and passing-audio proxies. Only nearby props participate.
  private readonly markers: {x:number;z:number;roof:number;r:number}[]=[];
  clearance(x:number,z:number) {
    let top = -Infinity;
    for(const m of this.markers)
      if(Math.abs(x-m.x)<m.r && Math.abs(z-m.z)<m.r) top=Math.max(top,m.roof);
    return top;
  }
  passBy(p:T.Vector3, right:T.Vector3) {
    let closest=144, pan=0;
    for (const m of this.markers) {
      const x=m.x-p.x,z=m.z-p.z,d=x*x+z*z;
      if(d>=closest) continue;
      closest=d;
      pan=(x*right.x+z*right.z)/Math.max(1,Math.sqrt(d));
    }
    return (1-Math.sqrt(closest)/12)*pan;
  }
  private readonly exposure={value:new T.Vector3()};
  private detailStep=1;
  private readonly mobile: boolean;
  constructor(
    world: RallyWorld,
    stage: Biome,
    library: T.Group,
    height: (x: number, z: number) => number,
    base: T.Mesh,
    finish?: import("./finish").StageFinish,
    towers: { x: number; z: number }[] = [],
    powder = {value:0},
    wear?: T.DataTexture,
  ) {
    this.mobile = !!world.miniature?.mobile;
    if (this.mobile && base.geometry instanceof T.PlaneGeometry)
      this.groundWindow = new TerrainWindow(base.geometry);
    const index = new RouteIndex(world.points),
      random = randomSource(1848);
    const buckets = new Map<string, { key: string; items: Placement[] }>();
    const occupied = towers.map(({ x, z }) => ({ x, z, r: 1.8 }));
    const yard = world.selection?.yard,
      extent = courseScale(world.selection);
    const region = world.selection?.region;
    const snowy = stage === "alpine" || world.selection?.weather === "snow";
    const blossom = region === "japan" && !snowy;
    const night = world.selection.timeOfDay === "night";
    const tree = (x: number, z: number) => {
      if (snowy) return "frost";
      if (region === "scotland") return "fir";
      if (blossom) {
        // Plant in groves with more blossom beside the racing line.
        const near = index.nearest(x, z).distance < 18;
        const chance = (near ? .64 : .28) + .21 * Math.sin(x*.12 + z*.09);
        return random() < chance ? "maple" : "fir";
      }
      if (region === "namibia") return "yucca";
      if (stage === "desert") return "saguaro";
      if (random() < 0.36) return "fir";
      return stage === "mountain" ? "maple" : "beech";
    };
    const rock = snowy ? "snowrock" : stage === "desert" ? "sandstone" : "granite";
    // Leave the Namib dunes and their original plant library alone.
    const utah = stage === "desert" && region !== "namibia";
    const grain = utah ? sandstoneGrain() : undefined;
    const grove = valueNoise(853);
    const contact = groundContacts(base, extent);
    const light = daylight(world.selection);
    const desertSun = utah && light.shadow ? light.direction : null;
    // Desktop already renders dynamic shadows from the directional light.
    const cast = sunlightShadows(contact, light.direction, this.mobile ? light.shadow : 0);
    const add = (
      key: string,
      x: number,
      z: number,
      size: number,
      angle = random() * Math.PI * 2,
    ) => {
      if (key === "fan") {
        contact(key,x,z,angle,size);
        // Preserve the seeded placement sequence used for the rest of the field.
        const turn = (random() - 0.5) * 0.45;
        world.atmosphere.supporters?.add(
          x,
          height(x, z),
          z,
          angle + turn,
          size,
        );
        return;
      }
      finish?.addProp(key, x, z, size);
      // A separate noise field keeps the rest of the seeded course unchanged.
      if (groundCover.test(key) && key !== "grit")
        size *= (0.81 + 0.29 * grove(x * 0.34, z * 0.34)) * (.54+.46*T.MathUtils.smoothstep(index.nearest(x,z).distance,6.4,11.8));
      const mesa = key.startsWith("mesa");
      contact(mesa ? "sandstone" : key, x, z, angle, size);
      if(/^(workshop|lodge|chalet|power|fence)$/.test(key)){
        const radius=key==="power"?.62:key==="fence"?.84:3.35;
        contact("footing",x,z,angle,size*radius,.73);
      }
      if (/^(granite|snowrock|sandstone)$/.test(key))
        contact("footing", x, z, angle, size * 1.18, .66);
      if (!groundCover.test(key)) cast(key, x, z, size, angle);
      if (/^(fir|beech|maple|frost|chalet|lodge|workshop|granite|sandstone|snowrock|saguaro)$/.test(key)
          && index.nearest(x,z).distance<24) {
        const house=/^(chalet|lodge|workshop)$/.test(key);
        const h=house?6:botanical.test(key)?7:2;
        this.markers.push({x,z,roof:height(x,z)+h*size,r:(house?3:1.45)*size});
      }
      const span = /^(mesa|sandstone|saguaro)/.test(key) ? 38 : 64;
      if (key === "footbridge")
        this.bridges.push(new T.Vector3(x, height(x, z), z));
      if (key === "chalet" || key === "lodge") {
        this.chimneys.push(
          new T.Vector3(
            x + (1.7 * Math.cos(angle) - 0.58 * Math.sin(angle)) * size,
            height(x, z) + 5.6 * size,
            z + (-1.7 * Math.sin(angle) - 0.58 * Math.cos(angle)) * size,
          ),
        );
      }
      // On phones, combine each prop type into one batch and clip individual
      // instances. Tree atlas tiles have a separate per-instance variation
      // attribute, so keep those inexpensive quads in their original cells.
      const cell =
        groundCover.test(key) ||
        (this.mobile && !/^(beech|fir|maple|frost)$/.test(key))
          ? key
          : key + ":" + Math.floor(x / span) + ":" + Math.floor(z / span);
      let bucket = buckets.get(cell);
      if (!bucket) {
        bucket = { key, items: [] };
        buckets.set(cell, bucket);
      }
      bucket.items.push({
        x,
        z,
        y: height(x, z) - (/^(granite|snowrock|sandstone)$/.test(key) ? size*.13 : 0),
        size: botanical.test(key) ? size*(1+.19*grove(x*.074,z*.074)) : size,
        angle,
        tint: 0.72 + random() * 0.51 + (botanical.test(key) ? .16*grove(x*.12,z*.12) : 0),
      });
    };
    const clear = (x: number, z: number, r: number) => {
      if (
        Math.abs(x + 89 * extent) < 5 + r ||
        world.atmosphere.reserved(x, z) ||
        index.nearest(x, z).distance < 7.8 + r
      )
        return false;
      if (
        occupied.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2)
      )
        return false;
      occupied.push({ x, z, r });
      return true;
    };
    if (world.selection?.tour)
      hillsideDetails(this.group, world.selection, world.points, height, index);
    // The physics generator owns every obstacle position. Keep its exact order and radius.
    for (const [i, site] of (world.sites ?? []).entries()) {
      const model = grain
        ? canyonLandmark(i, grain)
        : landmark(world.selection, i);
      const { x, z } = site;
      model.position.set(x, height(x, z), z);
      model.rotation.y = 0.24 + 0.34 * Math.sin(i * 6.9);
      if (grain) shadeCanyon(i, model, this.mobile ? desertSun : null, contact);
      if (!grain || model.name === "landmark-outcrop")
        cast("site", x, z, 1, model.rotation.y);
      if (!grain && model.name==="landmark-outcrop") {
        const c=Math.cos(model.rotation.y),s=Math.sin(model.rotation.y);
        for(let k=0;k<4;k++){
          const dx=Math.sin(k*1.6)*4,dz=Math.cos(k*1.6)*3;
          contact("footing",x+c*dx+s*dz,z+c*dz-s*dx,0,3.5,.83);
        }
      }
      if (!grain) this.markers.push({x,z,roof:model.position.y+8,r:5});
      model.userData.anchor = site.anchor;
      this.group.add(model);
      occupied.push({ x, z, r: 10 });
    }
    for (const { x, z, radius } of world.obstacles) {
      if (radius > 6) continue;
      occupied.push({ x, z, r: 1.6 });
      if (stage === "mountain") add(rock, x, z, 1.55);
      else add(tree(x, z), x, z, 0.64 + random() * 0.55);
    }
    if (!yard) {
      const verge = world.selection?.tour ? new T.Group() : this.group;
      verge.position.x = -89 * (extent - 1);
      if (verge !== this.group) this.group.add(verge);
      const drive = serviceRoad(verge, library, stage);
      if (drive) this.traffic = (t, x) => drive(t, x - verge.position.x);
    }
    // Keep the photo positions in one culled batch with the same slope
    // sampling as the spectators. Never put a rail across a moving fan.
    for (const {x,z,angle} of world.atmosphere.railSites ?? []) {
      const cell = buckets.get("rail") ?? {key:"rail", items:[] as Placement[]};
      cell.items.push({x,z,y:height(x,z),size:1,angle,tint:1});
      buckets.set("rail",cell);
    }
    const firstBank = occupied.length;
    if (!yard || yard.features >= 2)
      streams(world, this.group, height, occupied, add, this.wind);
    const bank = occupied.slice(firstBank);
    // Keep the start marshals and support vehicle on the outside of the first straight.
    const start = world.points[0],
      first = world.points[4];
    const yaw = Math.atan2(first.x - start.x, first.z - start.z);
    for (const side of [1, -1]) {
      const along = -3.5;
      const tx = start.x + Math.cos(yaw) * side * 16 + Math.sin(yaw) * along,
        tz = start.z - Math.sin(yaw) * side * 16 + Math.cos(yaw) * along;
      if (clear(tx, tz, 3.25)) {
        add("workshop", tx, tz, 1, yaw);
        add(
          "windsock",
          tx + 2.4 * Math.cos(yaw),
          tz - 2.4 * Math.sin(yaw),
          1,
          0,
        );
      }
      const x = start.x + Math.cos(yaw) * side * 9.8,
        z = start.z - Math.sin(yaw) * side * 9.8;
      if (!clear(x, z, 1.8)) continue;
      add("fence", x, z, 0.98, yaw + Math.PI / 2);
      add(
        "marshalFlag",
        x + Math.sin(yaw) * 1.38,
        z + Math.cos(yaw) * 1.38,
        0.86,
        yaw - Math.PI / 2,
      );
      this.crowds.push(new T.Vector3(x, 0, z));
      for (let i = -1; i <= 1; i++)
        add(
          "fan",
          x + Math.sin(yaw) * i + Math.cos(yaw) * side * 0.67,
          z + Math.cos(yaw) * i - Math.sin(yaw) * side * 0.67,
          1,
          yaw - (side * Math.PI) / 2,
        );
      const vx = x + Math.cos(yaw) * side * 4,
        vz = z - Math.sin(yaw) * side * 4;
      if (clear(vx, vz, 2.1)) add("service", vx, vz, 0.93, yaw + 0.12);
    }
    const { center, angle } = world.atmosphere.layout;
    const bay = world.selection?.tour ? 12 : 7;
    for (const side of [-1, 1]) {
      const x = center.x + side * Math.cos(angle) * bay,
        z = center.z - side * Math.sin(angle) * bay;
      if (
        index.nearest(x, z).distance > 8 &&
        (!world.selection?.tour ||
          world.atmosphere.layout.approach
            .getPoints(12)
            .every((p) => Math.hypot(p.x - x, p.z - z) > 7))
      )
        add(side < 0 ? "rescue" : "service", x, z, 0.78, angle);
    }
    for (
      let i = 4;
      i < 640 && (!yard || yard.features > 1);
      i += yard ? Math.floor(155 / yard.features) : 31
    ) {
      const p = world.points[i],
        q = world.points[i + 1],
        yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const side = random() > 0.5 ? 1 : -1;
      const at = (offset: number, along: number) => [
        p.x + side * Math.cos(yaw) * offset + Math.sin(yaw) * along,
        p.z - side * Math.sin(yaw) * offset + Math.cos(yaw) * along,
      ];
      const [hx, hz] = at(16, 0);
      if (i % 3 === 1 && clear(hx, hz, 4.5)) add("workshop", hx, hz, 1, yaw);
      else if (clear(hx, hz, 4.5))
        add(
          stage === "desert"
            ? "rescue"
            : stage === "alpine"
              ? "chalet"
              : "lodge",
          hx,
          hz,
          1,
          yaw + Math.PI / 2,
        );
      const [x, z] = at(9.8, 0);
      if (!clear(x, z, 1.85)) continue;
      add("fence", x, z, 1, yaw + Math.PI / 2);
      if (i % 2 === 0)
        add(
          "marshalFlag",
          x + Math.sin(yaw) * 1.7,
          z + Math.cos(yaw) * 1.7,
          0.87,
          yaw - Math.PI / 2,
        );
      const [vx, vz] = at(14, 5.3);
      if (clear(vx, vz, 3))
        add(i % 2 ? "rescue" : "service", vx, vz, 1, yaw + 0.24);
      const [px, pz] = at(12, -4.3);
      if (clear(px, pz, 1.3)) add("power", px, pz, 1, yaw);
      this.crowds.push(new T.Vector3(x, 0, z));
      for (let k = 0; k < 6; k++) {
        const [fx, fz] = at(10.34 + random() * 0.7, k * 0.59 - 1.45);
        if (
          index.nearest(fx, fz).distance > 7.6 &&
          !world.atmosphere.reserved(fx, fz)
        )
          add("fan", fx, fz, 0.9 + random() * 0.16, yaw - (side * Math.PI) / 2);
      }
    }
    // Reserve small groups before planting trees. Keep placement and tint
    // independent of the random stream for race obstacles and spectators.
    if (world.selection.tour && !yard) {
      const distances=[0];
      for(let i=1;i<world.points.length;i++)distances.push(distances[i-1]+world.points[i].distanceTo(world.points[i-1]));
      const bends:Placement[]=[];
      for(const note of stageCalls(world.points,distances,[])){
        if(!/^(hairpin|1|2)-/.test(note.clips[0]))continue;
        const side=note.clips[0].endsWith("right")?1:-1;
        const i=note.index, p=world.points[i], a=world.points[i-4], b=world.points[i+4];
        const yaw=Math.atan2(b.x-a.x,b.z-a.z);
        // Outside bank, facing back towards the approach.
        const x=p.x+side*9.4*Math.cos(yaw),z=p.z-side*9.4*Math.sin(yaw);
        if(!clear(x,z,1.21))continue;
        const angle=yaw+Math.PI-side*.45;
        bends.push({x,y:height(x,z),z,angle,size:1,tint:side});
        contact("footing",x,z,angle,.8);
      }
      if(bends.length)buckets.set("bend",{key:"bend",items:bends});
      const wall = region === "scotland";
      const village = stage === "mountain" && !region;
      const radius = village ? 3.5 : wall ? 1.94 : 2.45;
      const items: Placement[] = [];
      for (let i = 22; i < 632; i += wall ? 36 : 28) {
        const a = world.points[i-2], b = world.points[i+2], p = world.points[i];
        const yaw = Math.atan2(b.x-a.x,b.z-a.z);
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const first = Math.sin(i*2.31)>0 ? 1 : -1;
        for (const side of [first,-first]) {
          const start = items.length;
          const distance = side * (8.35 + radius + .36*Math.sin(i));
          for(let j=0;j<(wall?4:village?2:1);j++){
            const offset = j*(wall?3.96:7.26);
            const x=p.x+c*distance+s*offset,z=p.z-s*distance+c*offset;
            const y=height(x,z);
            const slope=Math.max(
              Math.abs(height(x+1.9*s,z+1.9*c)-y),
              Math.abs(height(x-1.9*s,z-1.9*c)-y));
            if(slope>(wall?.48:.75) || !clear(x,z,radius))break;
            const angle=yaw-side*Math.PI/2;
            items.push({x,y,z,angle,size:wall?1:.9+.09*Math.cos(i+j),tint:.94+.16*Math.sin(i+j)});
            contact("footing",x,z,angle,radius,.68);
            if(village) {
              this.markers.push({x,z,roof:y+4.9,r:2.8});
              for (const end of [-1,1])
                contact("footing",x+end*s*1.54,z+end*c*1.54,angle,2.6,.78);
            }
            if(village)cast("lodge",x,z,.79,angle);
          }
          if(items.length>start)break;
        }
      }
      if(items.length)buckets.set("roadside",{key:"roadside",items});

      const herd: Placement[] = [];
      const kind = species(world.selection);
      const scale = kind === "moose" ? 1.21 : kind === "mouflon" || kind === "bighorn" ? .81 : 1;
      // Pockets of open ground away from spectators, streams and road furniture.
      for (let i = 39; i < 630; i += 79) {
        const p = world.points[i], q = world.points[i + 1];
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const bank = Math.sin(i) > 0 ? 1 : -1;
        const count = kind === "moose" ? 1 : 2 + i % 2;
        for (const side of [bank, -bank]) {
          const start = herd.length;
          for (let j = 0; j < count; j++) {
            const along = j * 3.9, offset = side * (12.4 + 2 * Math.sin(i + j * 2));
            const x = p.x + offset * c + along * s, z = p.z - offset * s + along * c;
            const y = height(x, z);
            if (Math.abs(height(x+.75,z)-height(x-.75,z)) > .22 ||
                Math.abs(height(x,z+.75)-height(x,z-.75)) > .22 ||
                !clear(x,z,1.65)) continue;
            const size = scale * (1.05 - .105 * j);
            const angle = yaw + .63 * Math.sin(i + j) + (j === 1 ? Math.PI : 0);
            herd.push({ x,y,z,angle,size,tint:.94+.12*Math.sin(x) });
            contact("footing",x,z,angle,.85*size,.54);
          }
          if (herd.length > start) break;
        }
      }
      if (herd.length) buckets.set("wildlife", {key:"wildlife", items:herd});
    }
    for (let i = 0; i < (yard ? yard.features * 200 : 1760); i++) {
      const x = (random() * 244 - 122) * (yard ? 1.6 : 1),
        z = (random() * 244 - 122) * (yard ? 1.6 : 1);
      if (!clear(x, z, 2.1)) continue;
      const cliff =
        region !== "namibia" && stage === "desert" && random() < 0.5;
      const kind =
        region === "namibia"
          ? i % 3
            ? "sandstone"
            : "yucca"
          : cliff
            ? i % 4 === 0
              ? rock
              : "mesa" + (i % 3)
            : stage === "desert"
              ? ["pear", "yucca", "saguaro", "pear", "saguaro"][i % 5]
              : tree(x, z);
      add(kind, x, z, cliff ? 1.8 + random() * 2.7 : 0.73 + random() * 0.65 + .27*grove(x*.077,z*.077));
    }
    for (
      let i = 10;
      i < 638 && (!yard || yard.features > 0);
      i += snowy ? 4 : 9
    ) {
      const p = world.points[i],
        q = world.points[i + 1],
        yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const side = random() < 0.5 ? -1 : 1;
      const d = snowy ? 7.1 + random() * 0.8 : 10 + random() * 3.6;
      const x = p.x + side * Math.cos(yaw) * d,
        z = p.z - side * Math.sin(yaw) * d;
      if (snowy) {
        if (
          !world.atmosphere.reserved(x, z) &&
          index.nearest(x, z).distance > 7 &&
          !occupied.some(
            (o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 0.8) ** 2,
          )
        )
          add("snowbank", x, z, 0.75 + random() * 0.54, yaw);
      } else if (stage !== "desert" && clear(x, z, 1.44))
        add(i % 4 === 0 ? "timber" : "stump", x, z, 1.14, yaw + 0.32);
    }
    for (let i = 0; i < 7600; i++) {
      const k = Math.floor(random() * 650),
        p = world.points[k],
        q = world.points[k + 1];
      const a = Math.atan2(q.x - p.x, q.z - p.z);
      const d = (random() < 0.5 ? 1 : -1) * (6.42 + random() ** 1.8 * 10);
      const x = p.x + d * Math.cos(a),
        z = p.z - d * Math.sin(a);
      if (
        index.nearest(x, z).distance < 6.3 ||
        world.atmosphere.reserved(x, z) ||
        bank.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < 2.8)
      )
        continue;
      if (i % 6 === 0 || snowy) {
        if (i % 3 === 0) add("grit", x, z, 0.09 + random() ** 3 * 0.62);
      } else {
        const type =
          blossom ? "grass" : stage === "forest"
            ? i % 8
              ? "grass"
              : "flowers"
            : stage === "mountain"
              ? "sedge"
              : i % 9
                ? "straw"
                : "agave";
        const cover =
          i % 11 === 0 && stage !== "desert"
            ? stage === "mountain" && !blossom
              ? "bracken"
              : "fern"
            : type;
        // Preserve the seeded stream even in sparse patches.
        const size = 0.68 + random() * 1.38;
        if (grove(x*.135,z*.135)<-.52) { random(); random(); }
        else add(cover, x, z, size);
      }
    }
    const pebble = new T.IcosahedronGeometry(1, 0)
      .scale(1.14, 0.68, 0.89)
      .translate(0, 0.22, 0);
    const pebbleCount = pebble.attributes.position.count;
    const pebbleColors = new T.BufferAttribute(
      new Float32Array(pebbleCount * 3),
      3,
    );
    const stoneTint = new T.Color(
      snowy ? 0xc0cfdb : stage === "desert" ? 0xb75c37 : 0x928578,
    );
    for (let i = 0; i < pebbleCount; i++) {
      // Warp coincident corners identically to keep each stone watertight.
      const pos = pebble.attributes.position;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const fracture = grove(8*x + y, 7*z - 3*y);
      pos.setXYZ(i, x * (1 + .19 * fracture), y * .82 + .09 * fracture, z + .23*x);
      const light = 0.54 + 0.52 * y + 0.13 * fracture;
      pebbleColors.setXYZ(
        i,
        stoneTint.r * light,
        stoneTint.g * light,
        stoneTint.b * light,
      );
    }
    pebble.computeVertexNormals();
    pebble.setAttribute("color", pebbleColors);
    const wind = this.wind,
      driver = this.driver;
    const earth = base.material as T.MeshStandardMaterial;
    earth.onBeforeCompile = (shader) => {
      if(wear && world.selection.weather==="rain"){
        // The earth extends beyond the road texture. Sample once per terrain
        // vertex, so leaving the verge leaves a broad, soft patch of mud.
        shader.uniforms.vergeWear={value:wear};
        shader.uniforms.vergeScale={value:extent};
        shader.vertexShader="uniform sampler2D vergeWear; uniform float vergeScale;\n"+shader.vertexShader.replace("#include <color_vertex>",`
          #include <color_vertex>
          vec2 roadUV=.5+position.xz/(vec2(170.,-160.)*vergeScale);
          float mud=texture2D(vergeWear,clamp(roadUV,.005,.995)).r;
          vColor.rgb=mix(vColor.rgb,vec3(.094,.049,.023),mud*.82);`);
      }
      if(world.selection.weather==="snow"){
        shader.uniforms.powder=powder;
        shader.vertexShader="uniform float powder;\n"+shader.vertexShader.replace("#include <color_vertex>",`
          #include <color_vertex>
          vColor.rgb=mix(vColor.rgb,vec3(.79,.85,.92),.36*powder*smoothstep(.2,.72,vColor.b));`);
      }
      if (this.mobile) shader.fragmentShader = shadeDirect(shader.fragmentShader);
      shader.uniforms.drift = this.cloudTime;
      shader.vertexShader =
        "uniform float drift;\n" +
        shader.vertexShader.replace(
          "#include <color_vertex>",
          `#include <color_vertex>
        vec3 groundPos=(modelMatrix*vec4(position,1.)).xyz;
        vColor.rgb*=.90+.091*sin(groundPos.x*.087+groundPos.z*.17+drift*.24)+.04*cos(groundPos.z*.207-drift*.18);
      `,
        );
    };
    earth.customProgramCacheKey = () => "field-" + this.mobile + "-" + world.selection.weather;
    earth.needsUpdate = true;
    // Matte roadside surfaces only need diffuse lighting on mobile.
    // Keep the car, road, glass and water on their full materials.
    const matte = (roughness: number) => this.mobile
      ? new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide})
      : new T.MeshStandardMaterial({vertexColors:true, side:T.DoubleSide, roughness});
    const windPower = {
      value: world.atmosphere.reduced ? 0 : windScale(world.selection.weather),
    };
    const gustShader = `uniform float windPower;
      float gustAt(vec2 p, float time){
        float phase=dot(p,vec2(.135,.042));
        return windPower*(.53+.46*sin(time*1.35-phase)+.28*sin(time*2.17-phase*1.8));
      }
    `;
    const leaf = matte(0.92);
    leaf.onBeforeCompile = (shader) => {
      shader.uniforms.windPower = windPower;
      shader.uniforms.breeze = wind;
      shader.uniforms.exposure=this.exposure;
      shader.uniforms.trail = this.trail;
      shader.uniforms.driver = driver;
      shader.vertexShader =
        gustShader + "uniform vec3 driver; uniform float breeze; uniform vec4 trail[4]; uniform vec3 exposure;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        vec3 rel=instanceMatrix[3].xyz-driver;
        // The garage and race use different orthographic camera angles.
        vec3 delta=mat3(viewMatrix)*(rel+vec3(0.,3.,0.));
        if(position.y>1.6&&delta.z>0.) transformed*=smoothstep(2.8,6.5,length(delta.xy));
        // Bend in the direction of travel and outwards from the wheel line.
        // Project back through the rotated instance axes so neighbouring tufts
        // planted at different angles all part in the same world direction.
        if(dot(rel.xz,rel.xz)<400. && position.y>0.){
          float strongest=0.;
          vec2 push=vec2(0.);
          for(int i=0;i<3;i++){
            vec4 a=trail[i], b=trail[i+1];
            if(b.w<=0.) continue;
            vec2 path=a.xy-b.xy;
            float len2=max(.001,dot(path,path));
            float u=clamp(dot(instanceMatrix[3].xz-b.xy,path)/len2,0.,1.);
            vec2 away=instanceMatrix[3].xz-mix(b.xy,a.xy,u);
            float age=breeze-mix(b.z,a.z,u);
            float force=b.w*(1.-smoothstep(.64,10.,dot(away,away)))*(1.-smoothstep(.04,.37,age));
            if(force>strongest){
              strongest=force;
              vec2 dir=path*inversesqrt(len2);
              push=(dir*.78+away*.63)*force*cos(age*12.);
            }
          }
          float stem=min(position.y,.85);
          transformed.xz+=vec2(dot(instanceMatrix[0].xz,push),dot(instanceMatrix[2].xz,push))*stem;
          transformed.y-=stem*strongest*.56;
        }
        float gust=gustAt(instanceMatrix[3].xz,breeze);
        float blade=max(position.y,0.);
        vec2 bend=vec2(gust,.31*gust+.16*sin(breeze*2.6+instanceMatrix[3].z)*windPower);
        transformed.xz+=vec2(dot(instanceMatrix[0].xz,bend),dot(instanceMatrix[2].xz,bend))*blade*.12;
        transformed.y-=min(blade,.8)*gust*gust*.055;
        // Short shutter smear on peripheral leaves only, in the existing draw.
        vec4 view=projectionMatrix*vec4(delta,1.);
        float rim=smoothstep(.56,1.,max(abs(view.x),abs(view.y)));
        vec2 movement=exposure.xz*rim*min(.85,blade);
        transformed.xz-=vec2(dot(instanceMatrix[0].xz,movement),dot(instanceMatrix[2].xz,movement));
      `,
        );
    };
    const still = matte(0.81);
    // Clear the sightline for buildings and cliffs too. Only the foreground
    // fragments over the car dissolve, leaving collision geometry untouched.
    still.onBeforeCompile = (shader) => {
      shader.uniforms.driver = driver;
      shader.vertexShader =
        "uniform vec3 driver; varying vec3 toCar;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\n toCar=mvPosition.xyz-(viewMatrix*vec4(driver+vec3(0.,.8,0.),1.)).xyz;",
        );
      shader.fragmentShader =
        "varying vec3 toCar;\n" +
        shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
        if(toCar.z>-.25){
          float radius=length(toCar.xy);
          float mask=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          if(smoothstep(2.65,3.7,radius)<=mask)discard;
        }`,
        );
    };
    // The Blender cabin mesh has separate glass panels and timber mullions.
    // Keep the existing instance batches, varying the occupied rooms per lodge.
    const cabin = night || world.selection.timeOfDay==="sunset" ? matte(.81) : still;
    if (cabin!==still) {
      cabin.onBeforeCompile = (shader, renderer) => {
        still.onBeforeCompile(shader,renderer);
        shader.vertexShader = "varying float room;\n" + shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 a=abs(position);
          bool pane=abs(a.z-2.155)<.002 || abs(a.x-2.78)<.002 ||
            (abs(a.x-2.79)<.002 && a.y>3.) || abs(a.z-2.16)<.002;
          float seed=dot(instanceMatrix[3].xz,vec2(.31,.63))+
            floor(position.x+.5)*.35+floor(position.z+.5)*.61;
          room=pane ? .15+.85*smoothstep(-.85,.42,sin(seed)) : 0.;`);
        shader.fragmentShader = "varying float room;\n" + shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.55,.71,.24)*room;");
      };
    }
    const moving = matte(0.79);
    const marshal=matte(.75);
    marshal.onBeforeCompile=shader=>{
      shader.uniforms.driver=driver;shader.uniforms.clock=wind;
      shader.vertexShader="uniform vec3 driver;uniform float clock;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      vec3 at=instanceMatrix[3].xyz;
      float nearby=1.-smoothstep(9.,30.,distance(driver.xz,at.xz));
      float phase=clock*5.6+at.x+.73*at.z;
      if(position.x>=-.04&&position.y>1.1){
        float angle=-.23+nearby*.43*sin(phase);
        transformed.xy=vec2(0.,1.23)+mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(position.xy-vec2(0.,1.23));
        transformed.z+=max(0.,position.x)*(.12+.18*nearby)*sin(phase*1.7-position.x*3.);
      }`);
    };
    moving.onBeforeCompile = (shader) => {
      shader.uniforms.driver = driver;
      shader.uniforms.clock = wind;
      shader.vertexShader =
        "uniform vec3 driver;uniform float clock;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
       vec3 p=instanceMatrix[3].xyz;
       float proximity=1.-smoothstep(9.,32.,length(driver.xz-p.xz));
       float phase=clock*5.+p.x*1.62+p.z;
       float gust=1.+.28*sin(clock*1.35-.135*p.x-.042*p.z);
       if(position.y>2.){
         transformed.z+=position.x*(.19*gust*sin(phase+position.x*3.)+.27*proximity);
         transformed.y+=position.x*.12*cos(phase*.76);

       }else if(position.y<1.98){
         vec2 look=normalize((driver-p).xz+vec2(.001));
         float a=dot(look,normalize(instanceMatrix[0].xz))*.94*proximity;
         transformed.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*transformed.xz;
         transformed.y+=.11*max(0.,sin(phase*1.5))*proximity;
       }`,
        );
    };
    // Bake soft contact shading into the existing terrain vertices without another pass.
    const fieldColors = base.geometry.getAttribute("color");
    for (const bucket of buckets.values()) {
      if (
        !/^(fir|frost|maple|beech|mesa[0-2]|workshop|chalet|lodge|sandstone|saguaro|service|rescue)$/.test(
          bucket.key,
        )
      )
        continue;
      for (const { x, z, size } of bucket.items) {
        if (size < 0.5) continue;
        const ix = Math.round(gridPosition(x / extent)),
          iz = Math.round(gridPosition(z / extent)),
          radius = Math.min(6, 2.9 * size);
        for (let i = ix - 3; i <= ix + 3; i++)
          for (let j = iz - 3; j <= iz + 3; j++) {
            if (i < 0 || j < 0 || i > 120 || j > 120) continue;
            const a = i + j * 121;
            const f =
              1 -
              0.62 *
                Math.max(
                  0,
                  1 -
                    Math.hypot(
                      base.geometry.attributes.position.getX(a) - x,
                      base.geometry.attributes.position.getZ(a) - z,
                    ) /
                      radius,
                );
            fieldColors.setXYZ(
              a,
              fieldColors.getX(a) * f,
              fieldColors.getY(a) * f,
              fieldColors.getZ(a) * f,
            );
          }
      }
    }
    fieldColors.needsUpdate = true;
    // Only load the crown atlases for this biome. The physical trees remain available
    // as a fallback until the images have decoded.
    const atlas = new Map<string, T.MeshBasicMaterial>();
    const shadows = new Map<string, T.MeshDepthMaterial>();
    // Both passes must sample the same tree, otherwise each shadow shows all 16.
    const tile = (source: string) =>
      "attribute float variation;\n" +
      source.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\n vMapUv=(vMapUv+vec2(mod(variation,4.),floor(variation/4.)))*.25;",
      );
    const treeView = new T.Matrix4().lookAt(
      new T.Vector3(28, 36, 28),
      new T.Vector3(),
      new T.Vector3(0, 1, 0),
    );
    const crown = (key: string, items: Placement[]) => {
      if (!["beech", "maple", "fir", "frost"].includes(key)) return;
      let material = atlas.get(key);
      if (!material) {
        let ready!: () => void;
        this.foliage.push(
          new Promise<void>((resolve) => {
            ready = resolve;
          }),
        );
        const sakura = blossom && key === "maple";
        const map = new T.TextureLoader().load(
          "/rally-v2/" + (sakura ? "sakura" : key) + ".webp",
          () => {
            this.lastX = Infinity;
            ready();
          },
          undefined,
          ready,
        );
        map.colorSpace = T.SRGBColorSpace;
        map.anisotropy = 2;
        const color = sakura && night ? 0x9c859f : light.canopy;
        material = new T.MeshBasicMaterial({
          map,
          alphaTest: 0.33,
          side: T.DoubleSide,
          color,
          toneMapped: false,
        });
        const wind = this.wind,
          driver = this.driver;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.windPower = windPower;
          shader.uniforms.breeze = wind;
          shader.uniforms.driver = driver;
          shader.vertexShader =
            gustShader + "uniform float breeze;uniform vec3 driver;\n" +
            tile(shader.vertexShader).replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
              vec3 origin=instanceMatrix[3].xyz;
              float gust=gustAt(origin.xz,breeze);
              vec2 sway=(viewMatrix*vec4(1.,0.,.31,0.)).xy;
              transformed.xy+=uv.y*uv.y*(sway*gust*.44+vec2(.084*sin(breeze*2.4+origin.z)*windPower,0.));
              vColor.rgb*=.92+.075*sin(origin.x*.087+origin.z*.17+breeze*.24)+.04*cos(origin.z*.207-breeze*.18);
              vec3 delta=mat3(viewMatrix)*(origin-driver-vec3(0.,.75,0.));
              float size=length(instanceMatrix[1].xyz);
              float cover=delta.z>0.?smoothstep(2.8,3.2+4.5*size,length(delta.xy)):1.;
              transformed*=cover;
              // The Cycles plates were baked at 42 degrees elevation.
              // Anchor the painted root to the terrain even on low replay passes.
              float tilt=clamp(viewMatrix[1].y,.38,1.);
              transformed.y=(transformed.y+2.96*cover)*(.75+.25*tilt/.74);
            `,
            ).replace(
              "#include <project_vertex>",
              `vec4 mvPosition = modelViewMatrix * vec4(origin-vec3(0.,4.*size,0.),1.);
               mvPosition.xy+=size*transformed.xy;
               mvPosition.z+=size*4.*viewMatrix[1].z;
               gl_Position=projectionMatrix*mvPosition;`,
            );
        };
        const shadow = new T.MeshDepthMaterial({
          map,
          alphaTest: material.alphaTest,
          depthPacking: T.RGBADepthPacking,
        });
        shadow.onBeforeCompile = (shader) => {
          shader.vertexShader = tile(shader.vertexShader);
        };
        material.addEventListener("dispose", () => shadow.dispose());
        shadows.set(key, shadow);
        atlas.set(key, material);
      }
      const geo = new T.PlaneGeometry(11, 11, 1, 4);
      geo.setAttribute(
        "variation",
        new T.InstancedBufferAttribute(
          Float32Array.from(items, (p) =>
            Math.floor((p.angle * 16) / (Math.PI * 2)),
          ),
          1,
        ),
      );
      const mesh = new T.InstancedMesh(geo, material, items.length);
      mesh.customDepthMaterial = shadows.get(key);
      const sakura = blossom && key === "maple";
      mesh.name = "canopy-" + (sakura ? "sakura" : key);
      mesh.visible = false;
      items.forEach(({ x, y, z, size, tint }, i) => {
        temp.position.set(x, y + size * 4, z);
        temp.quaternion.setFromRotationMatrix(treeView);
        temp.scale.setScalar(size);
        temp.updateMatrix();
        mesh.setMatrixAt(i, temp.matrix);
        mesh.setColorAt(
          i,
          sakura
            ? tone.setRGB(tint, tint * (.86 + .19 * Math.cos(x)), tint * (.96 + .07 * Math.sin(z)))
            : snowy
            ? tone.setRGB(tint * 0.87, tint * 0.94, tint)
            : tone.setRGB(
                tint * (0.86 + 0.15 * Math.sin(x)),
                tint * (0.9 + 0.09 * Math.sin(z)),
                tint * (0.83 + 0.12 * Math.cos(z)),
              ),
        );
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      return mesh;
    };
    const rail = spectatorRail();
    rail.material.dispose();
    const desert = new Map<string, T.BufferGeometry>();
    let sandstone: typeof still | undefined;
    const herbs = new Map<string, T.BufferGeometry>();
    const temp = new T.Object3D(),
      tone = new T.Color();
    for (const { key, items } of buckets.values()) {
      const source = library.getObjectByName(key);
      if (/^(grass|straw|sedge|fern|bracken)$/.test(key) && !herbs.has(key))
        herbs.set(key, tuft(key));
      if (utah && !desert.has(key)) {
        const prototype = desertProp(key);
        if (prototype) desert.set(key, prototype);
      }
      const eroded = desert.has(key) && /^(mesa|sandstone)/.test(key);
      if (eroded && !sandstone) {
        sandstone = matte(0.93);
        sandstone.map = grain ?? null;
        sandstone.onBeforeCompile = still.onBeforeCompile;
      }
      let geometry = key === "bend" ? chevrons() : key === "wildlife" ? animal(world.selection) : key === "roadside" ? roadside(world.selection) : key === "rail" || key === "fence" ? rail.geometry : desert.get(key) ?? herbs.get(key) ?? (
        key === "grit"
          ? pebble
          : source instanceof T.Mesh
            ? source.geometry
            : undefined);
      if (!geometry) continue;
      if(key==="marshalFlag"){
        // One batch per sector, including the sleeve, hand and chequered cloth.
        const m=new Model(),navy=0x17212d,orange=0xf3651a;
        const ball=new T.SphereGeometry(.5,7,5);
        for(const k of [-1,1]){
          m.part(navy,-.37+k*.14,.51,0,.21,1,.24,0,0,k*.09);
          m.part(navy,-.37+k*.18,.1,.06,.22,.18,.39);
          m.part(orange,-.37+k*.29,1.32,0,.17,.6,.22,0,0,k*.26);
        }
        m.part(orange,-.37,1.27,0,.56,.8,.39);
        for(const y of [1.06,1.42])m.part(0xfaf2bc,-.37,y,0,.57,.075,.402);
        m.part(0xb67452,-.37,1.82,0,.36,.45,.36,0,0,0,ball);
        m.part(navy,-.37,1.99,.06,.42,.17,.47,0,0,0,ball);
        m.part(navy,-.015,1.27,0,.15,.41,.15);
        m.part(0xf8eed9,0,1.95,0,.06,1.72,.06);
        for(let col=0;col<6;col++)for(let row=0;row<3;row++)
          m.part((col+row)%2?navy:0xfff8ed,.125+col*.25,2.68-row*.25,0,.25,.028,.25);
        ball.dispose();
        const official=m.mesh("official");
        official.material.dispose();geometry=official.geometry;
      }
      const detail = groundCover.test(key);
      const mesh = new T.InstancedMesh(
        geometry,
        key === "lodge" || key === "chalet" || key==="workshop" ? cabin : eroded && sandstone
          ? sandstone
          : key==="marshalFlag"?marshal:key==="windsock"
            ? moving
            : botanical.test(key)
              ? leaf
              : still,
        items.length,
      );
      if(key==="bend"){
        const sign=matte(.62);
        sign.emissive.setHex(0x332600);
        sign.emissiveIntensity=night?1:.12;
        // Three does not support negatively scaled instances. Mirror the
        // artwork only, using the instance colour as the direction bit.
        sign.onBeforeCompile=shader=>{
          shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n if(instanceColor.r<.99) transformed.x=-transformed.x;");
        };
        mesh.material=sign;
      }
      if (key === "wildlife" && !world.atmosphere.reduced) {
        mesh.material = matte(.94);
        graze(mesh.material, wind, driver);
      }
      if (key === "roadside" && night && region === "japan") {
        const paper = matte(.86);
        paper.onBeforeCompile = (shader, renderer) => {
          still.onBeforeCompile(shader,renderer);
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
            if(vColor.r>.73 && vColor.g<.32) totalEmissiveRadiance+=vec3(2.,.54,.12);`);
        };
        mesh.material = paper;
      }
      mesh.name = "season-" + key;
      items.forEach(({ x, y, z, angle, size, tint }, i) => {
        temp.position.set(x, y - 0.016, z);
        temp.scale.setScalar(size);
        if (key === "fence") temp.scale.x *= 3.12;
        if (key === "grit") temp.scale.set(size * (1.25 - .28*tint), size * (.35 + .65*tint), size * tint);
        if (herbs.has(key)) temp.scale.y *= 0.63 + 0.35 * tint;
        if (desert.has(key)) {
          const variation = grove(x * .38, z * .38);
          temp.scale.y *= .98 + .29 * variation;
          temp.scale.z *= 1.02 - .19 * variation;
        }
        temp.rotation.set(0, angle, 0);
        temp.updateMatrix();
        mesh.setMatrixAt(i, temp.matrix);
        mesh.setColorAt(i, tone.setScalar(key==="bend"?(tint<0?.98:1):tint));
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      const centre = mesh.boundingSphere!.center;
      const canopy = crown(key, items);
      let scatter: Scatter | undefined;
      if (detail) scatter = new Scatter(mesh);
      else if ((this.mobile || key === "roadside" || key === "wildlife" || key === "bend") && !canopy) {
        scatter = new Scatter(mesh, true);
      }
      this.cells.push({
        mesh,
        canopy,
        x: centre.x,
        z: centre.z,
        detail,
        count: items.length,
        shadow: !detail,
        scatter,
      });
      this.group.add(mesh);
    }
    // The stage owns the used geometries. Drop the imported placeholder materials.
    const unused = new Set<T.Material>();
    library.traverse((o) => {
      if (o instanceof T.Mesh)
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          unused.add(m);
    });
    unused.forEach((m) => m.dispose());
    this.group.name = "seasonal-field";
  }
  update(
    car: T.Vector3,
    low: boolean,
    dt: number,
    camera?: T.Camera,
    velocity?: T.Vector3,
  ) {
    if(velocity && dt>0 && !low) this.exposure.value.copy(velocity).multiplyScalar(.009*T.MathUtils.smoothstep(velocity.lengthSq(),225,850));
    else this.exposure.value.setScalar(0);
    // Thin small ground cover at speed, with separate entry and exit thresholds.
    const step=low ? (this.mobile?5:3) : this.mobile && velocity && velocity.lengthSq()>(this.detailStep===2?415:560) ? 2 : 1;
    if (step!==this.detailStep) {
      this.detailStep=step;
      this.lastX=Infinity;
    }
    this.wind.value += dt;
    const samples = this.trail.value;
    if (!velocity) this.resetTrail();
    else if (dt > 0) {
      const now = this.wind.value;
      if (this.driver.value.distanceToSquared(car) > 64) this.resetTrail();
      if (now - samples[1].z >= 0.12) {
        samples[3].copy(samples[2]);
        samples[2].copy(samples[1]);
        samples[1].copy(samples[0]);
      }
      const force = Math.min(1, velocity.length() / 14);
      samples[0].set(car.x, car.z, now, force);
    }
    this.traffic?.(this.wind.value, car.x);
    this.driver.value.copy(car);
    if (camera) {
      camera.updateMatrixWorld();
      this.currentProjection.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      const a = this.currentProjection.elements,
        b = this.projection.elements;
      if (
        Math.abs(a[12] - b[12]) > Math.min(.12, 2.6 * Math.hypot(a[0],a[4],a[8])) ||
        Math.abs(a[13] - b[13]) > Math.min(.1, 2.6 * Math.hypot(a[1],a[5],a[9])) ||
        Math.abs(a[8] - b[8]) > .0005 ||
        Math.abs(a[9] - b[9]) > .0005 ||
        Math.abs(a[0] - b[0]) > 0.0005 ||
        Math.abs(a[5] - b[5]) > 0.0005
      )
        this.lastX = Infinity;
    }
    if (
      Math.abs(car.x - this.lastX) + Math.abs(car.z - this.lastZ) < 4 &&
      low === this.low
    )
      return;
    this.projection.copy(this.currentProjection);
    if (camera) this.groundWindow?.select(this.projection);
    this.low = low;
    this.lastX = car.x;
    this.lastZ = car.z;
    // Extend only the leading edge by a quarter second of travel.
    const e=this.projection.elements;
    const leadX=velocity ? .125*(velocity.x*e[0]+velocity.z*e[8]) : 0;
    const leadY=velocity ? .125*(velocity.x*e[1]+velocity.z*e[9]) : 0;
    for (const c of this.cells) {
      if (camera && c.scatter) {
        c.scatter.select(
          this.projection,
          c.detail ? step : 1, leadX, leadY,
        );
        c.mesh.visible = c.mesh.count > 0;
        continue;
      }
      const distance = Math.hypot(car.x - c.x, car.z - c.z);
      const visible = distance < (c.detail ? (low ? 43 : 69) : low ? 81 : 113);
      const shadow = c.shadow && distance < (low ? 42 : 65);
      const useAtlas =
        c.canopy &&
        Boolean((c.canopy.material as T.MeshBasicMaterial).map?.image);
      if (c.canopy) {
        c.canopy.visible = visible && !!useAtlas;
        c.canopy.castShadow = shadow;
      }
      c.mesh.visible = visible && !useAtlas;
      c.mesh.castShadow = shadow;
      c.mesh.count = c.detail && low ? Math.ceil(c.count * 0.32) : c.count;
    }
  }
}
export function discardField(library: T.Group) {
  releaseVisual(library);
}
