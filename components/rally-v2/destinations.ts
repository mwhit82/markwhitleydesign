import type { StageSelection, TimeOfDay, Weather } from "../rally/stages";

export type Region = "scotland" | "namibia" | "japan";
export type Yard = { path: [number, number][]; features: number };
export const locations = [
  {
    name: "Finland",
    sunHeight: 0.86,
    clock: "05:20 13:10 21:05 23:50".split(" "),
    area: "Jyväskylä",
    stage: "forest",
    track: 1,
    weather: "rain",
    timeOfDay: "sunrise",
    color: "#9fc86e",
  },
  {
    name: "Utah",
    sunHeight: 1.14,
    clock: "06:35 12:55 19:15 22:00".split(" "),
    area: "Moab",
    stage: "desert",
    track: 2,
    weather: "clear",
    timeOfDay: "midday",
    color: "#ff9d58",
  },
  {
    name: "Corsica",
    sunHeight: 1.05,
    clock: "07:10 12:40 18:10 21:30".split(" "),
    area: "Col de Bavella",
    stage: "mountain",
    track: 1,
    weather: "clear",
    timeOfDay: "sunset",
    color: "#ffbd65",
  },
  {
    name: "Sweden",
    sunHeight: 0.58,
    clock: "09:10 11:45 14:20 18:30".split(" "),
    area: "Umeå",
    stage: "alpine",
    track: 1,
    weather: "snow",
    timeOfDay: "midday",
    color: "#c2ecff",
  },
  {
    name: "Scotland",
    sunHeight: 0.78,
    clock: "07:30 12:20 17:10 20:30".split(" "),
    area: "Galloway",
    region: "scotland",
    stage: "forest",
    track: 1,
    weather: "fog",
    timeOfDay: "midday",
    color: "#87ccc4",
  },
  {
    name: "Namibia",
    sunHeight: 1.32,
    clock: "06:10 12:55 19:40 22:15".split(" "),
    area: "Sossusvlei",
    region: "namibia",
    stage: "desert",
    track: 1,
    weather: "haze",
    timeOfDay: "sunset",
    color: "#ff8170",
  },
  {
    name: "Japan",
    sunHeight: 0.98,
    clock: "05:40 11:45 17:50 20:00".split(" "),
    area: "Mount Haruna",
    region: "japan",
    stage: "mountain",
    track: 1,
    weather: "rain",
    timeOfDay: "night",
    color: "#cbabff",
  },
] as const;
export const presets: Record<string, StageSelection> = Object.fromEntries(
  locations.map((l) => [
    l.name,
    {
      tour: 2,
      stage: l.stage,
      track: l.track,
      weather: l.weather,
      timeOfDay: l.timeOfDay,
      reverse: false,
      ...("region" in l ? { region: l.region } : {}),
    },
  ]),
);
export const regions: Record<
  Region,
  {
    stage: string;
    names: string[];
    conditions: Weather[];
    times: TimeOfDay[];
    ground: number;
    points: number[][];
  }
> = {
  scotland: {
    stage: "forest",
    names: ["Lochside", "Cairn Cut", "The Glen"],
    conditions: ["fog", "rain", "clear", "snow"],
    times: ["sunrise", "midday", "sunset", "night"],
    ground: 0x626f45,
    points: [
      [-66, 54],
      [-66, 14],
      [-66, -38],
      [-45, -57],
      [-24, -32],
      [-31, -4],
      [-41, 27],
      [-17, 49],
      [6, 33],
      [1, 4],
      [-7, -22],
      [10, -57],
      [47, -56],
      [65, -29],
      [38, -7],
      [26, 13],
      [50, 27],
      [65, 56],
    ],
  },
  namibia: {
    stage: "desert",
    names: ["Red Dune", "Salt Pan", "Skeleton Coast"],
    conditions: ["clear", "wind", "haze"],
    times: ["sunrise", "midday", "sunset", "night"],
    ground: 0xbe582d,
    points: [
      [-63, 57],
      [-64, 5],
      [-64, -51],
      [-33, -51],
      [-40, -13],
      [-25, 17],
      [-21, 52],
      [10, 53],
      [20, 19],
      [4, -8],
      [3, -48],
      [36, -56],
      [63, -50],
      [61, -14],
      [44, 12],
      [63, 55],
    ],
  },
  japan: {
    stage: "mountain",
    names: ["Caldera Pass", "Cedar Ridge", "Lake Road"],
    conditions: ["rain", "clear", "fog", "snow"],
    times: ["sunrise", "midday", "sunset", "night"],
    ground: 0x46503c,
    points: [
      [-65, 55],
      [-19, 55],
      [38, 55],
      [65, 43],
      [55, 21],
      [12, 21],
      [-19, 30],
      [-56, 21],
      [-64, 2],
      [-30, -8],
      [6, -5],
      [48, -1],
      [65, -23],
      [38, -38],
      [6, -32],
      [-33, -28],
      [-62, -55],
      [-18, -59],
      [29, -58],
      [65, -58],
    ],
  },
};
export const weatherDetail: Record<Weather, string> = {
  clear: "Open skies",
  rain: "Standing water",
  fog: "Short sightlines",
  snow: "Packed snow",
  wind: "Blowing grit",
  haze: "Airborne dust",
};
// Playable conditions for each location's rally season. Sandbox is unrestricted.
const weatherByStage: Partial<Record<StageSelection["stage"], Weather[]>> = {
  forest: ["clear", "rain", "fog", "snow"],
  mountain: ["clear", "rain", "wind"],
  alpine: ["clear", "snow", "fog"],
  desert: ["clear", "wind", "haze"],
};
export function courseWeather(
  s: Pick<StageSelection, "stage" | "region">,
): readonly Weather[] {
  return s.region
    ? regions[s.region].conditions
    : (weatherByStage[s.stage] ?? []);
}
export function destination(s: StageSelection) {
  return locations.find(
    (l) =>
      l.stage === s.stage &&
      ("region" in l ? l.region : undefined) === s.region,
  );
}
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
    const value = JSON.parse(localStorage.getItem("rally2:yard") || "null");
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
