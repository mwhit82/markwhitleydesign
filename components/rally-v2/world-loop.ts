import { pacedFrame } from "../rally-core/frame-pacing";
import type { RallyWorld } from "./world";

type LoopHost = Pick<
  RallyWorld,
  "host" | "mode" | "resize" | "keydown" | "keyup" | "blur" | "visibility"
>;

export class WorldLoop {
  private frame = 0;
  private last = 0;
  private renderedAt = 0;
  private observer?: ResizeObserver;
  constructor(
    private world: LoopHost,
    private update: (now: number, frameDt: number) => void,
  ) {}
  start() {
    if (this.observer) return;
    const { host, keydown, keyup, blur, visibility } = this.world;
    this.observer = new ResizeObserver(() => this.world.resize());
    this.observer.observe(host);
    this.world.resize();
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => {
    if (!this.observer) return;
    this.frame = requestAnimationFrame(this.tick);
    if (document.hidden) {
      this.last = now;
      return;
    }
    const interval =
      this.world.mode === "garage" || this.world.mode === "paused"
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
    window.removeEventListener("keydown", this.world.keydown);
    window.removeEventListener("keyup", this.world.keyup);
    window.removeEventListener("blur", this.world.blur);
    document.removeEventListener("visibilitychange", this.world.visibility);
    this.observer = undefined;
    this.renderedAt = this.last = 0;
  }
}
