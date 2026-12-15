export type Point = [number, number];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Split the worst-fitting span first. Sharp turns get handles before
// gentle arcs, even when a long stroke uses the entire editor budget.
export function fitStroke(points: Point[]) {
  if (points.length < 2) return [];
  const indices = [0, points.length - 1];
  while (indices.length < 40) {
    let worst = indices.length === 2 ? -1 : 3,
      at = -1,
      slot = 0;
    for (let k = 1; k < indices.length; k++) {
      const start = indices[k - 1],
        end = indices[k],
        a = points[start],
        b = points[end];
      const x = b[0] - a[0],
        y = b[1] - a[1],
        length = x * x + y * y;
      for (let i = start + 1; i < end; i++) {
        const p = points[i];
        if (distance(p, a) < 12 || distance(p, b) < 12) continue;
        const dx = p[0] - a[0],
          dy = p[1] - a[1];
        const t = length
          ? Math.max(0, Math.min(1, (dx * x + dy * y) / length))
          : 0;
        const error = Math.hypot(dx - x * t, dy - y * t);
        if (error > worst) {
          worst = error;
          at = i;
          slot = k;
        }
      }
    }
    if (at < 0) break;
    indices.splice(slot, 0, at);
  }
  return indices.length < 3 ? [] : indices.map((i) => points[i]);
}
