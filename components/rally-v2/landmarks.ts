import { extraVerge } from "../rally-core/course-width";
import * as T from "three";
import { mountainStage, type StageSelection } from "../rally-core/stages";
import type { Ramp } from "../rally-core/jumps";
import { Model } from "./park";
import { stageRoute } from "./stage-route";
import type { RouteIndex } from "../rally-core/route-index";
import type { Atmosphere } from "./atmosphere";

export type Site = { x: number; z: number; anchor: number; radius: number };
export function sitesFor(points: T.Vector3[], a: Atmosphere) {
  const index = stageRoute(points),
    sites: Site[] = [];
  // Bias sites uphill of the car in the race view, so the skyline frames the road.
  for (const start of [22, 144, 268, 397, 520]) {
    let best: Site | undefined,
      score = -Infinity;
    for (let i = start; i < start + 100; i += 4) {
      const p = points[i],
        t = points[i + 1]
          .clone()
          .sub(points[i - 1])
          .normalize();
      for (const side of [-1, 1]) {
        const x = p.x + side * 18 * t.z,
          z = p.z - side * 18 * t.x;
        if (
          x < -111 ||
          a.reserved(x, z) ||
          a.layout.center.distanceTo(new T.Vector3(x, 0, z)) < 28 ||
          sites.some((s) => Math.hypot(s.x - x, s.z - z) < 48)
        )
          continue;
        const distance = index.nearest(x, z).distance;
        if (distance < 16) continue;
        const value = p.x - x + p.z - z + distance - 0.04 * (i - start);
        if (value > score) {
          best = { x, z, anchor: i, radius: 7.4 };
          score = value;
        }
      }
    }
    if (best) sites.push(best);
  }
  return sites;
}

// Keep the authored jumps, then use the longest remaining runs for gentler
// climbs. The normal road, chassis, ghosts and shadow share the same triangles.
export function climbs(points: T.Vector3[], s: StageSelection, ramps: Ramp[]) {
  // Measure the long grades in route stations, mirrored on the return run.
  // The shorter launch ramps keep their own suspension and camera behaviour.
  if (mountainStage(s)) {
    const scots = s.region === "scotland";
    const pass = (index: number, half: number, height: number): Ramp => ({
      index: s.reverse ? points.length - 1 - index : index,
      half,
      height,
      grade: true,
    });
    if ((s.track ?? 1) === 1)
      return scots
        ? [pass(147, 108, 15), pass(454, 145, 20)]
        : [pass(323, 201, 22)];
    return [pass(s.track === 3 ? 306 : 325, 185, scots ? 19 : 21)];
  }
  const added: Ramp[] = [];
  const step =
    points.reduce((n, p, i) => n + (i ? p.distanceTo(points[i - 1]) : 0), 0) /
    (points.length - 1);
  const rise =
    s.region === "scotland"
      ? 5.8
      : s.stage === "mountain"
        ? 6.2
        : s.stage === "desert"
          ? 4.3
          : 3.4;
  for (const span of [36, 29, 23]) {
    const half = Math.round(span / step);
    for (let i = half + 24; i < 625 - half; i += 5) {
      if (
        [...ramps, ...added].some(
          (r) => Math.abs(i - r.index) < half + (r.half ?? 12) + 7,
        )
      )
        continue;
      const b = points[i];
      if (
        points.some(
          (p, j) => Math.abs(i - j) > half + 8 && p.distanceTo(b) < 22,
        )
      )
        continue;
      let clear = true;
      for (let j = i - half; j <= i + half; j += 3) {
        const v = points[j]
            .clone()
            .sub(points[j - 4])
            .normalize(),
          u = points[j + 4].clone().sub(points[j]).normalize();
        if (v.dot(u) < 0.962) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      added.push({ index: i, half, height: (rise * span) / 36 });
      if (added.length >= 3) return added;
    }
  }
  return added;
}
const stone = new T.DodecahedronGeometry(0.5, 0),
  cone = new T.CylinderGeometry(0.12, 0.7, 1, 4, 1, false, Math.PI / 4);
// Warp shared vertices by position so the facets still meet at the seams.
const vertices = stone.getAttribute("position");
for (let i = 0; i < vertices.count; i++) {
  const x = vertices.getX(i),
    y = vertices.getY(i),
    z = vertices.getZ(i);
  vertices.setXYZ(
    i,
    x + y * 0.14 + 0.055 * Math.sin(z * 13),
    y + 0.048 * Math.sin(x * 14 + z * 6),
    z + 0.049 * Math.cos(x * 10 - y * 7),
  );
}
stone.computeVertexNormals();
const turret = new T.CylinderGeometry(0.47, 0.5, 1, 12);
// Close the open ends of pitched roofs without a second building draw.
const gable = new T.BufferGeometry();
gable.setAttribute(
  "position",
  new T.Float32BufferAttribute([0, 0, -0.5, 0, 1, 0, 0, 0, 0.5], 3),
);
gable.computeVertexNormals();

function cottage(
  m: Model,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: number,
  roof: number,
  trim: number,
) {
  const slate = 0x38343a;
  const stonework = roof === 0xb85636;
  // Corsican iron balconies and shutters, Nordic covered porches.
  if (stonework && h > 3.4) {
    const front = z + w * 0.46;
    m.part(0xc5a38a, x, y + 2.12, front + 0.32, w * 0.85, 0.13, 0.85);
    m.part(slate, x, y + 2.82, front + 0.7, w * 0.83, 0.064, 0.065);
    for (let n = -4; n <= 4; n++)
      m.part(slate, x + n * w * 0.1, y + 2.48, front + 0.7, 0.046, 0.68, 0.046);
    for (const side of [-1, 1])
      m.part(trim, x + side * w * 0.42, y + 2.76, front, 0.31, 1.12, 0.09);
  } else if (roof === 0xeaf3ff) {
    m.part(roof, x, y + 2.1, z + w * 0.5, 2.1, 0.21, 1.18, 0.22);
    for (const side of [-1, 1])
      m.part(
        trim,
        x + side * 0.86,
        y + 0.98,
        z + w * 0.5 + 0.4,
        0.12,
        1.96,
        0.12,
      );
  }
  const eaves = w * 0.47;
  const ridge = y + h + w * 0.255;
  const ledge = y + h - 0.03;
  m.part(slate, x, ledge, z, w * 1.08, 0.11, w * 0.927);
  m.part(roof, x, ridge + 0.076, z, w * 1.14, 0.15, 0.23);
  // Side gables, bargeboards and standing seams on the two roof slopes.
  for (const end of [-1, 1]) {
    const sideX = x + end * w * 0.501;
    m.part(
      color,
      sideX,
      y + h - 0.01,
      z,
      1,
      0.257 * w,
      0.86 * w,
      0,
      0,
      0,
      gable,
    );
    for (const sign of [-1, 1]) {
      m.part(
        trim,
        x + end * w * 0.557,
        y + h + w * 0.12,
        z + sign * w * 0.228,
        0.083,
        0.245,
        w * 0.562,
        sign * 0.51,
      );
      m.part(
        slate,
        x + end * w * 0.47,
        y + h * 0.48,
        z + sign * w * 0.424,
        0.075,
        h,
        0.087,
      );
    }
    m.part(
      trim,
      sideX + end * 0.04,
      y + h + w * 0.091,
      z,
      0.08,
      w * 0.112,
      w * 0.122,
    );
    m.part(
      0x263239,
      sideX + end * 0.09,
      y + h + w * 0.091,
      z,
      0.045,
      w * 0.085,
      w * 0.088,
    );
    if (!stonework) {
      for (let k = 0; k < 10; k++) {
        m.part(
          k % 2 ? 0x6e3929 : 0x70332b,
          sideX + end * 0.008,
          y + ((k + 0.6) * h) / 10,
          z,
          0.025,
          0.025,
          w * 0.816,
        );
      }
    }
  }
  m.part(color, x, y + h / 2 - 0.3, z, w, h + 0.6, w * 0.82);
  m.part(0x837767, x, y + 0.13, z, w + 0.14, 0.32, w * 0.82 + 0.13);
  for (const sign of [-1, 1]) {
    m.part(slate, x, ledge, z + sign * eaves, w * 1.14, 0.108, 0.105);
    const seam = stonework ? 0x913f2c : roof === 0xeaf3ff ? 0xd4e1eb : 0x5a5452;
    if (roof !== 0xeaf3ff) {
      for (let i = -5; i <= 5; i++)
        m.part(
          seam,
          x + i * w * 0.098,
          y + h + w * 0.12 + 0.126,
          z + sign * (w * 0.228 + 0.062),
          0.044,
          0.04,
          w * 0.56,
          sign * 0.51,
        );
    }
    for (const side of [-1, 1]) {
      const cx = x + side * w * 0.27;
      for (let floor = 1; floor < h - 0.18; floor += 1.72) {
        const cz = z + sign * (w * 0.46 + 0.04);
        m.part(trim, cx, y + floor - 0.5, cz, 1.09, 0.09, 0.19);
        if (sign < 0) {
          m.part(trim, cx, y + floor, cz, 0.91, 1, 0.095);
          m.part(0x3b5263, cx, y + floor, cz - 0.065, 0.74, 0.85, 0.051);
        }
        m.part(slate, cx, y + floor, cz + sign * 0.1, 0.045, 0.91, 0.059);
        m.part(slate, cx, y + floor, cz + sign * 0.1, 0.79, 0.046, 0.059);
      }
    }
    m.part(
      roof,
      x,
      y + h + w * 0.12,
      z + sign * w * 0.228,
      w * 1.12,
      0.22,
      w * 0.56,
      sign * 0.51,
    );
    m.part(
      trim,
      x + sign * (w * 0.5 - 0.07),
      y + h * 0.5,
      z + w * 0.417,
      0.15,
      h,
      0.11,
    );
    for (let floor = 1; floor < h - 0.18; floor += 1.72) {
      m.part(trim, x + sign * w * 0.28, y + floor, z + w * 0.42, 0.98, 1, 0.13);
      m.part(
        0x283444,
        x + sign * w * 0.28,
        y + floor,
        z + w * 0.44,
        0.61,
        0.83,
        0.12,
      );
      m.part(
        0xf6cb74,
        x + sign * w * 0.28,
        y + floor,
        z + w * 0.46,
        0.42,
        0.54,
        0.04,
      );
      m.part(
        slate,
        x + w * 0.506,
        y + floor,
        z + sign * w * 0.21,
        0.14,
        0.87,
        0.6,
      );
    }
  }
  m.part(slate, x, y + 0.83, z + w * 0.42, 0.87, 1.67, 0.19);
  m.part(0xbca288, x, y + 0.12, z + w * 0.43 + 0.32, 1.38, 0.24, 0.74);
  m.part(trim, x, y + 1.78, z + w * 0.43 + 0.2, 1.45, 0.1, 0.66, 0.17);
  m.part(0xa59988, x + w * 0.27, y + h + 0.91, z - 0.4, 0.58, 1.7, 0.6);
  m.part(slate, x + w * 0.27, y + h + 1.8, z - 0.4, 0.71, 0.18, 0.69);
}

export function landmark(
  s: StageSelection,
  variant: number,
  grain?: T.Texture | null,
) {
  const m = new Model(),
    tile = 0xb85636,
    snow = 0xeaf3ff;
  const rock =
    s.region === "scotland"
      ? 0x666858
      : s.stage === "mountain"
        ? 0x918173
        : 0x69655e;
  const sand = s.stage === "desert";
  // More modest features between the two principal landmarks.
  const small = variant % 3 !== 0;
  if (small && variant !== 2) {
    const cliff = s.stage === "mountain" && !s.region;
    for (let i = 0; i < 9; i++) {
      const h =
        (cliff || s.region === "scotland" ? 10 : sand ? 8 : 4) *
        (1 - 0.079 * i);
      const color = cliff
        ? 0xb29677
        : sand
          ? 0xc46335
          : s.stage === "alpine"
            ? 0xb7c4cf
            : rock;
      const x = Math.sin(i * 1.6) * 4,
        z = Math.cos(i * 1.6) * 3;
      if ((cliff || s.region === "scotland") && i % 2 === 0) {
        // Broken scree skirts obscure the hard intersection with the slope.
        for (let j = 0; j < 4; j++) {
          const a = i * 1.6 + j * 0.31 - 0.5,
            size = 1.1 + 0.35 * j;
          m.part(
            j % 2 ? rock : color,
            x + Math.sin(a) * 2.25,
            -0.22,
            z + Math.cos(a) * 2.25,
            size,
            1.1 * size,
            size * 0.9,
            0.41,
            a,
            0.31 * j,
            stone,
          );
        }
      }
      m.part(color, x, h * 0.19, z, 5, h * 1.53, 4, 0.12, i, 0.17, stone);
      if (i % 2 === 0)
        m.part(
          sand ? 0x99482e : rock,
          x + 0.4,
          h * 0.45,
          z + 0.45,
          5.4,
          h * 0.32,
          4.3,
          0.1,
          i,
          0.21,
          stone,
        );
      if (s.stage === "alpine" || (s.region === "scotland" && i < 3))
        m.part(snow, x, h * 0.79, z, 3.18, h * 0.36, 2.7, 0.12, i, 0.17, stone);
    }
    if(s.region==="scotland" && variant%2){
      // Two ribbons of meltwater over a dark cleft and a broken apron of foam.
      for(let i=0;i<4;i++){
        const y=6.2-i*1.78,z=4.25+i*.46;
        m.part(0x414d4b,0,y-.4,z-.45,1.65,2.6,1.18,-.25);
        m.part(0x9db9bd,0,y,z+.18,.82,1.96,.14,-.25);
        m.part(0xdee8e5,.16*Math.sin(i),y,z+.27,.23,1.93,.07,-.25);
        m.part(0xd1e4e6,0,y-.87,z+.44,1.25,.33,.52,0,i*.12,0,stone);
      }
    }
    // Soft mineral bands and darker seams across adjacent slabs. Bake once
    // into vertex colours so there is no additional material or texture.
    const outcrop = m.mesh("landmark-outcrop");
    const { position, color, normal } = outcrop.geometry.attributes;
    // Project strata across the near-vertical faces. The terrain map repeats
    // 24 times, so scale the UVs here without mutating the shared sampler.
    const uv = grain ? new T.BufferAttribute(new Float32Array(position.count * 2), 2) : null;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const fracture = Math.sin(0.94*x + 0.53*z) + 0.45*Math.sin(z*2.3 - x);
      const strata = Math.sin(y * 3.2 + x * 0.37 - z * 0.23 + fracture);
      const seam = Math.sin(x * 4.12 + y * 0.41 + z * 1.72);
      const shade = 0.54 + 0.34 * T.MathUtils.smoothstep(y, -0.7, 4.7) +
        0.16 * normal.getY(i) + (sand || cliff ? .155 : .105) * strata + 0.056 * seam;
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * (shade + 0.035));
      uv?.setXY(i, (x - z * 0.71) / 150, (y + x * 0.18 + z * 0.24) / 76);
    }
    if (grain && uv) {
      outcrop.geometry.setAttribute("uv", uv);
      outcrop.material.map = grain;
    }
    return outcrop;
  }
  if (!sand) {
    // A deep irregular plinth joins the buildings to the sloping ground.
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        r = 2 + (i % 5);
      m.part(
        rock,
        Math.cos(a) * r,
        -1.3,
        Math.sin(a) * r,
        5,
        4 + Math.cos(i),
        5,
        0.12,
        a,
        0.1,
        stone,
      );
    }
    // Bury the footings in the cut bank. A shallow cap alone left open
    // corners when seen down the hill on the snow and village stages.
    m.part(rock, 0, -2.4, 0, 11.88, 5.75, 9.86);
    m.part(s.stage === "alpine" ? snow : rock, 0, 0.56, 0, 12, 0.32, 10);
    // The apron and garden walls share the village's baked geometry.
    m.part(
      s.stage === "alpine" ? 0xb6bec1 : 0xb59c7d,
      0,
      0.74,
      3.65,
      11.6,
      0.05,
      1.38,
    );
    m.part(0xb59c7d, 0, 0.75, 2.75, 1.55, 0.06, 4.5);
    for (const side of [-1, 1]) {
      m.part(rock, side * 3.37, 0.98, 4.68, 4.8, 0.55, 0.38);
      m.part(
        s.stage === "alpine" ? snow : 0xcac1ab,
        side * 3.37,
        1.28,
        4.68,
        4.9,
        0.13,
        0.46,
      );
      for (let j = 0; j < 4; j++)
        m.part(
          j % 2 ? 0x4a6137 : 0x627844,
          side * 5.55,
          1.12,
          3 - j * 0.91,
          1.04,
          1.27 + 0.37 * Math.sin(j),
          1.3,
          0,
          j,
          0,
          stone,
        );
    }
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4,
        x = Math.cos(a) * 5.9,
        z = Math.sin(a) * 4.95;
      m.part(
        rock,
        x,
        -1.36,
        z,
        2.65,
        3.7,
        2.6,
        0.12,
        a,
        Math.cos(a) * 0.21,
        stone,
      );
    }
  }
  if (small && s.region === "scotland") {
    // Ruined gatehouse, with two broken curtain walls.
    for (let i = 0; i < 12; i++) {
      const h = 1.8 + Math.cos(i * 0.8) + 0.4 * Math.sin(i * 7);
      m.part(0x817c6a, i - 5.5, h / 2 + 0.5, -2, 0.98, h, 1);
      if (i < 6) m.part(0x706c60, -5, h / 2 + 0.5, i - 2, 1, h, 0.98);
    }
    m.part(0x867c69, 3, 3, -1, 4.8, 6, 4.8, 0, 0, 0, turret);
    for (let i = 0; i < 8; i++)
      m.part(
        0x7f7769,
        3 + Math.sin(i * 0.6) * 1.94,
        6.3,
        -1 + Math.cos(i * 0.6) * 1.94,
        1.1,
        0.9 + 0.5 * Math.sin(i),
        0.67,
        0,
        i * 0.6,
      );
    m.part(0x403d33, 3, 3, 1.36, 0.56, 1.8, 0.2);
  } else if (small && !sand) {
    const alpine = s.stage === "alpine",
      med = s.stage === "mountain" && !s.region;
    for (const sign of [-1, 1])
      cottage(
        m,
        sign * 2.8,
        0.73,
        -sign,
        4.7,
        3.2 + sign * 0.6,
        med ? 0xf0c098 : alpine ? 0x982923 : 0x89553a,
        med ? tile : alpine ? snow : 0x393944,
        med ? 0x43634c : snow,
      );
  } else if (s.region === "scotland") {
    const wall = 0x938979;
    m.part(wall, 0, 3, 0, 9, 5.6, 6.7);
    m.part(0x46443d, 0, 6, 0, 8.9, 0.38, 6.7);
    for (let j = -3; j <= 3; j++) {
      m.part(wall, j, 6.38, 3.26, 0.63, 0.86, 0.54);
      if (j % 2) m.part(0x302e2b, j, 4.12, 3.39, 0.32, 1.47, 0.18);
    }
    m.part(0x372823, 0, 1.76, 3.43, 1.76, 2.9, 0.15);
    for (const x of [-4, 4])
      for (const z of [-3, 3]) {
        const h = 6.3 + (x * z < 0 ? 2 : 0) + (variant % 2);
        m.part(wall, x, h / 2, z, 3.4, h, 3.4, 0, 0, 0, turret);
        m.part(0x655c4d, x, h - 0.32, z, 3.9, 0.45, 3.9, 0, 0, 0, turret);
        for (let j = 0; j < 10; j++) {
          const a = j * 0.628;
          m.part(
            wall,
            x + Math.sin(a) * 1.58,
            h + 0.27,
            z + Math.cos(a) * 1.58,
            0.55,
            0.84,
            0.49,
            0,
            a,
          );
          if (j % 2 === 0)
            m.part(
              0x2c2927,
              x + Math.sin(a) * 1.6,
              h - 2,
              z + Math.cos(a) * 1.6,
              0.22,
              1.15,
              0.17,
              0,
              a,
            );
        }
      }
    m.part(0x392d1f, -4, 10.35, 3, 0.07, 4, 0.07);
    m.part(0x1a59a0, -2.8, 11.68, 3, 2.4, 1.4, 0.06);
    for (const d of [-1, 1])
      m.part(snow, -2.8, 11.68, 3.04, 2.71, 0.17, 0.08, 0, 0, d * 0.51);
  } else if (s.region === "japan") {
    for (const x of [-3, 3]) {
      m.part(0xc6401d, x, 3.4, 4, 0.64, 6, 0.64, 0, 0, x * 0.015, turret);
      m.part(0x25262b, x, 1.2, 4, 0.78, 1.4, 0.78, 0, 0, 0, turret);
      m.part(0xffd586, x * 0.68, 4.36, 4, 0.68, 1, 0.68, 0, 0, 0, turret);
    }
    for(const side of [-1,1]){
      for(const y of [3.88,4.86]) m.part(0x342729,side*2.04,y,4,.72,.14,.72);
      for(let j=0;j<4;j++)m.part(0xffc679,side*3.03,1.75,-3.8+j*1.15,.12,1.35,.76);
    }
    m.part(0xb73b19, 0, 5.1, 4, 9, 0.4, 0.44);
    m.part(0xe44419, 0, 6.37, 4, 10, 0.52, 0.7);
    m.part(0x26262c, 0, 6.72, 4, 10.8, 0.26, 0.9);
    m.part(0x292632, 0, 5.74, 4, 0.84, 1.2, 0.32);
    for (let i = 0; i < 3; i++) {
      const w = 6 - i,
        y = i * 2.65 + 0.7;
      m.part(0xb03820, 0, y + 1, -2, w, 2, w);
      for (let j = -2; j <= 2; j++)
        m.part(0xffc679, j * 0.78, y + 1, -2 + w * 0.51, 0.48, 1.4, 0.15);
      m.part(0x252637, 0, y + 2.54, -2, w + 3, 1.75, w + 3, 0, 0, 0, cone);
    }
    m.part(0xe5a847, 0, 9.8, -2, 0.24, 3, 0.24);
  } else if (s.stage === "mountain") {
    for (let i = 0; i < 5; i++)
      cottage(
        m,
        ((i % 3) - 1) * 4.1,
        0.73 + (i < 3 ? 1 : 0),
        i < 3 ? -2.6 : 2.1,
        3.98,
        3.8 + ((i + variant) % 3),
        [0xf3d19c, 0xd78b65, 0xffdca9, 0xd5ac8a, 0xeec49e][i],
        tile,
        0x3a583e,
      );
    for(let j=0;j<9;j++){
      const x=j*1.45-5.8, z=5.3-.042*x*x;
      m.part(j%2?0xc4ab89:0xb8a589,x,.36,z,1.47,1.8,.55,0,x*.08);
      m.part(0xe9d5b3,x,1.31,z,1.47,.18,.68,0,x*.08);
    }
    m.part(0xf3dab3, 4, 4.3, 2.3, 2.6, 8.4, 2.6);
    m.part(0x584235, 4, 7.25, 3.64, 1.25, 1.76, 0.12);
    m.part(0x564238, 5.34, 7.25, 2.3, 0.12, 1.76, 1.25);
    m.part(tile, 4, 9.64, 2.3, 3.35, 2.5, 3.35, 0, 0, 0, cone);
    for (let i = 0; i < 4; i++)
      m.part(0x294332, -6 + i * 3, 2.2, 4.5, 1.3, 5, 1.3, 0, 0, 0, stone);
  } else if (s.region === "namibia") {
    for (let i = 0; i < 3; i++) {
      const x = i * 4 - 4,
        h = 4 + i;
      m.part(0x463125, x, h * 0.5, 1, 0.52, h, 0.55, 0, 0, -0.1, turret);
      for (const d of [-1, 1]) {
        m.part(
          0x4c3627,
          x + d,
          h * 0.85,
          1,
          0.31,
          3.6,
          0.35,
          0,
          0,
          -d * 0.75,
          turret,
        );
        m.part(0x837331, x + d * 2, h + 1, 1, 6, 1.3, 5, 0, 0.7 * i, 0, stone);
      }
    }
    for (let i = 0; i < 7; i++)
      m.part(
        0xb4522c,
        i * 1.8 - 5,
        -1,
        -4,
        6,
        5 + Math.sin(i * 0.8) * 4,
        5,
        0,
        i,
        0.25,
        stone,
      );
  } else if (s.stage === "desert") {
    // Layered sandstone piers, with daylight visible through the span.
    for (const d of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const x = d * (4.7 + 0.32 * Math.sin(i + variant)),
          w = 6 - 0.4 * i;
        m.part(
          i % 2 ? 0xc46a3f : 0xa84626,
          x,
          i * 1.28,
          -0.45,
          w,
          3.1,
          5,
          0,
          i,
          0.09,
          stone,
        );
      }
    for (let i = -4; i <= 4; i++)
      m.part(
        0xd57640,
        i * 1.24,
        9.6 - i * i * 0.092,
        0,
        3.6,
        2.72,
        4.3,
        0.09,
        i,
        -0.17 * i,
        stone,
      );
  } else if (s.stage === "alpine") {
    cottage(m, -2, 0.78, 0, 7, 4.6, 0x932b24, snow, snow);
    cottage(m, 4, 0.8, -1, 3.5, 7.2, 0xa63a30, snow, snow);
    m.part(0x34414c, 4, 10, -1, 4.5, 4.5, 4.5, 0, 0, 0, cone);
    m.part(0xdcdfe5, 4, 7.88, -1, 4.13, 0.25, 4.13);
    m.part(0x303539, 4, 12.64, -1, 0.09, 1.3, 0.09);
    for (const sign of [-1, 1]) {
      m.part(0x632e23, 4 + sign * 1.55, 6, -1, 0.18, 3.75, 3.55);
      for (let j = -1; j <= 1; j++)
        m.part(
          0x231f1d,
          4 + sign * 1.69,
          6.87,
          -1 + j * 0.58,
          0.19,
          1.06,
          0.34,
        );
    }
  } else {
    for(let j=0;j<14;j++)m.part(j%2?0xd5a86b:0xe9c894,1+j%5,1+Math.floor(j/5)*.6,5.29,.51,.06,.51,Math.PI/2,0,0,turret);
    cottage(m, 2, 0.7, -1, 6, 3.35, 0x8e4a30, 0x453931, 0xe9dabe);
    for (const x of [-5, -2])
      for (const z of [-1, 2]) m.part(0x55412d, x, 3.8, z, 0.36, 7, 0.36);
    for (let i = 0; i < 3; i++)
      for (const side of [-1, 1]) {
        m.part(
          0x916744,
          -3.5,
          1.8 + i * 2,
          2,
          0.18,
          3.53,
          0.21,
          0,
          0,
          0.98 * side,
        );
        m.part(0x916744, -2, 1.8 + i * 2, 0.5, 0.18, 3.53, 0.21, 0.98 * side);
      }
    cottage(m, -3.5, 6.8, 0.5, 4.5, 2.2, 0x854128, 0x4f4f4d, 0xf1e0bb);
    for (let j = 0; j < 14; j++)
      m.part(
        0xa97446,
        1 + (j % 5),
        1 + Math.floor(j / 5) * 0.6,
        4,
        0.63,
        0.63,
        2.55,
        Math.PI / 2,
        0,
        0,
        turret,
      );
  }
  const mesh = m.mesh("landmark-" + (s.region ?? s.stage));
  // Bake contact darkening into the single building batch. Night windows
  // use a colour mask rather than adding real-time lights to the course.
  const { position, color } = mesh.geometry.attributes;
  const night = s.timeOfDay === "night" || s.timeOfDay==="sunset";
  const windows = new Set([0xffd586, 0xf6cb74, 0xffc679]);
  const tint = new T.Color();
  const lit = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    tint.fromBufferAttribute(color, i);
    if (night && windows.has(tint.getHex())) {
      lit[i] = 1;
    }
    const light =
      0.6 + 0.4 * T.MathUtils.smoothstep(position.getY(i), -0.5, 4.5);
    tint.multiplyScalar(light);
    color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  if (night && lit.includes(1)) {
    mesh.geometry.setAttribute("lantern", new T.BufferAttribute(lit, 1));
    mesh.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "attribute float lantern; varying float lit;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nlit=lantern;",
        );
      shader.fragmentShader =
        "varying float lit;\n" +
        shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.48,.14)*lit;",
        );
    };
  }
  return mesh;
}

// Follow the raised shoulder in world space. One static mesh per climb allows
// normal frustum culling and keeps roadside details off the racing line.
export function hillsideDetails(
  group: T.Group,
  s: StageSelection,
  points: T.Vector3[],
  height: (x: number, z: number) => number,
  route: RouteIndex,
) {
  const mount = s.stage === "mountain" || s.region==="scotland",
    winter = s.stage === "alpine",
    desert = s.stage === "desert";
  const palette = desert
    ? [0xb75c36, 0xc7824b, 0x934322]
    : winter
      ? [0xd6e1ed, 0xf0f6ff, 0xbfcfda]
      : mount
        ? [0x9a8270, 0x715f54, 0xb1957c]
        : [0x737367, 0x777664, 0x575b50];
  for (let i = 2; i < points.length - 2; i++) {
    const peak = points[i],
      y = height(peak.x, peak.z);
    if (
      y < 3 ||
      y <= height(points[i - 1].x, points[i - 1].z) ||
      y < height(points[i + 1].x, points[i + 1].z)
    )
      continue;
    const m = new Model();
    const forward = points[i + 1].clone().sub(points[i - 1]);
    const side = forward.z > forward.x ? 1 : -1;
    const last = new T.Vector3();
    let length = 0;
    for (
      let j = Math.max(2, i - 28);
      j <= Math.min(i + 28, points.length - 3);
      j++
    ) {
      const center = points[j];
      if (
        height(center.x, center.z) < 1.4 ||
        (length > 0 && center.distanceTo(last) < 1.22)
      )
        continue;
      const tangent = points[j + 1]
        .clone()
        .sub(points[j - 1])
        .normalize();
      const jitter = Math.sin(j * 6.71);
      const offset = side * (extraVerge + 8.25 + jitter * 0.46);
      const x = center.x + tangent.z * offset,
        z = center.z - tangent.x * offset;
      if (route.nearest(x, z).distance < extraVerge + 7.48) continue;
      last.copy(center);
      const level = height(x, z),
        yaw = Math.atan2(tangent.x, tangent.z);
      // Stack split stone against the uphill cut. Keep the drain on
      // the verge, outside the driveable ribbon even on tight hairpins.
      if (mount && !desert) {
        const lateral = side * .94;
        const wx = x - tangent.z*lateral, wz = z + tangent.x*lateral;
        if (route.nearest(wx,wz).distance > extraVerge + 6.65) {
          const base = height(wx,wz);
          const grade = -Math.atan2(height(wx+tangent.x,wz+tangent.z) -
            height(wx-tangent.x,wz-tangent.z),2);
          const lip = .39 + .12*jitter;
          m.part(palette[1],wx,base+lip-.85,wz,.54,1.7,1.86,grade,yaw);
          m.part(palette[2],wx,base+lip,wz,.61,.15,1.84,grade,yaw);
          const dx=wx-tangent.z*side*.51,dz=wz+tangent.x*side*.51;
          const bed=height(dx,dz);
          m.part(s.weather==="rain"?0x394347:0x574c41,dx,bed-.075,dz,.46,.19,1.85,grade,yaw);
          m.part(palette[0],dx-tangent.z*side*.24,bed-.04,dz+tangent.x*side*.24,.13,.23,1.85,grade,yaw);
        }
      }
      const size = winter ? 0.84 : mount ? 1.56 : 1.09;
      m.part(
        palette[j % 3],
        x,
        level - 0.35,
        z,
        1.68,
        size + jitter * 0.38,
        2.45,
        0.22 * jitter,
        yaw,
        side * -0.3,
        stone,
      );
      m.part(
        palette[(j + 1) % 3],
        x + tangent.z * side * 0.8,
        level - 1.1,
        z - tangent.x * side * 0.8,
        2.1,
        size + 0.6,
        2.95,
        0.16,
        yaw,
        0.24 * side,
        stone,
      );
      if (length++ % 4 === 0 && !desert) {
        const dx = center.x + tangent.z * side * (7.1 + extraVerge),
          dz = center.z - tangent.x * side * (7.1 + extraVerge);
        const ground = height(dx, dz);
        if (route.nearest(dx, dz).distance < extraVerge + 6.8) continue;
        const pole = winter ? 1.85 : 1.04;
        m.part(
          winter ? 0xe2451f : 0xd9d6c6,
          dx,
          ground + pole * 0.45,
          dz,
          0.14,
          pole * 1.15,
          0.19,
          0,
          yaw,
        );
        m.part(
          0x2d3237,
          dx,
          ground + pole - 0.18,
          dz,
          0.16,
          0.28,
          0.21,
          0,
          yaw,
        );
        m.part(
          winter ? 0xffffff : 0xffb124,
          dx,
          ground + pole - 0.18,
          dz,
          0.17,
          0.115,
          0.22,
          0,
          yaw,
        );
      }
    }
    if (length) group.add(m.mesh("scree-bank"));
  }
}
