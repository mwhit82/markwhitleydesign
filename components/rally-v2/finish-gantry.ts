import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Model } from "./park";

// A single print sheet for the header, sponsor skirts and flags. Keep the
// text upright on both approaches, including reverse courses.
function printSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const p = canvas.getContext("2d")!;
  function rect(color: string, x: number, y: number, w: number, h: number) {
    p.fillStyle = color;
    p.fillRect(x, y, w, h);
  }
  function checks(
    x: number,
    y: number,
    cols: number,
    rows: number,
    size: number,
  ) {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++)
        rect(
          (i + j) % 2 ? "#161723" : "#fcfbef",
          x + i * size,
          y + j * size,
          size,
          size,
        );
  }
  function word(
    text: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color: string,
  ) {
    p.fillStyle = color;
    p.textAlign = "center";
    p.textBaseline = "middle";
    p.font = "italic 1000 " + size + 'px "Arial Black", Arial, sans-serif';
    p.fillText(text, x, y, width);
  }
  const yellow = "#ffe201";
  rect("#11101c", 0, 0, 1024, 512);
  for (const x of [0, 832]) checks(x, 0, 4, 4, 48);
  for (const x of [206, 784]) {
    rect(yellow, x, 0, 34, 192);
    rect("#ac61ff", x, 144, 34, 48);
  }
  word("FINISH", 509, 103, 154, 514, "#ffffff");
  // Sponsor strip repeats on the roof and runs vertically up each tower.
  const sponsors = [
    ["APEX", "#e03323", "white"],
    ["TURBO", "#005cac", "white"],
    ["RALLY", "#151522", yellow],
    ["VOLT", yellow, "#12121b"],
  ];
  sponsors.forEach(([name, bg, ink], i) => {
    rect(bg, i * 256, 192, 256, 112);
    word(name, i * 256 + 128, 254, 70, 225, ink);
  });
  checks(0, 304, 6, 4, 52);
  // Stitching, grommets and tension wrinkles baked into the fabric.
  for (const y of [7, 184, 198, 297])
    for (let x = 0; x < 1024; x += 12) rect("#ffffff88", x, y, 7, 2);
  for (let x = 10; x < 1024; x += 91)
    for (const y of [11, 181]) {
      for (const r of [5, 3]) {
        p.fillStyle = r === 5 ? "#adb6be" : "#171923";
        p.beginPath();
        p.arc(x, y, r, 0, Math.PI * 2);
        p.fill();
      }
    }
  for (let x = 0; x < 1024; x += 3) {
    const shade =
      0.06 + 0.04 * Math.sin(x * 0.052) + 0.025 * Math.sin(x * 0.137);
    rect("rgba(0,0,0," + shade + ")", x, 0, 2, 304);
  }
  for (let y = 0; y < 512; y += 4) rect("#10102014", 0, y, 1024, 1);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function finishGantry(gate: T.Group, night: boolean) {
  const frame = new Model(),
    leds = new Model(),
    prints: T.BufferGeometry[] = [];
  const silver = 0xbac3cb,
    graphite = 0x202330;
  // Plates and folded cloth share one draw. Shape the free edge of each
  // pennant and give the tensioned banner a much smaller deflection.
  function fabric(
    kind: "header" | "strip" | "flag",
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const flag = kind === "flag",
      strip = kind === "strip";
    const g = new T.PlaneGeometry(
      w,
      h,
      strip ? 1 : flag ? 12 : 40,
      strip ? 1 : 4,
    );
    const { position, uv } = g.attributes;
    const top = strip ? 192 : flag ? 304 : 0,
      bottom = strip ? 304 : flag ? 512 : 192;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      uv.setXY(
        i,
        (2 + u * (flag ? 308 : 1020)) / 1024,
        1 - (bottom - 2 - v * (bottom - top - 4)) / 512,
      );
      if (strip) continue;
      const tension = flag ? u : Math.sin(Math.PI * u);
      position.setY(i, position.getY(i) - tension * (flag ? 0.28 : 0.075));
      position.setZ(
        i,
        tension *
          (flag ? 0.28 : 0.046) *
          Math.sin((flag ? 10 : 47) * u + v * 1.6 + x),
      );
    }
    g.computeVertexNormals();
    g.rotateZ(rz);
    g.rotateX(rx);
    g.rotateY(ry);
    g.translate(x, y, z);
    prints.push(g);
  }
  for (const side of [-1, 1]) {
    const x = side * 6.75;
    frame.part(graphite, x, 0.27, 0, 1.54, 0.54, 1.94);
    frame.part(0xffcf00, x, 0.54, 0, 1.48, 0.14, 1.86);
    for (const offset of [-0.52, 0.52]) {
      for (const z of [-0.68, 0.68])
        frame.part(silver, x + offset, 3.6, z, 0.13, 6.7, 0.13);
      for (let i = 0; i < 6; i++)
        frame.part(
          silver,
          x + offset,
          1 + i,
          0,
          0.09,
          1.7,
          0.09,
          i % 2 ? 0.94 : -0.94,
        );
    }
    for (const z of [-0.68, 0.68]) {
      for (let i = 0; i < 6; i++)
        frame.part(
          silver,
          x,
          1 + i,
          z,
          0.09,
          1.45,
          0.09,
          0,
          0,
          i % 2 ? 0.81 : -0.81,
        );
      if (side === 1) {
        for (const y of [4.03, 6.37, 6.97])
          frame.part(silver, 0, y, z, 14.62, 0.12, 0.12);
        for (let i = 0; i < 18; i++)
          frame.part(
            silver,
            (i - 8.5) * 0.8,
            6.67,
            z,
            0.085,
            1,
            0.085,
            0,
            0,
            i % 2 ? 0.93 : -0.93,
          );
      }
      const yaw = z < 0 ? Math.PI : 0;
      fabric("strip", 3.42, 1.14, x, 2.33, z * 1.14, 0, yaw, Math.PI / 2);
      if (side === 1)
        fabric("header", 14.5, 2.35, 0, 5.26, z * 1.53, -0.23, yaw);
    }
    frame.part(silver, x, 7.86, 0, 0.09, 2.58, 0.09);
    fabric(
      "flag",
      2.22,
      1.49,
      x + side * 1.11,
      8.34,
      0,
      0,
      side < 0 ? Math.PI : 0,
    );
    for (const dx of [1.75, 4.88]) {
      const px = dx * side;
      frame.part(silver, px, 7.56, 0, 0.98, 0.055, 1.22);
      frame.part(graphite, px, 7.27, 0, 1.04, 0.56, 1.28);
      for (const face of [-1, 1]) {
        frame.part(graphite, px, 7.2, face * 0.71, 1.09, 0.6, 0.36, face * 0.4);
        for (const offset of [-0.29, 0, 0.29])
          leds.part(
            0xfff6df,
            px + offset,
            7.13,
            face * 0.92,
            0.235,
            0.39,
            0.08,
            face * 0.4,
          );
      }
    }
  }
  fabric("strip", 14.48, 1.42, 0, 6.45, 0, -Math.PI / 2);
  const rig = frame.mesh("finish-truss");
  rig.material.metalness = 0.38;
  rig.material.roughness = 0.37;
  rig.material.side = T.FrontSide;
  const lamps = leds.mesh("finish-leds");
  lamps.material.emissive.setHex(0xffefcb);
  lamps.material.emissiveIntensity = night ? 2 : 0.7;
  lamps.castShadow = false;
  const map = printSheet();
  const cloth = new T.Mesh(
    mergeGeometries(prints),
    new T.MeshStandardMaterial({
      map,
      roughness: 0.93,
      side: T.DoubleSide,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: night ? 0.74 : 0.25,
    }),
  );
  // The two pennants occupy the top of the mesh. Pin the inner edge
  // to each pole and run the ripple outwards, with a stagger per side.
  const wind = { value: 0 };
  gate.userData.finishWind = wind;
  cloth.material.onBeforeCompile = (shader) => {
    shader.uniforms.finishWind = wind;
    shader.vertexShader =
      "uniform float finishWind;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      if(position.y>6.5){
        float freeEdge=clamp((abs(position.x)-6.75)/2.22,0.,1.);
        float wave=finishWind*5.6-freeEdge*6.+position.y*1.4+sign(position.x);
        transformed.z+=freeEdge*(.27*sin(wave)+.08*sin(1.83*wave));
        transformed.y+=freeEdge*.095*cos(wave);
      }`,
      );
  };
  cloth.name = "finish-fabric";
  cloth.castShadow = true;
  cloth.receiveShadow = true;
  for (const g of prints) g.dispose();
  gate.add(rig, lamps, cloth);
  // Soft overlapping pools on the timing mat without dynamic lights.
  if (night) {
    const glow = new T.Mesh(
      new T.PlaneGeometry(15, 10),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader:
          "varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: `varying vec2 v;
        void main(){
          vec2 d=vec2(abs(v.x)-3.15,v.y)/vec2(4.25,5.);
          gl_FragColor=vec4(1.,.88,.67,.14*(1.-smoothstep(.12,1.,dot(d,d))));
        }`,
      }),
    );
    glow.name = "finish-light-pools";
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.125;
    glow.renderOrder = 4;
    gate.add(glow);
  }
}
