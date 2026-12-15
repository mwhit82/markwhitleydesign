import * as T from "three";
/** Small deterministic textures are shared per world, avoiding multi-megabyte terrain downloads. */
export function clayMaps() {
  const n = 128,
    data = new Uint8Array(n * n * 4),
    rough = new Uint8Array(n * n * 4);
  let seed = 32;
  for (let i = 0; i < n * n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const grain = (seed % 31) - 15,
      x = i % n,
      y = Math.floor(i / n),
      ridge = Math.sin(Math.hypot(x - 51, y - 63) * 1.7) * 5;
    data.set([128 + grain * 0.35 + ridge, 128 + grain * 0.35, 253, 255], i * 4);
    rough.set([205 + grain, 205 + grain, 205 + grain, 255], i * 4);
  }
  const normal = new T.DataTexture(data, n, n),
    roughness = new T.DataTexture(rough, n, n);
  for (const t of [normal, roughness]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.needsUpdate = true;
  }
  return { normal, roughness };
}
export function textureClay(
  root: T.Object3D,
  maps: ReturnType<typeof clayMaps>,
) {
  let normalUsed = false,
    roughUsed = false;
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.geometry.attributes.uv) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (
        !(m instanceof T.MeshStandardMaterial) ||
        m.transparent ||
        m.emissiveIntensity > 1
      )
        continue;
      if (!m.normalMap) {
        m.normalMap = maps.normal;
        m.normalScale.set(0.1, 0.1);
        normalUsed = true;
      }
      if (!m.roughnessMap) {
        m.roughnessMap = maps.roughness;
        roughUsed = true;
      }
      m.needsUpdate = true;
    }
  });
  if (!normalUsed) maps.normal.dispose();
  if (!roughUsed) maps.roughness.dispose();
}
/** One trunk and one foliage instance batch, plus a separate optional detail batch. */
export function miniatureTrees(
  places: { x: number; z: number; h: number }[],
  snow: boolean,
) {
  const group = new T.Group(),
    o = new T.Object3D();
  const trunks = new T.InstancedMesh(
      new T.CylinderGeometry(0.27, 0.4, 1, 6),
      new T.MeshStandardMaterial({ color: "#76573c", roughness: 1 }),
      places.length,
    ),
    leaves = new T.InstancedMesh(
      new T.SphereGeometry(1, 6, 4),
      new T.MeshStandardMaterial({
        color: snow ? "#d5ded9" : "#6b8343",
        roughness: 0.95,
      }),
      places.length * 4,
    ),
    detail = new T.InstancedMesh(
      new T.SphereGeometry(1, 6, 4),
      new T.MeshStandardMaterial({
        color: snow ? "#eee9d6" : "#839654",
        roughness: 1,
      }),
      places.length * 3,
    );
  detail.userData.miniatureDetail = true;
  places.forEach((p, i) => {
    o.position.set(p.x, p.h * 0.28, p.z);
    o.scale.set(1, p.h * 0.55, 1);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    for (let j = 0; j < 4; j++) {
      const a = j * 2.4;
      o.position.set(
        p.x + Math.sin(a) * 0.6,
        p.h * (0.53 + j * 0.1),
        p.z + Math.cos(a) * 0.6,
      );
      o.scale.set(p.h * 0.24, p.h * 0.25, p.h * 0.23);
      o.updateMatrix();
      leaves.setMatrixAt(i * 4 + j, o.matrix);
      leaves.setColorAt(
        i * 4 + j,
        new T.Color(
          snow ? "#e1e6dc" : ["#6b8343", "#567345", "#7b8c4d"][i % 3],
        ),
      );
    }
    for (let j = 0; j < 3; j++) {
      o.position.set(
        p.x + Math.sin(j * 2.1) * 1.3,
        p.h * 0.56,
        p.z + Math.cos(j * 2.1) * 1.3,
      );
      o.scale.setScalar(p.h * 0.16);
      o.updateMatrix();
      detail.setMatrixAt(i * 3 + j, o.matrix);
    }
  });
  for (const m of [trunks, leaves, detail]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    const cells = new Map<string, number[]>();
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, o.matrix);
      const e = o.matrix.elements,
        key = Math.floor(e[12] / 40) + "," + Math.floor(e[14] / 40);
      const list = cells.get(key) ?? [];
      list.push(i);
      cells.set(key, list);
    }
    for (const indices of cells.values()) {
      const batch = new T.InstancedMesh(m.geometry, m.material, indices.length);
      batch.userData = { ...m.userData };
      batch.castShadow = true;
      batch.receiveShadow = true;
      indices.forEach((index, i) => {
        m.getMatrixAt(index, o.matrix);
        batch.setMatrixAt(i, o.matrix);
        if (m.instanceColor) {
          const color = new T.Color();
          m.getColorAt(index, color);
          batch.setColorAt(i, color);
        }
      });
      batch.computeBoundingSphere();
      group.add(batch);
    }
    m.dispose();
  }
  return group;
}
export function roadsideDetails(
  points: T.Vector3[],
  reserved: (x: number, z: number) => boolean,
  color: string,
) {
  const group = new T.Group(),
    o = new T.Object3D(),
    places: T.Vector3[] = [];
  for (let i = 8; i < points.length; i += 4) {
    const a = points[i - 1],
      b = points[i],
      n = new T.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
    for (const side of [-1, 1]) {
      const p = b.clone().addScaledVector(n, side * (8.4 + (i % 7) * 0.3));
      if (
        !reserved(p.x, p.z) &&
        points.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 7.5)
      )
        places.push(p);
    }
  }
  const mat = new T.MeshStandardMaterial({ color, roughness: 1 }),
    mesh = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 1),
      mat,
      places.length,
    );
  places.forEach((p, i) => {
    o.position.copy(p).setY(0.12);
    o.rotation.set(0.1, i * 0.7, 0);
    o.scale.set(0.2 + (i % 3) * 0.08, 0.18, 0.28);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.receiveShadow = true;
  mesh.userData.miniatureDetail = true;
  group.add(mesh);
  return group;
}

export function groundGrain(color: string) {
  const data = new Uint8Array(256 * 256 * 4),
    base = new T.Color(color).convertLinearToSRGB();
  let seed = 42;
  for (let i = 0; i < 256 * 256; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const patch =
        0.97 + 0.015 * Math.sin((i % 256) * 0.11 + Math.floor(i / 256) * 0.07),
      noise = (seed % 25) - 12;
    data.set(
      [
        Math.max(0, Math.min(255, base.r * 255 * patch + noise)),
        Math.max(0, Math.min(255, base.g * 255 * patch + noise)),
        Math.max(0, Math.min(255, base.b * 255 * patch + noise)),
        255,
      ],
      i * 4,
    );
  }
  const t = new T.DataTexture(data, 256, 256);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(12, 12);
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function masonryTexture() {
  const n = 128,
    data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const row = Math.floor(y / 16),
        edge = y % 16 < 1 || (x + (row % 2) * 16) % 32 < 1,
        grain = (x * 13 + y * 7) % 11;
      const v = edge ? 170 : 225 + grain;
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  const t = new T.DataTexture(data, n, n);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(3, 3);
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
