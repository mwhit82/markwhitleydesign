// Opt-in only. Retain fixed-size histograms, never a trace of player inputs.
class RunFrames {
  private bins = new Uint32Array(501);
  frames = 0;
  seconds = 0;
  stalls = 0;
  peak = 0;
  changes = 0;
  profile = "";
  first = "";
  constructor(readonly stage: string) {}

  add(dt: number, profile: string) {
    const ms = dt * 1000;
    this.frames++;
    this.seconds += dt;
    this.bins[Math.min(500, Math.round(ms))]++;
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
      ? this.first + " → " + this.profile + " (" + this.changes + (this.changes === 1 ? " change)" : " changes)")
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
      quality
    );
  }
}

export class SessionPerformance {
  private runs: RunFrames[] = [];
  private current?: RunFrames;
  private skip = true;

  interrupt() {
    this.skip = true;
  }
  start() {
    this.current = undefined;
    this.interrupt();
  }

  sample(dt: number, stage: string, profile: string) {
    // The first interval after resuming includes time outside the race.
    if (this.skip) {
      this.skip = false;
      return;
    }
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (!this.current) {
      this.current = new RunFrames(stage);
      this.runs.unshift(this.current);
      if (this.runs.length > 12) this.runs.pop();
    }
    this.current.add(dt, profile);
  }

  report() {
    return this.runs.map((run) => run.summary()).join("\n");
  }
}
