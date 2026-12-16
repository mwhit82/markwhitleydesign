import { SessionPerformance } from "./session-performance";
import { destination } from "../rally-core/destinations";
import { mobileRendering } from "./mobile";
import { RenderMetrics } from "../rally-core/render-metrics";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as T from "three";
import { MiniatureRenderer } from "./miniature";
import {
  timeOfDay,
  trackName,
  type StageSelection,
} from "../rally-core/stages";
import type { Mode } from "../rally-core/data";

export class RenderPipeline {
  readonly renderer: T.WebGLRenderer;
  readonly miniature: MiniatureRenderer;
  readonly metrics: RenderMetrics;
  private readonly environmentMap: T.WebGLRenderTarget;
  readonly hemisphere = new T.HemisphereLight();
  readonly sun = new T.DirectionalLight();
  performanceSession?: SessionPerformance;
  private performanceStage = "";
  private counter?: HTMLOutputElement;
  private settling = 0;
  private elapsedFrames = 0;
  private counterTime = 0;

  constructor(
    private host: HTMLDivElement,
    scene: T.Scene,
    camera: T.OrthographicCamera,
    root: T.Group,
  ) {
    const mobile = mobileRendering();
    this.renderer = new T.WebGLRenderer({
      antialias: !mobile,
      powerPreference: "high-performance",
    });
    if (!mobile) this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    this.renderer.shadowMap.enabled = !mobile;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setClearColor("#c6c5a8");
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.host.appendChild(this.renderer.domElement);
    this.metrics = new RenderMetrics(this.renderer, this.host, true);
    scene.add(root);
    scene.add(this.hemisphere);
    const sun = this.sun;
    sun.position.set(-35, 75, 25);
    sun.castShadow = !mobile;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -130,
      right: 130,
      top: 130,
      bottom: -130,
      far: 200,
    });
    sun.shadow.bias = -0.001;
    scene.add(sun);
    const pmrem = new T.PMREMGenerator(this.renderer),
      room = new RoomEnvironment();
    this.environmentMap = pmrem.fromScene(
      room,
      0.05,
      0.1,
      100,
      mobile ? { size: 64 } : undefined,
    );
    scene.environment = this.environmentMap.texture;
    scene.environmentIntensity = 0.35;
    room.dispose();
    pmrem.dispose();
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.miniature = new MiniatureRenderer(
      this.renderer,
      scene,
      camera,
      mobile,
    );
  }

  showPerformance(enabled: boolean, silent = false) {
    this.counter?.remove();
    this.counter = undefined;
    this.performanceSession?.dispose();
    this.performanceSession = enabled ? new SessionPerformance() : undefined;
    this.performanceStage = "";
    if (!enabled || silent) return;
    const output = document.createElement("output");
    output.setAttribute("aria-label", "Graphics performance");
    output.setAttribute("aria-live", "off");
    output.dataset.performance = "true";
    this.counter = output;
    this.host.appendChild(output);
    this.elapsedFrames = this.counterTime = 0;
  }

  changeMode(mode: Mode, freshRun: boolean) {
    if (mode !== "finished") this.miniature.setReplay(false);
    // Ignore intervals spanning loading, pause or a change of camera.
    this.settling = mode === "countdown" ? 3 : 1;
    if (this.performanceSession) {
      if (freshRun) {
        this.performanceSession.start();
        this.performanceStage = "";
      } else if (mode !== "race") this.performanceSession.interrupt();
    }
  }

  begin(frameDt: number, mode: Mode, selection: StageSelection) {
    if (this.performanceSession && mode === "race") {
      this.performanceStage ||=
        (selection.yard
          ? "Sandbox"
          : (destination(selection)?.name ?? selection.stage)) +
        " · " +
        trackName(selection) +
        (selection.reverse ? " reverse" : "") +
        " · " +
        selection.weather +
        " · " +
        timeOfDay(selection) +
        " · " +
        this.miniature.graphics;
      this.performanceSession.sample(
        frameDt,
        this.performanceStage,
        this.miniature.profile,
        this.renderer,
        this.metrics.gpuMs,
        this.miniature.lean,
        this.miniature.profileReason,
      );
    }
    if (this.counter && frameDt > 0 && frameDt < 0.25) {
      this.elapsedFrames++;
      this.counterTime += frameDt;
      if (this.counterTime >= 0.7) {
        const canvas = this.renderer.domElement;
        this.counter.textContent =
          Math.round(this.elapsedFrames / this.counterTime) +
          " fps · " +
          ((1000 * this.counterTime) / this.elapsedFrames).toFixed(1) +
          " ms · " +
          this.miniature.profile +
          " · " +
          canvas.width +
          "×" +
          canvas.height;
        this.elapsedFrames = this.counterTime = 0;
      }
    }
    this.metrics.begin();
  }

  render(
    activeCamera: T.OrthographicCamera,
    frameDt: number,
    mode: Mode,
    replaying: boolean,
  ) {
    this.miniature.setReplay(replaying);
    const settling = this.settling > 0;
    if (settling) this.settling--;
    this.miniature.render(
      activeCamera,
      frameDt,
      !settling && (mode === "race" || mode === "countdown" || replaying),
      this.metrics.gpuMs,
      replaying ? "replay" : mode,
    );
    this.metrics.end(frameDt, mode === "race", this.miniature.profile);
  }

  dispose() {
    this.showPerformance(false);
    this.metrics.dispose();
    this.miniature.dispose();
    this.environmentMap.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
