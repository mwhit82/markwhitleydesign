import * as T from "three";
import { courseScale, type StageSelection } from "../rally-core/stages";
import { surfaces } from "./road";
import { valueNoise } from "./noise";

type Terrain = keyof typeof surfaces;
const clamp = T.MathUtils.clamp;

// The deposited layer stays on the car when the wheels leave the surface.
// Separate water from solids: a ford can rinse dust and leave a wet sheen.
export class RoadFilm {
  readonly state = new T.Vector3(); // road dirt, snow, wetness
  constructor(private selection: StageSelection) {
    this.reset();
  }
  reset() {
    this.state.set(0, 0, this.selection.weather === "rain" ? 0.45 : 0);
  }
  advance(
    dt: number,
    speed: number,
    slip: number,
    verge: boolean,
    water: boolean,
    airborne: boolean,
  ) {
    if (dt <= 0) return;
    const f = this.state;
    const rain = this.selection.weather === "rain";
    const snow =
      this.selection.stage === "alpine" || this.selection.weather === "snow";
    const tarmac = this.selection.stage === "mountain";
    const wet = water && !airborne;
    f.z = T.MathUtils.damp(f.z, wet ? 1 : rain ? 0.45 : 0, wet ? 13 : 0.26, dt);
    if (airborne || speed <= 1) return;
    const metres = speed * dt;
    if (wet) {
      f.x *= Math.exp(-metres * 0.064);
      f.y *= Math.exp(-metres * 0.12);
      return;
    }
    const disturbed =
      metres * (1 + Math.min(1.4, slip * 0.16)) * (verge ? 1.9 : 1);
    const pickup = snow
      ? 0.00018
      : tarmac && !verge
        ? 0.00032
        : rain
          ? 0.0038
          : 0.0022;
    f.x = clamp(1 - (1 - f.x) * Math.exp(-pickup * disturbed), 0, 1);
    if (snow) f.y = clamp(1 - (1 - f.y) * Math.exp(-0.0032 * disturbed), 0, 1);
  }
}

// R is a plan of the actual tree crowns and large props. GBA are tileable
// noise fields sampled independently in sky and body space. One 256 KiB
// texture serves the entire stage, including every car in the garage.
const size = 256;
let baseNoise: Uint8Array | undefined;
function bakeNoise() {
  const pixels = new Uint8Array(size * size * 4);
  const n = valueNoise(803);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4;
      pixels[i + 1] =
        128 +
        68 * n(x / 32, y / 32, 7) +
        34 * n(x / 8, y / 8, 31) +
        18 * n(x / 2, y / 2, 127);
      pixels[i + 2] = 128 + 124 * n(x, y);
      pixels[i + 3] =
        128 + 83 * n(x / 4, y / 4, 63) + 39 * n(x / 2, y / 2, 127);
    }
  return pixels;
}
function fieldTexture() {
  // The red channel changes with every stage. Copy before stamping props.
  const pixels = (baseNoise ??= bakeNoise()).slice();
  const texture = new T.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Both blades follow the curved pane using the UVs exported by Blender.
export function sweep(weather: StageSelection["weather"], seconds: number) {
  const rate = weather === "rain" ? 1.28 : weather === "snow" ? 0.81 : 0;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * rate * seconds);
}

const header = `
varying vec3 panelPoint;
varying vec3 stagePoint;
uniform sampler2D fieldMask;
uniform vec3 roadFilm, soilTint, skyTint, horizonTint, treeTint, solarAxis;
uniform float axleSize, canopySpan;
#ifdef RALLY_GLASS
varying vec2 pane;
uniform float bladeSweep, precipitation;
#endif
uniform float breeze, daylight, showroom;
`;
// Object-space projection keeps splashes continuous across livery UV seams.
const deposits = `
  vec3 p=panelPoint;
  float side=abs(p.x);
  float sideFace=smoothstep(.49,.83,side);
  float rear=1.-smoothstep(-2.05,-.65,p.z);
  float trailing=axleSize-p.z;
  float fan=exp(-abs(trailing-.51)*1.36)+exp(-abs(p.z+axleSize+.43)*2.1);
  vec2 sprayUV=vec2(p.z+.43*p.x,p.y-.19*trailing+.12*p.x);
  // Switch to a plan projection over the bonnet and roof so the
  // splatter has area even where panel height barely changes.
  float topPanel=smoothstep(.65,1.02,p.y)*(1.-smoothstep(.6,.92,side));
  vec2 uvFilm=mix(sprayUV*vec2(.24,.54),p.zx*vec2(.34,.41),topPanel);
  vec3 grain=texture2D(fieldMask,uvFilm).gba;
  float fleck=texture2D(fieldMask,vec2(p.x+p.z*.54,p.y-.12*p.z)*.89).b;
  float debris=roadFilm.x+roadFilm.y;
  float patchiness=(grain.x-.5)*1.06+(grain.z-.5)*.73;
  float skirt=1.-smoothstep(.26,1.12,p.y);
  float spray=skirt*.7+sideFace*fan*.31+rear*.27+patchiness;
  float dusty=smoothstep(.02,.87,debris);
  // Real flecks obscure paint locally. Increasing their density rather
  // than tinting the whole panel avoids mixing blue paint into brown mud.
  float speckle=smoothstep(.67,.83,grain.y*.67+fleck*.33);
  float loadMask=spray+.46*(dusty-.7)+.28*(grain.y-.5);
  // Directional tails from the two wheel arches with dry paint between.
  float thrown = sideFace * fan * smoothstep(.46,.85,grain.z+.15*fleck);
  float coverage=.075*dusty+.93*smoothstep(.50,.92,loadMask)*smoothstep(.02,.42,debris);
  coverage+=.38*dusty*thrown;
  coverage+=speckle*smoothstep(.015,.33,debris)*(.51+skirt*.46);
  // Preserve a thin, broken veil on high panels and collect powder on
  // the roof, bonnet and boot. The heaviest deposits stay at sill height.
  float upper=smoothstep(.58,1.38,p.y);
  float powder=roadFilm.y/max(.001,debris);
  float settled=smoothstep(.22,.78,grain.x*.75+grain.z*.25);
  coverage*=1.-upper*.61;
  coverage+=dusty*(.045+.17*settled+.41*powder*settled)*(.54+.46*upper);
  coverage+=topPanel*dusty*0.32*smoothstep(.68,.87,grain.z);
  #ifdef RALLY_GLASS
    coverage*=.55;
    float blade=0.;
    float glint=0.;
    if (pane.y<.9999 && p.z>0.) {
      vec2 uv=vec2(pane.x*1.8,pane.y);
      // Two parallel arms, resting below the driver's sightline.
      float angle=.095+1.34*bladeSweep;
      vec2 axis=vec2(cos(angle),sin(angle));
      float cleared=0.;
      for(int j=0;j<2;j++){
        vec2 d=uv-vec2(.052+.86*float(j),.036);
        float along=dot(d,axis);
        float across=dot(d,vec2(-axis.y,axis.x));
        float aa=clamp(fwidth(across)*.55,.002,.04);
        float radius=length(d);
        float swept=smoothstep(.09,.14,radius)*(1.-smoothstep(.73,.76,radius))
                    *smoothstep(.10,.16,d.x/max(radius,.001))*step(.0,d.y);
        cleared=max(cleared,swept);
        float width=mix(.011,.023,smoothstep(.11,.15,along));
        float segment=step(0.,along)*(1.-smoothstep(.727,.75,along));
        blade=max(blade,segment*(1.-smoothstep(width-aa,width+aa,abs(across))));
        glint=max(glint,segment*(1.-smoothstep(.001,.006+aa,abs(across-.012))));
      }
      coverage=(coverage+.18*precipitation*settled)*(1.-cleared*.96);
    }
    diffuseColor.a=mix(diffuseColor.a,1.,max(blade,coverage));
  #endif
  coverage=min(.995,coverage);
  vec3 grit=mix(soilTint,vec3(.72,.82,.93),roadFilm.y/max(.001,debris));
  grit*=.56+.69*grain.x+.41*grain.y;
  float waterFilm=roadFilm.z*(.54+.46*grain.z);
  diffuseColor.rgb=mix(diffuseColor.rgb,grit*(1.-.33*waterFilm),coverage);
  roughnessFactor=mix(roughnessFactor,.92,coverage)*(1.-.4*waterFilm);
  metalnessFactor*=1.-coverage;
`;

// Project a reflection ray onto the stage canopy and a distant sky layer.
// This provides parallax on glass without capturing six scene views per frame.
const highlights = `
  vec3 ray=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,normal),viewMatrix);
  vec2 sampleXZ=stagePoint.xz+ray.xz*(6.8/max(.22,ray.y+.12));
  vec4 cover=texture2D(fieldMask,clamp(.5+sampleXZ/canopySpan,.001,.999));
  vec2 skyUV=ray.xz/(.46+abs(ray.y))*.48+vec2(breeze,.07);
  float cloud=smoothstep(.26,.78,texture2D(fieldMask,skyUV).g);
  float above=smoothstep(-.15,.12,ray.y);
  float crowns=smoothstep(.05,.8,cover.r+(.5-cover.b)*.24)*(1.-smoothstep(.52,.96,ray.y));
  vec3 sky=mix(horizonTint,skyTint,smoothstep(.0,.82,ray.y));
  sky=mix(sky,horizonTint*1.36,cloud*.76);
  sky=mix(sky,treeTint*(.55+.75*cover.g),crowns);
  float alignment=max(.0,dot(solarAxis,ray));
  float solarGlint=.8*pow(alignment,115.)+.2*pow(alignment,16.);
  sky+=horizonTint*.18*pow(max(0.,1.-abs(ray.y)),6.)*(1.-crowns);
  vec3 reflected=mix(soilTint*.55,sky,above)+horizonTint*solarGlint*1.85;
  float edge=1.-clamp(dot(normal,geometryViewDir),0.,1.);
  float fresnel=edge*edge*edge;
  #ifdef RALLY_GLASS
    float strength=.245+.50*fresnel;
    // Thin reflected horizon and the darker edge of the laminated pane.
    reflected+=horizonTint*(1.-smoothstep(.0,.085,abs(ray.y-.065)))*.32*(1.-crowns);
    outgoingLight*=1.-.19*edge;
  #else
    float strength=.074+.32*fresnel;
    reflected+=skyTint*.22*fresnel*(1.-crowns);
  #endif
  // A broad strip of sky rolls across clearcoat as the garage lens orbits.
  if(showroom>0.){
    float strip=1.-smoothstep(.015,.115,abs(ray.y-.38-.16*ray.x));
    reflected+=mix(skyTint,vec3(1.),.56)*strip*(1.-crowns*.76)*.87;
  }
  outgoingLight+=reflected*strength*daylight*(1.+waterFilm*.53)*(1.-coverage);
  #ifdef RALLY_GLASS
    outgoingLight=mix(outgoingLight,vec3(.005+.085*glint*daylight),blade);
  #endif
`;

export class StageFinish {
  readonly film: RoadFilm;
  readonly map = fieldTexture();
  private readonly uniforms;
  private readonly canopySpan: number;
  constructor(
    private selection: StageSelection,
    stage: Terrain,
    sun: T.Vector3,
    horizon: T.Color,
    zenith: T.Color,
    private lamps?: T.DataTexture,
    private span = 208,
  ) {
    this.film = new RoadFilm(selection);
    this.canopySpan = 224 * courseScale(selection);

    const [r, g, b] =
      surfaces[stage][stage === "alpine" || stage === "mountain" ? 1 : 0];
    this.uniforms = {
      canopySpan: { value: this.canopySpan },
      showroom: { value: 0 },
      bladeSweep: { value: 0 },
      precipitation: {
        value:
          selection.weather === "rain" || selection.weather === "snow" ? 1 : 0,
      },
      fieldMask: { value: this.map },
      roadFilm: { value: this.film.state },
      soilTint: {
        value: new T.Color().setRGB(
          r / 255,
          g / 255,
          b / 255,
          T.SRGBColorSpace,
        ),
      },
      treeTint: {
        value: new T.Color(
          {
            forest: 0x1d3423,
            desert: 0x9d5036,
            alpine: 0x526b78,
            mountain: 0x743918,
          }[stage],
        ),
      },
      skyTint: { value: zenith },
      horizonTint: { value: horizon },
      solarAxis: { value: sun.clone().normalize() },
      axleSize: { value: 1.33 },
      daylight: {
        value:
          selection.timeOfDay === "night"
            ? 0.075
            : selection.weather === "rain"
              ? 0.83
              : 1,
      },
      breeze: { value: 0 },
    };
  }

  setAxle(distance: number) {
    this.uniforms.axleSize.value = distance;
  }
  setTime(t: number, bladeTime = t, garage = false) {
    this.uniforms.showroom.value = garage ? 1 : 0;
    this.uniforms.bladeSweep.value = sweep(this.selection.weather, bladeTime);
    this.uniforms.breeze.value = t * 0.0035;
  }
  // Stamp the original static placements once, before mobile visibility culling.
  addProp(key: string, x: number, z: number, scale: number) {
    const radius = /^(beech|maple|frost|fir)$/.test(key)
      ? 2.55
      : /^(workshop|lodge|chalet|mesa)$/.test(key)
        ? 4.6
        : /^(granite|saguaro|sandstone|snowrock)$/.test(key)
          ? 1.18
          : 0;
    if (!radius) return;
    const pixels = this.map.image.data!;
    const cx = (x / this.canopySpan + 0.5) * size,
      cy = (z / this.canopySpan + 0.5) * size,
      r = (radius * scale * size) / this.canopySpan;
    for (
      let j = Math.max(0, Math.floor(cy - r));
      j <= Math.min(size - 1, cy + r);
      j++
    )
      for (
        let i = Math.max(0, Math.floor(cx - r));
        i <= Math.min(size - 1, cx + r);
        i++
      ) {
        const d = ((i - cx) ** 2 + (j - cy) ** 2) / (r * r);
        const k = (i + j * size) * 4;
        pixels[k] = Math.max(pixels[k], Math.min(255, (1 - d) * 495));
      }
  }
  // Apply after the procedural spokes. Sample in rotating wheel space
  // so packed tread and flecks turn with each hub, even under spoke blur.
  bindWheel(m: T.MeshStandardMaterial, rim: boolean) {
    const compile = m.onBeforeCompile;
    m.customProgramCacheKey = () =>
      rim ? "rally-coated-rim" : "rally-coated-tyre";
    m.onBeforeCompile = (shader, renderer) => {
      compile.call(m, shader, renderer);
      const { roadFilm, soilTint, fieldMask } = this.uniforms;
      Object.assign(shader.uniforms, { roadFilm, soilTint, fieldMask });
      shader.vertexShader =
        "varying vec3 wheelPoint;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n wheelPoint=position;",
        );
      shader.fragmentShader =
        `
        varying vec3 wheelPoint;
        uniform vec3 roadFilm,soilTint;
        uniform sampler2D fieldMask;
      ` +
        shader.fragmentShader.replace(
          "#include <metalnessmap_fragment>",
          `
        #include <metalnessmap_fragment>
        vec2 facePoint=${rim ? "wheelPoint.xy" : "wheelPoint.yz"};
        float edge=smoothstep(.18,.32,length(facePoint));
        vec3 grain=texture2D(fieldMask,facePoint*.94${rim ? "" : "+wheelPoint.x*vec2(.47,.86)"}).gba;
        float debris=roadFilm.x+roadFilm.y;
        float loaded=1.-exp(-4.2*debris);
        float gritMask=smoothstep(.23,.83,grain.x*.65+grain.z*.35+.23*loaded-.12);
        float bead=1.-smoothstep(.0,.045,abs(length(facePoint)-.27));
        float cover=min(.98,loaded*(.23+.74*gritMask)*(.45+.67*edge+.21*bead));
        vec3 dirt=mix(soilTint,vec3(.72,.82,.93),roadFilm.y/max(.001,debris));
        diffuseColor.rgb=mix(diffuseColor.rgb,dirt*(.47+.57*grain.y)*(1.-.36*roadFilm.z),min(.96,cover));
        roughnessFactor=mix(roughnessFactor,.88,cover)*(1.-.35*roadFilm.z);
        metalnessFactor*=1.-cover;
      `,
        );
    };
  }

  bind(m: T.MeshStandardMaterial, glass: boolean) {
    m.customProgramCacheKey = () =>
      (glass ? "rally-glass" : "rally-enamel") +
      (this.lamps ? "-floodlit" : "");
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      if (this.lamps) {
        shader.uniforms.stageLights = { value: this.lamps };
        shader.uniforms.stageSpan = { value: this.span };
        shader.fragmentShader =
          "uniform sampler2D stageLights; uniform float stageSpan;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `vec3 pool=texture2D(stageLights,.5+stagePoint.xz/stageSpan).rgb;
           float up=max(0.,transformDirectionByInverseViewMatrix(normal,viewMatrix).y);
           outgoingLight+=pool*(diffuseColor.rgb*(.23+.84*up)+vec3(.12)*pow(up,8.));
           #include <opaque_fragment>`,
          );
      }
      shader.vertexShader =
        (glass ? "varying vec2 pane;\n" : "") +
        "varying vec3 panelPoint,stagePoint;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        ${glass ? "pane=uv;" : ""}
        panelPoint=position;
        stagePoint=(modelMatrix*vec4(position,1.)).xyz;
      `,
        );
      shader.fragmentShader =
        (glass ? "#define RALLY_GLASS\n" : "") +
        header +
        shader.fragmentShader
          .replace(
            "#include <metalnessmap_fragment>",
            "#include <metalnessmap_fragment>\n" + deposits,
          )
          .replace(
            "#include <lights_physical_fragment>",
            `
          #include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat*=1.-coverage;
          #endif
        `,
          )
          .replace(
            "#include <opaque_fragment>",
            highlights + "\n#include <opaque_fragment>",
          );
    };
  }
  dispose() {
    this.map.dispose();
  }
}
