import type { RallyWorld } from "./world";
import { rampHeight } from "../rally-core/jumps";
import type { StageSession } from "./stage-session";
import type { StageProgress } from "./stage-progress";
import type { CameraRig } from "./camera-rig";
import type { RaceSimulation } from "./race-simulation";
import type { SeasonalPresentation } from "./presentation";
import type { CodriverSession } from "./codriver-session";

export class CheckpointRecovery {
  constructor(
    private world: RallyWorld,
    private stage: StageSession,
    private progress: StageProgress,
    private rig: CameraRig,
    private simulation: RaceSimulation,
    private presentation: SeasonalPresentation,
    private codriver: CodriverSession,
  ) {}
  resetPosition() {
    this.rig?.reset();
    this.world.crest?.reset();
    this.simulation?.reset();

    this.presentation?.recover();
    this.stage.effects.surface.drag.reset();
    if (this.world.mode === "race" && !this.world.selection.yard) {
      this.progress.markPractice("car-recovered");
      this.world.time += 1.5;
      this.world.recoveryPenalty += 1.5;
      this.world.callbacks.pad(
        `RECOVER +1.50s · Total penalty +${this.world.recoveryPenalty.toFixed(2)}s · Practice run`,
      );
    }
    const idx =
      this.world.mode === "garage" && !this.world.selection.yard
        ? this.parkingSpot()
        : this.world.checkpoint
          ? this.world.checkpoints[this.world.checkpoint - 1]
          : 0;
    const p = this.world.points[idx],
      next = this.world.points[Math.min(idx + 3, (this.world.points.length - 1))];
    this.world.vehicle.position.copy(p);
    this.world.vehicle.position.y = rampHeight(idx, this.stage.ramps) + 0.08;
    this.world.angle = Math.atan2(next.x - p.x, next.z - p.z);
    this.world.vehicle.rotation.set(0, this.world.angle, 0, "XYZ");
    this.world.velocity.set(0, 0, 0);
    this.world.gear = 1;
    this.world.rpm = 950;
    this.world.limited = false;

    this.codriver.recover();
  }

  // Stay clear of the timing line, puddles and the first jump. The race
  // always resets to index zero in countdown, including reverse routes.
  private parkingSpot() {
    const { points } = this.world;
    for (let i = 1; i < Math.min(32, points.length - 3); i++) {
      const p = points[i];
      if (p.distanceTo(points[0]) < 13) continue;
      if (
        this.stage.ramps.some((r) => Math.abs(i - r.index) < (r.half ?? 12) + 5)
      )
        continue;
      if (
        this.stage.effects.surface.puddles.some(
          (pool) =>
            Math.hypot(pool.x - p.x, pool.z - p.z) <
            Math.max(pool.rx, pool.rz) + 3,
        )
      )
        continue;
      return i;
    }
    return 0;
  }
}
