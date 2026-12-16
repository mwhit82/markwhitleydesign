import { extraVerge } from "../rally-core/course-width";
import * as T from "three";
import type { RallyWorld } from "./world";
import type { Field } from "./landscape";

// Shared by the air and foliage so gusts move down the stage together.
export function windScale(weather: string) {
  return weather === "wind"
    ? 1.65
    : weather === "fog"
      ? 0.48
      : weather === "rain" || weather === "snow" || weather === "haze"
        ? 1.14
        : 0.82;
}

const capacity = 80;
const wrap = (d: number, span: number) => d - span * Math.floor(d / span + 0.5);

// One transparent batch for drifting mist, woodsmoke and short exhaust puffs.
// Full-screen fog would cover the vehicle and the next gate.
export class Air {
  private readonly strength = new T.InstancedBufferAttribute(
    new Float32Array(capacity),
    1,
  );
  // x selects smoke, windblown veils or leaves. y is the individual phase.
  private readonly motion = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 2),
    2,
  );
  private readonly transform = new T.Matrix4();
  private readonly color = new T.Color();
  private readonly pipe = new T.Vector3();
  private time = 0;
  private gear = 0;
  private readonly litter = Array.from({ length: 12 }, () => ({
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    lift: 0,
    born: -2,
  }));
  private nextLeaf = 0;
  private distance = 0;
  resetScatter() {
    this.distance = this.nextLeaf = 0;
    for (const leaf of this.litter) leaf.born = -2;
  }

  private scatter(
    w: RallyWorld,
    dt: number,
    margin: number,
    speed: number,
    height?: (x: number, z: number) => number,
  ) {
    const petals = w.selection.region === "japan";
    const limit =
      w.miniature.low || w.miniature.lean ? 3 : w.miniature.mobile ? 7 : 12;
    const p = w.vehicle.position;
    // Loose leaves collect at the verges. Emit by distance, even in a slide.
    if (margin >= 0 && speed > 5 && dt > 0 && !w.inFlight) {
      const slip = Math.abs(w.velocity.x * Math.cos(w.angle) - w.velocity.z * Math.sin(w.angle));
      const swirl = T.MathUtils.smoothstep(slip, 1, 9);
      this.distance += speed * dt *
        (0.16 + 0.25 * swirl + 0.52 * T.MathUtils.smoothstep(margin - extraVerge, 2, 5));
      const dx = w.velocity.x / speed,
        dz = w.velocity.z / speed;
      while (this.distance >= 1) {
        this.distance--;
        const n = this.nextLeaf++;
        const leaf = this.litter[n % limit];
        const side = (n % 2 ? 1 : -1) * (1 + 0.35 * Math.sin(n * 2.4));
        const kick = Math.min(speed / 22, 1.4);
        leaf.born = this.time;
        leaf.x = p.x - dx * 1.6 + dz * side;
        leaf.z = p.z - dz * 1.6 - dx * side;
        leaf.vx = (dz * side * 3.8 + dx * 1.8) * kick;
        leaf.vz = (-dx * side * 3.8 + dz * 1.8) * kick;
        leaf.lift = (1.35 + 0.68 * swirl + 0.52 * Math.cos(n * 3.81)) * kick;
      }
    }
    for (let i = 0; i < limit; i++) {
      const leaf = this.litter[i];
      const age = (this.time - leaf.born) / 0.86;
      if (age >= 1) continue;
      const travel = age * (1.5 - age * 0.65);
      const phase = i * 2.4 + age * 11;
      const x = leaf.x + leaf.vx * travel + age * (0.6 + 0.3 * Math.sin(phase));
      const z = leaf.z + leaf.vz * travel + 0.38 * age * Math.cos(phase);
      const y = (height?.(x, z) ?? 0) + 0.14 + leaf.lift * 4 * age * (1 - age);
      this.add(
        x,
        y,
        z,
        petals ? 0.31 : 0.44,
        petals ? 0.26 : 0.27,
        petals ? (i % 2 ? 0xffaccc : 0xffe6ee) : i % 2 ? 0xe88723 : 0xffbf47,
        (w.selection.timeOfDay === "night" ? 0.42 : 0.93) *
          (1 - T.MathUtils.smoothstep(age, 0.65, 1)),
        petals ? 3 : 2,
        phase,
      );
    }
  }
  private puff = 0;
  private count = 0;
  readonly mesh: T.InstancedMesh;
  constructor() {
    const plane = new T.PlaneGeometry(1, 1);
    plane.setAttribute("density", this.strength);
    plane.setAttribute("motion", this.motion);
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute float density;
      attribute vec2 motion;
      varying vec2 flow;
      varying vec4 tint;
      varying vec2 point;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        flow=motion;
        vec2 local=vec2(instanceMatrix[0].x,instanceMatrix[1].y)*position.xy;
        if(motion.x>3.5){
          // Use chassis yaw and pitch to scatter headlight beams in wet air.
          vec3 axis=vec3(sin(motion.y),instanceMatrix[2].y,cos(motion.y));
          // Left cross forward faces up toward the overhead race camera.
          vec3 left=vec3(-axis.z,0.,axis.x);
          float progress=position.y+.5;
          center.xyz+=mat3(viewMatrix)*(axis*progress*instanceMatrix[1].y+
            left*local.x*(.22+.78*progress));
          local=vec2(0.);
        }else if(motion.x>1.5){
          float a=motion.y;
          local.y*=.27+.73*abs(cos(1.61*a));
          local=mat2(cos(a),sin(a),-sin(a),cos(a))*local;
        }else if(motion.x>.5){
          vec2 wind=(viewMatrix*vec4(1.,0.,.31,0.)).xy;
          vec2 axis=wind/max(length(wind),.001);
          local=mat2(axis,vec2(-axis.y,axis.x))*local;
        }
        center.xy+=local;
        gl_Position=projectionMatrix*center;
        point=uv*2.-1.;
        tint=vec4(instanceColor,density);
      }`,
      fragmentShader: `
      varying vec4 tint;
      varying vec2 point,flow;
      void main(){
        vec2 q=point;
        float alpha;
        if(flow.x>3.5){
          float reach=q.y*.5+.5;
          float scatter=.89+.11*sin(16.*q.y+3.*q.x+flow.y);
          float haze=(1.-smoothstep(.0,1.,abs(q.x)))*(1.-smoothstep(.05,1.,reach));
          gl_FragColor=vec4(tint.rgb,tint.a*haze*scatter*smoothstep(0.,.09,reach));
        }else if(flow.x>1.5){
          // Taper the blade at each end and catch light along the folded spine.
          float edge=abs(q.y-.13*q.x*q.x)+q.x*q.x;
          if(flow.x>2.5){
            // Rounded petal with a shallow notch at the outer tip.
            edge=dot(q,q)+.28*q.x+.34*smoothstep(.48,.8,q.x)*(1.-smoothstep(0.,.22,abs(q.y)));
          }
          alpha=1.-smoothstep(.59,.94,edge);
          gl_FragColor=vec4(tint.rgb*(.74+.42*step(0.,q.y)),tint.a*alpha);
        }else{
          float grain=sin(q.x*9.+sin(13.*q.y+flow.y))*.055+sin(q.y*17.+q.x*14.-flow.y)*.038;
          if(flow.x>.5)q.y+=.23*sin(4.*q.x+flow.y)+grain;
          alpha=1.-smoothstep(0.,1.,length(q)+grain);
          gl_FragColor=vec4(tint.rgb,tint.a*alpha*alpha);
        }
        #include <colorspace_fragment>
      }`,
    });
    this.mesh = new T.InstancedMesh(plane, mat, capacity);
    this.mesh.setColorAt(0, this.color);
    this.mesh.name = "seasonal-air";
    for (const attr of [
      this.mesh.instanceMatrix,
      this.mesh.instanceColor!,
      this.motion,
      this.strength,
    ])
      attr.setUsage(T.DynamicDrawUsage);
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
    kind = 0,
    phase = 0,
    incline = 0,
  ) {
    if (this.count >= capacity || alpha < 0.004) return;
    this.transform.makeScale(width, height, 1).setPosition(x, y, z);
    this.transform.elements[9] = incline;
    this.mesh.setMatrixAt(this.count, this.transform);
    this.mesh.setColorAt(this.count, this.color.setHex(color));
    this.motion.setXY(this.count, kind, phase);
    this.strength.setX(this.count++, alpha);
  }
  update(
    w: RallyWorld,
    field: Field | undefined,
    dt: number,
    height?: (x: number, z: number) => number,
    roadDistance = -1,
  ) {
    if (w.mode === "paused") return;
    this.time += dt;
    const speed = w.velocity.length();
    const p = w.vehicle.position,
      t = this.time,
      night = w.selection.timeOfDay === "night",
      snow = w.selection.stage === "alpine" || w.selection.weather === "snow";
    this.count = 0;
    const mobile = w.miniature.mobile;
    const low = w.miniature.low || w.miniature.lean;
    const wind = windScale(w.selection.weather);
    const desert = w.selection.stage === "desert";
    const autumn = w.selection.stage === "mountain" && !snow;
    const petals = autumn && w.selection.region === "japan";
    if (autumn) this.scatter(w, dt, roadDistance, speed, height);
    const fog = w.selection.weather === "fog";
    if (
      night &&
      (fog || snow || w.selection.weather === "rain") &&
      w.mode !== "garage" &&
      Number.isFinite(w.angle)
    ) {
      const s = Math.sin(w.angle),
        c = Math.cos(w.angle);
      const slope = -Math.sin(w.vehicle.rotation.x) - 0.045;
      const length = fog ? 12 : 9;
      for (const side of [-0.65, 0.65]) {
        this.add(
          p.x + s * 2.1 + c * side,
          p.y + 1.04 + 2.1 * slope,
          p.z + c * 2.1 - s * side,
          fog ? 6 : 4.6,
          length,
          0xfff3d9,
          fog ? 0.29 : 0.16,
          4,
          w.angle,
          slope,
        );
      }
    }
    const mist =
      fog ||
      w.selection.region === "scotland" ||
      autumn ||
      w.selection.weather === "rain";
    if (!low) {
      for (const stack of field?.chimneys ?? []) {
        if (stack.distanceToSquared(p) > 46 * 46) continue;
        for (let i = 0; i < 5; i++) {
          const q = (t * 0.26 + i * 0.2 + Math.abs(stack.x)) % 1;
          this.add(
            stack.x + q * q * (3 * wind + 0.75 * Math.sin(t + stack.z)),
            stack.y + q * 4.2,
            stack.z + Math.sin(q * 4 + t) * 0.32 * q,
            1.1 + q * 4,
            1.1 + q * 3,
            night ? 0xbab7b0 : 0xe4dfcf,
            (1 - q) * 0.39,
          );
        }
      }
    }
    // Wrap only outside the visible area. No respawns or changing seeds as
    // the car turns. Terrain samples come from the baked height grid.
    const gust =
      wind * (0.79 + 0.21 * Math.sin(t * 1.35) + 0.12 * Math.sin(t * 2.17));
    const drift = wind * (t - 0.22 * Math.cos(t * 1.35));
    const banks = low ? 3 : mobile ? 7 : 11;
    if (mist || snow || desert)
      for (let i = 0; i < banks; i++) {
        const phase = i * 2.39996;
        const sweep = (snow || desert) && i % 3 !== 2;
        const travel = drift * (sweep ? 5.6 + (i % 3) : 1.26 + 0.16 * (i % 4));
        const span = sweep ? 48 : 84;
        const dx = wrap(i * 37.83 + travel - p.x, span);
        const dz = wrap(i * 17.73 + travel * 0.31 - p.z, span);
        const d = dx * dx + dz * dz;
        const fade =
          (1 -
            T.MathUtils.smoothstep(
              d,
              span * span * 0.115,
              span * span * 0.245,
            )) *
          T.MathUtils.smoothstep(d, sweep ? 5 : 72, sweep ? 46 : 390);
        if (fade < 0.01) continue;
        const x = p.x + dx,
          z = p.z + dz;
        const floor = height?.(x, z) ?? 0;
        const y =
          floor +
          (sweep
            ? 0.56 + 0.26 * Math.sin(phase + t * 1.4)
            : 2.9 + (i % 4) + 0.85 * Math.sin(t * 0.56 + phase));
        const tint = night
          ? 0x7489ab
          : snow
            ? 0xf0faff
            : desert
              ? 0xffc484
              : w.selection.timeOfDay === "sunset"
                ? 0xffceb5
                : 0xd9e6eb;
        const alpha = sweep
          ? (snow ? 0.35 : 0.24) * gust
          : fog
            ? 0.31
            : mist
              ? 0.2
              : 0.11;
        this.add(
          x,
          y,
          z,
          sweep ? 9 + (i % 4) : 22 + (i % 4) * 3,
          sweep ? 1.4 + (i % 3) * 0.54 : 6 + (i % 4),
          tint,
          alpha * fade,
          1,
          phase - t * 0.77,
        );
      }
    // Reuse the existing soft-particle batch. No additional materials or draws.
    if (!low) {
      if (snow) {
        let emitted = 0;
        for (const tip of field?.snowTips ?? []) {
          if (tip.distanceToSquared(p) > 27 * 27) continue;
          const q =
            ((t * 0.14 + Math.abs(tip.x * 0.37 + tip.z * 0.19)) % 1) * 4;
          if (q >= 1) continue;
          this.add(
            tip.x + gust * q,
            tip.y - 3.5 * q * q,
            tip.z,
            1 + q * 2,
            0.6 + q * 2,
            night ? 0x8996b2 : 0xe2eef9,
            0.38 * Math.sin(q * Math.PI),
            1,
            t + tip.z,
          );
          if (++emitted === 3) break;
        }
        if (
          speed > 10 &&
          w.mode !== "garage" &&
          p.y - (height?.(p.x, p.z) ?? 0) < 1.2
        ) {
          this.add(
            p.x - w.velocity.x * 0.14,
            p.y + 0.51,
            p.z - w.velocity.z * 0.14,
            5,
            1.6,
            night ? 0x8392ac : 0xdceafa,
            Math.min(0.23, (speed - 10) * 0.013),
            1,
            t * 3,
          );
        }
      }
      if (desert || w.selection.region === "scotland") {
        const sandTrail = w.selection.region === "namibia";
        const x = p.x + wrap(17 + drift * 1.6 - p.x, 66),
          z = p.z + wrap(9 + drift * 0.25 - p.z, 66);
        const radius = Math.hypot(x - p.x, z - p.z);
        const fade =
          T.MathUtils.smoothstep(radius, 9, 17) *
          (1 - T.MathUtils.smoothstep(radius, 23, 32));
        if (fade > 0) {
          const floor = height?.(x, z) ?? 0;
          for (let j = 0; j < 5; j++) {
            const q = (t * 0.34 + j * 0.2) % 1;
            const a = q * 6 + t * 2;
            const alpha = fade * Math.sin(q * Math.PI);
            if (!desert)
              this.add(
                x + q * 14,
                floor + 5 + 2 * Math.sin(a * 0.5),
                z,
                19,
                4,
                night ? 0x697789 : 0xc1cbd0,
                alpha * 0.19,
                1,
                a,
              );
            else if (sandTrail)
              this.add(
                x + q * 9,
                floor + 0.6 + q,
                z + q * 2,
                5 + q * 6,
                1.4 + q,
                night ? 0x776659 : 0xeaba84,
                alpha * 0.26,
                1,
                a,
              );
            else
              this.add(
                x + q * Math.cos(a),
                floor + q * 7,
                z + q * Math.sin(a),
                1 + q * 4,
                2.6,
                night ? 0x795f51 : 0xebac7a,
                alpha * 0.32,
                1,
                a,
              );
          }
        }
      }
    }
    const count = low ? 8 : (mobile ? 26 : 43) + (petals ? 5 : 0);
    if (autumn || snow || desert || (!mobile && !fog)) {
      const span = autumn ? 40 : 34;
      for (let i = 0; i < count; i++) {
        const phase = i * 2.39996,
          seed = i * 13.925;
        const travel =
          drift *
          (petals ? 1.8 : autumn ? 2.5 : desert || snow ? 7 : 1.3) *
          (1 + (i % 5) * 0.077);
        const dx = wrap(
          seed + travel + 1.1 * Math.sin(t * 1.7 + phase) - p.x,
          span,
        );
        const dz = wrap(
          i * 23.76 + travel * 0.31 + 0.84 * Math.cos(phase + t * 1.32) - p.z,
          span,
        );
        const d = dx * dx + dz * dz;
        const fade =
          (1 -
            T.MathUtils.smoothstep(d, span * span * 0.11, span * span * 0.24)) *
          T.MathUtils.smoothstep(d, 2, 12);
        if (fade < 0.02) continue;
        const x = p.x + dx,
          z = p.z + dz;
        const q = wrap(phase - t * (0.14 + 0.017 * (i % 4)), 1) + 0.5;
        const lift =
          (1 - T.MathUtils.smoothstep(d, 4, 46)) *
          Math.min(1, (roadDistance >= 0 ? speed : 0) * 0.042);
        const y =
          (height?.(x, z) ?? 0) + 0.17 + q * (autumn ? 6.5 : 1.6) + lift * 1.22;
        const tint = petals
          ? i % 3
            ? 0xffb6ce
            : 0xfff2f5
          : autumn
            ? i % 3 === 0
              ? 0xbd5925
              : i % 3 === 1
                ? 0xe69232
                : 0xf9c461
            : snow
              ? 0xfafcff
              : 0xffd199;
        const opacity =
          fade *
          Math.min(1, q * 8, (1 - q) * 8) *
          (night ? 0.43 : autumn ? 0.88 : 0.54);
        this.add(
          x,
          y,
          z,
          petals ? 0.3 : autumn ? 0.38 : 0.18,
          autumn ? 0.23 : 0.084,
          tint,
          opacity,
          petals ? 3 : 2,
          autumn
            ? phase + t * (2.1 + (i % 3)) + lift * 2
            : Math.sin(phase + t) * 0.34,
        );
      }
    }
    const gear = Math.min(3, Math.floor(speed / 7));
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
    if (w.mode !== "race") this.puff = 0;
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
      this.upload(this.mesh.instanceMatrix);
      this.upload(this.mesh.instanceColor!);
      this.upload(this.motion);
      this.upload(this.strength);
    }
  }
  private upload(attr: T.InstancedBufferAttribute) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, this.count * attr.itemSize);
    attr.needsUpdate = true;
  }
}
