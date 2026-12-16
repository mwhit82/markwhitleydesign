import type { daylight } from "./daylight";
import * as T from "three";
import { insidePuddle, type Puddle } from "../rally-core/puddles";
import { turbulence } from "./wake";

// Eight tiny ballistic droplets ride in the same draw as each segment of spray.
// Positive Z identifies the droplet, XY is its camera-facing triangle.
function sheetGeometry() {
  const plane = new T.PlaneGeometry(1, 1, 2, 5).toNonIndexed();
  const positions = Array.from(plane.attributes.position.array);
  const coords = Array.from(plane.attributes.uv.array);
  for (let i = 1; i <= 8; i++) {
    positions.push(-1, -1, i, 1, -1, i, 0, 1, i);
    coords.push(0, 0, 1, 0, 0.5, 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(coords, 2));
  return geometry;
}

// The same surface works with a planar mirror or a cheap, rippled sky.
// Use the actual road underneath as the bed via partial transparency.
export class Shallows {
  private cursor = 0;
  private jet = 0;
  private until = 0;
  private sprayDelay = 0;
  readonly sheets: T.InstancedMesh;
  private delay = 0;
  private waves = Array.from({ length: 12 }, () => new T.Vector4(0, 0, 4, 0));
  private grain = turbulence();
  private uniforms = {
    waves: { value: this.waves },
    grain: { value: this.grain },
    clock: { value: 0 },
    mirror: { value: false },
    reflection: { value: null as T.Texture | null },
    reflectionMatrix: { value: new T.Matrix4() },
    horizon: { value: new T.Color() },
    canopy: { value: new T.Color() },
    earth: { value: new T.Color() },
    haze: { value: new T.Vector2(80, 120) },
    lampMap: { value: null as T.Texture | null },
    canopyMap: { value: null as T.Texture | null },
    rainfall: { value: 0 },
    shadeMap: { value: null as T.Texture | null },
    lighting: { value: new T.Vector3(208, 0, 0) },
    headlights: { value: new T.Vector4() },
    light: { value: 1 },
  };
  constructor(faces: T.Mesh[], night: boolean, mirror?: T.ShaderMaterial) {
    const u = this.uniforms;
    if (mirror) {
      u.reflection = mirror.uniforms.reflection;
      u.reflectionMatrix = mirror.uniforms.reflectionMatrix;
    }
    u.light.value = night ? 0.19 : 1;
    // Each instance stores launch position, time and velocity. A short sheet
    // curls away from the tyre and breaks into spray along the outer lip.
    const spray = new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
        uniform float clock;
        varying vec2 vUv;
        varying vec3 state;
        void main(){
          vec4 origin=instanceMatrix[0];
          vec4 launch=instanceMatrix[1];
          vec2 along=instanceMatrix[2].xy;
          float age=clock-origin.w;
          float energy=launch.w;
          if(position.z>.5){
            vec3 rand=fract((position.z+instanceMatrix[2].z*8.)*vec3(.317,.783,.219));
            vec2 pos=origin.xz+launch.xz*age*(.54+rand.x*.77)+along*(rand.y-.5)*age*5.;
            float y=launch.y*age*(.59+rand.z*.67)-10.*age*age;
            vec4 view=viewMatrix*vec4(pos.x,y+.14,pos.y,1.);
            view.xy+=position.xy*vec2(.052,.104)*(.64+energy*.87);
            vUv=uv;
            state=vec3(-1.,energy,smoothstep(.01,.23,y)*(1.-smoothstep(.26,.72,age)));
            gl_Position=projectionMatrix*view;
            return;
          }
          float t=age*(.45+.55*uv.y);
          float arc=launch.y*t-10.*t*t;
          vec2 line=origin.xz+launch.xz*t*(1.-.37*t);
          line+=along*(uv.y*uv.y*energy*age*.85);
          line+=along*((uv.x-.5)*(.72+energy*1.85+age*3.));
          float height=max(0.,arc)*(.36+.64*uv.y);
          vUv=uv;
          state=vec3(instanceMatrix[2].z,energy,smoothstep(0.,.05,arc)*(1.-smoothstep(.18,.69,age)));
          gl_Position=projectionMatrix*viewMatrix*vec4(line.x,.14+height,line.y,1.);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 state;
        uniform sampler2D grain;
        uniform float light;
        void main(){
          vec2 uv=vUv;
          float fleck=texture2D(grain,uv*vec2(.47,.18)+state.x).r;
          float crest=texture2D(grain,uv*vec2(1.8,.62)+state.x).r;
          float body=smoothstep(.0,.24,(.69+fleck*.48+crest*.27)-uv.y-.97*abs(uv.x-.5));
          float gaps=smoothstep(.26,.58,crest+.34*fleck);
          body*=mix(1.,gaps,uv.y*state.y);
          float alpha=body*(.24+.55*crest)*state.z*(.4+.6*state.y);
          vec3 spray=mix(vec3(.32,.32,.24),vec3(1.35,1.52,1.59),uv.y*.65+.48*fleck);
          gl_FragColor=state.x<0.?vec4(vec3(1.25,1.46,1.61)*light,state.z*.91):vec4(spray*light,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    spray.forceSinglePass = true;
    this.sheets = new T.InstancedMesh(sheetGeometry(), spray, 64);
    this.sheets.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.sheets.frustumCulled = false;
    this.sheets.name = "tyre-sheets";
    this.sheets.renderOrder = 5;
    this.reset();
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: `
        varying vec2 local;
        varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          local=position.xy;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader: `
        varying vec2 local;
        varying vec3 world;
        uniform sampler2D grain, reflection;
        uniform vec3 horizon, canopy, earth, lighting;
        uniform vec2 haze;
        uniform vec4 headlights;
        uniform sampler2D lampMap,shadeMap,canopyMap;
        uniform float rainfall;
        uniform mat4 reflectionMatrix;
        uniform vec4 waves[12];
        uniform float clock, light;
        uniform bool mirror;
        float noiseAt(vec2 uv){return texture2D(grain,uv).r;}
        void main(){
          vec2 p=world.xz;
          float shore=noiseAt(p*.071)-.5;
          float gravel=noiseAt(p*.46)-.5;
          // Break up the silhouette and soften the film over the road aggregate.
          vec2 rim=local+vec2(gravel,shore)*.15;
          float depth=.81-length(rim)+shore*.67+gravel*.22;
          depth=min(depth,(1.-length(local))*1.9-.11);
          if(depth<-.14)discard;
          float wet=smoothstep(-.14,.14,depth);
          float pool=smoothstep(-.02,.23,depth);
          vec2 q=p*vec2(.14,.29);
          vec2 tilt=vec2(noiseAt(q+clock*.029),noiseAt(q.yx-clock*.021))-.5;
          // Independent raindrop impacts with a random phase in each cell.
          vec2 cell=p*1.55;
          vec2 id=floor(cell);
          vec3 hash=fract(vec3(id.xyx)*vec3(.1031,.103,.0973));
          hash+=dot(hash,hash.yzx+33.33);
          hash=fract((hash.xxy+hash.yzz)*hash.zyx);
          float age=fract(clock*.92+hash.z);
          vec2 drop=fract(cell)-.5+(hash.xy-.5)*.28;
          float rain=rainfall*(1.-smoothstep(.0,.061,abs(length(drop)-age*.42)))*(1.-age);
          tilt+=drop*rain*2.2;
          float foam=0.;
          for(int i=0;i<12;i++){
            vec4 hit=waves[i];
            if(hit.z>1.12)continue;
            vec2 d=p-hit.xy;
            float dist=length(d);
            float front=dist-hit.z*(2.+hit.w*2.7);
            float crest=1.-smoothstep(.0,.37,abs(front));
            float trough=1.-smoothstep(.0,.45,abs(front+.43));
            float energy=hit.w*(1.-hit.z*.89);
            // A temporarily exposed strip behind each displaced wave.
            float cut=(1.-smoothstep(.05,.5,dist))*energy;
            pool*=1.-.68*cut;
            tilt+=cut*vec2(gravel,shore)*2.;
            tilt+=d/max(.1,dist)*(crest-trough*.55)*energy;
            foam+=energy*(crest*.53+trough*.12);
          }
          // Orthographic view direction is constant across a pool. Reflect
          // it toward the same tree and building mask used by the car.
          vec3 eye=vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
          vec2 ray=p+tilt*.87-eye.xz*(4.2/max(.36,eye.y));
          float cloud=noiseAt(ray*.056);
          float shade=lighting.z>0.?texture2D(shadeMap,.5+p*(208./256.)/lighting.x).r:1.;
          vec3 sky=mix(canopy,horizon,smoothstep(.25,.92,cloud));
          float trees=texture2D(canopyMap,clamp(.5+ray*(208./224.)/lighting.x,.001,.999)).r;
          sky=mix(sky,canopy,clamp(trees*.83+1.-shade,0.,1.));
          if(mirror){
            vec4 uv=reflectionMatrix*vec4(world,1.);
            sky=mix(sky,texture2D(reflection,clamp(uv.xy/uv.w+tilt*.027,.002,.998)).rgb,.54);
          }
          vec3 bottom=earth*(.62+gravel*.45)*light;
          float streak=noiseAt(vec2(p.x-p.y,(p.x+p.y)*3.)*.19+tilt*.28+clock*.012);
          float grazing=1.-clamp(eye.y+dot(eye.xz,tilt)*.42,0.,1.);
          float fresnel=.39+.42*grazing*grazing;
          vec3 color=mix(bottom,sky,pool*clamp(fresnel+.30*tilt.y,.19,.86));
          float shoreBand=wet*(1.-smoothstep(.01,.14,depth));
          color*=1.-shoreBand*.26;
          color+=light*shoreBand*.09*smoothstep(.21,.4,gravel);
          color+=light*pool*(.1*rain+.09*smoothstep(.63,.86,streak)+min(.98,foam)*(.24+gravel*.45));
          color*=mix(.28,1.,shade);
          if(lighting.y>0.){
            vec2 delta=p-headlights.xy;
            float along=dot(delta,headlights.zw);
            float across=abs(dot(delta,vec2(headlights.w,-headlights.z)));
            float cone=smoothstep(1.,3.,along)*(1.-smoothstep(4.,13.,along))*(1.-smoothstep(.65,1.9+.26*max(0.,along),across));
            vec3 lit=texture2D(lampMap,.5+p/lighting.x).rgb;
            color+=(lit*.23+vec3(.72,.61,.42)*cone)*(.26+streak*.62+tilt.y*.17)*pool;
          }
          float fog=smoothstep(haze.x,haze.y,-(viewMatrix*vec4(world,1.)).z);
          color=mix(color,horizon,fog);
          gl_FragColor=vec4(color,wet*(.14+.55*pool)*(1.-.75*fog));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const old = new Set<T.Material>();
    for (const face of faces) {
      old.add(face.material as T.Material);
      face.material = mat;
      face.position.y = 0.081;
      face.renderOrder = 3;
    }
    old.forEach((m) => m.dispose());
  }
  lightStage(
    light: ReturnType<typeof daylight>,
    lamps: T.Texture | undefined,
    span: number,
  ) {
    const u = this.uniforms;
    u.horizon.value.copy(light.horizon);
    u.canopy.value.copy(light.canopy).multiplyScalar(0.19);
    u.earth.value.copy(light.ground);
    u.lampMap.value = lamps ?? null;
    u.lighting.value.set(span, lamps ? 1 : 0, 0);
  }
  reflections(map: T.Texture, rain: boolean) {
    this.uniforms.canopyMap.value = map;
    this.uniforms.rainfall.value = rain ? 1 : 0;
  }
  shade(map: T.Texture | null) {
    this.uniforms.shadeMap.value = map;
    this.uniforms.lighting.value.z = map ? 1 : 0;
  }
  atmosphere(fog: T.Scene["fog"], p: T.Vector3, angle: number) {
    if (fog instanceof T.Fog) this.uniforms.haze.value.set(fog.near, fog.far);
    this.uniforms.headlights.value.set(
      p.x,
      p.z,
      Math.sin(angle),
      Math.cos(angle),
    );
  }
  reset() {
    for (const wave of this.waves) wave.z = 4;
    this.delay = 0;
    this.sprayDelay = 0;
    this.until = 0;
    this.sheets.visible = false;
    this.sheets.instanceMatrix.array.fill(0);
    for (let i = 3; i < this.sheets.instanceMatrix.array.length; i += 16)
      this.sheets.instanceMatrix.array[i] = -2;
    this.sheets.instanceMatrix.needsUpdate = true;
  }
  update(
    dt: number,
    mirror: boolean,
    pools: Puddle[],
    car: T.Vector3,
    angle: number,
    speed: number,
    velocity: T.Vector3,
  ) {
    if (dt > 0) {
      for (const wave of this.waves) wave.z += dt;
      this.delay -= dt;
      const clock = this.uniforms.clock.value;
      this.sprayDelay -= dt;
      // Reject distant pools once per frame instead of testing each axle.
      let near = false;
      if (speed > 0.6)
        for (const pool of pools) {
          if (
            Math.abs(pool.x - car.x) < pool.rx + pool.rz + 2 &&
            Math.abs(pool.z - car.z) < pool.rx + pool.rz + 2
          ) {
            near = true;
            break;
          }
        }
      if (near && speed > 1 && this.sprayDelay <= 0) {
        const fx = Math.sin(angle),
          fz = Math.cos(angle);
        const matrix = this.sheets.instanceMatrix;
        const energy = Math.min(1, speed / 24);
        for (const side of [-1, 1]) {
          for (const axle of [1.33, -1.46]) {
            const x = car.x + fx * axle + fz * side * 0.94;
            const z = car.z + fz * axle - fx * side * 0.94;
            if (!pools.some((pool) => insidePuddle(pool, x, z))) continue;
            const across = (velocity.x * fz - velocity.z * fx) * side;
            const strength = Math.min(
              1,
              energy *
                (axle > 0 ? 1 : 0.71) *
                T.MathUtils.clamp(1 + 0.035 * across, 0.67, 1.35),
            );
            const fan =
              (0.8 + strength * 12.7) * side * (0.8 + 0.4 * Math.random());
            const up = (0.7 + strength * 10.9) * (0.76 + 0.44 * Math.random());
            const i = (this.jet++ % this.sheets.count) * 16;
            const a = matrix.array;
            a[i] = x;
            a[i + 2] = z;
            a[i + 3] = clock;
            a[i + 4] = fz * fan + velocity.x * 0.32;
            a[i + 5] = up;
            a[i + 6] = -fx * fan + velocity.z * 0.32;
            a[i + 7] = strength;
            a[i + 8] = fx;
            a[i + 9] = fz;
            a[i + 10] = Math.random();
            this.until = clock + 0.76;
            matrix.needsUpdate = true;
          }
        }
        this.sprayDelay = 0.068 - 0.021 * energy;
      }
      this.sheets.visible = clock < this.until;
      if (near && this.delay <= 0) {
        const dx = Math.sin(angle),
          dz = Math.cos(angle);
        for (const side of [-1, 1]) {
          const x = car.x + dx * 1.32 + dz * side * 0.92;
          const z = car.z + dz * 1.32 - dx * side * 0.92;
          if (!pools.some((pool) => insidePuddle(pool, x, z))) continue;
          this.waves[this.cursor++ % this.waves.length].set(
            x,
            z,
            0,
            Math.min(1, speed / 19),
          );
        }
        this.delay = 0.1 - 0.055 * Math.min(1, speed / 25);
      }
    }
    this.uniforms.clock.value += dt;
    this.uniforms.mirror.value = mirror;
  }
  dispose() {
    this.grain.dispose();
  }
}
