import type { RouteIndex } from "../rally-core/route-index";
import type { RallyWorld } from "./world";
type Place = (
  key: string,
  x: number,
  z: number,
  size: number,
  yaw?: number,
) => void;
type Reserved = { x: number; z: number; r: number };
type Height = (x: number, z: number) => number;

// Reserve the banks before placing any nearby vegetation.
export function planStreams(
  world: Pick<RallyWorld, "selection" | "points" | "atmosphere">,
  index: RouteIndex,
  raisedBanks: boolean,
  height: Height,
  reserved: Reserved[],
  add: Place,
) {
  if (world.selection.stage === "desert") return;
  const route = world.points,
    vertices: number[] = [],
    triangles: number[] = [],
    uv: number[] = [];
  // The raised earth runs 13 m out from the centreline. Keep the entire
  // channel clear so the bank cannot bury the water or the footbridge.
  const clearance = raisedBanks ? 14.5 : 9.5;
  const used: number[] = [];
  for (const anchor of [31, 261, 477]) {
    let found = false;
    for (let i = anchor; i < Math.min(anchor + 135, 625) && !found; i += 5) {
      if (used.some((n) => Math.abs(n - i) < 90)) continue;
      const p = route[i],
        d = route[i + 9]
          .clone()
          .sub(route[i - 9])
          .normalize();
      for (const side of [1, -1]) {
        const at = (t: number, offset = 0) => {
          const w =
            side *
              (clearance +
                1.8 +
                0.54 * Math.sin(t * 0.36) +
                0.65 * Math.sin(t * 0.16)) +
            offset;
          return { x: p.x + d.x * t + d.z * w, z: p.z + d.z * t - d.x * w };
        };
        // Widen the outer bank into a pool downstream of the footbridge.
        const inlet = (t: number) =>
          world.selection.stage === "forest" &&
          !world.selection.region &&
          anchor === 261 &&
          t > 2 &&
          t < 12
            ? 2.25 * Math.sin(((t - 2) * Math.PI) / 10) ** 2
            : 0;
        const path = Array.from({ length: 29 }, (_, j) =>
          at(j - 14, side * inlet(j - 14)),
        );
        if (
          path.some(
            ({ x, z }, j) =>
              index.nearest(x, z).distance < clearance + inlet(j - 14) ||
              world.atmosphere.reserved(x, z) ||
              reserved.some(
                (q) =>
                  (x - q.x) ** 2 + (z - q.z) ** 2 <
                  (q.r + 1.4 + inlet(j - 14)) ** 2,
              ),
          )
        )
          continue;
        found = true;
        used.push(i);
        for (let j = 0; j < path.length; j += 2)
          reserved.push({ ...path[j], r: 1.68 + inlet(j - 14) });
        const yaw = Math.atan2(d.x, d.z);
        const bridge = at(0);
        add("footbridge", bridge.x, bridge.z, 1.03, yaw + Math.PI / 2);
        for (let j = 0; j <= 56; j++) {
          const t = j / 2 - 14,
            w =
              (1.06 + inlet(t) * 0.73 + 0.16 * Math.sin(t * 0.68)) *
              Math.min(1, (14.1 - Math.abs(t)) * 0.31);
          for (const offset of [-1.36, -0.93, -0.44, 0, 0.44, 0.93, 1.36]) {
            const { x, z } = at(t, side * inlet(t) + w * offset);
            const a = vertices.length / 3;
            vertices.push(x, height(x, z) + 0.066, z);
            uv.push(offset, t);
            if (j && offset > -1.36)
              triangles.push(a - 8, a - 7, a, a - 8, a, a - 1);
          }
          if (j % 2 === 0 && Math.abs(t) > 1.65) {
            const { x, z } = at(
              t,
              side * inlet(t) + w * (j % 4 === 0 ? 1 : -1),
            );
            // Break up the tips of the ribbon with boulders and plants along the bank.
            const ice = world.selection.stage === "alpine";
            if (Math.abs(t) === 14)
              add(ice ? "snowrock" : "granite", x, z, 0.86, t);
            else if (Math.abs(t) > 11 && !ice)
              add(
                world.selection.stage === "mountain" ? "bracken" : "fern",
                x,
                z,
                1.18,
                t,
              );
            else
              add("grit", x, z, 0.18 + 0.15 * Math.abs(Math.sin(j * 3.72)), t);
          }
        }
        break;
      }
    }
  }
  if (!vertices.length) return;

  return { vertices, uv, triangles };
}
