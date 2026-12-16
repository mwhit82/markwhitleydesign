import type { SeasonalSound } from "./sound";
import * as T from "three";
import { daylight } from "./daylight";
import { Shallows } from "./water";
import { TrialWater } from "../rally-core/clay-trial-water";
import { insidePuddle } from "../rally-core/puddles";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import type { RallyWorld } from "./world";
import { Air } from "./air";
import { WheelTracks } from "./tracks";
import { saturation } from "./driving";
import { WheelWake } from "./wake";
import type { Field } from "./landscape";
export class StageEnvironment {
  readonly closeUp = { value: false };
  readonly moisture = { value: 0 };
  private pools: { face: T.Mesh; rx: number; rz: number }[] = [];
  private fx?: SurfaceEffects;
  tracks?: WheelTracks;
  private rearAxle = new T.Vector3();
  private air?: Air;
  wake?: WheelWake;
  private nearPool = new T.Vector3();
  private waterView = new T.Matrix4();
  private water?: TrialWater;
  private hidden: T.Object3D[] = [];
  readonly powder = { value: 0 };
  shallows?: Shallows;

  setup(
    w: RallyWorld,
    fx: SurfaceEffects,
    surface: (x: number, z: number) => number,
  ) {
    this.fx = fx;
    this.moisture.value = this.powder.value = 0;
    this.tracks = new WheelTracks(w.selection, surface);
    fx.tracks.visible = false;
    w.root.add(this.tracks.mesh);
    if (!w.atmosphere.reduced) {
      this.air = new Air();
      w.root.add(this.air.mesh);
      this.wake = new WheelWake(w, fx.puddles);
      w.root.add(this.wake.mesh);
    }
  }
  setupWater(
    w: RallyWorld,
    road: T.Mesh,
    base: T.Mesh,
    range?: T.Mesh,
    lamps?: T.Texture,
    span = 208,
  ) {
    const fx = this.fx!,
      night = w.selection.timeOfDay === "night",
      wet = w.selection.weather === "rain";
    if (fx.puddles.length && !w.miniature.mobile) {
      const water = (this.water = new TrialWater(
        fx.puddles.map((p) => ({ ...p, depth: 0.02, level: 0.078 })),
        true,
      ));
      water.lighting(night, wet);
      water.group.children.forEach(
        (o, i) => (o.rotation.z = fx.puddles[i].angle),
      );
      water.group.visible = false;
      w.root.add(water.group);
      this.hidden = [
        road,
        base,
        fx.group,
        w.atmosphere.group,
        ...(w.precipitation ? [w.precipitation.object] : []),
        this.tracks!.mesh,
        ...(range ? [range] : []),
        ...(this.air ? [this.air.mesh] : []),
        ...(this.wake ? [this.wake.mesh] : []),
      ];
    }
    if (fx.puddles.length) {
      const faces = fx.group.children.filter(
        (o): o is T.Mesh =>
          o instanceof T.Mesh && o.geometry.type === "CircleGeometry",
      );
      const mirror = this.water?.group.children[0] as
        T.Mesh<T.BufferGeometry, T.ShaderMaterial> | undefined;
      this.pools = faces.map((face, i) => ({
        face,
        rx: fx.puddles[i].rx,
        rz: fx.puddles[i].rz,
      }));
      this.shallows = new Shallows(faces, night, mirror?.material);
      this.shallows.lightStage(daylight(w.selection), lamps, span);
      fx.useWheelSpray = !w.atmosphere.reduced;
      w.root.add(this.shallows.sheets);
      this.hidden.push(this.shallows.sheets);
    }
  }
  excludeDetails(field: Field) {
    if (!this.water) return;
    // Tiny roadside debris is subpixel in the reflected camera.
    for (const cell of field.cells)
      if (cell.detail) this.hidden.push(cell.mesh);
  }
  recover() {
    this.air?.resetScatter();
    this.shallows?.reset();
    this.tracks?.disconnect();
    this.wake?.reset();
  }
  clearTyres() {
    this.tracks?.reset();
    this.wake?.reset();
  }
  updateWeather(w: RallyWorld, raceTime: number) {
    this.closeUp.value = w.mode === "garage";
    this.powder.value = saturation(raceTime);
    this.moisture.value =
      w.selection.weather === "rain" ? saturation(raceTime) : 0;
    if (this.fx)
      for (let i = 0; i < this.pools.length; i++) {
        const { face, rx, rz } = this.pools[i],
          pool = this.fx.puddles[i];
        const spread = 0.86 + 0.14 * this.moisture.value;
        pool.rx = rx * spread;
        pool.radius = pool.rz = rz * spread;
        face.scale.set(pool.rx, pool.rz, 1);
      }
  }
  submerged(x: number, z: number) {
    return !!this.fx?.puddles.some((pool) => insidePuddle(pool, x, z));
  }
  updateMotion(
    w: RallyWorld,
    dt: number,
    driving: boolean,
    slip: number,
    sound: Pick<SeasonalSound, "edge" | "wet" | "shoulder">,
    braking: boolean,
    roadDistance: number,
    offset: number,
    field?: Field,
    height?: (x: number, z: number) => number,
  ) {
    const p = w.vehicle.position,
      airborne = w.inFlight,
      groundMotion = driving && !airborne && !w.atmosphere.reduced;
    this.tracks?.advance(dt);
    if (!driving || airborne) this.tracks?.disconnect();
    else if (dt > 0 && this.tracks) {
      this.rearAxle.set(
        p.x - Math.sin(w.angle) * offset,
        p.y,
        p.z - Math.cos(w.angle) * offset,
      );

      const submerged = this.submerged(this.rearAxle.x, this.rearAxle.z);
      this.tracks.update(this.rearAxle, w.angle, slip, submerged, sound.edge);
    }
    this.wake?.update(
      w,
      dt,
      slip + (w.crest?.impact ?? 0) * 9,
      sound.wet,
      braking,
      sound.shoulder,
      airborne,
      roadDistance,
    );
    this.air?.update(w, field, dt, height, groundMotion ? roadDistance : -1);
  }
  updateWater(
    w: RallyWorld,
    camera: T.Camera,
    dt: number,
    low: boolean,
    speed: number,
  ) {
    const p = w.vehicle.position,
      reduced = w.atmosphere.reduced;
    if (this.fx && this.shallows) {
      this.shallows.atmosphere(w.scene.fog, p, w.angle);
      this.shallows.update(
        reduced ? 0 : dt,
        !!this.water && !low,
        this.fx.puddles,
        p,
        w.angle,
        speed,
        w.velocity,
      );
    }
    if (this.water && this.fx) {
      this.waterView.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      const water = this.water;
      const visible =
        !low &&
        this.fx.puddles.some((pool) => {
          const pt = this.nearPool
            .set(pool.x, pool.y, pool.z)
            .applyMatrix4(this.waterView);
          const e = camera.projectionMatrix.elements;
          return Math.abs(pt.x) < 1 + 6 * e[0] && Math.abs(pt.y) < 1 + 6 * e[5];
        });
      if (visible && dt > 0) {
        water.update(dt, [], w.renderer, w.scene, camera, this.hidden);
      }
    }
  }
  warmEffects(w: RallyWorld) {
    this.wake?.warm(w.renderer);
    if (!this.water || w.miniature.low) return;
    // The garage camera only covers the opening stretch. Use the existing
    // offscreen warm-up to touch the clipped geometry around every puddle.
    // During driving the mirror still contracts to the visible pools.
    const preview = new T.OrthographicCamera(-130, 130, 130, -130, 0.1, 350);
    preview.position.set(92, 118, 92);
    preview.lookAt(0, 0, 0);
    preview.updateMatrixWorld();
    this.water.update(1 / 15, [], w.renderer, w.scene, preview, this.hidden);
  }

  clear() {
    this.pools = [];
    this.water?.group.removeFromParent();
    this.water?.dispose();
    this.water = undefined;
    this.air = undefined;
    this.tracks?.wear.dispose();
    this.tracks = undefined;
    this.wake = undefined;
    this.shallows?.dispose();
    this.shallows = undefined;
    this.fx = undefined;
    this.hidden = [];
  }
}
