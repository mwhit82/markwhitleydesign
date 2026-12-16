import * as T from "three";
import type { RallyWorld } from "./world";
import type { SeasonalPresentation } from "./presentation";
import type { GhostSession } from "./ghost-session";
import type { AudioSession } from "./audio-session";
import { boardKey } from "../rally-core/stages";

export class RacePreparation {
  private warmed = new WeakMap<T.Texture, number>();
  private readonly forget = (event: { target: T.Texture }) => {
    this.warmed.delete(event.target);
    event.target.removeEventListener("dispose", this.forget);
  };
  resetTextures() {
    this.warmed = new WeakMap();
  }
  private generation = 0;
  private preparedGhost: T.Group | null = null;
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
    this.preparedGhost = null;
    this.preparedKey = "";
    this.pending = undefined;
    this.starting = undefined;
    this.ghosts.cancelPending();
    this.world.callbacks.preparation?.("");
  }

  // The first PB creates a ghost after the garage has already warmed up.
  // Start its GPU work behind results and let an immediate retry join it.
  refreshGhost() {
    const generation = this.generation;
    const current = () =>
      generation === this.generation && !this.world.disposed;
    const refresh = async () => {
      await this.ghosts.refresh();
      if (!current()) return false;
      const ghost = this.ghosts.car;
      if (ghost && ghost !== this.preparedGhost) {
        const { renderer, camera, scene } = this.world;
        await renderer.compileAsync(ghost, camera, scene);
        if (!current() || ghost !== this.ghosts.car) return false;
        this.presentation.warmGhost(this.world, ghost);
      }
      this.preparedGhost = ghost;
      return true;
    };
    const pending = refresh()
      .catch(() => {
        // A missing ghost must never prevent another attempt.
        if (current()) {
          this.ghosts.clear();
          this.preparedGhost = null;
          this.world.callbacks.ghost?.(
            "Ghost unavailable · racing still works",
          );
        }
        return current();
      })
      .finally(() => {
        if (this.pending === pending) this.pending = undefined;
      });
    this.pending = pending;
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

    if (this.pending) return this.pending;
    if (this.preparedKey === key && this.preparedGhost === this.ghosts.car)
      return Promise.resolve(true);
    const generation = this.generation;
    const cancelled = () => generation !== this.generation || world.disposed;
    this.pending = this.warm(model, cancelled)
      .then(() => {
        if (cancelled()) return false;
        this.preparedKey = key;
        this.preparedGhost = this.ghosts.car;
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
    const timing = world.performanceSession?.timings;
    const markGhost = timing?.timer("ghost");
    const ghost = ghosts.prepare();
    const markAudio = timing?.timer("audio");
    const audio = world.ensureAudio();
    await Promise.allSettled([
      markGhost ? ghost.finally(markGhost) : ghost,
      markAudio ? audio.finally(markAudio) : audio,
    ]);
    if (cancelled()) return;
    world.callbacks.preparation?.("Warming lights and materials…");
    const texturesDone = timing?.timer("texture upload");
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
    let slice = performance.now(),
      longestWait = 0,
      active = 0,
      reused = 0;
    for (const texture of textures) {
      if (this.warmed.get(texture) === texture.version) {
        reused++;
        continue;
      }
      world.renderer.initTexture(texture);
      if (
        texture.version &&
        texture.image &&
        (texture.image as { complete?: boolean }).complete !== false
      ) {
        this.warmed.set(texture, texture.version);
        texture.addEventListener("dispose", this.forget);
      }
      if (performance.now() - slice >= 7) {
        const yielded = performance.now();
        active += yielded - slice;
        const scheduler = (
          globalThis as { scheduler?: { yield?: () => Promise<void> } }
        ).scheduler;
        await (scheduler?.yield?.() ??
          new Promise<void>((resolve) => setTimeout(resolve, 0)));
        if (cancelled()) return;
        slice = performance.now();
        longestWait = Math.max(longestWait, slice - yielded);
      }
    }
    active += performance.now() - slice;
    if (timing)
      timing.textureWork = ` · texture prep ${Math.round(active)}ms active, longest yield ${Math.round(longestWait)}ms, ${reused}/${textures.size} reused`;
    world.checkpointEffects.warm(world.renderer);
    const reduced = world.miniature?.low;
    presentation?.warmEffects(world);
    texturesDone?.();
    const compiled = timing?.timer("shaders");
    await world.renderer.compileAsync(world.scene, world.camera);
    compiled?.();
    if (cancelled()) return;
    presentation?.warmStart(world, world.checkpointEffects);

    const calibrated = timing?.timer("calibration");
    await world.miniature?.calibrate?.(cancelled);
    calibrated?.();
    if (cancelled()) return;
    // Calibration can enable reflections that were skipped in the garage.
    if (reduced && !world.miniature.low) {
      presentation?.warmEffects(world);
      // Auto just enabled new detail batches. Submit them at race quality
      // before the first corner, without repeating the full stage pass.
      presentation?.warmStart(world, world.checkpointEffects, true);
    }
    world.renderer.render(world.scene, world.camera);
  }

  requestStart(model: Promise<void>) {
    if (this.starting) return this.starting;
    if (this.world.mode === "finished") this.ghosts.skipPendingDownload();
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
