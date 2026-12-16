import { extraVerge, roadHalfWidth } from "../rally-core/course-width";
import { finishGantry } from "./finish-gantry";
import { Model } from "./park";
import { stageRoute } from "./stage-route";
import * as T from "three";
import { courseScale, stageDefinition } from "../rally-core/stages";
import { rampHeight, type Ramp } from "../rally-core/jumps";
import {
  clayMaps,
  textureClay,
  miniatureTrees,
  roadsideDetails,
} from "../rally-core/terrain-materials";
import {
  internationalFlags,
  roughShoulders,
} from "../rally-core/rally-effects";
import type { RallyWorld } from "./world";
import type { SeasonalPresentation } from "./presentation";
type Scenery = Pick<
  RallyWorld,
  | "root"
  | "selection"
  | "sites"
  | "obstacles"
  | "atmosphere"
  | "meshes"
  | "miniature"
  | "checkpoints"
  | "points"
  | "checkpointEffects"
>;
type SignRegistry = Pick<SeasonalPresentation, "registerSign">;

function placeProps(world: Scenery) {
  const route = stageRoute(world.points);
  const yard = world.selection.yard,
    stage = stageDefinition(world.selection),
    extent = courseScale(world.selection);
  const props = new T.Group();
  props.name = "fallback-scenery";
  world.obstacles.push(...world.sites);
  const treePlaces: {
    x: number;
    z: number;
    h: number;
  }[] = [];
  let seed = 42;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < (yard ? yard.features * 55 : 170); i++) {
    const x = (random() - 0.5) * 158 * extent,
      z = (random() - 0.5) * 148 * extent;
    if (
      world.sites.some((s) => Math.hypot(x - s.x, z - s.z) < 11) ||
      route.nearest(x, z).distance < 9 + extraVerge ||
      world.atmosphere.reserved(x, z)
    )
      continue;
    world.obstacles.push({ x, z, radius: 1.5 });
    const h = 3 + random() * 5;
    if (stage.id === "desert") {
      world.meshes.box(0.9, h, 0.9, "#74836a", x, h / 2, z, props);
      world.meshes.box(2.5, 0.6, 0.6, "#74836a", x + 0.6, h * 0.55, z, props);
      world.meshes.box(0.6, 1.6, 0.6, "#74836a", x + 1.5, h * 0.7, z, props);
      continue;
    }
    if (stage.id === "mountain") {
      const rock = new T.Mesh(
        new T.DodecahedronGeometry(2 + random() * 3, 0),
        world.meshes.material("#858984"),
      );
      rock.position.set(x, 1.5, z);
      rock.scale.y = 1.5;
      rock.castShadow = true;
      props.add(rock);
      continue;
    }
    treePlaces.push({ x, z, h });
  }
  props.add(miniatureTrees(treePlaces, stage.id === "alpine"));
  props.add(
    roadsideDetails(
      world.points,
      (x, z) => world.atmosphere.reserved(x, z),
      stage.id === "desert"
        ? "#b39a70"
        : stage.id === "alpine"
          ? "#cbd4c9"
          : "#82905b",
    ),
  );
  for (let i = 0; i < 90; i++) {
    const x = (random() - 0.5) * 150,
      z = (random() - 0.5) * 140;
    if (route.nearest(x, z).distance < 7 + extraVerge || world.atmosphere.reserved(x, z))
      continue;
    const rock = new T.Mesh(
      new T.DodecahedronGeometry(0.5 + random(), 0),
      world.meshes.material(
        stage.id === "desert"
          ? "#b68057"
          : stage.id === "alpine"
            ? "#eceded"
            : "#a3a48e",
      ),
    );
    rock.position.set(x, 0.3, z);
    rock.scale.y = 0.65;
    rock.castShadow = true;
    props.add(rock);
  }

  return props;
}

function placeGates(world: Scenery, ramps: Ramp[], presentation: SignRegistry) {
  const yard = world.selection.yard;
  if (!yard)
    world.checkpoints.forEach((idx, i) => {
      const p = world.points[idx],
        a = world.points[Math.max(0, idx - 1)],
        dir = new T.Vector3(p.z - a.z, 0, a.x - p.x).normalize();
      for (const side of [-1, 1]) {
        const x = p.x + dir.x * (roadHalfWidth + 0.4) * side,
          z = p.z + dir.z * (roadHalfWidth + 0.4) * side;
        const rise = rampHeight(idx, ramps) * 0.94;
        const post = world.meshes.box(
          0.25,
          1.7,
          0.25,
          "#eee3ca",
          x,
          0.85 + rise,
          z,
        );
        const flag = world.meshes.box(
          2,
          1.5,
          0.12,
          i === 17 ? "#e4bb48" : "#d65c3f",
          x,
          2.3 + rise,
          z,
        );
        flag.rotation.y = Math.PI / 4;
        world.checkpointEffects.register(i, flag);
        presentation.registerSign(flag, post);
      }
    });
  for (const idx of yard ? [] : [0, (world.points.length - 1)]) {
    const p = world.points[idx];
    const gate = new T.Group();
    gate.name = idx === 0 ? "start-gantry" : "finish-gantry";
    gate.position.copy(p);
    gate.scale.x = 1 + extraVerge / (idx === 0 ? 6 : 6.75);
    const tangent = world.points[Math.min(idx + 1, (world.points.length - 1))]
      .clone()
      .sub(world.points[Math.max(0, idx - 1)]);
    gate.rotation.y = Math.atan2(tangent.x, tangent.z);
    world.root.add(gate);
    const stripe = new Model();
    if (idx === (world.points.length - 1)) {
      finishGantry(gate, world.selection.timeOfDay === "night");
      for (let row = 0; row < 3; row++)
        for (let j = 0; j < 18; j++)
          stripe.part(
            (j + row) % 2 ? 0xfffcf1 : 0x14131c,
            (j - 8.5) * 0.68,
            0.09,
            (row - 1) * 0.68,
            0.68,
            0.04,
            0.68,
          );
    } else {
      // The overhead frame fades for the chase camera. Keep the road stripe opaque.
      const frame = new Model();
      for (const x of [-6, 6]) frame.part(0xf1e3c7, x, 0, 0, 0.4, 5, 0.4);
      frame.part(0xd65c3f, 0, 2.5, 0, 12.5, 1.4, 0.5);
      const beam = frame.mesh("timing-frame");
      beam.position.y = 2.5;
      beam.material.side = T.FrontSide;
      gate.add(beam);
      const labelCanvas = document.createElement("canvas");
      labelCanvas.width = 512;
      labelCanvas.height = 64;
      const labelPaint = labelCanvas.getContext("2d");
      if (labelPaint) {
        labelPaint.fillStyle = "#d65c3f";
        labelPaint.fillRect(0, 0, 512, 64);
        labelPaint.fillStyle = "#fff1d5";
        labelPaint.font = "900 42px sans-serif";
        labelPaint.textAlign = "center";
        labelPaint.textBaseline = "middle";
        labelPaint.fillText("START", 256, 34);
        const texture = new T.CanvasTexture(labelCanvas);
        texture.colorSpace = T.SRGBColorSpace;
        const label = new T.Mesh(
          new T.PlaneGeometry(10, 1.15),
          new T.MeshStandardMaterial({ map: texture }),
        );
        label.position.set(0, 5, -0.26);
        label.rotation.y = Math.PI;
        gate.add(label);
        const back = label.clone();
        back.position.z = 0.26;
        back.rotation.y = 0;
        gate.add(back);
      }
      for (let j = 0; j < 12; j++)
        stripe.part(j % 2 ? 0xeddfc7 : 0x344637, j - 5.5, 0.09, 0, 1, 0.04, 1);
    }
    const line = stripe.mesh("timing-stripe");
    line.material.side = T.FrontSide;
    line.castShadow = false;
    gate.add(line);
  }
}

export function buildStageScenery(
  world: Scenery,
  ramps: Ramp[],
  presentation: SignRegistry,
) {
  const stage = stageDefinition(world.selection),
    yard = world.selection.yard;
  const fallbackScenery = placeProps(world);
  placeGates(world, ramps, presentation);
  world.atmosphere.group.visible = !yard;

  // Keep the temporary props independent of the stage's shared clay maps.
  if (!world.miniature.mobile) textureClay(world.root, clayMaps());
  world.root.add(fallbackScenery);
  if (["forest", "desert", "alpine"].includes(world.selection.stage))
    world.root.add(
      roughShoulders(world.points, stage.edge, (x, z) =>
        world.atmosphere.reserved(x, z),
      ),
    );
  const jumpFlags = ramps
    .flatMap((r) => {
      const p = world.points[r.index],
        d = world.points[r.index + 1]
          .clone()
          .sub(world.points[r.index - 1])
          .normalize();
      return [-1, 1].map((side) =>
        p.clone().add(new T.Vector3(d.z * side * 11, 0, -d.x * side * 11)),
      );
    })
    .filter(
      (p) =>
        world.points.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 7) &&
        !world.atmosphere.reserved(p.x, p.z),
    );
  world.root.add(
    internationalFlags(jumpFlags, world.atmosphere.supporters?.clock),
  );
  return fallbackScenery;
}
