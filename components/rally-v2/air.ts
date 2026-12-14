import * as T from "three";
import type { RallyWorld } from "../rally/world";
import type { Field } from "./landscape";

// One transparent batch for drifting mist, woodsmoke and short exhaust puffs.
// Full-screen fog would cover the vehicle and the next gate.
export class Air {
  private readonly strength = new T.InstancedBufferAttribute(
    new Float32Array(80),
    1,
  );
  private readonly transform = new T.Matrix4();
  private readonly color = new T.Color();
  private readonly pipe = new T.Vector3();
  private time = 0;
  private gear = 0;
  private puff = 0;
  private count = 0;
  readonly mesh: T.InstancedMesh;
  constructor() {
    const plane = new T.PlaneGeometry(1, 1);
    plane.setAttribute("density", this.strength);
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute float density;
      varying vec4 tint;
      varying vec2 point;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=vec2(instanceMatrix[0].x,instanceMatrix[1].y)*position.xy;
        gl_Position=projectionMatrix*center;
        point=uv*2.-1.;
        tint=vec4(instanceColor,density);
      }`,
      fragmentShader: `
      varying vec4 tint;
      varying vec2 point;
      void main(){
        float grain=sin(point.x*9.+sin(13.*point.y))*.055+sin(point.y*17.+point.x*14.)*.038;
        float alpha=1.-smoothstep(0.,1.,length(point)+grain);
        gl_FragColor=vec4(tint.rgb,tint.a*alpha*alpha);
        #include <colorspace_fragment>
      }`,
    });
    this.mesh = new T.InstancedMesh(plane, mat, 80);
    this.mesh.setColorAt(0, this.color);
    this.mesh.name = "seasonal-air";
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.count = 0;
  }
  private add(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    color: number,
    alpha: number,
  ) {
    if (this.count >= 80) return;
    this.transform.makeScale(width, height, 1).setPosition(x, y, z);
    this.mesh.setMatrixAt(this.count, this.transform);
    this.mesh.setColorAt(this.count, this.color.setHex(color));
    this.strength.setX(this.count++, alpha);
  }
  update(w: RallyWorld, field: Field | undefined, dt: number) {
    this.time += dt;
    const p = w.vehicle.position,
      t = this.time,
      night = w.selection.timeOfDay === "night",
      snow = w.selection.stage === "alpine" || w.selection.weather === "snow";
    this.count = 0;
    if (!w.miniature.low) {
      for (const stack of field?.chimneys ?? []) {
        if (stack.distanceToSquared(p) > 46 * 46) continue;
        for (let i = 0; i < 5; i++) {
          const q = (t * 0.26 + i * 0.2 + Math.abs(stack.x)) % 1;
          this.add(
            stack.x + q * q * 3,
            stack.y + q * 4.2,
            stack.z + Math.sin(q * 4 + t) * 0.32 * q,
            1.1 + q * 4,
            1.1 + q * 3,
            night ? 0xbab7b0 : 0xe4dfcf,
            (1 - q) * 0.39,
          );
        }
      }
      const mist =
        w.selection.weather === "fog" || w.selection.weather === "rain" || snow;
      for (let i = 0; i < 9; i++) {
        const x = ((t * 0.98 + i * 41.73 - p.x + 485) % 86) - 43,
          z = ((i * 17.23 - p.z + 485) % 86) - 43;
        const distance = Math.hypot(x, z);
        const a =
          T.MathUtils.smoothstep(distance, 9, 22) *
          (1 - T.MathUtils.smoothstep(distance, 33, 43));
        this.add(
          x + p.x,
          3 + (i % 4),
          z + p.z,
          24 + (i % 3) * 4,
          5 + (i % 5),
          night ? 0x536589 : mist ? 0xe2e9ea : 0xffbc77,
          a * (mist ? 0.24 : 0.1),
        );
      }
    }
    const gear = Math.min(3, Math.floor(w.velocity.length() / 7));
    if (
      w.mode === "race" &&
      gear > this.gear &&
      w.selected < 8 &&
      w.selected !== 5
    ) {
      this.puff = 0.38;
      this.pipe
        .set(-0.74, 0.4, -2.24)
        .applyQuaternion(w.vehicle.quaternion)
        .add(p);
    }
    this.gear = gear;
    if (w.mode !== "race" && w.mode !== "paused") this.puff = 0;
    this.puff = Math.max(0, this.puff - dt);
    if (this.puff > 0) {
      const a = this.puff / 0.38;
      this.add(
        this.pipe.x,
        this.pipe.y + (1 - a) * 0.46,
        this.pipe.z,
        1.6 - a,
        1.5 - a,
        a > 0.83 ? 0xffb46a : 0xd6d7d1,
        0.66 * a,
      );
    }
    this.mesh.count = this.count;
    if (this.count) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
      this.strength.needsUpdate = true;
    }
  }
}
