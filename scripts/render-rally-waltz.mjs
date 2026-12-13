// "Service Park", an original 32-bar waltz in D. Render offline with Node
// and macOS AudioToolbox so playback only needs a single looping source.
import { writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
const rate = 32000,
  beat = 60 / 112,
  length = Math.round(32 * 3 * beat * rate);
const dry = new Float32Array(length);
let seed = 125;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const tau = 2 * Math.PI;
function note(voice, midi, start, beats, gain) {
  if (!midi) return;
  const f = 440 * 2 ** ((midi - 69) / 12),
    phase = rand() * tau;
  const bowed = voice === "bow",
    bass = voice === "pluck";
  const held = beats * beat,
    tail = bowed ? 0.35 : bass ? 0.16 : 0.34;
  const begin = Math.round((start * beat + 0.012 * rand()) * rate);
  const level = gain * (0.91 + 0.13 * rand());
  for (let i = 0; i < (held + tail) * rate; i++) {
    const t = i / rate;
    const release = Math.max(0, 1 - Math.max(0, t - held) / tail);
    const a = tau * f * t;
    let v;
    if (bowed) {
      const b = a + 0.24 * Math.sin(t * 31 + phase) * Math.min(1, t * 3);
      const env =
        Math.min(1, t / 0.25) * (0.88 + 0.09 * Math.sin(t * 4.7 + phase));
      v =
        env *
        (Math.sin(b) +
          0.4 * Math.sin(b * 2.003) +
          0.26 * Math.sin(b * 3) +
          0.15 * Math.sin(b * 4.004) +
          0.33 * Math.sin(a * 1.003 + phase));
    } else if (bass) {
      v =
        Math.min(1, t * 160) *
        Math.exp(-5.6 * t) *
        (Math.sin(a) +
          0.65 * Math.sin(a * 2.001) +
          0.28 * Math.sin(a * 3.002) +
          0.22 * Math.sin(a * 4) * Math.exp(-12 * t));
    } else {
      // Three slightly detuned strings, stretched partials and a short hammer attack.
      const env = Math.min(1, t * 170) * Math.exp(-(1.25 + f * 0.00082) * t);
      v =
        env *
        (0.65 * Math.sin(a) +
          0.23 * Math.sin(a * 1.0017) +
          0.2 * Math.sin(a * 0.9986) +
          0.38 * Math.sin(2.0007 * a) * Math.exp(-1.6 * t) +
          0.21 * Math.sin(3.002 * a) * Math.exp(-2 * t) +
          0.19 * Math.sin(4.005 * a) * Math.exp(-2.8 * t) +
          0.11 * Math.sin(5.011 * a) * Math.exp(-4.2 * t) +
          0.11 * Math.sin(6.012 * a) * Math.exp(-10 * t) +
          0.04 * (rand() - 0.5) * Math.exp(-80 * t));
    }
    dry[(begin + i) % length] += level * v * release * release;
  }
}
// Each row contains bass, right hand harmony, then six eighths.
// Negative values sustain the preceding note. Zero is a rest.
const bars = [
  [38, 57, 62, 66, 69, -1, 66, 64, 62, 64],
  [37, 57, 61, 64, 66, 64, 61, -1, 57, 61],
  [35, 54, 59, 62, 62, -1, 66, 69, 71, 73],
  [33, 55, 61, 64, 76, -1, -1, 73, 69, 67],
  [31, 55, 59, 62, 66, 67, 71, -1, 69, 67],
  [30, 54, 57, 62, 66, -1, 62, 64, 66, 69],
  [28, 52, 55, 59, 67, -1, 64, -1, 62, 59],
  [33, 55, 61, 64, 61, -1, -1, 0, 64, 67],
  [38, 57, 62, 66, 69, -1, 66, 64, 62, 64],
  [37, 57, 61, 64, 66, 64, 61, -1, 57, 61],
  [35, 54, 59, 62, 62, 66, 69, 71, 73, 74],
  [30, 54, 58, 61, 78, -1, 76, 73, 70, 66],
  [35, 54, 59, 62, 71, -1, 74, -1, 73, 71],
  [31, 55, 59, 62, 69, 67, 66, -1, 64, 62],
  [33, 55, 61, 64, 64, 66, 67, 64, 61, 57],
  [38, 54, 57, 62, 62, -1, -1, 0, 66, 69],
  [31, 55, 59, 62, 71, -1, 74, 71, 67, 66],
  [30, 54, 57, 62, 69, -1, 74, 69, 66, 64],
  [28, 52, 55, 59, 67, -1, 71, 67, 64, 62],
  [33, 55, 61, 64, 61, -1, 64, 67, 69, 73],
  [38, 57, 62, 66, 74, -1, -1, 73, 71, 69],
  [35, 54, 59, 62, 71, 69, 66, -1, 62, 59],
  [40, 56, 59, 62, 64, -1, 68, 71, 74, 76],
  [33, 57, 61, 64, 73, -1, -1, 0, 64, 67],
  [38, 57, 62, 66, 69, -1, 66, 64, 62, 64],
  [37, 57, 61, 64, 66, 64, 61, -1, 57, 61],
  [35, 54, 59, 62, 62, -1, 66, 69, 71, 74],
  [33, 57, 61, 64, 76, -1, 73, 69, 67, 64],
  [31, 55, 59, 62, 62, 67, 71, -1, 69, 67],
  [30, 54, 57, 62, 66, -1, 69, 66, 62, 59],
  [33, 55, 61, 64, 64, 66, 67, 64, 61, 57],
  [38, 54, 57, 62, 62, -1, -1, -1, 0, 64],
];
bars.forEach(([bass, a, b, c, ...tune], i) => {
  const at = i * 3;
  const dynamics = 0.89 + 0.11 * Math.sin(i * 0.76) + 0.09 * Math.sin(i * 0.3);
  note("pluck", bass, at, 1.22, 0.43 * dynamics);
  note("piano", bass + 12, at, 1.15, 0.19 * dynamics);
  if (i >= 16 && i < 23) {
    [a, b, c, b, a].forEach((pitch, j) =>
      note("piano", pitch, at + 0.5 + j * 0.5, 0.76, 0.175 - 0.01 * j),
    );
  } else if (i % 8 !== 7) {
    for (const k of [1, 2]) {
      note("piano", a, at + k - 0.024, 0.48, k === 1 ? 0.19 : 0.14);
      note("piano", b, at + k, 0.52, 0.186);
      note("piano", c, at + k + 0.017, 0.5, 0.115);
    }
  } else note("piano", c, at + 1, 1, 0.18);
  if (i % 16 >= 4 || i >= 16) {
    note("bow", b - 12, at, 2.98, 0.137 * dynamics);
    note("bow", a, at + 0.018, 2.9, 0.093 * dynamics);
  }
  for (let j = 0; j < 6; j++) {
    if (tune[j] <= 0) continue;
    let n = 1;
    while (tune[j + n] === -1) n++;
    note(
      "piano",
      tune[j],
      at + j * 0.5 + (j % 2 ? 0.013 : 0),
      n * 0.47,
      (j === 0 ? 0.62 : j % 2 ? 0.41 : 0.49) * dynamics,
    );
  }
});
// Circular room tail avoids a dry seam when the transport wraps.
const mix = dry.slice();
for (let tap = 0; tap < 68; tap++) {
  const delay = 0.021 + rand() ** 1.5 * 1.43,
    offset = Math.round(delay * rate);
  const weight = (rand() - 0.5) * 0.26 * Math.exp(-2.6 * delay);
  let prev = 0;
  for (let j = 0; j < length; j++) {
    prev += 0.47 * (dry[j] - prev);
    mix[(j + offset) % length] += prev * weight;
  }
}
const wav = Buffer.alloc(44 + length * 2);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(length * 2, 40);
let peak = 0,
  rms = 0;
for (const v of mix) peak = Math.max(peak, Math.abs(v));
for (let i = 0; i < length; i++) {
  const v = (0.88 * mix[i]) / peak;
  wav.writeInt16LE(Math.round(v * 32767), 44 + 2 * i);
  rms += v * v;
}
const path = join(mkdtempSync(join(tmpdir(), "service-park-")), "score.wav");
writeFileSync(path, wav);
console.log(path, Math.sqrt(rms / length));
execFileSync("/usr/bin/afconvert", [
  "-f",
  "m4af",
  "-d",
  "aac",
  "-b",
  "64000",
  path,
  "public/rally-v2/service-park.m4a",
]);
