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

// Keep the same extra corner preview on climbs and across quality changes.
export function raceZoom(mobile: boolean, elevationReveal = 0) {
  return (1.19 - 0.2 * elevationReveal) * (mobile ? 0.94 : 1);
}

// Touch layout is independent from rendering pressure. Only scale WebGL.
export const pixelCaps = [2400000, 1200000, 600000, 300000, 170000];
export function renderRatio(
  width: number,
  height: number,
  tier: number,
  dpr: number,
) {
  return Math.min(
    dpr,
    2,
    Math.sqrt(pixelCaps[tier] / Math.max(1, width * height)),
  );
}

export class MobileBudget {
  reason = "";
  private seconds = 0;
  private frames = 0;
  private late = 0;
  private stalls = 0;
  private slow = 0;
  private good = 0;
  private cooldown = 0;
  private ceiling = 0;
  private steady = 0;
  private headroom = 0;
  private pressure = 0;
  private overloaded = false;
  private retry = 0;
  private sinceDrop = Infinity;
  private holdDetail() {
    // Repeated drops during a long session need more cooling time. Keep
    // recovery quick after an isolated hitch, even across the stage break.
    this.retry = this.sinceDrop < 45 ? 28 : 22;
    this.sinceDrop = 0;
  }
  get lean() {
    return this.overloaded;
  }
  newStage() {
    this.reset();
    // A garage visit doesn't cool the device. Keep the failed quality
    // level locked out until enough active rendering time has passed.
    this.steady = this.pressure = 0;
    this.overloaded = false;
  }
  reset() {
    this.headroom = 0;
    this.seconds =
      this.frames =
      this.late =
      this.stalls =
      this.slow =
      this.good =
        0;
  }
  sample(dt: number, tier: number, gpu = 0) {
    if (dt <= 0) return tier;
    if (dt >= 0.25) {
      // An isolated interruption is not a GPU benchmark, but it also
      // invalidates evidence that the device is ready for a larger canvas.
      this.good = this.headroom = this.steady = 0;
      return tier;
    }
    // A missed budget after a promotion would repeatedly reallocate the canvas.
    // Wait before probing a failed level again. A stable half-refresh
    // cadence with GPU headroom is common in power saving mode.
    const elapsed = dt;
    this.sinceDrop += elapsed;
    if ((this.retry -= dt) <= 0) this.ceiling = 0;
    this.steady =
      Math.abs(dt - 1 / 30) < 0.0016 && gpu < 24 ? this.steady + 1 : 0;
    // A stable 30 Hz cadence can hold its current settings, but it is
    // not evidence that we can afford to double the pixel count.
    if (dt <= 0.019 && gpu < 13) this.headroom++;
    if (this.steady >= 9) dt = 1 / 60;
    this.pressure = Math.max(
      0,
      Math.min(
        36,
        this.pressure +
          (dt > 0.021 || gpu > (this.steady >= 9 ? 24 : 15) ? 1 : -0.25),
      ),
    );
    // Drop minor details first and avoid reallocating the colour buffer
    // while the GPU recovers from a single busy corner.
    if (this.pressure >= 3) this.overloaded = true;
    else if (this.pressure <= 0.5) this.overloaded = false;
    if (gpu > 18 && this.steady < 9) dt = Math.max(dt, 0.023);
    this.cooldown = Math.max(0, this.cooldown - elapsed);
    this.seconds += dt;
    this.frames++;
    if (dt > 0.021) this.late++;
    if (dt > 0.045) this.stalls++;
    // React before the start lights go out on sustained 30–40 fps devices.
    if (
      this.stalls < 3 &&
      this.frames === 12 &&
      this.late >= 9 &&
      this.steady < 9 &&
      tier < 3
    ) {
      this.reset();
      this.ceiling = Math.min(2, tier + 1);
      this.cooldown = 6;
      this.holdDetail();
      this.reason = "9+ late frames in 12";
      return tier + 1;
    }
    if (this.stalls >= 3) {
      this.reset();
      this.cooldown = 8;
      // Severe stalls need the full cooldown even on Performance and Safe.
      this.ceiling = Math.min(pixelCaps.length - 1, tier + 2);
      this.holdDetail();
      this.reason = "3 stalls over 45 ms";
      return Math.min(4, tier + 2);
    }
    if (this.seconds < 0.8) return tier;
    this.slow = this.late > this.frames * 0.18 ? this.slow + 1 : 0;
    // Recover from reduced resolution even with an occasional late frame.
    // Keep the stricter test for High/Ultra and respect the thermal lockout.
    const required = tier >= 3 && !this.stalls ? 0.92 : 0.94;
    this.good =
      !this.stalls && this.headroom >= this.frames * required && !this.cooldown
        ? this.good + 1
        : 0;
    this.headroom = 0;
    this.seconds = this.frames = this.late = this.stalls = 0;
    if (this.slow >= 2) {
      this.reset();
      this.ceiling = Math.min(2, tier + 1);
      this.cooldown = 6;
      this.holdDetail();
      this.reason = "sustained frame misses";
      return Math.min(4, tier + 1);
    }
    // Recover one step sooner from severe fallback once both the cooling
    // lockout and four clean windows have passed. Keep premium tiers conservative.
    if (this.good >= (tier >= 3 && !this.overloaded ? 4 : 6)) {
      this.reset();
      this.reason = "sustained headroom";
      return Math.min(tier, Math.max(this.ceiling, tier - 1));
    }
    return tier;
  }
}
