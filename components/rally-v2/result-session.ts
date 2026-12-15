import { submitLeg, flushTour } from "./tour-sync";
import { recordFinish } from "./competition";
import { startRun, recordTime, type RaceResult, type ScoreSave } from "./score";
import type { RallyWorld } from "./world";

export type ResultsState = {
  result: RaceResult | null;
  report?: ReturnType<typeof recordFinish>;
  save?: ScoreSave;
};
type Finish = NonNullable<RallyWorld["callbacks"]["finish"]>;

export class ResultSession {
  private run: Promise<string | null> = Promise.resolve(null);
  private current?: RaceResult;
  private cup = false;
  private retry = false;
  private name = "";
  constructor(private update: (state: ResultsState) => void) {}
  private report?: ResultsState["report"];

  reset() {
    this.current = undefined;
    this.report = undefined;
    this.run = Promise.resolve(null);
    this.update({ result: null });
  }
  start(
    world: Pick<RallyWorld, "selection" | "selected">,
    cup: boolean,
    retry = false,
  ) {
    this.reset();
    this.cup = cup;
    this.retry = retry;
    this.run = startRun(world.selection, world.selected, cup, retry);
  }
  finish(
    world: Parameters<typeof recordFinish>[0] & { recoveryPenalty: number },
    name: string,
    ...[time, trace, replay, eligibility]: Parameters<Finish>
  ) {
    if (this.current) return;
    const result: RaceResult = {
      time,
      trace,
      replay,
      ...eligibility,
      penalty: world.recoveryPenalty,
      run: this.run,
    };
    this.current = result;
    this.name = name;
    if (!result.eligible || !trace.length) {
      this.update({ result });
      return;
    }
    this.report = recordFinish(world, time, trace, this.cup, this.retry);
    void this.publish(result);
  }
  reconnect = () => {
    if (this.current && this.report?.advanced) void this.publish(this.current);
    else void flushTour();
  };
  publish = async (attempt: RaceResult) => {
    if (this.current !== attempt || !attempt.eligible || !attempt.trace.length)
      return;
    const report = this.report;
    this.update({
      result: attempt,
      report,
      save: { attempt, status: "saving" },
    });
    const saved = report?.advanced
      ? await submitLeg(attempt, this.name)
      : await recordTime(attempt, this.name);
    const retryable = await attempt.run;
    if (this.current !== attempt) return;
    this.update({
      result: attempt,
      report,
      save: {
        attempt,
        status:
          saved === "unranked"
            ? "unranked"
            : saved
              ? "saved"
              : retryable
                ? "failed"
                : "offline",
      },
    });
  };
}
