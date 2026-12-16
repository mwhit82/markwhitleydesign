import * as T from "three";
import { windScale } from "./air";
import type { StageSelection } from "../rally-core/stages";
import { shadeDirect } from "./undergrowth";

type FieldLighting = {
  mobile: boolean;
  weather: StageSelection["weather"];
  timeOfDay: StageSelection["timeOfDay"];
  reduced: boolean;
  extent: number;
  powder: { value: number };
  wear?: T.DataTexture;
  cloudTime: { value: number };
  wind: { value: number };
  driver: { value: T.Vector3 };
  exposure: { value: T.Vector3 };
  trail: { value: T.Vector4[] };
};
function shadeEarth(
  earth: T.MeshStandardMaterial,
  { mobile, weather, wear, extent, powder, cloudTime }: FieldLighting,
) {
  earth.onBeforeCompile = (shader) => {
    if (wear && weather === "rain") {
      // The earth extends beyond the road texture. Sample once per terrain
      // vertex, so leaving the verge leaves a broad, soft patch of mud.
      shader.uniforms.vergeWear = { value: wear };
      shader.uniforms.vergeScale = { value: extent };
      shader.vertexShader =
        "uniform sampler2D vergeWear; uniform float vergeScale;\n" +
        shader.vertexShader.replace(
          "#include <color_vertex>",
          `
          #include <color_vertex>
          vec2 roadUV=.5+position.xz/(vec2(170.,-160.)*vergeScale);
          float mud=texture2D(vergeWear,clamp(roadUV,.005,.995)).r;
          vColor.rgb=mix(vColor.rgb,vec3(.094,.049,.023),mud*.82);`,
        );
    }
    if (weather === "snow") {
      shader.uniforms.powder = powder;
      shader.vertexShader =
        "uniform float powder;\n" +
        shader.vertexShader.replace(
          "#include <color_vertex>",
          `
          #include <color_vertex>
          vColor.rgb=mix(vColor.rgb,vec3(.79,.85,.92),.36*powder*smoothstep(.2,.72,vColor.b));`,
        );
    }
    if (mobile) shader.fragmentShader = shadeDirect(shader.fragmentShader);
    shader.uniforms.drift = cloudTime;
    shader.vertexShader =
      "uniform float drift;\n" +
      shader.vertexShader.replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        vec3 groundPos=(modelMatrix*vec4(position,1.)).xyz;
        vColor.rgb*=.90+.091*sin(groundPos.x*.087+groundPos.z*.17+drift*.24)+.04*cos(groundPos.z*.207-drift*.18);
      `,
      );
  };
  // A wet stage can also run without a wear texture.
  const variant = weather === "rain" && wear ? "rain-wear" : weather;
  earth.customProgramCacheKey = () => "field-" + mobile + "-" + variant;
  earth.needsUpdate = true;
}
// Both passes must sample the same tree, otherwise each shadow shows all 16.
const tile = (source: string) =>
  "attribute float variation;\n" +
  source.replace(
    "#include <uv_vertex>",
    "#include <uv_vertex>\n vMapUv=(vMapUv+vec2(mod(variation,4.),floor(variation/4.)))*.25;",
  );

export function fieldMaterials(
  earth: T.MeshStandardMaterial,
  lighting: FieldLighting,
) {
  shadeEarth(earth, lighting);
  const { mobile, weather, timeOfDay, reduced, wind, driver, exposure, trail } =
    lighting;
  // Matte roadside surfaces only need diffuse lighting on mobile.
  // Keep the car, road, glass and water on their full materials.
  const matte = (roughness: number) =>
    mobile
      ? new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          roughness,
        });
  const windPower = {
    value: reduced ? 0 : windScale(weather),
  };
  const gustShader = `uniform float windPower;
      float gustAt(vec2 p, float time){
        float phase=dot(p,vec2(.135,.042));
        return windPower*(.53+.46*sin(time*1.35-phase)+.28*sin(time*2.17-phase*1.8));
      }
    `;
  const leaf = matte(0.92);
  leaf.onBeforeCompile = (shader) => {
    shader.uniforms.windPower = windPower;
    shader.uniforms.breeze = wind;
    shader.uniforms.exposure = exposure;
    shader.uniforms.trail = trail;
    shader.uniforms.driver = driver;
    shader.vertexShader =
      gustShader +
      "uniform vec3 driver; uniform float breeze; uniform vec4 trail[4]; uniform vec3 exposure;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 rel=instanceMatrix[3].xyz-driver;
        // The garage and race use different orthographic camera angles.
        vec3 delta=mat3(viewMatrix)*(rel+vec3(0.,3.,0.));
        if(position.y>1.6&&delta.z>0.) transformed*=smoothstep(2.8,6.5,length(delta.xy));
        // Bend in the direction of travel and outwards from the wheel line.
        // Project back through the rotated instance axes so neighbouring tufts
        // planted at different angles all part in the same world direction.
        if(dot(rel.xz,rel.xz)<400. && position.y>0.){
          float strongest=0.;
          vec2 push=vec2(0.);
          for(int i=0;i<3;i++){
            vec4 a=trail[i], b=trail[i+1];
            if(b.w<=0.) continue;
            vec2 path=a.xy-b.xy;
            float len2=max(.001,dot(path,path));
            float u=clamp(dot(instanceMatrix[3].xz-b.xy,path)/len2,0.,1.);
            vec2 away=instanceMatrix[3].xz-mix(b.xy,a.xy,u);
            float age=breeze-mix(b.z,a.z,u);
            float force=b.w*(1.-smoothstep(.64,10.,dot(away,away)))*(1.-smoothstep(.04,.49,age));
            if(force>strongest){
              strongest=force;
              vec2 dir=path*inversesqrt(len2);
              push=(dir*.78+away*.63)*force*(cos(age*10.)-.16*sin(age*18.));
            }
          }
          float stem=min(position.y,.85);
          transformed.xz+=vec2(dot(instanceMatrix[0].xz,push),dot(instanceMatrix[2].xz,push))*stem;
          transformed.y-=stem*strongest*.56;
        }
        float gust=gustAt(instanceMatrix[3].xz,breeze);
        float blade=max(position.y,0.);
        vec2 bend=vec2(gust,.31*gust+.16*sin(breeze*2.6+instanceMatrix[3].z)*windPower);
        transformed.xz+=vec2(dot(instanceMatrix[0].xz,bend),dot(instanceMatrix[2].xz,bend))*blade*.12;
        transformed.y-=min(blade,.8)*gust*gust*.055;
        // Short shutter smear on peripheral leaves only, in the existing draw.
        vec4 view=projectionMatrix*vec4(delta,1.);
        float rim=smoothstep(.56,1.,max(abs(view.x),abs(view.y)));
        vec2 movement=exposure.xz*rim*min(.85,blade);
        transformed.xz-=vec2(dot(instanceMatrix[0].xz,movement),dot(instanceMatrix[2].xz,movement));
      `,
      );
  };
  const still = matte(0.81);
  // Clear the sightline for buildings and cliffs too. Only the foreground
  // fragments over the car dissolve, leaving collision geometry untouched.
  still.onBeforeCompile = (shader) => {
    shader.uniforms.driver = driver;
    shader.vertexShader =
      "uniform vec3 driver; varying vec3 toCar;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n toCar=mvPosition.xyz-(viewMatrix*vec4(driver+vec3(0.,.8,0.),1.)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 toCar;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        if(toCar.z>-.25){
          float radius=length(toCar.xy);
          float mask=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          if(smoothstep(2.65,3.7,radius)<=mask)discard;
        }`,
      );
  };
  // The Blender cabin mesh has separate glass panels and timber mullions.
  // Keep the existing instance batches, varying the occupied rooms per lodge.
  const cabin =
    timeOfDay === "night" || timeOfDay === "sunset" ? matte(0.81) : still;
  if (cabin !== still) {
    cabin.onBeforeCompile = (shader, renderer) => {
      still.onBeforeCompile(shader, renderer);
      shader.vertexShader =
        "varying float room;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 a=abs(position);
          bool pane=abs(a.z-2.155)<.002 || abs(a.x-2.78)<.002 ||
            (abs(a.x-2.79)<.002 && a.y>3.) || abs(a.z-2.16)<.002;
          float seed=dot(instanceMatrix[3].xz,vec2(.31,.63))+
            floor(position.x+.5)*.35+floor(position.z+.5)*.61;
          room=pane ? .15+.85*smoothstep(-.85,.42,sin(seed)) : 0.;`,
        );
      shader.fragmentShader =
        "varying float room;\n" +
        shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.55,.71,.24)*room;",
        );
    };
  }
  const moving = matte(0.79);
  const marshal = matte(0.75);
  marshal.onBeforeCompile = (shader) => {
    shader.uniforms.driver = driver;
    shader.uniforms.clock = wind;
    shader.vertexShader =
      "uniform vec3 driver;uniform float clock;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      vec3 at=instanceMatrix[3].xyz;
      float nearby=1.-smoothstep(9.,30.,distance(driver.xz,at.xz));
      float phase=clock*5.6+at.x+.73*at.z;
      if(position.x>=-.04&&position.y>1.1){
        float angle=-.23+nearby*.43*sin(phase);
        transformed.xy=vec2(0.,1.23)+mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(position.xy-vec2(0.,1.23));
        transformed.z+=max(0.,position.x)*(.12+.18*nearby)*sin(phase*1.7-position.x*3.);
      }`,
      );
  };
  moving.onBeforeCompile = (shader) => {
    shader.uniforms.driver = driver;
    shader.uniforms.clock = wind;
    shader.vertexShader =
      "uniform vec3 driver;uniform float clock;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
       vec3 p=instanceMatrix[3].xyz;
       float proximity=1.-smoothstep(7.,36.,length(driver.xz-p.xz));
       float phase=clock*5.+p.x*1.62+p.z;
       float gust=1.+.28*sin(clock*1.35-.135*p.x-.042*p.z);
       if(position.y>2.){
         transformed.z+=position.x*(.19*gust*sin(phase+position.x*3.)+.27*proximity);
         transformed.y+=position.x*.12*cos(phase*.76);

       }else if(position.y<1.98){
         vec2 look=normalize((driver-p).xz+vec2(.001));
         float a=dot(look,normalize(instanceMatrix[0].xz))*.94*proximity;
         transformed.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*transformed.xz;
         transformed.y+=.11*max(0.,sin(phase*1.65+proximity))*proximity;
       }`,
      );
  };

  function canopy(map: T.Texture, color: T.ColorRepresentation) {
    const material = new T.MeshBasicMaterial({
      map,
      alphaTest: 0.33,
      side: T.DoubleSide,
      color,
      toneMapped: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.windPower = windPower;
      shader.uniforms.breeze = wind;
      shader.uniforms.driver = driver;
      shader.vertexShader =
        gustShader +
        "uniform float breeze;uniform vec3 driver;\n" +
        tile(shader.vertexShader)
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
              vec3 origin=instanceMatrix[3].xyz;
              float gust=gustAt(origin.xz,breeze);
              vec2 sway=(viewMatrix*vec4(1.,0.,.31,0.)).xy;
              transformed.xy+=uv.y*uv.y*(sway*gust*.44+vec2(.084*sin(breeze*2.4+origin.z)*windPower,0.));
              vColor.rgb*=.92+.075*sin(origin.x*.087+origin.z*.17+breeze*.24)+.04*cos(origin.z*.207-breeze*.18);
              // Ground occlusion and warm sunlit tips across a crown. Keep
              // the trunk fixed while varying the taper higher in the tree.
              float crown=smoothstep(.23,.87,uv.y);
              vColor.rgb*=mix(vec3(.69,.75,.82),vec3(1.17,1.11,1.02),crown);
              transformed.x*=1.+.13*sin(variation*4.13)*crown;
              transformed.x+=crown*crown*.31*cos(variation*1.7);
              vec3 delta=mat3(viewMatrix)*(origin-driver-vec3(0.,.75,0.));
              float size=length(instanceMatrix[1].xyz);
              float cover=delta.z>0.?smoothstep(2.8,3.2+4.5*size,length(delta.xy)):1.;
              transformed*=cover;
              // The Cycles plates were baked at 42 degrees elevation.
              // Anchor the painted root to the terrain even on low replay passes.
              float tilt=clamp(viewMatrix[1].y,.38,1.);
              transformed.y=(transformed.y+2.96*cover)*(.75+.25*tilt/.74);
            `,
          )
          .replace(
            "#include <project_vertex>",
            `vec4 mvPosition = modelViewMatrix * vec4(origin-vec3(0.,4.*size,0.),1.);
               mvPosition.xy+=size*transformed.xy;
               mvPosition.z+=size*4.*viewMatrix[1].z;
               gl_Position=projectionMatrix*mvPosition;`,
          );
    };
    const shadow = new T.MeshDepthMaterial({
      map,
      alphaTest: material.alphaTest,
      depthPacking: T.RGBADepthPacking,
    });
    shadow.onBeforeCompile = (shader) => {
      shader.vertexShader = tile(shader.vertexShader);
    };
    material.addEventListener("dispose", () => shadow.dispose());

    return { material, shadow };
  }
  return { matte, leaf, still, cabin, moving, marshal, canopy };
}
