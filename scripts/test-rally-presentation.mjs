import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (name) =>
  import(await moduleUrl(resolve("components/rally-v2", name + ".ts")));
const { RenderLifecycle } = await load("render-lifecycle");
const { StageEnvironment } = await load("stage-environment");
const { StageLighting } = await load("stage-lighting");

function stage() {
  const root = new T.Group(),
    fallback = new T.Group();
  root.add(fallback);
  return {
    mode: "garage",
    root,
    fallback,
    host: { dataset: {} },
    release(item) {
      assert.equal(item.parent, null);
    },
  };
}

test("a late field is disposed without replacing the new stage", async () => {
  const world = stage();
  let resolve;
  const late = new Promise((done) => {
    resolve = done;
  });
  const old = new T.Group(),
    mesh = new T.Mesh();
  old.add(mesh);
  let disposed = 0,
    builds = 0;
  mesh.geometry.addEventListener("dispose", () => disposed++);
  const life = new RenderLifecycle(() => late);
  life.load(world, "forest", world.fallback, () => {
    builds++;
  });
  const first = life.ready;
  life.clear();
  world.host.dataset.scenery = "desert";
  resolve(old);
  await first;
  assert.equal(disposed, 1);
  assert.equal(builds, 0);
  assert.equal(world.host.dataset.scenery, "desert");
  assert.equal(world.fallback.parent, world.root);
});

test("clearing a stage releases the foliage wait even if decoding stalls", async () => {
  const world = stage();
  const life = new RenderLifecycle(async () => new T.Group());
  const field = { group: new T.Group(), foliage: [new Promise(() => {})] };
  life.load(world, "forest", world.fallback, () => field);
  const ready = life.ready;
  await Promise.resolve();
  assert.equal(field.group.parent, world.root);
  assert.equal(world.fallback.parent, null);
  life.clear();
  let done = false;
  await Promise.race([
    ready.then(() => (done = true)),
    new Promise((resolve) => setImmediate(resolve)),
  ]);
  assert.ok(done);
  assert.equal(life.field, undefined);
});

test("failed preview restores crew placement, track range and renderer state", () => {
  const life = new RenderLifecycle(),
    body = new T.Group(),
    mesh = new T.Mesh();
  body.position.set(3, 4, 5);
  mesh.geometry.setDrawRange(4, 12);
  const renderer = {
    shadowMap: { autoUpdate: true },
    getScissor: () => new T.Vector4(),
    getScissorTest: () => false,
    setScissor() {},
    setScissorTest(v) {
      this.scissor = v;
    },
  };
  const w = {
    renderer,
    points: Array.from({ length: 36 }, () => new T.Vector3()),
  };
  assert.throws(
    () =>
      life.warmStart(
        w,
        {
          preview() {
            throw Error("draw failed");
          },
        },
        { tracks: { mesh } },
        {},
        undefined,
        { body },
      ),
    /draw failed/,
  );
  assert.deepEqual(body.position.toArray(), [3, 4, 5]);
  assert.equal(body.visible, true);
  assert.equal(renderer.scissor, false);
  assert.equal(renderer.shadowMap.autoUpdate, true);
  assert.deepEqual(mesh.geometry.drawRange, { start: 4, count: 12 });
});

test("replay seeking reverses puddle spread without compounding it", () => {
  const environment = new StageEnvironment();
  const face = new T.Mesh(),
    pool = { rx: 4, rz: 2 };
  environment.fx = { puddles: [pool] };
  environment.pools = [{ face, ...pool }];
  const w = { selection: { weather: "rain" } };
  environment.updateWeather(w, 45);
  const wet = pool.rx;
  environment.updateWeather(w, 0);
  assert.equal(pool.rx, 4 * 0.73);
  assert.ok(wet > pool.rx);
  environment.updateWeather(w, 45);
  assert.equal(pool.rx, wet);
  assert.equal(face.scale.y, pool.rz);
  environment.clear();
  assert.equal(environment.submerged(0, 0), false);
});

test("lighting follows race time and drops the previous stage's sun on clear", () => {
  const lighting = new StageLighting(),
    sun = new T.DirectionalLight();
  const w = {
    root: new T.Group(),
    vehicle: new T.Group(),
    selection: { stage: "forest", weather: "rain", timeOfDay: "sunrise" },
    renderer: {},
    scene: new T.Scene(),
    atmosphere: { reduced: false },
  };
  lighting.setup(w, sun, true);
  w.vehicle.position.set(5, 0, 8);
  lighting.update(w, new T.Camera(), 7, []);
  assert.equal(lighting.lightTime.value, 7);
  assert.deepEqual(sun.target.position.toArray(), [6, 0, 9]);
  lighting.clear();
  w.vehicle.position.setScalar(80);
  w.atmosphere.reduced = true;
  lighting.update(w, new T.Camera(), 8, []);
  assert.equal(lighting.lightTime.value, 0);
  assert.deepEqual(sun.target.position.toArray(), [6, 0, 9]);
});
