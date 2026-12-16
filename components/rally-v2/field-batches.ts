import { takeTourImage } from "./tour-images";
import { animal, graze } from "./wildlife";
import { roadside, chevrons } from "./roadside";
import { fieldMaterials } from "./field-materials";
import { desertProp } from "./badlands";
import { Model, spectatorRail } from "./park";
import { tuft } from "./undergrowth";
import { Scatter, type Cell, type FieldVisibility } from "./field-visibility";
import { groundCover, botanical, type Placement } from "./scenery-placement";
import { bakeContacts, type Biome } from "./terrain";
import type { StageSelection } from "../rally-core/stages";
import * as T from "three";

export function sceneryBatches(mobile: boolean) {
  const buckets = new Map<string, { key: string; items: Placement[] }>();
  function place(key: string, item: Placement) {
    const { x, z } = item;
    const span = /^(mesa|sandstone|saguaro)/.test(key) ? 38 : 64;
    // On phones, combine each prop type into one batch and clip individual
    // instances. Tree atlas tiles have a separate per-instance variation
    // attribute, so keep those inexpensive quads in their original cells.
    const cell =
      groundCover.test(key) ||
      /^(rail|bend|roadside|wildlife)$/.test(key) ||
      (mobile && !/^(beech|fir|maple|frost)$/.test(key))
        ? key
        : key + ":" + Math.floor(x / span) + ":" + Math.floor(z / span);
    let bucket = buckets.get(cell);
    if (!bucket) {
      bucket = { key, items: [] };
      buckets.set(cell, bucket);
    }

    bucket.items.push(item);
  }
  return { place, buckets };
}
type BatchContext = {
  selection: StageSelection;
  stage: Biome;
  library: T.Group;
  base: T.Mesh;
  group: T.Group;
  cells: Cell[];
  foliage: Promise<void>[];
  visibility: FieldVisibility;
  buckets: ReturnType<typeof sceneryBatches>["buckets"];
  lighting: Parameters<typeof fieldMaterials>[1];
  grove: (x: number, z: number) => number;
  snowy: boolean;
  blossom: boolean;
  grain?: T.Texture;
  canopyColor: T.ColorRepresentation;
};
export function renderBatches({
  selection,
  stage,
  library,
  base,
  group,
  cells,
  foliage,
  visibility,
  buckets,
  lighting,
  grove,
  snowy,
  blossom,
  grain,
  canopyColor,
}: BatchContext) {
  const { wind, driver, extent, mobile, reduced } = lighting;
  const region = selection.region,
    night = selection.timeOfDay === "night";
  const pebble = new T.IcosahedronGeometry(1, 0)
    .scale(1.14, 0.68, 0.89)
    .translate(0, 0.22, 0);
  const pebbleCount = pebble.attributes.position.count;
  const pebbleColors = new T.BufferAttribute(
    new Float32Array(pebbleCount * 3),
    3,
  );
  const stoneTint = new T.Color(
    snowy ? 0xc0cfdb : stage === "desert" ? 0xb75c37 : 0x928578,
  );
  for (let i = 0; i < pebbleCount; i++) {
    // Warp coincident corners identically to keep each stone watertight.
    const pos = pebble.attributes.position;
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const fracture = grove(8 * x + y, 7 * z - 3 * y);
    pos.setXYZ(
      i,
      x * (1 + 0.19 * fracture),
      y * 0.82 + 0.09 * fracture,
      z + 0.23 * x,
    );
    const light = 0.54 + 0.52 * y + 0.13 * fracture;
    pebbleColors.setXYZ(
      i,
      stoneTint.r * light,
      stoneTint.g * light,
      stoneTint.b * light,
    );
  }
  pebble.computeVertexNormals();
  pebble.setAttribute("color", pebbleColors);
  const {
    matte,
    leaf,
    still,
    cabin,
    moving,
    marshal,
    canopy: createCanopy,
  } = fieldMaterials(base.material as T.MeshStandardMaterial, lighting);
  bakeContacts(base, extent, buckets.values());
  // Only load the crown atlases for this biome. The physical trees remain available
  // as a fallback until the images have decoded.
  const atlas = new Map<string, T.MeshBasicMaterial>();
  const shadows = new Map<string, T.MeshDepthMaterial>();
  const treeView = new T.Matrix4().lookAt(
    new T.Vector3(28, 36, 28),
    new T.Vector3(),
    new T.Vector3(0, 1, 0),
  );
  const crown = (key: string, items: Placement[]) => {
    if (!["beech", "maple", "fir", "frost"].includes(key)) return;
    let material = atlas.get(key);
    if (!material) {
      let ready!: () => void;
      foliage.push(
        new Promise<void>((resolve) => {
          ready = resolve;
        }),
      );
      const sakura = blossom && key === "maple";
      const url = "/rally-v2/" + (sakura ? "sakura" : key === "fir" ? "spruce" : key) + ".webp";
      const image = takeTourImage(url);
      const map = image ? new T.Texture(image) : new T.TextureLoader().load(
        url,
        () => {
          visibility.invalidate();
          ready();
        },
        undefined,
        ready,
      );
      if (image) {
        map.needsUpdate = true;
        ready();
      }
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 2;
      const color = sakura && night ? 0x9c859f : canopyColor;
      const crown = createCanopy(map, color);
      material = crown.material;
      shadows.set(key, crown.shadow);
      atlas.set(key, material);
    }
    const geo = new T.PlaneGeometry(11, 11, 1, 4);
    geo.setAttribute(
      "variation",
      new T.InstancedBufferAttribute(
        Float32Array.from(items, (p) =>
          Math.floor((p.angle * 16) / (Math.PI * 2)),
        ),
        1,
      ),
    );
    const mesh = new T.InstancedMesh(geo, material, items.length);
    mesh.customDepthMaterial = shadows.get(key);
    const sakura = blossom && key === "maple";
    mesh.name = "canopy-" + (sakura ? "sakura" : key);
    mesh.visible = false;
    items.forEach(({ x, y, z, size, tint }, i) => {
      temp.position.set(x, y + size * 4, z);
      temp.quaternion.setFromRotationMatrix(treeView);
      temp.scale.setScalar(size);
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      mesh.setColorAt(
        i,
        sakura
          ? tone.setRGB(
              tint,
              tint * (0.86 + 0.19 * Math.cos(x)),
              tint * (0.96 + 0.07 * Math.sin(z)),
            )
          : snowy
            ? tone.setRGB(tint * 0.87, tint * 0.94, tint)
            : tone.setRGB(
                tint * (0.86 + 0.15 * Math.sin(x)),
                tint * (0.9 + 0.09 * Math.sin(z)),
                tint * (0.83 + 0.12 * Math.cos(z)),
              ),
      );
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  const rail = spectatorRail();
  rail.material.dispose();
  const desert = new Map<string, T.BufferGeometry>();
  let sandstone: typeof still | undefined;
  let officialGeometry: T.BufferGeometry | undefined;
  const herbs = new Map<string, T.BufferGeometry>();
  const temp = new T.Object3D(),
    tone = new T.Color();
  for (const { key, items } of buckets.values()) {
    const source = library.getObjectByName(key);
    if (/^(grass|straw|sedge|fern|bracken)$/.test(key) && !herbs.has(key))
      herbs.set(key, tuft(key, mobile));
    if (grain && !desert.has(key)) {
      const prototype = desertProp(key, mobile);
      if (prototype) desert.set(key, prototype);
    }
    const eroded = desert.has(key) && /^(mesa|sandstone)/.test(key);
    if (eroded && !sandstone) {
      sandstone = matte(0.93);
      sandstone.map = grain ?? null;
      sandstone.onBeforeCompile = still.onBeforeCompile;
    }
    let geometry =
      key === "bend"
        ? chevrons()
        : key === "wildlife"
          ? animal(selection)
          : key === "roadside"
            ? roadside(selection)
            : key === "rail" || key === "fence"
              ? rail.geometry
              : (desert.get(key) ??
                herbs.get(key) ??
                (key === "grit"
                  ? pebble
                  : source instanceof T.Mesh
                    ? source.geometry
                    : undefined));
    if (!geometry) continue;
    if (key === "marshalFlag" && !officialGeometry) {
      // One batch per sector, including the sleeve, hand and chequered cloth.
      const m = new Model(),
        navy = 0x17212d,
        orange = 0xf3651a;
      const ball = new T.SphereGeometry(0.5, 7, 5);
      for (const k of [-1, 1]) {
        m.part(navy, -0.37 + k * 0.14, 0.51, 0, 0.21, 1, 0.24, 0, 0, k * 0.09);
        m.part(navy, -0.37 + k * 0.18, 0.1, 0.06, 0.22, 0.18, 0.39);
        m.part(
          orange,
          -0.37 + k * 0.29,
          1.32,
          0,
          0.17,
          0.6,
          0.22,
          0,
          0,
          k * 0.26,
        );
      }
      m.part(orange, -0.37, 1.27, 0, 0.56, 0.8, 0.39);
      for (const y of [1.06, 1.42])
        m.part(0xfaf2bc, -0.37, y, 0, 0.57, 0.075, 0.402);
      m.part(0xb67452, -0.37, 1.82, 0, 0.36, 0.45, 0.36, 0, 0, 0, ball);
      m.part(navy, -0.37, 1.99, 0.06, 0.42, 0.17, 0.47, 0, 0, 0, ball);
      m.part(navy, -0.015, 1.27, 0, 0.15, 0.41, 0.15);
      m.part(0xf8eed9, 0, 1.95, 0, 0.06, 1.72, 0.06);
      for (let col = 0; col < 6; col++)
        for (let row = 0; row < 3; row++)
          m.part(
            (col + row) % 2 ? navy : 0xfff8ed,
            0.125 + col * 0.25,
            2.68 - row * 0.25,
            0,
            0.25,
            0.028,
            0.25,
          );
      ball.dispose();
      const official = m.mesh("official");
      official.material.dispose();
      officialGeometry = official.geometry;
    }
    if (key === "marshalFlag" && officialGeometry) geometry = officialGeometry;
    const detail = groundCover.test(key);
    const mesh = new T.InstancedMesh(
      geometry,
      key === "lodge" || key === "chalet" || key === "workshop"
        ? cabin
        : eroded && sandstone
          ? sandstone
          : key === "marshalFlag"
            ? marshal
            : key === "windsock"
              ? moving
              : botanical.test(key)
                ? leaf
                : still,
      items.length,
    );
    if (key === "bend") {
      const sign = matte(0.62);
      sign.emissive.setHex(0x332600);
      sign.emissiveIntensity = night ? 1 : 0.12;
      // Three does not support negatively scaled instances. Mirror the
      // artwork only, using the instance colour as the direction bit.
      sign.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n if(instanceColor.r<.99) transformed.x=-transformed.x;",
        );
      };
      mesh.material = sign;
    }
    if (key === "wildlife" && !reduced) {
      mesh.material = matte(0.94);
      graze(mesh.material, wind, driver);
    }
    if (key === "roadside" && night && region === "japan") {
      const paper = matte(0.86);
      paper.onBeforeCompile = (shader, renderer) => {
        still.onBeforeCompile(shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
            if(vColor.r>.73 && vColor.g<.32) totalEmissiveRadiance+=vec3(2.,.54,.12);`,
        );
      };
      mesh.material = paper;
    }
    mesh.name = "season-" + key;
    items.forEach(({ x, y, z, angle, size, tint }, i) => {
      temp.position.set(x, y - 0.016, z);
      temp.scale.setScalar(size);
      if (key === "fence") temp.scale.x *= 3.12;
      if (key === "grit")
        temp.scale.set(
          size * (1.25 - 0.28 * tint),
          size * (0.35 + 0.65 * tint),
          size * tint,
        );
      if (herbs.has(key)) {
        // Group tall seed heads in sheltered clumps with shorter blades at the edges.
        const clump = grove(x * .41, z * .41);
        temp.scale.y *= (.63 + .35 * tint) * (1 + clump * .38);
        temp.scale.x *= 1 - .21 * clump;
      }
      if (desert.has(key)) {
        const variation = grove(x * 0.38, z * 0.38);
        temp.scale.y *= 0.98 + 0.29 * variation;
        temp.scale.z *= 1.02 - 0.19 * variation;
      }
      temp.rotation.set(0, angle, 0);
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      mesh.setColorAt(
        i,
        tone.setScalar(key === "bend" ? (tint < 0 ? 0.98 : 1) : tint),
      );
    });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    const centre = mesh.boundingSphere!.center;
    const canopy = crown(key, items);
    let scatter: Scatter | undefined;
    if (detail)
      scatter = new Scatter(
        mesh,
        false,
        mobile && /^(grass|straw|sedge|fern|bracken|flowers)$/.test(key),
      );
    else if (
      (mobile || key === "roadside" || key === "wildlife" || key === "bend") &&
      !canopy
    ) {
      scatter = new Scatter(mesh, true, false, mobile && /^(mesa|sandstone|granite|saguaro)/.test(key));
    }
    cells.push({
      mesh,
      canopy,
      x: centre.x,
      z: centre.z,
      detail,
      count: items.length,
      shadow: !detail,
      scatter,
    });
    group.add(mesh);
  }
  // The stage owns the used geometries. Drop the imported placeholder materials.
  const unused = new Set<T.Material>();
  library.traverse((o) => {
    if (o instanceof T.Mesh)
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        unused.add(m);
  });
  unused.forEach((m) => m.dispose());
  group.name = "seasonal-field";
}
