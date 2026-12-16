import { extraVerge } from "../rally-core/course-width";
import * as T from "three";
import { valueNoise, randomSource } from "./noise";
import {
  courseScale,
  mountainStage,
  type StageSelection,
} from "../rally-core/stages";
import { daylight } from "./daylight";
import { regions } from "../rally-core/destinations";
import type { RallyWorld } from "./world";
import { terrainLookup } from "./stage-route";

const segments = 120;
const row = segments + 1;
function stretch(a: number) {
  return a + Math.sign(a) * Math.max(0, Math.abs(a) - 100) * 5;
}
// Height queries and jump colours must follow the same diagonal as PlaneGeometry.
function sampleTriangle(
  data: Float32Array,
  a: number,
  b: number,
  stride = 1,
  channel = 0,
) {
  const ix = Math.floor(a),
    iz = Math.floor(b);
  const i = (ix + row * iz) * stride + channel,
    below = i + row * stride;
  const u = a - ix,
    v = b - iz;
  return u + v <= 1
    ? data[i] * (1 - u - v) + data[i + stride] * u + data[below] * v
    : data[below + stride] * (u + v - 1) +
        data[below] * (1 - u) +
        data[i + stride] * (1 - v);
}
const ground = {
  forest: 0x6c813b,
  desert: 0xb76841,
  alpine: 0xd5e3f2,
  mountain: 0x81613b,
};
export type Biome = keyof typeof ground;
export function isScenic(stage: string): stage is Biome {
  return Object.hasOwn(ground, stage);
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
          next = points[Math.min((points.length - 1), i + 1)];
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
type TerrainWorld = Pick<
  RallyWorld,
  | "points"
  | "selection"
  | "passAt"
  | "atmosphere"
  | "sites"
  | "roadHeightAt"
  | "root"
>;
export function terrain(...args: Parameters<typeof buildTerrain>) {
  const work = buildTerrain(...args);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

// All stages use the same grid, noise seed and two random samples per vertex.
// Share immutable pixels only. Each stage still owns its GPU texture.
let groundPixels: Uint8Array<ArrayBuffer> | undefined;
export function* buildTerrain(world: TerrainWorld, base: T.Mesh, stage: Biome) {
  const nearest = terrainLookup(world.points),
    random = randomSource(51);
  // Keep the two-unit grid across the playable area, stretching just the distant skirt.
  const size = 240,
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
  const shoulderHeights = new Map<number, number>();
  for (let i = 0; i < pos.count; i++) {
    if (i && i % (row * 8) === 0) yield "Shaping terrain";
    const x = extent * stretch(pos.getX(i)),
      z = extent * stretch(pos.getZ(i));
    pos.setX(i, x);
    pos.setZ(i, z);
    const outer = Math.max(Math.abs(x), Math.abs(z)) / extent;
    const near =
      outer <= 96 || (mountain && outer < 114) ? nearest(x, z) : null;
    const clearance = world.atmosphere.reserved(x, z)
      ? 0
      : outer > 96
        ? outer - 70
        : Math.max(0, near!.distance - extraVerge);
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
      const taper = 1 - T.MathUtils.smoothstep(near.distance - extraVerge, 6, 25 + crag * 3);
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
      const station = near!.index;
      let elevation = shoulderHeights.get(station);
      if (elevation === undefined) {
        const center = world.points[station];
        elevation = world.roadHeightAt(center.x, center.z);
        shoulderHeights.set(station, elevation);
      }
      const lift = elevation - grade - 0.06;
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
  yield "Shading terrain";
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // Bake light occlusion in concave ground and tint exposed rock on steep faces.
  if (world.selection?.tour) {
    const normals = geo.attributes.normal;
    const light = daylight(world.selection);
    // Probe the horizon at two distances towards the actual stage sun.
    // One vertex bake gives valleys cool fill without extra shadow draws.
    const { x: sx, y: sy, z: sz } = light.direction;
    const horizontal = Math.max(.01, Math.hypot(sx, sz));
    const stepX = Math.round(3 * sx / horizontal);
    const stepZ = Math.round(3 * sz / horizontal);
    const step = stepZ * row + stepX;
    const rise = 2 * extent * Math.hypot(stepX, stepZ) * sy / horizontal;
    for (let i = row; i < pos.count - row; i++) {
      if (i % (row * 24) === 0) yield "Shading terrain";
      const hollow =
        (heights[i - 1] +
          heights[i + 1] +
          heights[i - row] +
          heights[i + row]) *
          0.25 -
        heights[i];
      c.fromArray(colors, 3 * i);
      if (light.shadow && i >= row * 6 && i < pos.count - row * 6 &&
          i % row >= 6 && i % row < row - 6) {
        const shade = Math.max(
          heights[i + step] - heights[i] - rise,
          (heights[i + step * 2] - heights[i]) * .5 - rise,
        );
        const shelter = light.shadow * T.MathUtils.smoothstep(shade, -1, 3);
        c.r *= 1 - .32 * shelter;
        c.g *= 1 - .24 * shelter;
        c.b *= 1 - .12 * shelter;
      }
      if (highland || cliffs || world.selection.region === "japan") {
        const slope = 1 - normals.getY(i);
        if (slope > 0.055) {
          const mineral = variation(pos.getX(i) * 0.27, pos.getZ(i) * 0.27);
          const exposed = T.MathUtils.smoothstep(slope + 0.07 * mineral, 0.11, 0.48);
          c.lerp(stone, 0.64 * exposed);
          // Cool and soften the highest ridges without a separate fog pass.
          const air = T.MathUtils.smoothstep(heights[i], 8, 30) * exposed;
          c.r += (0.37 - c.r)*air*.21;
          c.g += (0.45 - c.g)*air*.21;
          c.b += (0.57 - c.b)*air*.21;
          // Bake a soft sky-facing ridge and a cooler shaded face.
          const face = (normals.getX(i) * sx + normals.getZ(i) * sz) * light.shadow;
          c.multiplyScalar(1 + exposed * (mineral * 0.24 - 0.09 + face * 0.18));
        }
      }
      // Rain darkens sheltered hollows more than well-drained slopes.
      if (world.selection.weather === "rain") {
        const basin = T.MathUtils.smoothstep(hollow, 0, 0.32);
        c.multiplyScalar(1 - basin * 0.16 * normals.getY(i));
      }
      c.multiplyScalar(T.MathUtils.clamp(1 - 0.36 * hollow, 0.59, 1.12)).toArray(
        colors,
        i * 3,
      );
    }
  }
  // Bake the weather into the existing vertex colours before the raised
  // jump banks take their samples. Steep rock faces shed most of the snow.
  if (
    world.selection?.weather === "snow" ||
    world.selection?.weather === "rain"
  ) {
    const icy = world.selection.weather === "snow";
    const powder = new T.Color(0xe4efff);
    for (let i = 0; i < pos.count; i++) {
      if (i % (row * 24) === 0) yield "Applying weather";
      if (icy && geo.attributes.normal.getY(i) <= 0.42) continue;
      const patch = variation(pos.getX(i) * 0.11, pos.getZ(i) * 0.11);
      c.fromArray(colors, 3 * i);
      if (icy) {
        const settle = T.MathUtils.smoothstep(
          geo.attributes.normal.getY(i),
          0.42,
          0.97,
        );
        c.lerp(
          powder,
          T.MathUtils.clamp((0.85 + 0.18 * patch) * settle, 0, 0.98),
        );
      } else c.multiplyScalar(0.78 + 0.12 * patch);
      c.toArray(colors, 3 * i);
    }
  }
  const mat = base.material as T.MeshStandardMaterial;
  mat.vertexColors = true;
  mat.color.set(0xffffff);
  mat.map?.dispose();
  if (!groundPixels) {
    yield "Preparing ground texture";
    const grain = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < grain.length; i += 4) {
      const a = (i / 4) % 256,
        b = Math.floor(i / 1024);
      // Wrap all octaves across the tile. Break up uniform grass with
      // warm dry tufts and cooler low spots, also used on the jump banks.
      const patches = variation(a / 32, b / 32, 7) * 23;
      const fibres =
        variation(a * 0.25, b * 0.25, 63) * 19 +
        variation(a * 0.0625, b * 0.0625, 15) * 15;
      const v = 173 + random() * 55 + patches + fibres;
      grain[i] = T.MathUtils.clamp(v + patches * .4, 0, 255);
      grain[i + 1] = T.MathUtils.clamp(v, 0, 255);
      grain[i + 2] = T.MathUtils.clamp(v - patches * .29, 0, 255);
      grain[i + 3] = 255;
    }
    groundPixels = grain;
  }
  const map = (mat.map = new T.DataTexture(groundPixels, 256, 256));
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

      for (let j = 0; j < 3; j++)
        shades.array[i * 3 + j] = sampleTriangle(colors, a, b, 3, j);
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
      geometry.attributes.uv.setXY(i, a / segments, 1 - b / segments);
    }
    geometry.setAttribute("color", shades);
    jump.material.dispose();
    jump.material = mat;
  }

  return (x: number, z: number) =>
    sampleTriangle(heights, gridPosition(x / extent), gridPosition(z / extent));
}
function gridPosition(value: number) {
  const edge = Math.max(0, Math.abs(value) - 100);
  return T.MathUtils.clamp(
    segments / 2 + (value - (Math.sign(value) * edge * 5) / 6) / 2,
    0,
    segments - 0.00001,
  );
}

type ContactBatch = {
  key: string;
  items: readonly { x: number; z: number; size: number }[];
};
export function bakeContacts(
  base: T.Mesh,
  extent: number,
  buckets: Iterable<ContactBatch>,
) {
  // Bake soft contact shading into the existing terrain vertices without another pass.
  const fieldColors = base.geometry.getAttribute("color");
  for (const bucket of buckets) {
    if (
      !/^(fir|frost|maple|beech|mesa[0-2]|workshop|chalet|lodge|sandstone|boulder|rock|stump|timber|saguaro|service|rescue)$/.test(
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
          if (i < 0 || j < 0 || i > segments || j > segments) continue;
          const a = i + j * row;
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
}
