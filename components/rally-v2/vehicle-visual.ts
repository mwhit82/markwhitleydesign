import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { releaseVisual } from "../rally-core/visual-resources";
// Cache compressed source bytes, not mutable GPU objects. Each owner has its own materials.
const buffers = new Map<string, Promise<ArrayBuffer>>();
async function loadScene(path: string, current: () => boolean) {
  let pending = buffers.get(path);
  if (!pending) {
    pending = fetch(path, { signal: AbortSignal.timeout(10000) }).then((r) => {
      if (!r.ok) throw Error("Vehicle unavailable");
      return r.arrayBuffer();
    });
    buffers.set(path, pending);
    if (buffers.size > 3) buffers.delete(buffers.keys().next().value!);
    pending.catch(() => {
      if (buffers.get(path) === pending) buffers.delete(path);
    });
  }
  const data = await pending;
  if (!current()) return;
  // GLTFLoader copies the binary chunk and creates independent scene objects.
  const base = path.slice(0, path.lastIndexOf("/") + 1);
  return (await new GLTFLoader().parseAsync(data, base)).scene;
}
export async function loadVehicle(
  index: number,
  current: () => boolean = () => true,
) {
  const scene = await loadScene(`/rally-v2/cars/${index}.glb`, current);
  if (!scene) return;
  scene.traverse(
    (o) =>
      (o.name = o.name.replace(
        /^(wheel_(?:front|rear)_(?:left|right))(?:[_.]?\d+)?$/,
        "$1",
      )),
  );
  return scene;
}
export class VehicleVisual {
  constructor(readonly group: T.Group) {
    group.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }
  wheels: T.Object3D[] = [];
  rear: T.Mesh[] = [];
  front: T.Mesh[] = [];
  reverse: T.Mesh[] = [];
  bind() {
    this.group.traverse((o) => {
      if (/^wheel_(front|rear)_(left|right)$/.test(o.name)) {
        o.userData.steerBase = o.quaternion.clone();
        o.userData.restY = o.position.y;
        this.wheels.push(o);
      }
      if (o instanceof T.Mesh) {
        if (o.name.startsWith("taillamp")) this.rear.push(o);
        if (o.name.startsWith("headlamp")) this.front.push(o);
        if (o.name.startsWith("reverse_lamp")) this.reverse.push(o);
      }
    });
    return this;
  }
  update(
    dt: number,
    speed: number,
    steer: number,
    braking: boolean,
    lamps: boolean,
  ) {
    for (const wheel of this.wheels) {
      for (const spin of wheel.children) spin.rotation.x += (speed * dt) / 0.52;
      wheel.quaternion.copy(wheel.userData.steerBase);
      if (wheel.name.includes("front")) wheel.rotateY(-steer * 0.22);
    }
    for (const [list, on, color] of [
      [this.front, lamps, "#ffedcc"],
      [this.rear, braking || lamps, "#ef3926"],
      [this.reverse, speed < -0.15, "#fff2d6"],
    ] as const)
      for (const mesh of list)
        for (const m of Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material]) {
          const mat = m as T.MeshStandardMaterial;
          mat.emissive?.set(color);
          mat.emissiveIntensity = on
            ? braking && list === this.rear
              ? 3
              : 1
            : 0.04;
        }
  }
  dispose() {
    releaseVisual(this.group);
  }
}
