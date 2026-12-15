import type { OrthographicCamera } from "three";
import type { Mode } from "../rally-core/data";
import type { MiniatureRenderer } from "./miniature";

export const garageHalfHeight = 17;

export class CameraViewport {
  private size = { width: 1, height: 1 };
  private aspect = 1;
  private lastSpan = 0;
  private lastZoom = 0;
  private lastAspect = 0;

  constructor(
    private camera: OrthographicCamera,
    private renderer: Pick<MiniatureRenderer, "resize">,
  ) {}

  get dimensions(): Readonly<typeof this.size> {
    return this.size;
  }

  resize(host: Pick<HTMLElement, "clientWidth" | "clientHeight">, mode: Mode) {
    const { clientWidth: width, clientHeight: height } = host;
    // Hidden hosts can briefly collapse during rotation or a layout change.
    if (width > 0 && height > 0) {
      this.size.width = width;
      this.size.height = height;
      this.aspect = width / height;
      this.renderer.resize(width, height);
    }
    this.project(mode);
  }

  project(mode: Mode) {
    const span = mode === "garage" ? garageHalfHeight : 31;
    const camera = this.camera;
    if (
      span === this.lastSpan &&
      this.aspect === this.lastAspect &&
      camera.zoom === this.lastZoom
    )
      return;
    this.lastSpan = span;
    this.lastAspect = this.aspect;
    this.lastZoom = camera.zoom;
    camera.left = -span * this.aspect;
    camera.right = span * this.aspect;
    camera.top = span;
    camera.bottom = -span;
    camera.near = 0.1;
    camera.far = 350;
    camera.updateProjectionMatrix();
  }
}
