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
