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
        assert.equal(supportsStage("rally", course), !course.region);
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
