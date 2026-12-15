import * as T from "three";
import type { StageSelection } from "../rally-core/stages";
import { Model } from "./park";

export function species(s: StageSelection) {
  if (s.region === "japan") return "sika";
  if (s.region === "scotland") return "red deer";
  if (s.region === "namibia") return "oryx";
  if (s.stage === "desert") return "bighorn";
  if (s.stage === "mountain") return "mouflon";
  if (s.stage === "alpine") return "reindeer";
  return "moose";
}

const hide = {
  sika: 0xbe7035,
  "red deer": 0x99502d,
  oryx: 0xc5a07b,
  bighorn: 0xb28c68,
  mouflon: 0x8f4629,
  reindeer: 0x826953,
  moose: 0x513528,
};
const round = new T.IcosahedronGeometry(0.5, 1);
const small = new T.IcosahedronGeometry(0.5, 0);
const bone = 0xe7c797,
  dark = 0x251d1a,
  cream = 0xfff1d6;

// Local +Z points towards the muzzle. Keep the entire head, including horns,
// rigid about the shoulders, so a single instance can graze or look up.
export function animal(s: StageSelection) {
  const kind = species(s),
    coat = hide[kind],
    m = new Model();
  const ram = kind === "bighorn" || kind === "mouflon",
    bull = kind === "moose",
    gemsbok = kind === "oryx";
  const ball = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    shape = small,
  ) => m.part(color, x, y, z, w, h, d, tilt, 0, 0, shape);
  ball(coat, 0, 1.05, 0, 0.78, 0.86, 1.72, 0, round);
  ball(bull ? coat : cream, 0, 1.12, -0.67, 0.47, 0.52, 0.4);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const z = end * 0.53 + side * 0.055;
      ball(coat, side * 0.225, 0.85, z, 0.32, 0.77, 0.49);
      m.part(
        gemsbok ? cream : dark,
        side * 0.218,
        0.34,
        z,
        0.112,
        0.8,
        0.132,
        side * 0.14,
      );
      m.part(dark, side * 0.218, 0.052, z - side * 0.05, 0.15, 0.12, 0.21);
    }
    if (kind === "sika")
      for (let i = 0; i < 5; i++)
        ball(
          cream,
          side * 0.313,
          1.23 + (i % 2) * 0.09,
          (i - 2) * 0.19,
          0.094,
          0.096,
          0.098,
        );
    if (kind === "mouflon")
      ball(cream, side * 0.355, 1.19, -0.08, 0.09, 0.3, 0.48);
    if (gemsbok) ball(dark, side * 0.305, 0.85, 0, 0.14, 0.16, 1.22);
  }
  const headStart = m.vertexCount;
  const neck = kind === "reindeer" ? cream : bull || ram ? dark : coat;
  ball(neck, 0, 1.42, 0.68, 0.54, 1.08, 0.58, 0.52, round);
  ball(coat, 0, 1.85, 0.99, 0.46, 0.52, 0.65, 0.22, round);
  ball(gemsbok ? cream : coat, 0, 1.73, 1.25, 0.34, 0.34, bull ? 0.65 : 0.44);
  ball(dark, 0, 1.72, bull ? 1.52 : 1.42, 0.29, 0.21, 0.16);
  for (const side of [-1, 1]) {
    m.part(
      neck,
      side * 0.242,
      2.02,
      0.84,
      0.18,
      0.34,
      0.17,
      -0.42,
      0,
      -side * 0.85,
      small,
    );
    ball(dark, side * 0.195, 1.89, 1.09, 0.085, 0.1, gemsbok ? 0.4 : 0.1, 0.6);
    if (gemsbok)
      m.part(
        dark,
        side * 0.205,
        2.57,
        0.46,
        0.065,
        1.68,
        0.07,
        -0.61,
        0,
        -side * 0.105,
      );
    else if (ram) {
      for (let i = 0; i < 7; i++) {
        const a = i * 0.76;
        m.part(
          bone,
          side * (0.24 + 0.026 * i),
          1.94 + 0.255 * Math.cos(a),
          0.93 - 0.252 * Math.sin(a),
          0.165 - 0.012 * i,
          0.155 - 0.01 * i,
          0.25,
          a,
        );
      }
    } else {
      const spread = bull ? 0.72 : 0.44;
      m.part(
        bone,
        side * (0.14 + spread * 0.5),
        2.265,
        0.68,
        bull ? 0.21 : 0.084,
        0.94,
        bull ? 0.38 : 0.085,
        -0.55,
        0,
        -side * spread,
      );
      for (let i = 0; i < (bull ? 4 : 2); i++)
        m.part(
          bone,
          side * (0.14 + spread * (0.34 + 0.21 * i)),
          2.35 + 0.096 * i,
          0.94 - 0.134 * i,
          0.061,
          0.45,
          0.065,
          0.48,
          0,
          -side * 0.24,
        );
    }
  }
  const mesh = m.mesh(kind);
  mesh.material.dispose();
  const joints = new Float32Array(m.vertexCount);
  joints.fill(1, headStart);
  mesh.geometry.setAttribute("head", new T.BufferAttribute(joints, 1));
  return mesh.geometry;
}

export function graze(
  material: T.Material,
  clock: T.IUniform<number>,
  driver: T.IUniform<T.Vector3>,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.herdTime = clock;
    shader.uniforms.carPosition = driver;
    shader.vertexShader =
      "attribute float head; uniform float herdTime; uniform vec3 carPosition;\n" +
      shader.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `#include <beginnormal_vertex>
    vec2 site=instanceMatrix[3].xz;
    float phase=herdTime*.94+dot(site,vec2(.61,1.43));
    float calm=smoothstep(12.,29.,distance(site,carPosition.xz));
    float tilt=head*(.045*sin(phase*2.)+1.64*calm*smoothstep(-.85,.44,sin(phase)));
    mat2 hinge=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
    objectNormal.yz=hinge*objectNormal.yz;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
    vec2 pivot=vec2(1.09,.49);
    transformed.yz=pivot+hinge*(position.yz-pivot);
    // A short startled sidestep within the reserved clearing.
    vec2 away=site-carPosition.xz;
    float distanceToCar=length(away);
    float stepOut=1.-smoothstep(3.,17.+2.*sin(site.x*3.),distanceToCar);
    vec2 retreat=away/max(1.,distanceToCar);
    transformed.xz+=1.18*stepOut*vec2(dot(instanceMatrix[0].xz,retreat),dot(instanceMatrix[2].xz,retreat));
    float stride=sin(stepOut*18.85)*sin(stepOut*3.14159);
    transformed.y+=abs(stride)*.098;
    transformed.z+=stride*.21*sign(position.x*position.z)*(1.-smoothstep(.1,.84,position.y));`,
        );
  };
}
