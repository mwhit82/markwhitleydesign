import type { Vector3 } from "three";

export const pace = 1.156;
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
    velocity.multiplyScalar(1 + (before / after - 1) * 0.57 * throttle);
}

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

// Steering rack, rear traction, damper response and engine harmonic.
// Impreza, Escort, Celica, Delta, Sierra, Golf, 205, Clio.
const cars = [
  [1,1,1,.94],[1.035,.96,1.08,1.06],[.97,1.06,.93,.99],[1.05,.98,1.12,1.1],
  [.98,.9,.87,.91],[1.02,1.08,1.03,1.18],[1.075,.95,1.16,1.23],[1.04,1.045,1.1,1.14]
].map(([rack,rear,damping,harmonic])=>({rack,rear,damping,harmonic}));
export const character=(index:number)=>cars[index]??cars[0];

export function tyreResponse(car:number,stage:string,weather:string,speed:number,lateral:number,steer:number){
 const loose=weather==="snow"||stage==="alpine"?.91:stage==="forest"&&weather==="rain"?.94:stage==="desert"?.96:stage==="mountain"?1.045:1;
 const slip=Math.min(1,Math.abs(lateral)/Math.max(5,Math.abs(speed)));
 const counter=Math.max(0,-Math.sign(lateral)*steer);
 return character(car).rear*loose*(1+slip*slip*(.16+counter*.34));
}
