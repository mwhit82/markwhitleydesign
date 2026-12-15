import type { Eligibility } from "../rally-core/checkpoints";
import type { Replay } from "../rally-core/replay";
import type { StageSelection } from "../rally-core/stages";
import { validAlias } from "./preferences";
export type RaceResult = Eligibility & {
  time: number;
  penalty?: number;
  trace: number[][];
  replay?: Replay;
  run: Promise<string | null>;
};
export type ScoreSave = {
  attempt: RaceResult;
  status: "saving" | "saved" | "failed" | "offline" | "unranked";
};

export async function startRun(
  selection: StageSelection,
  car: number,
  championship: boolean,
  retry = false,
): Promise<string | null> {
  if (selection.yard) return null;
  try {
    const response = await fetch("/api/rally/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        edition: "v2",
        selection,
        car,
        ...(championship ? { championship: true } : {}),
        ...(championship && retry ? { retry: true } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const { run } = await response.json();
    return typeof run === "string" && run.length ? run : null;
  } catch {
    return null;
  }
}

// One job per recorded attempt. Opening the board or looping a replay must
// never consume a second run token.
const attempts = new WeakMap<RaceResult, Promise<boolean>>();
export function recordTime(result: RaceResult, name: string) {
  const existing = attempts.get(result);
  if (existing) return existing;
  if (!result.eligible || !result.trace.length || !validAlias(name))
    return Promise.resolve(false);
  const pending = postTime(result, name)
    .catch(() => false)
    .then((saved) => {
      if (!saved) attempts.delete(result);
      return saved;
    });
  attempts.set(result, pending);
  return pending;
}
async function postTime(result: RaceResult, name: string) {
  const run = await result.run;
  if (!run) return false;
  const response = await fetch("/api/rally/leaderboard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      edition: "v2",
      name: name.trim(),
      run,
      time: result.time,
      trace: result.trace,
      replay: result.replay,
    }),
    signal: AbortSignal.timeout(15000),
  });
  return response.ok && (await response.json()).saved === true;
}
