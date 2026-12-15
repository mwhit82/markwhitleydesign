import { destination } from "../rally-core/destinations";
import * as T from "three";
import type { StageSelection } from "../rally-core/stages";

// The race camera sees very little sky. Carry the horizon into the distance
// fog, the paint reflections and the billboards used for distant trees.
const hours = {
  sunrise: {
    direction: [-68, 21, -32],
    sun: 0xffa069,
    power: 4.65,
    sky: 0x99b5ff,
    ground: 0x805395,
    fill: 1.52,
    environment: 0.34,
    horizon: 0xffb5bf,
    zenith: 0x7979be,
    canopy: 0xdcb8c8,
    far: 96,
  },
  midday: {
    direction: [-35, 73, 22],
    sun: 0xfff6e7,
    power: 3.35,
    sky: 0xd1eaff,
    ground: 0x655841,
    fill: 1.48,
    environment: 0.52,
    horizon: 0xc2def2,
    zenith: 0x366eb2,
    canopy: 0xffffff,
    far: 159,
  },
  sunset: {
    direction: [65, 18, 18],
    sun: 0xff9f62,
    power: 4.88,
    sky: 0xd5a9ba,
    ground: 0x684283,
    fill: 1.39,
    environment: 0.27,
    horizon: 0xffbe96,
    zenith: 0x633d87,
    canopy: 0xfab48e,
    far: 92,
  },
  night: {
    direction: [-37, 54, 36],
    sun: 0x90baff,
    power: 0.85,
    sky: 0x80a5ef,
    ground: 0x243964,
    fill: 0.65,
    environment: 0.15,
    horizon: 0x1b325a,
    zenith: 0x050a20,
    canopy: 0x425987,
    far: 80,
  },
};

export function daylight(selection: StageSelection) {
  const time = selection.timeOfDay ?? "midday";
  const h = hours[time];
  const mist = selection.weather === "fog" || selection.weather === "haze";
  const rain = selection.weather === "rain" || selection.weather === "snow";
  const cover = mist ? 0.47 : rain ? 0.36 : 0;
  const night = time === "night";
  const cloud = new T.Color(night ? 0x455676 : 0xa6b7cd);
  const tint = (color: number) => new T.Color(color).lerp(cloud, cover);
  const snow =
    (selection.stage === "alpine" || selection.weather === "snow") && !night;
  // Bounce light carries the colour of the surface up into shaded faces.
  const terrain = snow
    ? 0xbacfe7
    : selection.stage === "desert"
      ? 0xbb7046
      : selection.region === "scotland"
        ? 0x536559
        : selection.stage === "forest"
          ? 0x657448
          : 0x877668;
  const haze =
    selection.weather === "haze"
      ? 0xdfad80
      : selection.region === "scotland"
        ? 0x9db3b5
        : snow
          ? 0xc5d9ef
          : 0x9bafc6;
  const direction = new T.Vector3(...h.direction);
  if (!night && !selection.yard)
    direction.y *= destination(selection)?.sunHeight ?? 1;
  return {
    direction: direction.normalize(),
    sun: tint(h.sun),
    power: h.power * (1 - cover) * (snow ? 0.78 : 1),
    sky: tint(h.sky),
    ground: new T.Color(h.ground).lerp(
      new T.Color(terrain),
      night ? 0.045 : snow ? 0.48 : 0.38,
    ),
    fill: h.fill * (snow ? 0.83 : 1) * (night ? 1 : 0.96 + 0.42 * cover),
    shadow: night ? 0 : mist ? 0.28 : rain ? 0.44 : 0.88,
    environment: h.environment,
    exposure: night ? 1.04 : snow ? 0.8 : 0.97,
    horizon: tint(h.horizon).lerp(
      new T.Color(haze),
      night ? 0.015 : mist ? 0.56 : rain ? 0.31 : 0.075,
    ),
    zenith: tint(h.zenith),
    canopy: tint(h.canopy),
    near: mist ? 47 : rain ? 48 : time === "midday" ? 54 : 50,
    far: mist ? 85 : rain ? Math.min(h.far + 7, 105) : h.far,
  };
}

// Three's linear fog uses view-space depth. Keep the same clear space
// around the car through camera cuts, elevation changes and corner lookahead.
export function followHaze(
  fog: T.Fog,
  camera: T.Camera,
  car: T.Vector3,
  near: number,
  far: number,
) {
  camera.updateMatrix();
  const m = camera.matrix.elements;
  const depth =
    (m[12] - car.x) * m[8] + (m[13] - car.y) * m[9] + (m[14] - car.z) * m[10];
  const shift = Math.max(12, depth) - 53.55;
  fog.near = near + shift;
  fog.far = far + shift;
}
