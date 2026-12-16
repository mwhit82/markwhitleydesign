export type Command = "left" | "right" | "go" | "brake";

// Each contact owns its action. Releasing one thumb must never release a
// different thumb (or keyboard key), even when both press the same control.
export class DriveInput {
  private held = new Map<number, Command>();
  steer = 0;
  go = false;
  brake = false;

  press(id: number, action: Command) {
    if (this.held.get(id) === action) return;
    this.held.delete(id);
    this.held.set(id, action);
    this.resolve();
  }
  steering(id: number) {
    const action = this.held.get(id);
    return action === "left" || action === "right";
  }
  slide(id: number, direction: "left" | "right") {
    if (this.steering(id)) this.press(id, direction);
  }
  release(id: number) {
    if (this.held.delete(id)) this.resolve();
  }
  reset() {
    this.held.clear();
    this.resolve();
  }
  private resolve() {
    this.steer = 0;
    this.go = this.brake = false;
    // Map insertion order makes the most recent steering input win.
    for (const action of this.held.values()) {
      if (action === "left") this.steer = -1;
      if (action === "right") this.steer = 1;
      if (action === "go") this.go = true;
      if (action === "brake") this.brake = true;
    }
  }
}
