import * as T from "three";
import { TerrainWindow } from "./terrain-window";
export type Cell = {
  mesh: T.InstancedMesh;
  canopy?: T.InstancedMesh;
  x: number;
  z: number;
  detail: boolean;
  count: number;
  shadow: boolean;
  scatter?: Scatter;
};
// One GPU batch per ground-cover species. Compact the original transforms
// into the visible prefix, leaving a margin for camera lead and steering.
export class Scatter {
  private transforms: Float32Array;
  private colors: Float32Array;
  private bounds: Float32Array;
  private order: Int32Array;
  private half?: Float32Array;
  constructor(
    private mesh: T.InstancedMesh,
    useBounds = false,
    private readonly thinEdges = false,
    tightBounds = false,
  ) {
    this.transforms = new Float32Array(mesh.instanceMatrix.array);
    this.colors = new Float32Array(mesh.instanceColor!.array);
    // Large props vary widely in size. Bake individual bounds once so a
    // single tall cactus doesn't expand the whole batch's visibility margin.
    this.bounds = new Float32Array(mesh.count * 4);
    this.order = new Int32Array(mesh.count).fill(-1);
    const sphere = new T.Sphere(),
      box = tightBounds ? new T.Box3() : null,
      matrix = new T.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      if (useBounds) {
        mesh.getMatrixAt(i, matrix);
        sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
        sphere.center.toArray(this.bounds, i * 4);
        this.bounds[i * 4 + 3] = sphere.radius + 3;
        // Broad, flat mesas waste most of their sphere above the horizon.
        // Store the transformed box once for a tighter projected extent.
        if (box) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix);
          box.getCenter(sphere.center).toArray(this.bounds, i * 4);
          this.half ??= new Float32Array(mesh.count * 4);
          box
            .getSize(sphere.center)
            .multiplyScalar(0.5)
            .toArray(this.half, i * 4);
        }
      } else {
        const offset = i * 16 + 12;
        for (let axis = 0; axis < 3; axis++)
          this.bounds[i * 4 + axis] = this.transforms[offset + axis];
        this.bounds[i * 4 + 3] = 4.9;
      }
    }
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
  }
  select(
    projection: T.Matrix4,
    stride: number,
    leadX = 0,
    leadY = 0,
    pressure = false,
  ) {
    const m = projection.elements,
      src = this.transforms,
      dst = this.mesh.instanceMatrix;
    const rgb = this.mesh.instanceColor!,
      scaleX = Math.hypot(m[0], m[4], m[8]),
      scaleY = Math.hypot(m[1], m[5], m[9]);
    let count = 0,
      first = Infinity,
      last = -1;
    const bounds = this.bounds,
      limitX = 1 + Math.abs(leadX),
      limitY = 1 + Math.abs(leadY);
    for (let k = 0; k < bounds.length; k += stride * 4) {
      const x = bounds[k],
        y = bounds[k + 1],
        z = bounds[k + 2],
        margin = bounds[k + 3];
      const px = Math.abs(x * m[0] + y * m[4] + z * m[8] + m[12] - leadX);
      const py = Math.abs(x * m[1] + y * m[5] + z * m[9] + m[13] - leadY);
      if (this.half) {
        const x = this.half[k],
          y = this.half[k + 1],
          z = this.half[k + 2];
        if (
          px >
            limitX +
              3 * scaleX +
              Math.abs(x * m[0]) +
              Math.abs(y * m[4]) +
              Math.abs(z * m[8]) ||
          py >
            limitY +
              3 * scaleY +
              Math.abs(x * m[1]) +
              Math.abs(y * m[5]) +
              Math.abs(z * m[9])
        )
          continue;
      } else if (px > limitX + margin * scaleX || py > limitY + margin * scaleY)
        continue;
      // Thin only the outer band on mobile. A stable per-tuft threshold
      // keeps the transition gradual and the central driving area intact.
      if (this.thinEdges) {
        const edge = Math.max(px - limitX, py - limitY);
        const rank = (Math.imul(k >>> 2, 0x9e3779b1) >>> 0) / 4294967296;
        // Shed peripheral tufts first. Keep the road corridor dense.
        const fade = pressure
          ? Math.min(0.94, (edge + 0.62) * 1.95)
          : Math.min(0.64, (edge + 0.26) * 1.85);
        if (rank < fade) continue;
      }
      // Static placements keep the same matrix and tint until a different
      // instance takes their slot. Avoid uploading untouched batches.
      if (this.order[count] === k) {
        count++;
        continue;
      }
      this.order[count] = k;
      first = Math.min(first, count);
      last = count;
      const i = k * 4;
      for (let j = 0; j < 16; j++) dst.array[16 * count + j] = src[i + j];
      const c = (i / 16) * 3;
      rgb.setXYZ(
        count++,
        this.colors[c],
        this.colors[c + 1],
        this.colors[c + 2],
      );
    }
    this.mesh.count = count;
    if (last < 0) return;
    this.upload(dst, first, last);
    this.upload(rgb, first, last);
  }
  private upload(attr: T.BufferAttribute, first: number, last: number) {
    // A culled mesh can still have a pending upload from a previous frame.
    const pending = attr.updateRanges[0];
    const start = Math.min(first * attr.itemSize, pending?.start ?? Infinity);
    const end = Math.max(
      (last + 1) * attr.itemSize,
      pending ? pending.start + pending.count : 0,
    );
    attr.clearUpdateRanges();
    attr.addUpdateRange(start, end - start);
    attr.needsUpdate = true;
  }
}

export class FieldVisibility {
  readonly projection = new T.Matrix4();
  private currentProjection = new T.Matrix4();
  private leadX = 0;
  private leadY = 0;
  revision = 0;
  private lastX = Infinity;
  private groundWindow?: TerrainWindow;
  private lastZ = Infinity;
  private low = false;
  private detailStep = 1;
  private pressure = false;

  private hasCamera = false;
  constructor(
    private readonly mobile: boolean,
    private readonly cells: Cell[],
    geometry: T.BufferGeometry,
  ) {
    if (mobile && geometry instanceof T.PlaneGeometry)
      this.groundWindow = new TerrainWindow(geometry);
  }
  invalidate() {
    this.lastX = Infinity;
  }
  update(
    car: T.Vector3,
    low: boolean,
    camera?: T.Camera,
    velocity?: T.Vector3,
    pressure = false,
  ) {
    if (pressure !== this.pressure) {
      this.pressure = pressure;
      this.invalidate();
    }
    if (this.hasCamera !== !!camera) {
      this.hasCamera = !!camera;
      this.invalidate();
    }
    // Thin small ground cover at speed, with separate entry and exit thresholds.
    const step = low
      ? this.mobile
        ? 5
        : 3
      : this.mobile &&
          velocity &&
          velocity.lengthSq() > (this.detailStep === 2 ? 415 : 560)
        ? 2
        : 1;
    if (step !== this.detailStep) {
      this.detailStep = step;
      this.lastX = Infinity;
    }
    if (camera) {
      camera.updateMatrixWorld();
      this.currentProjection.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      const a = this.currentProjection.elements,
        b = this.projection.elements;
      // Only travel into the previously padded edge can spend the extra
      // margin. Keep the old bounds on the trailing edge and on pans.
      const extraX = Math.max(0, Math.sign(b[12] - a[12]) * this.leadX);
      const extraY = Math.max(0, Math.sign(b[13] - a[13]) * this.leadY);
      if (
        Math.abs(a[12] - b[12]) >
          Math.min(
            0.16,
            Math.min(0.12, 2.6 * Math.hypot(a[0], a[4], a[8])) + extraX,
          ) ||
        Math.abs(a[13] - b[13]) >
          Math.min(
            0.14,
            Math.min(0.1, 2.6 * Math.hypot(a[1], a[5], a[9])) + extraY,
          ) ||
        Math.abs(a[8] - b[8]) > 0.0005 ||
        Math.abs(a[9] - b[9]) > 0.0005 ||
        Math.abs(a[0] - b[0]) > 0.0005 ||
        Math.abs(a[5] - b[5]) > 0.0005
      )
        this.lastX = Infinity;
    }
    const travelX = car.x - this.lastX,
      travelZ = car.z - this.lastZ;
    const advancing =
      camera && velocity && velocity.x * travelX + velocity.z * travelZ > 0;
    if (
      (advancing
        ? travelX * travelX + travelZ * travelZ < 20
        : Math.abs(travelX) + Math.abs(travelZ) < 4) &&
      low === this.low
    )
      return;
    this.revision++;
    this.projection.copy(this.currentProjection);
    if (camera) this.groundWindow?.select(this.projection);
    this.low = low;
    this.lastX = car.x;
    this.lastZ = car.z;
    // Extend only the leading edge by a quarter second of travel.
    const e = this.projection.elements;
    const leadX = velocity
      ? 0.125 * (velocity.x * e[0] + velocity.z * e[8])
      : 0;
    const leadY = velocity
      ? 0.125 * (velocity.x * e[1] + velocity.z * e[9])
      : 0;
    this.leadX = leadX;
    this.leadY = leadY;
    for (const c of this.cells) {
      if (camera && c.scatter) {
        c.scatter.select(
          this.projection,
          c.detail ? step : 1,
          leadX,
          leadY,
          pressure,
        );
        c.mesh.visible = c.mesh.count > 0;
        continue;
      }

      const dx = car.x - c.x,
        dz = car.z - c.z;
      const distanceSq = dx * dx + dz * dz;
      const range = c.detail ? (low ? 43 : 69) : low ? 81 : 113;
      const visible = distanceSq < range * range;
      const distant = this.mobile && distanceSq > (pressure ? 32 : 49) ** 2;
      const shadow =
        c.shadow && !distant && distanceSq < (low ? 42 * 42 : 65 * 65);
      const useAtlas =
        c.canopy &&
        Boolean((c.canopy.material as T.MeshBasicMaterial).map?.image);
      if (c.canopy) {
        c.canopy.visible = visible && !!useAtlas;
        c.canopy.castShadow = shadow;
      }
      c.mesh.visible = visible && !useAtlas;
      c.mesh.castShadow = shadow;
      c.mesh.count =
        c.detail && low
          ? Math.ceil(c.count * 0.32)
          : distant && c.detail
            ? Math.ceil(c.count * 0.6)
            : c.count;
    }
  }
}
