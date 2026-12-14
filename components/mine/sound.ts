import type { Sound } from '@/lib/mine/simulation';

type Cue = 'quiet' | 'lift' | 'dig' | 'chase';
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
// Swing eighths over a turnaround in F. Rootless piano voicings,
// with the bass walking chromatically into the next bar.
const chords = [
  [53, 57, 60, 64],
  [53, 57, 60, 64],
  [53, 57, 59, 64],
  [52, 55, 59, 62],
  [51, 55, 57, 62],
  [50, 53, 57, 60],
  [52, 55, 58, 62],
  [54, 58, 60, 63],
];
const walk = [
  [38, 41, 45, 44],
  [43, 46, 50, 49],
  [48, 43, 40, 37],
  [36, 40, 43, 40],
  [41, 45, 48, 47],
  [46, 41, 38, 35],
  [36, 40, 43, 44],
  [45, 40, 37, 39],
];
const tune = [
  [0, 69, 72, 74, 76, 0, 0, 72],
  [69, 0, 0, 65, 67, 69, 70, 0],
  [71, 0, 69, 0, 0, 67, 64, 0],
  [0, 0, 0, 64, 67, 0, 69, 0],
  [72, 0, 69, 0, 0, 67, 63, 62],
  [65, 0, 0, 69, 72, 0, 74, 0],
  [76, 0, 74, 70, 67, 0, 0, 64],
  [66, 0, 0, 63, 60, 0, 0, 0],
];

export class MineAudio {
  tension = 0;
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
  private current?: GainNode;
  private flow = 0;
  stream(amount: number) {
    if (
      !this.ctx ||
      !this.current ||
      (amount !== 0 && Math.abs(this.flow - amount) < 0.02) ||
      this.flow === amount
    )
      return;
    this.flow = amount;
    this.current.gain.setTargetAtTime(amount * amount * 0.17, this.ctx.currentTime, 0.2);
  }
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
    const river = a.createBufferSource(),
      low = a.createBiquadFilter();
    this.current = a.createGain();
    this.current.gain.value = 0;
    river.buffer = this.noise;
    river.loop = true;
    low.frequency.value = 1650;
    river.connect(low).connect(this.current).connect(effects);
    river.start();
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
    const beat = 30 / (rush ? 146 + this.depth * 6 : lift ? 116 : 102 + this.depth * 4);
    if (this.next < a.currentTime - 0.18) this.next = a.currentTime + 0.02;
    while (this.next < (until ?? a.currentTime + 0.15)) {
      const n = this.step++,
        bar = Math.floor(n / 8) % 8,
        k = n % 8;
      const time = this.next + (k % 2 ? beat * (rush ? 0.19 : 0.32) : 0);
      this.next += beat;
      if (!this.bed || !this.loudness) continue;
      const chord = chords[bar],
        shift = lift ? 0 : [0, 5, -2, 3, -5, 7, 2, -3, 4, -7][this.depth];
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
      if (this.tension > 0.12 && (k === 0 || k === 4)) {
        const bass = walk[bar][0];
        note(bass - 12, 0.18 * this.tension, beat * 5, -0.3, 'triangle', 0.08);
        note(bass + 18, 0.105 * this.tension, beat * 6, 0.44, 'sine', 0.12, -0.8);
      }
      if (k % 2 === 0) {
        const bass = walk[bar][k / 2];
        note(bass, 0.27, beat * 3.8, -0.1, 'triangle', 0.012);
        note(bass + 12, 0.084, beat * 1.5);
      }
      if ((bar % 2 ? [1, 4, 7] : [0, 3, 6]).includes(k)) {
        const length = beat * (k % 2 ? 2.8 : 5);
        chord.forEach((tone, j) => {
          note(tone, 0.088, length, (j - 2) * 0.21);
          note(tone + 12, 0.019, length * 0.35, 0.28, 'sine', 0.004, 0.65);
        });
      }
      const lead = tune[bar][k];
      if (lead && (lift || rush || Math.floor(n / 64) % 2 === 0 || bar % 2 === 1)) {
        note(lead + 12, 0.11 * (1 - this.tension * 0.8), beat * 4.3, -0.23);
        note(lead + 24, 0.026, beat * 1.4, -0.32, 'sine', 0.004, 1.4);
      }
      if (k % 2 === 0 || k === 3 || k === 7)
        this.voice(
          this.music!,
          time,
          8500,
          0,
          k % 2 ? 0.12 : 0.35,
          k % 2 ? 0.046 : 0.069,
          0.48,
          'noise',
        );
      if (k === 2 || k === 6) this.voice(this.music!, time, 3100, 0, 0.31, 0.095, -0.37, 'noise', 0.052);
      if (k === 0 || k === 4 || (rush && k % 2 === 0))
        this.voice(this.music!, time, 122, 40, 0.29, rush ? 0.34 : 0.145, 0);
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
      case 'sale':
        [65, 69, 72, 76, 81].forEach((m, j) => tone(pitch(m), pitch(m), 0.8, 0.16, 0.065 * j));
        break;
      case 'drill':
        grit(1200, 0.19, 0.41);
        tone(147, 54, 0.195, 0.17, 0, 0.16, 'triangle');
        grit(3520, 0.09, 0.25, 0.07);
        break;
      case 'ice':
        grit(3900, 0.61, 0.19);
        tone(540, 2500, 0.33, 0.12);
        tone(880, 1760, 0.56, 0.08, 0.09);
        break;
      case 'echo':
        [440, 881, 1325].forEach((f, j) => tone(f, f * 0.96, 1, 0.19 / (j + 1), 0.012 * j));
        break;
      case 'splash':
        grit(780, 0.54, 0.43);
        grit(3800, 0.29, 0.31, 0.09);
        tone(330, 680, 0.11, 0.1, 0.16);
        break;
      case 'stomp':
        tone(82, 38, 0.38, 0.19);
        grit(280, 0.35, 0.32);
        grit(1250, 0.14, 0.09, 0.075);
        break;
      case 'spotted':
        tone(133, 220, 0.58, gentle ? 0.06 : 0.2, 0, 0, 'triangle');
        tone(148, 240, 0.65, gentle ? 0.04 : 0.13, 0.14, 0, 'triangle');
        grit(320, 0.5, gentle ? 0.08 : 0.31);
        break;
      case 'step':
        this.foot *= -1;
        grit([440, 760, 320, 540, 670, 820, 600, 390, 710, 510][depth], 0.17, 0.29, 0, this.foot * 0.32);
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
          const root = [81, 143, 56, 113, 68, 130, 98, 65, 125, 55][depth] * (1 + j * 0.066);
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
