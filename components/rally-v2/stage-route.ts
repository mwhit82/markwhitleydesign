import { RouteIndex } from "../rally-core/route-index";

// A new stage owns a new, immutable centreline. The weak key also lets
// discarded previews and sandbox edits release their spatial index.
const routes = new WeakMap<RoutePoints, RouteIndex>();
type RoutePoints = ConstructorParameters<typeof RouteIndex>[0];

export function stageRoute(points: RoutePoints) {
  let index = routes.get(points);
  if (!index) {
    index = new RouteIndex(points);
    routes.set(points, index);
  }
  return index;
}

// Terrain visits thousands of vertices far outside the road grid. Search
// outwards in x instead of walking rings of empty grid cells for each one.
export function terrainLookup(points: RoutePoints) {
  const order = points
    .map((_, i) => i)
    .sort((a, b) => points[a].x - points[b].x);
  return (x: number, z: number) => {
    let lo = 0,
      hi = order.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (points[order[mid]].x < x) lo = mid + 1;
      else hi = mid;
    }
    let best = Infinity,
      index = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (
        let j = side < 0 ? lo - 1 : lo;
        j >= 0 && j < order.length;
        j += side
      ) {
        const i = order[j],
          point = points[i];
        const dx2 = (x - point.x) ** 2;
        if (dx2 > best) break;
        const distance = dx2 + (z - point.z) ** 2;
        if (distance < best || (distance === best && i < index)) {
          best = distance;
          index = i;
        }
      }
    }
    return { index, distance: Math.sqrt(best) };
  };
}
