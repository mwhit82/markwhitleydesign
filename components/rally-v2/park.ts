import * as T from "three";
import type { Atmosphere } from "../rally/atmosphere";

// Bake small props into one vertex-coloured mesh per landmark. No scene
// traversal or material changes per window, wheel, roof panel or tool.
const box = new T.BoxGeometry(),
  drum = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  sphere = new T.SphereGeometry(0.5, 8, 6);
export class Model {
  private pos: number[] = [];
  private rgb: number[] = [];
  private normals: number[] = [];
  private indices: number[] = [];
  private rotation = new T.Quaternion();
  private euler = new T.Euler();
  private v = new T.Vector3();
  private tint = new T.Color();
  part(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
    shape: T.BufferGeometry = box,
  ) {
    const { position, normal } = shape.attributes,
      base = this.pos.length / 3;
    this.rotation.setFromEuler(this.euler.set(rx, ry, rz, "YXZ"));
    this.tint.setHex(color);
    for (let i = 0; i < position.count; i++) {
      const v = this.v
        .set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d)
        .applyQuaternion(this.rotation);
      this.pos.push(v.x + x, v.y + y, v.z + z);
      v.set(normal.getX(i) / w, normal.getY(i) / h, normal.getZ(i) / d)
        .normalize()
        .applyQuaternion(this.rotation);
      this.normals.push(v.x, v.y, v.z);
      this.rgb.push(this.tint.r, this.tint.g, this.tint.b);
    }
    const index = shape.index;
    for (let i = 0; i < (index?.count ?? position.count); i++)
      this.indices.push(base + (index ? index.getX(i) : i));
  }
  mesh(name: string) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    geo.setIndex(this.indices);
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        side: T.DoubleSide,
      }),
    );
    mesh.material.shadowSide = T.FrontSide;
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const coal = 0x141824,
  steel = 0x84929a,
  lemon = 0xffcf04,
  ivory = 0xf4f4ea;
function crew(m: Model, x: number, z: number, side: number, kneel: boolean) {
  const hip = kneel ? 0.52 : 0.88;
  for (const s of [-1, 1]) {
    m.part(coal, x + s * 0.15, 0.09, z + s * 0.15, 0.21, 0.18, 0.38);
    m.part(
      0x29324a,
      x + s * 0.15,
      hip * 0.52,
      z + s * 0.15,
      0.21,
      hip,
      0.24,
      kneel ? s * 0.4 : 0,
    );
    m.part(lemon, x + s * 0.15, hip * 0.5, z + s * 0.15, 0.22, 0.065, 0.25);
    m.part(coal, x + s * 0.32, hip + 0.32, z - 0.14, 0.16, 0.47, 0.19, 0.58);
    m.part(lemon, x + s * 0.32, hip + 0.21, z - 0.35, 0.15, 0.15, 0.38, 0.3);
    m.part(
      0x20222a,
      x + s * 0.32,
      hip + 0.27,
      z - 0.56,
      0.16,
      0.17,
      0.2,
      0,
      0,
      0,
      sphere,
    );
  }
  m.part(0x232c43, x, hip + 0.31, z, 0.54, 0.7, 0.42, -0.18);
  m.part(lemon, x, hip + 0.47, z - 0.03, 0.55, 0.16, 0.44, -0.18);
  m.part(0xc18b64, x, hip + 0.86, z - 0.09, 0.37, 0.44, 0.4, 0, 0, 0, sphere);
  m.part(coal, x, hip + 0.99, z - 0.08, 0.42, 0.27, 0.44, 0, 0, 0, sphere);
  m.part(lemon, x, hip + 1, z - 0.27, 0.4, 0.05, 0.25, 0.16, side * 0.25);
  for (const s of [-1, 1])
    m.part(
      0x25242b,
      x + s * 0.19,
      hip + 0.88,
      z - 0.09,
      0.1,
      0.19,
      0.18,
      0,
      0,
      0,
      sphere,
    );
}
// One shared texture for the two sloping roof faces. Printed along the eave
// so that the crew, car and approach lane remain visible from above.
function teamMark(stand: T.Group) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.fillStyle = "#191c27";
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = "#ffd700";
  g.fillRect(0, 108, 512, 12);
  g.transform(1, 0, -0.24, 1, 38, 0);
  for (let i = 0; i < 3; i++) g.fillRect(0 + i * 26, 20, 17, 66);
  g.fillStyle = "#fff";
  g.font = "1000 85px Arial, sans-serif";
  g.fillText("SERVICE", 94, 84, 363);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({ map, roughness: 0.88 });
  const panel = new T.PlaneGeometry(3.78, 0.94);
  for (const side of [-1, 1]) {
    const sign = new T.Mesh(panel, material);
    sign.position.set(side * 5.55, 4.11, -4.51);
    sign.rotation.order = "YXZ";
    sign.rotation.y = Math.PI;
    sign.rotation.x = -Math.atan2(2.2, 1.34);
    stand.add(sign);
  }
}
const roof = new T.CylinderGeometry(0.085, 0.707, 1, 4, 1, false, Math.PI / 4);
export function servicePark(a: Atmosphere) {
  const { center, angle } = a.layout,
    stand = new T.Group();
  stand.name = "service-park";
  stand.position.copy(center);
  stand.rotation.y = angle;
  a.group.add(stand);
  const m = new Model();
  m.part(0x353944, 0, 0, 0, 17, 0.2, 18);
  for (let j = -4; j <= 4; j++)
    m.part(0x262934, 0, 0.108, j * 2, 17, 0.012, 0.04);
  // Two tensioned fabric bays either side of the open finish lane.
  for (const s of [-1, 1]) {
    const x = s * 5.55;
    m.part(coal, x, 0.12, 0, 5.9, 0.04, 10.6);
    m.part(lemon, s * 2.6, 0.15, 0, 0.13, 0.02, 10.8);
    for (let i = 0; i < 8; i++)
      m.part(ivory, s * 2.22, 0.12, i * 1.5 - 6, 0.065, 0.02, 0.86);
    for (const edge of [-1, 1]) {
      m.part(
        edge === 1 ? 0x363b4d : ivory,
        x,
        4.43,
        edge * 2.5,
        5.44,
        1.34,
        5,
        0,
        0,
        0,
        roof,
      );
      m.part(lemon, x, 5.12, edge * 2.5, 0.68, 0.08, 0.65);
      for (const z of [-4.8, 0, 4.8]) {
        const px = x + edge * 2.55;
        m.part(steel, px, 1.85, z, 0.095, 3.5, 0.095);
        m.part(
          steel,
          px - edge * 0.45,
          3.05,
          z,
          0.075,
          1.35,
          0.075,
          0,
          0,
          edge * 0.76,
        );
        m.part(coal, px, 0.26, z, 0.42, 0.36, 0.42);
      }
      m.part(coal, x + 2.6 * edge, 3.54, 0, 0.14, 0.52, 10.2);
      m.part(lemon, x + 2.68 * edge, 3.38, 0, 0.04, 0.08, 10.2);
      m.part(coal, x, 3.52, edge * 5, 5.4, 0.55, 0.12);
      m.part(lemon, x, 3.32, edge * 5.08, 5.4, 0.09, 0.06);
      for (let j = 0; j < 4; j++)
        m.part(
          lemon,
          x - 1.95 + j * 0.35,
          3.6,
          edge * 5.08,
          0.2,
          0.28,
          0.04,
          0,
          0,
          -0.36,
        );
    }
    // Roller chests, drawers, bench, monitors, compressed air and spare wheels.
    m.part(0x191c26, x + s * 2.23, 1.66, 0, 0.09, 3.08, 9.5);
    for (const z of [-3, 2.8]) {
      m.part(0xa62329, x + s, 0.68, z, 1.18, 1.1, 2.1);
      for (let i = 0; i < 5; i++)
        m.part(steel, x + s * 0.4, 0.36 + i * 0.19, z, 0.05, 0.04, 1.92);
      m.part(0xc7cbd1, x + s, 1.26, z, 1.3, 0.09, 2.25);
      m.part(coal, x + s * 1.3, 1.69, z, 0.12, 0.72, 1.25);
      m.part(0x4486a1, x + s * 1.22, 1.69, z, 0.05, 0.61, 1.12);
      for (let i = 0; i < 3; i++)
        m.part(
          0x10131a,
          x - s * 1.3,
          0.3 + i * 0.31,
          z,
          0.96,
          0.29,
          0.96,
          0,
          0,
          0,
          drum,
        );
      m.part(steel, x - s * 1.3, 0.93, z, 0.6, 0.06, 0.6, 0, 0, 0, drum);
      m.part(coal, x - s * 1.3, 0.966, z, 0.32, 0.04, 0.32, 0, 0, 0, drum);
    }
    for (let i = 0; i < 2; i++)
      m.part(
        i ? 0x2474ab : 0xc23835,
        x + s * 1.7,
        0.85,
        i * 0.5,
        0.38,
        1.4,
        0.38,
        0,
        0,
        0,
        drum,
      );
    for (let i = 0; i < 4; i++)
      m.part(
        coal,
        s * (3.1 + i * 0.45),
        0.18,
        -1.7 + Math.sin(i * 0.9) * 0.26,
        0.47,
        0.066,
        0.09,
        0,
        -s * Math.cos(i) * 0.44,
      );
    crew(m, s * 2.48, -0.72, s, true);
    crew(m, s * 3.4, 1.4, s, false);
    crew(m, s * 4.9, -5.35, s, false);
    for (let i = 0; i < 6; i++)
      m.part(
        i % 2 ? coal : lemon,
        s * (3.1 + i * 0.9),
        0.13,
        -6.42,
        0.8,
        0.03,
        0.65,
        0,
        0.26,
      );
  }
  teamMark(stand);
  // Stepped grandstand behind the lane.
  for (let row = 0; row < 3; row++) {
    const z = 6 + row * 1.14,
      y = 0.4 + row * 0.64;
    m.part(0x515561, 0, y / 2, z, 16.9, y, 1.17);
    for (let i = 0; i < 17; i++) {
      const p = new T.Vector3((i - 8) * 0.96, y, z + 0.12 * Math.sin(i + row))
        .applyAxisAngle(new T.Vector3(0, 1, 0), angle)
        .add(center);
      a.supporters?.add(
        p.x,
        p.y,
        p.z,
        angle + Math.PI + 0.22 * Math.sin(i * 3.6),
        0.96,
      );
    }
  }
  m.part(coal, 0, 0.63, 5.39, 17, 1.1, 0.12);
  for (let j = -8; j <= 8; j++)
    m.part(j % 2 ? lemon : ivory, j, 1.17, 5.37, 0.99, 0.09, 0.16);
  for (let j = -7; j <= 7; j++)
    m.part(
      j % 2 ? lemon : ivory,
      j * 0.52,
      0.65,
      5.31,
      0.34,
      0.62,
      0.06,
      0,
      0,
      -0.45,
    );
  stand.add(m.mesh("service-bays"));
  return stand;
}

// Each point follows a ballistic arc. A short tail of older samples traces the
// trajectory in the same draw call, with staggered launches and independent fades.
export function fireworks(stand: T.Group, mobile: boolean) {
  const geo = new T.BufferGeometry(),
    v: number[] = [],
    tint: number[] = [],
    timing: number[] = [];
  const palette = [0xffb622, 0xff466c, 0x6edfff, 0xffdb64, 0xe399ff];
  let seed = 82;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 5; i++) {
    const hue = new T.Color(palette[i]);
    for (let j = 0; j < (mobile ? 38 : 62); j++) {
      const phase = random() * 6.283,
        y = random() * 2 - 1,
        r = Math.sqrt(1 - y * y),
        speed = 3 + random() * 4.6;
      for (let k = 0; k < 6; k++) {
        v.push(
          Math.cos(phase) * r * speed,
          y * speed,
          Math.sin(phase) * r * speed,
        );
        tint.push(hue.r, hue.g, hue.b);
        timing.push(
          i * 0.43,
          k * 0.032,
          [-7, 6, 0, -5, 7][i],
          7 + random() * 0.18 + (i % 3) * 1.6,
        );
      }
    }
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setAttribute("hue", new T.Float32BufferAttribute(tint, 3));
  geo.setAttribute("timing", new T.Float32BufferAttribute(timing, 4));
  const clock = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    vertexShader: `
 attribute vec4 timing;attribute vec3 hue;uniform float clock;varying vec4 glow;
 void main(){
 float a=clock-timing.x-timing.y;
 float t=max(0.,a);
 vec3 p=vec3(timing.z,timing.w,2.)+position*(1.-exp(-t*1.4))-.5*vec3(0.,6.,0.)*t*t;
 float fade=step(0.,a)*(1.-smoothstep(.52,1.35,t))*(1.-timing.y*4.8);
 glow=vec4(mix(hue,vec3(1.),.6*exp(-t*6.)),fade);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 gl_PointSize=1.+5.*fade;
 }`,
    fragmentShader: `varying vec4 glow;
 void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(glow.rgb,glow.a*(1.-smoothstep(.14,.5,d)));
 #include <colorspace_fragment>
 }`,
  });
  const sparks = new T.Points(geo, mat);
  sparks.name = "finish-fireworks";
  sparks.frustumCulled = false;
  sparks.visible = false;
  sparks.renderOrder = 9;
  stand.add(sparks);
  return (t: number) => {
    clock.value = t;
    sparks.visible = t >= 0 && t < 3.2;
  };
}
