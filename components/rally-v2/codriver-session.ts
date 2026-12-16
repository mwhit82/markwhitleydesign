import type { RallyWorld } from "./world";
import { readPreference, savePreference } from "./preferences";
import { stageCalls, rejoin, nextTurn, type Turn } from "./navigation";
import { paceNotes, PaceScheduler } from "../rally-core/codriver";
import type { Ramp } from "../rally-core/jumps";
import type { RenderPipeline } from "./render-pipeline";
export class CodriverSession {
  constructor(
    private world: RallyWorld,
    private pipeline: RenderPipeline,
  ) {}
  enabled = readPreference("rally-codriver") !== "false";
  private pace: PaceScheduler | null = null;
  private routeDistances: number[] = [];
  private subtitleUntil = 0;
  private subtitleText = "";
  private showSubtitle(text: string) {
    if (text !== this.subtitleText) {
      this.subtitleText = text;
      this.world.callbacks.subtitle?.(text);
    }
  }
  private returning = false;
  guidance(): Turn | undefined {
    if (this.world.selection.yard || !this.pace) return;
    // Show the opening turn on the grid without advancing voice or recovery.
    if (this.world.mode === "countdown") return nextTurn(this.pace.notes, 0);
    if (this.world.mode !== "race") return;
    const back = rejoin(
      this.world.points,
      this.world.checkpoints,
      this.world.checkpoint,
      this.world.vehicle.position,
      Math.abs(this.world.camera.matrixWorld.elements[9]),
    );
    if (this.returning !== !!back) {
      this.returning = !!back;
      if (back) {
        this.world.audio?.stopVoice();
        this.showSubtitle("");
      } else this.pace.resync(this.paceDistance(), true);
    }
    if (back)
      return {
        side: "right",
        grade: 0,
        metres: back.metres,
        returnAngle: back.angle,
      };
    return nextTurn(
      this.pace.notes,
      this.paceDistance(),
      this.world.velocity.length(),
    );
  }
  private paceDistance() {
    const index = Math.max(
        0,
        Math.min((this.world.points.length - 1), this.world.routeProgress(this.world.vehicle.position)),
      ),
      i = Math.floor(index);
    return (
      (this.routeDistances[i] ?? 0) +
      ((this.routeDistances[Math.min((this.world.points.length - 1), i + 1)] ?? 0) -
        (this.routeDistances[i] ?? 0)) *
        (index - i)
    );
  }
  toggle() {
    this.enabled = !this.enabled;
    savePreference("rally-codriver", String(this.enabled));
    this.world.audio?.stopVoice();
    this.showSubtitle("");
    this.pace?.resync(this.paceDistance());
  }

  clear() {
    this.pace = null;
    this.routeDistances = [];
    this.returning = false;
    this.subtitleUntil = 0;
    this.showSubtitle("");
  }
  start(ramps: Ramp[]) {
    this.routeDistances = [0];
    for (let i = 1; i < this.world.points.length; i++)
      this.routeDistances.push(
        this.routeDistances[i - 1] +
          this.world.points[i].distanceTo(this.world.points[i - 1]),
      );
    this.pace = new PaceScheduler(
      this.world.selection.tour && !this.world.selection.yard
        ? stageCalls(this.world.points, this.routeDistances, ramps)
        : paceNotes(this.world.selection),
    );
  }
  onMode(mode: RallyWorld["mode"]) {
    if (mode !== "race") this.showSubtitle("");
    if (mode === "race" && this.world.mode === "paused")
      this.pace?.resync(this.paceDistance());
  }
  recover() {
    this.returning = false;
    this.world.audio?.stopVoice();
    this.showSubtitle("");
    this.pace?.resync(this.paceDistance(), true);
  }
  update() {
    if (
      this.world.mode === "race" &&
      !this.world.selection.yard &&
      this.enabled &&
      !this.returning
    ) {
      const note = this.pace?.update(
        this.paceDistance(),
        this.world.velocity.length(),
        this.world.time,
        true,
      );
      if (note) {
        this.showSubtitle(note.text);
        this.subtitleUntil =
          this.world.time + Math.max(2.5, note.clips.length * 1.7);
        if (!this.world.muted) {
          this.pipeline.performanceSession?.audioEvent("pace note");
          this.world.audio?.speak(note.clips);
          if (this.world.audio)
            this.pipeline.metrics.voice(this.world.audio.diagnostics);
        }
      }
      if (this.world.time >= this.subtitleUntil) this.showSubtitle("");
    }
  }
}
