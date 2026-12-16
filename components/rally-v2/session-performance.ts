import type { WebGLRenderer } from "three";

import {
  BrowserProbes,
  StageTimings,
  type SlowFrame,
} from "./performance-probes";

type Load = Pick<WebGLRenderer, "info" | "domElement">;
// Snapshot the work submitted before a slow interval. A new program count
// signals new shader programs, not a measurement of driver compile time.
class FrameContext {
  started = 0;
  last = 0;
  cpu = 0;
  sceneStart = 0;
  renderStart = -1;
  callbackDelay = 0;
  draws = 0;
  triangles = 0;
  ghost = false;
  scenery = -1;
  changed = false;
  programs = -1;
  added = 0;
  gate = 0;
  audio = "";
  pendingAudio = "";
  gap = 0;
  weather = 0;
  wake = 0;
  shadows = false;

  describe() {
    return [
      "gate " + this.gate,
      this.ghost ? "ghost visible" : "ghost hidden",
      this.changed && "scenery update",
      this.added && "+" + this.added + " shader programs",
      this.audio,
      this.weather && this.weather + " weather particles",
      this.wake && this.wake + " wake instances",
      this.shadows && "shadows",
      "CPU " + this.cpu.toFixed(1) + "ms",
      this.renderStart >= 0 &&
        "update/scene/render " +
          this.sceneStart.toFixed(1) +
          "/" +
          (this.renderStart - this.sceneStart).toFixed(1) +
          "/" +
          (this.cpu - this.renderStart).toFixed(1) +
          "ms",
      this.draws && this.draws + " draws " + this.triangles + " tris",
    ]
      .filter(Boolean)
      .join(", ");
  }
}

// Opt-in only. Retain fixed-size histograms, never a trace of player inputs.
class RunFrames {
  private slow: SlowFrame[] = [];
  private weather = 0;
  private wake = 0;
  private revisions = 0;
  private shadows = false;
  private resources = "";
  private heap = "";
  private firstHeap = "";
  private firstResources = "";
  private sampleHeap() {
    const bytes = (
      performance as Performance & { memory?: { usedJSHeapSize: number } }
    ).memory?.usedJSHeapSize;
    return bytes ? Math.round(bytes / 1048576) + " MiB" : "";
  }
  private lastHeapSample = -1;
  private bins = new Uint32Array(501);
  private draws = 0;
  private triangles = 0;
  private peakCalls = 0;
  private peakTriangles = 0;
  private lastTextures = 0;
  private lastGeometries = 0;
  private textures = 0;
  private geometries = 0;
  private gpuPeak = 0;
  private leanFrames = 0;
  private width = 0;
  private height = 0;
  private severe = 0;
  private missed = 0;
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
  constructor(
    readonly stage: string,
    readonly launch: string,
    private browser: BrowserProbes,
  ) {}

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
    if (
      context &&
      delay >= 32 &&
      (this.slow.length < 5 || delay > this.slow[4].ms)
    ) {
      const frame = {
        at: this.seconds,
        ms: delay,
        detail: context.describe() +
          ", callback lag " + context.callbackDelay.toFixed(1) +
          "ms, between callbacks after CPU " + Math.max(0, context.gap - context.cpu).toFixed(1) + "ms",
        events: [],
      };
      this.browser.track(
        frame,
        context.started - (context.gap || ms),
        context.started,
      );
      this.slow.push(frame);
      this.slow.sort((a, b) => b.ms - a.ms);
      if (this.slow.length > 5) this.slow.pop();
    }
    if (context) {
      this.weather = Math.max(this.weather, context.weather);
      this.wake = Math.max(this.wake, context.wake);
      this.shadows ||= context.shadows;
      if (context.changed) this.revisions++;
    }
    if (ms > this.peak) this.peakAt = this.seconds;
    if (!this.frames && reason)
      this.initial = "start " + profile + " (" + reason + ")";
    if (this.seconds < 5) this.startupPeak = Math.max(this.startupPeak, ms);
    if (load) {
      const { render, memory } = load.info;
      if (Math.floor(this.seconds) !== this.lastHeapSample) {
        this.lastHeapSample = Math.floor(this.seconds);
        this.heap = this.sampleHeap();
        this.firstHeap ||= this.heap;
      }
      if (
        !this.frames ||
        this.lastTextures !== memory.textures ||
        this.lastGeometries !== memory.geometries
      ) {
        this.lastTextures = memory.textures;
        this.lastGeometries = memory.geometries;
        this.resources = memory.textures + "/" + memory.geometries;
        this.firstResources ||= this.resources;
      }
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
    if (ms > 33.4) this.missed++;
    if (ms > 100) this.severe++;
    if (ms > 50) this.stalls++;
    this.peak = Math.max(ms, this.peak);
    if (this.profile && this.profile !== profile) this.changes++;
    this.first ||= profile;
    this.profile = profile;
  }

  get memory() {
    return this.resources + (this.heap ? " (" + this.heap + ")" : "");
  }

  get worst() {
    const slow = this.slow[0];
    return slow
      ? { ms: slow.ms, at: slow.at, detail: slow.detail }
      : { ms: this.peak, at: this.peakAt, detail: "" };
  }

  get p95() {
    let left = Math.ceil(this.frames * 0.95);
    return this.bins.findIndex((count) => (left -= count) <= 0);
  }

  summary() {
    const p95 = this.p95;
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
            "textures/geometries " +
              this.firstResources +
              " → " +
              this.resources,
            "JS heap " +
              (this.heap ? this.firstHeap + " → " + this.heap : "unavailable"),
            "peak weather particles " +
              this.weather +
              ", wake instances " +
              this.wake +
              ", scenery updates " +
              this.revisions +
              ", shadow map " +
              (this.shadows ? "on" : "off"),
            "sampled GPU peak " +
              (this.gpuPeak ? this.gpuPeak.toFixed(1) + " ms" : "unavailable"),
            "lean " + Math.round((100 * this.leanFrames) / this.frames) + "%",
            "over 33/100 ms " + this.missed + "/" + this.severe,
            "peak at " + this.peakAt.toFixed(1) + "s",
            ...(this.initial ? [this.initial] : []),
            ...this.transitions,
          ]
            .map((part) => " · " + part)
            .join("")
        : "") +
      this.launch +
      this.slow
        .map(
          ({ at, ms, detail, events }) =>
            " · slow " +
            at.toFixed(2) +
            "s " +
            Math.round(ms) +
            "ms (" +
            [detail, ...events].join(", ") +
            ")",
        )
        .join("")
    );
  }
}

export class SessionPerformance {
  private runs: RunFrames[] = [];
  private browser = new BrowserProbes();
  private tour = new Map<number, RunFrames>();
  private leg = 0;
  private attempts = new Map<number, number>();
  timings = new StageTimings();

  newStage() {
    this.setup = "";
    this.timings = new StageTimings();
    return this.timings;
  }

  newTour() {
    this.tour.clear();
    this.attempts.clear();
  }

  championshipStage(leg: number) {
    this.leg = leg;
    this.attempts.set(leg, (this.attempts.get(leg) ?? 0) + 1);
  }

  finish() {
    if (this.leg && this.current) this.tour.set(this.leg, this.current);
  }

  environment(weather: number, wake: number, shadows: boolean) {
    this.frame.weather = weather;
    this.frame.wake = wake;
    this.frame.shadows = shadows;
  }

  dispose() {
    this.browser.dispose();
  }
  private current?: RunFrames;
  private skip = true;
  private setup = "";
  private frame = new FrameContext();
  private countdownGaps: number[] = [];
  private launch = "";

  beginFrame(now: number, timestamp = now) {
    const f = this.frame;
    f.callbackDelay = Math.max(0, now - timestamp);
    f.gap = f.last ? now - f.last : 0;
    f.started = f.last = now;
  }

  submission(
    sceneStart: number,
    renderStart: number,
    draws: number,
    triangles: number,
  ) {
    const f = this.frame;
    // The following beginFrame advances started before we report this gap.
    f.sceneStart = sceneStart - f.started;
    f.renderStart = renderStart - f.started;
    f.draws = draws;
    f.triangles = triangles;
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
      this.launch =
        " · countdown → GO gaps " +
        gaps.join("/") +
        " ms · GO (" +
        f.describe() +
        ")";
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
    this.leg = 0;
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
      this.current = new RunFrames(
        stage + this.setup + this.timings.describe(),
        this.launch,
        this.browser,
      );
      this.runs.unshift(this.current);
      if (this.runs.length > 12) this.runs.pop();
    }
    this.current.add(dt, profile, load, gpu, lean, reason, this.frame);
  }

  private support() {
    return (
      "Browser events " + (this.browser.support.join(", ") || "unavailable")
    );
  }

  tourReport() {
    this.browser.flush();
    const legs = [...this.tour].sort(([a], [b]) => a - b);
    if (!legs.length) return "";
    const lines = [
      "World tour · " +
        legs.length +
        "/7 stages captured · latest finish per stage",
      this.support() + " · events overlapping slow frames only",
      "End textures/geometries (sampled JS heap where available) " +
        legs.map(([n, r]) => n + "=" + r.memory).join(" → "),
    ];
    const first = legs[0][1],
      last = legs[legs.length - 1][1];
    if (legs.length > 1) {
      lines.push(
        "First → last · p95 " +
          first.p95 +
          " → " +
          last.p95 +
          " ms · fps " +
          Math.round(first.frames / first.seconds) +
          " → " +
          Math.round(last.frames / last.seconds) +
          " · quality " +
          first.profile +
          " → " +
          last.profile,
      );
    }
    lines.push(
      "Stalls " +
        legs.reduce((n, [, r]) => n + r.stalls, 0) +
        " · p95 by stage (ms) " +
        legs.map(([, r]) => r.p95).join(" → "),
    );
    lines.push(
      "Worst intervals",
      ...[...legs]
        .sort((a, b) => b[1].worst.ms - a[1].worst.ms)
        .slice(0, 3)
        .map(([n, r]) => {
          const { at, ms, detail } = r.worst;
          return (
            "#" +
            n +
            " " +
            r.stage.split(" · ")[0] +
            " " +
            Math.round(ms) +
            "ms at " +
            at.toFixed(2) +
            "s" +
            (detail ? " · " + detail : "")
          );
        }),
    );
    return lines
      .concat(
        legs.map(
          ([n, r]) =>
            "#" +
            n +
            " (" +
            this.attempts.get(n) +
            " start" +
            (this.attempts.get(n) === 1 ? "" : "s") +
            ") " +
            r.summary(),
        ),
      )
      .join("\n");
  }

  report() {
    const tour = this.tourReport();
    const completed = new Set(this.tour.values());
    const other = this.runs.filter((r) => !completed.has(r));
    if (tour) return [tour, ...other.map((r) => r.summary())].join("\n");
    return other
      .map((run) => run.summary() + " · " + this.support())
      .join("\n");
  }
}
