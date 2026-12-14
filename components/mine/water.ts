import * as T from 'three';
import { centre, floor, levels, waters, type Run } from '@/lib/mine/simulation';

// One shared material for all cascades and meandering shallow runs.
// The second UV channel flags falling water. V follows the direction of flow.
export function streams(root: T.Group, g: Run, glow: T.Texture) {
  const lava = g.i === 2 || g.i === 7,
    pool = [1, 4, 5, 8].includes(g.i);
  const t = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { t, lava: { value: lava } },
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
 varying vec2 st;varying float fall;varying float depth;
 uniform float t;
 void main(){
  st=uv;fall=normal.x;
  vec3 p=position;
  p.y+=.019*sin(uv.y*5.-t*4.+uv.x*8.);
  vec4 v=modelViewMatrix*vec4(p,1.);
  depth=-v.z;
  gl_Position=projectionMatrix*v;
 }`,
    fragmentShader: `
 varying vec2 st;varying float fall;varying float depth;uniform float t;uniform bool lava;
 void main(){
 float x=st.x,y=st.y-t*(lava?.32:1.6+3.6*fall);
 float a=sin(y*6.3+sin(x*31.+y*.44)+2.*sin(x*18.));
 float b=sin(y*13.5+sin(x*17.5+y*.15)*3.6+sin(x*44.+y*.91));
 float f=sin(68.*x+sin(x*11.+y)*.76+sin(y*.53)*1.4);
 float edge=abs(x*2.-1.);
 float crest=smoothstep(1.26,1.97,a+b);
 vec3 col=mix(vec3(.012,.087,.15),vec3(.024,.56,.57),.4+.27*a+.18*f+.16*fall);
 col+=vec3(.27,.61,.77)*crest+fall*(.28+.17*f);
 col+=smoothstep(.81,1.,edge+.065*b)*vec3(.42,.62,.67);
 // Rippling reflections of the strip lights and the cave mouth.
 float ribbon=pow(max(0.,sin(37.*x+.23*a+.51*b)),14.)*smoothstep(.25,1.,sin(st.y*1.8+f*.22));
 col+=vec3(.39,.62,.72)*ribbon*(1.-fall);
 if(lava)col=mix(vec3(.22,.012,.009),vec3(1.,.22,.008),smoothstep(-1.,1.,a+f*.63))+vec3(1.,.45,.05)*crest;
 float alpha=(.85-.29*edge+.14*crest)*(1.-smoothstep(.92,1.,edge))*(1.-smoothstep(14.,43.,depth));
 gl_FragColor=vec4(col,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const spray = new T.PointsMaterial({
    color: lava ? 0xff9636 : 0xafffff,
    size: 0.061,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });
  const falls = waters
    .filter((z) => z < levels[g.i].depth)
    .map((z, index) => {
      const x = centre(g.i, z) - 4.6,
        y = floor(g.i, z);
      const group = new T.Group();
      root.add(group);
      group.position.set(x, y, -z);
      const data: number[] = [],
        uv: number[] = [],
        flow: number[] = [];
      function strip(count: number, fall: number, point: (n: number, u: number) => number[]) {
        for (let j = 0; j < count; j++)
          for (const [step, u] of [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 1],
            [1, 0],
            [0, 0],
          ]) {
            const f = (j + step) / count;
            data.push(...point(f, u));
            uv.push(u, f * (fall ? 6 : 12));
            flow.push(fall, 0, 0);
          }
      }
      if (index > 0 || g.i === 4)
        strip(30, 1, (f, u) => [
          -0.68 + f * 0.6 + 0.1 * Math.sin(f * 3),
          5.9 * (1 - f),
          (u - 0.5) * (1.28 + f * f * 0.67),
        ]);
      strip(64, 0, (f, u) => {
        const offset = f * (pool ? 15 : 10) - 2;
        return [
          Math.sin(f * 6.3) * 0.6 +
            (pool ? 2.3 : 0.32) +
            (u - 0.5) * ((pool ? 12 : 2.85) + 0.5 * Math.sin(f * 14)) * Math.min(1, f * 8, (1 - f) * 7),
          g.gaps.some((p) => Math.abs(p.z - z + offset) < p.size / 2 + 0.5)
            ? -5
            : floor(g.i, z - offset) - y + 0.127,
          offset,
        ];
      });
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(data, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('normal', new T.Float32BufferAttribute(flow, 3));
      group.add(new T.Mesh(geo, mat));
      const mist = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          color: '#83ffff',
          blending: T.AdditiveBlending,
          opacity: 0.38,
          depthWrite: false,
        }),
      );
      mist.position.y = 0.32;
      mist.scale.set(5.4, 2.5, 1);
      group.add(mist);
      const dots = new T.BufferGeometry();
      const positions = new T.BufferAttribute(new Float32Array(96 * 3), 3);
      dots.setAttribute('position', positions);
      const drops = new T.Points(dots, spray);
      drops.frustumCulled = false;
      group.add(drops);
      return { z, index, group, positions, mist, drops };
    });
  return (time: number, low: boolean) => {
    t.value = time;
    for (const { z, index, group, positions, mist, drops } of falls) {
      group.visible = Math.abs(g.z - z) < (low ? 24 : 45);
      if (!group.visible) continue;
      mist.material.opacity = 0.39 + 0.082 * Math.sin(time * 3);
      for (let j = 0; j < (low ? 25 : positions.count); j++) {
        const a = (j * 0.618 + time * (0.85 + (j % 4) * 0.22)) % 1;
        positions.setXYZ(
          j,
          Math.sin(j * 2.3) * a * 0.93 + 0.23,
          0.17 + (j % 7) * 0.58 * a * (1 - a),
          Math.cos(j * 43 + index) * (0.87 + 0.31 * a),
        );
      }
      drops.geometry.setDrawRange(0, low ? 25 : positions.count);
      positions.needsUpdate = true;
    }
  };
}
