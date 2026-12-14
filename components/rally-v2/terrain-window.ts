import * as T from "three";

// The ground is one indexed plane. Reuse its vertices, normals and collision
// samples, but only submit the patches the orthographic camera can see.
export class TerrainWindow {
  private patches: {
    x: number;
    y: number;
    z: number;
    dx: number;
    dy: number;
    dz: number;
    indices: Uint16Array;
    visible: boolean;
  }[] = [];
  private index: T.BufferAttribute;
  constructor(private geo: T.PlaneGeometry) {
    const { widthSegments: columns, heightSegments: rows } = geo.parameters;
    const index = (this.index = geo.index!);
    index.setUsage(T.DynamicDrawUsage);
    const p = geo.attributes.position;
    const point = new T.Vector3(),
      box = new T.Box3();
    for (let j = 0; j < rows; j += 6)
      for (let i = 0; i < columns; i += 6) {
        const endX = Math.min(i + 6, columns),
          endZ = Math.min(j + 6, rows);
        const indices = new Uint16Array(6 * (endX - i) * (endZ - j));
        box.makeEmpty();
        for (let z = j; z <= endZ; z++) {
          for (let x = i; x <= endX; x++)
            box.expandByPoint(
              point.fromBufferAttribute(p, z * (columns + 1) + x),
            );
          if (z < endZ)
            indices.set(
              index.array.subarray(
                6 * (z * columns + i),
                6 * (z * columns + endX),
              ),
              6 * (z - j) * (endX - i),
            );
        }
        const { x, y, z } = box.getCenter(point);
        const half = box.getSize(point).multiplyScalar(0.5);
        this.patches.push({
          x,
          y,
          z,
          dx: half.x,
          dy: half.y,
          dz: half.z,
          indices,
          visible: true,
        });
      }
  }
  select(projection: T.Matrix4) {
    const e = projection.elements;
    let changed = false;
    // Include a conservative margin as the field is updated at intervals.
    for (const p of this.patches) {
      const { x, y, z, dx, dy, dz } = p;
      const visible =
        Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) <=
          1.22 +
            Math.abs(e[0]) * dx +
            Math.abs(e[4]) * dy +
            Math.abs(e[8]) * dz &&
        Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) <=
          1.22 +
            Math.abs(e[1]) * dx +
            Math.abs(e[5]) * dy +
            Math.abs(e[9]) * dz;
      if (p.visible !== visible) {
        changed = true;
        p.visible = visible;
      }
    }
    if (!changed) return;
    let n = 0;
    for (const p of this.patches)
      if (p.visible) {
        this.index.array.set(p.indices, n);
        n += p.indices.length;
      }
    this.geo.setDrawRange(0, n);
    this.index.clearUpdateRanges();
    if (n) {
      this.index.addUpdateRange(0, n);
      this.index.needsUpdate = true;
    }
  }
}
