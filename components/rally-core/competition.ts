import { boardKey, type StageSelection } from "./stages";
import { locations, presets, courseWeather } from "./destinations";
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
