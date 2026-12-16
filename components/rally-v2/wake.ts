import { extraVerge } from "../rally-core/course-width";
import * as T from "three";
import type { RallyWorld } from "./world";
import { insidePuddle, type Puddle } from "../rally-core/puddles";
import { surfaces } from "./road";
import { daylight } from "./daylight";
import {windScale} from "./air";
import { valueNoise } from "./noise";

const sunlight = new T.Color(0xffdb9d);
const full = 96,
  economy = 36;

// The texture is a periodic density field, not a picture of a puff. Each eddy
// samples two moving, differently scaled regions as it rolls and disperses.
let density: Uint8Array | undefined;
function buildDensity(size: number) {
  const n = valueNoise(1427),
    data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (let f = 4; f <= 64; f *= 2)
        v += n((x * f) / size, (y * f) / size, f - 1) * Math.pow(4 / f, 0.63);
      data[y * size + x] = T.MathUtils.clamp(129 + v * 65, 0, 255);
    }
  return data;
}
export function turbulence() {
  const size = 128;
  const data = (density ??= buildDensity(size));
  const texture = new T.DataTexture(data, size, size, T.RedFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipMapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Trim corners that would otherwise shade transparent pixels. A few small
// chips share the same launch and draw call as the turbulent core.
function wakeGeometry() {
  const points: number[] = [],
    indices: number[] = [],
    chip: number[] = [];
  const quad = (x: number, y: number, tag: number) => {
    points.push(x, y, 0);
    chip.push(tag);
  };
  const corner = 0.207;
  for (const [x, y] of [
    [-0.5, -corner],
    [-corner, -0.5],
    [corner, -0.5],
    [0.5, -corner],
    [0.5, corner],
    [corner, 0.5],
    [-corner, 0.5],
    [-0.5, corner],
  ])
    quad(x, y, 0);
  for (let i = 1; i < 7; i++) indices.push(0, i, i + 1);
  for (let i = 1; i <= 5; i++) {
    const a = chip.length;
    quad(-0.5, -0.5, i);
    quad(0.5, -0.5, i);
    quad(0.5, 0.5, i);
    quad(-0.5, 0.5, i);
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geo.setAttribute("chip", new T.Float32BufferAttribute(chip, 1));
  geo.setIndex(indices);
  return geo;
}

const vertexShader = `
 attribute float chip;
 uniform float clock;
 uniform vec3 wind, tail, axle, skyLight, sunAxis;
 varying vec2 local, coord, drift;
 varying vec4 scatter;
 varying vec3 fromLamp;
 void main(){
   vec4 birth=instanceMatrix[0], launch=instanceMatrix[1], shape=instanceMatrix[2], tint=instanceMatrix[3];
   float age=clock-birth.w, life=launch.w;
   if(age<0.||age>=life){gl_Position=vec4(2.,2.,2.,1.);return;}
   local=position.xy*2.;
   if(chip>0.){
     float h=fract((shape.z*891.73+chip)*(.713+chip*.214));
     float v=fract(h*17.39);
     float lift=1.35+v*3.1;
     // Coarse stones rebound once. Water and snow settle on contact.
     float speed=length(launch.xz);
     lift*=.72+.46*smoothstep(1.,8.,speed);
     float hit=lift/8.8;
     float bounce=max(0.,age-hit);
     float height=age*(lift-8.8*age);
     if(age>hit && tint.a<1.5) height=bounce*(.4*lift-8.8*bounce);
     if(height<-.22||tint.a<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
     vec3 pos=birth.xyz;
     pos.xz+=(age-.55*bounce)*(launch.xz*(.35+h*.93)+vec2(h-.5,v-.5)*5.8);
     pos.y+=height;
     vec4 view=viewMatrix*vec4(pos,1.);
     float diam=(.052+.103*v)*(tint.a>2.5?1.38:1.);
     view.xy+=position.xy*diam*vec2(1.,.79+.28*h);
     gl_Position=projectionMatrix*view;
     vec3 tintChip=tint.a<1.5?tint.rgb*(.15+.48*h):tint.rgb*(.68+.69*v);
     scatter=vec4(tintChip,-min(.87,shape.x*1.8)*smoothstep(-.22,.24,height)*(1.-smoothstep(.19,.58,age)));
     coord=drift=vec2(0.);fromLamp=vec3(0.);
     return;
   }
   float t=age/life;
   // Air drag arrests the initial wheel impulse. The pressure wake then
   // entrains the fine material, while denser spray settles sooner.
   float momentum=(1.-exp(-2.7*age))*.37;
   float fines=step(.2,fract(tint.a));
   float phase=shape.z*19.+age*(2.4+fines*.7);
   vec3 center=birth.xyz+launch.xyz*momentum+wind*(age-momentum)*(1.+.86*fines);
   center.xz+=vec2(sin(phase),cos(phase*.84))*age*(.64+.82*fines);
   // Coarse drops sink along the outside of the wheel fan. Fine snow
   // rises into the slipstream and then settles in the crosswind.
   float spray=step(1.5,tint.a)*(1.-step(2.5,tint.a));
   float flurry=step(2.5,tint.a);
   center.y+=age*(shape.w-t*(.47+spray*.66+flurry*.18));
   center.y+=flurry*fines*.29*sin(phase)*t;
   float width=(1.12+shape.y*(1.-exp(-2.5*age)))*(1.+.13*t);
   vec2 extent=vec2(width,width*(.63+.23*shape.z+.14*flurry*fines-.14*spray*t));
   vec4 eye=viewMatrix*vec4(center,1.);
   vec2 offset=position.xy*extent;
   // Fold the lower edge along the ground in the orthographic race view.
   // Otherwise a large camera-facing quad slices through the road in a line.
   eye.z+=max(0.,-offset.y)*viewMatrix[1].y/max(.2,viewMatrix[1].z);
   eye.xy+=offset;
   gl_Position=projectionMatrix*eye;

   float a=phase*.39+age*(shape.z-.5);
   coord=mat2(cos(a),sin(a),-sin(a),cos(a))*local*(.21+.1*t);
   drift=vec2(shape.z*43.1+t*.26,shape.z*7.8-t*.19);
   vec3 delta=center-tail;
   float lamp=dot(delta,axle)<0.?-.78:.78;
   fromLamp=mat3(viewMatrix)*(delta-lamp*axle)+vec3(offset,0.);
   // Protect the silhouette if a slide brings old spray in front of the car.
   vec3 toCar=mat3(viewMatrix)*(delta-vec3(-axle.z,0.,axle.x)*2.05);
   float clear=toCar.z>0.?smoothstep(.8,2.55,length(toCar.xy)):1.;
   float fade=mix((1.-t)*(1.-.48*t),1.-smoothstep(.08,.94,t),fines);
   float alpha=shape.x*fade*smoothstep(.0,.035+.14*fines,age)*clear;
   // Backlit wisps pick up the colour of the sun. Calculate per vertex,
   // sharing the same draw and two existing noise reads.
   vec3 lightDir=mat3(viewMatrix)*sunAxis;
   float rim=max(0.,dot(local,lightDir.xy)-lightDir.z*.45);
   vec3 lit=tint.rgb*(.84+.34*fines+.36*t);
   lit+=skyLight*rim*(.08+.21*fines+.08*flurry)*(.34+.66*t);
   scatter=vec4(lit,alpha);
 }`;
const fragmentShader = `
 uniform sampler2D turbulence;
 uniform float lamps;
 varying vec2 local, coord, drift;
 varying vec4 scatter;
 varying vec3 fromLamp;
 void main(){
   if(scatter.a<0.){
     gl_FragColor=vec4(scatter.rgb,-scatter.a*(1.-smoothstep(.46,1.,dot(local,local))));
     #include <colorspace_fragment>
     return;
   }
   float curl=texture2D(turbulence,coord+drift).r;
   float billow=texture2D(turbulence,coord.yx*2.37-drift*.74+curl*.19).r;
   // Preserve thin sunlit gaps between neighbouring billows.
   float density=clamp(.5+(curl*.61+billow*.39-.5)*1.55,0.,1.);
   float d=dot(local,local);
   float edge=(1.-smoothstep(.04,1.,d+(0.49-density)*1.12))*(1.-smoothstep(.8,1.,d));
   float alpha=scatter.a*edge*edge*(.04+1.62*density);
   float range=dot(fromLamp,fromLamp);
   float light=lamps/(1.+range*1.75);
   vec3 color=scatter.rgb*(.62+.68*billow+.34*local.y);
   // Warm light is scattered only where there is suspended material.
   color=mix(color,vec3(1.,.065,.025),.82*light/(.62+light));
   gl_FragColor=vec4(color,min(.9,alpha*(1.+min(light*.8,.9))));
   #include <colorspace_fragment>
 }`;

// Store launch conditions in the four instance columns. The GPU integrates
// particle motion from birth time, so coasting clouds need no buffer uploads.
export class WheelWake {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
  private cursor = 0;
  private delay = 0;
  private expires = 0;
  private limit = full;
  private clock = 0;
  private brake = 0;
  private uniforms = {
    clock: { value: 0 },
    lamps: { value: 0 },
    turbulence: { value: turbulence() },
    skyLight: { value: new T.Color() },
    sunAxis: { value: new T.Vector3() },
    wind: { value: new T.Vector3() },
    tail: { value: new T.Vector3() },
    axle: { value: new T.Vector3() },
  };
  private base: T.Color;
  private verge: T.Color;
  private tint = new T.Color();
  private spray = new T.Color(0xc1d6e2);
  private snow = new T.Color(0xf1f8ff);
  private smoke = new T.Color(0xbab7aa);
  private night: boolean;
  constructor(
    w: RallyWorld,
    private pools?: readonly Puddle[],
  ) {
    const s = w.selection;
    this.night = s.timeOfDay === "night";
    const light = daylight(s);
    this.uniforms.skyLight.value.copy(light.sun).multiplyScalar(this.night ? .11 : .33 + light.shadow);
    this.uniforms.sunAxis.value.copy(light.direction);
    const palette =
      surfaces[s.stage as keyof typeof surfaces] ?? surfaces.forest;
    const earth = ([r, g, b]: number[]) =>
      new T.Color().setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace);
    this.base = earth(palette[0]);
    this.verge = earth(palette[1]);
    this.spray.lerp(light.horizon, .28);
    this.snow.lerp(light.sky, .21);
    this.uniforms.wind.value.set(s.weather === "wind" ? 3.7 : 0.85, 0, -0.48);
    const mat = new T.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader,
      fragmentShader,
    });
    mat.addEventListener("dispose", () =>
      this.uniforms.turbulence.value.dispose(),
    );
    this.mesh = new T.InstancedMesh(wakeGeometry(), mat, full);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.boundingSphere = new T.Sphere(new T.Vector3(), 60);
    this.mesh.name = "tyre-wake";
    this.mesh.renderOrder = 4;
    this.reset();
  }
  warm(renderer: T.WebGLRenderer) {
    renderer.initTexture(this.uniforms.turbulence.value);
  }
  reset() {
    this.cursor = this.clock = this.expires = this.delay = this.brake = 0;
    this.mesh.instanceMatrix.array.fill(0);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }
  update(
    w: RallyWorld,
    dt: number,
    slip: number,
    wet: boolean,
    braking = false,
    shoulder = false,
    airborne = false,
    roadDistance?: number,
  ) {
    if (dt <= 0) return;
    const moving =
      w.mode === "race" ||
      (w.mode === "finished" && w.replayEnabled && !!w.resultReplay);
    if (!moving && w.mode !== "celebrating") {
      if (this.mesh.visible) this.reset();
      return;
    }
    const low = w.miniature.low,
      limit = w.miniature.mobile
        ? w.miniature.lean
          ? 16
          : 24
        : low
          ? economy
          : full;
    const matrix = this.mesh.instanceMatrix;
    if (limit !== this.limit) {
      matrix.array.fill(0, Math.min(limit, this.limit) * 16);
      matrix.needsUpdate = true;
      this.cursor %= limit;
      this.limit = limit;
    }
    this.mesh.count = limit;
    this.mesh.geometry.setDrawRange(0, low ? 18 : 48);
    this.clock += dt;
    this.uniforms.clock.value = this.clock;
    if(!w.atmosphere?.reduced){
      const p=w.vehicle.position, phase=.135*p.x+.042*p.z;
      const gust=windScale(w.selection.weather)*(1+.38*Math.sin(this.clock*1.35-phase)+.19*Math.sin(this.clock*2.17-phase*1.8));
      this.uniforms.wind.value.set(1.72*gust,0,.54*gust);
    }
    const s = w.selection,
      speed = w.velocity.length(),
      p = w.vehicle.position;
    const x = Math.cos(w.angle),
      z = -Math.sin(w.angle);
    const axle = this.uniforms.axle.value.set(x, 0, z);
    const rear =
      w.selected === 8
        ? 1.7
        : w.selected === 4
          ? 2.25
          : w.selected >= 5
            ? 1.84
            : 2.08;
    this.uniforms.tail.value.set(p.x + z * rear, p.y + 0.94, p.z - x * rear);
    const rain = s.weather === "rain";
    const snowy = !rain && (s.stage === "alpine" || s.weather === "snow");
    const slide = Math.min(1, slip * 0.14),
      load = Math.min(1, speed / 21);
    this.brake = T.MathUtils.damp(
      this.brake,
      braking ? 1 : 0,
      braking ? 32 : 7,
      dt,
    );
    this.uniforms.lamps.value =
      (this.night ? 2.1 : wet || rain || snowy ? 1.13 : 0.82) +
      this.brake * 3.8;
    // Neither contact can reach the verge this far inside the road.
    const inside = roadDistance !== undefined && roadDistance < 2.5;
    const clean =
      inside &&
      s.stage === "mountain" &&
      !rain &&
      !snowy &&
      !wet &&
      !this.pools?.length &&
      slip <= 2.2 &&
      !braking;
    const emitting =
      !clean && moving && speed > 2.8 && !airborne && w.selected !== 9;
    if (emitting) {
      const lateral = w.velocity.dot(axle);
      // Give each rear wheel a longer trail inside the same instance budget.
      const tracking = w.directing && !w.miniature.lean;
      const rate = (low ? limit / 4 : w.miniature.mobile ? 15 : 21) * (0.48 + 0.66 * load + 0.16 * slide);
      this.delay -= dt;
      const due = this.delay <= 0;
      let changed = false;
      while (this.delay <= 0) {
        const lag = -this.delay;
        this.delay += (0.72 + Math.random() * 0.56) / rate;
        for (let side = -1; side <= 1; side += 2) {
          // Sample the two contact patches only on a burst, not on every frame.
          const tx = p.x + z * (rear - 0.45) + x * side,
            tz = p.z - x * (rear - 0.45) + z * side;
          const edge = inside
            ? 0
            : w.nearest
              ? T.MathUtils.smoothstep(w.nearest(tx, tz).distance - extraVerge, 4.75, 6.35)
              : Number(shoulder);
          const pool = this.pools
            ? this.pools.some((q) => insidePuddle(q, tx, tz))
            : wet;
          const mist = pool || rain;
          const snow = snowy && !pool;
          const paved = s.stage === "mountain" && edge < 0.16 && !mist && !snow;
          if (paved && slip <= 2.2 && !braking) continue;

          const i = this.cursor++ % limit,
            seed = Math.random();
          const fine = !paved && Math.random() < (low ? 0.28 : 0.38);
          const color = this.tint.copy(this.base).lerp(this.verge, edge);
          if (pool) color.copy(this.spray);
          else if (snow)
            color.copy(this.snow).lerp(this.base, fine ? 0.06 : 0.53);
          else if (paved) color.copy(this.smoke);
          else if (rain)
            color.lerp(
              this.spray,
              s.stage === "mountain" && edge < 0.2 ? 0.9 : fine ? 0.42 - 0.26 * edge : 0.085,
            );
          else if (fine) color.lerp(sunlight, 0.27);
          const life = mist ? 1.06 : snow ? 1.58 : paved ? 0.82 : fine && !low ? 1.96 : 1.61;
          // Fade before the circular buffer reuses this pair at sustained speed.
          const age = Math.min(
            limit / (2 * rate),
            life * (0.76 + Math.random() * 0.37 + (fine ? 0.39 : 0)),
          );
          const lift =
            (pool ? 1.7 : snow ? 1.32 + 0.52 * edge : mist ? 0.94 : 1.05) *
            (fine ? 1.24 : 0.79) * (mist ? .65 + load * .49 : 1);
          const spread =
            (paved ? 3.8 : pool ? 12 : mist ? 9.6 : snow ? 12.7 : 15.3) *
            (0.42 + 0.58 * load + 0.36 * slide) *
            (fine ? 1.07 : 0.73) * (tracking ? 1.13 : 1) *
            (low ? 0.86 : 1);
          const density =
            (paved ? 0.29 : pool ? 0.71 : mist ? 0.56 : snow ? 0.69 : 0.84) *
            (0.13 + 0.87 * load + 0.44 * slide) *
            (fine ? 0.56 : 1.14) * (tracking ? 1.17 : 1) *
            (low ? 1.62 : 1);
          const kick =
            side * (1.55 + Math.random() * 4.1 + slide * 3.1) * lift +
            0.39 * lateral;
          const throwback = (0.09 + Math.random() * 0.19) * speed;
          const brightness =
            (0.81 + Math.random() * 0.34) * (this.night ? 0.23 : 1);
          const a = matrix.array,
            k = i * 16;
          a[k] = tx - w.velocity.x * lag + (Math.random() - 0.5) * 0.36;
          a[k + 1] = p.y + 0.22;
          a[k + 2] = tz - w.velocity.z * lag + (Math.random() - 0.5) * 0.36;
          changed = true;
          a[k + 3] = this.clock - lag;
          a[k + 4] = kick * x + throwback * z;
          a[k + 5] =
            (0.98 + Math.random() * 2.96) * lift * (0.51 + 0.56 * load);
          a[k + 6] = kick * z - throwback * x;
          a[k + 7] = age;
          a[k + 8] =
            density *
            (pool ? 0.38 + load * 0.28 : 1) *
            (0.67 + Math.random() * 0.58);
          a[k + 9] = spread * (0.66 + Math.random() * 0.61);
          a[k + 10] = seed;
          a[k + 11] = fine ? (mist ? 0.28 : snow ? 0.73 : 1.15) : 0.03;
          a[k + 12] = color.r * brightness;
          a[k + 13] = color.g * brightness;
          a[k + 14] = color.b * brightness;
          a[k + 15] = (paved ? 0 : snow ? 3 : mist ? 2 : 1) + (fine ? 0.25 : 0);
          this.expires = Math.max(this.expires, this.clock - lag + age);
        }
      }
      if (changed) matrix.needsUpdate = true;
      // A dry contact must not consume the first burst on reaching gravel.
      else if (due) this.delay = 0;
    } else this.delay = 0;
    this.mesh.visible = this.clock < this.expires;
  }
}
