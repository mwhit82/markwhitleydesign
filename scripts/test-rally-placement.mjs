import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (name) =>
  import(await moduleUrl(resolve("components", name + ".ts")));
const { placeScenery } = await load("rally-v2/scenery-placement");
const { sceneryBatches } = await load("rally-v2/field-batches");
const { stagePoints } = await load("rally-core/stages");
const { presets } = await load("rally-core/destinations");
const { RouteIndex } = await load("rally-core/route-index");
const { finishLayout } = await load("rally-v2/atmosphere");

function plan(selection) {
  const points = stagePoints(selection);
  const index = new RouteIndex(points);
  const obstacles = Object.freeze([
    Object.freeze({ x: 51, z: 48, radius: 1.5 }),
  ]);
  const atmosphere = { layout: finishLayout(points), reserved: () => false };
  const props = [];
  const layout = placeScenery(
    { selection, points, obstacles, atmosphere },
    selection.stage,
    index,
    () => 2,
    [],
    true,
    {
      place: (key, item) => props.push([key, item]),
      fan: () => {},
      cast: () => {},
      contact: () => {},
    },
  );
  return { props, layout, index };
}

test("placement works without a renderer and preserves seeded obstacle and stream locations", () => {
  const { props, layout, index } = plan(presets.Finland);
  assert.equal(props[0][1].x, 51);
  assert.equal(props[0][1].z, 48);
  assert.ok(layout.bridges.length > 0);
  assert.equal(
    layout.bridges.length,
    props.filter(([key]) => key === "footbridge").length,
  );
  for (const bridge of layout.bridges)
    assert.ok(index.nearest(bridge.x, bridge.z).distance >= 14.5);
  assert.equal(layout.water.vertices.length / 3, layout.water.uv.length / 2);
  const again = plan(presets.Finland);
  assert.deepEqual(again.props, props);
  assert.deepEqual(again.layout.water, layout.water);
  assert.equal(plan(presets.Utah).layout.water, undefined);
});

test("both batching policies retain every placement exactly once and keep tree atlas cells separate", () => {
  const { props } = plan(presets.Japan);
  const counts = [];
  for (const mobile of [false, true]) {
    const { place, buckets } = sceneryBatches(mobile);
    for (const [key, item] of props) place(key, item);
    const pending = new Map(props.map(([key, item]) => [item, key]));
    const keys = [];
    for (const { key, items } of buckets.values()) {
      keys.push(key);
      for (const item of items) {
        assert.equal(pending.get(item), key);
        pending.delete(item);
      }
    }
    assert.equal(pending.size, 0);
    for (const key of ["wildlife", "rail", "roadside", "bend", "grass"])
      assert.ok(keys.filter((k) => k === key).length <= 1);
    counts.push({
      total: keys.length,
      trees: keys.filter((k) => k === "maple").length,
    });
  }
  assert.ok(counts[0].total > counts[1].total);
  assert.ok(counts[0].trees > 1);
  assert.equal(counts[0].trees, counts[1].trees);
});
