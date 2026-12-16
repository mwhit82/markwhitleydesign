// Created only for opt-in diagnostics. Parallel waits overlap, so phase times
// describe individual operations rather than a sum of the stage build time.
export class StageTimings {
  private times = new Map<string, number>();
  towers = 0;
  carReuse?: boolean;
  textureWork = "";

  timer(label: string) {
    const start = performance.now();
    return () => this.times.set(label, performance.now() - start);
  }

  // Measure only generator work, excluding yield-to-browser delays.
  *measure(work: Generator<string, void>) {
    let part = "route";
    try {
      while (true) {
        const start = performance.now();
        const step = work.next();
        this.times.set(
          part,
          (this.times.get(part) ?? 0) + performance.now() - start,
        );
        if (step.done) return;
        const phase = step.value;
        if (phase === "Painting the road") part = "road";
        if (phase === "Placing trackside details") part = "trackside";
        if (phase === "Shaping terrain") part = "terrain";
        if (phase === "Setting up the service park") part = "service";
        if (phase === "Lighting the stage") part = "lighting";
        if (phase === "Preparing paint and reflections") part = "finish";
        if (phase === "Planting the roadside") part = "assembly";
        yield phase;
      }
    } finally {
      work.return();
    }
  }

  describe() {
    if (!this.times.size) return "";
    const phases = Array.from(
      this.times,
      ([key, ms]) => key + " " + Math.round(ms),
    );
    return (
      " · load ms (overlapping) " +
      phases.join(", ") +
      " · floodlight towers " +
      this.towers +
      (this.carReuse === undefined
        ? ""
        : this.carReuse
          ? " · car reused"
          : " · car decoded") +
      this.textureWork
    );
  }
}

type Interval = { start: number; end: number; kind: string };
export type SlowFrame = {
  at: number;
  ms: number;
  detail: string;
  events: string[];
};

// Performance entries arrive asynchronously. Match by timestamp in either
// order. Never retain URLs, resource names, script attribution or inputs.
export class BrowserProbes {
  private observer?: PerformanceObserver;
  private recent: Interval[] = [];
  private gaps: { start: number; end: number; frame: SlowFrame }[] = [];
  readonly support: string[] = [];

  constructor() {
    if (
      typeof PerformanceObserver === "undefined" ||
      typeof window === "undefined"
    )
      return;
    const types = PerformanceObserver.supportedEntryTypes ?? [];
    this.observer = new PerformanceObserver((list) =>
      this.record(list.getEntries()),
    );
    for (const type of ["longtask", "long-animation-frame", "resource"]) {
      if (!types.includes(type)) continue;
      try {
        this.observer.observe({ type });
        this.support.push(type);
      } catch {
        /* Optional browser capability. */
      }
    }
  }

  private match(
    gap: { start: number; end: number; frame: SlowFrame },
    event: Interval,
  ) {
    if (
      event.end < gap.start ||
      event.start > gap.end ||
      gap.frame.events.length >= 4
    )
      return;
    gap.frame.events.push(
      event.kind + " " + Math.round(event.end - event.start) + "ms",
    );
  }

  record(entries: PerformanceEntry[]) {
    for (const entry of entries) {
      const resource = entry.entryType === "resource";
      if (resource && entry.duration < 1) continue;
      const kind = resource
        ? "resource " +
          ((entry as PerformanceResourceTiming).initiatorType || "other")
        : entry.entryType;
      const event = {
        start: entry.startTime,
        end: entry.startTime + entry.duration,
        kind,
      };
      for (const gap of this.gaps) this.match(gap, event);
      this.recent.push(event);
      if (this.recent.length > 48) this.recent.shift();
    }
  }

  track(frame: SlowFrame, start: number, end: number) {
    const gap = { frame, start, end };
    for (const entry of this.recent) this.match(gap, entry);
    this.gaps.push(gap);
    if (this.gaps.length > 12) this.gaps.shift();
  }

  flush() {
    if (this.observer) this.record(this.observer.takeRecords());
  }

  dispose() {
    this.observer?.disconnect();
    this.recent.length = this.gaps.length = 0;
  }
}
