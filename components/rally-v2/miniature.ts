import {
  readPreference,
  savePreference,
  removePreference,
} from "./preferences";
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
  profileReason = "";
  private replay?: { tier: number; budget: MobileBudget; reason: string };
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
    const g = readPreference("rally-graphics"),
      migrated = readPreference("rally-graphics-v43");
    this.graphics =
      g === null || g === "balanced" || g === "ultra"
        ? (g ?? "auto")
        : initialGraphics(g, Boolean(migrated));
    savePreference("rally-graphics", this.graphics);
    savePreference("rally-graphics-v43", "1");
    removePreference("rally-miniature-focus");
    this.resetTier();
    this.apply();
  }
  private pendingTier?: number;
  private measured = false;
  private stableSeconds = 0;
  private stableFrames = 0;
  private provenKey?: string;
  private get ultraKey() {
    const pixels = this.width * this.height * this.bufferRatio ** 2;
    return "auto-ultra-v1-" + Math.ceil(pixels / 500000);
  }
  private garage = true;
  get profile() {
    return ["Ultra", "High", "Balanced", "Performance", "Safe"][this.tier];
  }
  private async measureFrames(cancel: () => boolean, count: number) {
    const samples: number[] = [];
    let previous = 0;
    // Discard the first three frames after a buffer change.
    for (let i = 0; i < count + 3; i++) {
      const now = await new Promise<number>((resolve) =>
        requestAnimationFrame(resolve),
      );
      if (cancel() || this.graphics !== "auto" || document.hidden) return;
      if (i >= 3) samples.push(now - previous);
      previous = now;
      this.renderer.render(this.scene, this.camera);
    }
    return samples.sort((a, b) => a - b);
  }

  // Measure the actual scene after shader warmup, once per Auto session.
  async calibrate(cancel: () => boolean) {
    if (this.graphics !== "auto" || this.measured) return;
    const samples = await this.measureFrames(cancel, 9);
    if (!samples || cancel() || this.graphics !== "auto") return;
    this.measured = true;
    this.profileReason = "calibration " + samples[6].toFixed(1) + " ms";
    // Probe the actual Ultra buffer before launch on either input type.
    // A fast display alone doesn't guarantee the GPU can sustain it.
    if (samples[7] <= 18.5) {
      const previous = this.tier;
      this.tier = 0;
      this.apply();
      const trial = await this.measureFrames(cancel, 8);
      if (this.graphics !== "auto") return;
      if (!trial || cancel()) {
        this.measured = false;
        this.tier = previous;
        this.apply();
        return;
      }
      this.profileReason = "Ultra trial " + trial[6].toFixed(1) + " ms";
      // A single browser interruption shouldn't outweigh seven good frames.
      // Allow more slack only after sustained Ultra at a similar buffer size.
      const age = Date.now() - Number(readPreference(this.ultraKey));
      const proven = age >= 0 && age < 7 * 86400000;
      if (trial[6] <= 19 && trial[7] <= (proven ? 80 : 50)) return;
    }
    this.tier = samples[6] > 33.8 ? 3 : samples[6] > 21 ? 2 : 1;
    this.apply();
  }
  // Results overlays and replay camera cuts have a different rendering cost.
  // Let replays adapt independently without consuming the next race's budget.
  setReplay(active: boolean) {
    if (active && !this.replay && this.graphics === "auto") {
      this.replay = {
        tier: this.tier,
        budget: this.budget,
        reason: this.profileReason,
      };
      this.budget = new MobileBudget();
    } else if (!active && this.replay) {
      const { tier, budget, reason } = this.replay;
      this.replay = undefined;
      this.budget = budget;
      this.profileReason = reason;
      if (this.tier !== tier) {
        this.tier = tier;
        this.apply();
      }
    }
  }
  setGarage(value: boolean) {
    if (value) {
      this.setReplay(false);
      this.stableSeconds = this.stableFrames = 0;
    }
    if (this.garage === value) return;
    this.garage = value;
    if (value && this.pendingTier !== undefined && this.graphics === "auto") {
      this.profileReason = "deferred recovery";
      this.tier = this.pendingTier;
      this.apply();
    }
    this.pendingTier = undefined;
    this.budget.newStage();
    this.resizeMobile();
  }
  private resetTier() {
    this.replay = undefined;
    this.stableSeconds = this.stableFrames = 0;
    this.profileReason = this.graphics === "auto" ? "initial auto" : "manual";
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
    savePreference("rally-graphics", graphics);
    this.apply();
  }
  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.bufferRatio = 0;
    this.stableSeconds = this.stableFrames = 0;
    this.resizeMobile();
  }

  render(
    camera: T.Camera,
    dt: number,
    active: boolean,
    gpuMs = 0,
    phase = "race",
  ) {
    // Keep synchronous preference writes outside active driving.
    if (this.provenKey && phase !== "race") {
      savePreference(this.provenKey, String(Date.now()));
      this.provenKey = undefined;
    }
    if (active && this.graphics === "auto") {
      const tier = this.budget.sample(dt, this.tier, gpuMs);
      if (phase === "race" && !this.replay && !this.garage && this.stableSeconds < 12) {
        if (tier !== 0 || this.lean || dt > 0.05) this.stableSeconds = this.stableFrames = 0;
        else {
          this.stableSeconds += dt;
          this.stableFrames++;
          if (this.stableSeconds >= 12 && this.stableFrames / this.stableSeconds >= 57)
            this.provenKey = this.ultraKey;
        }
      }
      // A larger drawing buffer and denser foliage can hitch together.
      // On mobile, use headroom for smooth driving until the next garage.
      if (
        tier < this.tier &&
        !this.garage &&
        (tier === 0 || (this.mobile && tier === 1))
      ) {
        if (!this.replay) this.pendingTier = tier;
      } else if (tier !== this.tier) {
        if (!this.replay) this.pendingTier = undefined;
        this.profileReason = phase + " " + this.budget.reason;
        this.tier = tier;
        this.apply();
      } else if (!this.replay && (this.lean || dt >= 0.25)) {
        this.pendingTier = undefined;
      }
    }
    this.renderer.render(this.scene, camera);
  }
  dispose() {}
}
