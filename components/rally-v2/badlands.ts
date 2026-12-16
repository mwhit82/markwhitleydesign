import * as T from "three";
import { valueNoise } from "./noise";

const tau = Math.PI * 2;
const { sin, cos } = Math;
const V = T.Vector3;

// Each prototype stays in one instanced draw. Shared vertices soften the
// scalloped edges while the narrow ledges retain their own shadows.
class Shape {
  positions: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  indices: number[] = [];
  vertex(p: T.Vector3, tint: T.Color, u = 0, v = 0) {
    this.colors.push(tint.r, tint.g, tint.b);
    this.uv.push(u, v);
    return this.positions.push(p.x, p.y, p.z) / 3 - 1;
  }
  ring(points: number[], previous: number[]) {
    if (!previous.length) return;
    points.forEach((p, i) => {
      const j = (i + 1) % points.length;
      this.indices.push(
        previous[i],
        p,
        points[j],
        previous[i],
        points[j],
        previous[j],
      );
    });
  }
  finish() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}

// The grain follows the bedding planes. A single small, periodic texture
// supplies fissures, fine laminations and patches of desert varnish.
export function sandstoneGrain() {
  const noise = valueNoise(221),
    pixels = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const bed =
        y + 6 * noise(x / 32, y / 32, 7) + 2 * noise(x / 8, y / 8, 31);
      const wash = noise(x / 16, y / 16, 15);
      const crack = Math.max(
        0,
        1 - 12 * Math.abs(noise(x / 8, y / 32, 7) + wash * 0.18),
      );
      const flake =
        noise(x / 32, bed / 2, 7) * 0.13 + noise(x / 8, bed / 8, 31) * 0.14;
      const grain =
        0.74 + 0.14 * wash + flake + 0.16 * noise(x, y) - 0.32 * crack;
      const light = T.MathUtils.clamp(grain, 0.29, 1);
      const i = (y * 256 + x) * 4;
      pixels[i] = light * 255;
      pixels[i + 1] = light * (237 + 17 * wash);
      pixels[i + 2] = light * (222 + 23 * wash);
      pixels[i + 3] = 255;
    }
  const map = new T.DataTexture(pixels, 256, 256);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function outcrop(m: Shape, variant: number) {
  const boulder = variant < 0;
  const strata = boulder
    ? [
        [-0.48, 0.81],
        [0.04, 1],
        [0.39, 0.91],
        [0.62, 0.84],
        [0.74, 0.73],
        [0.84, 0.52],
        [0.93, 0.21],
      ]
    : [
        [-0.45, 1.12],
        [0.04, 1.03],
        [0.29, 0.82],
        [0.42, 0.75],
        [0.47, 0.8],
        [0.78, 0.69],
        [0.95, 0.59],
        [1, 0.38],
      ];
  const count = boulder ? 1 : variant + 1;
  for (let k = 0; k < count; k++) {
    const seed = variant * 3.71 + k * 6.28 * 0.73;
    const height = boulder ? 1 : 1.46 + variant * 0.33 - k * 0.42;
    const radius = k === 0 ? 1 : 0.67;
    const x = k === 0 ? 0 : k === 1 ? 0.95 : -0.81;
    const z = k === 2 ? 0.41 : -k * 0.19;
    let last: number[] = [];
    const n = 11;
    for (const [j, [y, r]] of strata.entries()) {
      const ring: number[] = [];
      for (let i = 0; i <= n; i++) {
        const a = (tau * (i % n)) / n;
        const flute = sin(3 * a + seed) + 0.58 * cos(5 * a - seed);
        const chip = sin(17 * a + 1.7 * j + seed);
        const wide = radius * r * (1 + 0.136 * flute + 0.056 * chip);
        const px = x + wide * cos(a) + 0.11 * y * sin(seed + 1);
        const pz = z + 0.84 * wide * sin(a);
        const py =
          y * height + 0.12 * sin(a + seed) + 0.054 * chip + 0.055 * px;
        const tint = new T.Color(0xb55737).lerp(
          new T.Color(0xe49b65),
          T.MathUtils.clamp(0.32 + 0.38 * y + 0.15 * chip + 0.12 * flute, 0, 1),
        );
        tint.multiplyScalar(
          (j === 3 ? 0.61 : j < 2 ? 0.67 : 1) * (0.94 + 0.14 * flute),
        );
        ring.push(
          m.vertex(
            new V(px, py, pz),
            tint,
            (i / n) * 2 + seed,
            py * 0.66 + seed,
          ),
        );
      }
      if (last.length)
        for (let i = 0; i < n; i++)
          m.indices.push(
            last[i],
            ring[i],
            ring[i + 1],
            last[i],
            ring[i + 1],
            last[i + 1],
          );
      last = ring;
    }
    // Project the cap from above to avoid pulling the grain into a pinwheel.
    const rim = last.map((i) => {
      const p = new V().fromArray(m.positions, i * 3);
      const c = new T.Color().fromArray(m.colors, i * 3);
      return m.vertex(p, c, p.x * 0.39, p.z * 0.39);
    });
    const cap = m.vertex(
      new V(x, 1.04 * height, z),
      new T.Color(0xd28d5b),
      x * 0.39,
      z * 0.39,
    );
    for (let i = 0; i < n; i++) m.indices.push(rim[i], cap, rim[i + 1]);
  }
}

function pad(
  m: Shape,
  base: T.Vector3,
  axis: T.Vector3,
  r: number,
  color: number,
  segments = 7,
) {
  const right = new V(axis.y, -axis.x, 0).normalize();
  const front = new V().crossVectors(right, axis).normalize();
  let last: number[] = [];
  for (const [t, width] of [
    [0, 0.16],
    [0.35, 0.92],
    [0.7, 1],
    [0.93, 0.63],
    [1, 0.01],
  ]) {
    const ring: number[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (tau * i) / segments;
      const p = base
        .clone()
        .addScaledVector(axis, t)
        .addScaledVector(right, width * r * cos(a))
        .addScaledVector(front, width * r * 0.39 * sin(a));
      const c = new T.Color(color).multiplyScalar(
        0.37 + t * 0.86 + 0.12 * cos(3 * a),
      );
      ring.push(m.vertex(p, c));
    }
    m.ring(ring, last);
    last = ring;
  }
}

function rosette(
  m: Shape,
  base: T.Vector3,
  r: number,
  count: number,
  leaf: number,
) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      t = (i + 0.5) / count;
    const side = new V(-sin(a), 0, cos(a));
    const axis = new V(cos(a), 0, sin(a));
    const mid = base.clone().addScaledVector(axis, r * (0.42 - 0.29 * t));
    mid.y += r * (0.1 + 0.44 * t);
    const tip = base.clone().addScaledVector(axis, r * (1 - 0.78 * t));
    tip.y += r * (-0.31 + 1.64 * t + 0.17 * sin(i * 7));
    const color = new T.Color(t < 0.2 ? 0x99704a : leaf);
    const b = m.vertex(base, color.clone().multiplyScalar(0.25));
    const l = m.vertex(
      mid.clone().addScaledVector(side, 0.1 * r),
      color.clone().multiplyScalar(0.62),
    );
    const h = m.vertex(mid.clone().addScaledVector(side, -0.1 * r), color);
    const end = m.vertex(tip, color.lerp(new T.Color(0xe5c780), 0.45));
    m.indices.push(b, l, h, h, l, end);
  }
}

export function desertProp(key: string, mobile = false) {
  const m = new Shape();
  if (key === "sandstone" || /^mesa[012]$/.test(key))
    outcrop(m, key === "sandstone" ? -1 : Number(key.at(-1)));
  else if (key === "pear") {
    for (const d of [-1, 0, 1]) {
      const base = new V(0.11 * d, -0.12, 0.19 * d);
      const stem = new V(0.26 * d, 0.68 - 0.15 * Math.abs(d), 0.12);
      pad(m, base, stem, 0.21, 0x587040, 5);
      const crown = base.clone().addScaledVector(stem, 0.88);
      pad(m, crown, new V(0.24 * d - 0.09, 0.42, 0.09), 0.15, 0x859442, 5);
      pad(
        m,
        crown.add(new V(0.24 * d - 0.09, 0.37, 0.09)),
        new V(0.04, 0.12, 0.02),
        0.057,
        0xcb4536,
        3,
      );
    }
  } else if (key === "agave") rosette(m, new V(0, 0.08, 0), 0.61, 16, 0x689078);
  else if (key === "yucca" || key === "saguaro") {
    const tall = key === "saguaro";
    rosette(m, new V(0, 0.08, 0), 0.85, mobile ? 21 : 36, 0x747f44);
    if (tall) {
      pad(m, new V(0, -0.13, 0), new V(0.13, 2.78, 0.07), 0.071, 0xa4773e, 5);
      const blooms = mobile ? 5 : 9;
      for (let i = 0; i < blooms; i++) {
        const level = (8 * i) / (blooms - 1);
        const a = 2.4 * i;
        pad(
          m,
          new V(0.09, 1.51 + level * 0.108, 0.05),
          new V(0.23 * cos(a), 0.41, 0.23 * sin(a)),
          0.12 - level * 0.006,
          0xedd595,
          mobile ? 3 : 4,
        );
      }
    }
  } else return;
  return m.finish();
}

function archSection(variant: number, t: number) {
  const span = 4.7 + 0.3 * cos(variant);
  const lift = 10.5 + 0.8 * sin(variant + 1);
  return {
    span,
    lift,
    cx: -span * cos(t),
    cy: lift * sin(t) - 1.6,
    radius: 1.14 + 1.87 * cos(t) ** 2 + 0.31 * sin(5 * t + variant),
  };
}

export function shadeCanyon(
  variant: number,
  model: T.Mesh,
  sun: T.Vector3 | null,
  stamp: ReturnType<typeof import("./undergrowth").groundContacts>,
) {
  const { x, z } = model.position;
  if (model.name === "landmark-outcrop") {
    stamp("footing", x, z, 0, 6.4);
    return;
  }
  const a = model.rotation.y;
  for (let i = 0; i <= 40; i++) {
    const t = (i * Math.PI) / 40;
    const { cx, cy, radius } = archSection(variant, t);
    const cz = 0.42 * sin(t * 3);
    const px = x + cx * cos(a) + cz * sin(a),
      pz = z - cx * sin(a) + cz * cos(a);
    if (Math.abs(cy) < 0.6) stamp("footing", px, pz, 0, Math.min(5.1, radius * 1.72));
    if (!sun || cy < 0) continue;
    const reach = cy / Math.max(0.46, sun.y);
    stamp(
      "cast",
      px - sun.x * reach,
      pz - sun.z * reach,
      0,
      radius * 1.24 + 0.48,
    );
  }
}

// Sweep a continuous, asymmetric arch from one buried footing to the other.
// The smaller sites use a cluster of fins instead of a second arch.
export function canyonLandmark(variant: number, map: T.Texture) {
  const m = new Shape();
  const arch = variant % 3 === 0 || variant === 2;
  if (!arch) outcrop(m, 2);
  else {
    const sections = 20,
      sides = 12;
    let previous: number[] = [];
    for (let i = 0; i <= sections; i++) {
      const t = (Math.PI * i) / sections;
      const ring: number[] = [];
      const { span, lift, cx, cy, radius } = archSection(variant, t);
      const length = Math.hypot(lift * cos(t), span * sin(t));
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides;
        const fluting =
          0.14 * cos(4 * a + t) + 0.07 * sin(13 * t + a * 3 + variant);
        const r = radius * (1 + fluting);
        const x = cx - (lift * cos(t) * r * cos(a)) / length;
        const y = cy + (span * sin(t) * r * cos(a)) / length;
        const z = (r + 0.54) * sin(a) + 0.42 * sin(t * 3);
        const tint = new T.Color(0xc66539).lerp(
          new T.Color(0xde9157),
          0.5 + 0.5 * cos(a),
        );
        tint.multiplyScalar(
          (0.84 + 0.17 * cos(a) + fluting) *
            (0.66 + 0.34 * T.MathUtils.smoothstep(y, 0, 3)),
        );
        ring.push(
          m.vertex(
            new V(x, y, z),
            tint,
            x * 0.15 + z * 0.14,
            y * 0.18 + z * 0.035,
          ),
        );
      }
      m.ring(ring, previous);
      previous = ring;
    }
  }
  // Flaked blocks break up the seam where the piers meet the ground.
  // Merge them into the landmark itself, keeping one draw for the arch.
  if (arch) {
    const rock = new T.IcosahedronGeometry(1, 0);
    const pos = rock.attributes.position;
    for (const side of [-1, 1]) {
      const { cx, radius } = archSection(
        variant,
        side < 0 ? 0.15 : Math.PI - 0.15,
      );
      for (let j = 0; j < 12; j++) {
        const a = (tau * j) / 12 + 0.21 * variant;
        const r = radius + 0.16 + 0.48 * sin(j * 17 + side);
        const size = 0.27 + 0.52 * (0.5 + 0.5 * cos(j * 9 + variant));
        for (let i = 0; i < pos.count; i++) {
          const v = new V().fromBufferAttribute(pos, i);
          v.set(v.x * size * 1.27, v.y * size * 0.86, v.z * size)
            .applyAxisAngle(new V(0, 1, 0), a)
            .add(new V(cx + r * cos(a), 0.09, (r + 0.56) * sin(a)));
          const tint = new T.Color(0xbb643c).multiplyScalar(0.78 + 0.35 * v.y);
          m.indices.push(
            m.vertex(v, tint, v.x * 0.24, v.z * 0.24 + v.y * 0.13),
          );
        }
      }
    }
    rock.dispose();
  }
  const geometry = m.finish();
  if (!arch) geometry.scale(3.5, 3.75, 3.2);
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughness: 0.94,
      side: T.DoubleSide,
    }),
  );
  mesh.name = arch ? "landmark-desert" : "landmark-outcrop";
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
