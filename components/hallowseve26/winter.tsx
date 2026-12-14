import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { AdditiveBlending } from 'three';
import type { Part } from './models';

const noop = () => {};
/** Recycle independent flakes at the top of the volume. The weather clock
 * deliberately ignores the simulation speed, even when fast-forwarding. */
export function Snow({ paused, storm }: { paused: boolean; storm: number }) {
  const seeds = useMemo(
    () =>
      Float32Array.from({ length: 18000 }, (_, i) => {
        const n = Math.sin((i + 9) * 97.17) * 13949;
        return n - Math.floor(n);
      }),
    [],
  );
  const uniforms = useMemo(() => ({ clock: { value: 0 }, storm: { value: 0.5 }, pixel: { value: 1 } }), []);
  useFrame(({ gl }, dt) => {
    if (!paused) uniforms.clock.value += Math.min(dt, 0.07);
    uniforms.storm.value += (storm - uniforms.storm.value) * Math.min(1, dt * 0.8);
    uniforms.pixel.value = gl.getPixelRatio();
  });
  return (
    <points raycast={noop} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[seeds, 3]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
 uniform float clock, storm, pixel;
 varying float alpha;
 void main(){
  float phase=position.y*6.283;
  float grain=fract(57.37*position.x+9.7*position.z);
  float gust=sin(clock*.54)+.42*sin(clock*1.17+phase);
  float y=fract(position.y-clock*(.049+grain*.064));
  float x=fract(position.x+clock*.006+(.016+.032*storm)*gust);
  vec3 p=vec3(x*68.-34.,y*16.,position.z*68.-34.+cos(phase+clock)*.48);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  gl_PointSize=pixel*(1.6+grain*grain*5.2);
  alpha=smoothstep(.0,.08,y)*(1.-smoothstep(.80,1.,y))*(.42+.58*grain)*smoothstep(.0,.1,.37+.69*storm-fract(position.x*77.));
 }`}
        fragmentShader={`
 varying float alpha;
 void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.96,.985,1.,alpha*(1.-smoothstep(.12,.5,r)));}
 `}
      />
    </points>
  );
}
export function Lanterns({ parts, light }: { parts: Part[][]; light: number }) {
  const lights = useMemo(
    () =>
      new Float32Array(
        parts
          .flat()
          .filter((p) => p.color === '#ffcf78' && p.y > 0.7)
          .slice(0, 350)
          .flatMap((p) => [p.x, p.y, p.z]),
      ),
    [parts],
  );
  const uniforms = useMemo(() => ({ glow: { value: light } }), [light]);
  return (
    <points raycast={noop} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[lights, 3]} />
      </bufferGeometry>
      <shaderMaterial
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
 void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z-=.003;gl_PointSize=clamp(projectionMatrix[1][1]*620.,12.,85.);}
 `}
        fragmentShader={`
 uniform float glow;
 void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.54,.12,glow*(.44*exp(-d*d*19.)+.65*exp(-d*d*160.)));}
 `}
      />
    </points>
  );
}

export function Aurora({ time }: { time: number }) {
  return (
    <mesh raycast={noop} renderOrder={5} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        transparent
        depthTest={false}
        depthWrite={false}
        blending={AdditiveBlending}
        uniforms={{ t: { value: time } }}
        vertexShader={`varying vec2 v;
 void main(){ v=uv;gl_Position=vec4(position.xy,0.,1.); }`}
        fragmentShader={`varying vec2 v; uniform float t;
 void main(){
 float x=v.x*8.+t*.25;
 float h=v.y-.76-.087*sin(x)-.031*sin(x*2.6+t*.3);
 float d=smoothstep(-.06,.012,h)*exp(-9.*max(0.,h));
 vec3 light=mix(vec3(.06,.97,.72),vec3(.59,.32,1.),smoothstep(-.02,.17,h));
 gl_FragColor=vec4(light,d*(.35+.12*sin(x*23.)+.06*sin(x*83.)));
 }`}
      />
    </mesh>
  );
}
