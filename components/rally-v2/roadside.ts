import * as T from "three";
import type { StageSelection } from "../rally-core/stages";
import { Model } from "./park";

// One shared prototype per stage. The local +Z face looks toward the road.
const pole = new T.CylinderGeometry(0.5, 0.5, 1, 8);
const endGrain = new T.CircleGeometry(0.5, 8);
const lantern = new T.SphereGeometry(0.5, 8, 5);
const bark = 0x634431,
  iron = 0x303744,
  cream = 0xffedce;
export function roadside(s: StageSelection) {
  const m = new Model();
  if (s.region === "japan") {
    // Lacquered cedar frame, ribbed paper lanterns and a blue route shield.
    for (const side of [-1, 1]) {
      const x = side * 1.24;
      m.part(0x514845, x, 0.06, 0, 0.47, 0.8, 0.46);
      m.part(0x9e301c, x, 1.6, 0, 0.2, 2.8, 0.2);
      m.part(iron, x, 2.94, 0, 0.28, 0.14, 0.28);
      m.part(
        0xff733a,
        x * 0.78,
        2.03,
        0.24,
        0.62,
        0.95,
        0.62,
        0,
        0,
        0,
        lantern,
      );
      for (const y of [1.55, 2.51])
        m.part(iron, x * 0.78, y, 0.24, 0.34, 0.12, 0.34);
      for (const y of [1.87, 2.19])
        m.part(0xbe3321, x * 0.78, y, 0.24, 0.6, 0.035, 0.6, 0, 0, 0, pole);
    }
    // Upturned gate eaves and hanging paper streamers.
    for (const side of [-1, 1]) {
      m.part(iron, side * 1.97, 2.87, 0, .62, .14, .65, 0, 0, .28 * side);
      m.part(0xc39756, side * .8, 2.38, .26, .62, .065, .06, 0, 0, .14 * side);
      for (const x of [.67, .87]) {
        m.part(cream, x*side, 2.21, .28, .1, .29, .03, 0, 0, -.37);
        m.part(cream, x*side-.04, 2.02, .28, .09, .17, .03, 0, 0, .54);
      }
    }
    m.part(0xb44421, 0, 2.63, 0, 3.56, 0.18, 0.45);
    m.part(iron, 0, 2.79, 0, 3.78, 0.14, 0.66);
    m.part(cream, 0, 2, 0.05, 1.13, 1, 0.14);
    m.part(0x14599d, 0, 2, 0.14, 1.01, 0.88, 0.08);
    for (const side of [-1, 1])
      m.part(cream, side * 0.17, 2, 0.21, 0.12, 0.58, 0.05, 0, 0, side * 0.62);
  } else if (s.region === "scotland") {
    // Weathered stile over the wall, with a slanted brace and steps.
    for (const x of [-.55,.55]) {
      m.part(bark,x,1,.54,.13,2.12,.14);
      m.part(0x908069,x,1.95,.54,.18,.11,.2);
    }
    for(let i=0;i<3;i++) m.part(0x997449,0,.36+i*.45,.92-i*.19,1.34,.12,.38);
    m.part(0x796348,0,1.72,.54,1.44,.11,.11);
    // Staggered fieldstone courses and upright mossy coping stones.
    m.part(0x42413c, 0, 0.1, 0, 3.92, 1.52, 0.58);
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 5 + row; k++) {
        const width = 4 / (5 + row),
          a = Math.sin(k * 23 + row * 5);
        m.part(
          [0x847f70, 0x696858, 0xa09682, 0x606458][(k + row) % 4],
          -2 + width * (k + 0.5),
          0.16 + row * 0.34 + a * 0.034,
          0,
          width - 0.024,
          0.328,
          0.84 - row * 0.07,
          0.055 * a,
          0.08 * a,
          0.05 * a,
        );
      }
    for (let k = 0; k < 9; k++)
      m.part(
        k % 3 ? 0x848573 : 0x686e40,
        -1.8 + 0.45 * k,
        1.23,
        0,
        0.41,
        0.53 + 0.09 * Math.sin(k),
        0.56,
        0.12,
        0,
        0.1 * Math.cos(k),
      );
  } else if (s.stage === "mountain") {
    // Ochre plaster, terracotta tiles, louvred shutters and striped awning.
    // A stepped stone footing follows the downhill face of the terrace.
    m.part(0x63574d, 0, -2.42, 0, 4.52, 6, 3.5);
    m.part(0x867767, 0, -0.42, 0, 4.64, 1.82, 3.62);
    m.part(0xac9880, 0, 0.26, 0, 4.76, 0.18, 3.76);
    for (let course = 0; course < 3; course++)
      m.part(0x594f46, 0, -1.36 - course * 0.65, 0, 4.56, 0.09, 3.55);
    m.part(0xf2c187, 0, 2.14, 0, 4.4, 3.48, 3.38);
    for (const side of [-1, 1]) {
      m.part(0xb95432, 0, 4.22, side * 0.93, 4.96, 0.24, 2.17, side * 0.43);
      for (let k = -4; k <= 4; k++)
        m.part(
          0xd47a4a,
          k * 0.52,
          4.34,
          side * 0.93,
          0.075,
          0.052,
          2.16,
          side * 0.43,
        );
      for (const x of [-1.12, 1.12]) {
        m.part(0x2c3842, x, 2.87, side * 1.7, 0.74, 1.16, 0.12);
        for (const d of [-1, 1])
          m.part(0x38706c, x + d * 0.58, 2.87, side * 1.74, 0.36, 1.16, 0.13);
        m.part(cream, x, 2.24, side * 1.77, 1.04, 0.11, 0.28);
      }
    }
    // A tiny iron balcony above the shop and a shadow below the eaves.
    m.part(iron,1.12,2.37,1.99,1.14,.06,.08);
    for(const x of [.6,1.64]) m.part(iron,x,2.28,1.99,.055,.24,.055);
    m.part(0x7c412b,0,3.73,1.74,4.56,.13,.14);
    m.part(0x6d4029, -1.25, 1.1, 1.72, 1.02, 2.2, 0.11);
    m.part(0x304044, 0.78, 1.05, 1.72, 1.97, 1.7, 0.11);
    for (let i = 0; i < 7; i++)
      m.part(
        i % 2 ? cream : 0x9a402c,
        -0.42 + i * 0.39,
        1.96,
        2.17,
        0.39,
        0.1,
        1.13,
        0.32,
      );
    m.part(0xecc496, 1.36, 4.62, -0.43, 0.46, 1.63, 0.5);
    m.part(0x753425, 1.36, 5.48, -0.43, 0.67, 0.16, 0.71);
  } else if (s.stage === "alpine") {
    // Red timber warming shelter with white corner boards and snow cap.
    m.part(0x932f29, 0, 0.91, 0, 3.42, 2.67, 2.04);
    for (const side of [-1, 1]) {
      m.part(0xf1f7ff, 0, 2.55, 0.65 * side, 4.04, 0.32, 1.58, side * 0.44);
      for (const x of [-1.63, 1.63])
        m.part(cream, x, 1, side, 0.14, 2.52, 0.15);
      m.part(iron, 0, 1.22, side * 1.04, 2.17, 1.68, 0.1);
      m.part(bark, 0, 0.52, side * 1.23, 2.4, 0.22, 0.66);
    }
    // Snow poles and flue with an overhanging cap.
    m.part(iron,-1.1,2.94,.33,.22,1.62,.22,0,0,0,pole);
    m.part(iron,-1.1,3.76,.33,.45,.09,.45);
    for(const x of [-1.91,1.91]){
      m.part(0xeb462a,x,.95,1.32,.09,2.26,.09);
      for(const y of [1.48,1.82])m.part(cream,x,y,1.32,.1,.16,.1);
    }
    for (const x of [1.11, 1.38])
      m.part(0xffb021, x, 0.97, 1.47, 0.14, 2.28, 0.09, -0.16, 0, -0.24);
  } else if (s.stage === "forest") {
    // Stakes and timber bands secure the stack.
    for (const side of [-1,1]) {
      m.part(0x725740,side*1.8,.67,.75,.15,1.85,.15,0,0,-.09*side);
      m.part(0xef7337,side*1.8,.92,.72,.12,1.68,.1,0,0,.4*side);
      m.part(0xef7337,0,1.53,.72*side,2.36,.06,.12);
    }
    // Fresh-cut birch and pine stacks, ends facing the course.
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 6 - row; i++) {
        const x = (i - (5 - row) / 2) * 0.58,
          y = 0.24 + 0.49 * row;
        const length = 3 + 0.27 * Math.sin(13 * i + row);
        m.part(
          i % 3 ? bark : 0xbaa790,
          x,
          y,
          0,
          0.58,
          length,
          0.58,
          Math.PI / 2,
          0,
          0,
          pole,
        );
        m.part(
          0xe1b474,
          x,
          y,
          length * 0.5 + 0.015,
          0.46,
          0.46,
          1,
          0,
          0,
          0,
          endGrain,
        );
      }
  } else if (s.region === "namibia") {
    // Solar panel and raised rack above the reed shade.
    m.part(iron,.5,2.97,0,2.04,.13,1.57,.28);
    for(const x of [-.2,.5,1.2])m.part(0x244669,x,3.04,.025,.63,.04,1.52,.28);
    for(const x of [-.38,1.38])m.part(bark,x,2.89,-.62,.14,.54,.14);
    // A timber shade stop with reed roof, windbreak and water drums.
    for (const x of [-1.64, 1.64])
      for (const z of [-1, 1]) m.part(bark, x, 1, z, 0.17, 3.42, 0.17);
    for (let i = 0; i < 16; i++)
      m.part(
        i % 3 ? 0xbd8d50 : 0xd6a563,
        -2.1 + i * 0.28,
        2.68,
        0,
        0.27,
        0.16,
        2.97,
        0.075,
      );
    for (let i = 0; i < 4; i++)
      m.part(bark, 0, 0.37 + i * 0.36, -1, 3.34, 0.28, 0.12);
    for (const x of [-1.14, -0.38]) {
      m.part(0x427979, x, 0.5, 0.46, 0.72, 1.12, 0.72, 0, 0, 0, pole);
      for (const y of [0.23, 0.84])
        m.part(iron, x, y, 0.46, 0.75, 0.08, 0.75, 0, 0, 0, pole);
    }
  } else {
    // Trail blaze and split-rail fence.
    for(const x of [-2.48,-1.15]) {
      m.part(0x775237,x,.54,-.26,.19,1.47,.19);
      m.part(0xf48a31,x,1.12,-.26,.2,.18,.2);
    }
    for(const y of [.42,.88])m.part(0xbb865a,-1.82,y,-.4,1.78,.14,.14,0,.025,.04);
    // Timber trailhead board and a sandstone cairn.
    for (const x of [-1.15, 1.15]) m.part(bark, x, 0.86, 0, 0.23, 2.95, 0.23);
    m.part(0x5b3726, 0, 1.66, 0, 2.96, 1.46, 0.19);
    m.part(0x301f19, 0, 2.46, 0, 3.26, 0.18, 0.61);
    for (const side of [-1, 1])
      m.part(
        cream,
        side * 0.39,
        1.68,
        0.13,
        1.02,
        0.15,
        0.08,
        0,
        0,
        -side * 0.63,
      );
    for (let i = 0; i < 4; i++)
      m.part(
        i % 2 ? 0xba603b : 0xe0975e,
        2,
        0.08 + i * 0.3,
        0.12,
        1.2 - i * 0.23,
        0.34,
        1 - i * 0.18,
        0.05,
        i * 0.7,
        0.07,
      );
  }
  const mesh = m.mesh("roadside");
  mesh.material.dispose();
  return mesh.geometry;
}

// Model faces the approach. Axis +X is the driver's right in this frame.
export function chevrons(){
 const m=new Model();
 for(const x of [-.75,.75])m.part(iron,x,.7,0,.085,1.8,.085);
 m.part(0xffda21,0,1.48,0,2.26,1.01,.105);
 for(const x of [-.52,.34])for(const side of [-1,1])
   m.part(0x16171a,x,1.48+side*.19,.067,.595,.18,.03,0,0,-side*.75);
 const mesh=m.mesh("bend");
 mesh.material.dispose();
 return mesh.geometry;
}
