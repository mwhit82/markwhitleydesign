// Road speeds at the shift points, in simulation units. The last ratio
// reaches redline at the vehicle speed cap. Downshifts have their own band.
const ratios = [0.29, 0.49, 0.68, 0.86, 1];
const shiftDuration = 0.073;
export class Transmission {
  gear = 1;
  rpm = 950;
  torque = 1;
  private remaining = 0;
  reset() {
    this.gear = 1;
    this.rpm = 950;
    this.torque = 1;
    this.remaining = 0;
  }
  step(speedFraction: number, throttle: number, airborne: boolean, dt: number) {
    if (dt <= 0) return;
    const speed = Math.abs(speedFraction);
    this.remaining = Math.max(0, this.remaining - dt);
    if (!airborne) {
      if (speedFraction <= 0.05) {
        this.gear = 1;
        this.remaining = 0;
      } else if (!this.remaining) {
        if (this.gear < ratios.length && speed >= ratios[this.gear - 1]) {
          this.gear++;
          this.remaining = shiftDuration;
        } else if (this.gear > 1 && speed < ratios[this.gear - 2] * 0.84) {
          this.gear--;
        }
      }
    }
    // Soft clutch take-up retains the launch and avoids a hard speed step.
    // Average the clutch ramp over the frame to keep the cut consistent at 30–120 Hz.
    const clutch = this.remaining
      ? ((this.remaining - Math.min(dt, this.remaining) / 2) *
          Math.min(1, this.remaining / dt)) /
        shiftDuration
      : 0;
    this.torque = 1 - 0.43 * clutch;
    const revs = speed / (speedFraction < 0 ? 0.54 : ratios[this.gear - 1]);
    const target = Math.min(
      7350,
      950 + 5650 * revs + throttle * (airborne ? 1200 : 590) * this.torque,
    );
    this.rpm += (target - this.rpm) * (1 - Math.exp(-dt * (clutch ? 24 : 14)));
  }
}
