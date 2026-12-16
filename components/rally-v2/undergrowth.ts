import * as T from "three";
import { valueNoise } from "./noise";

// One shared tuft per species. Keep the original 28 triangles for grasses
// and 88 for ferns, including the stems and individual leaflets.
export function tuft(species: string, mobile = false) {
  const fern = species === "fern" || species === "bracken";
  const tip = new T.Color(
    {
      grass: 0xb4be66,
      straw: 0xe3b874,
      sedge: 0xcd914b,
      fern: 0x699045,
      bracken: 0xc57735,
    }[species],
  );
  const root = tip.clone().multiplyScalar(0.15);
  const positions: number[] = [],
    colors: number[] = [];
  const vertex = (p: T.Vector3, light: number) => {
    positions.push(p.x, p.y, p.z);
    const color = root.clone().lerp(tip, light);
    colors.push(color.r, color.g, color.b);
  };
  const sparse = mobile && species === "straw";
  const stems = fern ? 4 : sparse ? 9 : 14;
  for (let i = 0; i < stems; i++) {
    const a = i * (fern ? 1.64 : 2.4),
      spread = (i + 1) / stems;
    const axis = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new T.Vector3(-axis.z, 0, axis.x);
    const reach = fern ? 0.53 + spread * 0.48 : 0.1 + spread * 0.34;
    const height =
      (fern ? 0.66 : 0.48) *
      (1 - 0.44 * spread) *
      (1 + 0.23 * Math.cos(i * 7.7));
    const point = (t: number, offset = 0) => {
      const p = axis
        .clone()
        .multiplyScalar(
          reach * ((fern ? 0.02 : 0.24) + t * t * (fern ? 0.98 : 0.76)),
        );
      p.y = -0.065 + height * t * (fern ? 2.82 - 2.03 * t : 1.56 - 0.44 * t);
      return p.addScaledVector(
        side,
        offset + t * t * 0.094 * Math.sin(i * 1.7),
      );
    };
    const width = fern ? 0.019 : sparse ? 0.036 : 0.028;
    const light = 0.88 + 0.27 * Math.sin(i * 4);
    if (fern) {
      vertex(point(0, -width), 0);
      vertex(point(0, width), 0);
      vertex(point(0.25, width), light * 0.45);
      vertex(point(0, -width), 0);
      vertex(point(0.25, width), light * 0.45);
      vertex(point(0.25, -width), light * 0.45);
      for (let n = 0; n < 5; n++) {
        const t = 0.25 + n * 0.15;
        vertex(point(t, -width), light * 0.45);
        vertex(point(t, width), light * 0.45);
        vertex(point(t + 0.15, width), light * 0.58);
        vertex(point(t, -width), light * 0.45);
        vertex(point(t + 0.15, width), light * 0.58);
        vertex(point(t + 0.15, -width), light * 0.58);
        for (const sign of [-1, 1]) {
          const shade = light * (0.39 + t * 0.58);
          vertex(point(t, -sign * width), shade * 0.6);
          vertex(point(t + 0.21, sign * (0.17 - n * 0.022)), shade);
          vertex(point(t + 0.15), shade * 0.84);
        }
      }
      continue;
    }
    vertex(point(0, -width), 0);
    vertex(point(0, width), 0);
    vertex(point(0.54, width), light * 0.57);
    vertex(point(0, -width), 0);
    vertex(point(0.54, width), light * 0.57);
    vertex(point(1), light);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Bake in world space so the stretched perimeter and floodlight UVs stay intact.
export function groundContacts(base: T.Mesh, extent: number) {
  const resolution = 1024,
    density = resolution / (256 * extent);
  const data = new Uint8Array(resolution ** 2).fill(255);
  const map = new T.DataTexture(data, resolution, resolution, T.RedFormat);
  map.channel = 2;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const pos = base.geometry.attributes.position;
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  for (let i = 0; i < pos.count; i++)
    uv.setXY(
      i,
      0.5 + (pos.getX(i) * density) / resolution,
      0.5 + (pos.getZ(i) * density) / resolution,
    );
  base.geometry.setAttribute("uv2", uv);
  const earth = base.material as T.MeshStandardMaterial;
  earth.aoMap = map;
  const grain = valueNoise(481);
  return (
    key: string,
    x: number,
    z: number,
    angle: number,
    scale: number,
    opacity = 1,
  ) => {
    // Projected rock shadows have a broad penumbra. The much tighter
    // footing is baked separately, so an open arch never gets a solid base.
    const foliage = key === "crown";
    const projected = key === "cast" || foliage;
    const footing = key === "footing";
    const van = key === "service" || key === "rescue";
    const cabin = /^(chalet|lodge|workshop)$/.test(key);
    const long = key === "timber" || key === "snowbank";
    const small = /^(grass|sedge|straw|flowers|bracken|fern|agave)$/.test(key);
    const radius =
      projected || footing
        ? 1
        : key === "fan"
          ? 0.63
          : cabin
            ? 3.55
            : van
              ? 1.9
              : long
                ? 1.12
                : small
                  ? 0.68
                  : /^(granite|snowrock|sandstone|grit)$/.test(key)
                    ? 1.45
                    : /^(beech|fir|maple|frost|stump|yucca|saguaro|pear)$/.test(
                          key,
                        )
                      ? 0.96
                      : 0;
    if (!radius || scale * radius * density < 0.6) return;
    const w = Math.max(1.2, scale * radius * density);
    const h = van ? w * 1.69 : long ? w * 2.12 : cabin ? w * 0.88 : w;
    const bound = Math.max(w, h);
    const cx = resolution / 2 + x * density - 0.5,
      cy = resolution / 2 + z * density - 0.5;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const strength = projected
      ? 178
      : footing
        ? 231
        : small
          ? 96
          : key === "snowbank"
            ? 65
            : van
              ? 218
              : 161;
    for (
      let j = Math.max(1, Math.ceil(cy - bound));
      j <= Math.min(resolution - 2, cy + bound);
      j++
    )
      for (
        let i = Math.max(1, Math.ceil(cx - bound));
        i <= Math.min(resolution - 2, cx + bound);
        i++
      ) {
        const dx = ((i - cx) * c - (j - cy) * s) / w,
          dz = ((i - cx) * s + (j - cy) * c) / h;
        const d = van || cabin ? dx ** 4 + dz ** 4 : dx * dx + dz * dz;
        if (d >= 1) continue;
        const fade =
          projected || footing
            ? 1 - T.MathUtils.smoothstep(d, footing ? 0.17 : 0.24, 1)
            : (1 - d) ** 2 * (1 + 0.09 * grain(i * 0.65, j * 0.65));
        // Filtered gaps between branches stay fixed in world space.
        const canopy = foliage ? 0.83 + 0.33 * grain(i * 0.47, j * 0.47) : 1;
        const k = j * resolution + i;
        data[k] = Math.min(
          data[k],
          255 - strength * fade * opacity * Math.min(1, canopy),
        );
      }
  };
}

// Project soft silhouettes into the terrain atlas during stage preparation.
// The same stamp coordinates cover the road and both sides of its shoulder.
export function sunlightShadows(
  stamp: ReturnType<typeof groundContacts>,
  direction: T.Vector3,
  strength: number,
) {
  const slope = 1 / Math.max(0.36, direction.y);
  const sx = -direction.x * slope,
    sz = -direction.z * slope;
  return (key: string, x: number, z: number, size: number, angle: number) => {
    if (!strength) return;
    const conifer = key === "fir" || key === "frost";
    const broad = key === "beech" || key === "maple";
    const van = key === "service" || key === "rescue";
    const cabin = key === "chalet" || key === "lodge" || key === "workshop";
    const rock =
      key === "granite" ||
      key === "sandstone" ||
      key === "snowrock" ||
      key.startsWith("mesa");
    if (!(
      conifer ||
      broad ||
      van ||
      cabin ||
      rock ||
      key === "site" ||
      key === "saguaro" ||
      key === "yucca"
    ))
      return;
    const stampAt = (
      height: number,
      radius: number,
      alpha: number,
      dx = 0,
      dz = 0,
    ) => {
      stamp(
        conifer || broad ? "crown" : "cast",
        x + size * (height * sx + dx),
        z + size * (height * sz + dz),
        0,
        radius * size,
        alpha * strength,
      );
    };
    if (conifer || broad) {
      const phase = Math.sin(angle * 7);
      for (let i = 1; i <= 5; i++) {
        const h = 0.52 * i;
        stampAt(h, 0.43, 0.45);
      }
      for (let i = 0; i < 7; i++) {
        const h = 2.3 + 0.82 * i;
        const width = conifer
          ? 2.05 - 0.212 * i
          : 1.3 + 1.85 * Math.sin((i + 0.1) * 0.49);
        const jitter = phase * Math.sin(i * 2.35) * width * 0.24;
        stampAt(
          h,
          width,
          0.71 + 0.14 * Math.sin(i * 2 + angle),
          jitter,
          -jitter,
        );
      }
    } else if (cabin || van) {
      const w = van ? 0.81 : 2.05,
        d = van ? 1.62 : 1.58;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      for (const side of [-1, 1])
        for (const end of [-1, 0, 1]) {
          for (const height of [0, 0.5, 1])
            stampAt(
              height * (van ? 2.32 : 3.95),
              van ? 1.34 : 2.89,
              0.91,
              side * w * c + end * d * s,
              end * d * c - side * w * s,
            );
        }
    } else {
      const site = key === "site";
      const h = site ? 7 : key.startsWith("mesa") ? 1.42 : rock ? 0.82 : 1.32;
      const radius = site ? 7.6 : rock ? 1.24 : 0.83;
      for (let i = 0; i <= 4; i++)
        stampAt((h * i) / 4, radius * (1 - 0.065 * i), 0.93);
    }
  };
}

export function shareGroundShade(mesh: T.Mesh, map: T.Texture, extent: number) {
  const pos = mesh.geometry.attributes.position;
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const point = new T.Vector3();
  mesh.updateMatrix();
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
    uv.setXY(i, 0.5 + point.x / (256 * extent), 0.5 + point.z / (256 * extent));
  }
  mesh.geometry.setAttribute("uv2", uv);
  const mat = mesh.material as T.MeshStandardMaterial;
  mat.aoMap = map;
  mat.aoMapIntensity = 0.76;
  const previous = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "-ground-shade";
  mat.onBeforeCompile = (shader, renderer) => {
    previous.call(mat, shader, renderer);
    shader.fragmentShader = shadeDirect(shader.fragmentShader);
  };
  mat.needsUpdate = true;
}

export function shadeDirect(source: string) {
  return source.replace(
    "#include <aomap_fragment>",
    `#include <aomap_fragment>
    #ifdef USE_AOMAP
      reflectedLight.directDiffuse *= mix(vec3(1.), vec3(ambientOcclusion), vec3(.72,.65,.53));
    #endif`,
  );
}
