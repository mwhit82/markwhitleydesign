import { readPreference } from "./preferences";
import type { StageSelection, Weather } from "../rally-core/stages";
import type { Yard } from "../rally-core/destinations";
export const weatherDetail: Record<Weather, string> = {
  clear: "Open skies",
  rain: "Standing water",
  fog: "Short sightlines",
  snow: "Packed snow",
  wind: "Blowing grit",
  haze: "Airborne dust",
};
export const yardPath: [number, number][] = [
  [-132, 112],
  [-132, -85],
  [-82, -110],
  [-30, -65],
  [-52, 52],
  [5, 94],
  [48, 34],
  [27, -45],
  [64, -103],
  [128, -72],
  [128, 110],
];
export function sandbox(): StageSelection {
  let yard: Yard = { path: yardPath, features: 2 };
  try {
    const value = JSON.parse(readPreference("yard") || "null");
    if (
      value &&
      Array.isArray(value.path) &&
      value.path.length >= 3 &&
      value.path.length <= 40 &&
      value.path.every(
        (p: number[], i: number) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every(Number.isFinite) &&
          Math.abs(p[0]) <= 144 &&
          Math.abs(p[1]) <= 130 &&
          (!i ||
            Math.hypot(
              p[0] - value.path[i - 1][0],
              p[1] - value.path[i - 1][1],
            ) >= 12),
      ) &&
      [0, 1, 2, 3].includes(value.features)
    )
      yard = value;
  } catch {}
  return {
    stage: "forest",
    weather: "clear",
    timeOfDay: "midday",
    reverse: false,
    yard,
  };
}
export const quotes = [
  "The straight is just a run-up to the next corner.",
  "When in doubt, leave room for the scenery.",
  "A little sideways goes a long way.",
  "The co-driver said left. The car had other plans.",
  "Gravel is just confetti for rally cars.",
  "A good landing starts before the crest.",
];
