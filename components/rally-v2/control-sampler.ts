import { MathUtils } from "three";
import type { RallyWorld } from "./world";
type Controls = Pick<
  RallyWorld,
  | "blur"
  | "callbacks"
  | "menuOpen"
  | "mode"
  | "choose"
  | "selected"
  | "pause"
  | "resetPosition"
  | "toggleGhost"
  | "skipCelebration"
  | "touchHeld"
  | "touchSteer"
  | "keys"
  | "driveInput"
  | "controls"
>;

export class ControlSampler {
  private connected = false;
  private readonly previousButtons: boolean[] = [];
  private readonly state = {
    steer: 0,
    throttle: 0,
    brake: 0,
    hand: false,
    sensitivity: 1,
  };

  // Reused for the current frame. Copy individual values before replay overrides.
  sample(world: Controls, dt: number, pad?: Gamepad | null) {
    let steer = 0,
      throttle = 0,
      brake = 0,
      hand = false;
    if (!!pad !== this.connected) {
      if (!pad && this.connected) world.blur();
      this.connected = !!pad;
      world.callbacks.pad(
        pad ? "Controller connected" : "Controller disconnected",
      );
    }
    if (pad) {
      const buttons = pad.buttons,
        edge = (i: number) => buttons[i]?.pressed && !this.previousButtons[i];
      steer = Math.abs(pad.axes[0] || 0) > 0.12 ? pad.axes[0] : 0;
      throttle = pad.buttons[7]?.value || 0;
      brake = pad.buttons[6]?.value || 0;
      hand = !!buttons[0]?.pressed;
      if (
        world.menuOpen ||
        world.mode === "garage" ||
        world.mode === "paused" ||
        world.mode === "finished"
      ) {
        if (edge(12)) world.callbacks.menu?.("previous");
        if (edge(13)) world.callbacks.menu?.("next");
        if (edge(14)) world.callbacks.menu?.("left");
        if (edge(15)) world.callbacks.menu?.("right");
        if (edge(0)) world.callbacks.menu?.("activate");
        if (edge(1) || edge(9)) world.callbacks.menu?.("back");
        if (world.mode === "garage" && !world.menuOpen) {
          if (edge(4)) world.choose(world.selected - 1);
          if (edge(5)) world.choose(world.selected + 1);
        }
      } else {
        if (edge(9)) world.pause();
        if (edge(3) && world.mode === "race") world.resetPosition();
        if (edge(2) && world.mode === "race") world.toggleGhost();
        if (edge(0) && world.mode === "celebrating") world.skipCelebration();
      }
      this.previousButtons.length = buttons.length;
      for (let i = 0; i < buttons.length; i++)
        this.previousButtons[i] = buttons[i].pressed;
    } else if (this.previousButtons.length) this.previousButtons.length = 0;
    if (!world.touchHeld) world.touchSteer *= Math.exp(-dt * 13);
    if (world.touchHeld || Math.abs(world.touchSteer) > 0.005)
      steer = world.touchSteer;
    if (world.keys.has("KeyA") || world.keys.has("ArrowLeft")) steer = -1;
    if (world.keys.has("KeyD") || world.keys.has("ArrowRight")) steer = 1;
    if (world.keys.has("KeyW") || world.keys.has("ArrowUp")) throttle = 1;
    if (world.keys.has("KeyS") || world.keys.has("ArrowDown")) brake = 1;
    {
      if (world.driveInput.steer) steer = world.driveInput.steer;
      if (world.driveInput.go) throttle = 1;
      if (world.driveInput.brake) brake = 1;
    }
    hand = hand || world.keys.has("Space");
    // Keep full-lock inputs normalised for tyres, haptics and animation.
    // Gain above 1 belongs on yaw, or digital steering clips at 100%.
    const sensitivity = world.controls.sensitivity;
    steer = MathUtils.clamp(steer * Math.min(1, sensitivity), -1, 1);
    const state = this.state;
    state.steer = steer;
    state.throttle = throttle;
    state.brake = brake;
    state.hand = hand;
    state.sensitivity = sensitivity;
    return state;
  }
}
