import { RallyAudio } from "./audio";
import type { RallyWorld } from "./world";
import type { SeasonalSound } from "./sound";
const muteKey = "rally2:rally-muted";
export class AudioSession {
  audio: RallyAudio | null = null;
  muted = false;
  unlocked = false;
  constructor(
    private world: Pick<
      RallyWorld,
      "mode" | "selected" | "selection" | "disposed" | "callbacks"
    >,
    private soundBank: SeasonalSound,
  ) {
    try {
      this.muted = localStorage.getItem(muteKey) === "true";
    } catch {}
  }
  start() {
    this.prepareAudio();
    // Browsers that allow autoplay can start immediately. A blocked attempt
    // stays silent and the existing trusted-input handlers retry automatically.
    if (!this.muted && !document.hidden)
      void this.audio?.enable().catch(() => {});
  }
  async sound(muted: boolean) {
    if (!muted) this.unlocked = true;
    this.muted = muted;
    try {
      localStorage.setItem(muteKey, String(muted));
    } catch {}
    if (muted) {
      this.audio?.pause();
      return;
    }
    try {
      await this.ensureAudio();
    } catch (error) {
      this.audio?.pause();
      throw error;
    }
  }
  audioFailed() {
    // Playback availability is separate from the player's remembered mute choice.
    if (!this.world.disposed && !this.muted && this.unlocked)
      this.world.callbacks.audioError?.();
  }
  unlockAudio() {
    this.unlocked = true;
    void this.ensureAudio().catch(() => this.audioFailed());
  }
  private prepareAudio() {
    if (this.audio) return;
    this.audio = new RallyAudio(
      () => this.audioFailed(),
      (active) => this.world.callbacks.audioPlayback?.(active),
      this.soundBank,
    );
    this.audio.setCar(this.world.selected);
    this.audio.setEnvironment(this.world.selection.stage);
    this.audio.setMode(this.world.mode);
    this.audio.replayMotor = false;
  }
  async ensureAudio() {
    if (!this.unlocked) return;
    if (
      this.muted ||
      this.world.disposed ||
      document.hidden ||
      this.world.mode === "paused"
    )
      return;
    this.prepareAudio();
    await this.audio?.enable();
  }
  dispose() {
    this.audio?.dispose();
  }
}
