import { passingCars } from "./traffic";
import * as T from "three";
import { RouteIndex } from "../rally/route-index";
import type { RallyWorld } from "../rally/world";

type Place = (
  key: string,
  x: number,
  z: number,
  size: number,
  yaw?: number,
) => void;
type Reserved = { x: number; z: number; r: number };
type Height = (x: number, z: number) => number;

// Pick three open straights, reserve their banks before scattering the forest,
// and build a single indexed ribbon for the gravel banks and the water.
export function streams(
  world: RallyWorld,
  group: T.Group,
  height: Height,
  reserved: Reserved[],
  add: Place,
  wind: { value: number },
) {
  if (world.selection.stage === "desert") return;
  const route = world.points,
    index = new RouteIndex(route),
    vertices: number[] = [],
    triangles: number[] = [],
    uv: number[] = [];
  const used: number[] = [];
  for (const anchor of [31, 261, 477]) {
    let found = false;
    for (let i = anchor; i < Math.min(anchor + 135, 625) && !found; i += 5) {
      if (used.some((n) => Math.abs(n - i) < 90)) continue;
      const p = route[i],
        d = route[i + 9]
          .clone()
          .sub(route[i - 9])
          .normalize();
      for (const side of [1, -1]) {
        const at = (t: number, offset = 0) => {
          const w =
            side *
              (11.3 + 0.54 * Math.sin(t * 0.36) + 0.65 * Math.sin(t * 0.16)) +
            offset;
          return { x: p.x + d.x * t + d.z * w, z: p.z + d.z * t - d.x * w };
        };
        const path = Array.from({ length: 29 }, (_, j) => at(j - 14));
        if (
          path.some(
            ({ x, z }) =>
              index.nearest(x, z).distance < 9.5 ||
              world.atmosphere.reserved(x, z) ||
              reserved.some(
                (q) => (x - q.x) ** 2 + (z - q.z) ** 2 < (q.r + 1.4) ** 2,
              ),
          )
        )
          continue;
        found = true;
        used.push(i);
        for (let j = 0; j < path.length; j += 2)
          reserved.push({ ...path[j], r: 1.68 });
        const yaw = Math.atan2(d.x, d.z);
        const bridge = at(0);
        add("footbridge", bridge.x, bridge.z, 1.03, yaw + Math.PI / 2);
        for (let j = 0; j <= 56; j++) {
          const t = j / 2 - 14,
            w =
              (1.06 + 0.16 * Math.sin(t * 0.68)) *
              Math.min(1, (14.1 - Math.abs(t)) * 0.31);
          for (const offset of [-1.36, -0.93, -0.44, 0, 0.44, 0.93, 1.36]) {
            const { x, z } = at(t, w * offset);
            const a = vertices.length / 3;
            vertices.push(x, height(x, z) + 0.066, z);
            uv.push(offset, t);
            if (j && offset > -1.36)
              triangles.push(a - 8, a - 7, a, a - 8, a, a - 1);
          }
          if (j % 2 === 0 && Math.abs(t) > 1.65) {
            const { x, z } = at(t, w * (j % 4 === 0 ? 1 : -1));
            // Break up the tips of the ribbon with boulders and plants along the bank.
            const ice = world.selection.stage === "alpine";
            if (Math.abs(t) === 14)
              add(ice ? "snowrock" : "granite", x, z, 0.86, t);
            else if (Math.abs(t) > 11 && !ice)
              add(
                world.selection.stage === "mountain" ? "bracken" : "fern",
                x,
                z,
                1.18,
                t,
              );
            else
              add("grit", x, z, 0.18 + 0.15 * Math.abs(Math.sin(j * 3.72)), t);
          }
        }
        break;
      }
    }
  }
  if (!vertices.length) return;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(triangles);
  const ice = world.selection.stage === "alpine",
    night = world.selection.timeOfDay === "night";
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        drift: wind,
        water: {
          value: new T.Color(ice ? 0x8eaebd : night ? 0x172836 : 0x496964),
        },
        bank: { value: new T.Color(ice ? 0xe0edf3 : 0x53463b) },
        speed: { value: ice ? 0 : 1 },
      },
      vertexShader:
        "varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec2 st; uniform float drift,speed; uniform vec3 water,bank;
    void main(){
      float t=st.y*7.+drift*2.2*speed;
      float d=abs(st.x)+.052*sin(st.y*8.)+.04*cos(st.y*17.);
      float line=sin(t+sin(5.*st.x+t*.35)+.6*cos(t*1.76));
      vec3 c=water*(.91+.24*line+.21*d)+vec3(.13,.16,.16)*smoothstep(.965,1.,line);
      c=mix(c,bank*(.84+.13*cos(t*3.)+.22*d),smoothstep(.85,1.06,d));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  mesh.name = "creek";
  group.add(mesh);
}

// A service road along the outside of the playable bounds. Traffic never
// intersects the rally route or modifies its collision map.
export function serviceRoad(group: T.Group, library: T.Group, stage: string) {
  const source = library.getObjectByName("service");
  if (!(source instanceof T.Mesh)) return;
  const road = new T.Mesh(
    new T.PlaneGeometry(7, 188),
    new T.MeshStandardMaterial({
      color: stage === "alpine" ? 0x84909a : 0x625c53,
    }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(-89, -0.21, 0);
  road.receiveShadow = true;
  group.add(road);
  const stripe = new T.InstancedMesh(
    new T.BoxGeometry(0.11, 0.018, 188),
    new T.MeshBasicMaterial({ color: 0xb5ad96 }),
    2,
  );
  stripe.setMatrixAt(0, new T.Matrix4().makeTranslation(-92.13, -0.193, 0));
  stripe.setMatrixAt(1, new T.Matrix4().makeTranslation(-85.87, -0.193, 0));
  group.add(stripe);
  const lines = new T.InstancedMesh(
    new T.BoxGeometry(0.13, 0.03, 3.2),
    new T.MeshBasicMaterial({ color: 0xeee3bf }),
    29,
  );
  const m = new T.Matrix4();
  for (let j = 0; j < 29; j++)
    lines.setMatrixAt(j, m.makeTranslation(-89, -0.188, (j - 14) * 6.4));
  group.add(lines);
  const cars = new T.InstancedMesh(
    source.geometry,
    new T.MeshStandardMaterial({ vertexColors: true }),
    3,
  );
  cars.name = "service-traffic";
  cars.castShadow = true;
  cars.frustumCulled = false;
  group.add(cars);
  for (let i = 0; i < 3; i++)
    cars.setColorAt(i, new T.Color([0x8198ba, 0xffd391, 0xd7dfce][i]));
  const traffic = passingCars(group);
  return (t: number, x: number) => {
    cars.visible = x < -20;
    traffic(t * 6.1, cars.visible);
    if (!cars.visible) return;
    for (let i = 0; i < 3; i++) {
      const side = i === 2 ? -1 : 1;
      // Blender -Y (windscreen and headlights) becomes +Z in the GLB.
      m.makeRotationY(side < 0 ? Math.PI : 0).setPosition(
        -89 + side * 1.62,
        -0.2,
        side * (((t * 6.1 + i * 87 + 55) % 216) - 108),
      );
      cars.setMatrixAt(i, m);
    }
    cars.instanceMatrix.needsUpdate = true;
  };
}
