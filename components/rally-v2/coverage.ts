import * as T from "three";
import { Model } from "./park";

// Television crew. One static airframe and a single rotor batch, no extra
// camera, lights or shadow-map pass. The flight path is tied to stage time.
export function coverage() {
  const m = new Model(),
    hull = 0xf1eee5,
    blue = 0x10283b,
    red = 0xdc401d;
  const oval = new T.SphereGeometry(0.5, 12, 8);
  m.part(hull, 0, 0, 0, 1.75, 1.55, 3.65, 0, 0, 0, oval);
  m.part(blue, 0, 0.07, 0.89, 1.72, 1.3, 2.12, 0, 0, 0, oval);
  m.part(red, 0, 0.59, -0.45, 1.24, 0.64, 2.4, 0, 0, 0, oval);
  m.part(blue, 0, 0.94, 0, 0.16, 0.67, 0.16);
  m.part(red, 0, 0.14, -2.89, 0.29, 0.29, 4.1, 0.09);
  m.part(hull, 0, 0.93, -4.79, 0.12, 1.55, 0.49, -0.29);
  m.part(red, 0, 1.58, -4.98, 0.16, 0.23, 0.52);
  m.part(blue, 0, 0.45, -4.21, 1.68, 0.065, 0.38);
  m.part(blue, 0, -0.64, 1.27, 0.49, 0.5, 0.5, 0, 0, 0, oval);
  for (const side of [-1, 1]) {
    m.part(blue, side * 0.72, -0.99, 0.04, 0.085, 0.085, 3.05);
    for (const z of [-0.72, 0.84])
      m.part(blue, side * 0.61, -0.72, z, 0.07, 0.66, 0.07, 0, 0, side * 0.4);
    m.part(blue, side * 0.786, 0.15, -0.17, 0.16, 0.67, 0.79, 0, 0, 0, oval);
    m.part(red, side * 0.74, -0.27, 0.06, 0.11, 0.15, 1.44);
  }
  oval.dispose();
  const body = m.mesh("broadcast-helicopter");
  const rotor = new Model();
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    rotor.part(
      blue,
      2.18 * Math.sin(a),
      0,
      2.18 * Math.cos(a),
      0.19,
      0.035,
      4.36,
      0,
      a,
    );
    rotor.part(
      hull,
      4.28 * Math.sin(a),
      0,
      4.28 * Math.cos(a),
      0.21,
      0.04,
      0.16,
      0,
      a,
    );
  }
  const blades = rotor.mesh("rotor");
  blades.material.transparent = true;
  blades.material.opacity = 0.41;
  blades.material.depthWrite = false;
  blades.position.y = 1.27;
  body.add(blades);
  body.castShadow = blades.castShadow = false;
  body.visible = false;
  const side = new T.Vector3(),
    up = new T.Vector3();
  return {
    body,
    update(camera: T.Camera, p: T.Vector3, t: number, show: boolean) {
      const phase = (t - 5) / 9;
      body.visible = show && phase > 0 && phase < 1;
      if (!body.visible) return;
      side.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const view = camera as T.OrthographicCamera;
      const span = (view.right - view.left) / view.zoom;
      const height = (view.top - view.bottom) / view.zoom;
      const lift = 11 + Math.sin(phase * 6) * 1.3;
      body.position.copy(p).addScaledVector(side, (phase - 0.5) * (span + 14));
      body.position.y += lift;
      const push =
        (height * 0.31 - lift * up.y) / Math.max(0.15, 1 - up.y * up.y);
      body.position.x += up.x * push;
      body.position.z += up.z * push;
      body.rotation.set(
        0.09,
        Math.atan2(side.x, side.z),
        -0.18 * Math.sin(phase * 6),
        "YXZ",
      );
      blades.rotation.y = t * 16;
    },
  };
}
