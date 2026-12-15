import * as T from "three";
import type { RallyWorld } from "./world";
import type { SeasonalPresentation } from "./presentation";
import type { GhostSession } from "./ghost-session";
import type { AudioSession } from "./audio-session";
import { boardKey } from "../rally-core/stages";

export class RacePreparation {
  private generation = 0;
  private preparedKey = "";
  private pending?: Promise<boolean>;
  private starting?: Promise<void>;
  constructor(
    private world: RallyWorld,
    private presentation: SeasonalPresentation,
    private ghosts: GhostSession,
    private session: AudioSession,
  ) {}

  cancel() {
    this.generation++;
    this.preparedKey = "";
    this.pending = undefined;
    this.starting = undefined;
    this.ghosts.cancelPending();
    this.world.callbacks.preparation?.("");
  }

  prepare(model: Promise<void>) {
    const { world } = this;
    if (world.disposed) return Promise.resolve(false);
    const key =
      (world.challenge?.run.time ?? "") +
      ":" +
      boardKey(world.selection) +
      ":" +
      world.selected +
      ":" +
      world.ghostSource;

    if (this.preparedKey === key) return Promise.resolve(true);
    if (this.pending) return this.pending;
    const generation = this.generation;
    const cancelled = () => generation !== this.generation || world.disposed;
    this.pending = this.warm(model, cancelled)
      .then(() => {
        if (cancelled()) return false;
        this.preparedKey = key;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        if (!cancelled()) {
          this.pending = undefined;
          world.callbacks.preparation?.("");
        }
      });
    return this.pending;
  }

  private async warm(model: Promise<void>, cancelled: () => boolean) {
    const { world, presentation, ghosts } = this;
    world.callbacks.preparation?.("Loading car…");
    await Promise.all([model, presentation?.ready]);
    if (cancelled()) return;
    world.callbacks.preparation?.("Preparing ghost and sound…");
    await Promise.allSettled([ghosts.prepare(), world.ensureAudio()]);
    if (cancelled()) return;
    world.callbacks.preparation?.("Warming lights and materials…");
    const textures = new Set<T.Texture>();
    const materials = new Set<T.Material>();
    const collect = (value: unknown) => {
      if (
        value instanceof T.Texture &&
        !value.isRenderTargetTexture &&
        !(value instanceof T.DepthTexture)
      )
        textures.add(value);
    };
    world.scene.traverse((o) => {
      if (
        o instanceof T.Mesh ||
        o instanceof T.Points ||
        o instanceof T.Line ||
        o instanceof T.Sprite
      ) {
        for (const material of Array.isArray(o.material)
          ? o.material
          : [o.material])
          materials.add(material);
      }
    });
    for (const material of materials) {
      Object.values(material).forEach(collect);
      if (material instanceof T.ShaderMaterial)
        for (const uniform of Object.values(material.uniforms))
          collect(uniform.value);
    }
    let slice = performance.now();
    for (const texture of textures) {
      world.renderer.initTexture(texture);
      if (performance.now() - slice >= 7) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (cancelled()) return;
        slice = performance.now();
      }
    }
    world.checkpointEffects.warm(world.renderer);
    const reduced = world.miniature?.low;
    presentation?.warmEffects(world);
    await world.renderer.compileAsync(world.scene, world.camera);
    if (cancelled()) return;
    presentation?.warmStart(world, world.checkpointEffects);

    await world.miniature?.calibrate?.(cancelled);
    if (cancelled()) return;
    // Calibration can enable reflections that were skipped in the garage.
    if (reduced && !world.miniature.low) presentation?.warmEffects(world);
    world.renderer.render(world.scene, world.camera);
  }

  requestStart(model: Promise<void>) {
    if (this.starting) return this.starting;
    const generation = this.generation;
    this.starting = this.launch(model, generation).finally(() => {
      if (generation === this.generation) this.starting = undefined;
    });
    return this.starting;
  }
  private async launch(model: Promise<void>, generation: number) {
    const { world, session } = this;
    const cancelled = () =>
      generation !== this.generation ||
      world.disposed ||
      world.mode === "countdown" ||
      world.mode === "race";
    if (cancelled() || !(await this.prepare(model)) || cancelled()) return;
    if (session.unlocked && !world.muted) {
      const waiting = world.ensureAudio().catch(() => session.audioFailed());
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          waiting,
          new Promise<void>((resolve) => {
            timeout = setTimeout(resolve, 650);
          }),
        ]);
      } finally {
        clearTimeout(timeout);
      }
    }
    if (!cancelled()) world.start();
  }
}
