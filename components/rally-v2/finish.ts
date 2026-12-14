import * as T from "three";
import type { StageSelection } from "../rally/stages";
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
function fieldTexture() {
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
  const texture = new T.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const header = `
varying vec3 panelPoint;
varying vec3 stagePoint;
uniform sampler2D fieldMask;
uniform vec3 roadFilm, soilTint, skyTint, horizonTint, treeTint, solarAxis;
uniform float axleSize;
uniform float breeze, daylight;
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
  vec3 grain=texture2D(fieldMask,sprayUV*vec2(.24,.54)).gba;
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
  float coverage=.075*dusty+.93*smoothstep(.50,.92,loadMask)*smoothstep(.02,.42,debris);
  coverage+=speckle*smoothstep(.015,.33,debris)*(.51+skirt*.46);
  coverage*=1.-.91*smoothstep(.74,1.42,p.y);
  coverage*=smoothstep(.0,.32,sideFace+skirt+rear+.09);
  #ifdef RALLY_GLASS
    // Preserve the swept area of the front windscreen.
    coverage*=.5*(1.-smoothstep(.25,.82,p.z));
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
  vec4 cover=texture2D(fieldMask,clamp(.5+sampleXZ/224.,.001,.999));
  vec2 skyUV=ray.xz/(.46+abs(ray.y))*.48+vec2(breeze,.07);
  float cloud=smoothstep(.26,.78,texture2D(fieldMask,skyUV).g);
  float above=smoothstep(-.15,.12,ray.y);
  float crowns=smoothstep(.05,.8,cover.r+(.5-cover.b)*.24)*(1.-smoothstep(.52,.96,ray.y));
  vec3 sky=mix(horizonTint,skyTint,smoothstep(.0,.82,ray.y));
  sky=mix(sky,horizonTint*1.36,cloud*.76);
  sky=mix(sky,treeTint*(.55+.75*cover.g),crowns);
  float glint=pow(max(.0,dot(solarAxis,ray)),75.);
  vec3 reflected=mix(soilTint*.55,sky,above)+horizonTint*glint*1.85;
  float edge=1.-clamp(dot(normal,geometryViewDir),0.,1.);
  float fresnel=edge*edge*edge;
  #ifdef RALLY_GLASS
    float strength=.22+.47*fresnel;
  #else
    float strength=.041+.21*fresnel;
  #endif
  outgoingLight+=reflected*strength*daylight*(1.+waterFilm*.53)*(1.-coverage);
`;

export class StageFinish {
  readonly film: RoadFilm;
  readonly map = fieldTexture();
  private readonly uniforms;
  constructor(
    selection: StageSelection,
    stage: Terrain,
    sun: T.Vector3,
    horizon: T.Color,
    zenith: T.Color,
  ) {
    this.film = new RoadFilm(selection);

    const [r, g, b] =
      surfaces[stage][stage === "alpine" || stage === "mountain" ? 1 : 0];
    this.uniforms = {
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
  setTime(t: number) {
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
    const cx = (x / 224 + 0.5) * size,
      cy = (z / 224 + 0.5) * size,
      r = (radius * scale * size) / 224;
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
  bind(m: T.MeshStandardMaterial, glass: boolean) {
    m.customProgramCacheKey = () => (glass ? "rally-glass" : "rally-enamel");
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader =
        "varying vec3 panelPoint,stagePoint;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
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
