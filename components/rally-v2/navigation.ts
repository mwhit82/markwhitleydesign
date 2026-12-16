import { extraVerge } from "../rally-core/course-width";
import type { Vector3 } from "three";
import type { PaceNote } from "../rally-core/codriver";
import type { Ramp } from "../rally-core/jumps";

export type Turn = {
  side: "left" | "right";
  grade: number;
  metres: number;
  after?: { grade: number; side: "left" | "right" };
  urgent?: boolean;
  returnAngle?: number;
};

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
    const prev = corners[i - 1],
      next = corners[i + 1];
    return (
      (!prev ||
        prev.index < index - 1 ||
        Math.abs(prev.turn) < Math.abs(turn)) &&
      (!next || next.index > index + 1 || Math.abs(next.turn) <= Math.abs(turn))
    );
  });
  for (const { index, turn } of peaks.sort(
    (a, b) => Math.abs(b.turn) - Math.abs(a.turn),
  )) {
    const distance = distances[index];
    if (notes.some((n) => Math.abs(n.distance - distance) < 24)) continue;
    const side = turn > 0 ? "right" : "left";
    const angle = Math.abs(turn);
    // Include both shoulders, but keep broad sweepers in the fast grades.
    const span = Math.round(window * 1.9);
    const a = points[Math.max(0, index - span)],
      b = points[Math.max(0, index - span + 5)];
    const c = points[Math.min(end, index + span - 5)],
      d = points[Math.min(end, index + span)];
    const entry = Math.atan2(b.x - a.x, b.z - a.z),
      exit = Math.atan2(d.x - c.x, d.z - c.z);
    const arc = (Math.acos(Math.cos(exit - entry)) * 180) / Math.PI;
    const grade =
      angle >= 130 || (angle >= 77 && arc >= 134)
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
  speed = 0,
): Turn | undefined {
  for (const [i, note] of notes.entries()) {
    const gap = note.distance - progress;
    if (gap < -1) continue;
    const [grade, side] = note.clips[0].split("-");
    if (side === "right" || side === "left") {
      const n = grade === "hairpin" ? 0 : Number(grade);
      const turn: Turn = {
        side,
        grade: n,
        metres: Math.max(0, Math.round(gap)),
      };
      if (speed > 0) {
        const target = 9 + n * 4;
        if (
          speed > target + 0.7 &&
          gap < speed * 0.94 + (speed * speed - target * target) / 36
        )
          turn.urgent = true;
        for (
          let j = i + 1;
          j < notes.length && notes[j].distance - progress < speed * 3.5;
          j++
        ) {
          const [g, s] = notes[j].clips[0].split("-");
          if (s === "left" || s === "right") {
            turn.after = { side: s, grade: g === "hairpin" ? 0 : Number(g) };
            break;
          }
        }
      }
      return turn;
    }
  }
}

// Clamp the rejoin search to the active checkpoint interval. Nearby parallel
// roads may be a whole sector away. Project onto the fixed overhead camera.
export function rejoin(
  points: Vector3[],
  gates: number[],
  cursor: number,
  car: Vector3,
  pitch: number,
) {
  const start = gates[cursor - 1] ?? 0,
    end = gates[cursor] ?? points.length - 1;
  let nearest = start,
    best = Infinity;
  for (let i = start; i <= end; i++) {
    const d = (points[i].x - car.x) ** 2 + (points[i].z - car.z) ** 2;
    if (d < best) {
      nearest = i;
      best = d;
    }
  }
  if (best < (8.5 + extraVerge) ** 2) return;
  const target = points[Math.min(end, nearest + 5)];
  const x = target.x - car.x,
    z = target.z - car.z;
  return {
    angle: (Math.atan2(x - z, -pitch * (x + z)) * 180) / Math.PI,
    metres: Math.round(Math.hypot(x, z)),
  };
}
