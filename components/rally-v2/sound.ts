import type { DriveSound, soundMix } from "../rally/audio";
import type { Mode } from "../rally/data";
import type { StageSelection } from "../rally/stages";

type Mix = ReturnType<typeof soundMix>;
type Layer = {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  level: GainNode;
};

export function surface(
  stage: StageSelection,
  shoulder: boolean,
  wet: boolean,
) {
  if (wet) return "water";
  if (stage.stage === "alpine" || stage.weather === "snow") return "snow";
  if (stage.stage === "desert") return "sand";
  if (stage.stage === "mx") return "mud";
  if (shoulder && ["forest", "mountain", "kart"].includes(stage.stage))
    return "grass";
  if (stage.stage === "forest") return "gravel";
  return "asphalt";
}

// Centre frequency, rolling noise, additional slip noise.
const surfaces = {
  gravel: [1360, 0.18, 0.16],
  asphalt: [490, 0.075, 0.18],
  grass: [740, 0.24, 0.1],
  sand: [1030, 0.16, 0.11],
  snow: [1870, 0.13, 0.09],
  water: [3200, 0.32, 0.21],
  mud: [350, 0.27, 0.15],
};
export const playlist = [
  { file: "race-0", name: "Lemon Knife · Ignite!", level: 0.135 },
  { file: "race-1", name: "Lemon Knife · Zen in Motion", level: 0.155 },
  { file: "heavy-battle", name: "MintoDog · Heavy Battle 1", level: 0.18 },
  { file: "rock-theme", name: "Umplix · Rock Theme 3", level: 0.23 },
  { file: "super-wreck", name: "Umplix · Super Wreck Roadway", level: 0.27 },
];
export class SeasonalSound {
  selection: StageSelection;
  shoulder = false;
  wet = false;
  shower = 1;
  pan = 0;
  stream = 0;
  traffic = 0;
  waterPan = 0;
  private creek?: StereoPannerNode;
  slip = 0;
  impact = 0;
  engine?: GainNode;
  crowd?: StereoPannerNode;
  private layers: Layer[] = [];
  private context?: AudioContext;
  private motor?: OscillatorNode;
  private note?: GainNode;
  private lastGear = 0;
  private lastWet = false;
  private nextImpact = 0;
  private lastThrottle = 0;
  musicEnabled = true;
  volume = 0.8;
  onTrack?: (title: string) => void;
  private index = -1;
  private previous = -1;
  private queue: number[] = [];
  private mode: Mode = "garage";
  setVolume(value: number) {
    this.volume = Math.min(1, Math.max(0, value));
    try {
      localStorage.setItem("rally2:volume", String(this.volume));
    } catch {}
  }
  changeMode(mode: Mode, freshRun = false) {
    const prior = this.mode;
    this.mode = mode;
    if (
      mode === "paused" ||
      mode === "celebrating" ||
      (prior === mode && !freshRun)
    )
      return;
    if (
      (mode === "countdown" && (freshRun || prior !== "paused")) ||
      (mode === "race" && freshRun && this.selection.yard)
    ) {
      if (this.index >= 0 && (this.music || this.musicLoading)) {
        this.startRecord();
        return;
      }
      this.nextSong();
    } else if (mode === "race") {
      this.startRecord();
      return;
    } else if (mode === "garage" && this.index >= 0) {
      this.index = -1;
    } else return;
    this.replaceSong();
  }
  private nextSong() {
    if (!this.queue.length) {
      this.queue = playlist.map((_, i) => i);
      for (let i = this.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.queue[j], this.queue[i]] = [this.queue[i], this.queue[j]];
      }
      if (this.queue.at(-1) === this.previous) this.queue.reverse();
    }
    this.index = this.previous = this.queue.pop()!;
  }
  private replaceSong() {
    this.musicAbort.abort();
    this.musicAbort = new AbortController();
    this.musicLoading = false;
    if (this.music && this.context && this.musicLevel) {
      const t = this.context.currentTime;
      this.musicLevel.gain.setTargetAtTime(0, t, 0.078);
      if (this.started) this.music.stop(t + 0.42);
      else this.music.disconnect();
    }
    this.music = undefined;
    this.musicLevel = undefined;
    this.started = false;
    this.onTrack?.("");
    void this.loadMusic();
  }
  private started = false;
  private startRecord() {
    if (
      !this.music ||
      this.started ||
      this.mode === "countdown" ||
      this.mode === "paused"
    )
      return;
    const current = this.music,
      level = this.musicLevel;
    current.onended = () => {
      current.disconnect();
      level?.disconnect();
      if (this.music === current && this.index >= 0) {
        this.music = undefined;
        this.nextSong();
        this.replaceSong();
      }
    };
    const cue = [6, 9, 0, 13, 18][this.index] ?? 0;
    this.music.start(0, (current.buffer?.duration ?? 0) > cue + 15 ? cue : 0);
    this.started = true;
    this.onTrack?.(this.index >= 0 ? playlist[this.index].name : "");
  }
  private music?: AudioBufferSourceNode;
  private musicLevel?: GainNode;
  private musicAbort = new AbortController();
  private musicLoading = false;
  private master?: GainNode;
  setMusic(enabled: boolean) {
    this.musicEnabled = enabled;
    try {
      localStorage.setItem("rally2:music", enabled ? "on" : "off");
    } catch {}
    if (enabled) void this.loadMusic();
  }

  // Decode once, independently of the engine and pace notes. The existing
  // audio context owns unlock, transport, interruption handling and mute.
  private async loadMusic(retry = true) {
    const ctx = this.context,
      master = this.master;
    const { signal } = this.musicAbort;
    if (
      !ctx ||
      !master ||
      !this.musicEnabled ||
      this.music ||
      this.musicLoading ||
      signal.aborted ||
      typeof window === "undefined"
    )
      return;
    this.musicLoading = true;
    try {
      const response = await fetch(
        this.index < 0
          ? "/rally-v2/bach-goldberg-05.m4a"
          : `/rally-v2/${playlist[this.index].file}.m4a`,
        {
          signal,
        },
      );
      if (!response.ok) throw new Error("Music request failed");
      const data = await response.arrayBuffer();
      if (signal.aborted) return;
      // Keep the mono recording at its native rate instead of expanding
      // two minutes of piano to the output device's sample rate.
      const decoder =
        typeof OfflineAudioContext === "undefined"
          ? ctx
          : new OfflineAudioContext(1, 1, 32000);
      const buffer = await decoder.decodeAudioData(data);
      if (signal.aborted) return;
      const source = ctx.createBufferSource(),
        level = ctx.createGain();
      this.music = source;
      this.musicLevel = level;
      level.gain.value = 0;
      source.buffer = buffer;
      source.loop = this.index < 0;
      source.connect(level).connect(master);
      this.startRecord();
    } catch (error) {
      if (!signal.aborted && retry) {
        // A failed countdown fetch should not silence the full run.
        setTimeout(() => {
          if (!signal.aborted) void this.loadMusic(false);
        }, 650);
      } else if (!signal.aborted)
        console.warn("Rally music unavailable", error);
    } finally {
      if (!signal.aborted) this.musicLoading = false;
    }
  }
  constructor(initial: StageSelection) {
    this.selection = initial;
    try {
      const volume = Number(localStorage.getItem("rally2:volume") ?? 0.8);
      if (Number.isFinite(volume))
        this.volume = Math.max(0, Math.min(volume, 1));
      this.musicEnabled = localStorage.getItem("rally2:music") !== "off";
    } catch {}
  }

  connect(ctx: AudioContext, master: GainNode) {
    this.context = ctx;
    this.master = master;
    void this.loadMusic();
    this.engine = ctx.createGain();
    this.engine.connect(master);
    this.crowd = ctx.createStereoPanner();
    this.crowd.connect(master);
    // A single deterministic noise buffer feeds the road, wind, weather and transients.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let seed = 37;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      data[i] = seed / 2147483648;
    }
    this.creek = ctx.createStereoPanner();
    this.creek.connect(master);
    for (let i = 0; i < 7; i++) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        level = ctx.createGain();
      source.buffer = noise;
      source.loop = true;
      filter.type = i === 4 ? "lowpass" : "bandpass";
      filter.Q.value = i === 4 ? 3 : 0.78;
      level.gain.value = 0;
      source
        .connect(filter)
        .connect(level)
        .connect(i === 5 ? this.creek : master);
      source.start(0, (i * 0.53) % 3);
      this.layers.push({ source, filter, level });
    }
    this.note = ctx.createGain();
    this.note.gain.value = 0;
    this.motor = ctx.createOscillator();
    this.motor.setPeriodicWave(
      ctx.createPeriodicWave(
        new Float32Array(7),
        new Float32Array([0, 1, 0.32, 0.17, 0.4, 0.15, 0.06]),
      ),
    );
    this.motor.connect(this.note).connect(this.engine);
    this.motor.start();
  }

  mix(m: Mix, d: DriveSound, mode: Mode, car: number, speaking: boolean) {
    const ctx = this.context;
    if (!ctx || !this.engine || !this.crowd || !this.motor || !this.note)
      return;
    const t = ctx.currentTime,
      race = mode === "race",
      speed = race ? Math.abs(d.speed) : 0;
    const speedFactor = Math.min(1, speed / 25),
      pedal = race ? d.throttle : 0;
    const duck = speaking ? 0.44 : 1;
    const terrain = surface(this.selection, this.shoulder, this.wet);
    const [hz, roll, scrub] = surfaces[terrain];
    const slip = Math.min(1, this.slip + (d.sliding ? 0.33 : 0));
    const gear = Math.min(3, Math.floor(speed / 7));
    const shift = race && gear > this.lastGear;
    const lift = this.lastThrottle > 0.55 && pedal < 0.12 && speed > 9;
    const wet = this.wet && !this.lastWet;
    this.lastWet = this.wet;
    this.lastGear = gear;
    this.lastThrottle = pedal;
    const target = (param: AudioParam, v: number, tau = 0.07) =>
      param.setTargetAtTime(v, t, tau);
    if (this.musicLevel)
      target(
        this.musicLevel.gain,
        this.musicEnabled && this.started
          ? this.volume *
              (this.index >= 0 ? playlist[this.index].level * 1.45 : 0.55) *
              (speaking ? 0.24 : 1)
          : 0,
        speaking || !this.musicEnabled ? 0.038 : 0.23,
      );
    target(this.engine.gain, duck * 0.97, 0.047);
    target(this.crowd.pan, this.pan, 0.18);
    const r = (d.rpm ?? 950) / 60;
    target(
      this.motor.frequency,
      (r * 0.62 + 29 * m.rate) * (car === 5 ? 2.1 : 1),
      0.045,
    );
    target(
      this.note.gain,
      race && car !== 5 ? 0.013 + 0.071 * pedal + 0.018 * speedFactor : 0,
    );
    m.gravel *=
      terrain === "gravel"
        ? 1.02
        : terrain === "mud"
          ? 0.46
          : terrain === "sand"
            ? 0.25
            : 0;
    if (car !== 4 && car !== 5) {
      m.rate *= 1 + 0.009 * Math.sin(t * 7.8) + 0.004 * Math.sin(t * 19);
      if (shift) m.load *= 0.3;
      if (lift) m.lift *= 1.58;
    }
    const layer = (index: number, freq: number, gain: number, rate = 1) => {
      const l = this.layers[index];
      target(l.filter.frequency, freq);
      target(l.level.gain, gain * duck);
      target(l.source.playbackRate, rate);
    };
    layer(
      0,
      hz * (0.71 + speedFactor * 0.58),
      car === 5 ? 0 : speedFactor * (roll + slip * scrub),
      0.59 + speedFactor * 0.78,
    );
    layer(
      1,
      220 + 420 * speedFactor,
      0.011 +
        0.119 * speedFactor ** 2 +
        (this.selection.weather === "wind" ? 0.064 : 0),
      0.77,
    );
    layer(
      2,
      4800,
      this.selection.weather === "rain"
        ? 0.074 * this.shower
        : this.selection.weather === "snow"
          ? 0.013 * this.shower
          : 0,
      1.15,
    );
    layer(
      3,
      1250 + slip * 720,
      terrain === "asphalt" && car !== 5 ? slip * speedFactor * 0.105 : 0,
      0.81 + slip * 0.29,
    );
    // Keep the environmental bed below the co-driver and fade it as the car passes.
    if (this.creek) target(this.creek.pan, this.waterPan, 0.23);
    const proximity = this.stream * this.stream;
    const outside = race || mode === "garage";
    const gust = 0.5 + 0.28 * Math.sin(t * 1.75) + 0.22 * Math.cos(t * 2.4);
    layer(
      5,
      1830 + gust * 370,
      outside && this.selection.stage !== "alpine"
        ? proximity * (0.1 + 0.04 * gust)
        : 0,
      0.75 + 0.06 * gust,
    );
    layer(
      6,
      145 + 62 * gust,
      outside
        ? this.traffic * (0.036 + 0.044 * gust) +
            (this.selection.stage === "desert" || terrain === "snow"
              ? 0.04 * gust
              : 0)
        : 0,
      0.68 + gust * 0.21,
    );
    if (
      race &&
      t >= this.nextImpact &&
      (shift || wet || lift || this.impact > 0.08)
    ) {
      const l = this.layers[4],
        a = l.level.gain;
      l.filter.frequency.value = wet ? 3650 : lift ? 1780 : shift ? 244 : 166;
      a.cancelScheduledValues(t);
      a.setValueAtTime(0, t);
      a.linearRampToValueAtTime(
        (wet
          ? 0.04 + speedFactor * 0.35
          : shift
            ? 0.31
            : lift
              ? 0.08
              : this.impact * 0.71) * duck,
        t + 0.009,
      );
      if (lift && !wet && !shift) {
        a.exponentialRampToValueAtTime(0.008, t + 0.05);
        a.linearRampToValueAtTime(0.046 * duck, t + 0.068);
      }
      a.exponentialRampToValueAtTime(
        0.0001,
        t + (wet ? 0.38 : lift ? 0.23 : 0.16),
      );
      this.nextImpact = t + 0.13;
    }
    this.impact = 0;
  }
  silence() {
    for (const node of [
      ...this.layers.map((l) => l.level),
      this.note,
      this.musicLevel,
    ]) {
      if (!node) continue;
      node.gain.cancelScheduledValues(0);
      node.gain.value = 0;
    }
    this.lastGear = 0;
    this.lastWet = false;
    this.impact = 0;
  }
  dispose() {
    this.musicAbort.abort();
    if (this.started) this.music?.stop();
    this.music?.disconnect();
    this.musicLevel?.disconnect();
    this.music = undefined;
    this.musicLevel = undefined;
    this.master = undefined;
    for (const l of this.layers) {
      l.source.stop();
      l.source.disconnect();
      l.level.disconnect();
      l.filter.disconnect();
    }
    this.layers = [];
    this.motor?.stop();
    this.motor?.disconnect();
    this.note?.disconnect();
    this.engine?.disconnect();
    this.crowd?.disconnect();
    this.creek?.disconnect();
  }
}
