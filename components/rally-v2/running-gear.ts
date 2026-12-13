import * as T from "three";
import type { RallyWorld } from "../rally/world";

// Calculate the moving parts once, before steering, body roll or garage orbit.
// Older imports have a reversed, non-uniformly scaled parent.
function bindWheel(model: T.Group, pivot: T.Object3D) {
  const relative = new T.Matrix4()
    .copy(model.matrixWorld)
    .invert()
    .multiply(pivot.matrixWorld);
  const centre = new T.Vector3().setFromMatrixPosition(relative);
  const e = relative.elements;
  const spin = new T.Group();
  spin.name = "rolling-assembly";
  spin.add(...pivot.children.slice());
  pivot.add(spin);
  const scaleY = Math.abs(e[5]);
  return {
    pivot,
    spin,
    x: centre.x,
    z: centre.z,
    sign: Math.sign(e[0]),
    scaleY,
    rest: pivot.position.y,
    base: pivot.quaternion.clone(),
    front: centre.z > 0,
    radius: centre.y,
    blur: { value: 0 },
  };
}
type Wheel = ReturnType<typeof bindWheel>;

// Use the existing disc draw for an alloy face. Blend the narrow spokes into
// their angular average at speed, keeping a solid centre and polished lip.
function face(w: Wheel, gold: boolean) {
  const radius = gold ? 0.385 : 0.35;
  const mat = new T.MeshStandardMaterial({
    color: gold ? 0xffc34e : 0xd8e2ec,
    metalness: 0.46,
    roughness: 0.32,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.spinBlur = w.blur;
    shader.vertexShader =
      "varying vec2 rim;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n rim = uv*2.-1.;",
      );
    shader.fragmentShader =
      "varying vec2 rim; uniform float spinBlur;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      float r=length(rim);
      float a=atan(rim.y,rim.x+.00001);
      float spokes=smoothstep(.16,.6,cos(7.*a+1.3*r));
      float mark=smoothstep(.91,.97,cos(a))*smoothstep(.28,.62,r);
      float metal=mix(.065+spokes*(.88+.22*cos(a)),.52,spinBlur);
      metal=mix(metal,1.65,mark*(1.-spinBlur));
      metal=mix(metal,1.,max(1.-smoothstep(.24,.3,r),smoothstep(.83,.91,r)));
      diffuseColor.rgb*=metal;
    `,
      );
  };
  const disc = new T.Mesh(new T.CircleGeometry(radius, 24), mat);
  const side = Math.sign(w.pivot.position.x);
  disc.rotation.y = (side * Math.PI) / 2;
  disc.position.x = side * (gold ? 0.296 : 0.287);
  w.spin.add(disc);
}

export class RunningGear {
  readonly body = new T.Group();
  readonly wheels: Wheel[];
  private readonly fittings: T.Object3D[] = [];
  private vx = 0;
  private vz = 0;
  private angle = 0;
  private valid = false;
  private steer = 0;
  private roll = 0;
  private pitch = 0;
  private heave = 0;
  constructor(
    readonly model: T.Group,
    pivots: T.Object3D[],
    gold: boolean,
  ) {
    model.updateWorldMatrix(true, true);
    this.wheels = pivots.map((p) => bindWheel(model, p));
    this.body.name = "sprung-body";
    this.body.add(...model.children.slice());
    model.add(this.body);

    model.traverse((o) => {
      if (o.name.startsWith("garage_detail")) this.fittings.push(o);
    });
    if (this.fittings.length) return;
    const geo = new T.BoxGeometry(0.31, 0.037, 0.052);
    const mat = new T.MeshStandardMaterial({ color: 0x191c1d, roughness: 0.9 });
    const dummy = new T.Object3D();
    for (const w of this.wheels) {
      face(w, gold);
      const tread = new T.InstancedMesh(geo, mat, 38);
      for (let i = 0; i < tread.count; i++) {
        const a = (i * Math.PI * 2) / tread.count;
        const radius = w.radius / w.scaleY - 0.009;
        dummy.position.set(0, Math.cos(a) * radius, Math.sin(a) * radius);
        dummy.rotation.x = a;
        dummy.updateMatrix();
        tread.setMatrixAt(i, dummy.matrix);
      }
      w.spin.add(tread);
    }
  }

  reset() {
    this.valid = false;
    this.steer = this.roll = this.pitch = this.heave = 0;
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = 0;
    for (const w of this.wheels) {
      w.pivot.position.y = w.rest;
      w.pivot.quaternion.copy(w.base);
      w.blur.value = 0;
    }
  }

  update(
    world: RallyWorld,
    dt: number,
    steer: number,
    hand: boolean,
    airborne: boolean,
    shoulder: boolean,
  ) {
    if (dt <= 0 || this.model !== world.vehicle) return;
    for (const detail of this.fittings)
      detail.visible = world.mode === "garage";
    if (world.mode !== "race") {
      if (this.valid) this.reset();
      return;
    }
    const { angle, velocity: v } = world;
    const s = Math.sin(angle),
      c = Math.cos(angle);
    const speed = v.x * s + v.z * c;
    const yaw = this.valid
      ? Math.atan2(Math.sin(angle - this.angle), Math.cos(angle - this.angle)) /
        dt
      : 0;
    const dx = (v.x - this.vx) / dt,
      dz = (v.z - this.vz) / dt;
    const enabled = !world.atmosphere.reduced && !airborne;
    const load = this.valid && enabled;
    const lateral = load
      ? T.MathUtils.clamp((dx * c - dz * s) * 0.0036, -0.094, 0.094)
      : 0;
    const pitch = load
      ? T.MathUtils.clamp(-(dx * s + dz * c) * 0.0037, -0.057, 0.078)
      : 0;
    this.angle = angle;
    this.vx = v.x;
    this.vz = v.z;
    this.valid = true;
    const damp = T.MathUtils.damp;
    this.roll = damp(this.roll, lateral, 10, dt);
    this.pitch = damp(this.pitch, pitch, 11, dt);
    this.steer = damp(this.steer, -steer * 0.37, 19, dt);
    this.body.rotation.set(this.pitch, 0, this.roll);
    const p = world.vehicle.position;
    const rough = enabled
      ? Math.min(1, Math.abs(speed) / 7) *
        (shoulder
          ? 0.067
          : world.selection.stage === "mountain"
            ? 0.008
            : 0.036)
      : 0;
    let lift = 0;
    for (const w of this.wheels) {
      const steering = w.front ? this.steer : 0;
      w.pivot.quaternion.copy(w.base);
      if (w.front) w.pivot.rotateY(steering);
      const forward = speed - yaw * w.x;
      const travel =
        hand && !w.front && !airborne
          ? 0
          : forward * Math.cos(steering) +
            (v.x * c - v.z * s + yaw * w.z) * Math.sin(steering);
      const omega = travel / w.radius;
      w.spin.rotation.x =
        (w.spin.rotation.x + w.sign * omega * dt) % (Math.PI * 2);
      w.blur.value = T.MathUtils.smoothstep(Math.abs(omega), 9, 35);

      // A fixed surface in world coordinates lets both axles hit the same rut.
      const x = p.x + c * w.x + s * w.z,
        z = p.z - s * w.x + c * w.z;
      const bump =
        rough *
        (0.6 * Math.sin(2.21 * x + 1.84 * z) +
          0.4 * Math.sin(3.26 * z - 1.71 * x));
      lift += bump;
      w.pivot.position.y =
        w.rest +
        (bump + this.pitch * w.z - this.roll * w.x - this.heave) / w.scaleY;
    }
    this.heave = damp(this.heave, lift * 0.25, 14, dt);
    this.body.position.y =
      this.heave +
      (world.atmosphere.reduced ? 0 : (world.crest?.compression ?? 0));
  }
}
