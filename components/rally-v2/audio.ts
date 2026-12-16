import { fanfare } from "./fanfare";
import type { Mode } from "../rally-core/data";
export type DriveSound = {
  speed: number;
  throttle: number;
  brake: number;
  sliding: boolean;
  corner?: number;
  gear?: number;
  rpm?: number;
  limited?: boolean;
};
export function soundMix(drive: DriveSound, mode: Mode, car: number) {
  const speed = mode === "race" ? Math.abs(drive.speed) : 0;
  const throttle = mode === "race" ? drive.throttle : 0;
  const brake = mode === "race" ? drive.brake : 0;
  const personality = [0.9, 1.04, 0.97, 1.1, 0.93, 1.02, 1.075, 1.055][car] ?? 1;
  const revs = Math.max(
    0,
    Math.min(1, ((drive.rpm ?? 950 + speed * 180) - 950) / 6050),
  );
  return {
    rate: personality * (0.72 + revs * 1.05 + throttle * 0.22),
    idle:
      (mode === "celebrating" || mode === "finished" ? 0 : 0.07) *
      (1 - Math.min(speed / 9, 1)) *
      (1 - throttle * 0.85),
    load:
      mode === "race"
        ? throttle * (drive.limited ? 0.34 : 0.48) +
          Math.min(speed / 24, 1) * 0.018
        : 0,
    lift: mode === "race" ? Math.min(speed / 10, 1) * (1 - throttle) * 0.14 : 0,
    gravel:
      mode === "race"
        ? Math.min(speed / 12, 1) *
          (0.025 + (drive.sliding ? 0.16 : 0) + brake * 0.055)
        : 0,
  };
}
type Layer = {
  source: AudioBufferSourceNode;
  gain: GainNode;
};
const voiceNames = [
  ...[1, 2, 3, 4, 5].flatMap((n) => [`${n}-left`, `${n}-right`]),
  "crest",
  "hairpin-left",
  "hairpin-right",
  "finish",
];
const assets = [
  ...voiceNames.flatMap((n) =>
    n === "finish" ? [`voice-${n}`] : [`voice-${n}`, `voice-into-${n}`],
  ),
  ...Array.from({ length: 4 }, (_, i) => [
    `recorded-car-${i}-idle`,
    `recorded-car-${i}-load`,
    `recorded-car-${i}-lift`,
  ]).flat(),
  "gravel",
  "crowd-bed",
  "crowd-cheer",
  "crowd-applause",
  "ui-select",
  "ui-start",
  "ui-restart",
];
export function crowdLevel(distance: number) {
  return 0.004 + 0.048 * Math.max(0, Math.min(1, (35 - distance) / 25));
}
/** Four small decoded loops run on the audio thread. The tour fanfare is scheduled separately on victory. */
export class RallyAudio {
  private ambience = new Audio("/rally-v2/audio/forest-birds.wav");
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  // A separate tap ahead of the music and voice mix. No microphone access.
  clipAudio() {
    const engine = this.sound?.engine,
      ctx = this.context;
    if (
      !engine ||
      !ctx ||
      ctx.state !== "running" ||
      !ctx.createMediaStreamDestination
    )
      return;
    const output = ctx.createMediaStreamDestination();
    engine.connect(output);
    return {
      track: output.stream.getAudioTracks()[0],
      disconnect: () => engine.disconnect(output),
    };
  }
  private buffers = new Map<string, AudioBuffer>();
  private preload: Promise<Map<string, ArrayBuffer>>;
  private decoding: Promise<void> | null = null;
  private layers: Layer[] = [];
  private crowdLoop: Layer | null = null;
  private cheers: Layer[] = [];
  private finishStarted = false;
  private voiceLayers: AudioBufferSourceNode[] = [];
  private voiceBus: GainNode | null = null;
  private enabling: Promise<void> | null = null;
  private voiceWarmed = false;
  readonly diagnostics = {
    decodeCount: 0,
    enableCount: 0,
    firstVoiceMs: null as number | null,
  };
  private uiLayer: Layer | null = null;
  private finishUntil = 0;
  private finishGain = 0.12;
  private finishDuration = 3;
  finishResult(clean: boolean, best: boolean) {
    this.finishGain = clean ? (best ? 0.48 : 0.31) : 0.12;
    this.finishDuration = clean ? (best ? 10 : 6) : 3;
  }
  private nextCheer = 0;
  crowdDistance = Infinity;
  private interval: number | null = null;
  private abort = new AbortController();
  private generation = 0;
  private disposed = false;
  private playing = false;
  private recovering = false;
  private car = 0;
  private modelIndex = 0;
  private mode: Mode = "garage";
  // The render loop only publishes these numbers. Audio work is bounded to 20 Hz.
  replayMotor = false;
  drive: DriveSound = { speed: 0, throttle: 0, brake: 0, sliding: false };
  constructor(
    private onError: () => void,
    private onPlayback: (active: boolean) => void = () => {},
    private sound?: import("./sound").SeasonalSound,
  ) {
    this.ambience.loop = true;
    this.ambience.preload = "auto";
    this.ambience.load();
    this.preload = this.loadAssets();
  }
  // Each sample is independent. A missing clip must not restart the whole
  // bank on every tap or prevent the music and remaining sounds playing.
  private async loadAssets() {
    const encoded = new Map<string, ArrayBuffer>();
    await Promise.all(
      assets.map(async (name) => {
        try {
          const response = await fetch(`/rally-v2/audio/${name}.wav`, {
            signal: this.abort.signal,
          });
          if (response.ok) encoded.set(name, await response.arrayBuffer());
        } catch {
          /* Optional layer or cancelled preload. */
        }
      }),
    );
    return encoded;
  }
  private async decode() {
    const encoded = await this.preload;
    const context = this.context;
    if (!context || this.disposed) return;
    await Promise.all(
      [...encoded].map(async ([name, data]) => {
        if (this.buffers.has(name)) return;
        try {
          this.diagnostics.decodeCount++;
          const buffer = await context.decodeAudioData(data);
          if (!this.disposed) this.buffers.set(name, buffer);
        } catch {
          /* Treat an unsupported clip like a missing sample. */
        }
      }),
    );
    encoded.clear();
  }
  enable() {
    if (this.disposed) return Promise.resolve();
    if (this.playing) {
      if (this.ambience.paused) this.playAmbience();
      const resumed =
        this.context && this.context.state !== "running"
          ? this.context.resume()
          : Promise.resolve();
      return resumed.then(() => this.reportPlayback());
    }
    if (this.enabling) {
      // Safari can leave the initial resume pending until a later trusted tap.
      // Reissue it inside that gesture without starting another decode/graph.
      if (this.context && this.context.state !== "running")
        void this.context.resume().catch(() => {});
      return this.enabling;
    }
    const pending = this.startAudio();
    this.enabling = pending;
    void pending
      .finally(() => {
        if (this.enabling === pending) this.enabling = null;
      })
      .catch(() => {});
    return pending;
  }
  private async startAudio() {
    this.diagnostics.enableCount++;
    if (this.disposed || this.playing) return;
    const generation = ++this.generation;
    const session = (
      navigator as Navigator & {
        audioSession?: {
          type: string;
        };
      }
    ).audioSession;
    if (session) {
      try {
        session.type = "playback";
      } catch {
        /* Optional API. */
      }
    }
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: "interactive" });
      this.context.onstatechange = () => {
        this.reportPlayback();
        // A browser interruption is not a mute. Try once, then allow the next
        // trusted input to retry if the OS is still holding the audio session.
        if (
          this.playing &&
          !this.disposed &&
          !this.recovering &&
          this.context?.state !== "running" &&
          this.context?.state !== "closed" &&
          (typeof document === "undefined" || !document.hidden)
        ) {
          this.recovering = true;
          void this.context!.resume()
            .then(() => {
              if (this.playing && this.ambience.paused) this.playAmbience();
              this.reportPlayback();
            })
            .catch(() => {})
            .finally(() => {
              this.recovering = false;
            });
        }
      };
      this.master = this.context.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.context.destination);
      this.sound?.connect(this.context, this.master);
      this.voiceBus = this.context.createGain();
      this.voiceBus.gain.value = 0.5;
      this.voiceBus.connect(this.master);
    }
    const gain = this.master!.gain;
    gain.cancelScheduledValues(this.context.currentTime);
    gain.setTargetAtTime(0.45, this.context.currentTime, 0.014);
    this.decoding ??= this.decode();
    // Both unlock requests happen directly inside the user's tap, before awaiting data.
    this.playAmbience();
    const resumed = this.context.resume();
    let timeout: number | undefined;
    try {
      await Promise.race([
        Promise.all([resumed, this.decoding]),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(
            () => reject(new Error("Audio loading timed out")),
            8000,
          );
        }),
      ]);
      if (generation !== this.generation || this.disposed) return;
      await this.warmVoice();
      if (generation !== this.generation || this.disposed) return;
      this.installLayers();
      this.playing = true;
      this.reportPlayback();
      if (!this.crowdLoop)
        this.crowdLoop = this.crowdSource("crowd-bed", 0, true);
      this.update();
      this.interval = window.setInterval(() => this.update(), 50);
    } catch (error) {
      if (generation === this.generation) {
        this.pause();
        this.onError();
        this.decoding = null;
        if (!this.buffers.size && !this.disposed)
          this.preload = this.loadAssets();
        throw error;
      }
      // A cancelled startup must not mute a newer session or an explicit mute.
    } finally {
      if (timeout !== undefined) window.clearTimeout(timeout);
    }
  }
  private reportPlayback() {
    this.onPlayback(
      !this.disposed && this.playing && this.context?.state === "running",
    );
  }
  private installLayers() {
    if (!this.context || !this.master) return;
    const context = this.context;
    for (const layer of this.layers) {
      layer.gain.gain.setTargetAtTime(0, context.currentTime, 0.025);
      layer.source.stop(context.currentTime + 0.12);
      layer.source.onended = () => {
        layer.source.disconnect();
        layer.gain.disconnect();
      };
    }
    this.layers = [
      `recorded-car-${this.car}-idle`,
      `recorded-car-${this.car}-load`,
      "gravel",
      `recorded-car-${this.car}-lift`,
    ].map((name) => {
      const source = context.createBufferSource();
      // Keep four stable mixer slots. Substitute an equivalent engine
      // layer when available, otherwise use a silent loop.
      source.buffer =
        this.buffers.get(name) ??
        this.buffers.get(
          name.replace(/^recorded-car-\d+-/, "recorded-car-0-"),
        ) ??
        context.createBuffer(1, 128, context.sampleRate);
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0;
      if (this.sound && name.endsWith("-load") && context.createBiquadFilter) {
        const exhaust = context.createBiquadFilter();
        exhaust.type = "peaking";
        exhaust.frequency.value =
          [125, 330, 190, 460, 98, 620, 810, 545][this.modelIndex] ?? 260;
        exhaust.gain.value = this.modelIndex === 4 ? 5 : 3.6;
        exhaust.Q.value = 1.35;
        source.connect(exhaust).connect(gain);
      } else source.connect(gain);
      gain.connect(this.sound?.engine ?? this.master!);
      source.start();
      return { source, gain };
    });
  }
  private playAmbience() {
    // Changing src/load() aborts pending HTMLMediaElement playback, notably on iOS.
    // Ambience is optional: its loading, autoplay or network failure must never
    // suspend the independent engine/voice graph or change the sound preference.
    try {
      void this.ambience.play().catch(() => {});
    } catch {
      /* Optional bed. */
    }
  }
  setEnvironment(stage: string) {
    this.ambience.volume = this.sound ? 0.29 : 1;
    const next =
      stage === "forest"
        ? "/rally-v2/audio/forest-birds.wav"
        : "/rally-v2/audio/open-wind.wav";
    if (this.ambience.getAttribute("src") === next) return;
    this.ambience.pause();
    this.ambience.src = next;
    this.ambience.load();
    if (this.playing || this.enabling) this.playAmbience();
  }
  setCar(car: number) {
    this.modelIndex = car;
    this.car = [0, 1, 2, 3, 1, 3, 2, 0][car] ?? 0;
    if (this.playing) this.installLayers();
  }
  private crowdSource(
    name: string,
    volume: number,
    loop = false,
  ): Layer | null {
    if (!this.context || !this.master || !this.buffers.has(name)) return null;
    const source = this.context.createBufferSource(),
      gain = this.context.createGain();
    source.buffer = this.buffers.get(name)!;
    source.loop = loop;
    // Menu cues stay audible while the race bus fades into pause.
    const ui = name.startsWith("ui-");
    gain.gain.value = ui ? volume * 0.45 : volume;
    source.connect(gain);
    gain.connect(
      ui
        ? this.context.destination
        : name.startsWith("crowd-") && this.sound?.crowd
          ? this.sound.crowd
          : this.master,
    );
    source.start();
    return { source, gain };
  }
  private cheer(name: string, volume: number) {
    if (!this.playing) return;
    if (this.cheers.length >= 2) {
      const oldest = this.cheers.shift()!;
      oldest.source.stop();
      oldest.source.disconnect();
      oldest.gain.disconnect();
    }
    const layer = this.crowdSource(name, volume);
    if (!layer) return;
    this.cheers.push(layer);
    layer.source.onended = () => {
      layer.source.disconnect();
      layer.gain.disconnect();
      this.cheers = this.cheers.filter((item) => item !== layer);
    };
  }
  private clearCheers() {
    for (const layer of this.cheers) {
      layer.source.stop();
      layer.source.disconnect();
      layer.gain.disconnect();
    }
    this.cheers = [];
  }
  private async warmVoice() {
    if (this.voiceWarmed || !this.context || !this.voiceBus) return;
    const buffer = this.buffers.get("voice-1-left");
    if (!buffer) return;
    const context = this.context,
      bus = this.voiceBus,
      source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(bus);
    bus.gain.setValueAtTime(0, context.currentTime);
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, 200);
      function done() {
        clearTimeout(timer);
        source.onended = null;
        source.disconnect();
        resolve();
      }
      source.onended = done;
      source.start(context.currentTime, 0, 0.03);
    });
    bus.gain.setValueAtTime(0.5, context.currentTime);
    this.voiceWarmed = true;
  }
  stopVoice() {
    for (const source of this.voiceLayers) {
      source.onended = null;
      try {
        source.stop();
      } catch {}
      source.disconnect();
    }
    this.voiceLayers = [];
  }
  speak(clips: string[]) {
    if (
      !this.playing ||
      !this.context ||
      !this.voiceBus ||
      this.mode !== "race" ||
      this.voiceLayers.length
    )
      return;
    const began = performance.now();
    let at = this.context.currentTime;
    for (const [i, clip] of clips.slice(0, 2).entries()) {
      const name = `voice-${i && clip !== "finish" ? "into-" : ""}${clip}`,
        buffer = this.buffers.get(name);
      if (!buffer) continue;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.voiceBus);
      this.voiceLayers.push(source);
      source.onended = () => {
        source.disconnect();
        this.voiceLayers = this.voiceLayers.filter((l) => l !== source);
      };
      const urgent = this.sound && /^(hairpin|1-|2-)/.test(clip);
      const rate = urgent ? 1.065 : this.sound && i ? 1.035 : 1;
      if (this.sound) source.playbackRate.value = rate;
      source.start(at);
      at += buffer.duration / rate + (urgent ? 0.07 : 0.13);
    }
    if (this.diagnostics.firstVoiceMs === null && this.voiceLayers.length) {
      this.diagnostics.firstVoiceMs = performance.now() - began;
      performance.mark("rally-first-codriver-call");
    }
  }
  private victoryActive = false;
  private endCall?: () => void;
  victory() {
    if (!this.playing || !this.context || !this.master || this.mode !== "finished") return;
    this.clearCheers();
    this.victoryActive = true;
    this.finishGain = 0.78;
    this.finishUntil = this.context.currentTime + 7;
    this.cheer("crowd-cheer", this.finishGain);
    this.cheer("crowd-applause", this.finishGain);
    if (this.sound?.musicEnabled && this.sound.volume > 0) {
      this.sound.fanfareUntil = this.context.currentTime + 4.8;
      this.endCall = fanfare(this.context, this.master, this.sound.volume);
    }
  }
  stopVictory() {
    if (!this.victoryActive) return;
    this.victoryActive = false;
    this.endCall?.();
    this.endCall = undefined;
    if (this.sound) this.sound.fanfareUntil = 0;
    this.finishUntil = 0;
  }
  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.stopVictory();
    this.mode = mode;
    if (mode !== "race") this.stopVoice();
    if (mode === "garage" || mode === "countdown") {
      this.clearCheers();
      this.finishStarted = false;
      this.finishUntil = 0;
      this.finishGain = 0.12;
      this.finishDuration = 3;
      this.nextCheer = (this.context?.currentTime ?? 0) + 7;
    }
    if (
      (mode === "celebrating" || mode === "finished") &&
      !this.finishStarted
    ) {
      this.finishStarted = true;
      this.clearCheers();
      this.finishUntil = (this.context?.currentTime ?? 0) + this.finishDuration;
      this.cheer("crowd-applause", this.finishGain);
    }
    if (mode === "paused") this.pause(true);
  }
  cue(kind: "select" | "start" | "restart" | "pause") {
    if (!this.context || (!this.playing && this.mode !== "paused")) return;
    if (this.mode === "paused") void this.context.resume().catch(() => {});
    if (this.uiLayer) {
      this.uiLayer.source.stop();
      this.uiLayer.source.disconnect();
      this.uiLayer.gain.disconnect();
    }
    const layer = this.crowdSource(
      `ui-${kind === "pause" ? "select" : kind}`,
      kind === "select" ? 0.15 : 0.22,
    );
    if (layer && kind === "pause") layer.source.playbackRate.value = 0.68;
    this.uiLayer = layer;
    if (layer)
      layer.source.onended = () => {
        layer.source.disconnect();
        layer.gain.disconnect();
        if (this.uiLayer === layer) {
          this.uiLayer = null;
          if (this.mode === "paused")
            void this.context?.suspend().catch(() => {});
        }
      };
  }
  private update() {
    if (!this.playing || !this.context || this.layers.length !== 4) return;
    const motorMode =
      this.replayMotor && this.mode === "finished" ? "race" : this.mode;
    const mix = soundMix(this.drive, motorMode, this.car);
    const time = this.context.currentTime;
    this.sound?.mix(
      mix,
      this.drive,
      motorMode,
      this.modelIndex,
      this.voiceLayers.length > 0,
    );
    this.layers[0].source.playbackRate.setTargetAtTime(mix.rate, time, 0.09);
    this.layers[1].source.playbackRate.setTargetAtTime(mix.rate, time, 0.045);
    this.layers[0].gain.gain.setTargetAtTime(mix.idle, time, 0.08);
    this.layers[1].gain.gain.setTargetAtTime(mix.load, time, 0.07);
    this.layers[2].gain.gain.setTargetAtTime(mix.gravel, time, 0.1);
    this.layers[3].source.playbackRate.setTargetAtTime(mix.rate, time, 0.14);
    this.layers[3].gain.gain.setTargetAtTime(mix.lift, time, 0.12);
    const celebration = this.mode === "celebrating" || this.mode === "finished";
    const crowd =
      motorMode === "race"
        ? crowdLevel(this.crowdDistance)
        : celebration
          ? 0.04 * Math.max(0, Math.min(1, (this.finishUntil - time) / 3))
          : 0;
    this.crowdLoop?.gain.gain.setTargetAtTime(
      this.sound
        ? crowd * (1 + (this.drive.sliding ? 0.52 : 0.31) * Math.min(1, this.drive.speed / 24))
        : crowd,
      time,
      this.sound ? 0.16 : 0.3,
    );
    if (
      motorMode === "race" &&
      this.crowdDistance < 25 &&
      time >= this.nextCheer
    ) {
      const excitement =
        this.sound &&
        this.drive.speed > 10 &&
        (this.drive.sliding || (this.drive.corner ?? 0) > 0.7);
      this.nextCheer = time + (excitement ? 4 : 7);
      this.cheer(
        "crowd-cheer",
        crowdLevel(this.crowdDistance) * (excitement ? 1.95 : 1.4),
      );
    }
    if (celebration)
      for (const layer of this.cheers)
        layer.gain.gain.setTargetAtTime(
          this.finishGain *
            Math.max(0, Math.min(1, (this.finishUntil - time) / 2)),
          time,
          0.3,
        );
  }
  pause(withCue = false) {
    this.stopVictory();
    const fade =
      withCue &&
      this.playing &&
      this.context?.state === "running" &&
      this.master &&
      this.buffers.has("ui-select") &&
      (typeof document === "undefined" || !document.hidden);
    this.enabling = null;
    this.stopVoice();
    this.generation++;
    this.playing = false;
    this.reportPlayback();
    if (this.interval !== null) window.clearInterval(this.interval);
    this.interval = null;
    this.ambience.pause();
    if (fade && this.context && this.master) {
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0, now, 0.009);
      this.cue("pause");
      // The cue's end suspends playback unless the player already resumed.
      return;
    }
    this.sound?.silence();
    if (this.context) {
      for (const layer of [
        ...this.layers,
        ...this.cheers,
        ...(this.crowdLoop ? [this.crowdLoop] : []),
      ]) {
        layer.gain.gain.cancelScheduledValues(this.context.currentTime);
        layer.gain.gain.setValueAtTime(0, this.context.currentTime);
      }
    }
    if (this.context?.state === "running")
      void this.context.suspend().catch(() => {});
  }
  dispose() {
    this.disposed = true;
    this.pause();
    this.sound?.dispose();
    this.abort.abort();
    for (const layer of this.layers) {
      layer.source.stop();
      layer.source.disconnect();
      layer.gain.disconnect();
    }
    this.layers = [];
    this.clearCheers();
    if (this.uiLayer) {
      this.uiLayer.source.stop();
      this.uiLayer.source.disconnect();
      this.uiLayer.gain.disconnect();
      this.uiLayer = null;
    }
    if (this.crowdLoop) {
      this.crowdLoop.source.stop();
      this.crowdLoop.source.disconnect();
      this.crowdLoop.gain.disconnect();
      this.crowdLoop = null;
    }
    this.voiceBus?.disconnect();
    this.voiceBus = null;
    if (this.context) this.context.onstatechange = null;
    void this.context?.close();
    this.ambience.removeAttribute("src");
    this.ambience.load();
  }
}
