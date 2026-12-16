import { extraVerge } from "../rally-core/course-width";
import * as T from "three";
import { species } from "./wildlife";
import { stageCalls } from "./navigation";
import { randomSource, valueNoise } from "./noise";
import { courseScale } from "../rally-core/stages";
import type { RouteIndex } from "../rally-core/route-index";
import type { RallyWorld } from "./world";
import type { Biome } from "./terrain";
import { planStreams } from "./stream-layout";

export type Placement = {
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
  tint: number;
};
export const groundCover =
  /^(grass|sedge|straw|flowers|agave|grit|bracken|fern)$/;
export const botanical =
  /^(beech|fir|frost|maple|grass|sedge|straw|flowers|agave|bracken|fern)$/;

export type Marker = { x: number; z: number; roof: number; r: number };
type PlacementSink = {
  place: (key: string, item: Placement) => void;
  contact: (
    key: string,
    x: number,
    z: number,
    angle: number,
    size: number,
    opacity?: number,
  ) => void;
  cast: (
    key: string,
    x: number,
    z: number,
    size: number,
    angle: number,
  ) => void;
  fan: (x: number, y: number, z: number, angle: number, size: number) => void;
  finish?: (key: string, x: number, z: number, size: number) => void;
};

// Emit in seeded order so renderers can batch as they go without retaining a second copy.
export function placeScenery(
  world: Pick<
    RallyWorld,
    "points" | "sites" | "obstacles" | "selection" | "atmosphere"
  >,
  stage: Biome,
  index: RouteIndex,
  height: (x: number, z: number) => number,
  towers: readonly { x: number; z: number }[],
  raisedBanks: boolean,
  { place, contact, cast, fan, finish }: PlacementSink,
) {
  const markers: Marker[] = [],
    crowds: T.Vector3[] = [],
    chimneys: T.Vector3[] = [],
    snowTips: T.Vector3[] = [],
    bridges: T.Vector3[] = [];
  const random = randomSource(1848);
  const occupied = towers.map(({ x, z }) => ({ x, z, r: 1.8 }));
  const yard = world.selection?.yard,
    extent = courseScale(world.selection);
  const region = world.selection?.region;
  const snowy = stage === "alpine" || world.selection?.weather === "snow";
  const blossom = region === "japan" && !snowy;
  const tree = (x: number, z: number) => {
    if (snowy) return "frost";
    if (region === "scotland") return "fir";
    if (blossom) {
      // Plant in groves with more blossom beside the racing line.
      const near = index.nearest(x, z).distance < 18;
      const chance =
        (near ? 0.64 : 0.28) + 0.21 * Math.sin(x * 0.12 + z * 0.09);
      return random() < chance ? "maple" : "fir";
    }
    if (region === "namibia") return "yucca";
    if (stage === "desert") return "saguaro";
    if (random() < 0.36) return "fir";
    return stage === "mountain" ? "maple" : "beech";
  };
  const rock = snowy
    ? "snowrock"
    : stage === "desert"
      ? "sandstone"
      : "granite";
  const grove = valueNoise(853);
  const add = (
    key: string,
    x: number,
    z: number,
    size: number,
    angle = random() * Math.PI * 2,
  ) => {
    if (key === "fan") {
      contact(key, x, z, angle, size);
      // Preserve the seeded placement sequence used for the rest of the field.
      const turn = (random() - 0.5) * 0.45;
      fan(x, height(x, z), z, angle + turn, size);
      return;
    }
    finish?.(key, x, z, size);
    // A separate noise field keeps the rest of the seeded course unchanged.
    if (groundCover.test(key) && key !== "grit")
      size *=
        (0.81 + 0.29 * grove(x * 0.34, z * 0.34)) *
        (0.54 +
          0.46 *
            T.MathUtils.smoothstep(index.nearest(x, z).distance, 6.4, 11.8));
    const mesa = key.startsWith("mesa");
    contact(mesa ? "sandstone" : key, x, z, angle, size);
    if (/^(workshop|lodge|chalet|power|fence)$/.test(key)) {
      const radius = key === "power" ? 0.62 : key === "fence" ? 0.84 : 3.35;
      contact("footing", x, z, angle, size * radius, 0.73);
    }
    if (/^(granite|snowrock|sandstone)$/.test(key))
      contact("footing", x, z, angle, size * 1.18, 0.66);
    if (!groundCover.test(key)) cast(key, x, z, size, angle);
    if (
      /^(fir|beech|maple|frost|chalet|lodge|workshop|granite|sandstone|snowrock|saguaro)$/.test(
        key,
      ) &&
      index.nearest(x, z).distance < 24
    ) {
      const house = /^(chalet|lodge|workshop)$/.test(key);
      const h = house ? 6 : botanical.test(key) ? 7 : 2;
      markers.push({
        x,
        z,
        roof: height(x, z) + h * size,
        r: (house ? 3 : 1.45) * size,
      });
    }
    if (key==="frost" && snowTips.length<80 && index.nearest(x,z).distance<16) snowTips.push(new T.Vector3(x,height(x,z)+4.3*size,z));
    if (key === "footbridge") bridges.push(new T.Vector3(x, height(x, z), z));
    if (key === "chalet" || key === "lodge") {
      chimneys.push(
        new T.Vector3(
          x + (1.7 * Math.cos(angle) - 0.58 * Math.sin(angle)) * size,
          height(x, z) + 5.6 * size,
          z + (-1.7 * Math.sin(angle) - 0.58 * Math.cos(angle)) * size,
        ),
      );
    }
    place(key, {
      x,
      z,
      y:
        height(x, z) -
        (/^(granite|snowrock|sandstone)$/.test(key) ? size * 0.13 : 0),
      size: botanical.test(key)
        ? size * (1 + 0.19 * grove(x * 0.074, z * 0.074))
        : size,
      angle,
      tint:
        0.72 +
        random() * 0.51 +
        (botanical.test(key) ? 0.16 * grove(x * 0.12, z * 0.12) : 0),
    });
  };
  const clear = (x: number, z: number, r: number) => {
    if (
      Math.abs(x + 89 * extent) < 5 + r ||
      world.atmosphere.reserved(x, z) ||
      index.nearest(x, z).distance < extraVerge + 7.8 + r
    )
      return false;
    if (occupied.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2))
      return false;
    occupied.push({ x, z, r });
    return true;
  };
  // The physics generator owns every obstacle position. Keep its exact order and radius.
  for (const { x, z } of world.sites ?? []) {
    if (stage !== "desert" || region === "namibia")
      markers.push({ x, z, roof: height(x, z) + 8, r: 5 });
    occupied.push({ x, z, r: 10 });
  }
  for (const { x, z, radius } of world.obstacles) {
    if (radius > 6) continue;
    occupied.push({ x, z, r: 1.6 });
    if (stage === "mountain") add(rock, x, z, 1.55);
    else add(tree(x, z), x, z, 0.64 + random() * 0.55);
  }
  // Keep the photo positions in one culled batch with the same slope
  // sampling as the spectators. Never put a rail across a moving fan.
  for (const { x, z, angle } of world.atmosphere.railSites ?? []) {
    place("rail", { x, z, y: height(x, z), size: 1, angle, tint: 1 });
  }
  const firstBank = occupied.length;
  const water =
    !yard || yard.features >= 2
      ? planStreams(world, index, raisedBanks, height, occupied, add)
      : undefined;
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
      add("windsock", tx + 2.4 * Math.cos(yaw), tz - 2.4 * Math.sin(yaw), 1, 0);
    }
    const x = start.x + Math.cos(yaw) * side * (9.8 + extraVerge),
      z = start.z - Math.sin(yaw) * side * (9.8 + extraVerge);
    if (!clear(x, z, 1.8)) continue;
    add("fence", x, z, 0.98, yaw + Math.PI / 2);
    add(
      "marshalFlag",
      x + Math.sin(yaw) * 1.38,
      z + Math.cos(yaw) * 1.38,
      0.86,
      yaw - Math.PI / 2,
    );
    crowds.push(new T.Vector3(x, 0, z));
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
      index.nearest(x, z).distance > extraVerge + 8 &&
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
      p.x + side * Math.cos(yaw) * (offset + extraVerge) + Math.sin(yaw) * along,
      p.z - side * Math.sin(yaw) * (offset + extraVerge) + Math.cos(yaw) * along,
    ];
    const [hx, hz] = at(16, 0);
    if (i % 3 === 1 && clear(hx, hz, 4.5)) add("workshop", hx, hz, 1, yaw);
    else if (clear(hx, hz, 4.5))
      add(
        stage === "desert" ? "rescue" : stage === "alpine" ? "chalet" : "lodge",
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
    crowds.push(new T.Vector3(x, 0, z));
    for (let k = 0; k < 6; k++) {
      const [fx, fz] = at(10.34 + random() * 0.7, k * 0.59 - 1.45);
      if (
        index.nearest(fx, fz).distance > extraVerge + 7.6 &&
        !world.atmosphere.reserved(fx, fz)
      )
        add("fan", fx, fz, 0.9 + random() * 0.16, yaw - (side * Math.PI) / 2);
    }
  }
  // Reserve small groups before planting trees. Keep placement and tint
  // independent of the random stream for race obstacles and spectators.
  if (world.selection.tour && !yard) {
    const distances = [0];
    for (let i = 1; i < world.points.length; i++)
      distances.push(
        distances[i - 1] + world.points[i].distanceTo(world.points[i - 1]),
      );
    for (const note of stageCalls(world.points, distances, [])) {
      if (!/^(hairpin|1|2)-/.test(note.clips[0])) continue;
      const side = note.clips[0].endsWith("right") ? 1 : -1;
      const i = note.index,
        p = world.points[i],
        a = world.points[i - 4],
        b = world.points[i + 4];
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      // Outside bank, facing back towards the approach.
      const x = p.x + side * (9.4 + extraVerge) * Math.cos(yaw),
        z = p.z - side * (9.4 + extraVerge) * Math.sin(yaw);
      if (!clear(x, z, 1.21)) continue;
      const angle = yaw + Math.PI - side * 0.45;
      place("bend", { x, y: height(x, z), z, angle, size: 1, tint: side });
      contact("footing", x, z, angle, 0.8);
    }
    const wall = region === "scotland";
    const village = stage === "mountain" && !region;
    const radius = village ? 3.5 : wall ? 1.94 : 2.45;
    for (let i = 22; i < 632; i += wall ? 36 : 28) {
      const a = world.points[i - 2],
        b = world.points[i + 2],
        p = world.points[i];
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      const first = Math.sin(i * 2.31) > 0 ? 1 : -1;
      for (const side of [first, -first]) {
        let placed = false;
        const distance = side * (extraVerge + 8.35 + radius + 0.36 * Math.sin(i));
        for (let j = 0; j < (wall ? 4 : village ? 2 : 1); j++) {
          const offset = j * (wall ? 3.96 : 7.26);
          const x = p.x + c * distance + s * offset,
            z = p.z - s * distance + c * offset;
          const y = height(x, z);
          const slope = Math.max(
            Math.abs(height(x + 1.9 * s, z + 1.9 * c) - y),
            Math.abs(height(x - 1.9 * s, z - 1.9 * c) - y),
          );
          if (slope > (wall ? 0.48 : 0.75) || !clear(x, z, radius)) break;
          const angle = yaw - (side * Math.PI) / 2;
          placed = true;
          place("roadside", {
            x,
            y,
            z,
            angle,
            size: wall ? 1 : 0.9 + 0.09 * Math.cos(i + j),
            tint: 0.94 + 0.16 * Math.sin(i + j),
          });
          contact("footing", x, z, angle, radius, 0.68);
          if (village) {
            markers.push({ x, z, roof: y + 4.9, r: 2.8 });
            for (const end of [-1, 1])
              contact(
                "footing",
                x + end * s * 1.54,
                z + end * c * 1.54,
                angle,
                2.6,
                0.78,
              );
          }
          if (village) cast("lodge", x, z, 0.79, angle);
        }
        if (placed) break;
      }
    }

    const kind = species(world.selection);
    const scale =
      kind === "moose"
        ? 1.21
        : kind === "mouflon" || kind === "bighorn"
          ? 0.81
          : 1;
    // Pockets of open ground away from spectators, streams and road furniture.
    for (let i = 39; i < 630; i += 79) {
      const p = world.points[i],
        q = world.points[i + 1];
      const yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      const bank = Math.sin(i) > 0 ? 1 : -1;
      const count = kind === "moose" ? 1 : 2 + (i % 2);
      for (const side of [bank, -bank]) {
        let placed = false;
        for (let j = 0; j < count; j++) {
          const along = j * 3.9,
            offset = side * (12.4 + 2 * Math.sin(i + j * 2));
          const x = p.x + offset * c + along * s,
            z = p.z - offset * s + along * c;
          const y = height(x, z);
          if (
            Math.abs(height(x + 0.75, z) - height(x - 0.75, z)) > 0.22 ||
            Math.abs(height(x, z + 0.75) - height(x, z - 0.75)) > 0.22 ||
            !clear(x, z, 1.65)
          )
            continue;
          const size = scale * (1.05 - 0.105 * j);
          const angle = yaw + 0.63 * Math.sin(i + j) + (j === 1 ? Math.PI : 0);
          placed = true;
          place("wildlife", {
            x,
            y,
            z,
            angle,
            size,
            tint: 0.94 + 0.12 * Math.sin(x),
          });
          contact("footing", x, z, angle, 0.85 * size, 0.54);
        }
        if (placed) break;
      }
    }
  }
  for (let i = 0; i < (yard ? yard.features * 200 : 1760); i++) {
    const x = (random() * 244 - 122) * (yard ? 1.6 : 1),
      z = (random() * 244 - 122) * (yard ? 1.6 : 1);
    if (!clear(x, z, 2.1)) continue;
    const cliff = region !== "namibia" && stage === "desert" && random() < 0.5;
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
    add(
      kind,
      x,
      z,
      cliff
        ? 1.8 + random() * 2.7
        : 0.73 + random() * 0.65 + 0.27 * grove(x * 0.077, z * 0.077),
    );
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
    const d = extraVerge + (snowy ? 7.1 + random() * 0.8 : 10 + random() * 3.6);
    const x = p.x + side * Math.cos(yaw) * d,
      z = p.z - side * Math.sin(yaw) * d;
    if (snowy) {
      if (
        !world.atmosphere.reserved(x, z) &&
        index.nearest(x, z).distance > extraVerge + 7 &&
        !occupied.some(
          (o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 0.8) ** 2,
        )
      )
        add("snowbank", x, z, 0.75 + random() * 0.54, yaw);
    } else if (stage !== "desert" && clear(x, z, 1.44))
      add(i % 4 === 0 ? "timber" : "stump", x, z, 1.14, yaw + 0.32);
  }
  for (let i = 0; i < 7600; i++) {
    const k = Math.floor(random() * (world.points.length - 1)),
      p = world.points[k],
      q = world.points[k + 1];
    const a = Math.atan2(q.x - p.x, q.z - p.z);
    const d = (random() < 0.5 ? 1 : -1) * (extraVerge + 6.42 + random() ** 1.8 * 10);
    const x = p.x + d * Math.cos(a),
      z = p.z - d * Math.sin(a);
    if (
      index.nearest(x, z).distance < extraVerge + 6.3 ||
      world.atmosphere.reserved(x, z) ||
      bank.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < 2.8)
    )
      continue;
    if (i % 6 === 0 || snowy) {
      if (i % 3 === 0) add("grit", x, z, 0.09 + random() ** 3 * 0.62);
    } else {
      const type = blossom
        ? "grass"
        : stage === "forest"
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
      const patch = grove(x * 0.135, z * 0.135);
      if (patch < -0.43) {
        random();
        random();
      } else add(cover, x, z, size * (0.94 + 0.28 * patch));
    }
  }

  return { water, markers, crowds, chimneys, bridges, snowTips, grove, snowy, blossom };
}
