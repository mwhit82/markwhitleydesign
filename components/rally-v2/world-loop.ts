import { pacedFrame } from "../rally-core/frame-pacing";
import type { RallyWorld } from "./world";

import type { InputSession } from "./input-session";

type LoopHost = Pick<RallyWorld, "host" | "mode" | "resize"> & { watchingReplay?: boolean };
type Listeners = Pick<
  InputSession,
  "keydown" | "keyup" | "blur" | "visibility"
>;

export class WorldLoop {
  private frame = 0;
  private last = 0;
  private renderedAt = 0;
  private observer?: ResizeObserver;
  constructor(
    private world: LoopHost,
    private update: (now: number, frameDt: number) => void,
    private input: Listeners,
  ) {}
  start() {
    if (this.observer) return;
    const { keydown, keyup, blur, visibility } = this.input;
    this.observer = new ResizeObserver(() => this.world.resize());
    this.observer.observe(this.world.host);
    this.world.resize();
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    this.frame = requestAnimationFrame(this.tick);
  }
  private previousMode?: LoopHost["mode"];
  private tick = (now: number) => {
    if (!this.observer) return;
    this.frame = requestAnimationFrame(this.tick);
    if (document.hidden) {
      this.last = now;
      return;
    }
    if (this.previousMode !== this.world.mode) {
      if (this.previousMode === "paused") this.last = now;
      this.previousMode = this.world.mode;
    }
    const interval =
      this.world.mode === "paused"
        ? 1000 / 15
        : this.world.mode === "garage" || (this.world.mode === "finished" && !this.world.watchingReplay)
          ? 1000 / 30
          : 1000 / 60;
    const nextFrame = pacedFrame(now, this.renderedAt, interval, true);
    if (nextFrame === null) return;
    this.renderedAt = nextFrame;
    const frameDt = (now - (this.last || now)) / 1000;
    this.last = now;
    this.update(now, frameDt);
  };
  dispose() {
    if (!this.observer) return;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    window.removeEventListener("keydown", this.input.keydown);
    window.removeEventListener("keyup", this.input.keyup);
    window.removeEventListener("blur", this.input.blur);
    document.removeEventListener("visibilitychange", this.input.visibility);
    this.observer = undefined;
    this.renderedAt = this.last = 0;
  }
}
