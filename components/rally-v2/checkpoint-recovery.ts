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
    const idx = this.world.checkpoint
      ? this.world.checkpoints[this.world.checkpoint - 1]
      : 0;
    const p = this.world.points[idx],
      next = this.world.points[Math.min(idx + 3, 650)];
    this.world.vehicle.position.copy(p);
    this.world.vehicle.position.y = rampHeight(idx, this.stage.ramps) + 0.08;
    this.world.angle = Math.atan2(next.x - p.x, next.z - p.z);
    this.world.vehicle.rotation.set(0, this.world.angle, 0, "XYZ");
    this.world.velocity.set(0, 0, 0);
    this.world.rpm = 950;
    this.world.limited = false;

    this.codriver.recover();
  }
}
