import { readPreference, savePreference } from "./preferences";
import {character} from "./driving";
import type { DriveSound, soundMix } from "./audio";
import type { Mode } from "../rally-core/data";
import type { StageSelection } from "../rally-core/stages";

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
function shuffled<T>(tracks: T[], previous: T) {
  for (let i = tracks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tracks[i], tracks[j]] = [tracks[j], tracks[i]];
  }
  if (tracks.at(-1) === previous) tracks.reverse();
  return tracks;
}
export class SeasonalSound {
  private pianoQueue: string[] = [];
  private piano = "";
  private nextPiano() {
    if (!this.pianoQueue.length)
      this.pianoQueue = shuffled(["01", "04", "05", "08"], this.piano);
    this.piano = this.pianoQueue.pop()!;
  }
  selection: StageSelection;
  shoulder = false;
  edge=0;
  edgePan=0;
  passing=0;
  private roadPan?:StereoPannerNode;
  private windPan?:StereoPannerNode;
  wet = false;
  shower = 1;
  pan = 0;
  stream = 0;
  traffic = 0;
  waterPan = 0;
  doppler=1;
  private echo?:DelayNode;
  private reflection?:GainNode;
  private gearbox?:BiquadFilterNode;
  private whine?:GainNode;
  private lastStone=0;
  private creek?: StereoPannerNode;
  slip = 0;
  impact = 0;
  engine?: GainNode;
  crowd?: StereoPannerNode;
  private layers: Layer[] = [];
  private context?: AudioContext;
  private motor?: OscillatorNode;
  private note?: GainNode;
  reversing = false;
  private lastGear = 0;
  private lastWet = false;
  private nextImpact = 0;
  private lastThrottle = 0;
  fanfareUntil = 0;
  musicEnabled = true;
  volume = 0.8;
  onTrack?: (title: string) => void;
  private index = -1;
  private previous = -1;
  private queue: number[] = [];
  private mode: Mode = "garage";
  setVolume(value: number) {
    this.volume = Math.min(1, Math.max(0, value));
    savePreference("volume", String(this.volume));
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
      this.nextPiano();
    } else return;
    this.replaceSong();
  }
  private nextSong() {
    if (!this.queue.length) {
      this.queue = shuffled(playlist.map((_, i) => i),this.previous);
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
  // Queue decoded audio shortly before GO, outside the first driving frame.
  // Gain stays muted until the simulation actually changes mode.
  cueRace(remaining: number) {
    if (this.mode === "countdown" && this.context && this.index >= 0 && !this.started)
      this.startRecord(this.context.currentTime + remaining);
  }
  private startRecord(when = 0) {
    if (
      !this.music ||
      this.started ||
      (this.mode === "countdown" && !when) ||
      this.mode === "paused"
    )
      return;
    const current = this.music,
      level = this.musicLevel;
    current.onended = () => {
      current.disconnect();
      level?.disconnect();
      if (this.music === current) {
        this.music = undefined;
        if (this.index < 0) this.nextPiano();
        else this.nextSong();
        this.replaceSong();
      }
    };
    const cue = [6, 9, 0, 13, 18][this.index] ?? 0;
    this.music.start(when, (current.buffer?.duration ?? 0) > cue + 15 ? cue : 0);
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
    savePreference("music", enabled ? "on" : "off");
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
          ? `/rally-v2/bach-goldberg-${this.piano}.m4a`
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
      source.loop = false;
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
    this.nextPiano();
    this.selection = initial;
    const volume = Number(readPreference("volume") ?? 0.8);
    if (Number.isFinite(volume))
      this.volume = Math.max(0, Math.min(volume, 1));
    this.musicEnabled = readPreference("music") !== "off";
  }

  connect(ctx: AudioContext, master: GainNode) {
    this.context = ctx;
    this.master = master;
    void this.loadMusic();
    this.engine = ctx.createGain();
    this.engine.connect(master);
    // A single, filtered early reflection, with no feedback or convolution.
    if(ctx.createDelay){
      this.echo=ctx.createDelay(.25);
      this.echo.delayTime.value=this.selection.region==="scotland"?.142:.088;
      this.reflection=ctx.createGain();
      this.reflection.gain.value=0;
      const cliff=ctx.createBiquadFilter();
      cliff.type="lowpass";cliff.frequency.value=1750;
      this.engine.connect(this.echo).connect(cliff).connect(this.reflection).connect(master);
    }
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
    this.roadPan=ctx.createStereoPanner();
    this.windPan=ctx.createStereoPanner();
    this.roadPan.connect(master);
    this.windPan.connect(master);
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
        .connect(i === 5 ? this.creek : i===4?this.engine:i===0?this.roadPan:i===1?this.windPan:master);
      source.start(0, (i * 0.53) % 3);
      this.layers.push({ source, filter, level });
    }
    // Resonant transmission layer shares the continuous road noise source.
    this.gearbox=ctx.createBiquadFilter();
    this.gearbox.type="bandpass";
    this.gearbox.Q.value=28;
    this.whine=ctx.createGain();this.whine.gain.value=0;
    this.layers[0].source.connect(this.gearbox).connect(this.whine).connect(this.engine);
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
    const road = surfaces[surface(this.selection,false,this.wet)];
    const edge = surfaces[surface(this.selection,true,this.wet)];
    const blend=(i:number)=>road[i]+(edge[i]-road[i])*this.edge;
    const hz=blend(0), roll=blend(1)+this.edge*.045, scrub=blend(2);
    const slip = Math.min(1, this.slip + (d.sliding ? 0.33 : 0));
    const gear = d.gear ?? 1;
    const down = race && !this.reversing && this.lastGear > gear && speed > 6;
    const shift = race && this.lastGear > 0 && (gear === this.lastGear + 1 || down);
    const lift = this.lastThrottle > 0.55 && pedal < 0.12 && speed > 9;
    const wet = this.wet && !this.lastWet;
    this.lastWet = this.wet;
    this.lastGear = gear;
    this.lastThrottle = pedal;
    const target = (param: AudioParam, v: number, tau = 0.07) =>
      param.setTargetAtTime(v, t, tau);
    // Leave room for tyre scrub and splash transients under the guitars.
    const action = race ? speedFactor * (this.wet ? 1 : slip) : 0;
    if (this.musicLevel)
      target(
        this.musicLevel.gain,
        t >= this.fanfareUntil && this.musicEnabled && this.started && mode !== "countdown"
          ? this.volume *
              (this.index >= 0 ? playlist[this.index].level * 1.45 : 0.55) *
              (speaking ? 0.24 : 1 - 0.18 * action)
          : 0,
        t < this.fanfareUntil || speaking || !this.musicEnabled ? 0.038 : action > 0.4 ? 0.09 : 0.28,
      );
    if(this.roadPan)target(this.roadPan.pan,this.edgePan*1.2,.034);
    if(this.windPan)target(this.windPan.pan,this.passing,.055);
    target(this.engine.gain, duck * 0.97, 0.047);
    target(this.crowd.pan, this.pan, 0.18);
    const r = (d.rpm ?? 950) / 60;
    const harmonic=character(car).harmonic;
    const canyon=this.selection.stage==="mountain"||this.selection.region==="scotland"||this.selection.stage==="desert"&&!this.selection.region;
    if(this.reflection)target(this.reflection.gain,race ? ((canyon ? .11 : .018)+.045*this.stream)*speedFactor : 0,.16);
    if(this.gearbox&&this.whine){
      target(this.gearbox.frequency,(this.reversing ? 415+speed*58 : 335+speed*34+r*3.5)*this.doppler,.035);
      target(this.whine.gain,speedFactor*(this.reversing ? .22 : .077+.066*(1-pedal)),.054);
    }
    m.rate*=(1+(harmonic-1)*.73)*this.doppler;
    if(race && car<5 && lift)m.lift*=1.6;
    target(
      this.motor.frequency,
      (r * 0.62 + 29 * m.rate) * harmonic*this.doppler,
      0.045,
    );
    target(
      this.note.gain,
      race ? 0.013 + 0.071 * pedal + 0.018 * speedFactor : 0,
    );
    m.gravel *=
      terrain === "gravel"
        ? 1.02
        : terrain === "mud"
          ? 0.46
          : terrain === "sand"
            ? 0.25
            : 0;
    if (race) {
      m.rate *= 1 + 0.009 * Math.sin(t * 7.8) + 0.004 * Math.sin(t * 19);
      if (shift) m.load *= down ? 0.72 : 0.3;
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
      speedFactor * (roll + slip * scrub),
      0.59 + speedFactor * 0.78,
    );
    layer(
      1,
      220 + (575+740*Math.abs(this.passing))*speedFactor,
      0.011 +
        (.146+.19*Math.abs(this.passing))*speedFactor**2 +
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
      terrain === "asphalt" ? slip * speedFactor * 0.105 : 0,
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
      l.filter.frequency.value = wet ? 3650 : lift ? 1780 : down ? 382 : shift ? 244 : 130+80*this.impact;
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
        a.linearRampToValueAtTime(0.075 * duck, t + 0.068);
        if(car<5){
          l.filter.frequency.setValueAtTime(2460,t+.07);
          a.exponentialRampToValueAtTime(.004,t+.094);
          a.linearRampToValueAtTime(.039*duck,t+.115);
          l.filter.frequency.setValueAtTime(1370,t+.118);
          a.exponentialRampToValueAtTime(.003,t+.143);
          a.linearRampToValueAtTime(.027*speedFactor,t+.155);
          l.filter.frequency.setValueAtTime(940,t+.155);
        }
      }
      a.exponentialRampToValueAtTime(
        0.0001,
        t + (wet ? 0.38 : lift ? 0.23 : 0.16),
      );
      this.nextImpact = t + 0.13;
    }
    // Distinct short stone strikes between high-priority impact envelopes.
    if(race&&terrain==="gravel"&&speed>8&&t>this.nextImpact+.11&&t>this.lastStone){
      this.lastStone=t+.08+.22/(1+slip)*(.5+.5*Math.sin(t*147));
      const l=this.layers[4],a=l.level.gain;
      l.filter.frequency.value=980+575*Math.sin(177*t);
      a.cancelScheduledValues(t);a.setValueAtTime(.0001,t);
      a.linearRampToValueAtTime(.058*speedFactor*duck,t+.003);a.exponentialRampToValueAtTime(.0001,t+.035);
    }
    this.impact = 0;
  }
  silence() {
    for (const node of [
      ...this.layers.map((l) => l.level),
      this.note, this.whine, this.reflection,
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
    this.gearbox?.disconnect();this.whine?.disconnect();
    this.echo?.disconnect();this.reflection?.disconnect();
    this.motor?.stop();
    this.motor?.disconnect();
    this.note?.disconnect();
    this.engine?.disconnect();
    this.crowd?.disconnect();
    this.creek?.disconnect();
  }
}
