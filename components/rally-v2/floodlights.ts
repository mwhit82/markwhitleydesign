import { extraVerge } from "../rally-core/course-width";
import * as T from "three";
import { stageRoute } from "./stage-route";
import { Model } from "./park";

type Point = { x: number; z: number };
type Tower = Point & {
  y: number;
  angle: number;
  length: number;
  warm: boolean;
  power: number;
};
type Obstacle = Point & { radius: number };

// Walk by distance so short courses, long climbs and custom routes have
// comparable spacing. Try the outside of the bend first, then the other bank.
export function planLights(
  points: T.Vector3[],
  obstacles: Obstacle[],
  ground: (x: number, z: number) => number,
) {
  const index = stageRoute(points);
  const towers: Tower[] = [];
  let distance = 0,
    next = 3;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    distance += p.distanceTo(points[i - 1]);
    if (distance < next && i < points.length - 4) continue;
    const a = points[Math.max(0, i - 5)],
      b = points[Math.min(points.length - 1, i + 5)];
    const angle = Math.atan2(b.x - a.x, b.z - a.z);
    const turn = (b.x - p.x) * (p.z - a.z) - (b.z - p.z) * (p.x - a.x);
    const bend = Math.abs(turn) > a.distanceTo(b) ** 2 * 0.042;
    const first = bend ? -Math.sign(turn) : towers.length % 2 ? 1 : -1;
    for (const side of [first, -first]) {
      const facing = angle - (side * Math.PI) / 2;
      const reach = throwDistance + Math.sin(i * 1.32) * 0.65;
      const x = p.x - Math.sin(facing) * reach,
        z = p.z - Math.cos(facing) * reach;
      if (
        index.nearest(x, z).distance < extraVerge + 7.5 ||
        obstacles.some(
          (o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.radius + 2.3) ** 2,
        ) ||
        towers.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < 12 ** 2)
      )
        continue;
      const y = ground(x, z),
        rise = ground(p.x, p.z) - y;
      if (Math.abs(rise) > 6) continue;
      towers.push({
        x,
        y,
        z,
        angle: facing,
        length: 8.4 + rise,
        warm: towers.length % 5 === 2,
        power: bend ? 1 : 0.88,
      });
      next = distance + (bend ? 18 : 24) + 3 * Math.sin(i * 0.31);
      break;
    }
  }
  return towers;
}

// The mast foot is buried 18 cm. The lamp optical axis, shaft and
// baked pool all point at the same spot on the road.
const drop = 8.4 - 0.18;
const throwDistance = 8.6 + extraVerge;
const tilt = Math.atan2(drop, throwDistance);
const size = 384;
// One shared irradiance map, generated only during night stage preparation.
// All road strips, embankments and the finish chute use world coordinates.
export function bakeLights(towers: Tower[], span: number) {
  const pixels = new Uint8Array(size * size * 4);
  const scale = size / span;
  for (const t of towers) {
    const dx = Math.sin(t.angle),
      dz = Math.cos(t.angle);
    const cx = (t.x + dx * throwDistance) * scale + size * 0.5 - 0.5,
      cy = (t.z + dz * throwDistance) * scale + size * 0.5 - 0.5;
    const range = Math.ceil(16 * scale);
    for (
      let j = Math.max(0, Math.floor(cy - range));
      j <= Math.min(size - 1, cy + range);
      j++
    )
      for (
        let i = Math.max(0, Math.floor(cx - range));
        i <= Math.min(size - 1, cx + range);
        i++
      ) {
        const x = (i - cx) / scale,
          z = (j - cy) / scale;
        const across = x * dx + z * dz,
          along = x * dz - z * dx;
        const d = (across * across) / 126 + (along * along) / 219;
        if (d >= 1) continue;
        const light = (1 - d) ** 2 * (1 + 0.55 * d) * t.power;
        const k = 4 * (i + j * size);
        pixels[k] = Math.min(255, pixels[k] + light * (t.warm ? 252 : 203));
        pixels[k + 1] = Math.min(
          255,
          pixels[k + 1] + light * (t.warm ? 195 : 231),
        );
        pixels[k + 2] = Math.min(
          255,
          pixels[k + 2] + light * (t.warm ? 138 : 255),
        );
        pixels[k + 3] = 255;
      }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.channel = 1;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function illuminate(
  mesh: T.Mesh,
  map: T.DataTexture,
  span: number,
  intensity: number,
) {
  const pos = mesh.geometry.getAttribute("position");
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const p = new T.Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    uv.setXY(i, 0.5 + p.x / span, 0.5 + p.z / span);
  }
  mesh.geometry.setAttribute("uv1", uv);
  const mat = mesh.material as T.MeshStandardMaterial;
  mat.lightMap = map;
  mat.lightMapIntensity = intensity;
}

// Two draws for the whole stage. No per-lamp scene lights or shadow passes.
export function floodlightRig(
  towers: Tower[],
  mist: boolean,
  driver: T.Vector3,
) {
  const model = new Model();
  const steel = 0x95a3b7;
  model.part(0x344052, 0, 0.38, 0, 0.83, 0.76, 0.83);
  model.part(0xf5ad24, 0, 0.78, 0, 0.74, 0.16, 0.74);
  model.part(steel, 0, 4, 0, 0.18, 8, 0.18);
  model.part(steel, 0, 7.57, 0, 2.56, 0.13, 0.2);
  const lens = new T.PlaneGeometry();
  for (const side of [-1, 1]) {
    model.part(steel, 0.52 * side, 7.12, 0, 0.09, 1.4, 0.09, 0, 0, -side * 0.8);
    model.part(0x1d2936, 0.65 * side, 8, 0, 1.24, 0.87, 0.26, tilt);
    for (const row of [-1, 1])
      model.part(
        0xffffff,
        0.65 * side,
        8 + row * 0.185 * Math.cos(tilt) - 0.14 * Math.sin(tilt),
        0.14 * Math.cos(tilt) + row * 0.185 * Math.sin(tilt),
        1.07,
        0.29,
        1,
        tilt,
        0,
        0,
        lens,
      );
  }
  const source = model.mesh("floodlight");
  lens.dispose();
  source.material.side = T.FrontSide;
  // Keep the car readable when the camera crosses a foreground mast.
  const sightline = `uniform vec3 driver;
    vec3 relativeToCar(vec4 point){
      return point.xyz-(viewMatrix*vec4(driver+vec3(0.,.8,0.),1.)).xyz;
    }`;
  source.material.onBeforeCompile = (shader) => {
    shader.uniforms.driver = { value: driver };
    shader.vertexShader =
      sightline +
      "varying vec3 toCar;\n" +
      shader.vertexShader
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
         // Stretch only the mast. Preserve the lens normal on steep banks.
         if(position.y>6.) transformed.y=8.+(position.y-8.)/length(instanceMatrix[1].xyz);`,
        )
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\n toCar=relativeToCar(mvPosition);",
        );
    shader.fragmentShader =
      "varying vec3 toCar;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
      if(toCar.z>0.){
        float mask=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        if(smoothstep(2.65,3.7,length(toCar.xy))<=mask)discard;
      }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
    if(vColor.r>.98 && vColor.g>.98) totalEmissiveRadiance+=vec3(4.,4.1,4.2);`,
    );
  };
  const heads = new T.InstancedMesh(
    source.geometry,
    source.material,
    towers.length,
  );
  heads.name = "track-floodlights";
  // Two quads per instance, tagged by z. Keep the halo facing the camera
  // and stretch the softer shaft down the projected axis of the lamp.
  const planes = new T.BufferGeometry();
  planes.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1,
        1, 1,
      ],
      3,
    ),
  );
  planes.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const glow = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    uniforms: {
      driver: { value: driver },
      radius: { value: mist ? 4 : 2.9 },
      scattering: { value: mist ? 0.23 : 0.105 },
    },
    vertexShader:
      sightline +
      `varying vec3 v, tint; varying float fade;
    uniform float radius, scattering;
    void main(){
      mat4 lamp=modelViewMatrix*instanceMatrix;
      vec4 p=lamp[3];
      v=position; tint=instanceColor;
      fade=1.-smoothstep(48.,87.,-p.z);
      vec3 offset=relativeToCar(p);
      if(offset.z>0.)fade*=smoothstep(2.65,4.8,length(offset.xy));
      vec3 ray=mat3(lamp)*vec3(0.,-${drop.toFixed(3)},${throwDistance.toFixed(3)});
      vec3 axis=normalize(ray);
      p.xyz+=axis*.15;
      if(v.z>.5){
        // Keep the shaft in front of the glass, including rear views.
        vec3 across=normalize(lamp[0].xyz);
        p.xyz+=v.y*(ray-axis*.15);
        v.x*=1.25+5.5*v.y;
        p.xyz+=across*v.x;
        fade*=scattering*smoothstep(.8,5.,length(ray.xy));
      }else{
        vec3 eye=isOrthographic ? vec3(0.,0.,1.) : normalize(-p.xyz);
        fade*=smoothstep(0.,.45,dot(axis,eye));
        p.xy+=v.xy*radius;
      }
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `varying vec3 v, tint; varying float fade;
    void main(){
      float a;
      if(v.z>.5){
        a=(1.-smoothstep(.0,1.25+5.5*v.y,abs(v.x)))*(1.-v.y)*(1.-v.y);
      }else{
        float r=dot(v.xy,v.xy);
        a=(.29*exp(-4.8*r)+.64*exp(-32.*r))*(1.-smoothstep(.7,1.,r));
      }
      gl_FragColor=vec4(tint,fade*a);
      #include <colorspace_fragment>
    }`,
  });
  const halos = new T.InstancedMesh(planes, glow, towers.length);
  halos.frustumCulled = false;
  halos.name = "floodlight-halos";
  halos.renderOrder = 4;
  const m = new T.Object3D();
  towers.forEach((t, i) => {
    m.position.set(t.x, t.y - 0.18, t.z);
    m.rotation.y = t.angle;
    m.scale.y = t.length / 8;
    m.updateMatrix();
    heads.setMatrixAt(i, m.matrix);
    m.position.y += t.length;
    m.scale.y = 1;
    m.updateMatrix();
    halos.setMatrixAt(i, m.matrix);
    halos.setColorAt(i, new T.Color(t.warm ? 0xffd395 : 0xc0e4ff));
  });
  return [heads, halos];
}

// The service lights share the floodlight map. Paint only once when spectator
// placement is complete, without scene lights or per-frame texture uploads.
export function lightCrowds(map: T.DataTexture, span: number, groups: Point[]) {
  const { data, width } = map.image;
  if (!data) return;
  const scale = width / span;
  for (const p of groups) {
    const cx = width * 0.5 + p.x * scale - 0.5;
    const cz = width * 0.5 + p.z * scale - 0.5;
    const radius = 5.4 * scale;
    for (
      let z = Math.max(0, Math.ceil(cz - radius));
      z <= Math.min(width - 1, cz + radius);
      z++
    )
      for (
        let x = Math.max(0, Math.ceil(cx - radius));
        x <= Math.min(width - 1, cx + radius);
        x++
      ) {
        const a =
          Math.max(
            0,
            1 - ((x - cx) ** 2 + (z - cz) ** 2) / (radius * radius),
          ) ** 2;
        if (!a) continue;
        const i = 4 * (z * width + x);
        data[i] = Math.min(255, data[i] + 96 * a);
        data[i + 1] = Math.min(255, data[i + 1] + 65 * a);
        data[i + 2] = Math.min(255, data[i + 2] + 35 * a);
        data[i + 3] = 255;
      }
  }
  map.needsUpdate = true;
}

// Evaluate once per checkpoint post. The reflective post catches the car's
// lamps only as it passes through the forward cone.
export function reflectivity(
  x: number,
  z: number,
  forwardX: number,
  forwardZ: number,
) {
  const ahead = x * forwardX + z * forwardZ;
  if (ahead <= 0 || ahead >= 30) return 0;
  const side = Math.abs(x * forwardZ - z * forwardX);
  const width = 1.4 + ahead * 0.46;
  return (
    (1 - T.MathUtils.smoothstep(side, width * 0.55, width)) *
    (1 - T.MathUtils.smoothstep(ahead, 16, 30))
  );
}
