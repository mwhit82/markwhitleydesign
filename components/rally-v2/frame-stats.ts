import type { RallyWorld } from "./world";
import type { ReplayPlayback } from "./replay-playback";
import type { RaceFlow } from "./race-flow";
import type { CodriverSession } from "./codriver-session";

export class FrameStats {
  private lastReport = 0;
  constructor(
    private world: RallyWorld,
    private playback: ReplayPlayback,
    private codriver: CodriverSession,
    private flow: RaceFlow,
  ) {}

  invalidate() {
    this.lastReport = -Infinity;
  }

  publish(now: number, dt: number, recordedSpeed?: number) {
    if (
      now - this.lastReport > 70 ||
      (this.playback.watching && this.world.replayClock <= dt)
    ) {
      this.lastReport = now;
      const w = this.world;
      const index = w.mode === "race" ? this.flow.paceIndex() : undefined;
      w.callbacks.stats({
        playhead: this.playback.watching ? w.replayClock : undefined,
        turn: this.codriver.guidance(),
        delta: this.flow.liveDelta(index),
        ...(w.mode === "countdown" && { gear: w.gear }),
        ...(w.mode === "race" && {
          goldDelta: this.flow.goldDelta(index),
          splitSource: w.challenge
            ? "challenge"
            : w.ghostSource === "rival" || w.ghostSource === "leader"
              ? w.ghostSource
              : "best",
          gear:
            w.velocity.x * Math.sin(w.angle) +
              w.velocity.z * Math.cos(w.angle) <
            -0.8
              ? "R"
              : w.gear,
        }),
        time: w.time,
        speed: Math.round((recordedSpeed ?? w.velocity.length()) * 4),
        rpm: Math.round(w.rpm / 50) * 50,
        limited: w.limited,
        progress: w.checkpoint / w.checkpoints.length,
        count: Math.ceil(w.countdown),
      });
    }
  }
}
