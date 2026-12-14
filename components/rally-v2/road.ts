import type { Vector3 } from "three";
import { courseScale, type StageSelection } from "../rally/stages";
import { valueNoise } from "./noise";

export const surfaces = {
  forest: [
    [151, 117, 83],
    [106, 85, 54],
  ],
  desert: [
    [207, 124, 73],
    [166, 81, 43],
  ],
  mountain: [
    [61, 62, 67],
    [125, 94, 74],
  ],
  alpine: [
    [166, 191, 218],
    [222, 234, 246],
  ],
};
type Ground = keyof typeof surfaces;
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Signed deflection over a car-sized section. Look ahead and behind the bend
// to widen entry and exit, then relax the line across adjacent corners.
export function racingLine(points: Vector3[]) {
  const end = points.length - 1;
  const step =
    points.slice(1).reduce((s, p, i) => s + p.distanceTo(points[i]), 0) / end;
  const span = Math.max(1, Math.round(6 / step));
  const turn = points.map((p, i) => {
    const a = points[Math.max(0, i - span)],
      b = points[Math.min(end, i + span)];
    const dx = b.x - a.x,
      dz = b.z - a.z;
    return Math.tanh(
      (((a.x + b.x - 2 * p.x) * dz - (a.z + b.z - 2 * p.z) * dx) /
        Math.max(1, Math.hypot(dx, dz))) *
        0.46,
    );
  });
  const at = (i: number) => turn[Math.max(0, Math.min(end, i))];
  const line = turn.map(
    (v, i) =>
      Math.tanh(1.45 * v - 0.86 * at(i + 2 * span) - 0.86 * at(i - 2 * span)) *
      2.95,
  );
  for (let n = 0; n < 2; n++) {
    const old = line.slice();
    for (let i = 1; i < end; i++) {
      let sum = 0;
      for (let j = -span; j <= span; j++)
        sum += old[Math.max(0, Math.min(end, i + j))];
      line[i] = sum / (2 * span + 1);
    }
  }
  return line.map((x, i) => x * smooth(Math.min(i, end - i) / span));
}

function stations(points: Vector3[]) {
  return points.map((p, i) => {
    const a = points[Math.max(i - 2, 0)],
      b = points[Math.min(points.length - 1, i + 2)];
    const step = Math.max(0.0001, a.distanceTo(b));
    return { x: p.x, z: p.z, nx: (b.z - a.z) / step, nz: (a.x - b.x) / step };
  });
}

// Round the actual wheel path in world space. A small radius bend can make
// parallel offsets double back on themselves, even if the offset is smooth.
function wheelPath(points: Vector3[], line: number[]) {
  const guide = stations(points).map(({ x, z, nx, nz }, i) =>
    points[i].clone().set(x + nx * line[i], 0, z + nz * line[i]),
  );
  const end = points.length - 1;
  for (let pass = 0; pass < 3; pass++) {
    const last = guide.map((p) => p.clone());
    for (let i = 1; i < end; i++) {
      const span = Math.min(i, 4, end - i);
      guide[i].set(0, 0, 0);
      for (let j = -span; j <= span; j++) guide[i].add(last[i + j]);
      guide[i]
        .multiplyScalar(1 / (2 * span + 1))
        .sub(points[i])
        .clampLength(0, 2.92)
        .add(points[i]);
    }
  }
  return guide;
}

// The road and the worn line follow independent curves. Take the union at
// overlapping hairpins, without folding a ribbon back over itself.
function distanceField(
  points: Vector3[],
  size: number,
  reach: number,
  extent: number,
) {
  const scaledX = size / (170 * extent),
    scaledZ = size / (160 * extent),
    end = points.length - 1;
  const d2 = new Float32Array(size * size).fill(reach * reach);
  for (let i = 0; i < end; i += 2) {
    const j = Math.min(i + 2, end),
      a = points[i],
      b = points[j];
    const dx = b.x - a.x,
      dz = b.z - a.z,
      inv = 1 / Math.max(0.000001, dx * dx + dz * dz);
    const l = Math.max(
        0,
        Math.floor((Math.min(a.x, b.x) + 85 * extent - reach) * scaledX),
      ),
      r = Math.min(
        size,
        Math.ceil((Math.max(a.x, b.x) + 85 * extent + reach) * scaledX),
      ),
      top = Math.max(
        0,
        Math.floor((Math.min(a.z, b.z) + 80 * extent - reach) * scaledZ),
      ),
      bottom = Math.min(
        size,
        Math.ceil((Math.max(a.z, b.z) + 80 * extent + reach) * scaledZ),
      );
    for (let y = top; y < bottom; y++) {
      const z = (y + 0.5) / scaledZ - 80 * extent - a.z;
      for (let x = l; x < r; x++) {
        const u = (x + 0.5) / scaledX - 85 * extent - a.x,
          k = y * size + x;
        const t = Math.min(1, Math.max(0, (u * dx + z * dz) * inv));
        const d = (u - dx * t) ** 2 + (z - dz * t) ** 2;
        if (d >= d2[k]) continue;
        d2[k] = d;
      }
    }
  }
  return d2;
}

export function roadPixels(
  points: Vector3[],
  stage: Ground,
  rain: boolean,
  size = 1024,
  extent = 1,
  snowfall = false,
) {
  const line = racingLine(points),
    guide = wheelPath(points, line);
  const d2 = distanceField(points, size, 8.6, extent),
    wear = distanceField(guide, size, 3.6, extent);
  const [base, shoulder] = surfaces[stage],
    snow = snowfall || stage === "alpine",
    tar = stage === "mountain";
  const noise = valueNoise(731);
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let k = 0; k < d2.length; k++) {
    if (d2[k] >= 8.6 * 8.6 - 0.01) continue;
    const x = k % size,
      z = Math.floor(k / size);
    const broad = noise(x * 0.032, z * 0.032),
      bed = noise(x * 0.107, z * 0.107),
      chip = noise(x * 0.42, z * 0.42),
      grit = noise(x, z);
    const breakup = 0.65 * broad + 0.47 * bed + 0.33 * chip + 0.22 * grit;
    const dist = Math.sqrt(d2[k]),
      edge = dist + breakup * (tar ? 0.66 : 1);
    const alpha =
      1 - smooth((edge - (tar ? 4.81 : 3.93)) / (tar ? 1.97 : 3.45));
    if (!alpha) continue;
    const bank = smooth((edge - (tar ? 4.6 : 3.4)) / (tar ? 1.52 : 2.88));
    const lateral = Math.sqrt(wear[k]);
    // Rolling contact polishes the bed. Loose aggregate accumulates just
    // outside the two ruts. Individual passes vary with camber and moisture.
    const tyre = Math.abs(Math.abs(lateral + 0.08 * bed + 0.045 * chip) - 0.96);
    const rut =
      (1 - smooth(tyre / 1.02)) *
      (0.53 + 0.37 * broad + 0.26 * chip + 0.19 * bed);
    const clean = 1 - smooth((Math.abs(lateral) - 1.38) / 1.45);
    const loose = 1 - smooth(Math.abs(tyre - 0.72) / 0.32);
    const texture = broad * 12 + bed * 10 + chip * 10 + grit * (6 + bank * 14);
    const dry =
      texture * (tar ? 0.7 : 1) +
      loose * (tar ? 1.4 : 4) -
      rut * (snow ? 23 : tar ? 8 : 15) +
      clean * (tar ? -4 : 4);
    const moisture = rain
      ? 13 +
        smooth(
          (broad * 0.58 + bed * 0.67 + chip * 0.35 + 0.26 * clean - 0.15) * 2.1,
        ) *
          24
      : 0;
    // Pack the racing line down into darker ice. Accumulate deeper drifts
    // beyond the tyres, leaving patches of the original surface exposed.
    const cover = snowfall
      ? smooth(
          0.93 +
            0.17 * broad +
            0.12 * bed +
            0.12 * bank -
            0.22 * clean -
            0.21 * rut,
        )
      : 0;
    for (let c = 0; c < 3; c++) {
      const value = base[c] + (shoulder[c] - base[c]) * bank;
      const ice = surfaces.alpine[1][c] - clean * 23 + 4 * chip;
      pixels[k * 4 + c] =
        value + (ice - value) * cover + dry - moisture * (1 - c * 0.17);
    }
    pixels[k * 4 + 3] = alpha * 255;
  }
  return { pixels, line, guide };
}

export function seasonalRoad(
  p: CanvasRenderingContext2D,
  points: Vector3[],
  selection: StageSelection,
  stage: Ground,
) {
  const size = 1024,
    extent = courseScale(selection);
  const { pixels, line, guide } = roadPixels(
    points,
    stage,
    selection.weather === "rain",
    size,
    extent,
    selection.weather === "snow",
  );
  if (selection.weather === "snow") stage = "alpine";
  const temp = document.createElement("canvas");
  temp.width = temp.height = size;
  const ctx = temp.getContext("2d")!;
  const image = ctx.createImageData(size, size);
  image.data.set(pixels);
  ctx.putImageData(image, 0, 0);
  p.save();
  p.globalCompositeOperation = "source-over";
  p.globalAlpha = 1;
  p.drawImage(temp, -85 * extent, -80 * extent, 170 * extent, 160 * extent);
  temp.width = temp.height = 0;
  let seed = 191;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const end = points.length - 1,
    noise = valueNoise(37);
  const path = stations(points),
    worn = stations(guide);
  p.globalCompositeOperation = "source-atop";
  p.lineCap = p.lineJoin = "round";
  // Shorter overlapping passes break up the ruts, especially under braking.
  for (let run = 0; run < 9; run++) {
    const centre = (random() - 0.5) * 1.12,
      width = 0.85 + random() * 0.21;
    for (const side of [-1, 1]) {
      for (let i = 0; i < end;) {
        const stop = Math.min(end, i + 12 + Math.floor(random() * 54));
        p.strokeStyle =
          stage === "alpine"
            ? "#435774"
            : stage === "mountain"
              ? "#130f16"
              : "#532711";
        const arc = worn[Math.max(0, i - 6)],
          exit = worn[Math.min(end, stop + 5)];
        const turn = 1 - Math.min(1, arc.nx * exit.nx + arc.nz * exit.nz);
        p.globalAlpha =
          (0.016 + random() * 0.073) *
          (0.54 + turn) *
          (stage === "mountain" ? 0.76 : 1);
        p.lineWidth = 0.069 + random() * 0.19;
        p.beginPath();
        for (let j = i; j <= stop; j++) {
          const a = worn[j];
          const d =
            centre +
            side * width +
            0.31 * noise(j * 0.044, run) +
            0.035 * noise(j * 0.34, run);
          p.lineTo(a.x + a.nx * d, a.z + a.nz * d);
        }
        p.stroke();
        i = stop + Math.floor(random() * 22);
      }
    }
  }
  if (stage === "mountain") {
    // Faded repairs, torn aggregate and meandering hairline fractures.
    for (let i = 7; i < end; i += 12 + Math.floor(random() * 14)) {
      const a = path[i],
        offset = (random() - 0.5) * 8;
      let x = a.x + a.nx * offset,
        z = a.z + a.nz * offset;
      p.globalAlpha = 0.17;
      p.fillStyle = "#131518";
      p.save();
      p.translate(x, z);
      p.rotate(-Math.atan2(a.nz, -a.nx));
      if (random() < 0.48)
        p.fillRect(-0.82, -1, 1.41 + random(), 1.8 + random() * 1.7);
      p.restore();
      p.beginPath();
      p.moveTo(x, z);
      const sign = offset > 0 ? -1 : 1;
      for (let j = 0; j < 16; j++) {
        x += sign * a.nx * 0.21 + (random() - 0.5) * 0.4;
        z += sign * a.nz * 0.21 + (random() - 0.5) * 0.37;
        p.lineTo(x, z);
      }
      p.strokeStyle = "#15110e";
      p.lineWidth = 0.08;
      p.globalAlpha = 0.39;
      p.stroke();
    }
  }
  const palette =
    stage === "alpine"
      ? ["#fafcff", "#7792af", "#c0e2ff"]
      : stage === "desert"
        ? ["#7e3923", "#e69b60", "#ffe3b8"]
        : stage === "mountain"
          ? ["#d3952f", "#b94715", "#ffc956"]
          : ["#453323", "#8c6741", "#efe6c9"];
  // Group shingle and leaves in pockets, leaving the worn paths relatively clear.
  for (let cluster = 0; cluster < 1800; cluster++) {
    const index = Math.floor(random() * end),
      side = random() < 0.5 ? -1 : 1;
    const margin =
      side * (random() < 0.82 ? 4.1 + 2.62 * random() : 4 * random());
    const count = 3 + random() * 16;
    for (let j = 0; j < count; j++) {
      const i = Math.min(end, index + Math.floor(random() * 4)),
        a = path[i],
        d = margin + random() * 1.1 - 0.55;
      const h = Math.abs(d - line[i]);
      if (h < 1.7 && random() < 0.86) continue;
      const x = a.x + a.nx * d - a.nz * random() * 0.6,
        z = a.z + a.nz * d + a.nx * random() * 0.6;
      const r = 0.036 + random() ** 3 * (stage === "mountain" ? 0.31 : 0.2);
      p.globalAlpha =
        (stage === "mountain" ? 0.88 : 0.68) * (0.36 + 0.64 * random());
      p.fillStyle = palette[Math.floor(random() * 3)];
      p.fillRect(x, z, r, r * 0.74);
      if (r > 0.15) {
        p.fillStyle = "#362412";
        p.globalAlpha = 0.32;
        p.fillRect(x, z + r * 0.74, r, 0.066);
      }
    }
  }
  p.restore();
}
