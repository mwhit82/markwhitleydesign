import { animal, graze, species } from "./wildlife";
import { stageCalls } from "./navigation";
import { roadside, chevrons } from "./roadside";
import { fieldMaterials } from "./field-materials";
import { canyonLandmark, desertProp, sandstoneGrain, shadeCanyon } from "./badlands";
import { Model,spectatorRail } from "./park";
import { groundContacts, sunlightShadows, tuft } from "./undergrowth";
import {FieldVisibility, Scatter, type Cell} from "./field-visibility";
import { randomSource, valueNoise } from "./noise";
import { landmark, hillsideDetails } from "./landmarks";
import { courseScale } from "../rally-core/stages";
import { bakeContacts, type Biome } from "./terrain";
import { daylight } from "./daylight";
import * as T from "three";
import { streams, serviceRoad } from "./verges";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { RallyWorld } from "./world";
import { RouteIndex } from "../rally-core/route-index";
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
  return (await new GLTFLoader().parseAsync(buffer.slice(0), "")).scene;
}

type Placement = {
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
  tint: number;
};
const groundCover = /^(grass|sedge|straw|flowers|agave|grit|bracken|fern)$/;
const botanical =
  /^(beech|fir|frost|maple|grass|sedge|straw|flowers|agave|bracken|fern)$/;

export class Field {
  group = new T.Group();
  cells: Cell[] = [];
  crowds: T.Vector3[] = [];
  wind = { value: 0 };
  readonly cloudTime={value:0};
  private driver = { value: new T.Vector3() };
  readonly visibility: FieldVisibility;
  private traffic?: (time: number, x: number) => void;
  readonly chimneys: T.Vector3[] = [];
  readonly bridges: T.Vector3[] = [];
  readonly foliage: Promise<void>[] = [];
  // Short history in world space, shared by all verge instances. Timestamps
  // keep the spring-back independent of frame rate, even if the car stops.
  private trail = { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, -1, 0)) };
  resetTrail() {
    for (const sample of this.trail.value) sample.w = 0;
  }
  // Static sightline and passing-audio proxies. Only nearby props participate.
  private readonly markers: {x:number;z:number;roof:number;r:number}[]=[];
  clearance(x:number,z:number) {
    let top = -Infinity;
    for(const m of this.markers)
      if(Math.abs(x-m.x)<m.r && Math.abs(z-m.z)<m.r) top=Math.max(top,m.roof);
    return top;
  }
  passBy(p:T.Vector3, right:T.Vector3) {
    let closest=144, pan=0;
    for (const m of this.markers) {
      const x=m.x-p.x,z=m.z-p.z,d=x*x+z*z;
      if(d>=closest) continue;
      closest=d;
      pan=(x*right.x+z*right.z)/Math.max(1,Math.sqrt(d));
    }
    return (1-Math.sqrt(closest)/12)*pan;
  }
  private readonly exposure={value:new T.Vector3()};
  private readonly mobile: boolean;
  constructor(
    world: RallyWorld,
    stage: Biome,
    library: T.Group,
    height: (x: number, z: number) => number,
    base: T.Mesh,
    finish?: import("./finish").StageFinish,
    towers: { x: number; z: number }[] = [],
    powder = {value:0},
    wear?: T.DataTexture,
  ) {
    this.mobile = !!world.miniature?.mobile;
    this.visibility = new FieldVisibility(this.mobile, this.cells, base.geometry);
    const index = new RouteIndex(world.points),
      random = randomSource(1848);
    const buckets = new Map<string, { key: string; items: Placement[] }>();
    const occupied = towers.map(({ x, z }) => ({ x, z, r: 1.8 }));
    const yard = world.selection?.yard,
      extent = courseScale(world.selection);
    const region = world.selection?.region;
    const snowy = stage === "alpine" || world.selection?.weather === "snow";
    const blossom = region === "japan" && !snowy;
    const night = world.selection.timeOfDay === "night";
    const tree = (x: number, z: number) => {
      if (snowy) return "frost";
      if (region === "scotland") return "fir";
      if (blossom) {
        // Plant in groves with more blossom beside the racing line.
        const near = index.nearest(x, z).distance < 18;
        const chance = (near ? .64 : .28) + .21 * Math.sin(x*.12 + z*.09);
        return random() < chance ? "maple" : "fir";
      }
      if (region === "namibia") return "yucca";
      if (stage === "desert") return "saguaro";
      if (random() < 0.36) return "fir";
      return stage === "mountain" ? "maple" : "beech";
    };
    const rock = snowy ? "snowrock" : stage === "desert" ? "sandstone" : "granite";
    // Leave the Namib dunes and their original plant library alone.
    const utah = stage === "desert" && region !== "namibia";
    const grain = utah ? sandstoneGrain() : undefined;
    const grove = valueNoise(853);
    const contact = groundContacts(base, extent);
    const light = daylight(world.selection);
    const desertSun = utah && light.shadow ? light.direction : null;
    // Desktop already renders dynamic shadows from the directional light.
    const cast = sunlightShadows(contact, light.direction, this.mobile ? light.shadow : 0);
    const add = (
      key: string,
      x: number,
      z: number,
      size: number,
      angle = random() * Math.PI * 2,
    ) => {
      if (key === "fan") {
        contact(key,x,z,angle,size);
        // Preserve the seeded placement sequence used for the rest of the field.
        const turn = (random() - 0.5) * 0.45;
        world.atmosphere.supporters?.add(
          x,
          height(x, z),
          z,
          angle + turn,
          size,
        );
        return;
      }
      finish?.addProp(key, x, z, size);
      // A separate noise field keeps the rest of the seeded course unchanged.
      if (groundCover.test(key) && key !== "grit")
        size *= (0.81 + 0.29 * grove(x * 0.34, z * 0.34)) * (.54+.46*T.MathUtils.smoothstep(index.nearest(x,z).distance,6.4,11.8));
      const mesa = key.startsWith("mesa");
      contact(mesa ? "sandstone" : key, x, z, angle, size);
      if(/^(workshop|lodge|chalet|power|fence)$/.test(key)){
        const radius=key==="power"?.62:key==="fence"?.84:3.35;
        contact("footing",x,z,angle,size*radius,.73);
      }
      if (/^(granite|snowrock|sandstone)$/.test(key))
        contact("footing", x, z, angle, size * 1.18, .66);
      if (!groundCover.test(key)) cast(key, x, z, size, angle);
      if (/^(fir|beech|maple|frost|chalet|lodge|workshop|granite|sandstone|snowrock|saguaro)$/.test(key)
          && index.nearest(x,z).distance<24) {
        const house=/^(chalet|lodge|workshop)$/.test(key);
        const h=house?6:botanical.test(key)?7:2;
        this.markers.push({x,z,roof:height(x,z)+h*size,r:(house?3:1.45)*size});
      }
      const span = /^(mesa|sandstone|saguaro)/.test(key) ? 38 : 64;
      if (key === "footbridge")
        this.bridges.push(new T.Vector3(x, height(x, z), z));
      if (key === "chalet" || key === "lodge") {
        this.chimneys.push(
          new T.Vector3(
            x + (1.7 * Math.cos(angle) - 0.58 * Math.sin(angle)) * size,
            height(x, z) + 5.6 * size,
            z + (-1.7 * Math.sin(angle) - 0.58 * Math.cos(angle)) * size,
          ),
        );
      }
      // On phones, combine each prop type into one batch and clip individual
      // instances. Tree atlas tiles have a separate per-instance variation
      // attribute, so keep those inexpensive quads in their original cells.
      const cell =
        groundCover.test(key) ||
        (this.mobile && !/^(beech|fir|maple|frost)$/.test(key))
          ? key
          : key + ":" + Math.floor(x / span) + ":" + Math.floor(z / span);
      let bucket = buckets.get(cell);
      if (!bucket) {
        bucket = { key, items: [] };
        buckets.set(cell, bucket);
      }
      bucket.items.push({
        x,
        z,
        y: height(x, z) - (/^(granite|snowrock|sandstone)$/.test(key) ? size*.13 : 0),
        size: botanical.test(key) ? size*(1+.19*grove(x*.074,z*.074)) : size,
        angle,
        tint: 0.72 + random() * 0.51 + (botanical.test(key) ? .16*grove(x*.12,z*.12) : 0),
      });
    };
    const clear = (x: number, z: number, r: number) => {
      if (
        Math.abs(x + 89 * extent) < 5 + r ||
        world.atmosphere.reserved(x, z) ||
        index.nearest(x, z).distance < 7.8 + r
      )
        return false;
      if (
        occupied.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2)
      )
        return false;
      occupied.push({ x, z, r });
      return true;
    };
    if (world.selection?.tour)
      hillsideDetails(this.group, world.selection, world.points, height, index);
    // The physics generator owns every obstacle position. Keep its exact order and radius.
    for (const [i, site] of (world.sites ?? []).entries()) {
      const model = grain
        ? canyonLandmark(i, grain)
        : landmark(world.selection, i);
      const { x, z } = site;
      model.position.set(x, height(x, z), z);
      model.rotation.y = 0.24 + 0.34 * Math.sin(i * 6.9);
      if (grain) shadeCanyon(i, model, this.mobile ? desertSun : null, contact);
      if (!grain || model.name === "landmark-outcrop")
        cast("site", x, z, 1, model.rotation.y);
      if (!grain && model.name==="landmark-outcrop") {
        const c=Math.cos(model.rotation.y),s=Math.sin(model.rotation.y);
        for(let k=0;k<4;k++){
          const dx=Math.sin(k*1.6)*4,dz=Math.cos(k*1.6)*3;
          contact("footing",x+c*dx+s*dz,z+c*dz-s*dx,0,3.5,.83);
        }
      }
      if (!grain) this.markers.push({x,z,roof:model.position.y+8,r:5});
      model.userData.anchor = site.anchor;
      this.group.add(model);
      occupied.push({ x, z, r: 10 });
    }
    for (const { x, z, radius } of world.obstacles) {
      if (radius > 6) continue;
      occupied.push({ x, z, r: 1.6 });
      if (stage === "mountain") add(rock, x, z, 1.55);
      else add(tree(x, z), x, z, 0.64 + random() * 0.55);
    }
    if (!yard) {
      const verge = world.selection?.tour ? new T.Group() : this.group;
      verge.position.x = -89 * (extent - 1);
      if (verge !== this.group) this.group.add(verge);
      const drive = serviceRoad(verge, library, stage);
      if (drive) this.traffic = (t, x) => drive(t, x - verge.position.x);
    }
    // Keep the photo positions in one culled batch with the same slope
    // sampling as the spectators. Never put a rail across a moving fan.
    for (const {x,z,angle} of world.atmosphere.railSites ?? []) {
      const cell = buckets.get("rail") ?? {key:"rail", items:[] as Placement[]};
      cell.items.push({x,z,y:height(x,z),size:1,angle,tint:1});
      buckets.set("rail",cell);
    }
    const firstBank = occupied.length;
    if (!yard || yard.features >= 2)
      streams(world, this.group, height, occupied, add, this.wind);
    const bank = occupied.slice(firstBank);
    // Keep the start marshals and support vehicle on the outside of the first straight.
    const start = world.points[0],
      first = world.points[4];
    const yaw = Math.atan2(first.x - start.x, first.z - start.z);
    for (const side of [1, -1]) {
      const along = -3.5;
      const tx = start.x + Math.cos(yaw) * side * 16 + Math.sin(yaw) * along,
        tz = start.z - Math.sin(yaw) * side * 16 + Math.cos(yaw) * along;
      if (clear(tx, tz, 3.25)) {
        add("workshop", tx, tz, 1, yaw);
        add(
          "windsock",
          tx + 2.4 * Math.cos(yaw),
          tz - 2.4 * Math.sin(yaw),
          1,
          0,
        );
      }
      const x = start.x + Math.cos(yaw) * side * 9.8,
        z = start.z - Math.sin(yaw) * side * 9.8;
      if (!clear(x, z, 1.8)) continue;
      add("fence", x, z, 0.98, yaw + Math.PI / 2);
      add(
        "marshalFlag",
        x + Math.sin(yaw) * 1.38,
        z + Math.cos(yaw) * 1.38,
        0.86,
        yaw - Math.PI / 2,
      );
      this.crowds.push(new T.Vector3(x, 0, z));
      for (let i = -1; i <= 1; i++)
        add(
          "fan",
          x + Math.sin(yaw) * i + Math.cos(yaw) * side * 0.67,
          z + Math.cos(yaw) * i - Math.sin(yaw) * side * 0.67,
          1,
          yaw - (side * Math.PI) / 2,
        );
      const vx = x + Math.cos(yaw) * side * 4,
        vz = z - Math.sin(yaw) * side * 4;
      if (clear(vx, vz, 2.1)) add("service", vx, vz, 0.93, yaw + 0.12);
    }
    const { center, angle } = world.atmosphere.layout;
    const bay = world.selection?.tour ? 12 : 7;
    for (const side of [-1, 1]) {
      const x = center.x + side * Math.cos(angle) * bay,
        z = center.z - side * Math.sin(angle) * bay;
      if (
        index.nearest(x, z).distance > 8 &&
        (!world.selection?.tour ||
          world.atmosphere.layout.approach
            .getPoints(12)
            .every((p) => Math.hypot(p.x - x, p.z - z) > 7))
      )
        add(side < 0 ? "rescue" : "service", x, z, 0.78, angle);
    }
    for (
      let i = 4;
      i < 640 && (!yard || yard.features > 1);
      i += yard ? Math.floor(155 / yard.features) : 31
    ) {
      const p = world.points[i],
        q = world.points[i + 1],
        yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const side = random() > 0.5 ? 1 : -1;
      const at = (offset: number, along: number) => [
        p.x + side * Math.cos(yaw) * offset + Math.sin(yaw) * along,
        p.z - side * Math.sin(yaw) * offset + Math.cos(yaw) * along,
      ];
      const [hx, hz] = at(16, 0);
      if (i % 3 === 1 && clear(hx, hz, 4.5)) add("workshop", hx, hz, 1, yaw);
      else if (clear(hx, hz, 4.5))
        add(
          stage === "desert"
            ? "rescue"
            : stage === "alpine"
              ? "chalet"
              : "lodge",
          hx,
          hz,
          1,
          yaw + Math.PI / 2,
        );
      const [x, z] = at(9.8, 0);
      if (!clear(x, z, 1.85)) continue;
      add("fence", x, z, 1, yaw + Math.PI / 2);
      if (i % 2 === 0)
        add(
          "marshalFlag",
          x + Math.sin(yaw) * 1.7,
          z + Math.cos(yaw) * 1.7,
          0.87,
          yaw - Math.PI / 2,
        );
      const [vx, vz] = at(14, 5.3);
      if (clear(vx, vz, 3))
        add(i % 2 ? "rescue" : "service", vx, vz, 1, yaw + 0.24);
      const [px, pz] = at(12, -4.3);
      if (clear(px, pz, 1.3)) add("power", px, pz, 1, yaw);
      this.crowds.push(new T.Vector3(x, 0, z));
      for (let k = 0; k < 6; k++) {
        const [fx, fz] = at(10.34 + random() * 0.7, k * 0.59 - 1.45);
        if (
          index.nearest(fx, fz).distance > 7.6 &&
          !world.atmosphere.reserved(fx, fz)
        )
          add("fan", fx, fz, 0.9 + random() * 0.16, yaw - (side * Math.PI) / 2);
      }
    }
    // Reserve small groups before planting trees. Keep placement and tint
    // independent of the random stream for race obstacles and spectators.
    if (world.selection.tour && !yard) {
      const distances=[0];
      for(let i=1;i<world.points.length;i++)distances.push(distances[i-1]+world.points[i].distanceTo(world.points[i-1]));
      const bends:Placement[]=[];
      for(const note of stageCalls(world.points,distances,[])){
        if(!/^(hairpin|1|2)-/.test(note.clips[0]))continue;
        const side=note.clips[0].endsWith("right")?1:-1;
        const i=note.index, p=world.points[i], a=world.points[i-4], b=world.points[i+4];
        const yaw=Math.atan2(b.x-a.x,b.z-a.z);
        // Outside bank, facing back towards the approach.
        const x=p.x+side*9.4*Math.cos(yaw),z=p.z-side*9.4*Math.sin(yaw);
        if(!clear(x,z,1.21))continue;
        const angle=yaw+Math.PI-side*.45;
        bends.push({x,y:height(x,z),z,angle,size:1,tint:side});
        contact("footing",x,z,angle,.8);
      }
      if(bends.length)buckets.set("bend",{key:"bend",items:bends});
      const wall = region === "scotland";
      const village = stage === "mountain" && !region;
      const radius = village ? 3.5 : wall ? 1.94 : 2.45;
      const items: Placement[] = [];
      for (let i = 22; i < 632; i += wall ? 36 : 28) {
        const a = world.points[i-2], b = world.points[i+2], p = world.points[i];
        const yaw = Math.atan2(b.x-a.x,b.z-a.z);
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const first = Math.sin(i*2.31)>0 ? 1 : -1;
        for (const side of [first,-first]) {
          const start = items.length;
          const distance = side * (8.35 + radius + .36*Math.sin(i));
          for(let j=0;j<(wall?4:village?2:1);j++){
            const offset = j*(wall?3.96:7.26);
            const x=p.x+c*distance+s*offset,z=p.z-s*distance+c*offset;
            const y=height(x,z);
            const slope=Math.max(
              Math.abs(height(x+1.9*s,z+1.9*c)-y),
              Math.abs(height(x-1.9*s,z-1.9*c)-y));
            if(slope>(wall?.48:.75) || !clear(x,z,radius))break;
            const angle=yaw-side*Math.PI/2;
            items.push({x,y,z,angle,size:wall?1:.9+.09*Math.cos(i+j),tint:.94+.16*Math.sin(i+j)});
            contact("footing",x,z,angle,radius,.68);
            if(village) {
              this.markers.push({x,z,roof:y+4.9,r:2.8});
              for (const end of [-1,1])
                contact("footing",x+end*s*1.54,z+end*c*1.54,angle,2.6,.78);
            }
            if(village)cast("lodge",x,z,.79,angle);
          }
          if(items.length>start)break;
        }
      }
      if(items.length)buckets.set("roadside",{key:"roadside",items});

      const herd: Placement[] = [];
      const kind = species(world.selection);
      const scale = kind === "moose" ? 1.21 : kind === "mouflon" || kind === "bighorn" ? .81 : 1;
      // Pockets of open ground away from spectators, streams and road furniture.
      for (let i = 39; i < 630; i += 79) {
        const p = world.points[i], q = world.points[i + 1];
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const bank = Math.sin(i) > 0 ? 1 : -1;
        const count = kind === "moose" ? 1 : 2 + i % 2;
        for (const side of [bank, -bank]) {
          const start = herd.length;
          for (let j = 0; j < count; j++) {
            const along = j * 3.9, offset = side * (12.4 + 2 * Math.sin(i + j * 2));
            const x = p.x + offset * c + along * s, z = p.z - offset * s + along * c;
            const y = height(x, z);
            if (Math.abs(height(x+.75,z)-height(x-.75,z)) > .22 ||
                Math.abs(height(x,z+.75)-height(x,z-.75)) > .22 ||
                !clear(x,z,1.65)) continue;
            const size = scale * (1.05 - .105 * j);
            const angle = yaw + .63 * Math.sin(i + j) + (j === 1 ? Math.PI : 0);
            herd.push({ x,y,z,angle,size,tint:.94+.12*Math.sin(x) });
            contact("footing",x,z,angle,.85*size,.54);
          }
          if (herd.length > start) break;
        }
      }
      if (herd.length) buckets.set("wildlife", {key:"wildlife", items:herd});
    }
    for (let i = 0; i < (yard ? yard.features * 200 : 1760); i++) {
      const x = (random() * 244 - 122) * (yard ? 1.6 : 1),
        z = (random() * 244 - 122) * (yard ? 1.6 : 1);
      if (!clear(x, z, 2.1)) continue;
      const cliff =
        region !== "namibia" && stage === "desert" && random() < 0.5;
      const kind =
        region === "namibia"
          ? i % 3
            ? "sandstone"
            : "yucca"
          : cliff
            ? i % 4 === 0
              ? rock
              : "mesa" + (i % 3)
            : stage === "desert"
              ? ["pear", "yucca", "saguaro", "pear", "saguaro"][i % 5]
              : tree(x, z);
      add(kind, x, z, cliff ? 1.8 + random() * 2.7 : 0.73 + random() * 0.65 + .27*grove(x*.077,z*.077));
    }
    for (
      let i = 10;
      i < 638 && (!yard || yard.features > 0);
      i += snowy ? 4 : 9
    ) {
      const p = world.points[i],
        q = world.points[i + 1],
        yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const side = random() < 0.5 ? -1 : 1;
      const d = snowy ? 7.1 + random() * 0.8 : 10 + random() * 3.6;
      const x = p.x + side * Math.cos(yaw) * d,
        z = p.z - side * Math.sin(yaw) * d;
      if (snowy) {
        if (
          !world.atmosphere.reserved(x, z) &&
          index.nearest(x, z).distance > 7 &&
          !occupied.some(
            (o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 0.8) ** 2,
          )
        )
          add("snowbank", x, z, 0.75 + random() * 0.54, yaw);
      } else if (stage !== "desert" && clear(x, z, 1.44))
        add(i % 4 === 0 ? "timber" : "stump", x, z, 1.14, yaw + 0.32);
    }
    for (let i = 0; i < 7600; i++) {
      const k = Math.floor(random() * 650),
        p = world.points[k],
        q = world.points[k + 1];
      const a = Math.atan2(q.x - p.x, q.z - p.z);
      const d = (random() < 0.5 ? 1 : -1) * (6.42 + random() ** 1.8 * 10);
      const x = p.x + d * Math.cos(a),
        z = p.z - d * Math.sin(a);
      if (
        index.nearest(x, z).distance < 6.3 ||
        world.atmosphere.reserved(x, z) ||
        bank.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < 2.8)
      )
        continue;
      if (i % 6 === 0 || snowy) {
        if (i % 3 === 0) add("grit", x, z, 0.09 + random() ** 3 * 0.62);
      } else {
        const type =
          blossom ? "grass" : stage === "forest"
            ? i % 8
              ? "grass"
              : "flowers"
            : stage === "mountain"
              ? "sedge"
              : i % 9
                ? "straw"
                : "agave";
        const cover =
          i % 11 === 0 && stage !== "desert"
            ? stage === "mountain" && !blossom
              ? "bracken"
              : "fern"
            : type;
        // Preserve the seeded stream even in sparse patches.
        const size = 0.68 + random() * 1.38;
        if (grove(x*.135,z*.135)<-.52) { random(); random(); }
        else add(cover, x, z, size);
      }
    }
    const pebble = new T.IcosahedronGeometry(1, 0)
      .scale(1.14, 0.68, 0.89)
      .translate(0, 0.22, 0);
    const pebbleCount = pebble.attributes.position.count;
    const pebbleColors = new T.BufferAttribute(
      new Float32Array(pebbleCount * 3),
      3,
    );
    const stoneTint = new T.Color(
      snowy ? 0xc0cfdb : stage === "desert" ? 0xb75c37 : 0x928578,
    );
    for (let i = 0; i < pebbleCount; i++) {
      // Warp coincident corners identically to keep each stone watertight.
      const pos = pebble.attributes.position;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const fracture = grove(8*x + y, 7*z - 3*y);
      pos.setXYZ(i, x * (1 + .19 * fracture), y * .82 + .09 * fracture, z + .23*x);
      const light = 0.54 + 0.52 * y + 0.13 * fracture;
      pebbleColors.setXYZ(
        i,
        stoneTint.r * light,
        stoneTint.g * light,
        stoneTint.b * light,
      );
    }
    pebble.computeVertexNormals();
    pebble.setAttribute("color", pebbleColors);
    const wind = this.wind,
      driver = this.driver;
    const { matte, leaf, still, cabin, moving, marshal, canopy: createCanopy } =
      fieldMaterials(base.material as T.MeshStandardMaterial, {
        mobile: this.mobile,
        weather: world.selection.weather,
        timeOfDay: world.selection.timeOfDay,
        reduced: world.atmosphere.reduced,
        extent, powder, wear, wind, driver,
        cloudTime: this.cloudTime,
        exposure: this.exposure,
        trail: this.trail,
      });
    bakeContacts(base, extent, buckets.values());
    // Only load the crown atlases for this biome. The physical trees remain available
    // as a fallback until the images have decoded.
    const atlas = new Map<string, T.MeshBasicMaterial>();
    const shadows = new Map<string, T.MeshDepthMaterial>();
    const treeView = new T.Matrix4().lookAt(
      new T.Vector3(28, 36, 28),
      new T.Vector3(),
      new T.Vector3(0, 1, 0),
    );
    const crown = (key: string, items: Placement[]) => {
      if (!["beech", "maple", "fir", "frost"].includes(key)) return;
      let material = atlas.get(key);
      if (!material) {
        let ready!: () => void;
        this.foliage.push(
          new Promise<void>((resolve) => {
            ready = resolve;
          }),
        );
        const sakura = blossom && key === "maple";
        const map = new T.TextureLoader().load(
          "/rally-v2/" + (sakura ? "sakura" : key) + ".webp",
          () => {
            this.visibility.invalidate();
            ready();
          },
          undefined,
          ready,
        );
        map.colorSpace = T.SRGBColorSpace;
        map.anisotropy = 2;
        const color = sakura && night ? 0x9c859f : light.canopy;
        const crown = createCanopy(map, color);
        material = crown.material;
        shadows.set(key, crown.shadow);
        atlas.set(key, material);
      }
      const geo = new T.PlaneGeometry(11, 11, 1, 4);
      geo.setAttribute(
        "variation",
        new T.InstancedBufferAttribute(
          Float32Array.from(items, (p) =>
            Math.floor((p.angle * 16) / (Math.PI * 2)),
          ),
          1,
        ),
      );
      const mesh = new T.InstancedMesh(geo, material, items.length);
      mesh.customDepthMaterial = shadows.get(key);
      const sakura = blossom && key === "maple";
      mesh.name = "canopy-" + (sakura ? "sakura" : key);
      mesh.visible = false;
      items.forEach(({ x, y, z, size, tint }, i) => {
        temp.position.set(x, y + size * 4, z);
        temp.quaternion.setFromRotationMatrix(treeView);
        temp.scale.setScalar(size);
        temp.updateMatrix();
        mesh.setMatrixAt(i, temp.matrix);
        mesh.setColorAt(
          i,
          sakura
            ? tone.setRGB(tint, tint * (.86 + .19 * Math.cos(x)), tint * (.96 + .07 * Math.sin(z)))
            : snowy
            ? tone.setRGB(tint * 0.87, tint * 0.94, tint)
            : tone.setRGB(
                tint * (0.86 + 0.15 * Math.sin(x)),
                tint * (0.9 + 0.09 * Math.sin(z)),
                tint * (0.83 + 0.12 * Math.cos(z)),
              ),
        );
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      return mesh;
    };
    const rail = spectatorRail();
    rail.material.dispose();
    const desert = new Map<string, T.BufferGeometry>();
    let sandstone: typeof still | undefined;
    const herbs = new Map<string, T.BufferGeometry>();
    const temp = new T.Object3D(),
      tone = new T.Color();
    for (const { key, items } of buckets.values()) {
      const source = library.getObjectByName(key);
      if (/^(grass|straw|sedge|fern|bracken)$/.test(key) && !herbs.has(key))
        herbs.set(key, tuft(key));
      if (utah && !desert.has(key)) {
        const prototype = desertProp(key);
        if (prototype) desert.set(key, prototype);
      }
      const eroded = desert.has(key) && /^(mesa|sandstone)/.test(key);
      if (eroded && !sandstone) {
        sandstone = matte(0.93);
        sandstone.map = grain ?? null;
        sandstone.onBeforeCompile = still.onBeforeCompile;
      }
      let geometry = key === "bend" ? chevrons() : key === "wildlife" ? animal(world.selection) : key === "roadside" ? roadside(world.selection) : key === "rail" || key === "fence" ? rail.geometry : desert.get(key) ?? herbs.get(key) ?? (
        key === "grit"
          ? pebble
          : source instanceof T.Mesh
            ? source.geometry
            : undefined);
      if (!geometry) continue;
      if(key==="marshalFlag"){
        // One batch per sector, including the sleeve, hand and chequered cloth.
        const m=new Model(),navy=0x17212d,orange=0xf3651a;
        const ball=new T.SphereGeometry(.5,7,5);
        for(const k of [-1,1]){
          m.part(navy,-.37+k*.14,.51,0,.21,1,.24,0,0,k*.09);
          m.part(navy,-.37+k*.18,.1,.06,.22,.18,.39);
          m.part(orange,-.37+k*.29,1.32,0,.17,.6,.22,0,0,k*.26);
        }
        m.part(orange,-.37,1.27,0,.56,.8,.39);
        for(const y of [1.06,1.42])m.part(0xfaf2bc,-.37,y,0,.57,.075,.402);
        m.part(0xb67452,-.37,1.82,0,.36,.45,.36,0,0,0,ball);
        m.part(navy,-.37,1.99,.06,.42,.17,.47,0,0,0,ball);
        m.part(navy,-.015,1.27,0,.15,.41,.15);
        m.part(0xf8eed9,0,1.95,0,.06,1.72,.06);
        for(let col=0;col<6;col++)for(let row=0;row<3;row++)
          m.part((col+row)%2?navy:0xfff8ed,.125+col*.25,2.68-row*.25,0,.25,.028,.25);
        ball.dispose();
        const official=m.mesh("official");
        official.material.dispose();geometry=official.geometry;
      }
      const detail = groundCover.test(key);
      const mesh = new T.InstancedMesh(
        geometry,
        key === "lodge" || key === "chalet" || key==="workshop" ? cabin : eroded && sandstone
          ? sandstone
          : key==="marshalFlag"?marshal:key==="windsock"
            ? moving
            : botanical.test(key)
              ? leaf
              : still,
        items.length,
      );
      if(key==="bend"){
        const sign=matte(.62);
        sign.emissive.setHex(0x332600);
        sign.emissiveIntensity=night?1:.12;
        // Three does not support negatively scaled instances. Mirror the
        // artwork only, using the instance colour as the direction bit.
        sign.onBeforeCompile=shader=>{
          shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n if(instanceColor.r<.99) transformed.x=-transformed.x;");
        };
        mesh.material=sign;
      }
      if (key === "wildlife" && !world.atmosphere.reduced) {
        mesh.material = matte(.94);
        graze(mesh.material, wind, driver);
      }
      if (key === "roadside" && night && region === "japan") {
        const paper = matte(.86);
        paper.onBeforeCompile = (shader, renderer) => {
          still.onBeforeCompile(shader,renderer);
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
            if(vColor.r>.73 && vColor.g<.32) totalEmissiveRadiance+=vec3(2.,.54,.12);`);
        };
        mesh.material = paper;
      }
      mesh.name = "season-" + key;
      items.forEach(({ x, y, z, angle, size, tint }, i) => {
        temp.position.set(x, y - 0.016, z);
        temp.scale.setScalar(size);
        if (key === "fence") temp.scale.x *= 3.12;
        if (key === "grit") temp.scale.set(size * (1.25 - .28*tint), size * (.35 + .65*tint), size * tint);
        if (herbs.has(key)) temp.scale.y *= 0.63 + 0.35 * tint;
        if (desert.has(key)) {
          const variation = grove(x * .38, z * .38);
          temp.scale.y *= .98 + .29 * variation;
          temp.scale.z *= 1.02 - .19 * variation;
        }
        temp.rotation.set(0, angle, 0);
        temp.updateMatrix();
        mesh.setMatrixAt(i, temp.matrix);
        mesh.setColorAt(i, tone.setScalar(key==="bend"?(tint<0?.98:1):tint));
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      const centre = mesh.boundingSphere!.center;
      const canopy = crown(key, items);
      let scatter: Scatter | undefined;
      if (detail) scatter = new Scatter(mesh);
      else if ((this.mobile || key === "roadside" || key === "wildlife" || key === "bend") && !canopy) {
        scatter = new Scatter(mesh, true);
      }
      this.cells.push({
        mesh,
        canopy,
        x: centre.x,
        z: centre.z,
        detail,
        count: items.length,
        shadow: !detail,
        scatter,
      });
      this.group.add(mesh);
    }
    // The stage owns the used geometries. Drop the imported placeholder materials.
    const unused = new Set<T.Material>();
    library.traverse((o) => {
      if (o instanceof T.Mesh)
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          unused.add(m);
    });
    unused.forEach((m) => m.dispose());
    this.group.name = "seasonal-field";
  }
  update(
    car: T.Vector3,
    low: boolean,
    dt: number,
    camera?: T.Camera,
    velocity?: T.Vector3,
  ) {
    if(velocity && dt>0 && !low) this.exposure.value.copy(velocity).multiplyScalar(.009*T.MathUtils.smoothstep(velocity.lengthSq(),225,850));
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
    this.visibility.update(car, low, camera, velocity);
  }
}
export function discardField(library: T.Group) {
  releaseVisual(library);
}
