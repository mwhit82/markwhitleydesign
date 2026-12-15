import { placeScenery, type Marker } from "./scenery-placement";
import { renderBatches, sceneryBatches } from "./field-batches";
import { canyonLandmark, sandstoneGrain, shadeCanyon } from "./badlands";
import { groundContacts, sunlightShadows } from "./undergrowth";
import { FieldVisibility, type Cell } from "./field-visibility";
import { landmark, hillsideDetails } from "./landmarks";
import { courseScale } from "../rally-core/stages";
import type { Biome } from "./terrain";
import { daylight } from "./daylight";
import * as T from "three";
import { renderStreams, serviceRoad } from "./verges";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { RallyWorld } from "./world";
import { stageRoute } from "./stage-route";
import { releaseVisual } from "../rally-core/visual-resources";

let library: Promise<ArrayBuffer> | undefined;
export async function fieldLibrary(isCurrent: () => boolean) {
  if (!library)
    library = fetch("/rally-v2/field.glb", {
      signal: AbortSignal.timeout(9000),
    })
      .then((r) => {
        if (!r.ok) throw Error("No V2 assets");
        return r.arrayBuffer();
      })
      .catch((e) => {
        library = undefined;
        throw e;
      });
  const buffer = await library;
  if (!isCurrent()) return;
  return (await new GLTFLoader().parseAsync(buffer, "")).scene;
}

export class Field {
  group = new T.Group();
  private readonly landmarks: T.Object3D[] = [];
  cells: Cell[] = [];
  readonly crowds: T.Vector3[];
  wind = { value: 0 };
  readonly cloudTime = { value: 0 };
  private driver = { value: new T.Vector3() };
  readonly visibility: FieldVisibility;
  private traffic?: (time: number, x: number) => void;
  readonly chimneys: T.Vector3[];
  readonly snowTips:T.Vector3[];
  readonly bridges: T.Vector3[];
  readonly foliage: Promise<void>[] = [];
  // Short history in world space, shared by all verge instances. Timestamps
  // keep the spring-back independent of frame rate, even if the car stops.
  private trail = {
    value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, -1, 0)),
  };
  resetTrail() {
    for (const sample of this.trail.value) sample.w = 0;
  }
  // Static sightline and passing-audio proxies. Only nearby props participate.
  private readonly markers: Marker[];
  clearance(x: number, z: number) {
    let top = -Infinity;
    for (const m of this.markers)
      if (Math.abs(x - m.x) < m.r && Math.abs(z - m.z) < m.r)
        top = Math.max(top, m.roof);
    return top;
  }
  passBy(p: T.Vector3, right: T.Vector3) {
    let closest = 144,
      pan = 0;
    for (const m of this.markers) {
      const x = m.x - p.x,
        z = m.z - p.z,
        d = x * x + z * z;
      if (d >= closest) continue;
      closest = d;
      pan = (x * right.x + z * right.z) / Math.max(1, Math.sqrt(d));
    }
    return (1 - Math.sqrt(closest) / 12) * pan;
  }
  private readonly exposure = { value: new T.Vector3() };
  constructor(
    world: RallyWorld,
    stage: Biome,
    library: T.Group,
    height: (x: number, z: number) => number,
    base: T.Mesh,
    finish?: import("./finish").StageFinish,
    towers: { x: number; z: number }[] = [],
    powder = { value: 0 },
    wear?: T.DataTexture,
  ) {
    const mobile = !!world.miniature?.mobile;
    this.visibility = new FieldVisibility(mobile, this.cells, base.geometry);
    const index = stageRoute(world.points);
    const { selection, atmosphere } = world;
    const { yard, region } = selection;
    const extent = courseScale(selection);
    // Leave the Namib dunes and their original plant library alone.
    const utah = stage === "desert" && region !== "namibia";
    const grain = utah ? sandstoneGrain() : undefined;
    const contact = groundContacts(base, extent);
    const light = daylight(world.selection);
    const desertSun = utah && light.shadow ? light.direction : null;
    // Desktop already renders dynamic shadows from the directional light.
    const cast = sunlightShadows(
      contact,
      light.direction,
      mobile ? light.shadow : 0,
    );
    if (world.selection?.tour)
      hillsideDetails(this.group, world.selection, world.points, height, index);
    // The physics generator owns every obstacle position. Keep its exact order and radius.
    for (const [i, site] of (world.sites ?? []).entries()) {
      const model = grain
        ? canyonLandmark(i, grain)
        : landmark(world.selection, i, (base.material as T.MeshStandardMaterial).map);
      const { x, z } = site;
      model.position.set(x, height(x, z), z);
      model.rotation.y = 0.24 + 0.34 * Math.sin(i * 6.9);
      if (grain) shadeCanyon(i, model, mobile ? desertSun : null, contact);
      if (!grain || model.name === "landmark-outcrop")
        cast("site", x, z, 1, model.rotation.y);
      if (!grain && model.name === "landmark-outcrop") {
        const c = Math.cos(model.rotation.y),
          s = Math.sin(model.rotation.y);
        for (let k = 0; k < 4; k++) {
          const dx = Math.sin(k * 1.6) * 4,
            dz = Math.cos(k * 1.6) * 3;
          contact(
            "footing",
            x + c * dx + s * dz,
            z + c * dz - s * dx,
            0,
            3.5,
            0.83,
          );
        }
      }
      this.landmarks.push(model);
      model.userData.anchor = site.anchor;
      this.group.add(model);
    }
    if (!yard) {
      const verge = world.selection?.tour ? new T.Group() : this.group;
      verge.position.x = -89 * (extent - 1);
      if (verge !== this.group) this.group.add(verge);
      const drive = serviceRoad(verge, library, stage);
      if (drive) this.traffic = (t, x) => drive(t, x - verge.position.x);
    }
    const { place, buckets } = sceneryBatches(mobile);
    const layout = placeScenery(
      world,
      stage,
      index,
      height,
      towers,
      !!world.root?.getObjectByName("jump-earth"),
      {
        place,
        contact,
        cast,
        fan: (...args) => atmosphere.supporters?.add(...args),
        finish: finish?.addProp.bind(finish),
      },
    );
    this.markers = layout.markers;
    this.snowTips=layout.snowTips;
    this.bridges = layout.bridges;
    this.chimneys = layout.chimneys;
    this.crowds = layout.crowds;
    if (layout.water)
      renderStreams(selection, this.group, layout.water, this.wind);
    renderBatches({
      selection,
      stage,
      library,
      base,
      group: this.group,
      cells: this.cells,
      foliage: this.foliage,
      visibility: this.visibility,
      buckets,
      grove: layout.grove,
      snowy: layout.snowy,
      blossom: layout.blossom,
      grain,
      canopyColor: light.canopy,
      lighting: {
        mobile,
        weather: selection.weather,
        timeOfDay: selection.timeOfDay,
        reduced: atmosphere.reduced,
        extent,
        powder,
        wear,
        wind: this.wind,
        driver: this.driver,
        cloudTime: this.cloudTime,
        exposure: this.exposure,
        trail: this.trail,
      },
    });
  }
  update(
    car: T.Vector3,
    low: boolean,
    dt: number,
    camera?: T.Camera,
    velocity?: T.Vector3,
    pressure = false,
    garage = false,
  ) {
    // Five landmark groups at most. Hide foreground towers before they
    // intersect the orbit and restore them as the race camera takes over.
    for (const model of this.landmarks) {
      const x = model.position.x - car.x, z = model.position.z - car.z;
      const e = camera?.matrixWorld.elements;
      model.visible = !garage || !e || x * e[8] + z * e[10] < 7;
    }
    if (velocity && dt > 0 && !low)
      this.exposure.value
        .copy(velocity)
        .multiplyScalar(
          0.009 * T.MathUtils.smoothstep(velocity.lengthSq(), 225, 850),
        );
    else this.exposure.value.setScalar(0);
    this.wind.value += dt;
    const samples = this.trail.value;
    if (!velocity) this.resetTrail();
    else if (dt > 0) {
      const now = this.wind.value;
      if (this.driver.value.distanceToSquared(car) > 64) this.resetTrail();
      if (now - samples[1].z >= 0.12) {
        samples[3].copy(samples[2]);
        samples[2].copy(samples[1]);
        samples[1].copy(samples[0]);
      }
      const force = Math.min(1, velocity.length() / 14);
      samples[0].set(car.x, car.z, now, force);
    }
    this.traffic?.(this.wind.value, car.x);
    this.driver.value.copy(car);
    this.visibility.update(car, low, camera, velocity, pressure);
  }
}
export function discardField(library: T.Group) {
  releaseVisual(library);
}
