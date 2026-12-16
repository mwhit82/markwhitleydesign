import { roadHalfWidth } from "../rally-core/course-width";
import type { Vector3 } from "three";

export const pace = 1.2;
export const powerGain = 1.11;
export const turnGain = 1.17;

// Let the tail rotate under power, then recover grip as the driver unwinds
// the steering or the slip angle grows. Brake + Go gives touch users a kick.
export function cornerGrip(
  grip: number,
  speed: number,
  lateral: number,
  steer: number,
  throttle: number,
  brake: number,
) {
  const load =
    Math.min(1, Math.max(0, (speed - 5) / 7)) * Math.abs(steer) * throttle;
  // With opposite lock the tyres should immediately bite again.
  if (lateral * steer < 0) return grip;
  const catchSlide = Math.min(
    1,
    Math.max(0, (Math.abs(lateral) / Math.max(1, speed) - 0.74) / 0.31),
  );
  return (
    grip *
    (1 -
      load *
        load *
        (3 - 2 * load) *
        (1 - catchSlide ** 3) *
        (0.93 + 0.055 * brake))
  );
}

// Loosen the rear on corner entry without making small corrections twitchy.
// Carry more front traction again as the car approaches 45 degrees of slip.
export function frontBite(
  speed: number,
  lateral: number,
  steer: number,
  throttle: number,
) {
  const slip = Math.abs(lateral) / Math.max(1, speed);
  // Build rotation progressively at partial lock. Keep the same limits
  // at full lock and restore bite immediately on opposite lock.
  const turnIn = lateral * steer >= 0 ? throttle * Math.abs(steer) ** 1.65 : 0;
  const release = Math.min(1, Math.max(0, (0.98 - slip) / 0.34));
  const normal = 0.31 - 0.16 * Math.min(1, Math.abs(lateral) / 16);
  return normal * (1 - 0.55 * turnIn * release);
}

// Redirect part of the lost sideways velocity along the exit line.
// The result is bounded by the speed before the tyres took hold.
export function carrySlide(
  velocity: Vector3,
  before: number,
  throttle: number,
) {
  const after = velocity.length();
  if (after > 6 && after < before)
    velocity.multiplyScalar(1 + (before / after - 1) * 0.66 * throttle);
}

// Ease over the edge of the road. Grass limits sustained top speed without
// taking away the traction needed to drive back towards the next gate.
export function vergeDrag(distance: number, hand: boolean) {
  const t = Math.max(0, Math.min(1, (distance - roadHalfWidth) / 3.6));
  return (hand ? 0.7 : 0.12) + 0.62 * t * t * (3 - 2 * t);
}

export function steeringAuthority(
  speed: number,
  throttle: number,
  brake: number,
  offRoad: boolean,
) {
  const moving = Math.min(Math.abs(speed) / 7, 1);
  const pullingAway = offRoad ? 0.78 : Math.max(throttle, brake) * 0.48;
  // At a dead stop the driver can still turn out of a head-on impact.
  const sign =
    Math.abs(speed) < 0.8 ? (brake > throttle ? -1 : 1) : Math.sign(speed);
  return Math.max(moving, pullingAway) * sign;
}

// Resolve only incoming motion. Keeping the tangent lets a glancing hit
// slide past a tree, even when the front bumper stays in contact.
export function deflect(v: Vector3, nx: number, nz: number) {
  const incoming = -(v.x * nx + v.z * nz);
  if (incoming <= 0) return 0;
  const impulse = incoming * (incoming > 3 ? 1.14 : 1);
  v.x += nx * impulse;
  v.z += nz * impulse;
  return incoming;
}

// At the invisible map limit, allow a held accelerator to slide along the
// boundary. The moment the driver steers, they have full directional control.
export function edgeTurn(angle: number, nx: number, nz: number, dt: number) {
  const x = Math.sin(angle),
    z = Math.cos(angle);
  const inward = x * nx + z * nz;
  if (inward >= 0) return 0;
  const direction = Math.sign(nx * z - nz * x) || 1;
  return (
    direction * Math.min(dt * 2.2, Math.asin(Math.min(1, -inward)) + 0.035)
  );
}

// Hold Brake to stop and back out in one motion. Extra pull in reverse
// gets the car clear of obstacles without changing forward braking.
export function brakeForce(speed: number, throttle: number, distance = 0) {
  if (throttle > 0) return speed > 1 ? 25 : 8;
  if (speed > 0) return 30;
  // Blend in extra reverse torque across the shoulder for a smooth recovery.
  const verge = Math.max(0, Math.min(1, (distance - roadHalfWidth) / 2));
  return (10 + 14 * Math.max(0, 1 + speed / 10)) * (1 + 0.18 * verge);
}

// Steering rack, rear traction, damper response and engine harmonic.
// Impreza, Escort, Celica, Delta, Sierra, Golf, 205, Clio.
const cars = [
  [1, 1, 1, 0.94],
  [1.035, 0.96, 1.08, 1.06],
  [0.97, 1.06, 0.93, 0.99],
  [1.05, 0.98, 1.12, 1.1],
  [0.98, 0.9, 0.87, 0.91],
  [1.02, 1.08, 1.03, 1.18],
  [1.075, 0.95, 1.16, 1.23],
  [1.04, 1.045, 1.1, 1.14],
].map(([rack, rear, damping, harmonic]) => ({ rack, rear, damping, harmonic }));
export const character = (index: number) => cars[index] ?? cars[0];

export function tyreResponse(
  car: number,
  stage: string,
  weather: string,
  speed: number,
  lateral: number,
  steer: number,
) {
  const loose =
    weather === "snow" || stage === "alpine"
      ? 0.87
      : stage === "forest" && weather === "rain"
        ? 0.94
        : stage === "desert"
          ? 0.96
          : stage === "mountain"
            ? 1.085
            : 1;
  const slip = Math.min(1, Math.abs(lateral) / Math.max(5, Math.abs(speed)));
  const counter = Math.max(0, -Math.sign(lateral) * steer);
  // Unload progressively through turn-in. Restore grip past the peak
  // even if the driver holds lock, faster on deliberate countersteer.
  const load = Math.min(1, Math.max(0,(speed-6)/12))*Math.abs(steer);
  const release = (1-counter)*load*4*slip*(1-slip);
  const balance = car===4 ? .13 : car>=5 ? .052 : .09;
  return (
    character(car).rear * loose * (1 - balance*release + slip * slip * (0.2 + counter * 0.62))
  );
}

// A short steering history stores the loaded outside axle. Only a deliberate
// change of direction while moving releases that load into the next corner.
export class AxleLoad {
  private lean = 0;
  private pedal = 0;
  grip = 1;
  yaw = 1;
  bite = 1;
  reset() {
    this.lean = this.pedal = 0;
    this.grip = this.yaw = this.bite = 1;
  }
  update(
    dt: number,
    car: number,
    speed: number,
    lateral: number,
    steer: number,
    gas: number,
    brake: number,
    grounded: boolean,
  ) {
    if (!grounded || speed < 4) {
      this.reset();
      return;
    }
    const front = car >= 5,
      rear = car === 4;
    const speedWeight = Math.min(1, (speed - 4) / 10);
    const catchSlide = Math.max(
      0,
      1 - Math.abs(lateral) / Math.max(6, speed * 0.84),
    );
    const flick = Math.max(0, -this.lean * steer) * speedWeight * catchSlide;
    const transfer =
      (Math.max(0, this.pedal - gas) * 0.74 + brake * 0.72) *
      speedWeight *
      catchSlide;
    const drive = gas * Math.abs(steer) * speedWeight;
    this.lean += (steer - this.lean) * (1 - Math.exp(-dt * 6));
    this.pedal += (gas - this.pedal) * (1 - Math.exp(-dt * 8));
    this.grip =
      (1 + drive * (front ? (car === 6 ? 1.15 : 1.8) : rear ? -0.3 : 0.05)) *
      (1 - 0.28 * transfer - 0.24 * flick);
    this.yaw =
      1 +
      flick * (front ? 0.44 : rear ? 0.64 : 0.54) +
      transfer * (front ? 0.19 : 0.13) +
      drive * (front ? -0.06 : rear ? 0.12 : 0.012) * catchSlide;
    this.bite =
      1 +
      drive * (front ? (car === 6 ? 0.9 : 1.12) : rear ? -0.36 : 0.12) -
      transfer * 0.16;
  }
}

export function saturation(seconds: number) {
  return 1 - Math.exp(-Math.max(0, seconds) / 16);
}
export function roadGrip(weather: string, seconds: number, error: number) {
  const packed = Math.max(0, 1 - (error * error) / 6.25);
  const wet = weather === "rain",
    snow = weather === "snow";
  const depth = wet || snow ? saturation(seconds) : 0;
  return 1 + 0.056 * packed - depth * (1 - 0.8 * packed) * (wet ? 0.115 : 0.15);
}
