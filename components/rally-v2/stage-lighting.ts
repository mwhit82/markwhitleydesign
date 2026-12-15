import { createRange } from "./range-sky";
import { daylight, followHaze } from "./daylight";
import { shareGroundShade } from "./undergrowth";
import * as T from "three";
import { courseScale, mountainStage } from "../rally-core/stages";
import {
  planLights,
  bakeLights,
  illuminate,
  floodlightRig,
  lightCrowds,
  reflectivity,
} from "./floodlights";
import type { RallyWorld } from "./world";

type PhaseResult<T> = T extends Generator<string, infer R> ? R : never;
type Sign = { flag: T.Mesh; post: T.Mesh };
type Height = (x: number, z: number) => number;

export class StageLighting {
  private lampDriver = new T.Vector3();
  readonly lightTime = { value: 0 };

  private sky?: T.Mesh;
  range?: PhaseResult<ReturnType<typeof createRange>>;
  private haze?: { fog: T.Fog; near: number; far: number };
  private sunlight = 1;
  private sun?: T.DirectionalLight;
  readonly sunDirection = new T.Vector3();

  setup(w: RallyWorld, sun: T.DirectionalLight, scenic: boolean) {
    this.lightTime.value = 0;
    this.sun = sun;
    const light = daylight(w.selection);
    if (scenic) sun.position.copy(light.direction);
    this.sunDirection.copy(sun.position).normalize().multiplyScalar(121);
    w.root.add(sun.target);
    Object.assign(sun.shadow.camera, {
      left: -60,
      right: 60,
      top: 60,
      bottom: -60,
      near: 1,
      far: 260,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.1;
    w.renderer.toneMappingExposure = scenic ? light.exposure : 1.07;
    w.scene.environmentIntensity = scenic ? light.environment : 0.39;

    return light;
  }
  *illuminate(
    w: RallyWorld,
    road: T.Mesh,
    base: T.Mesh,
    hemi: T.HemisphereLight,
    light: ReturnType<typeof daylight>,
    footing: Height,
    signs: Sign[],
  ) {
    const sun = this.sun!;
    const { stage, weather, timeOfDay } = w.selection;
    const night = timeOfDay === "night",
      wet = weather === "rain",
      snowy = stage === "alpine" || weather === "snow";
    // Reflective gate faces stay readable outside the headlamp cone. Only
    // treat the initial material, leaving checkpoint result graphics intact.
    if (night)
      for (const { flag, post } of signs) {
        for (const piece of [flag, post]) {
          const mat = piece.material;
          if (mat instanceof T.MeshStandardMaterial) {
            mat.emissive.copy(mat.color);
            mat.emissiveIntensity = piece === flag ? 0.52 : 0.17;
          }
        }
      }
    sun.color.copy(light.sun);
    sun.intensity = this.sunlight = light.power;
    hemi.color.copy(light.sky);
    hemi.groundColor.copy(light.ground);
    hemi.intensity = light.fill;
    const fog = w.scene.fog;
    if (fog instanceof T.Fog) {
      fog.near = light.near;
      fog.far =
        light.far +
        (mountainStage(w.selection)
          ? w.selection.weather === "fog"
            ? 20
            : 10
          : 0);
      fog.color.copy(light.horizon);
      this.haze = { fog, near: fog.near, far: fog.far };
    }
    const sky = (this.sky = new T.Mesh(
      new T.SphereGeometry(257, 32, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: {
          horizon: { value: light.horizon },
          zenith: {
            value: light.zenith,
          },
        },
        vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 v;uniform vec3 horizon,zenith;
        void main(){gl_FragColor=vec4(mix(horizon,zenith,smoothstep(0.,.67,normalize(v).y)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      }),
    ));
    sky.renderOrder = -100;
    sky.frustumCulled = false;
    w.root.add(sky);
    if (mountainStage(w.selection)) {
      this.range = yield* createRange(w.selection, light);
      w.root.add(this.range.mesh);
    }
    const span = 208 * courseScale(w.selection);
    const towers = night ? planLights(w.points, w.obstacles, footing) : [];
    const lamps = towers.length ? bakeLights(towers, span) : undefined;
    if (lamps) {
      const intensity = snowy
        ? 1.65
        : stage === "mountain"
          ? wet
            ? 9
            : 7
          : 3.75;
      illuminate(road, lamps, span, intensity);
      illuminate(w.atmosphere.finishLane, lamps, span, intensity);
      illuminate(base, lamps, span, Math.min(4, intensity * 0.74));
      const bank = w.root.getObjectByName("jump-earth");
      if (bank instanceof T.Mesh)
        illuminate(bank, lamps, span, Math.min(4, intensity * 0.74));
      w.root.add(
        ...floodlightRig(
          towers,
          wet ||
            w.selection.weather === "fog" ||
            w.selection.weather === "snow",
          this.lampDriver,
        ),
      );
    }

    return { lamps, towers, span, light };
  }
  update(w: RallyWorld, camera: T.Camera, raceTime: number, signs: Sign[]) {
    const p = w.vehicle.position,
      reduced = w.atmosphere.reduced;
    this.lightTime.value = reduced ? 0 : raceTime;
    if (this.haze) {
      const { fog, near, far } = this.haze;
      if (w.mode === "garage") {
        fog.near = near;
        fog.far = far;
      } else {
        const mist = /rain|fog|snow/.test(w.selection.weather);
        const bank = reduced
          ? 0
          : (0.5 + 0.5 * Math.sin(raceTime * 0.39 + p.z * 0.023)) *
            (mist ? 0.19 : 0.045);
        followHaze(fog, camera, p, near - bank * 9, far - (far - near) * bank);
      }
    }
    this.sky?.position.copy(camera.position);
    this.range?.update(
      camera,
      w.mode === "garage" ? 0 : w.passAt(w.routeProgress(p)),
      this.lightTime.value, p,
    );
    if (w.selection.timeOfDay === "night") {
      this.lampDriver.copy(p);
      const dx = Math.sin(w.angle),
        dz = Math.cos(w.angle);
      for (const { post } of signs) {
        if (post.material instanceof T.MeshStandardMaterial) {
          const strength = reflectivity(
            post.position.x - p.x,
            post.position.z - p.z,
            dx,
            dz,
          );
          post.material.emissiveIntensity = 0.17 + 1.7 * strength;
        }
      }
    }
    if (this.sun) {
      this.sun.intensity =
        this.sunlight *
        (reduced ? 1 : 0.94 + 0.06 * Math.cos(this.lightTime.value * 0.38));
      const target = this.sun.target;
      target.position.set(Math.round(p.x / 3) * 3, 0, Math.round(p.z / 3) * 3);
      this.sun.position.copy(target.position).add(this.sunDirection);
    }
  }
  clear() {
    this.sun = undefined;
    this.range = undefined;
    this.sky = undefined;
    this.haze = undefined;

    this.lampDriver.set(0, 0, 0);
    this.sunlight = 1;
  }
}

export function lightField(
  w: RallyWorld,
  base: T.Mesh,
  road: T.Mesh,
  crowds: T.Vector3[],
  { lamps, span, light }: PhaseResult<ReturnType<StageLighting["illuminate"]>>,
) {
  if (lamps) {
    lightCrowds(lamps, span, [...crowds, w.atmosphere.layout.center]);
    w.atmosphere.supporters?.illuminate(lamps, span);
  }
  const shade = (base.material as T.MeshStandardMaterial).aoMap;
  if (w.miniature.mobile && shade && light.shadow) {
    const extent = courseScale(w.selection);
    shareGroundShade(road, shade, extent);
    const bank = w.root.getObjectByName("jump-earth");
    if (bank instanceof T.Mesh) shareGroundShade(bank, shade, extent);
  }
}
