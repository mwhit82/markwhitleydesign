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
          if (hill.grade) {
            assert.ok(hill.half > 100);
            continue;
          }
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

test("Mobile terrain keeps visible triangles through camera turns and resizes", async () => {
  const T = await import("three");
  const { TerrainWindow } = await load("components/rally-v2/terrain-window");
  const g = new T.PlaneGeometry(340, 340, 120, 120);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setY(i, 11 * Math.sin(p.getX(i) * 0.15) + 3 * Math.cos(p.getZ(i) * 0.4));
  const original = g.index.array.slice();
  const window = new TerrainWindow(g);
  const view = new T.Matrix4(),
    point = new T.Vector3();
  for (const [x, z, aspect, bearing] of [
    [0, 0, 0.46, 0],
    [-95, -81, 1.75, 1.4],
    [102, -89, 2.2, -2],
    [50, 97, 0.46, 3.1],
    [0, 0, 0.46, 0],
  ]) {
    const cam = new T.OrthographicCamera(
      -26 * aspect,
      26 * aspect,
      26,
      -26,
      0.1,
      350,
    );
    cam.position.set(
      x + 38 * Math.sin(bearing),
      32,
      z + 38 * Math.cos(bearing),
    );
    cam.lookAt(x, 0, z);
    cam.updateMatrixWorld();
    view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    window.select(view);
    const count = g.drawRange.count;
    assert.ok(count > 0 && count < original.length * 0.26);
    const active = new Set(g.index.array.subarray(0, count));
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(view);
      if (Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05)
        assert.ok(active.has(i), "visible vertex missing");
    }
    const version = g.index.version;
    window.select(view);
    assert.equal(g.index.version, version);
  }
  g.dispose();
});

test("Long mountain grades mirror on reverse runs without changing the launch ramps", async () => {
  const { gradeHeight, rampHeight, selectRamps } = await load(
    "components/rally/jumps",
  );
  const { climbs } = await load("components/rally-v2/landmarks");
  for (const [id, preset] of Object.entries(presets))
    for (const track of [1, 2, 3]) {
      const course = { ...preset, track, reverse: false },
        points = stagePoints(course);
      const jumps = selectRamps(points, course),
        grades = climbs(points, course, jumps);
      if (!["Scotland", "Corsica"].includes(id)) {
        assert.ok(!grades.some((r) => r.grade));
        continue;
      }
      const back = climbs(
        [...points].reverse(),
        { ...course, reverse: true },
        jumps,
      );
      assert.ok(
        grades.length &&
          grades.every((g) => g.grade && g.half >= 100 && g.height >= 15),
      );
      for (let i = 0; i < points.length; i++) {
        const h = gradeHeight(i, grades);
        assert.equal(h, gradeHeight(points.length - 1 - i, back));
        assert.ok(
          Math.abs(
            rampHeight(i, [...grades, ...jumps]) - h - rampHeight(i, jumps),
          ) < 1e-6,
        );
        if (i) assert.ok(Math.abs(h - gradeHeight(i - 1, grades)) < 0.24);
      }
    }
});
