// Original paired 6/8 scores. Both use the same bar clock so the crossfade stays in time.
// Run with Node on macOS. afconvert encodes the stereo master as AAC.
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const dir = mkdtempSync(join(tmpdir(), 'village-score-'));
console.log(dir);
const rate = 44100,
  beat = 0.31,
  bars = 40,
  total = Math.round(rate * bars * beat * 6);
const { sin, PI, exp } = Math;
const theme = [
  [74, 0, 69, 71, 0, 73],
  [74, 0, 0, 78, 76, 74],
  [73, 0, 69, 66, 0, 69],
  [71, 0, 0, 0, 0, 0],
  [67, 0, 71, 74, 0, 76],
  [78, 0, 0, 76, 74, 71],
  [69, 0, 73, 76, 0, 73],
  [74, 0, 0, 0, 0, 0],
  [78, 0, 76, 74, 0, 69],
  [71, 0, 74, 79, 0, 78],
  [76, 0, 0, 73, 0, 69],
  [71, 0, 0, 0, 74, 76],
  [78, 0, 81, 83, 0, 78],
  [79, 0, 0, 76, 0, 74],
  [73, 0, 69, 71, 73, 76],
  [74, 0, 0, 0, 0, 0],
];
const harmony = [
  [50, 57, 62, 66],
  [47, 54, 62, 66],
  [42, 57, 61, 64],
  [43, 55, 59, 62],
  [40, 55, 59, 64],
  [38, 54, 57, 62],
  [45, 52, 57, 61],
  [38, 54, 57, 62],
  [47, 54, 62, 66],
  [43, 55, 59, 62],
  [45, 52, 57, 61],
  [43, 55, 59, 62],
  [47, 54, 62, 66],
  [40, 55, 59, 64],
  [45, 52, 57, 61],
  [38, 54, 57, 62],
];
for (const night of [false, true]) {
  const name = night ? 'lantern-watch' : 'snowbound';
  const channels = [new Float32Array(total), new Float32Array(total)];
  const tune = (n) => (night && [6, 11].includes(n % 12) ? n - 1 : n);
  function voice(start, n, length, volume, pan, kind) {
    const hz = 440 * 2 ** ((tune(n) - 69) / 12),
      off = Math.round(start * beat * rate);
    const attack = { bow: 0.26, pipe: 0.077, bell: 0.006, pluck: 0.012, drum: 0.007 }[kind];
    const sec = length * beat;
    const release = kind === 'bow' ? 0.52 : kind === 'pipe' ? 0.15 : 0.12;
    const left = volume * Math.sqrt(1 - pan),
      right = volume * Math.sqrt(1 + pan);
    for (let j = 0; j < (sec + release) * rate; j++) {
      const t = j / rate,
        k = (off + j) % total;
      const a = 2 * PI * hz * t;
      const env = Math.min(1, t / attack) * Math.min(1, (sec + release - t) / release);
      let s;
      if (kind === 'bow') {
        const x = a + 0.14 * sin(t * 31 + n);
        s =
          (sin(x) +
            0.48 * sin(x * 2) +
            0.26 * sin(x * 3) +
            0.13 * sin(x * 4) +
            0.08 * sin(x * 5) +
            0.72 * sin(x * 1.003) +
            0.55 * sin(x * 0.997)) *
          (0.75 + 0.18 * sin(3 * t + n));
      } else if (kind === 'bell')
        s =
          (sin(a) + 0.36 * sin(a * 2.006) + 0.21 * sin(a * 3.92) * exp(-5 * t) + 0.12 * sin(a * 5.44)) *
          exp(-3 * t);
      else if (kind === 'pipe') {
        const x = a + 0.13 * sin(t * 31) * Math.min(1, t * 3);
        s = (sin(x) + 0.24 * sin(x * 3) + 0.09 * sin(x * 2)) * (0.88 + 0.09 * sin(9 * t));
      } else if (kind === 'drum') s = sin(a + 5 * (1 - exp(-35 * t))) * exp(-12 * t);
      else s = (sin(a) + 0.48 * sin(2 * a) + 0.19 * sin(3 * a) + 0.12 * sin(4 * a)) * exp(-6 * t);
      channels[0][k] += s * env * left;
      channels[1][k] += s * env * right;
    }
  }
  for (let bar = 0; bar < bars; bar++) {
    const b = bar * 6,
      index = (bar + (bar >= 16 && bar < 32 ? 8 : 0)) % 16;
    const chord = harmony[index],
      flourish = bar >= 16 && bar < 32;
    chord.forEach((note, i) =>
      voice(b + 0.035 * i, note, 5.85, i === 0 ? 0.118 : 0.057, [-0.1, -0.63, 0.5, 0.27][i], 'bow'),
    );
    for (let j = 0; j < 6; j++) {
      const t = b + j + 0.016 * sin(b + j);
      if (night || j % 3 !== 2 || flourish)
        voice(
          t,
          chord[[0, 2, 3, 1, 3, 2][j]] + (j % 3 === 0 ? 0 : 12),
          1.65,
          j % 3 === 0 ? 0.24 : 0.087,
          j % 2 ? 0.4 : -0.4,
          'pluck',
        );
      if (night && j % 3 === 0) voice(t, 35, 1.5, j === 0 ? 0.26 : 0.13, 0, 'drum');
      const n = theme[index][j];
      if (!n) continue;
      let len = 1;
      while (len + j < 6 && !theme[index][j + len]) len++;
      if (bar < 32 || bar >= 36) voice(t, n - (night ? 12 : 0), len * 0.92, 0.127, 0.16, 'pipe');
      if (!night || flourish || j === 0)
        voice(t + 0.04, n + (flourish || bar < 8 ? 12 : 0), 4, j === 0 ? 0.115 : 0.079, -0.26, 'bell');
      if (flourish && j === 0) voice(t, chord[2] + 12, 4.8, 0.042, -0.4, 'bow');
    }
    if (bar % 4 === 3) chord.slice(1).forEach((v, i) => voice(b + 3.85 + i * 0.59, v + 12, 4, 0.074, 0.6, 'bell'));
  }
  // Wrap room reflections through the loop point.
  const dry = channels.map((c) => c.slice());
  for (let c = 0; c < 2; c++)
    for (const [delay, gain] of [
      [0.073, 0.16],
      [0.138, 0.135],
      [0.29, 0.12],
      [0.465, 0.11],
      [0.622, 0.075],
      [0.921, 0.045],
      [1.33, 0.025],
    ]) {
      const d = Math.round((delay + c * 0.009) * rate);
      for (let j = 0; j < total; j++) channels[c][j] += gain * dry[1 - c][(j + total - d) % total];
    }
  const wav = Buffer.alloc(44 + total * 4);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(4 * rate, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(total * 4, 40);
  let energy = 0,
    peak = 0;
  for (let j = 0; j < total; j++)
    for (let c = 0; c < 2; c++) {
      const s = 0.79 * Math.tanh(0.99 * channels[c][j]);
      peak = Math.max(peak, Math.abs(s));
      energy += s * s;
      wav.writeInt16LE(Math.round(s * 32767), 44 + 4 * j + 2 * c);
    }
  console.log(name, peak, Math.sqrt(energy / (total * 2)));
  const path = join(dir, name + '.wav');
  writeFileSync(path, wav);
  execFileSync('afconvert', [
    '-f',
    'm4af',
    '-d',
    'aac',
    '-b',
    '128000',
    path,
    'public/hallowseve26/audio/' + name + '.m4a',
  ]);
}
