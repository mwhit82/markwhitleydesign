import * as T from "three";
import type { CheckpointEffects } from "../rally-core/checkpoint-effects";
import type { RallyWorld } from "./world";
import { Field, discardField, fieldLibrary } from "./landscape";
import type { RunningGear } from "./running-gear";
import type { StageEnvironment } from "./stage-environment";
import type { StageLighting } from "./stage-lighting";
import type { coverage } from "./coverage";

// Preload the first change of direction after launch. Distances between
// samples vary by course, so use the local heading instead of a fixed time.
export function openingBend(points: T.Vector3[]) {
  let best = 0, score = 0;
  for (let i = 40; i <= 94 && i + 10 < points.length; i += 2) {
    const p = points[i], a = points[i-10], b = points[i+10];
    const angle = Math.abs(Math.atan2(
      (p.x-a.x)*(b.z-p.z) - (p.z-a.z)*(b.x-p.x),
      (p.x-a.x)*(b.x-p.x) + (p.z-a.z)*(b.z-p.z),
    ));
    if (angle > score) {
      score = angle;
      best = i;
    }
    if (score > 0.35 && angle < score * 0.8) break;
  }
  return score > 0.1 ? best : 65;
}

export class RenderLifecycle {
  private generation = 0;
  private stopWaiting?: () => void;
  constructor(private readonly library = fieldLibrary) {}
  ready: Promise<void> = Promise.resolve();
  field?: Field;
  load(
    w: RallyWorld,
    stage: string,
    fallback: T.Group,
    build: (lib: T.Group) => Field,
  ) {
    this.clear();
    const generation = this.generation;
    const isCurrent = () =>
      generation === this.generation && !w.disposed && w.mode === "garage";
    const finished = w.performanceSession?.timings.timer("scenery + foliage");
    const loaded = w.performanceSession?.timings.timer("field library");
    this.ready = this.library(isCurrent)
      .then((lib) => {
        if (!lib) return;
        if (!isCurrent()) {
          discardField(lib);
          return;
        }

        loaded?.();
        const built = w.performanceSession?.timings.timer("field batches");
        const field = build(lib);
        built?.();
        this.field = field;
        fallback.removeFromParent();
        w.release(fallback);
        w.root.add(this.field.group);
        w.host.dataset.scenery = stage;
        // Include the active biome in pre-race preparation. A stalled image
        // must never keep the fallback mesh from starting the race.
        if (!field.foliage.length) return;
        const decoded = w.performanceSession?.timings.timer("foliage wait");
        return new Promise<void>((resolve) => {
          const done = () => {
            if (this.stopWaiting !== done) return;
            decoded?.();
            clearTimeout(timer);
            this.stopWaiting = undefined;
            resolve();
          };
          const timer = setTimeout(done, 1800);
          this.stopWaiting = done;
          Promise.all(field.foliage).then(done, done);
        });
      })
      .catch(() => {
        if (isCurrent()) w.host.dataset.scenery = "fallback";
      });
    if (finished) void this.ready.then(finished);
  }

  clear() {
    this.generation++;
    this.stopWaiting?.();
    this.field = undefined;
    this.ready = Promise.resolve();
  }
  warmGhost(w: RallyWorld, ghost: T.Group) {
    const r = w.renderer;
    const scissor = r.getScissor(new T.Vector4());
    const test = r.getScissorTest();
    const shadows = r.shadowMap.autoUpdate;
    const position = ghost.position;
    const visible = ghost.visible;
    try {
      const camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 100);
      camera.position.copy(position).add(new T.Vector3(12, 16, 12));
      camera.lookAt(position);
      r.setScissor(0, 0, 8, 8);
      r.setScissorTest(true);
      r.shadowMap.autoUpdate = false;
      ghost.visible = true;
      r.render(w.scene, camera);
    } finally {
      ghost.visible = visible;
      r.shadowMap.autoUpdate = shadows;
      r.setScissor(scissor);
      r.setScissorTest(test);
    }
  }

  warmStart(
    w: RallyWorld,
    checkpoints: CheckpointEffects,
    environment: StageEnvironment,
    lighting: StageLighting,
    gear?: RunningGear,
    crew?: ReturnType<typeof coverage>,
    openingOnly = false,
  ) {
    if (!environment.tracks || !w.points.length) return;
    // CompileAsync doesn't upload vertex buffers or issue a draw. Use the
    // same framebuffer and colour conversion as a race, but shade one tiny
    // rectangle. The garage redraw immediately afterwards covers it.
    const r = w.renderer;
    const camera = new T.OrthographicCamera(-62, 62, 42, -42, 0.1, 350);
    const focus = w.points[35];
    camera.position.copy(focus).add(new T.Vector3(28, 36, 28));
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    const effects: T.Object3D[] = [
      environment.wake?.mesh,
      environment.shallows?.sheets,
    ].filter((o): o is T.InstancedMesh => !!o);
    w.scene.traverse((o) => {
      if (o.name.endsWith("-gantry") || o.name === "brake-halo") effects.push(o);
    });
    const visible = effects.map((o) => o.visible);
    const tracks = environment.tracks.mesh.geometry;
    const range = { ...tracks.drawRange };
    const scissor = r.getScissor(new T.Vector4()),
      test = r.getScissorTest();
    const restoreRims = gear?.warmRims();
    const shadows = r.shadowMap.autoUpdate;
    const ghost = w.ghostCar;
    const ghostPosition = ghost?.position.clone();
    const ghostVisible = ghost?.visible;
    const wasVisible = crew?.body.visible;
    const previousPosition = crew?.body.position.clone();
    try {
      r.setScissor(0, 0, 8, 8);
      r.setScissorTest(true);
      r.shadowMap.autoUpdate = false;
      for (const o of effects) o.visible = true;
      tracks.setDrawRange(0, 12);
      lighting.range?.update(camera, 17);
      if (crew) {
        crew.body.position.copy(focus);
        crew.body.visible = true;
      }
      // A ghost hidden on the start line can otherwise incur its first
      // transparent draw midway through a corner. Warm just the first view.
      if (ghost) ghost.position.copy(focus);
      // Stage the start and upcoming scenery batches while the loading UI is up.
      const bend = openingBend(w.points);
      const views = openingOnly ? [35, bend] :
        this.field ? [35, 0, bend, 105, 175, 252, 325, 415, 510, 604] : [35, bend];
      for (const index of views) {
        if (!w.points[index]) continue;
        if (ghost) ghost.visible = index === 35;
        const point = w.points[index];
        camera.position.copy(point).add(new T.Vector3(28, 36, 28));
        camera.updateMatrixWorld();
        this.field?.update(point, w.miniature.low, 0, camera);
        checkpoints.preview(() => r.render(w.scene, camera));
      }
    } finally {
      if (ghost && ghostPosition) {
        ghost.position.copy(ghostPosition);
        ghost.visible = !!ghostVisible;
      }
      if (crew && previousPosition) {
        crew.body.visible = !!wasVisible;
        crew.body.position.copy(previousPosition);
      }
      restoreRims?.();
      r.shadowMap.autoUpdate = shadows;
      r.setScissor(scissor);
      r.setScissorTest(test);
      effects.forEach((o, i) => (o.visible = visible[i]));
      tracks.setDrawRange(range.start, range.count);
      lighting.range?.update(camera, 0);
      this.field?.update(w.vehicle.position, w.miniature.low, 0, w.camera);
    }
  }
}
