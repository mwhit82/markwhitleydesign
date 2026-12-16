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
  pipe.miniature = { graphics: "auto", profile: "High", lean: false, setReplay() {}, profileReason: "calibration 16.7 ms" };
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
  pipe.miniature.profileReason = "race sustained frame misses";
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
  assert.ok(report.includes("start High (calibration 16.7 ms)"));
  assert.ok(report.includes("5.2s Balanced (race sustained frame misses)"));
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

test("replay stalls cannot lower the next race or discard a deferred promotion", async () => {
  const { MiniatureRenderer } = await load("miniature");
  const camera = new T.Camera();
  const mini = new MiniatureRenderer(
    { render() {}, setDrawingBufferSize() {} }, new T.Scene(), camera, true,
  );
  mini.set("auto");
  mini.resize(402, 690);
  mini.setGarage(false);
  for (let i = 0; i < 400; i++) mini.render(camera, 1 / 60, true);
  assert.equal(mini.profile, "Balanced");
  mini.setReplay(true);
  for (let i = 0; i < 3; i++) mini.render(camera, 0.06, true, 0, "replay");
  assert.equal(mini.profile, "Safe");
  assert.match(mini.profileReason, /replay 3 stalls/);
  mini.setReplay(false);
  assert.equal(mini.profile, "Balanced");
  assert.equal(mini.lean, false);
  mini.setGarage(true);
  assert.equal(mini.profile, "High");
  mini.setReplay(true);
  mini.set("low");
  mini.setReplay(false);
  assert.equal(mini.profile, "Performance");
});

test("Auto can recover resolution despite two occasional late frames per second", async () => {
  const { MobileBudget } = await load("mobile");
  const budget = new MobileBudget();
  let tier = 3;
  for (let i = 0; i < 340; i++)
    tier = budget.sample(i % 28 === 0 ? 0.024 : 1 / 60, tier);
  assert.equal(tier, 2);
});

test("terrain lookup matches a full scan on slopes, switchbacks and tied points", async () => {
  const { terrainLookup } = await load("stage-route");
  const points = Array.from({ length: 651 }, (_, i) => ({
    x: Math.round(87 * Math.cos(i / 51)),
    z: Math.round(64 * Math.sin(i / 73)),
  }));
  const nearest = terrainLookup(points);
  for (let x = -120; x <= 120; x += 3)
    for (let z = -120; z <= 120; z += 3) {
      let index = 0, best = Infinity;
      for (let i = 0; i < points.length; i++) {
        const d = (x - points[i].x) ** 2 + (z - points[i].z) ** 2;
        if (d < best) { best = d; index = i; }
      }
      assert.deepEqual(nearest(x, z), { index, distance: Math.sqrt(best) });
    }
});

test("freehand fitting preserves corners, endpoints and sandbox spacing", async () => {
  const { fitStroke } = await load("freehand");
  const corners = [[0, 0], [60, 0], [60, 60], [0, 60], [0, 0]];
  assert.deepEqual(fitStroke(corners), corners);
  assert.deepEqual(fitStroke([[0, 0], [2, 2], [4, 4]]), []);
  const samples = Array.from({ length: 1500 }, (_, i) => [
    Math.round(140 * Math.sin(i / 42)), Math.round(110 * Math.sin(i / 17)),
  ]);
  const road = fitStroke(samples);
  assert.equal(road.length, 40);
  assert.deepEqual(road[0], samples[0]);
  assert.deepEqual(road.at(-1), samples.at(-1));
  for (let i = 1; i < road.length; i++) {
    assert.ok(Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]) >= 12);
  }
});

test("Championship report retains seven finishes across retries, singles and the history limit", async () => {
  const { SessionPerformance } = await load("session-performance");
  const session = new SessionPerformance();
  const run = (leg, name, complete = true) => {
    session.start();
    if (leg) session.championshipStage(leg);
    session.sample(1, name, "High");
    session.environment(310, 24, true);
    session.sample(leg === 4 ? 0.08 : 0.017, name, "High", {
      info: {
        render: { calls: 10, triangles: 100 },
        memory: { textures: 40 + leg, geometries: 100 + leg },
      },
      domElement: { width: 804, height: 1380 },
    });
    if (complete) session.finish();
  };
  for (let i = 1; i <= 7; i++) run(i, "Stage " + i);
  run(7, "Final retry");
  run(7, "Abandoned", false);
  for (let i = 0; i < 15; i++) run(0, "Single");
  const report = session.tourReport();
  assert.match(report, /7\/7 stages captured/);
  assert.match(report, /Worst intervals\n#4 Stage 4 80ms/);
  assert.match(report, /Stalls 1 · p95 by stage/);
  assert.match(report, /1=41\/101 .*7=47\/107/);
  assert.match(report, /#7 \(3 starts\) Final retry/);
  assert.match(report, /peak weather particles 310, wake instances 24/);
  assert.doesNotMatch(report, /Abandoned|Single|Stage 7/);
  session.newTour();
  assert.equal(session.tourReport(), "");
  assert.equal(session.report().split("\n").length, 12);
  session.dispose();
});

test("Stage breakdown excludes browser yields and separates phase timers", async (t) => {
  const { StageTimings } = await load("performance-probes");
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const timings = new StageTimings();
  function* work() {
    now += 5;
    yield "Shaping terrain";
    now += 7;
    yield "Shading terrain";
    now += 13;
  }
  for (const phase of timings.measure(work())) {
    assert.ok(phase);
    now += 100;
  }
  const audio = timings.timer("audio");
  now += 8;
  audio();
  assert.match(timings.describe(), /route 5, terrain 20, audio 8/);
});

test("Browser probes correlate late and early entries, exclude URLs and disconnect", async (t) => {
  const { BrowserProbes } = await load("performance-probes");
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  const observer = Object.getOwnPropertyDescriptor(globalThis, "PerformanceObserver");
  let disconnected = false;
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "window", old);
    else delete globalThis.window;
    if (observer) Object.defineProperty(globalThis, "PerformanceObserver", observer);
    else delete globalThis.PerformanceObserver;
  });
  globalThis.window = {};
  globalThis.PerformanceObserver = class {
    static supportedEntryTypes = ["resource", "longtask"];
    observe({type}) { if (type === "longtask") throw Error("unsupported"); }
    disconnect() { disconnected = true; }
  };
  const probe = new BrowserProbes();
  assert.deepEqual(probe.support, ["resource"]);
  const frame = { events: [] };
  probe.record([{ name: "private-url", entryType: "resource", initiatorType: "img", startTime: 4, duration: 60 }]);
  probe.track(frame, 60, 125);
  probe.record([
    { entryType: "longtask", startTime: 63, duration: 57 },
    { entryType: "resource", startTime: 126, duration: 5 },
  ]);
  assert.deepEqual(frame.events, ["resource img 60ms", "longtask 57ms"]);
  probe.dispose();
  assert.ok(disconnected);
});

test("one prepared car survives stage and ghost disposal with isolated paint and poses", async () => {
  const { VehicleTemplate } = await load("vehicle-visual");
  const { retainVisual, releaseVisual, cloneGhost } = await load("../rally-core/visual-resources");
  let reads = 0, freed = 0;
  const cache = new VehicleTemplate(async () => {
    reads++;
    const source = new T.Group();
    const geometry = new T.BoxGeometry(), map = new T.Texture();
    for (const item of [geometry, map]) item.addEventListener("dispose", () => freed++);
    const paint = new T.MeshStandardMaterial({ map });
    source.add(new T.Mesh(geometry, paint), new T.Mesh(geometry, paint));
    return source;
  });
  const first = await cache.acquire(0, () => true);
  retainVisual(first);
  const ghost = cloneGhost(first, "#ffffff", 0.3);
  first.children[0].material.color.set(0);
  first.children[0].rotation.x = 1;
  releaseVisual(ghost);
  releaseVisual(first);
  assert.equal(freed, 0);
  const next = await cache.acquire(0, () => true);
  retainVisual(next);
  assert.equal(reads, 1);
  assert.equal(next.children[0].geometry, first.children[0].geometry);
  assert.equal(next.children[0].material, next.children[1].material);
  assert.equal(next.children[0].material.color.getHex(), 0xffffff);
  assert.equal(Math.abs(next.children[0].rotation.x), 0);
  releaseVisual(next);
  assert.equal(await cache.acquire(1, () => false), undefined);
  assert.equal(cache.has(0), true);
  assert.equal(freed, 2);
  cache.dispose();
  cache.dispose();
  assert.equal(freed, 4);
});
