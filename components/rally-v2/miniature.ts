import { MobileBudget, renderRatio } from "./mobile";
import * as T from "three";
export type Graphics = "auto" | "high" | "low" | "balanced" | "ultra";
export function initialGraphics(
  saved: string | null,
  migrated: boolean,
): Graphics {
  return migrated && (saved === "auto" || saved === "high" || saved === "low")
    ? saved
    : saved === "low"
      ? "low"
      : "high";
}
export class MiniatureRenderer {
  private budget = new MobileBudget();
  private readonly prefix = "rally2:";
  private bufferRatio = 0;
  get lean() {
    return this.tier >= 3 || (this.graphics === "auto" && this.budget.lean);
  }
  graphics: Graphics = "high";
  low = false;
  private tier = 0;
  private width = 1;
  private height = 1;
  constructor(
    private renderer: T.WebGLRenderer,
    private scene: T.Scene,
    private camera: T.Camera,
    readonly mobile = false,
  ) {
    if (mobile) this.graphics = "auto";
    try {
      const g = localStorage.getItem(this.prefix + "rally-graphics"),
        migrated = localStorage.getItem(this.prefix + "rally-graphics-v43");
      this.graphics =
        g === null || g === "balanced" || g === "ultra"
          ? (g ?? "auto")
          : initialGraphics(g, Boolean(migrated));
      localStorage.setItem(this.prefix + "rally-graphics", this.graphics);
      localStorage.setItem(this.prefix + "rally-graphics-v43", "1");
      localStorage.removeItem(this.prefix + "rally-miniature-focus");
    } catch {}
    this.resetTier();
    this.apply();
  }
  private pendingTier?: number;
  private measured = false;
  private garage = true;
  get profile() {
    return ["Ultra", "High", "Balanced", "Performance", "Safe"][this.tier];
  }
  // Measure the actual scene after shader warmup, once per Auto session.
  async calibrate(cancel: () => boolean) {
    if (this.graphics !== "auto" || this.measured) return;
    const samples: number[] = [];
    let previous = 0;
    for (let i = 0; i < 12; i++) {
      const now = await new Promise<number>((resolve) =>
        requestAnimationFrame(resolve),
      );
      if (cancel() || this.graphics !== "auto" || document.hidden) return;
      if (i > 2) samples.push(now - previous);
      previous = now;
      this.renderer.render(this.scene, this.camera);
    }
    samples.sort((a, b) => a - b);
    this.measured = true;
    this.tier = samples[6] > 33.8 ? 3 : samples[6] > 21 ? 2 : 1;
    this.apply();
  }
  setGarage(value: boolean) {
    if (this.garage === value) return;
    this.garage = value;
    if (value && this.pendingTier !== undefined && this.graphics === "auto") {
      this.tier = this.pendingTier;
      this.apply();
    }
    this.pendingTier = undefined;
    this.budget.newStage();
    this.resizeMobile();
  }
  private resetTier() {
    this.pendingTier = undefined;
    this.measured = false;
    this.tier = { ultra: 0, high: 1, auto: 2, balanced: 2, low: 3 }[
      this.graphics
    ];
    return;
  }
  private resizeMobile() {
    if (this.width < 2 || this.height < 2) return;
    const ratio = renderRatio(
      this.width,
      this.height,
      this.garage && this.graphics === "auto" && !this.measured ? 2 : this.tier,
      typeof devicePixelRatio === "number" ? devicePixelRatio : 2,
    );
    if (ratio === this.bufferRatio) return;
    this.bufferRatio = ratio;
    this.renderer.setDrawingBufferSize(this.width, this.height, ratio);
  }
  private apply() {
    this.low = this.tier >= 2;
    this.resizeMobile();
    this.scene.traverse((o) => {
      if (o.userData.miniatureDetail) o.visible = !this.low;
      if (
        o instanceof T.InstancedMesh &&
        o.geometry.getAttribute("particleAlpha")
      ) {
        o.userData.fullCount ??= o.count;
        o.count = Math.ceil(
          o.userData.fullCount * [1, 0.85, 0.6, 0.4, 0.25][this.tier],
        );
      }
    });
  }
  set(graphics: Graphics) {
    if (graphics !== this.graphics) {
      this.budget = new MobileBudget();
      this.graphics = graphics;
      this.resetTier();
    }
    try {
      localStorage.setItem(this.prefix + "rally-graphics", graphics);
    } catch {}
    this.apply();
  }
  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.bufferRatio = 0;
    this.resizeMobile();
  }

  render(camera: T.Camera, dt: number, active: boolean, gpuMs = 0) {
    if (active && this.graphics === "auto") {
      const tier = this.budget.sample(dt, this.tier, gpuMs);
      // A larger drawing buffer and denser foliage can hitch together.
      // On mobile, use headroom for smooth driving until the next garage.
      if (
        tier < this.tier &&
        !this.garage &&
        (tier === 0 || (this.mobile && tier === 1))
      ) {
        this.pendingTier = tier;
      } else if (tier !== this.tier) {
        this.pendingTier = undefined;
        this.tier = tier;
        this.apply();
      } else if (this.lean) {
        this.pendingTier = undefined;
      }
    }
    this.renderer.render(this.scene, camera);
  }
  dispose() {}
}
