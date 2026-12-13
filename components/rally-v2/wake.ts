import * as T from "three";
import type { RallyWorld } from "../rally/world";

// Two contacts share a single draw. Quads face the current camera in the vertex shader.
export class WheelWake {
  readonly mesh: T.InstancedMesh;
  private cursor = 0;
  private clock = 0;
  private temp = new T.Object3D();
  private opacity = new T.InstancedBufferAttribute(new Float32Array(96), 1);
  private particles = Array.from({ length: 96 }, () => ({
    p: new T.Vector3(),
    age: 5,
    side: 1,
    v: new T.Vector3(),
    force: 0,
  }));
  constructor(w: RallyWorld) {
    const { stage, weather } = w.selection;
    const geometry = new T.PlaneGeometry(1, 1);
    geometry.setAttribute("strength", this.opacity);
    const color =
      weather === "rain"
        ? 0xcad7e4
        : stage === "alpine"
          ? 0xf2fbff
          : stage === "desert"
            ? 0xda884c
            : 0xaa8d66;
    const mat = new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color(color) } },
      vertexShader: `
        attribute float strength;
        varying float fade;
        varying vec2 point;
        void main(){
          vec4 origin=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          origin.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
          gl_Position=projectionMatrix*origin;
          point=uv*2.-1.;
          fade=strength;
        }`,
      fragmentShader: `
        varying float fade;
        varying vec2 point;
        uniform vec3 tint;
        void main(){
          float d=length(point)+.076*sin(point.x*12.)*sin(point.y*13.);
          d+=.045*sin(point.x*23.+point.y*9.)*cos(point.x*11.-point.y*22.);
          gl_FragColor=vec4(tint,fade*(1.-smoothstep(.0,1.,d)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new T.InstancedMesh(geometry, mat, 96);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  update(w: RallyWorld, dt: number, slip: number, wet: boolean) {
    if (!dt) return;
    const speed = w.velocity.length(),
      x = Math.cos(w.angle),
      z = -Math.sin(w.angle);
    const spray = wet || w.selection.weather === "rain";
    const dust = w.selection.stage !== "mountain" || slip > 2.2;
    const moving = w.mode === "race" && speed > 3 && (dust || spray);
    if (w.mode !== "race" && w.mode !== "celebrating") {
      this.mesh.visible = false;
      for (const f of this.particles) f.age = 5;
      return;
    }
    this.mesh.visible = true;
    this.clock += dt;
    const limit = w.miniature.low ? 36 : 96;
    this.mesh.count = limit;
    const interval = w.miniature.low ? 0.087 : 0.051;
    if (moving && this.clock >= interval) {
      this.clock %= interval;
      for (const side of [-1, 1]) {
        const f = this.particles[this.cursor++ % limit];
        f.side = side;
        f.age = 0;
        f.p.copy(w.vehicle.position);
        f.p.x += z * 1.57 + x * side;
        f.p.z += -x * 1.57 + z * side;
        f.p.y += 0.2;
        const kick = side * (0.78 + Math.random() * 0.7);
        f.v.set(x * kick + 0.4, 0.57 + Math.random() * 0.65, z * kick);
        f.force =
          Math.min(1, speed / 16) *
          Math.min(0.95, 0.62 + slip * 0.07) *
          (wet ? 1 : 0.79);
      }
    }
    for (let i = 0; i < limit; i++) {
      const f = this.particles[i];
      f.age += dt;
      const progress = f.age / (spray ? 1.1 : 2.38);
      if (progress >= 1) {
        this.opacity.setX(i, 0);
        continue;
      }
      f.p.addScaledVector(f.v, dt);
      this.temp.position.copy(f.p);
      const scale = 0.92 + progress * (spray ? 4.15 : 7.25);
      this.temp.scale.set(scale, scale * 0.8, 1);
      this.temp.updateMatrix();
      this.mesh.setMatrixAt(i, this.temp.matrix);
      this.opacity.setX(i, f.force * (1 - progress) ** 1.5);
    }
    this.opacity.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
