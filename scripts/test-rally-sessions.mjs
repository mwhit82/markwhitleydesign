import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (name) =>
  import(await moduleUrl(resolve("components/rally-v2", name + ".ts")));
const { VehicleSession } = await load("vehicle-session");
const { StageSession } = await load("stage-session");
const { loadVehicle } = await load("vehicle-visual");

function fixture() {
  const requests = [],
    loading = [],
    released = [];
  const world = {
    mode: "garage",
    selected: 0,
    host: { dataset: {} },
    root: new T.Group(),
    vehicle: new T.Group(),
    callbacks: { vehicleLoading: (value) => loading.push(value) },
    release: (o) => released.push(o),
  };
  world.root.add(world.vehicle);
  const presentation = {
    detachCar() {},
    finishCar() {
      return false;
    },
  };
  const simulation = {};
  const session = new VehicleSession(
    world,
    presentation,
    simulation,
    { clear() {} },
    (index, current) =>
      new Promise((resolve, reject) =>
        requests.push({ index, current, resolve, reject }),
      ),
  );
  return {
    world,
    session,
    requests,
    loading,
    released,
    presentation,
    simulation,
  };
}

test("only the latest vehicle request can replace the car or dismiss its loading state", async () => {
  const { session, world, requests, loading, released, simulation } = fixture();
  const fallback = world.vehicle;
  session.retry();
  const pending = session.pending;
  session.retry();
  assert.equal(requests.length, 1);
  session.clear();
  world.selected = 3;
  session.retry();
  assert.equal(requests[0].current(), false);
  const model = new T.Group(),
    wheel = new T.Group();
  wheel.name = "wheel_front_right";
  wheel.position.set(0.87, 0.42, 1.45);
  model.add(wheel);
  requests[1].resolve(model);
  await session.pending;
  assert.equal(world.vehicle, model);
  assert.deepEqual(simulation, { axle: 1.45, wheelOffset: 0.87 });
  assert.deepEqual(loading, [true, true]);
  session.afterRender();
  const stale = new T.Group();
  requests[0].resolve(stale);
  await pending;
  session.afterRender();
  assert.deepEqual(loading, [true, true, false]);
  assert.deepEqual(released, [fallback, stale]);
  assert.deepEqual(world.root.children, [model]);
  assert.equal(world.host.dataset.visualModel, "3");
});

test("failed wheel setup returns the lights and targets to the playable fallback", async () => {
  const { world, presentation, requests, session, released } = fixture();
  const original = world.vehicle,
    light = new T.SpotLight(),
    halo = new T.Sprite();
  halo.name = "brake-halo";
  original.add(light, light.target, halo);
  let detached = false;
  presentation.detachCar = () => {
    detached = true;
  };
  presentation.finishCar = (model) => {
    const body = new T.Group();
    body.add(...model.children.slice());
    model.add(body);
    throw Error("bad rig");
  };
  session.retry();
  const broken = new T.Group();
  requests[0].resolve(broken);
  await session.pending;
  assert.equal(world.vehicle, original);
  assert.ok(original.visible && detached);
  assert.deepEqual(original.children, [light, light.target, halo]);
  assert.deepEqual(released, [broken]);
});

test("a model finishing after launch is released and the garage can retry", async () => {
  const { session, world, requests, released } = fixture();
  const local = world.vehicle;
  session.retry();
  world.mode = "countdown";
  const late = new T.Group();
  requests[0].resolve(late);
  await session.pending;
  assert.ok(local.visible);
  assert.equal(world.vehicle, local);
  assert.deepEqual(released, [late]);
  world.mode = "garage";
  session.retry();
  requests[1].reject(Error("offline"));
  await session.pending;
  assert.equal(world.vehicle, local);
  assert.ok(local.visible);
});

test("cancelled vehicle downloads skip GLB parsing", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(0),
  }));
  assert.equal(await loadVehicle(1, () => false), undefined);
});

test("stage teardown cancels pending owners before releasing the scene once", async () => {
  const order = [];
  const root = new T.Group();
  root.add(new T.Mesh());
  const w = {
    root,
    mode: "race",
    cancelPreparation: () => order.push("prepare"),
    checkpointEffects: { dispose: () => order.push("checkpoints") },
    release: (item) => {
      assert.equal(item, root);
      order.push("root");
    },
  };
  const { StageProgress } = await load("stage-progress");
  const progress = new StageProgress({});
  progress.checkpoint = 11;
  const session = new StageSession(
    w,
    { clearStage: () => order.push("presentation") },
    {},
    { clear: () => order.push("car") },
    { clear: () => order.push("ghost") },
    progress,
    () => 0,
  );
  session.routeIndex = {};
  session.configure({});
  assert.deepEqual(order, []);
  session.clear();
  session.clear();
  assert.deepEqual(order, [
    "prepare",
    "car",
    "ghost",
    "checkpoints",
    "presentation",
    "root",
  ]);
  assert.equal(root.children.length, 0);
  assert.equal(progress.checkpoint, 0);
});
