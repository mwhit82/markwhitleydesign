// Give the browser a new task for input and painting once a slice has
// consumed its budget. Small phases share a task to avoid timer clamping.
export async function runStageWork(
  phases: Generator<string, void>,
  current: () => boolean,
  report: (phase: string) => void,
) {
  if (!current()) return false;
  let start = performance.now();
  for (const phase of phases) {
    if (!current()) return false;
    if (performance.now() - start < 8) continue;
    report(phase);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (!current()) return false;
    start = performance.now();
  }
  return current();
}
