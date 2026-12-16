// Physics and ranked timing share one fixed tick. Bound catch-up work to
// protect mobile devices after a stall, but still charge lost active time.
export class RaceClock {
  static readonly tick = 1 / 60;
  remainder = 0;
  lost = 0;
  reset() {
    this.remainder = this.lost = 0;
  }
  advance(seconds: number) {
    const elapsed = this.remainder + Math.max(0, seconds);
    const ticks = Math.floor(elapsed * 60 + 1e-8);
    this.remainder = Math.max(0, elapsed - ticks * RaceClock.tick);
    this.lost = Math.max(0, ticks - 8) * RaceClock.tick;
    return Math.min(8, ticks);
  }
}
