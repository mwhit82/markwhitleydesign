import type { Vector3 } from "three";

export const pace = 1.06;

// Ease over the edge of the road. Grass limits sustained top speed without
// taking away the traction needed to drive back towards the next gate.
export function vergeDrag(distance: number, hand: boolean) {
  const t = Math.max(0, Math.min(1, (distance - 5.6) / 3.6));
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

// Hold Brake to stop and back out in one motion. Restore the usual reverse
// pull above 32 km/h so the extra acceleration is confined to manoeuvring.
export function brakeForce(speed: number, throttle: number) {
  if (throttle > 0) return speed > 1 ? 25 : 8;
  if (speed > 0) return 30;
  return 8 + 10 * Math.max(0, 1 + speed / 8);
}
