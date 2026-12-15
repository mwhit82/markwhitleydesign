import type { WebGLRenderer } from "three";

type Load = Pick<WebGLRenderer, "info" | "domElement">;
// Opt-in only. Retain fixed-size histograms, never a trace of player inputs.
class RunFrames {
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
  constructor(readonly stage: string) {}

  add(
    dt: number,
    profile: string,
    load?: Load,
    gpu = 0,
    lean = false,
    reason = "",
  ) {
    const ms = dt * 1000;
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
        : "")
    );
  }
}

export class SessionPerformance {
  private runs: RunFrames[] = [];
  private current?: RunFrames;
  private skip = true;
  private setup = "";

  built(elapsed: number, longest: number) {
    this.setup =
      " · stage build " +
      Math.round(elapsed) +
      " ms, longest task " +
      Math.round(longest) +
      " ms";
  }

  interrupt() {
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
      this.current = new RunFrames(stage + this.setup);
      this.runs.unshift(this.current);
      if (this.runs.length > 12) this.runs.pop();
    }
    this.current.add(dt, profile, load, gpu, lean, reason);
  }

  report() {
    return this.runs.map((run) => run.summary()).join("\n");
  }
}
