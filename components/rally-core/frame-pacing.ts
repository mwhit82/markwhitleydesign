/** Keep a stable presentation deadline; late callbacks must not shift every later frame. */
export function pacedFrame(
  now: number,
  previous: number,
  interval: number,
  align = false,
) {
  const elapsed = now - previous;
  // V2 anchors to the display phase at launch and after long interruptions.
  // Otherwise even a tiny timing fluctuation can alternate 8 and 25 ms gaps.
  if (align && (!previous || elapsed > 250)) return now;
  if (elapsed < interval - 2) return null;
  const next =
    previous + Math.max(1, Math.floor((elapsed + 2) / interval)) * interval;
  // Follow slow refresh drift only when a tick lands near the deadline.
  // Preserve the alternating cadence on non-divisible refresh rates.
  const error = now - next;
  return align && Math.abs(error) < 1.8 ? next + error * 0.18 : next;
}
