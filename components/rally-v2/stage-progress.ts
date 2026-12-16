import { gateRadius } from "../rally-core/course-width";
import { firstSplit, secondSplit } from "./sector-layout";
import {
  advanceCheckpoints,
  CheckpointNotifications,
  type RunReason,
  type CheckpointNotice,
  type Point,
} from "../rally-core/checkpoints";
import type { CheckpointEffects } from "../rally-core/checkpoint-effects";
export class StageProgress {
  constructor(
    private callbacks: {
      practice?: (r: RunReason[]) => void;
      checkpoints?: (items: CheckpointNotice[]) => void;
    },
  ) {}
  checkpoint = 0;
  readonly sectorGates: number[] = [];
  splitReference: (number | undefined)[] = [];
  readonly reasons: RunReason[] = [];
  get cleanRun() {
    return !this.reasons.length;
  }
  private notifications = new CheckpointNotifications();
  reset() {
    this.checkpoint = 0;
    this.sectorGates.length = 0;
    this.splitReference = [];
    this.reasons.length = 0;
    this.notifications.clear();
  }
  markPractice(reason: RunReason) {
    if (!this.reasons.includes(reason)) {
      this.reasons.push(reason);
      this.callbacks.practice?.([...this.reasons]);
    }
  }

  advance(
    points: Point[],
    checkpoints: number[],
    from: Point,
    to: Point,
    time: number,
    effects: Pick<CheckpointEffects, "emit">,
  ) {
    const passage = advanceCheckpoints(
      points,
      checkpoints,
      this.checkpoint,
      from,
      to,
      time,
      false,
      false,
      gateRadius,
    );
    this.checkpoint = passage.cursor;
    if (passage.events.length) {
      if (passage.events.some((e) => e.outcome === "missed"))
        this.markPractice("missed-checkpoint");
      effects.emit(passage.events);
      for (const event of passage.events) {
        if (event.outcome !== "accepted") continue;
        if (
          event.checkpoint === firstSplit ||
          event.checkpoint === secondSplit
        ) {
          if (
            this.sectorGates.length ===
            (event.checkpoint === firstSplit ? 0 : 1)
          ) {
            event.sectorTime = event.time - (this.sectorGates.at(-1) ?? 0);
            this.sectorGates.push(event.time);
          }
        }
        const reference = this.splitReference[event.checkpoint - 1];
        if (this.cleanRun && reference !== undefined)
          event.delta = event.time - reference;
      }
      this.notifications.push(passage.events);
      this.callbacks.checkpoints?.([...this.notifications.items]);
    }
    return passage.finished;
  }
  tick(dt: number, paused: boolean) {
    if (this.notifications.tick(dt, paused))
      this.callbacks.checkpoints?.([...this.notifications.items]);
  }
}
