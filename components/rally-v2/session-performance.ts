import type { WebGLRenderer } from "three";

type Load = Pick<WebGLRenderer, "info" | "domElement">;
// Snapshot the work submitted before a slow interval. A new program count
// signals new shader programs, not a measurement of driver compile time.
class FrameContext {
  started = 0;
  last = 0;
  cpu = 0;
  ghost = false;
  scenery = -1;
  changed = false;
  programs = -1;
  added = 0;
  gate = 0;
  audio = "";
  pendingAudio = "";
  gap = 0;

  describe() {
    return [
      "gate " + this.gate,
      this.ghost ? "ghost visible" : "ghost hidden",
      this.changed && "scenery update",
      this.added && "+" + this.added + " shader programs",
      this.audio,
      "CPU " + this.cpu.toFixed(1) + "ms",
    ].filter(Boolean).join(", ");
  }
}

// Opt-in only. Retain fixed-size histograms, never a trace of player inputs.
class RunFrames {
  private slow: { at: number; ms: number; detail: string }[] = [];
  private bins = new Uint32Array(501);
  private draws = 0;
  private triangles = 0;
  private peakCalls = 0;
  private peakTriangles = 0;
  private textures = 0;
  private geometries = 0;
  private gpuPeak = 0;
  private leanFrames = 0;
  private width = 0;
  private height = 0;
  private severe=0;
  private missed=0;
  private peakAt = 0;
  private initial = "";
  private startupPeak = 0;
  private transitions: string[] = [];
  frames = 0;
  seconds = 0;
  stalls = 0;
  peak = 0;
  changes = 0;
  profile = "";
  first = "";
  constructor(readonly stage: string, readonly launch: string) {}

  add(
    dt: number,
    profile: string,
    load?: Load,
    gpu = 0,
    lean = false,
    reason = "",
    context?: FrameContext,
  ) {
    const ms = dt * 1000;
    // RAF timestamps can hide a delayed callback. Keep these wall-clock
    // gaps separate from the game's presentation cadence and physics.
    const delay = Math.max(ms, context?.gap ?? 0, context?.cpu ?? 0);
    if (context && delay >= 32 && (this.slow.length < 5 || delay > this.slow[4].ms)) {
      this.slow.push({at: this.seconds, ms: delay, detail: context.describe()});
      this.slow.sort((a,b) => b.ms - a.ms);
      if (this.slow.length > 5) this.slow.pop();
    }
    if (ms > this.peak) this.peakAt = this.seconds;
    if (!this.frames && reason)
      this.initial = "start " + profile + " (" + reason + ")";
    if (this.seconds < 5) this.startupPeak = Math.max(this.startupPeak, ms);
    if (load) {
      const { render, memory } = load.info;
      this.draws += render.calls;
      this.triangles += render.triangles;
      this.peakCalls = Math.max(this.peakCalls, render.calls);
      this.peakTriangles = Math.max(this.peakTriangles, render.triangles);
      this.textures = Math.max(this.textures, memory.textures);
      this.geometries = Math.max(this.geometries, memory.geometries);
      this.gpuPeak = Math.max(this.gpuPeak, gpu);
      this.width = load.domElement.width;
      this.height = load.domElement.height;
      if (lean) this.leanFrames++;
      if (
        this.profile &&
        this.profile !== profile &&
        this.transitions.length < 8
      )
        this.transitions.push(
          this.seconds.toFixed(1) +
            "s " +
            profile +
            (reason ? " (" + reason + ")" : ""),
        );
    }
    this.frames++;
    this.seconds += dt;
    this.bins[Math.min(500, Math.round(ms))]++;
    if(ms>33.4)this.missed++;
    if(ms>100)this.severe++;
    if (ms > 50) this.stalls++;
    this.peak = Math.max(ms, this.peak);
    if (this.profile && this.profile !== profile) this.changes++;
    this.first ||= profile;
    this.profile = profile;
  }

  summary() {
    let left = Math.ceil(this.frames * 0.95);
    const p95 = this.bins.findIndex((count) => (left -= count) <= 0);
    const quality = this.changes
      ? this.first +
        " → " +
        this.profile +
        " (" +
        this.changes +
        (this.changes === 1 ? " change)" : " changes)")
      : this.profile;
    return (
      this.stage +
      " · " +
      Math.round(this.seconds) +
      "s · " +
      Math.round(this.frames / this.seconds) +
      " fps · p95 " +
      p95 +
      (p95 === 500 ? "+" : "") +
      " ms · " +
      this.stalls +
      (this.stalls === 1 ? " stall · peak " : " stalls · peak ") +
      Math.round(this.peak) +
      " ms · " +
      quality +
      (this.width
        ? [
            "first 5s peak " + Math.round(this.startupPeak) + " ms",
            this.width + "×" + this.height,
            "draws avg/peak " +
              Math.round(this.draws / this.frames) +
              "/" +
              this.peakCalls,
            "triangles avg/peak " +
              Math.round(this.triangles / this.frames) +
              "/" +
              this.peakTriangles,
            "peak textures " +
              this.textures +
              ", geometries " +
              this.geometries,
            "sampled GPU peak " +
              (this.gpuPeak ? this.gpuPeak.toFixed(1) + " ms" : "unavailable"),
            "lean " + Math.round((100 * this.leanFrames) / this.frames) + "%",
            "over 33/100 ms "+this.missed+"/"+this.severe,
            "peak at " + this.peakAt.toFixed(1) + "s",
            ...(this.initial ? [this.initial] : []),
            ...this.transitions,
          ]
            .map((part) => " · " + part)
            .join("")
        : "") +
      this.launch +
      this.slow.map(({at, ms, detail}) =>
        " · slow " + at.toFixed(2) + "s " + Math.round(ms) + "ms (" + detail + ")"
      ).join("")
    );
  }
}

export class SessionPerformance {
  private runs: RunFrames[] = [];
  private current?: RunFrames;
  private skip = true;
  private setup = "";
  private frame = new FrameContext();
  private countdownGaps: number[] = [];
  private launch = "";

  beginFrame(now: number) {
    const f = this.frame;
    f.gap = f.last ? now - f.last : 0;
    f.started = f.last = now;
  }

  audioEvent(event: string) {
    const f = this.frame;
    if (f.pendingAudio.length < 64)
      f.pendingAudio = f.pendingAudio ? f.pendingAudio + " + " + event : event;
  }

  endFrame(
    now: number,
    ghost: boolean,
    scenery: number,
    programs: number,
    gate: number,
    phase: "countdown" | "go" | "race" = "race",
  ) {
    const f = this.frame;
    f.cpu = now - f.started;
    f.ghost = ghost;
    f.changed = f.scenery !== scenery;
    f.scenery = scenery;
    f.added = f.programs < 0 ? 0 : Math.max(0, programs - f.programs);
    f.programs = programs;
    f.gate = gate;
    f.audio = f.pendingAudio;
    f.pendingAudio = "";
    if (phase === "countdown" && f.gap > 0) {
      if (this.countdownGaps.length === 4) this.countdownGaps.shift();
      this.countdownGaps.push(Math.round(f.gap));
    } else if (phase === "go") {
      const gaps = [...this.countdownGaps, Math.round(f.gap)];
      this.launch = " · countdown → GO gaps " + gaps.join("/") +
        " ms · GO (" + f.describe() + ")";
    }
  }

  built(elapsed: number, longest: number) {
    this.setup =
      " · stage build " +
      Math.round(elapsed) +
      " ms, longest task " +
      Math.round(longest) +
      " ms";
  }

  interrupt() {
    this.countdownGaps.length = 0;
    this.launch = "";
    this.frame = new FrameContext();
    this.skip = true;
  }
  start() {
    this.current = undefined;
    this.interrupt();
  }

  sample(
    dt: number,
    stage: string,
    profile: string,
    load?: Load,
    gpu?: number,
    lean?: boolean,
    reason?: string,
  ) {
    // The first interval after resuming includes time outside the race.
    if (this.skip) {
      this.skip = false;
      return;
    }
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (!this.current) {
      this.current = new RunFrames(stage + this.setup, this.launch);
      this.runs.unshift(this.current);
      if (this.runs.length > 12) this.runs.pop();
    }
    this.current.add(dt, profile, load, gpu, lean, reason, this.frame);
  }

  report() {
    return this.runs.map((run) => run.summary()).join("\n");
  }
}
