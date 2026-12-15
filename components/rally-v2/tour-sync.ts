import { readPreference, savePreference } from "./preferences";
import type { RaceResult } from "./score";

type Job = { run: string; body: string; expires: number };
const key = "pending-tour-v1";
function restore(): Job[] {
  try {
    const value = JSON.parse(readPreference(key) ?? "[]");
    return Array.isArray(value)
      ? value
          .filter(
            (j) =>
              j &&
              typeof j.run === "string" &&
              typeof j.body === "string" &&
              j.expires > Date.now(),
          )
          .slice(-14)
      : [];
  } catch {
    return [];
  }
}
let jobs: Job[] | undefined;
let active: Promise<void> | undefined;
// Never bypass a failed leg. Later legs must reach the server in order.
// A lost response is retried with the same token and frozen request body.

const receipts = new Map<string, boolean>();
function persist() {
  savePreference(key, JSON.stringify(jobs));
}
async function drain() {
  const queue = (jobs ??= restore());
  while (queue.length) {
    const job = queue[0];
    if (job.expires > Date.now()) {
      try {
        const response = await fetch("/api/rally/leaderboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: job.body,
          signal: AbortSignal.timeout(12000),
        });
        if (response.ok) {
          const data = await response.json();
          if (!data.saved) return;
          receipts.set(job.run, data.counted !== false);
        } else if (![400, 403, 409, 413].includes(response.status)) return;
      } catch {
        return;
      }
    }
    if (!receipts.has(job.run)) receipts.set(job.run, false);
    if (receipts.size > 21) receipts.delete(receipts.keys().next().value!);
    queue.shift();
    persist();
  }
}
export function flushTour() {
  if (!jobs?.length && !active) jobs = restore();
  if (!jobs?.length) return Promise.resolve();
  return (active ??= drain().finally(() => {
    active = undefined;
  }));
}
export async function submitLeg(result: RaceResult, name: string) {
  const run = await result.run;
  if (!run) return false;
  jobs ??= restore();
  if (!receipts.has(run) && !jobs.some((j) => j.run === run)) {
    const { time, trace, replay } = result;
    const body = JSON.stringify({
      edition: "v2",
      run,
      name: name.trim(),
      time,
      trace,
      replay,
    });
    if (jobs.length >= 14) return false;
    jobs.push({ run, body, expires: Date.now() + 1800000 });
    persist();
  }
  await flushTour();
  return receipts.get(run) === false ? "unranked" : receipts.get(run) === true;
}
