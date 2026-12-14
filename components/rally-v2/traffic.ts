import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Model in lane coordinates, with the grille facing +Z. All trim and wheels
// are baked into each body type, so they don't need individual scene nodes.
function runabout(type: "estate" | "saloon" | "hatch") {
  const parts: T.BufferGeometry[] = [];
  const paint = 0xffffff,
    glass = 0x263745,
    rubber = 0x1a1a20;
  const half = type === "hatch" ? 1.83 : type === "estate" ? 2.27 : 2.13;
  const rear = type === "saloon" ? -1.38 : -half + 0.13;
  const top = type === "saloon" ? 1.43 : 1.59;
  function add(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
  ) {
    const color = new T.Color(c);
    const rgb = [];
    for (let i = 0; i < g.getAttribute("position").count; i++)
      rgb.push(color.r, color.g, color.b);
    g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    parts.push(g.translate(x, y, z));
  }
  function box(
    w: number,
    h: number,
    d: number,
    c: number,
    x: number,
    y: number,
    z: number,
  ) {
    add(new T.BoxGeometry(w, h, d), c, x, y, z);
  }
  box(1.76, 0.55, half * 2, paint, 0, 0.659, 0);
  box(1.79, 0.155, half * 2 + 0.04, rubber, 0, 0.388, 0);
  const rake = type === "saloon" ? 0.51 : 0.16;
  const cabin = new T.BoxGeometry(1.73, top - 0.92, 1.07 - rear);
  const pos = cabin.getAttribute("position");
  for (let i = 0; i < pos.count; i++)
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * 0.83);
      pos.setZ(i, pos.getZ(i) + (pos.getZ(i) > 0 ? -0.58 : rake));
    }
  cabin.computeVertexNormals();
  add(cabin, glass, 0, (0.92 + top) * 0.5, (1.07 + rear) * 0.5);
  box(
    1.5,
    0.098,
    0.52 - rear - rake,
    paint,
    0,
    top,
    (0.52 + rear + rake) * 0.5,
  );
  box(1.17, 0.175, 0.058, rubber, 0, 0.703, half);
  box(0.46, 0.132, 0.075, 0xffd265, 0, 0.58, -half);
  for (const side of [-1, 1]) {
    box(0.38, 0.195, 0.08, 0xffefd5, side * 0.655, 0.753, half);
    box(0.375, 0.169, 0.08, 0xc02121, side * 0.669, 0.78, -half);
    box(0.18, 0.109, 0.19, paint, side * 0.932, 1.015, 0.627);
    for (const z of [rear + rake, -0.26]) {
      const pillar = new T.BoxGeometry(0.083, top - 0.9, 0.12).rotateZ(
        side * 0.23,
      );
      add(pillar, rubber, side * 0.81, (top + 0.91) * 0.5, z);
    }
    for (const end of [-1, 1]) {
      const z = end * (half - 0.744);
      add(
        new T.CylinderGeometry(0.34, 0.34, 0.194, 10).rotateZ(Math.PI / 2),
        rubber,
        side * 0.833,
        0.343,
        z,
      );
      add(
        new T.CylinderGeometry(0.196, 0.196, 0.025, 8).rotateZ(Math.PI / 2),
        0x959ca4,
        side * 0.935,
        0.343,
        z,
      );
    }
  }
  return mergeGeometries(parts);
}

const paints = [
  0xbf3423, 0xf4f0de, 0x365987, 0x7a9584, 0xe3aa38, 0x60636e, 0x82b7ce,
  0x612536,
];

export function passingCars(group: T.Group, random = Math.random) {
  // The van phases are 55 and 142 outbound, 13 inbound (modulo 216).
  // Shuffle silhouettes and paint, jittering only inside the free lane slots.
  const outbound = [10, 95, 188],
    inbound = [64, 126, 169];
  const take = (slots: number[]) =>
    slots.splice(Math.floor(random() * slots.length), 1)[0] + random() * 16 - 8;
  const palette = paints.slice();
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.43,
  });
  material.onBeforeCompile = (shader) => {
    // Keep the trim neutral and the lamps bright on dark paint.
    shader.vertexShader = shader.vertexShader.replace(
      "#include <color_vertex>",
      "vColor.xyz=color.r==1. && color.b==1. ? instanceColor : color.rgb;",
    );
  };
  const fleet = (["estate", "hatch", "saloon"] as const).map((type) => {
    const mesh = new T.InstancedMesh(runabout(type), material, 2);
    mesh.name = "passing-" + type;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    for (let i = 0; i < 2; i++)
      mesh.setColorAt(
        i,
        new T.Color(
          palette.splice(Math.floor(random() * palette.length), 1)[0],
        ),
      );
    group.add(mesh);
    return { mesh, phases: [take(outbound), take(inbound)] };
  });
  const m = new T.Matrix4();
  return (distance: number, visible: boolean) => {
    for (const { mesh, phases } of fleet) {
      mesh.visible = visible;
      if (!visible) continue;
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1;
        m.makeRotationY(i ? Math.PI : 0).setPosition(
          -89 + side * 1.62,
          -0.2,
          side * (((distance + phases[i]) % 216) - 108),
        );
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
