import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (n) => import(await moduleUrl(resolve(n + ".ts")));
const { presets, sandbox } = await load("components/rally-v2/destinations");
const { stagePoints, boardKey, validSelection } = await load(
  "components/rally/stages",
);
const { pace } = await load("components/rally-v2/driving");
const { validateRun } = await load("lib/rally/validation");
const { supportsStage } = await load("lib/rally/edition");
const { browseRequest } = await load("lib/rally/browse");

test("All destinations have distinct routes, verifiable splits and isolated boards", () => {
  const boards = new Set(),
    paths = new Set();
  assert.equal(Object.keys(presets).length, 7);
  for (const [id, preset] of Object.entries(presets))
    for (const track of [1, 2, 3])
      for (const reverse of [true, false]) {
        const course = { ...preset, track, reverse };
        assert.ok(validSelection(course));
        assert.ok(supportsStage("rally2", course));
        assert.equal(supportsStage("rally", course), false);
        assert.notEqual(
          boardKey(course),
          boardKey({ ...course, tour: undefined }),
        );
        const key = boardKey(course);
        const query = new URLSearchParams({
          edition: "v2",
          region: "original",
          ...course,
        });
        assert.deepEqual(browseRequest(query).keys, ["rally2:" + key]);
        boards.add(key);
        const points = stagePoints(course);
        paths.add(JSON.stringify(points));
        const trace = [];
        const sample = (p) => trace.push([trace.length / 4, p.x, p.z]);
        for (let i = 0; i < 32; i++) sample(points[0]);
        const step = (25 * pace) / 4;
        let left = step;
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1],
            b = points[i],
            distance = a.distanceTo(b);
          while (left <= distance) {
            sample(a.clone().lerp(b, left / distance));
            left += step;
          }
          left -= distance;
        }
        sample(points.at(-1));
        const time = trace.at(-1)[0];
        assert.ok(validateRun(course, time, trace, time), id);
      }
  assert.equal(boards.size, 42);
  assert.equal(paths.size, 42);
});
test("Practice layouts are bounded and never ranked", () => {
  const practice = sandbox();
  practice.yard.path = [
    [-144, -130],
    [144, -130],
    [144, 130],
    [-144, 130],
  ];
  assert.ok(
    stagePoints(practice).every(
      (p) => Math.abs(p.x) <= 152 && Math.abs(p.z) <= 142,
    ),
  );
  assert.equal(validSelection(practice), false);
  for (const edition of ["rally", "rally2"])
    assert.equal(supportsStage(edition, practice), false);
  assert.equal(validSelection({ ...presets.Japan, stage: "forest" }), false);
  assert.equal(
    validSelection({ ...presets.Finland, region: "sandbox" }),
    false,
  );
});

test("Every default destination gains distance and a longer sustained throttle section", async () => {
  const { routeLength } = await load("components/rally/stages");
  function openSection(selection) {
    const points = stagePoints(selection),
      step = routeLength(selection) / (points.length - 1),
      span = Math.ceil(12 / step);
    let best = 0,
      run = 0;
    for (let i = span; i < points.length - span; i++) {
      const inbound = points[i]
        .clone()
        .sub(points[i - span])
        .normalize();
      const outbound = points[i + span].clone().sub(points[i]).normalize();
      run = inbound.dot(outbound) > 0.94 ? run + step : 0;
      best = Math.max(best, run);
    }
    return best;
  }
  for (const [name, current] of Object.entries(presets)) {
    const previous = { ...current, tour: undefined };
    assert.ok(routeLength(current) > routeLength(previous) * 1.13, name);
    assert.ok(openSection(current) > openSection(previous) * 1.2, name);
  }
});

test("Landmarks leave both directions clear and broad climbs preserve the jump run-ups", async () => {
  const { finishLayout } = await load("components/rally/atmosphere");
  const { selectRamps } = await load("components/rally/jumps");
  const { climbs, sitesFor } = await load("components/rally-v2/landmarks");
  for (const preset of Object.values(presets))
    for (const track of [1, 2, 3])
      for (const reverse of [true, false]) {
        const course = { ...preset, track, reverse },
          points = stagePoints(course),
          layout = finishLayout(points);
        const path = layout.approach.getPoints(24);
        const sites = sitesFor(points, {
          layout,
          reserved: (x, z) =>
            path.some((p) => Math.hypot(x - p.x, z - p.z) < 10),
        });
        assert.ok(sites.length >= 4);
        for (const { x, z, radius } of sites) {
          assert.ok(
            points.every((p) => Math.hypot(x - p.x, z - p.z) > radius + 8),
          );
          assert.ok(Math.hypot(x - layout.center.x, z - layout.center.z) >= 28);
        }
        let ramps = selectRamps(points, course);
        if (!ramps.length) ramps = selectRamps(points, course, true);
        const hills = climbs(points, course, ramps);
        assert.ok(hills.length > 0);
        for (const hill of hills) {
          assert.ok(
            hill.index > hill.half &&
              hill.index + hill.half < points.length - 1,
          );
          assert.ok(
            ramps.every(
              (j) =>
                Math.abs(j.index - hill.index) >=
                hill.half + (j.half ?? 12) + 7,
            ),
          );
        }
      }
});
