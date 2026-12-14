import type { RaceResult } from "../rally/leaderboard";

export function validAlias(name: string) {
  return /^[\p{L}\p{N} _.-]{2,20}$/u.test(name.trim());
}
export function driverAlias() {
  try {
    const saved = localStorage.getItem("rally2:name")?.trim();
    if (saved && validAlias(saved)) return saved;
  } catch {}
  const generated = "Driver " + Math.floor(10000 + Math.random() * 90000);
  try {
    localStorage.setItem("rally2:name", generated);
  } catch {}
  return generated;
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
