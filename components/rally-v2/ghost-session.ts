import { readPreference, savePreference } from "./preferences";
import { personalReplay } from "./personal-best";
import * as T from "three";

import type { RallyWorld } from "./world";
import {
  matchingReplay,
  type GhostSource,
  type Replay,
} from "../rally-core/replay";
import { timeOfDay } from "../rally-core/stages";
import { cloneGhost } from "../rally-core/visual-resources";

const sourceKey = "rally-ghost-source";
type GhostHost = Pick<
  RallyWorld,
  | "callbacks"
  | "challenge"
  | "vehicle"
  | "root"
  | "release"
  | "selection"
  | "selected"
  | "mode"
  | "disposed"
  | "best"
>;
export class GhostSession {
  source: GhostSource = "personal";
  visible = true;
  car: T.Group | null = null;
  replay: Replay | null = null;
  private generation = 0;
  private controller: AbortController | null = null;

  constructor(private world: GhostHost) {
    const stored = readPreference(sourceKey);
    if (
      stored === "off" ||
      stored === "personal" ||
      stored === "leader" ||
      stored === "rival"
    )
      this.source = stored;
  }
  cancelPending() {
    this.generation++;
    this.controller?.abort();
    this.controller = null;
  }
  clear() {
    this.cancelPending();
    if (this.car) {
      this.world.root.remove(this.car);
      this.world.release(this.car);
      this.car = null;
    }
    this.replay = null;
  }

  toggle() {
    this.visible = !this.visible;
    this.world.callbacks.ghostVisibility?.(this.visible);
  }

  select(source: GhostSource) {
    this.clear();
    this.source = source;
    this.visible = true;
    this.world.callbacks.ghostVisibility?.(true);
    savePreference(sourceKey, source);
  }
  // A new personal recording changes the poses, not the car's geometry.
  // Only reuse it between attempts on the same mounted stage and vehicle.
  skipPendingDownload() {
    // Retrying should not wait on a leaderboard request. Once a model
    // exists its GPU preparation must still finish before the countdown.
    if (this.controller) this.cancelPending();
  }

  async refresh() {
    if (this.source === "personal" && !this.world.challenge && this.car) {
      const replay = personalReplay(this.world);
      if (replay) {
        this.replay = replay;
        this.car.visible = false;
        return;
      }
    }
    await this.prepare();
  }

  async prepare() {
    this.clear();
    if (this.world.selection.yard) return;
    if (!this.world.challenge && this.source === "off") {
      this.world.callbacks.ghost?.("Ghost off");
      return;
    }
    const generation = this.generation;
    let replay: unknown = null,
      label = "My best";
    try {
      if (
        this.world.challenge &&
        matchingReplay(
          this.world.challenge.run,
          this.world.selection,
          this.world.selected,
        )
      ) {
        replay = this.world.challenge.run;
        label = "Racing " + this.world.challenge.name;
      } else if (this.source === "personal") {
        replay = personalReplay(this.world);
        if (!replay) {
          this.world.callbacks.ghost?.(
            this.world.best
              ? "Set a new best to record your ghost"
              : "Complete a clean run to record your ghost",
          );
          return;
        }
      } else {
        const rival = this.source === "rival";
        this.world.callbacks.ghost?.(
          rival ? "Finding rival…" : "Loading leader’s ghost…",
        );
        const controller = new AbortController();
        this.controller = controller;
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const query = new URLSearchParams({
            edition: "v2",
            ...(this.world.selection.tour ? { tour: "2" } : {}),
            ...(this.world.selection.region
              ? { region: this.world.selection.region }
              : {}),
            stage: this.world.selection.stage,
            weather: this.world.selection.weather,
            reverse: String(this.world.selection.reverse),
            timeOfDay: timeOfDay(this.world.selection),
            track: String(this.world.selection.track ?? 1),
            car: String(this.world.selected),
          });
          if (rival) query.set("rival", "1");
          const response = await fetch(`/api/rally/ghost?${query}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("unavailable");
          const data = await response.json();
          replay = data.replay;
          label = rival
            ? "Rival · " + data.name
            : data.name
              ? `Leader: ${data.name}`
              : "Leader";
        } finally {
          clearTimeout(timeout);
          if (this.controller === controller) this.controller = null;
        }
      }
      if (
        generation !== this.generation ||
        this.world.disposed ||
        (this.world.mode !== "garage" && this.world.mode !== "finished")
      )
        return;
      if (!matchingReplay(replay, this.world.selection, this.world.selected)) {
        this.world.callbacks.ghost?.(
          this.source === "rival"
            ? "No faster rival recording"
            : "Leader’s ghost unavailable",
        );
        return;
      }
      this.replay = replay;
      // Use the livery and vertex colours, without shading a second physical
      // paint stack. Shared textures are retained by cloneGhost before use.
      const tint = new T.Color("#b6f7ed");
      const cache = new Map<T.Material, T.MeshBasicMaterial>();
      this.car = cloneGhost(this.world.vehicle, "#b6f7ed", 0.3, (source) => {
        const existing = cache.get(source);
        if (existing) return existing;
        const original = source as T.MeshStandardMaterial;
        const material = new T.MeshBasicMaterial({
          map: original.map ?? null,
          alphaMap: original.alphaMap ?? null,
          alphaTest: source.alphaTest,
          vertexColors: source.vertexColors,
          color: new T.Color(original.color ?? 0xffffff).lerp(tint, 0.55),
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
          side: source.side,
        });
        material.forceSinglePass = true;
        cache.set(source, material);
        return material;
      });
      this.car.visible = false;
      this.world.root.add(this.car);
      this.world.callbacks.ghost?.(label);
    } catch {
      if (generation === this.generation)
        this.world.callbacks.ghost?.("Ghost unavailable · racing still works");
    }
  }

  reference(personal: Replay | null = null) {
    return !this.world.challenge && this.source === "off"
      ? personal
      : this.replay;
  }
}
