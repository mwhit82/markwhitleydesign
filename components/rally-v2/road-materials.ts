import { extraVerge, roadHalfWidth } from "../rally-core/course-width";
import * as T from "three";
import type { RallyWorld } from "./world";
import { valueNoise } from "./noise";
import { surfaces } from "./road";
import { courseScale } from "../rally-core/stages";
import { isScenic } from "./terrain";
import type { StageEnvironment } from "./stage-environment";
function roadFinish(road: T.Mesh, wet: boolean, mobile: boolean) {
  const mat = road.material as T.MeshStandardMaterial;
  mat.roughness = wet ? 0.57 : 0.94;
  mat.envMapIntensity = wet ? 0.52 : 0.13;
  if (mobile) return;
  const pixels = new Uint8Array(256 * 256 * 4);
  let seed = 173;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const grain = (seed >>> 24) / 255;
    pixels.set(
      [grain * 255, wet ? 48 + grain * 195 : 210 + grain * 45, 222, 255],
      i,
    );
  }
  const tex = new T.DataTexture(pixels, 256, 256);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(21, 20);
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  mat.bumpMap = tex;
  mat.bumpScale = wet ? 0.035 : 0.055;
  mat.roughnessMap = tex;
}

// The run-out extends beyond the main road texture. Give the existing ribbon
// its own baked shoulder and ruts so it doesn't light up like a white slab.
export function finishSurface(
  lane: RallyWorld["atmosphere"]["finishLane"],
  stage: keyof typeof surfaces,
  wet: boolean,
) {
  const [base, bank] = surfaces[stage];
  const width = 128,
    height = 256;
  const rgba = new Uint8Array(width * height * 4),
    noise = valueNoise(173);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const broad = noise(x * 0.09, y * 0.12),
        grit = noise(x, y);
      const offset = Math.abs((x + 0.5) / width - 0.5) * (2 * roadHalfWidth);
      const edge = T.MathUtils.smoothstep(
        offset - extraVerge + 0.34 * broad + 0.16 * grit,
        3.1,
        5.45,
      );
      const wear =
        1 - T.MathUtils.smoothstep(Math.abs(offset - 1 - 0.16 * broad), 0, 0.7);
      const grain = 12 * broad + 9 * grit - 14 * wear - (wet ? 16 : 0);
      for (let c = 0; c < 3; c++)
        rgba[i + c] = T.MathUtils.clamp(
          T.MathUtils.lerp(base[c], bank[c], edge) + grain,
          0,
          255,
        );
      rgba[i + 3] = 255 * (1 - edge) * T.MathUtils.smoothstep(y, 0, 25);
    }
  const map = new T.DataTexture(rgba, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  const count = lane.geometry.attributes.position.count;
  const uv = new T.BufferAttribute(new Float32Array(count * 2), 2);
  for (let i = 0; i < count; i++)
    uv.setXY(i, i % 2, Math.floor(i / 2) / (count / 2 - 1));
  lane.geometry.setAttribute("uv", uv);
  const mat = lane.material;
  mat.color.set(0xffffff);
  mat.map = map;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.roughness = wet ? 0.57 : 0.94;
  mat.envMapIntensity = wet ? 0.52 : 0.13;
  lane.receiveShadow = true;
}

export function prepareRoad(
  w: RallyWorld,
  road: T.Mesh,
  environment: StageEnvironment,
  lightTime: { value: number },
) {
  const stage = w.selection.stage,
    wet = w.selection.weather === "rain";
  roadFinish(road, wet, w.miniature.mobile);

  if (isScenic(stage)) {
    const layer = road.material as T.MeshStandardMaterial;
    const mobile = w.miniature.mobile;
    const extent = { value: courseScale(w.selection) };
    // Small, mipmapped aggregate for the close lens. This avoids enlarging
    // the whole course atlas and keeps the race path free of extra reads.
    const grit = new Uint8Array(256 * 256);
    let seed = 71;
    for (let i = 0; i < grit.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grit[i] = seed >>> 24;
    }
    const detail = new T.DataTexture(grit, 256, 256, T.RedFormat);
    detail.wrapS = detail.wrapT = T.RepeatWrapping;
    detail.generateMipmaps = true;
    detail.minFilter = T.LinearMipmapLinearFilter;
    detail.magFilter = T.LinearFilter;
    detail.needsUpdate = true;
    layer.addEventListener("dispose", () => detail.dispose());
    layer.customProgramCacheKey = () =>
      (wet ? "wet-gravel" : "dry-course") + (mobile ? "-mobile" : "");
    layer.onBeforeCompile = (shader) => {
      shader.uniforms.closeUp = environment.closeUp;
      shader.uniforms.aggregate = { value: detail };
      shader.uniforms.roadWear = { value: environment.tracks?.wear };
      shader.uniforms.elapsed = lightTime;
      shader.uniforms.rainDepth = environment.moisture;
      shader.uniforms.courseExtent = extent;
      // Read the baked hollows before moving cloud shadows or tyre marks
      // change the road colour. Rain can deepen the sheen but never move it.
      const wetSurface = wet
        ? `float wetPatch=1.-smoothstep(.012,.086,diffuseColor.g);
           shade*=1.-rainDepth*(.075+.08*wetPatch);`
        : "";
      // The base plane has only four vertices. Evaluate the same moving
      // cloud cover as the terrain using continuous world-space road UVs.
      shader.fragmentShader =
        "uniform bool closeUp; uniform sampler2D roadWear,aggregate; uniform float elapsed,rainDepth,courseExtent;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
            vec2 ground=(vMapUv-.5)*vec2(170.,-160.)*courseExtent;
            float shade=.90+.091*sin(ground.x*.087+ground.y*.17+elapsed*.24)+.04*cos(ground.y*.207-elapsed*.18);
            ${wetSurface}
            if(closeUp){
              float fine=texture2D(aggregate,ground*.27).r;
              float chips=texture2D(aggregate,ground.yx*.087).r;
              shade*=1.+(fine-.5)*.46+(chips-.5)*.24;
            }
            float pressed=texture2D(roadWear,vMapUv).r;
            shade*=1.-pressed*.35;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.084,.039,.018),rainDepth*pressed*.42);
            diffuseColor.rgb*=shade;`,
        );
      if (wet && mobile)
        shader.fragmentShader = shader.fragmentShader.replace(
          "diffuseColor.rgb*=shade;",
          `diffuseColor.rgb*=shade;
           diffuseColor.rgb+=vec3(.016,.026,.038)*wetPatch*wetPatch*(.35+.65*rainDepth)*shade;`,
        );
      if (wet && !mobile)
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
            // Darker pockets in the baked gravel catch a broken sky reflection.
            float film=wetPatch*(1.-.24*texelRoughness.r)*(.55+.45*rainDepth);
            roughnessFactor=mix(.69,roughnessFactor*.56,film);
            totalEmissiveRadiance+=vec3(.043,.064,.086)*film*film*shade;`,
        );
    };
  }
  if (w.selection.weather === "snow") {
    const layer = road.material as T.MeshStandardMaterial;
    const previous = layer.onBeforeCompile;
    const cacheKey = layer.customProgramCacheKey();
    layer.customProgramCacheKey = () => cacheKey + "-snowfall";
    layer.onBeforeCompile = (shader, renderer) => {
      previous.call(layer, shader, renderer);
      shader.uniforms.powder = environment.powder;
      shader.fragmentShader =
        "uniform float powder;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `
          #include <color_fragment>
          float bank=smoothstep(.23,.73,diffuseColor.b);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.87,.94),powder*(.12+.38*bank));`,
        );
    };
  }
}
export function shadeCrests(road: T.Mesh) {
  // Bake the exposure difference between the high crest and the shaded
  // approach, fading back to the flat road at each seam.
  const { position, normal } = road.geometry.attributes;
  const shades = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const lift = T.MathUtils.smoothstep(position.getZ(i), 0.05, 4.8);
    const along = normal.getX(i) * 0.66 + normal.getY(i) * 0.74;
    const gain = 1 + lift * (0.12 + along * 0.53);
    shades.setXYZ(i, gain, gain, gain);
  }
  road.geometry.setAttribute("color", shades);
  (road.material as T.MeshStandardMaterial).vertexColors = true;
}
