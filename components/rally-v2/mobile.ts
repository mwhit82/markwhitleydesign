// Decide once, before allocating the WebGL context. A paired mouse can change
// the primary pointer on a tablet, and the viewport changes during rotation.
export function mobileDevice(
  coarse: boolean,
  touchPoints: number,
  userAgent: string,
  shortSide: number,
) {
  return (
    coarse ||
    (touchPoints > 0 &&
      (/iPhone|iPad|iPod|Android|Mobile|Macintosh/i.test(userAgent) ||
        shortSide <= 600))
  );
}

export function mobileRendering() {
  const query = new URLSearchParams(location.search);
  return (
    (query.has("visualQA") && query.has("mobile")) ||
    mobileDevice(
      matchMedia("(pointer: coarse)").matches,
      navigator.maxTouchPoints,
      navigator.userAgent,
      Math.min(screen.width, screen.height),
    )
  );
}

// Only the 3D buffer is scaled. The HUD and controls stay at native resolution.
export function mobileRatio(
  width: number,
  height: number,
  high: boolean,
  lean: boolean,
) {
  const pixels = lean ? 170000 : high ? 450000 : 300000;
  return Math.min(
    lean ? 0.68 : high ? 1 : 0.88,
    Math.sqrt(pixels / Math.max(1, width * height)),
  );
}

// Stay down for the rest of the session, including restarts and stage changes.
// A single loading hitch or a gap while the page is hidden shouldn't trigger it.
export class MobileBudget {
  private elapsed = 0;
  private frames = 0;
  private missed = 0;
  private stalls = 0;

  sample(dt: number, tier: number) {
    if (tier === 2 || dt <= 0 || dt >= 1) return tier;
    this.elapsed += Math.min(dt, 0.1);
    this.frames++;
    if (dt > 0.021) this.missed++;
    if (dt > 0.045) this.stalls++;
    if (this.elapsed < 0.65 && this.stalls < 3) return tier;
    const slow = this.stalls >= 3 || this.missed > this.frames * 0.2;
    this.elapsed = this.frames = this.missed = this.stalls = 0;
    return slow ? 2 : tier;
  }
}
