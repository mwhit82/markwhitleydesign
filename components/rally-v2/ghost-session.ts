import type * as T from "three";
import type { RallyWorld } from "./world";
import {
  matchingReplay,
  replayKey,
  type GhostSource,
  type Replay,
} from "../rally-core/replay";
import { timeOfDay } from "../rally-core/stages";
import { cloneGhost } from "../rally-core/visual-resources";

const sourceKey = "rally2:rally-ghost-source";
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
    try {
      const stored = localStorage.getItem(sourceKey);
      if (
        stored === "off" ||
        stored === "personal" ||
        stored === "leader" ||
        stored === "rival"
      )
        this.source = stored;
    } catch {}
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
    try {
      localStorage.setItem(sourceKey, source);
    } catch {}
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
        replay = JSON.parse(
          localStorage.getItem(
            "rally2:" + replayKey(this.world.selection, this.world.selected),
          ) || "null",
        );
        if (
          !matchingReplay(
            replay,
            this.world.selection,
            this.world.selected,
            this.world.best ?? undefined,
          )
        ) {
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
      this.car = cloneGhost(this.world.vehicle, "#b6f7ed", 0.3);
      this.car.visible = false;
      this.world.root.add(this.car);
      this.world.callbacks.ghost?.(label);
    } catch {
      if (generation === this.generation)
        this.world.callbacks.ghost?.("Ghost unavailable · racing still works");
    }
  }

  reference() {
    let reference = this.replay;
    if (!this.world.challenge && this.source === "off") {
      try {
        const personal = JSON.parse(
          localStorage.getItem(
            "rally2:" + replayKey(this.world.selection, this.world.selected),
          ) || "null",
        );
        if (
          matchingReplay(
            personal,
            this.world.selection,
            this.world.selected,
            this.world.best ?? undefined,
          )
        )
          reference = personal;
      } catch {}
    }
    return reference;
  }
}
