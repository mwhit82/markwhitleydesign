import { pace } from "./driving";
import { locations, presets, courseWeather } from "./destinations";
import {
  boardKey,
  stagePoints,
  surfaceGrip,
  type StageSelection,
} from "../rally/stages";

export const medals = ["Gold", "Silver", "Bronze"];
const london = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function daily(now = new Date()) {
  const date = london.format(now).split("/").reverse().join("-");
  const day = Math.floor(Date.parse(date) / 86400000);
  const base = presets[locations[day % locations.length].name];
  const conditions = courseWeather(base);
  const selection: StageSelection = {
    ...base,
    track: (1 + (Math.floor(day / 7) % 3)) as 1 | 2 | 3,
    reverse: day % 2 === 1,
    weather: conditions[Math.floor(day / 21) % conditions.length],
  };
  return { date, selection, car: day % 8 };
}
export function matches(
  s: StageSelection,
  car: number,
  event: ReturnType<typeof daily>,
) {
  return car === event.car && boardKey(s) === boardKey(event.selection);
}
export function tourStage(s: StageSelection) {
  return (
    locations.findIndex((l) => boardKey(presets[l.name]) === boardKey(s)) + 1
  );
}
export function targets(s: StageSelection) {
  // Budget time for the launch and the cumulative change of heading.
  // A flowing route should demand a higher average than tight, icy bends.
  const points = stagePoints(s);
  let length = 0,
    turn = 0,
    last = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    length += a.distanceTo(b);
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    if (i > 1) turn += Math.acos(Math.cos(heading - last));
    last = heading;
  }
  // Benchmarked at race speed on Forest Run and Mount Haruna. Include
  // the run-up but account for the seven-metre finish gate radius.
  const gold =
    0.52 +
    (length - 7) / (25 * pace * 0.94) +
    (0.04 * turn) / Math.sqrt(surfaceGrip(s));
  return [1, 1.21, 1.65].map((factor) => Math.round(gold * factor * 100) / 100);
}
const key = "rally2:career:1";
type Profile = {
  stages: number;
  distance: number;
  air: number;
  wins: number;
  improvements: number;
  times: number[];
  car: number;
  bestTotal: number;
  ideal?: Record<string,number[]>;
  sectors: Record<string, number[]>;
};
const positive = (v: number) => Number.isFinite(v) && v > 0 && v <= 600;
export function profile(): Profile {
  const p: Profile = {
    stages: 0,
    distance: 0,
    air: 0,
    wins: 0,
    improvements: 0,
    times: [],
    car: 0,
    bestTotal: 0,
    sectors: {},
  };
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    for (const field of [
      "stages",
      "distance",
      "air",
      "wins",
      "improvements",
      "bestTotal",
    ] as const)
      if (Number.isFinite(data[field]) && data[field] >= 0)
        p[field] = data[field];
    if (
      Number.isInteger(data.car) &&
      data.car >= 0 &&
      data.car < 8 &&
      Array.isArray(data.times) &&
      data.times.length <= 7 &&
      data.times.every(positive)
    ) {
      p.car = data.car;
      p.times = data.times;
    }
    if (
      data.sectors &&
      typeof data.sectors === "object" &&
      !Array.isArray(data.sectors)
    )
      p.sectors = data.sectors;
    if(data.ideal && typeof data.ideal==="object"&&!Array.isArray(data.ideal))p.ideal=data.ideal;
  } catch {}
  return p;
}
export const total = (times: number[]) => times.reduce((sum, t) => sum + t, 0);
export function recordFinish(
  w: {
    selection: StageSelection;
    selected: number;
    startBest: number | null;
    sectorGates: number[];
    flightTime: number;
  },
  time: number,
  trace: number[][],
  cup: boolean,
) {
  const p = profile(),
    s = w.selection;
  const id = boardKey(s) + ":" + w.selected;
  const [a, b] = w.sectorGates;
  const sectors = [a, b - a, time - b].filter(positive);
  const prior = p.sectors[id];
  const splits =
    Array.isArray(prior) && prior.length === 3 && prior.every(positive)
      ? prior
      : [];
  const bestSectors=p.ideal??={};
  const previous=bestSectors[id];
  const benchmark=Array.isArray(previous)&&previous.length===3&&previous.every(positive)?previous:splits;
  const ideal=sectors.map((t,i)=>Math.min(t,benchmark[i]??Infinity));
  if(ideal.length===3)bestSectors[id]=ideal;
  const goals = targets(s),
    level = goals.findIndex(
      (t) => Math.round(time * 100) <= Math.round(t * 100),
    );
  p.stages++;
  p.air += w.flightTime;
  for (let i = 1; i < trace.length; i++)
    p.distance += Math.hypot(
      trace[i][1] - trace[i - 1][1],
      trace[i][2] - trace[i - 1][2],
    );
  if (level === 0) p.wins++;
  if (w.startBest && time < w.startBest) p.improvements++;
  if (sectors.length === 3 && (!w.startBest || time <= w.startBest))
    p.sectors[id] = sectors;
  const index = p.times.length % locations.length;
  const advanced =
    cup &&
    boardKey(presets[locations[index].name]) === boardKey(s) &&
    (!index || w.selected === p.car);
  if (advanced) {
    if (!index) {
      p.times = [];
      p.car = w.selected;
    }
    p.times.push(time);
    if (p.times.length === 7)
      p.bestTotal = Math.min(p.bestTotal || Infinity, total(p.times));
  }
  let saved = true;
  try {
    localStorage.setItem(key, JSON.stringify(p));
  } catch {
    saved = false;
  }
  return { sectors, splits, ideal, level, goals, advanced, times: p.times, saved };
}

// Read existing local bests on demand so earlier runs count too. A new
// personal best replaces a result, never duplicates a trophy.
export function cabinet() {
  const rows: {
    name: string;
    selection: StageSelection;
    car: number;
    time: number;
    level: number;
  }[] = [];
  const prefix = "rally2:pocket-rally-best-";
  const saved = new Map<string, { time: number; car: number }>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const time = Number(localStorage.getItem(key));
      const car = Number(key.slice(-1));
      if (!positive(time) || !/-[0-7]$/.test(key)) continue;
      const course = key.slice(prefix.length, -2);
      if ((saved.get(course)?.time ?? Infinity) > time)
        saved.set(course, { time, car });
    }
  } catch {
    return rows;
  }
  if (!saved.size) return rows;
  for (const { name } of locations) {
    const preset = presets[name];
    for (const track of [1, 2, 3] as const)
      for (const weather of courseWeather(preset))
        for (const reverse of [false, true])
          for (const timeOfDay of [
            "midday",
            "sunrise",
            "sunset",
            "night",
          ] as const) {
            const selection = { ...preset, track, weather, reverse, timeOfDay };
            const best = saved.get(boardKey(selection));
            if (!best) continue;
            const level = targets(selection).findIndex(
              (t) => Math.round(best.time * 100) <= Math.round(t * 100),
            );
            rows.push({ name, selection, ...best, level });
          }
  }
  return rows;
}
