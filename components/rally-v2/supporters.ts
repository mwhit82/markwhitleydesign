import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const jackets = [
  0xc53925, 0x277eab, 0xf3ba33, 0x477464, 0xe67239, 0xdfe2db, 0x37496a,
  0x862d50, 0x118680, 0x8fa143,
];
const skin = [0xe6ad84, 0xb97754, 0x754032, 0xf2be92, 0xcf9169].map(
  (c) => new T.Color(c),
);

// One articulated silhouette. Rig x identifies the fabric, rig y gives the
// signed distance along a sleeve (shoulder, elbow, wrist). Local +Z faces the road.
function figure() {
  const parts: T.BufferGeometry[] = [];
  function part(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    material: number,
    arm = 0,
    taper = 1,
    lean = 0,
    sides = 5,
  ) {
    const g = new T.CylinderGeometry(taper, 1, 1, sides, 1, true);
    const pos = g.getAttribute("position");
    const rig = [];
    for (let i = 0; i < pos.count; i++) {
      const f = pos.getY(i) + 0.5;
      pos.setXYZ(
        i,
        x + pos.getX(i) * width * 0.5,
        y + height * (f - 0.5),
        z + pos.getZ(i) * depth * 0.5 + lean * (f - 0.5),
      );
      rig.push(material, arm);
    }
    g.setAttribute("rig", new T.Float32BufferAttribute(rig, 2));
    parts.push(g);
  }
  for (const s of [-1, 1]) {
    part(
      s * 0.13,
      0.083,
      s * 0.09 + 0.064,
      0.194,
      0.154,
      0.37,
      0,
      0,
      0.74,
      0,
      6,
    );
    part(s * 0.13, 0.166, s * 0.09 + 0.064, 0.144, 0.04, 0.28, 0, 0, 0, 0, 6);
    part(s * 0.123, 0.51, s * 0.05, 0.176, 0.81, 0.22, 1, 0, 1.27, -s * 0.1);
    part(s * 0.258, 1.222, 0.032, 0.172, 0.365, 0.204, 2, s, 1.11, -0.085);
    part(s * 0.258, 1.408, -0.012, 0.19, 0.082, 0.226, 2, s, 0);
    part(s * 0.258, 0.943, 0.11, 0.137, 0.296, 0.164, 2, 2 * s, 1.25, -0.07);
    part(s * 0.258, 0.823, 0.14, 0.14, 0.047, 0.168, 4, 2 * s);
    part(s * 0.258, 0.749, 0.153, 0.118, 0.12, 0.136, 3, 2 * s);
    part(s * 0.258, 0.687, 0.153, 0.118, 0.055, 0.136, 3, 2 * s, 0);
  }
  // Offset the seam from the tapered front and keep the hem clear of the hips.
  part(0, 0.87, 0, 0.46, 0.15, 0.323, 1);
  part(0, 1.179, 0.197, 0.024, 0.456, 0.022, 1, 0, 1, 0.05, 4);
  part(0, 1.124, 0, 0.52, 0.54, 0.371, 2, 0, 1.08, 0.036, 7);
  part(0, 1.431, 0.019, 0.565, 0.104, 0.398, 7, 0, 0.44, 0, 7);
  part(0, 0.94, 0, 0.531, 0.029, 0.382, 4, 0, 1, 0, 7);
  part(0, 1.416, -0.07, 0.424, 0.16, 0.373, 1, 0, 0.7, 0, 7);
  part(0, 1.493, -0.07, 0.309, 0.055, 0.264, 1, 0, 0);
  part(0, 1.595, 0.053, 0.226, 0.252, 0.24, 3, 0, 1.2, 0.032, 7);
  part(0, 1.678, -0.002, 0.289, 0.183, 0.247, 5, 0, 0.98, 0.052, 7);
  part(0, 1.627, 0.173, 0.052, 0.077, 0.079, 3, 0, 0.46, 0, 4);
  part(0, 1.66, 0.114, 0.266, 0.052, 0.176, 0, 0, 1, 0, 6);
  part(0, 1.76, 0.035, 0.297, 0.069, 0.318, 5, 0, 0.98, 0, 7);
  part(0, 1.82, 0.035, 0.295, 0.08, 0.312, 5, 0, 0, 0, 7);
  part(0, 1.742, 0.171, 0.266, 0.028, 0.24, 6, 0, 0);
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

function articulate<M extends T.Material>(
  mat: M,
  clock: { value: number },
  car: { value: T.Vector3 },
  excitement:{value:number},
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.cheerTime = clock;shader.uniforms.excitement=excitement;
    shader.uniforms.passingCar = car;
    shader.vertexShader =
      `attribute vec2 rig;
   attribute vec4 portrait;
   uniform float cheerTime,excitement;
   uniform vec3 passingCar;
   ` +
      shader.vertexShader
        .replace(
          "#include <uv_vertex>",
          `
     #include <uv_vertex>
     float style=abs(portrait.w);
     float side=sign(rig.y);
     float phase=style*41.;
     bool photo=portrait.w<0.;
     bool wave=style>.78 || (style>.24 && side==(style>.52?1.:-1.));
     float lift=photo?.93:wave?1.94+.31*sin(cheerTime*(3.6+style)+phase+side):.05+style*.15;
     float cheer=1.-smoothstep(8.,20.+style*8.,distance(instanceMatrix[3].xyz,passingCar));
     // Each spectator reacts at a different distance. Some lean forward,
     // others punch one fist into the air or wave with both hands.
     float beat=sin(cheerTime*(4.6+style*2.7)+phase);
     float reach=style>.72?1.:(side==(style>.41?1.:-1.)?1.:.16);
     if(!photo)lift=mix(lift,2.26+.39*beat,cheer*reach);
     vec3 approach=passingCar-instanceMatrix[3].xyz;
     float flinch=(1.-smoothstep(1.4,5.,length(approach.xz)))*step(-100.,passingCar.y);
     float leap=cheer*smoothstep(.61,.96,excitement)*max(0.,beat)*step(.52,style);
     float look=clamp(dot(approach,instanceMatrix[0].xyz)*.095,-.84,.84)*cheer;
     float turn=photo?0.:look*(position.y>1.5 && side==0.?.86:.38);
     mat2 follow=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
     float sway=photo?0.:.034*sin(cheerTime*1.85+phase)+cheer*.042*beat;
     float bend=photo?1.6:wave?.91:.23;
     float spread=photo?.28:wave?-.54+.16*sin(cheerTime*5.+phase):.13;
     float a=lift+(abs(rig.y)>1.5?bend:0.);
     mat2 pitch=mat2(cos(a),-sin(a),sin(a),cos(a));
     mat2 openArm=mat2(cos(spread),side*sin(spread),-side*sin(spread),cos(spread));
   `,
        )
        .replace(
          "#include <color_vertex>",
          `
     vec3 fabric=instanceColor;
     vec3 denim=mix(vec3(.032,.048,.081),vec3(.115,.132,.147),style);
     vec3 cap=style<.32?vec3(.052,.023,.014):style<.62?denim:fabric;
     vColor.xyz=rig.x<.5?vec3(.023):rig.x<1.5?denim:rig.x<2.5?fabric:rig.x<3.5?portrait.rgb:rig.x<4.5?vec3(.74):rig.x<6.5?cap:mix(denim,fabric,.28);
     if(rig.x==2. && rig.y==0.) {
       float panel=smoothstep(.10,.21,abs(position.x));
       vColor.xyz*=mix(.66,1.04,smoothstep(.86,1.39,position.y))*(1.-.34*panel);
     }
     if(rig.x==4.)vColor.xyz=mix(vec3(.78),denim,step(.45,style));
          `,
        )
        .replace(
          "#include <beginnormal_vertex>",
          `#include <beginnormal_vertex>
     if(side!=0.){objectNormal.yz=pitch*objectNormal.yz;objectNormal.xy=openArm*objectNormal.xy;}
     if(position.y>.87 || side!=0.)objectNormal.xz=follow*objectNormal.xz;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
     if(side!=0.){
       vec3 anchor=vec3(.258*side,1.39,0.);
       transformed-=anchor;
       if(abs(rig.y)>1.5){
         vec2 elbow=vec2(-.32,.073);
         transformed.yz=pitch*(transformed.yz-elbow)+mat2(cos(lift),-sin(lift),sin(lift),cos(lift))*elbow;
       }else transformed.yz=pitch*transformed.yz;
       transformed.xy=openArm*transformed.xy;
       transformed+=anchor;
     }
     float torso=smoothstep(.71,1.36,position.y);
     if(side!=0.)torso=1.;
     transformed.xz=mix(transformed.xz,follow*transformed.xz,torso);
     transformed.x+=sway*torso;
     if(!photo){
       transformed.z+=torso*cheer*(.07+.075*style)-flinch*(.31+.19*torso);
       transformed.y+=leap*.21-flinch*.11*torso;
     }
     if(rig.x==6. && style<.32)transformed.z*=.4;
     if(rig.x==0. && position.y>1. && style<.44)transformed.xz*=.46;
    `,
        );
  };
  return mat;
}

// 72 roaming fans plus up to 21 groups of six behind the fences and
// two groups of three at the start. Only submit the visible prefix.
const capacity = 72 + 21 * 6 + 6 + 51;
export class Supporters {
  ground?: (x: number, z: number) => number;
  private readonly excitement={value:0};
  private readonly car = { value: new T.Vector3(0, -1000, 0) };
  readonly clock = { value: 0 };
  private portraits = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  );
  readonly mesh = new T.InstancedMesh(
    figure(),
    articulate(new T.MeshLambertMaterial(), this.clock, this.car,this.excitement),
    capacity,
  );
  private people: {
    matrix: T.Matrix4;
    coat: T.Color;
    face: T.Color;
    style: number;
  }[] = [];
  private projection = new T.Matrix4();
  constructor() {
    this.mesh.name = "rally-supporters";
    this.mesh.setColorAt(0, new T.Color());
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.geometry.setAttribute("portrait", this.portraits);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    const depth = articulate(
      new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }),
      this.clock,
      this.car,this.excitement,
    );
    this.mesh.customDepthMaterial = depth;
    this.mesh.addEventListener("dispose", () => depth.dispose());
  }
  illuminate(map: T.DataTexture, span: number) {
    // Spectators stay at fixed positions. Sample the pool once per coat and
    // face, avoiding an extra texture fetch in the animated crowd shader.
    const { data, width } = map.image;
    if (!data) return;
    const pixel = (v: number) =>
      T.MathUtils.clamp(Math.floor((0.5 + v / span) * width), 0, width - 1);
    const fill = new T.Color();
    for (const person of this.people) {
      const e = person.matrix.elements;
      const i = 4 * (pixel(e[12]) + width * pixel(e[14]));
      fill.setRGB(
        1 + data[i] / 61,
        1 + data[i + 1] / 79,
        1 + data[i + 2] / 108,
      );
      person.coat.multiply(fill);
      person.face = person.face.clone().multiply(fill);
    }
  }
  add(
    x: number,
    y: number,
    z: number,
    angle: number,
    size: number,
    photo = false,
  ) {
    const i = this.people.length;
    const style = (i * 0.618034 + 0.31) % 1;
    const scale = photo ? 1 : size * (0.92 + style * 0.13);
    const matrix = new T.Matrix4()
      .makeRotationY(angle)
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(x, y, z);
    this.people.push({
      matrix,
      coat: new T.Color(jackets[(i * 7 + Math.floor(i / 3)) % jackets.length]),
      face: skin[(i + Math.floor(i / 4)) % skin.length],
      style: photo ? -style : style,
    });
  }
  move(i: number, x: number, y: number, z: number) {
    this.people[i].matrix.setPosition(x, y, z);
  }
  update(camera: T.Camera, time: number, car?: T.Vector3,excitement=0) {
    this.excitement.value=excitement;
    if(car)this.car.value.copy(car);
    else this.car.value.set(0, -1000, 0);
    this.clock.value = time;
    const m = this.projection.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ).elements;
    const mx = 1 + 2.5 * Math.hypot(m[0], m[4], m[8]),
      my = 1 + 2.5 * Math.hypot(m[1], m[5], m[9]);
    let n = 0;
    for (const person of this.people) {
      const p = person.matrix.elements,
        x = p[12],
        y = p[13] + 1,
        z = p[14];
      if (
        Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > mx ||
        Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > my
      )
        continue;
      this.mesh.setMatrixAt(n, person.matrix);
      this.mesh.setColorAt(n, person.coat);
      const c = person.face;
      this.portraits.setXYZW(n++, c.r, c.g, c.b, person.style);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    // A few nearby spectators usually occupy only a small part of each buffer.
    this.upload(this.mesh.instanceMatrix, n);
    this.upload(this.mesh.instanceColor!, n);
    this.upload(this.portraits, n);
  }
  private upload(attr: T.InstancedBufferAttribute, n: number) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, n * attr.itemSize);
    attr.needsUpdate = true;
  }
}
