import * as T from "three";
import type { StageSelection } from "../rally-core/stages";
import type { daylight } from "./daylight";
import { valueNoise } from "./noise";

// Bake successive slices of the distant hills into one panorama at load time.
// The high passes reveal the skyline, while the playable slopes stay in 3D.
export function* createRange(
  s: StageSelection,
  light: ReturnType<typeof daylight>,
) {
  const north = s.region === "scotland",
    noise = valueNoise(north ? 377 : 83);
  const canvas = document.createElement("canvas"),
    width = (canvas.width = 1536),
    height = (canvas.height = 320);
  const ctx = canvas.getContext("2d")!,
    sky = ctx.createLinearGradient(0, 0, 0, 150);
  const haze = light.horizon;
  sky.addColorStop(0, light.zenith.clone().lerp(haze, 0.48).getStyle());
  sky.addColorStop(1, haze.getStyle());
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const rock = new T.Color(north ? 0x435974 : 0x634560).multiply(light.sky);
  const sun = new T.Color(north ? 0x819397 : 0xcf8967).multiply(light.sun);
  const snow = new T.Color(0xe3edff).multiply(light.sky);
  // Quantise once into small colour ramps instead of formatting a CSS
  // colour per sample on mobile.
  const palette = Array.from({ length: 3 }, (_, layer) =>
    Array.from({ length: 49 }, (_, depth) =>
      Array.from({ length: 32 }, (_, index) => {
        const facing = (index % 16) / 15;
        const colour = rock.clone().lerp(sun, facing * 0.89);
        if (index >= 16) colour.lerp(snow, 0.32 + facing * 0.64);
        return colour
          .lerp(haze, Math.min(1, 0.56 - layer * 0.17 + depth / 62))
          .getStyle();
      }),
    ),
  );
  for (let layer = 0; layer < 3; layer++) {
    // Interleave haze between ridges, leaving the closest crest crisp.
    if (layer > 0) {
      const mist = ctx.createLinearGradient(0, layer*41, 0, layer*41+80);
      mist.addColorStop(0, "transparent");
      mist.addColorStop(1, haze.getStyle());
      ctx.globalAlpha = s.weather==="fog" ? .52 : north ? .31 : .23;
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
    const seed = layer * 23,
      scale = north ? 139 : 102;
    // A lit face and a shaded face share a crest. Offset the strata in depth
    // for broken snow lines, spurs and the narrow gullies between them.
    for (let depth = 0; depth <= 48; depth++) {
      if (depth % 6 === 0) yield "Painting the skyline";
      let prior = 0;
      for (let x = 0; x < width; x += 2) {
        const u = (x + depth * 0.75) / scale,
          v = seed + depth * 0.009;
        const ridge =
          // Broad rounded shoulders in the Highlands and serrated granite
          // needles above the Bavella pass, confined to the distant atlas.
          Math.abs(noise(u, v)) * (north ? 82 : 97) +
          (north ? noise(u*.54, v)*13 : -18*Math.pow(1-Math.abs(noise(u*7,v*4)),5)) +
          noise(u * 3, v * 2) * 17 +
          noise(u * 9, v * 6) * 7 + Math.abs(noise(u * 16 + v, v * 9)) * 5 +
          noise(u * 32, v * 23) * 3;
        const y = Math.floor(19 + layer * 43 + ridge + depth * 3.5);
        const facing = T.MathUtils.smoothstep(
          (ridge - prior) * (light.direction.x > 0 ? 1 : -1),
          -3,
          3,
        );
        prior = ridge;
        const cap = north && y < (s.weather === "snow" ? 107 : 67) + noise(u * 9, v * 14) * 16;
        ctx.fillStyle =
          palette[layer][depth][Math.round(facing * 15) + (cap ? 16 : 0)];
        ctx.fillRect(x, y, 2, 9);
      }
    }
  }
  // A fine second tree line is baked into the existing skyline texture.
  ctx.fillStyle=rock.clone().lerp(haze,.48).getStyle();
  for(let x=0;x<width;x+=2){
    const y=Math.round(185+noise(x*.008,17)*26+noise(x*.037,8)*9);
    const h=Math.round(4+Math.abs(noise(x*.68,13))*13);
    ctx.fillRect(x,y-h,2,h+10);
    ctx.fillRect(x-1,y-h*.48,4,h*.6);
  }
  const fade = ctx.createLinearGradient(0, 0, 0, height);
  fade.addColorStop(0, "white");
  fade.addColorStop(0.46, "white");
  fade.addColorStop(1, "transparent");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  const depthShift = { value: 0 };
  const veil={value:0};
  // Place the skyline beyond the playable foreground, in camera space.
  // The terrain skirt fills the entire frame in the orthographic race view.
  const ridgeDepth = { value: 84 };
  const band = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.veil = veil;
    shader.uniforms.ridgeMist = { value: haze };
    shader.uniforms.rangeBand = band;
    shader.uniforms.ridgeDepth = ridgeDepth;
    shader.uniforms.depthShift = depthShift;
    shader.fragmentShader =
      "uniform vec3 ridgeMist; uniform float depthShift,veil;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        "diffuseColor *= texture2D(map,vMapUv+vec2(depthShift*(1.-smoothstep(.1,.86,vMapUv.y)),0.)); float fogBank=smoothstep(.25,.82,.47+.22*sin(vMapUv.x*17.+veil)+.14*cos(vMapUv.x*32.-veil*.7)-vMapUv.y*.24); diffuseColor.rgb=mix(diffuseColor.rgb,ridgeMist,fogBank*.31);",
      );
    shader.vertexShader =
      "uniform float rangeBand,ridgeDepth;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        "gl_Position=vec4(position.x,1.-(1.-position.y)*rangeBand,0.,1.); gl_Position.z=(projectionMatrix*vec4(0.,0.,-ridgeDepth,1.)).z;",
      );
  };
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -90;
  mesh.visible = false;
  function update(camera: T.Camera, grade: number,time=0,focus?: T.Vector3) {
    if (focus) {
      const m=camera.matrix.elements;
      const distance=(m[12]-focus.x)*m[8]+(m[13]-focus.y)*m[9]+(m[14]-focus.z)*m[10];
      ridgeDepth.value = distance + 22 / (camera as T.OrthographicCamera).zoom;
    }
    veil.value=time*.23;
    const reveal = T.MathUtils.smoothstep(grade, 2, 17);
    mesh.visible = reveal > 0;
    if (!mesh.visible) return;
    const m = camera.projectionMatrix.elements,
      aspect = m[5] / m[0];
    band.value = 0.17 + 0.115 * reveal;
    material.opacity =
      T.MathUtils.smoothstep(grade, 2, 12) * (s.weather === "fog" ? 0.9 : 0.98);
    map.repeat.x = T.MathUtils.clamp(aspect * 0.67, 0.28, 0.78);
    depthShift.value = T.MathUtils.clamp(
      (camera.position.x - camera.position.z) * 0.00024,
      -0.05,
      0.05,
    );
    map.offset.x =
      (1 - map.repeat.x) * 0.5 +
      (camera.position.x - camera.position.z) * 0.00025;
  }
  return { mesh, update };
}
