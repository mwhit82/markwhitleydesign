import { character } from "./driving";
import * as T from "three";
import type { RallyWorld } from "./world";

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
    travel: 0,
    base: pivot.quaternion.clone(),
    front: centre.z > 0,
    radius: centre.y,
    blur: { value: 0 },
  };
}
type Wheel = ReturnType<typeof bindWheel>;

// Use the existing disc draw for an alloy face. Blend the narrow spokes into
// their angular average at speed, keeping a solid centre and polished lip.
function face(w: Wheel, gold: boolean, spokes = 0) {
  const radius = spokes ? 0.337 : gold ? 0.385 : 0.35;
  const mat = new T.MeshStandardMaterial({
    color: gold ? 0xffc34e : 0xd8e2ec,
    metalness: 0.46,
    roughness: 0.32,
  });
  mat.onBeforeCompile = (shader) => {
    if (!spokes) shader.uniforms.spinBlur = w.blur;
    shader.uniforms.spokeCount = { value: spokes || 7 };
    shader.uniforms.tyreBand = { value: spokes ? 1 : 0 };
    shader.vertexShader =
      (spokes ? "attribute float rimBlur; varying float spinBlur;\n" : "") +
      "varying vec2 rim;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n rim = uv*2.-1.;" +
          (spokes ? "spinBlur=rimBlur;" : ""),
      );
    shader.fragmentShader =
      (spokes ? "varying" : "uniform") +
      " float spinBlur; varying vec2 rim; uniform float spokeCount,tyreBand;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      float r=length(rim);
      float a=atan(rim.y,rim.x+.00001);
      float q=r*mix(1.,1.31,tyreBand);
      float spoke=smoothstep(.28,.75,cos(spokeCount*a-.35*q));
      // Average the tightly spaced spokes at speed. The broader highlights
      // and asymmetric paint marks still travel with the wheel angle.
      float metal=mix(.055+.92*spoke,.43,spinBlur);
      metal=mix(metal,1.25,max(1.-smoothstep(.23,.3,q),smoothstep(.85,.97,q)));
      float stripe=smoothstep(.79,.93,cos(a));
      diffuseColor.rgb*=metal*(.73+.63*stripe+.24*cos(2.*a));
      float stamp=smoothstep(.71,.89,cos(a))+.55*smoothstep(.92,.99,cos(a+2.96));
      vec3 tyre=vec3(.012+.77*stamp*smoothstep(.81,.88,r)*(1.-smoothstep(.934,.986,r)));
      diffuseColor.rgb=mix(diffuseColor.rgb,tyre,tyreBand*smoothstep(.75,.79,r));
    `,
      );
  };
  const disc = spokes
    ? new T.InstancedMesh(new T.CircleGeometry(radius, 24), mat, 4)
    : new T.Mesh(new T.CircleGeometry(radius, 24), mat);
  disc.name = "rolling-rim";
  if (!spokes) {
    setFaceTransform(w, disc, gold ? 0.296 : 0.287);
    w.spin.add(disc);
  }
  return disc;
}

function setFaceTransform(w: Wheel, disc: T.Object3D, offset: number) {
  const side = Math.sign(w.pivot.position.x);
  disc.rotation.y = (side * Math.PI) / 2;
  disc.position.x = side * offset;
}

export class RunningGear {
  readonly body = new T.Group();
  readonly wheels: Wheel[];
  private readonly fittings: T.Object3D[] = [];
  private readonly casters: T.Mesh[] = [];
  private inGarage?: boolean;
  private readonly rimOffsets: T.Matrix4[] = [];
  private rims?: T.InstancedMesh;
  private readonly rimMatrix = new T.Matrix4();
  private readonly rimBlur = new T.InstancedBufferAttribute(
    new Float32Array(4),
    1,
  );
  private garageTime = 0;
  private ghost?: T.Group | null;
  private ghostSpins: T.Object3D[] = [];
  private ghostPrevious = new T.Vector3();
  private ghostMoving = false;
  private replayVelocity = new T.Vector3();
  private playback = false;
  private touchdown = 1;
  private previousX = 0;
  private previousZ = 0;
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
      if (o instanceof T.Mesh && o.castShadow) this.casters.push(o);
      if (o.name.startsWith("garage_detail")) this.fittings.push(o);
    });
    if (this.fittings.length) {
      const index = Number(
        this.body.children
          .find((o) => /^vehicle_[0-7]$/.test(o.name))
          ?.name.slice(-1),
      );
      if (!Number.isInteger(index)) return;
      for (const w of this.wheels) {
        for (const part of w.spin.children) {
          if (
            part instanceof T.Mesh &&
            part.name.startsWith("wheel") &&
            part.material.name !== "tyre"
          )
            this.fittings.push(part);
        }
        const anchor = new T.Object3D();
        setFaceTransform(w, anchor, 0.126);
        anchor.updateMatrix();
        this.rimOffsets.push(anchor.matrix);
      }
      const rims = face(
        this.wheels[0],
        index === 0 || index === 7,
        [10, 10, 6, 16, 7, 8, 12, 8][index],
      ) as T.InstancedMesh;
      rims.geometry.setAttribute("rimBlur", this.rimBlur);
      rims.instanceMatrix.setUsage(T.DynamicDrawUsage);
      rims.frustumCulled = false;
      rims.visible = false;
      this.rims = rims;
      this.body.add(rims);
      this.syncRims();
      return;
    }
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

  // Four rim faces, one draw. Accumulate local transforms up to the
  // sprung body so the car's world transform is never applied twice.
  private syncRims() {
    if (!this.rims) return;
    for (let i = 0; i < this.rimOffsets.length; i++) {
      this.rimMatrix.copy(this.rimOffsets[i]);
      let node: T.Object3D | null = this.wheels[i].spin;
      while (node && node !== this.body) {
        node.updateMatrix();
        this.rimMatrix.premultiply(node.matrix);
        node = node.parent;
      }
      this.rims.setMatrixAt(i, this.rimMatrix);
      this.rimBlur.setX(i, this.wheels[i].blur.value);
    }
    this.rims.instanceMatrix.needsUpdate = true;
    this.rimBlur.needsUpdate = true;
  }
  warmRims() {
    const rims = this.rims;
    if (!rims) return () => {};
    const visible = rims.visible;
    rims.visible = true;
    return () => {
      rims.visible = visible;
    };
  }

  reset() {
    this.touchdown = 1;
    this.valid = false;
    this.steer = this.roll = this.pitch = this.heave = 0;
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = 0;
    for (const w of this.wheels) {
      w.travel = 0;
      w.pivot.position.y = w.rest;
      w.pivot.quaternion.copy(w.base);
      w.blur.value = 0;
    }
  }

  // A clone may have been captured at full garage steering lock. Its wheels
  // travel with the recorded pose, independently of the player's throttle.
  private updateGhost(ghost: T.Group | null) {
    if (this.ghost !== ghost) {
      this.ghost = ghost;
      this.ghostSpins.length = 0;
      this.ghostMoving = false;
      if (ghost) {
        ghost.traverse((o) => {
          if (o.name.startsWith("garage_detail") || o.name === "rolling-rim")
            o.visible = false;
        });
        for (const w of this.wheels) {
          const pivot = ghost.getObjectByName(w.pivot.name);
          const spin = pivot?.getObjectByName("rolling-assembly");
          if (pivot && spin) {
            pivot.quaternion.copy(w.base);
            pivot.position.y = w.rest;
            this.ghostSpins.push(spin);
          }
        }
      }
    }
    if (!ghost?.visible) {
      this.ghostMoving = false;
      return;
    }
    const p = ghost.position;
    if (this.ghostMoving && this.ghostSpins.length === this.wheels.length) {
      const angle = ghost.rotation.y;
      const travel =
        (p.x - this.ghostPrevious.x) * Math.sin(angle) +
        (p.z - this.ghostPrevious.z) * Math.cos(angle);
      for (const [i, spin] of this.ghostSpins.entries()) {
        const w = this.wheels[i];
        spin.rotation.x =
          (spin.rotation.x + (w.sign * travel) / w.radius) % (Math.PI * 2);
      }
    }
    this.ghostPrevious.copy(p);
    this.ghostMoving = true;
  }

  update(
    world: RallyWorld,
    dt: number,
    steer: number,
    hand: boolean,
    airborne: boolean,
    shoulder: boolean,
    heights?: Float64Array,
  ) {
    if (dt <= 0 || this.model !== world.vehicle) return;
    this.updateGhost(world.ghostCar);
    const garage = world.mode === "garage";
    if (garage !== this.inGarage) {
      this.inGarage = garage;
      // The low morning sun can project a second, conflicting silhouette
      // across the turntable. Only the axle contact shadow follows it here.
      for (const mesh of this.casters) mesh.castShadow = !garage;
      for (const detail of this.fittings) detail.visible = garage;
      if (this.rims) this.rims.visible = !garage;
    }
    const playback =
      world.mode === "celebrating" ||
      (world.mode === "finished" &&
        world.replayEnabled &&
        !!world.resultReplay);
    if (world.mode !== "race" && !playback) {
      if (this.valid) this.reset();
      this.garageTime += dt;
      // Parked: show the steering lock while the turntable is moving.
      const lock =
        world.mode === "garage" && !world.atmosphere.reduced
          ? 0.265 * Math.sin(this.garageTime * 0.92 + 0.45)
          : 0;
      for (const w of this.wheels)
        if (w.front) {
          w.pivot.quaternion.copy(w.base);
          w.pivot.rotateY(lock);
        }
      if (!garage) this.syncRims();
      return;
    }
    const p = world.vehicle.position;
    const angle = playback ? world.vehicle.rotation.y : world.angle;
    if (this.playback !== playback) this.reset();
    this.playback = playback;
    if (playback) {
      const dx = p.x - this.previousX,
        dz = p.z - this.previousZ;
      if (Math.hypot(dx, dz) > dt * 52) this.reset();
      this.replayVelocity.set(
        this.valid ? dx / dt : 0,
        0,
        this.valid ? dz / dt : 0,
      );
      this.previousX = p.x;
      this.previousZ = p.z;
    }
    const v = playback ? this.replayVelocity : world.velocity;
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
      ? T.MathUtils.clamp(-(dx * s + dz * c) * 0.0046, -0.067, 0.093)
      : 0;
    this.angle = angle;
    this.vx = v.x;
    this.vz = v.z;
    this.valid = true;
    const damp = T.MathUtils.damp;
    // As the rear steps out, settle onto the outside springs, then
    // release progressively as the driver catches the slide.
    const drift = load
      ? T.MathUtils.clamp((v.x * c - v.z * s) * 0.0028, -0.032, 0.032)
      : 0;
    const response = character(world.selected).damping;
    this.roll = damp(
      this.roll,
      (lateral * 1.17 - drift) / response,
      12 * response,
      dt,
    );
    const noseDip =
      this.touchdown > 0 && this.touchdown < 0.28
        ? 0.046 * Math.sin(this.touchdown * 22) * Math.exp(-this.touchdown * 6)
        : 0;
    this.pitch = damp(
      this.pitch,
      pitch * (pitch > 0 ? 1.31 : 1.12) + (enabled ? noseDip * 1.25 : 0),
      14 * response,
      dt,
    );
    const demand = playback
      ? Math.atan2(yaw * 2.6, Math.max(4, Math.abs(speed)))
      : -steer * 0.46 +
        (enabled
          ? T.MathUtils.clamp((v.x * c - v.z * s) * 0.012, -0.18, 0.18)
          : 0);
    this.steer = damp(
      this.steer,
      T.MathUtils.clamp(demand, -0.46, 0.46),
      16,
      dt,
    );
    this.body.rotation.set(this.pitch, 0, this.roll);
    const rough = enabled
      ? Math.min(1, Math.abs(speed) / 7) *
        (shoulder
          ? 0.067
          : world.selection.stage === "mountain"
            ? 0.008
            : 0.043)
      : 0;
    const steeringTangent = Math.tan(this.steer);
    // Replays store the chassis pose, but not the suspension spring.
    // Reconstruct its short damped landing from the end of the flight.
    this.touchdown = airborne ? 0 : Math.min(1, this.touchdown + dt);
    const rebound =
      this.touchdown < 0.5
        ? -0.24 * Math.exp(-8 * this.touchdown) * Math.sin(16 * this.touchdown)
        : 0;
    const compression = world.atmosphere.reduced
      ? 0
      : airborne
        ? 0.085
        : playback
          ? rebound * 1.18
          : (world.crest?.compression ?? 0) * 1.18;
    const forwardGrade = -Math.tan(world.vehicle.rotation.x);
    const sideGrade = Math.tan(world.vehicle.rotation.z);
    let lift = 0;
    for (const w of this.wheels) {
      // The inside front wheel turns more tightly than the outside one.
      const steering = w.front
        ? Math.atan2(
            steeringTangent,
            1 - (w.x * steeringTangent) / (2 * Math.abs(w.z)),
          )
        : 0;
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
      // The chassis already follows the mean grade. Only spring the
      // remaining difference at each corner, with bounded droop on takeoff.
      const index = (w.front ? 0 : 2) + (w.x > 0 ? 1 : 0);
      const residual =
        heights && enabled
          ? heights[index] + 0.04 - p.y - forwardGrade * w.z - sideGrade * w.x
          : 0;
      const target = T.MathUtils.clamp(residual + bump * 0.55, -0.135, 0.11);
      w.travel = damp(w.travel, target, airborne ? 14 : 36, dt);
      lift += w.travel;
    }
    this.heave = damp(this.heave, lift * 0.25, 14, dt);
    for (const w of this.wheels) {
      // Cancel sprung-body movement using this frame's heave so the
      // tyres stay planted while the shell compresses and rebounds.
      w.pivot.position.y =
        w.rest +
        (w.travel +
          this.pitch * w.z -
          this.roll * w.x -
          this.heave -
          compression) /
          w.scaleY;
    }
    this.body.position.y = this.heave + compression;
    this.syncRims();
  }
}
