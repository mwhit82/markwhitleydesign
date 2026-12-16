import { isScenic } from "./terrain";
import * as T from "three";
import type { RallyWorld } from "./world";
import type { SeasonalPresentation } from "./presentation";
import type { RenderPipeline } from "./render-pipeline";
import { stageDefinition, timeOfDay } from "../rally-core/stages";
import { sitesFor, climbs } from "./landmarks";
import { Relief } from "./crest";
import { selectRamps } from "../rally-core/jumps";
import { RallyPlume } from "../rally-core/rally-effects";
import { StageScenery } from "./scenery";
import { buildRoad } from "./stage-road";
import { groundGrain } from "../rally-core/terrain-materials";
import { SurfaceEffects } from "../rally-core/surface-effects";
import { lighting, WeatherParticles } from "../rally-core/conditions";
import { CheckpointEffects } from "../rally-core/checkpoint-effects";
import { buildStageScenery } from "./stage-scenery";
import { Atmosphere } from "./atmosphere";

function lightStage(world: RallyWorld, pipeline: RenderPipeline) {
  const stage = stageDefinition(world.selection);
  const weather = world.selection.weather,
    preset = lighting(world.selection),
    sky = timeOfDay(world.selection) === "midday" ? stage.sky : preset.sky;
  const fogColor = new T.Color(sky);
  if (weather === "fog" || weather === "haze")
    fogColor.lerp(
      new T.Color(
        timeOfDay(world.selection) === "night" ? "#657487" : "#c2c9c4",
      ),
      0.55,
    );
  world.scene.background = fogColor;
  world.renderer.setClearColor(fogColor);
  world.scene.fog = new T.Fog(fogColor, preset.near, preset.far);
  const { hemisphere, sun } = pipeline;
  hemisphere.color.set(preset.fill);
  hemisphere.groundColor.set(preset.ground);
  hemisphere.intensity = preset.ambient;
  sun.color.set(preset.sun);
  sun.intensity = preset.power;
  sun.position.set(...(preset.position as [number, number, number]));
}

export function* loadStage(
  world: RallyWorld,
  presentation: SeasonalPresentation,
  pipeline: RenderPipeline,
) {
  const yard = world.selection.yard;
  let ramps = selectRamps(world.points, world.selection);
  if (!ramps.length) ramps = selectRamps(world.points, world.selection, true);
  if (yard) ramps = ramps.slice(0, yard.features);
  world.atmosphere = new Atmosphere(
    world.points,
    world.selection,
    world.miniature.mobile,
    presentation?.createSupporters(),
    ramps,
  );
  world.root.add(world.atmosphere.group);
  yield "Planning the route";
  world.sites = world.selection.tour
    ? sitesFor(world.points, world.atmosphere)
    : [];
  if (world.selection.tour)
    ramps = ramps.concat(climbs(world.points, world.selection, ramps));

  lightStage(world, pipeline);
  const stage = stageDefinition(world.selection),
    weather = world.selection.weather;
  world.checkpointEffects = new CheckpointEffects(
    world.atmosphere.reduced,
    true,
    world.checkpointPanels,
  );
  world.root.add(world.checkpointEffects.group);
  const service = world.atmosphere.layout.center;
  const base = world.meshes.box(
    Math.max(170, Math.abs(service.x) * 2 + 32),
    3,
    Math.max(160, Math.abs(service.z) * 2 + 32),
    "#ffffff",
    0,
    -1.8,
    0,
  );
  if (!isScenic(world.selection.stage))
    base.material.map = groundGrain(stage.ground);
  yield "Painting the road";
  const { road, relief } = yield* buildRoad(
    world.root,
    world.selection,
    world.points,
    ramps,
    presentation,
    world.miniature.mobile,
    world.miniature.lean,
    world.renderer.capabilities.getMaxAnisotropy(),
  );

  const heights = relief ? new Relief() : undefined;
  if (heights && relief) {
    heights.add(relief.road, 0.04);
    heights.add(relief.earth, 0);
    world.crest.reset();
  }
  yield "Placing trackside details";
  const scenery = new StageScenery(
    world.selection,
    world.points,
    (x, z) =>
      !!yard ||
      world.atmosphere.reserved(x, z) ||
      ramps.some(
        (r) =>
          Math.hypot(x - world.points[r.index].x, z - world.points[r.index].z) <
          27,
      ),
  );
  world.root.add(scenery.group);
  const surfaceEffects = new SurfaceEffects(
    world.selection,
    world.points,
    world.atmosphere.reduced,
    world.points,
    ramps,
    true,
    scenery.crossings,
  );
  world.root.add(surfaceEffects.group);
  const fallbackScenery = buildStageScenery(world, ramps, presentation);

  if (["rain", "snow", "wind", "haze"].includes(weather)) {
    world.precipitation = new WeatherParticles(
      weather,
      world.atmosphere.reduced || world.miniature.mobile,
    );
    world.root.add(world.precipitation.object);
  }

  return {
    ramps,
    heights,
    road,
    bounds: relief?.bounds,
    scenery,
    surfaceEffects,
    base,
    fallbackScenery,
  };
}

type LoadedStage =
  ReturnType<typeof loadStage> extends Generator<string, infer Result>
    ? Result
    : never;

// Presentation grounds its props against the newly installed road.
export function* attachStage(
  world: RallyWorld,
  presentation: SeasonalPresentation,
  pipeline: RenderPipeline,
  loaded: LoadedStage,
) {
  const { road, base, fallbackScenery, surfaceEffects } = loaded;
  const { sun, hemisphere } = pipeline;
  const weather = world.selection.weather;
  yield* presentation.stage(
    world,
    road,
    base,
    fallbackScenery,
    surfaceEffects,
    sun,
    hemisphere,
  );
  if (presentation.hasWake) return;
  const plume = new RallyPlume(
    weather === "rain"
      ? "#adbdc4"
      : weather === "snow"
        ? "#e7eeee"
        : stageDefinition(world.selection).dust,
    weather === "rain",
    world.atmosphere.reduced,
  );
  world.root.add(plume.group);
  return plume;
}
