// Give the browser a new task for input and painting once a slice has
// consumed its budget. Small phases share a task to avoid timer clamping.
export async function runStageWork(
  phases: Generator<string, void>,
  current: () => boolean,
  report: (phase: string) => void,
  measure?: (elapsed: number, longest: number) => void,
) {
  if (!current()) return false;
  const launch = performance.now();
  let start = launch,
    longest = 0;
  for (const phase of phases) {
    if (!current()) return false;
    const slice = performance.now() - start;
    if (slice < 8) continue;
    longest = Math.max(longest, slice);
    report(phase);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (!current()) return false;
    start = performance.now();
  }
  if (!current()) return false;
  if (measure) {
    const end = performance.now();
    measure(end - launch, Math.max(longest, end - start));
  }
  return true;
}
