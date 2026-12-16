import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { batchBody } from "./vehicle-batches";
import { retainVisual, releaseVisual } from "../rally-core/visual-resources";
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
// One unposed template per world. Paint, steering and suspension belong to
// the stage. Geometry and image maps stay resident across consecutive stages.
export class VehicleTemplate {
  private source?: T.Group;
  private index = -1;
  constructor(private read = loadVehicle) {}
  has(index: number) {
    return !!this.source && index === this.index;
  }
  async acquire(index: number, current: () => boolean) {
    let source = this.source;
    if (!source || index !== this.index) {
      const scene = await this.read(index, current);
      if (!scene) return;
      if (!current()) {
        releaseVisual(scene);
        return;
      }
      batchBody(scene);
      retainVisual(scene);
      this.dispose();
      this.source = source = scene;
      this.index = index;
    }
    const instance = source.clone(true);
    const materials = new Map<T.Material, T.Material>();
    const copy = (original: T.Material) => {
      let local = materials.get(original);
      if (!local) {
        local = original.clone();
        materials.set(original, local);
      }
      return local;
    };
    instance.traverse((o) => {
      if (o instanceof T.Mesh)
        o.material = Array.isArray(o.material)
          ? o.material.map(copy)
          : copy(o.material);
    });
    return instance;
  }
  dispose() {
    if (this.source) releaseVisual(this.source);
    this.source = undefined;
  }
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
    this.light(this.front, lamps ? 1 : 0.04, 0xffedcc);
    this.light(this.rear, braking ? 3 : lamps ? 1 : 0.04, 0xef3926);
    this.light(this.reverse, speed < -0.15 ? 1 : 0.04, 0xfff2d6);
  }
  private light(meshes: T.Mesh[], intensity: number, color: number) {
    for (const mesh of meshes) {
      const m = mesh.material;
      if (Array.isArray(m))
        for (const part of m) this.illuminate(part, intensity, color);
      else this.illuminate(m, intensity, color);
    }
  }
  private illuminate(material: T.Material, intensity: number, color: number) {
    const mat = material as T.MeshStandardMaterial;
    mat.emissive?.setHex(color);
    mat.emissiveIntensity = intensity;
  }
  dispose() {
    releaseVisual(this.group);
  }
}
