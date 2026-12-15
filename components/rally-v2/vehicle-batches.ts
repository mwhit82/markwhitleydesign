import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The exporter splits body and coachwork even when both share a material.
// Only combine opaque siblings in exactly the same local coordinate system.
export function batchBody(model: T.Group) {
  const body = model.children.find((o) => /^vehicle_[0-7]$/.test(o.name));
  if (!body) return;
  const batches = new Map<T.Material, T.Mesh[]>();
  const identity = new T.Matrix4();
  for (const part of body.children) {
    if (
      !(part instanceof T.Mesh) ||
      !/^(body|coachwork)\d*$/.test(part.name) ||
      part.children.length ||
      part instanceof T.SkinnedMesh ||
      part.morphTargetInfluences ||
      !part.visible ||
      Array.isArray(part.material) ||
      part.material.transparent
    )
      continue;
    part.updateMatrix();
    if (!part.matrix.equals(identity)) continue;
    const group = batches.get(part.material) ?? [];
    group.push(part);
    batches.set(part.material, group);
  }
  for (const parts of batches.values()) {
    if (parts.length < 2) continue;
    const sources = parts.map((part) => part.geometry);
    const merged = mergeGeometries(sources);
    if (!merged) continue;
    parts[0].geometry = merged;
    for (const part of parts.slice(1)) part.removeFromParent();
    // The source GLB has never been rendered. Other nodes may share a
    // source geometry, so leave its lifetime to the owning scene.
  }
}
