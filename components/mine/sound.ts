import type { Sound } from '@/lib/mine/simulation';

type Cue = 'quiet' | 'lift' | 'dig' | 'chase';
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
// Eight bars in D minor. The lift and chase share a motif, with different
// voicings, rests and percussion so the change of pace is audible.
const chords = [
  [38, 53, 57, 64],
  [34, 53, 57, 62],
  [41, 53, 60, 64],
  [36, 55, 58, 62],
  [38, 53, 57, 65],
  [31, 53, 58, 62],
  [34, 53, 60, 65],
  [33, 52, 55, 61],
];
const tune = [
  [74, 0, 81, 0, 77, 0, 76, 0],
  [0, 0, 74, 0, 69, 0, 0, 0],
  [72, 0, 77, 79, 81, 0, 0, 0],
  [79, 0, 76, 0, 0, 0, 72, 0],
  [74, 0, 81, 0, 84, 0, 81, 0],
  [82, 0, 0, 0, 79, 0, 77, 0],
  [0, 74, 77, 0, 81, 0, 77, 0],
  [76, 0, 0, 73, 0, 0, 69, 0],
];

export class MineAudio {
  ctx?: BaseAudioContext;
  master?: GainNode;
  music?: GainNode;
  effects?: GainNode;
  noise?: AudioBuffer;
  echo?: GainNode;
  private cue: Cue = 'quiet';
  private depth = 0;
  private step = 0;
  private next = 0;
  private foot = 1;
  private loudness = 0;
  private bed = 0;
  open() {
    if (!window.AudioContext) return;
    if (!this.ctx) this.init(new AudioContext());
    if (this.ctx instanceof AudioContext && this.ctx.state !== 'running')
      void this.ctx.resume().catch(() => {});
  }
  init(a: BaseAudioContext) {
    this.ctx = a;
    const master = (this.master = a.createGain()),
      music = (this.music = a.createGain()),
      effects = (this.effects = a.createGain());
    const limiter = a.createDynamicsCompressor();
    limiter.threshold.value = -11;
    limiter.ratio.value = 5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    master.connect(limiter).connect(a.destination);
    effects.connect(master);
    music.connect(master);
    // Filtered, receding cave reflections shared by instruments and impacts.
    const echo = (this.echo = a.createGain()),
      delay = a.createDelay(),
      filter = a.createBiquadFilter(),
      feedback = a.createGain();
    delay.delayTime.value = 0.237;
    filter.frequency.value = 2100;
    feedback.gain.value = 0.26;
    echo.gain.value = 0.19;
    music.connect(echo);
    effects.connect(echo);
    echo.connect(delay).connect(filter).connect(master);
    filter.connect(feedback).connect(delay);
    this.noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const wave = this.noise.getChannelData(0);
    for (let j = 0; j < wave.length; j++) wave[j] = Math.random() * 2 - 1;
    this.mix(this.loudness, this.bed);
  }
  mix(volume: number, music: number) {
    this.loudness = volume;
    this.bed = music;
    const a = this.ctx;
    if (!a) return;
    this.master!.gain.setTargetAtTime(volume * 0.008, a.currentTime, 0.018);
    this.music!.gain.setTargetAtTime(this.cue === 'quiet' ? 0 : music * 0.007, a.currentTime, 0.05);
  }
  score(cue: Cue, depth: number) {
    const a = this.ctx;
    if (!a || (cue === this.cue && depth === this.depth)) return;
    this.cue = cue;
    this.depth = depth;
    this.next = a.currentTime + 0.035;
    this.step = 0;
    const gain = this.music!.gain;
    gain.cancelScheduledValues(a.currentTime);
    gain.setTargetAtTime(cue === 'quiet' ? 0 : this.bed * 0.007, a.currentTime, 0.06);
  }
  // Audio-clock lookahead keeps the rhythm independent of dropped video frames.
  schedule(until?: number) {
    const a = this.ctx;
    if (!a || this.cue === 'quiet' || a.state === 'closed') return;
    const rush = this.cue === 'chase',
      lift = this.cue === 'lift';
    const beat = 30 / (rush ? 146 + this.depth * 6 : lift ? 92 : 86 + this.depth * 4);
    if (this.next < a.currentTime - 0.18) this.next = a.currentTime + 0.02;
    while (this.next < (until ?? a.currentTime + 0.15)) {
      const n = this.step++,
        bar = Math.floor(n / 8) % 8,
        k = n % 8;
      const time = this.next + (k % 2 === 1 && !rush ? 0.024 : 0);
      this.next += beat;
      if (!this.bed || !this.loudness) continue;
      const chord = chords[bar],
        shift = lift ? 0 : [0, 5, -2][this.depth];
      const note = (
        midi: number,
        amp: number,
        duration: number,
        pan = 0,
        wave: OscillatorType = 'sine',
        attack = 0.009,
        detune = 0,
      ) => {
        const hz = pitch(midi + shift) + detune;
        this.voice(this.music!, time, hz, hz, duration, amp, pan, wave, attack);
      };
      if (k === 0) {
        for (const [j, tone] of chord.slice(1).entries()) {
          note(tone, 0.048, beat * 10, (j - 1) * 0.52, 'triangle', beat * 1.65);
          note(tone, 0.04, beat * 11, (1 - j) * 0.52, 'sine', beat * 2, 0.46);
        }
      }
      if (rush || k === 0 || k === 4 || k === 7) {
        const bass = chord[0] + (k === 7 ? 7 : k === 4 ? 12 : 0);
        note(bass, k % 2 ? 0.081 : 0.185, beat * (rush ? 1.9 : 4.6), 0, 'triangle', 0.027);
        note(bass - 12, 0.085, beat * 3);
      }
      const lead = tune[bar][k];
      if (lead && (lift || rush || bar % 2 === 0 || k >= 4)) {
        const bell = lead + (this.depth === 2 ? -12 : 0);
        note(bell, 0.115, beat * 4.5, -0.18);
        note(bell + 12, 0.042, beat * 0.86, 0.24, 'sine', 0.004, 1.7);
        note(bell + 19, 0.021, beat * 1.9, 0.35);
      }
      if (rush || (this.depth === 1 && k % 2 === 1)) {
        note(chord[1 + ((n * 2) % 3)] + 12, 0.059, beat * 1.2, k % 2 ? 0.43 : -0.43, 'triangle');
      }
      if (k === 0 || k === 4 || (rush && (k === 3 || k === 6))) {
        this.voice(this.music!, time, 128, 42, 0.285, rush ? 0.37 : 0.17, 0);
        this.voice(this.music!, time, 870, 0, 0.11, 0.09, -0.19, 'noise');
      }
      if (k === 2 || k === 6) {
        this.voice(this.music!, time, 231, 136, 0.17, rush ? 0.15 : 0.076, 0.21);
        this.voice(this.music!, time, 2300, 0, 0.19, rush ? 0.15 : 0.058, 0.29, 'noise');
      }
      if (rush || k === 5 || k === 7)
        this.voice(
          this.music!,
          time,
          7200,
          0,
          0.076,
          k % 2 ? 0.043 : 0.025,
          k % 2 ? -0.44 : 0.44,
          'noise',
        );
    }
  }
  private voice(
    out: GainNode,
    when: number,
    hz: number,
    end: number,
    len: number,
    amp: number,
    pan: number,
    kind: OscillatorType | 'noise' = 'sine',
    attack = 0.005,
  ) {
    const a = this.ctx!,
      env = a.createGain(),
      p = a.createStereoPanner();
    p.pan.value = pan;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(amp, when + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, when + len);
    env.connect(p).connect(out);
    if (kind === 'noise') {
      const src = a.createBufferSource(),
        f = a.createBiquadFilter();
      src.buffer = this.noise!;
      src.loop = true;
      f.type = 'bandpass';
      f.Q.value = 0.74;
      f.frequency.setValueAtTime(hz, when);
      f.frequency.exponentialRampToValueAtTime(hz * 0.36, when + len);
      src.connect(f).connect(env);
      src.start(when, Math.random() * 0.7);
      src.stop(when + len);
    } else {
      const o = a.createOscillator();
      o.type = kind;
      o.frequency.setValueAtTime(hz, when);
      if (end !== hz) o.frequency.exponentialRampToValueAtTime(end, when + len);
      o.connect(env);
      o.start(when);
      o.stop(when + len);
    }
  }
  play(type: Sound, gentle: boolean, depth: number, kind = 0) {
    const a = this.ctx,
      out = this.effects;
    if (!a || !out || !this.loudness) return;
    const time = a.currentTime,
      detune = 0.95 + Math.random() * 0.1;
    const tone = (
      hz: number,
      end: number,
      len: number,
      amp: number,
      delay = 0,
      pan = 0,
      wave: OscillatorType = 'sine',
    ) => this.voice(out, time + delay, hz, end, len, amp, pan, wave);
    const grit = (hz: number, len: number, amp: number, delay = 0, pan = 0, attack = 0.004) =>
      this.voice(out, time + delay, hz * detune, 0, len, amp, pan, 'noise', attack);
    switch (type) {
      case 'step':
        this.foot *= -1;
        grit([440, 760, 320][depth], 0.17, 0.29, 0, this.foot * 0.32);
        grit(2850, 0.096, 0.071, 0.033, this.foot * 0.35);
        tone(91 * detune, 51, 0.13, 0.079);
        break;
      case 'land':
      case 'fall':
        grit(305, 0.41, 0.44);
        grit(1480, 0.32, 0.14, 0.046);
        tone(113, 37, 0.32, 0.19);
        if (type === 'fall') tone(360, 63, 0.84, 0.101, 0, 0.25, 'triangle');
        break;
      case 'crumble':
        tone(124, 34, 0.48, 0.28);
        grit(350, 0.62, 0.48);
        for (let j = 0; j < 8; j++)
          grit(1870 - j * 172, 0.17, 0.21, j * 0.046, Math.sin(j * 3.7) * 0.68);
        break;
      case 'hit': {
        if (kind < 0) {
          grit(570, 0.27, 0.53);
          tone(165, 44, 0.2, 0.25);
          break;
        }
        const ring = [611, 892, 1140][kind] * detune;
        grit(1800, 0.126, 0.64);
        grit(5800, 0.07, 0.24);
        tone(189, 53, 0.185, 0.32, 0, 0, 'triangle');
        for (const [j, m] of [1, 1.48, 2.76].entries())
          tone(ring * m, ring * m * 0.985, 0.46 - j * 0.09, 0.118 / (1 + j), 0.007, 0.13);
        for (let j = 0; j < 4; j++)
          grit(4730 - j * 750, 0.09, 0.125, 0.061 + j * 0.045, Math.sin(j * 4) * 0.63);
        break;
      }
      case 'gem':
      case 'clear':
        (type === 'gem' ? [74, 81, 86] : [62, 69, 74, 78, 81, 86]).forEach((n, j) => {
          const freq = pitch(n + (type === 'gem' ? kind * 2 : 0));
          tone(
            freq,
            freq,
            0.85,
            0.153,
            0.056 + j * (type === 'gem' ? 0.087 : 0.126),
            j % 2 ? 0.28 : -0.28,
          );
          tone(freq * 2.01, freq * 2, 0.24, 0.05, 0.056 + j * (type === 'gem' ? 0.087 : 0.126));
        });
        break;
      case 'knock':
        for (let j = 0; j < 3; j++) {
          const delay = [0, 0.27, 0.68][j],
            pan = depth === 1 ? -0.75 + j * 0.65 : 0.48;
          tone(165 + depth * 39, 68, 0.36, 0.21, delay, pan, 'triangle');
          grit(570, 0.26, 0.28, delay, pan);
        }
        break;
      case 'wake':
      case 'caught': {
        const amt = gentle ? 0.22 : 1;
        if (type === 'wake')
          for (let j = 0; j < 2; j++) tone(392, 349, 0.32, 0.13 * amt, j * 0.36, 0, 'triangle');
        for (let j = 0; j < 5; j++) {
          const root = [81, 143, 56][depth] * (1 + j * 0.066);
          tone(root * 1.36, root * 0.59, 0.95, 0.095 * amt, 0.036 * j, 0.42 - j * 0.18, 'triangle');
          grit(410 + j * 160, 0.83, 0.17 * amt, 0.055 * j, 0, 0.07);
        }
        break;
      }
      case 'slide':
        grit(820, 0.6, 0.24, 0, -0.5, 0.065);
        grit(2410, 0.52, 0.155, 0.12, 0.48, 0.08);
        break;
      case 'roll':
        grit(1110, 0.33, 0.31, 0, -0.46, 0.09);
        grit(420, 0.28, 0.41, 0.138, 0.46);
        tone(118, 54, 0.26, 0.18, 0.12);
        break;
      case 'jump':
        grit(975, 0.35, 0.26, 0, 0.21, 0.062);
        tone(143, 273, 0.22, 0.056);
        break;
      case 'spring':
        grit(2380, 0.44, 0.23, 0, 0.28, 0.09);
        tone(220, 880, 0.3, 0.084);
        tone(440, 1320, 0.4, 0.04, 0.03);
        break;
      case 'wind':
        grit(264, 2.61, 0.106, 0, -0.6, 0.9);
        grit(485, 2.56, 0.055, 0.7, 0.6, 0.72);
        tone(654, 829, 0.46, 0.04, 1.2, 0.55);
        tone(622, 713, 0.5, 0.018, 1.48, -0.42);
        break;
    }
  }
  close() {
    if (typeof AudioContext !== 'undefined' && this.ctx instanceof AudioContext) void this.ctx.close();
    this.ctx = undefined;
    this.cue = 'quiet';
  }
}
