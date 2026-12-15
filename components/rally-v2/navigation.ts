import type { Vector3 } from "three";
import type { PaceNote } from "../rally/codriver";
import type { Ramp } from "../rally/jumps";

export type Turn = { side: "left" | "right"; grade: number; metres: number };

// V2 route variants can be mirrored, smoothed or reversed. Measure signed
// changes of heading in driving order, once at stage start.
export function stageCalls(
  points: Vector3[],
  distances: number[],
  ramps: Ramp[],
) {
  const end = points.length - 1;
  const window = Math.max(3, Math.round((16 * end) / distances[end]));
  const corners: { index: number; turn: number }[] = [];
  for (let i = window; i <= end - window; i++) {
    const a = points[i - window],
      b = points[i],
      c = points[i + window];
    const x = b.x - a.x,
      z = b.z - a.z,
      dx = c.x - b.x,
      dz = c.z - b.z;
    const turn = (Math.atan2(x * dz - z * dx, x * dx + z * dz) * 180) / Math.PI;
    if (Math.abs(turn) < 18) continue;
    corners.push({ index: i, turn });
  }
  const notes: PaceNote[] = [];
  // A long sweeping bend can have two shoulders more than 24 m apart.
  const peaks = corners.filter(({ index, turn }, i) => {
    const prev = corners[i - 1], next = corners[i + 1];
    return (!prev || prev.index < index - 1 || Math.abs(prev.turn) < Math.abs(turn)) &&
      (!next || next.index > index + 1 || Math.abs(next.turn) <= Math.abs(turn));
  });
  for (const { index, turn } of peaks.sort(
    (a, b) => Math.abs(b.turn) - Math.abs(a.turn),
  )) {
    const distance = distances[index];
    if (notes.some((n) => Math.abs(n.distance - distance) < 24)) continue;
    const side = turn > 0 ? "right" : "left";
    const angle = Math.abs(turn);
    const grade =
      angle >= 130
        ? "hairpin"
        : angle >= 95
          ? 1
          : angle >= 70
            ? 2
            : angle >= 50
              ? 3
              : angle >= 33
                ? 4
                : 5;
    const text =
      grade === "hairpin"
        ? `Hairpin ${side}`
        : `${turn > 0 ? "Right" : "Left"} ${grade}`;
    notes.push({ index, distance, text, clips: [`${grade}-${side}`] });
  }
  for (const { index, grade } of ramps)
    if (!grade)
      notes.push({
        index,
        distance: distances[index],
        text: "Crest",
        clips: ["crest"],
      });
  notes.push({
    index: end,
    distance: distances[end],
    text: "To finish",
    clips: ["finish"],
  });
  return notes.sort((a, b) => a.distance - b.distance);
}

// Independent of the speech cursor: combined calls can be spoken well
// before the first apex. Keep the current turn until the car reaches it.
export function nextTurn(
  notes: PaceNote[],
  progress: number,
): Turn | undefined {
  for (const note of notes) {
    const gap = note.distance - progress;
    if (gap < -1) continue;
    const [grade, side] = note.clips[0].split("-");
    if (side === "right" || side === "left")
      return {
        side,
        grade: grade === "hairpin" ? 0 : Number(grade),
        metres: Math.max(0, Math.round(gap)),
      };
  }
}
