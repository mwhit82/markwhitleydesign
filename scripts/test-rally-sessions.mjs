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

test("route queries share one index per centreline and isolate reversed routes", async () => {
  const { stageRoute } = await load("stage-route");
  const points = [new T.Vector3(), new T.Vector3(32, 0, 0)];
  const index = stageRoute(points);
  assert.equal(stageRoute(points), index);
  assert.equal(index.nearest(31, 0).index, 1);
  assert.equal(stageRoute([...points].reverse()).nearest(31, 0).index, 0);
});

test("a cancelled build closes its generator before the next phase", async (t) => {
  const { runStageWork } = await load("stage-work");
  let now = 0,
    active = true;
  t.mock.method(performance, "now", () => now);
  const seen = [];
  function* phases() {
    try {
      now += 10;
      yield "road";
      seen.push("obsolete terrain");
    } finally {
      seen.push("closed");
    }
  }
  const run = runStageWork(
    phases(),
    () => active,
    (phase) => seen.push(phase),
  );
  active = false;
  assert.equal(await run, false);
  assert.deepEqual(seen, ["road", "closed"]);
});

test("during loading only the current stage mounts its car and may start a race", async (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const selected = [];
  const world = {
    mode: "garage",
    selected: 0,
    callbacks: { select() {} },
    disposed: false,
  };
  const session = new StageSession(world);
  session.mount = function* () {
    now += 11;
    yield "painting";
    selected.push(this.nextCar);
    this.activeEffects = {};
  };
  const old = session.configure({ stage: "forest" }, 1);
  const next = session.configure({ stage: "desert" }, 3);
  session.selectCar(5);
  assert.equal(session.mounted, false);
  assert.deepEqual(await Promise.all([old, next]), [false, true]);
  assert.equal(session.mounted, true);
  assert.deepEqual(selected, [5]);
  assert.equal(world.selection.stage, "desert");
});

test("static batches leave moving, offset and transparent parts independent", async () => {
  const { batchBody } = await load("vehicle-batches");
  const model = new T.Group(),
    body = new T.Group();
  body.name = "vehicle_0";
  model.add(body);
  const mat = new T.MeshBasicMaterial();
  function add(name, material = mat) {
    const part = new T.Mesh(new T.BoxGeometry(), material);
    part.name = name;
    body.add(part);
    return part;
  }
  const shell = add("body");
  add("coachwork001");
  const lamp = add("taillamp"),
    wheel = add("wheel"),
    offset = add("body003");
  offset.position.x = 1;
  const glass = add("body002", new T.MeshBasicMaterial({ transparent: true }));
  batchBody(model);
  assert.deepEqual(body.children, [shell, lamp, wheel, offset, glass]);
  assert.equal(shell.geometry.index.count, 72);
  assert.equal(shell.material, mat);
});

test("silent diagnostics collect load and startup peaks with no overlay or player data", async () => {
  const { RenderPipeline } = await load("render-pipeline");
  const pipe = Object.create(RenderPipeline.prototype);
  pipe.renderer = {
    info: {
      render: { calls: 70, triangles: 60000 },
      memory: { geometries: 170, textures: 42 },
    },
    domElement: { width: 804, height: 1748 },
  };
  pipe.metrics = { begin() {}, gpuMs: 0 };
  pipe.miniature = { graphics: "auto", profile: "High", lean: false };
  const stage = { stage: "forest", track: 1, weather: "rain", timeOfDay: "sunrise" };
  pipe.showPerformance(true, true);
  assert.equal(pipe.counter, undefined);
  const session = pipe.performanceSession;
  session.built(128, 14);
  pipe.changeMode("countdown", true);
  pipe.begin(1, "race", stage);
  for (let i = 0; i < 310; i++) pipe.begin(1 / 60, "race", stage);
  assert.match(session.report(), /sampled GPU peak unavailable/);
  pipe.miniature.profile = "Balanced";
  pipe.miniature.lean = true;
  pipe.metrics.gpuMs = 11;
  pipe.renderer.info.render.calls = 90;
  pipe.begin(0.07, "race", stage);
  pipe.changeMode("paused", false);
  pipe.begin(5, "race", stage);
  const report = session.report();
  assert.match(report, /stage build 128 ms, longest task 14 ms/);
  assert.match(report, /1 stall · peak 70 ms · High → Balanced/);
  assert.match(report, /first 5s peak 17 ms/);
  assert.match(report, /804×1748 · draws avg\/peak 70\/90/);
  assert.match(report, /peak textures 42, geometries 170/);
  assert.match(report, /sampled GPU peak 11.0 ms/);
  assert.match(report, /5.2s Balanced/);
  pipe.showPerformance(false);
  assert.equal(pipe.performanceSession, undefined);
});

test("stage diagnostics include the final task and exclude time waiting for input", async (t) => {
  const { runStageWork } = await load("stage-work");
  let now = 0;
  t.mock.method(performance, "now", () => now);
  function* build() {
    now += 10;
    yield "skyline";
    now += 14;
  }
  const samples = [];
  await runStageWork(build(), () => true, () => { now += 80; },
    (...sample) => samples.push(sample));
  assert.deepEqual(samples, [[104, 14]]);
});
