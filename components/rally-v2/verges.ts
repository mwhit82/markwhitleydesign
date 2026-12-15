import { daylight } from "./daylight";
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
  // The raised earth runs 13 m out from the centreline. Keep the entire
  // channel clear so the bank cannot bury the water or the footbridge.
  const clearance = world.root?.getObjectByName("jump-earth") ? 14.5 : 9.5;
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
              (clearance +
                1.8 +
                0.54 * Math.sin(t * 0.36) +
                0.65 * Math.sin(t * 0.16)) +
            offset;
          return { x: p.x + d.x * t + d.z * w, z: p.z + d.z * t - d.x * w };
        };
        const path = Array.from({ length: 29 }, (_, j) => at(j - 14));
        if (
          path.some(
            ({ x, z }) =>
              index.nearest(x, z).distance < clearance ||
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
  const light = daylight(world.selection);
  const tint = light.sky.clone().lerp(light.sun, 0.4);
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...T.UniformsUtils.clone(T.UniformsLib.fog),
        drift: wind,
        water: {
          value: new T.Color(ice ? 0x93aebc : 0x445c50)
            .multiply(tint)
            .multiplyScalar(night ? 0.36 : 1),
        },
        bank: {
          value: new T.Color(ice ? 0xd4dfeb : 0x665543)
            .multiply(tint)
            .multiplyScalar(night ? 0.26 : 1),
        },
        sky: { value: light.horizon.clone().lerp(light.zenith, 0.55) },
        speed: { value: ice ? 0 : 1 },
      },
      vertexShader: `varying vec2 st;
      #include <fog_pars_vertex>
      void main(){st=uv; vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `varying vec2 st; uniform float drift,speed; uniform vec3 water,bank,sky;
      #include <fog_pars_fragment>
      float hash(vec2 p){
        vec3 v=fract(p.xyx*.1031);
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float ripple(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return 2.*mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                      mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y)-1.;
      }
      void main(){
        float t=drift*speed;
        float a=ripple(st*vec2(1.6,.8)+vec2(0.,t*.26));
        float b=ripple(st*vec2(3.,4.2)+vec2(a,t*1.3+a));
        float fine=ripple(st*vec2(6.,13.)+vec2(-t*.6,t*3.)+b);
        float d=abs(st.x)+.08*a+.04*fine;
        float reflection=.075+.048*b+.032*a+.24*smoothstep(.94,1.75,fine+b);
        vec3 c=mix(water*(.94+.12*a+.065*fine),sky,reflection);
        c=mix(c,bank*(.9+.1*a+.11*fine),smoothstep(.67,1.04,d));
        float opacity=(1.-smoothstep(1.,1.35,d))*(1.-smoothstep(12.,14.,abs(st.y)));
        gl_FragColor=vec4(c,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    }),
  );
  mesh.material.forceSinglePass = true;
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
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.49,
    }),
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
