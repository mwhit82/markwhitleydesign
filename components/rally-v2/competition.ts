import { daily, matches, tourStage } from "../rally-core/competition";
export { daily, matches, tourStage };
import { locations, presets, courseWeather } from "../rally-core/destinations";
import {
  boardKey,
  stagePoints,
  surfaceGrip,
  type StageSelection,
} from "../rally-core/stages";

export const medals = ["Gold", "Silver", "Bronze"];
export function targets(s: StageSelection) {
  const gold = goldSchedule(s, stagePoints(s));
  return [1, 1.21, 1.65].map((factor) => Math.round(gold * factor * 100) / 100);
}
// The HUD follows the same distance and corner budget as the medal.
// Build the optional lookup once per race, using the mounted route.
export function goldSchedule(
  s: StageSelection,
  points: ReturnType<typeof stagePoints>,
  splits?: number[],
) {
  const turnCost = 0.04 / Math.sqrt(surfaceGrip(s));
  const speed = 25 * 1.156 * 0.94;
  let length = 0,
    turn = 0,
    last = 0;
  if (splits) splits[0] = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    length += a.distanceTo(b);
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    if (i > 1) turn += Math.acos(Math.cos(heading - last));
    last = heading;
    if (splits) {
      // Ease in the standing-start allowance over the first 15 metres.
      splits[i] =
        0.52 * Math.min(1, Math.sqrt(length / 15)) +
        length / speed +
        turnCost * turn;
    }
  }
  const gold = 0.52 + (length - 7) / speed + turnCost * turn;
  if (splits)
    for (let i = splits.length - 1; i >= 0 && splits[i] > gold; i--)
      splits[i] = gold;
  return gold;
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
  previous?: number[];
  ideal?: Record<string, number[]>;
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
      Array.isArray(data.previous) &&
      data.previous.length === locations.length &&
      data.previous.every(positive)
    )
      p.previous = data.previous;
    if (
      data.sectors &&
      typeof data.sectors === "object" &&
      !Array.isArray(data.sectors)
    )
      p.sectors = data.sectors;
    if (
      data.ideal &&
      typeof data.ideal === "object" &&
      !Array.isArray(data.ideal)
    )
      p.ideal = data.ideal;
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
  retry = false,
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
  const bestSectors = (p.ideal ??= {});
  const previous = bestSectors[id];
  const benchmark =
    Array.isArray(previous) && previous.length === 3 && previous.every(positive)
      ? previous
      : splits;
  const ideal = sectors.map((t, i) => Math.min(t, benchmark[i] ?? Infinity));
  if (ideal.length === 3) bestSectors[id] = ideal;
  const goals = targets(s),
    level = goals.findIndex(
      (t) => Math.round(time * 100) <= Math.round(t * 100),
    );
  p.stages++;
  p.air += w.flightTime;
  for (let i = 1; i < trace.length; i++) {
    if (trace[i].length === 4) continue;
    p.distance += Math.hypot(
      trace[i][1] - trace[i - 1][1],
      trace[i][2] - trace[i - 1][2],
    );
  }
  if (level === 0) p.wins++;
  if (w.startBest && time < w.startBest) p.improvements++;
  if (sectors.length === 3 && (!w.startBest || time <= w.startBest))
    p.sectors[id] = sectors;
  // Match the leaderboard. A fresh opening leg replaces partial progress
  // only when recorded, so backing out on the grid preserves the old tour.
  const stage = cup ? tourStage(s) : 0;
  const index = retry ? p.times.length - 1 : stage === 1 ? 0 : p.times.length % locations.length;
  const advanced =
    cup &&
    index >= 0 &&
    stage === index + 1 &&
    ((!retry && !index) || w.selected === p.car);
  const priorLeg = advanced && retry ? p.times[index] : undefined;
  const oldBest = p.bestTotal;
  if (advanced) {
    if (!index && !retry) {
      if (p.times.length === locations.length) p.previous = p.times;
      p.times = [];
      p.car = w.selected;
    }
    p.times[index] = Math.min(time, priorLeg ?? Infinity);
    if (p.times.length === 7)
      p.bestTotal = Math.min(p.bestTotal || Infinity, total(p.times));
  }
  let saved = true;
  try {
    localStorage.setItem(key, JSON.stringify(p));
  } catch {
    saved = false;
  }
  return {
    sectors,
    splits,
    ideal,
    level,
    goals,
    advanced,
    keptTime: priorLeg !== undefined && priorLeg <= time ? priorLeg : undefined,
    canRetry:
      advanced &&
      saved &&
      Math.round(p.times[index] * 100) > Math.round(goals[0] * 100),
    previous: p.previous,
    personalBest:
      advanced &&
      p.times.length === locations.length &&
      (!oldBest || total(p.times) < oldBest),
    times: p.times,
    saved,
  };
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
