import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";

const load = async (name) =>
  import(await moduleUrl(resolve("components", name + ".ts")));
const { VehicleDynamics } = await load("rally-v2/vehicle-dynamics");
const { MeshBuilder } = await load("rally-v2/mesh-builder");
const { CameraViewport } = await load("rally-v2/camera-viewport");
const { CameraRig } = await load("rally-v2/camera-rig");
const { PuddleDrag } = await load("rally-core/puddles");
const { presets } = await load("rally-core/destinations");

function driver() {
  return {
    vehicle: new T.Group(),
    velocity: new T.Vector3(),
    selection: presets.Finland,
    selected: 0,
    time: 0,
    angle: 0,
    rpm: 950,
    limited: false,
    crest: { airborne: false },
    obstacles: [],
  };
}
test("Reset clears weight transfer and reproduces the same run across cars and surfaces", () => {
  const dynamics = new VehicleDynamics();
  for (const selection of Object.values(presets))
    for (let selected = 0; selected < 8; selected++) {
      const run = () => {
        dynamics.reset();
        const state = { ...driver(), selection, selected };
        const surface = { drag: new PuddleDrag(), puddles: [] };
        for (let i = 0; i < 180; i++) {
          const dt = 1 / 60;
          state.time += dt;
          state.crest.airborne = i >= 105 && i < 120;
          dynamics.step(
            state,
            { distance: i < 150 ? 1 : 7, index: 0 },
            surface,
            { impact: assert.fail },
            dt,
            i < 75 ? 0 : 0.7,
            1,
            0,
            false,
            1.05,
          );
        }
        assert.ok(state.vehicle.position.z > 0 && state.angle < 0);
        return [
          state.vehicle.position.toArray(),
          state.velocity.toArray(),
          state.angle,
          state.rpm,
        ];
      };
      assert.deepEqual(run(), run());
    }
});

test("Chase camera freezes while paused and snaps to the recovered car on reset", () => {
  const rig = new CameraRig();
  const state = {
    ...driver(),
    camera: new T.OrthographicCamera(),
    mode: "race",
    atmosphere: { reduced: false },
    miniature: { mobile: true },
  };
  const frame = () =>
    rig.update(
      state,
      { width: 402, height: 874 },
      false,
      null,
      null,
      0,
      1 / 60,
    );
  frame();
  const initial = state.camera.position.clone();
  state.vehicle.position.x = 60;
  state.velocity.x = 10;
  state.mode = "paused";
  frame();
  assert.ok(state.camera.position.equals(initial));
  state.mode = "race";
  frame();
  assert.ok(
    state.camera.position.x > initial.x &&
      state.camera.position.x < initial.x + 60,
  );
  state.velocity.setScalar(0);
  rig.reset();
  frame();
  assert.equal(state.camera.position.x, initial.x + 60);
});

const { RunRecording } = await load("rally-v2/run-recording");
const { StageProgress } = await load("rally-v2/stage-progress");
const { AudioSession } = await load("rally-v2/audio-session");

test("A finish on a sampling tick keeps one exact finish and independent playback data", () => {
  const car = driver(),
    recording = new RunRecording();
  recording.sample(car, 0, false, 1, 0);
  car.time = 0.25;
  car.vehicle.position.set(2.3456, 1.52, 7);
  car.rpm = 4950;
  recording.sample(car, 1, false, 1, 0);
  const { replay, resultReplay } = recording.finish(car, true);
  assert.deepEqual(recording.trace, [
    [0, 0, 0],
    [0.25, 2.3456, 7],
  ]);
  assert.equal(replay.samples.length, 2);
  assert.equal(recording.motorAt(0.125).rpm, 2950);
  replay.samples[1][4] = 0;
  assert.equal(resultReplay.samples[1][4], 1.52);
});

test("Practice and over-limit recordings remain watchable but cannot be submitted", () => {
  for (const [time, clean] of [
    [10, false],
    [601, true],
  ]) {
    const car = driver(),
      recording = new RunRecording();
    recording.sample(car, 0, false, 0, 0);
    car.time = time;
    const { replay, resultReplay } = recording.finish(car, clean);
    assert.equal(replay, undefined);
    assert.equal(resultReplay.samples.at(-1)[0], time);
  }
});

test("Sector timing, paused notifications and practice flags belong to one attempt", () => {
  const notices = [],
    reasons = [];
  const run = new StageProgress({
    checkpoints: (items) => notices.push(items),
    practice: (items) => reasons.push(items),
  });
  const points = Array.from({ length: 14 }, (_, i) => ({ x: i * 20, z: 0 }));
  const gates = points.slice(1).map((_, i) => i + 1);
  run.splitReference = gates.map((i) => i + 0.2);
  for (const i of gates) {
    const finished = run.advance(points, gates, points[i - 1], points[i], i, {
      emit() {},
    });
    assert.equal(finished, i === 13);
    if (i === 6 || i === 12) {
      const last = notices.at(-1)[0];
      assert.equal(last.sectorTime, 6);
      assert.ok(Math.abs(last.delta + 0.2) < 0.001);
    }
  }
  assert.deepEqual(run.sectorGates, [6, 12]);
  run.tick(5, true);
  assert.ok(notices.at(-1).length);
  run.tick(5, false);
  assert.deepEqual(notices.at(-1), []);
  run.markPractice("missed-checkpoint");
  run.markPractice("missed-checkpoint");
  assert.deepEqual(reasons, [["missed-checkpoint"]]);
  assert.equal(run.cleanRun, false);
  const next = new StageProgress({});
  assert.equal(next.cleanRun, true);
  assert.equal(next.checkpoint, 0);
  assert.deepEqual(next.sectorGates, []);
});

test("Audio errors surface only after unlock and never after mute or disposal", () => {
  let errors = 0;
  const world = { disposed: false, callbacks: { audioError: () => errors++ } };
  const session = new AudioSession(world, {});
  session.audioFailed();
  assert.equal(errors, 0);
  session.unlocked = true;
  session.audioFailed();
  assert.equal(errors, 1);
  session.muted = true;
  session.audioFailed();
  session.muted = false;
  world.disposed = true;
  session.audioFailed();
  assert.equal(errors, 1);
});

const { WorldLoop } = await load("rally-v2/world-loop");
const { ControlSampler } = await load("rally-v2/control-sampler");
const { DriveInput } = await load("rally-v2/drive-input");

const { InputSession } = await load("rally-v2/input-session");
const { FrameStats } = await load("rally-v2/frame-stats");

test("Keyboard focus, controller feedback and disconnect share the active input state", (t) => {
  class Field {
    matches() {
      return true;
    }
  }
  globalThis.HTMLElement = Field;
  t.after(() => {
    delete globalThis.HTMLElement;
  });
  const feedback = [];
  const world = {
    ...driver(),
    mode: "race",
    keys: new Set(),
    controls: { sensitivity: 1, haptics: true },
    driveInput: new DriveInput(),
    touchSteer: 0,
    crest: { impact: 0.2 },
    audio: { drive: {} },
    atmosphere: { crowdDistance: () => 5 },
    callbacks: { pad() {} },
    unlockAudio() {},
    pause() {
      this.mode = "paused";
    },
  };
  world.velocity.set(10, 0, 0);
  const input = new InputSession(
    world,
    {},
    {},
    { update: (...values) => feedback.push(values) },
  );
  world.blur = input.blur;
  const key = { code: "ArrowUp", preventDefault() {} };
  input.keydown({ ...key, target: new Field() });
  assert.equal(world.keys.size, 0);
  input.keydown(key);
  const pad = { connected: true, axes: [-0.8], buttons: [] };
  const sample = () =>
    input.sample(100, 0.016, [null, { connected: false }, pad]);
  assert.equal(sample().throttle, 1);
  assert.equal(world.audio.drive.sliding, true);
  assert.equal(world.audio.drive.speed, 10);
  assert.equal(feedback[0][6], pad);
  input.keyup(key);
  assert.equal(sample().throttle, 0);
  world.driveInput.press(3, "go");
  input.sample(120, 0.016, []);
  assert.equal(world.mode, "paused");
  assert.equal(world.driveInput.go, false);
});

test("Frame stats throttle HUD updates but immediately report a seek and recorded zero speed", () => {
  const reports = [];
  const world = {
    ...driver(),
    callbacks: { stats: (s) => reports.push(s) },
    rpm: 4126,
    limited: false,
    checkpoint: 2,
    checkpoints: [1, 2, 3, 4],
    countdown: 1.1,
  };
  world.velocity.set(3, 0, 4);
  const playback = { watching: false };
  const stats = new FrameStats(
    world,
    playback,
    { guidance: () => undefined },
    { liveDelta: () => -0.3 },
  );
  stats.publish(100, 0.016);
  stats.publish(140, 0.016);
  assert.equal(reports.length, 1);
  assert.deepEqual(reports[0], {
    playhead: undefined,
    turn: undefined,
    delta: -0.3,
    time: 0,
    speed: 20,
    rpm: 4150,
    limited: false,
    progress: 0.5,
    count: 2,
  });
  playback.watching = true;
  world.replayClock = 9;
  stats.invalidate();
  stats.publish(141, 0, 0);
  assert.equal(reports[1].playhead, 9);
  assert.equal(reports[1].speed, 0);
  stats.publish(145, 0, 15);
  assert.equal(reports.length, 2);
});

test("Controller actions fire once per press, preserve touch priority and reset on disconnect", () => {
  const sampler = new ControlSampler(),
    menu = [],
    connections = [];
  let blurred = 0;
  const world = {
    mode: "garage",
    keys: new Set(),
    controls: { sensitivity: 1.2 },
    driveInput: new DriveInput(),
    touchSteer: 0,
    blur: () => blurred++,
    callbacks: { menu: (v) => menu.push(v), pad: (v) => connections.push(v) },
  };
  const pad = {
    axes: [0.6],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  };
  const read = () => sampler.sample(world, 1 / 60, pad);
  pad.buttons[13].pressed = true;
  read();
  read();
  pad.buttons[13].pressed = false;
  read();
  pad.buttons[13].pressed = true;
  read();
  assert.deepEqual(menu, ["next", "next"]);
  world.mode = "race";
  pad.buttons[7].value = 0.7;
  assert.equal(read().steer, 0.6);
  world.keys.add("ArrowRight");
  world.driveInput.press(1, "go");
  world.driveInput.press(2, "left");
  assert.equal(read().steer, -1);
  world.driveInput.release(2);
  assert.equal(read().steer, 1);
  assert.equal(read().throttle, 1);
  world.driveInput.release(1);
  assert.equal(read().throttle, 0.7);
  sampler.sample(world, 1 / 60);
  sampler.sample(world, 1 / 60);
  assert.equal(blurred, 1);
  world.mode = "garage";
  read();
  assert.deepEqual(menu, ["next", "next", "next"]);
  assert.deepEqual(connections, [
    "Controller connected",
    "Controller disconnected",
    "Controller connected",
  ]);
});

test("World loop owns one frame and one listener set across restart, pacing and teardown", () => {
  const frames = new Map(),
    updates = [];
  let id = 0,
    disconnected = 0,
    resizes = 0,
    events = 0;
  const onEvent = () => events++;
  const world = {
    host: {},
    mode: "garage",
    resize: () => resizes++,
  };
  const listeners = {
    keydown: onEvent,
    keyup: onEvent,
    blur: onEvent,
    visibility: onEvent,
  };
  const mocks = {
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), { hidden: false }),
    ResizeObserver: class {
      observe() {}
      disconnect() {
        disconnected++;
      }
    },
    requestAnimationFrame: (callback) => {
      frames.set(++id, callback);
      return id;
    },
    cancelAnimationFrame: (key) => frames.delete(key),
  };
  const originals = Object.getOwnPropertyDescriptors(globalThis);
  try {
    Object.assign(globalThis, mocks);
    const loop = new WorldLoop(
      world,
      (now, dt) => updates.push([now, dt]),
      listeners,
    );
    const tick = (now) => {
      assert.equal(frames.size, 1);
      const [[key, callback]] = frames;
      frames.delete(key);
      callback(now);
    };
    loop.start();
    loop.start();
    assert.equal(resizes, 1);
    tick(100);
    tick(116);
    tick(133);
    world.mode = "race";
    tick(150);
    document.hidden = true;
    tick(300);
    document.hidden = false;
    tick(317);
    assert.deepEqual(updates, [
      [100, 0],
      [133, 0.033],
      [150, 0.017],
      [317, 0.017],
    ]);
    world.mode = "finished";
    tick(333);
    tick(350);
    assert.equal(updates.length, 5);
    world.watchingReplay = true;
    tick(367);
    assert.equal(updates.length, 6);
    const dispatch = () => {
      for (const name of ["keydown", "keyup", "blur"])
        window.dispatchEvent(new Event(name));
      document.dispatchEvent(new Event("visibilitychange"));
    };
    dispatch();
    assert.equal(events, 4);
    const stale = frames.get(id);
    loop.dispose();
    loop.dispose();
    stale(350);
    dispatch();
    assert.equal(frames.size, 0);
    assert.equal(events, 4);
    assert.equal(disconnected, 1);
    loop.start();
    tick(500);
    assert.deepEqual(updates.at(-1), [500, 0]);
    loop.dispose();
    assert.equal(disconnected, 2);
  } finally {
    for (const key of Object.keys(mocks)) {
      if (originals[key])
        Object.defineProperty(globalThis, key, originals[key]);
      else delete globalThis[key];
    }
  }
});

const { GhostSession } = await load("rally-v2/ghost-session");
const { releaseVisual } = await load("rally-core/visual-resources");

test("Changing ghost source rejects late responses and keeps the active car intact", async (t) => {
  const requests = [],
    messages = [];
  t.mock.method(
    globalThis,
    "fetch",
    (url, { signal }) =>
      new Promise((resolve) => {
        requests.push({
          url,
          signal,
          respond: (replay) =>
            resolve({
              ok: true,
              json: async () => ({ replay, name: "Driver" }),
            }),
        });
      }),
  );
  const world = {
    ...driver(),
    mode: "garage",
    root: new T.Group(),
    callbacks: { ghost: (message) => messages.push(message) },
    release: releaseVisual,
  };
  const recording = new RunRecording();
  recording.sample(world, 0, false, 0, 0);
  world.time = 12;
  const { replay } = recording.finish(world, true);
  const shell = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ side: T.DoubleSide }));
  shell.material.map = new T.Texture();
  shell.name = "shell";
  world.vehicle.add(shell);
  const session = new GhostSession(world);
  session.source = "leader";
  const first = session.prepare();
  session.source = "rival";
  const second = session.prepare();
  assert.ok(requests[0].signal.aborted);
  assert.match(requests[1].url, /edition=v2/);
  assert.match(requests[1].url, /rival=1/);
  requests[1].respond(replay);
  await second;
  const car = session.car;
  assert.ok(car);
  assert.notEqual(car, world.vehicle);
  assert.equal(car.getObjectByName("shell").material.forceSinglePass, true);
  assert.equal(shell.material.forceSinglePass, false);
  const ghostMaterial = car.getObjectByName("shell").material;
  assert.ok(ghostMaterial.isMeshBasicMaterial);
  assert.equal(ghostMaterial.map, shell.material.map);
  assert.equal(ghostMaterial.depthWrite, false);
  requests[0].respond(replay);
  await first;
  assert.equal(messages.at(-1), "Rival · Driver");
  assert.deepEqual(world.root.children, [car]);
  session.cancelPending();
  assert.equal(session.reference(), replay);
  session.clear();
  assert.equal(session.car, null);
  assert.equal(world.root.children.length, 0);
  const pending = session.prepare();
  world.mode = "countdown";
  session.skipPendingDownload();
  assert.ok(requests[2].signal.aborted);
  requests[2].respond(replay);
  await pending;
  assert.equal(session.replay, null);
  assert.equal(world.root.children.length, 0);
});

test("Night lights, brake glows and pose survive all eight detailed car swaps", async () => {
  const { buildLocalCar, bindDetailedCar } = await load(
    "rally-v2/vehicle-builder",
  );
  const doc = Object.getOwnPropertyDescriptor(globalThis, "document");
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
      }),
    }),
  };
  try {
    for (let selected = 0; selected < 8; selected++) {
      const { vehicle, brakeHalos, brakeLamps } = buildLocalCar({
        selected,
        selection: { ...presets.Finland, timeOfDay: "night" },
        meshes: new MeshBuilder(new T.Group(), selected % 2 === 0),
      });
      assert.equal(brakeLamps.length, 2);
      assert.equal(brakeHalos.length, 2);
      vehicle.position.set(2, 3, 1);
      vehicle.rotation.y = 0.4;
      const model = new T.Group();
      bindDetailedCar(model, vehicle);
      assert.ok(model.position.equals(vehicle.position));
      assert.ok(model.quaternion.equals(vehicle.quaternion));
      const lights = model.children.filter((o) => o.isSpotLight);
      assert.equal(lights.length, 2);
      assert.ok(lights.every((o) => o.target.parent === model));
      assert.ok(brakeHalos.every((o) => o.parent === model));
      releaseVisual(vehicle);
      releaseVisual(model);
    }
  } finally {
    if (doc) Object.defineProperty(globalThis, "document", doc);
    else delete globalThis.document;
  }
});

const { RacePreparation } = await load("rally-v2/race-preparation");
const { RaceSimulation } = await load("rally-v2/race-simulation");
const { Crest } = await load("rally-v2/crest");

function preflight() {
  const calls = [];
  const world = {
    ...driver(),
    mode: "garage",
    muted: true,
    ghostSource: "personal",
    callbacks: { preparation: (value) => calls.push(value) },
    scene: new T.Scene(),
    camera: new T.OrthographicCamera(),
    renderer: {
      compileAsync: async () => calls.push("compile"),
      render: () => calls.push("render"),
    },
    checkpointEffects: { warm() {} },
    ensureAudio: async () => {},
    start: () => calls.push("start"),
  };
  const preparation = new RacePreparation(
    world,
    { ready: Promise.resolve(), warmEffects() {}, warmStart() {} },
    {
      prepare: async () => calls.push("ghost"),
      skipPendingDownload() {},
      cancelPending: () => calls.push("cancel"),
    },
    { unlocked: true },
  );
  return { world, preparation, calls };
}

test("Repeated muted starts share one warmup, one ghost request and one countdown", async () => {
  const { preparation, calls } = preflight();
  const model = Promise.resolve();
  const first = preparation.requestStart(model);
  const second = preparation.requestStart(model);
  assert.equal(first, second);
  await Promise.all([first, second]);
  assert.deepEqual(
    calls.filter((s) => ["ghost", "compile", "render", "start"].includes(s)),
    ["ghost", "compile", "render", "start"],
  );
});

test("A cancelled load cannot start or clear the next car's preparation", async () => {
  const { world, preparation, calls } = preflight();
  const old = Promise.withResolvers();
  const next = Promise.withResolvers();
  const stale = preparation.requestStart(old.promise);
  preparation.cancel();
  world.selected = 1;
  const current = preparation.requestStart(next.promise);
  old.resolve();
  await stale;
  assert.equal(calls.at(-1), "Loading car…");
  next.resolve();
  await current;
  assert.equal(calls.filter((s) => s === "start").length, 1);
  assert.equal(calls.filter((s) => s === "ghost").length, 1);
});

test("Cancellation during shader compilation skips drawing and allows a fresh retry", async () => {
  const { world, preparation, calls } = preflight();
  const compiling = Promise.withResolvers();
  const finish = Promise.withResolvers();
  world.renderer.compileAsync = () => {
    compiling.resolve();
    return finish.promise;
  };
  const model = Promise.resolve();
  const stale = preparation.requestStart(model);
  await compiling.promise;
  preparation.cancel();
  finish.resolve();
  await stale;
  assert.ok(!calls.includes("render") && !calls.includes("start"));
  await preparation.requestStart(model);
  assert.equal(calls.at(-1), "start");
});

test("Countdown transitions once and sandbox driving skips timing gates and recordings", () => {
  const world = {
    ...driver(),
    selection: { ...presets.Finland, yard: { path: [], features: 0 } },
    mode: "countdown",
    countdown: 0.03,
    crest: new Crest(),
    nearest: () => ({ distance: 0, index: 0 }),
    setMode(mode) {
      this.mode = mode;
    },
  };
  const simulation = new RaceSimulation(world, { impact() {} }, () => 0.08);
  const surface = { drag: new PuddleDrag(), puddles: [] };
  const step = () =>
    simulation.step(
      surface,
      { sample: assert.fail },
      { advance: assert.fail },
      false,
      { steer: 0, throttle: 1, brake: 0, hand: false, sensitivity: 1 },
      0.02,
    );
  step();
  assert.equal(world.time, 0);
  step();
  assert.equal(world.mode, "race");
  assert.equal(world.time, 0.02);
  assert.ok(world.vehicle.position.z > 0);
  world.mode = "paused";
  step();
  assert.equal(world.time, 0.02);
});

test("The finish approach celebrates once and ends at the service park", () => {
  const finish = new T.Vector3(0, 0, 5),
    end = new T.Vector3(5, 0, 10);
  const approach = new T.QuadraticBezierCurve3(
    finish,
    new T.Vector3(0, 0, 10),
    end,
  );
  for (const reduced of [false, true]) {
    let fireworks = 0;
    const world = {
      ...driver(),
      mode: "celebrating",
      arrival: 0,
      arrivalAngle: 0,
      arrivalFrom: new T.Vector3(),
      atmosphere: {
        reduced,
        layout: { finish, approach },
        celebrate: () => fireworks++,
      },
      setMode(mode) {
        this.mode = mode;
      },
    };
    const simulation = new RaceSimulation(world, {}, () => 0);
    for (let i = 0; i < 320; i++)
      simulation.step(null, null, null, false, {}, 1 / 60);
    assert.equal(fireworks, 1);
    assert.equal(world.mode, "finished");
    assert.ok(world.vehicle.position.distanceTo(end) < 1e-6);
    assert.ok(world.arrival >= (reduced ? 3 : 4.9));
  }
});

const { ReplayPlayback } = await load("rally-v2/replay-playback");
const { StageEffects } = await load("rally-v2/stage-effects");
const { shower } = await load("rally-v2/director");

test("Replay loops synchronise checkpoint time, recorded pose, motor and pause state", () => {
  const seeks = [];
  const world = {
    ...driver(),
    mode: "finished",
    replayClock: 1.99,
    checkpointEffects: { seek: (t) => seeks.push(t) },
    audio: { drive: {} },
    resultReplay: {
      version: 2,
      time: 2,
      samples: [
        [0, 0, 0, 0, 0.1, 0, 0],
        [2, 10, 20, 0, 0.3, 0, 0],
      ],
    },
  };
  const resets = [];
  const playback = new ReplayPlayback(
    world,
    { clearTyres: () => resets.push("tyres"), recover: () => resets.push("wake") },
    () => 0,
    (_x, _z, y) => y,
    () => resets.push("dust"),
    () => {},
  );
  playback.watching = true;
  const controls = {};
  const recording = {
    motorAt: (time) => ({ rpm: 4200, speed: 17, steer: 0.4, brake: 0.2, time }),
  };
  const speed = playback.step(playback.elapsed(0.2), controls, recording, []);
  assert.deepEqual(resets, ["tyres", "wake", "dust"]);
  assert.equal(speed, 17);
  assert.equal(world.rpm, 4200);
  assert.equal(controls.steer, 0.4);
  assert.ok(Math.abs(world.replayClock - 0.03) < 1e-6);
  assert.equal(seeks[0], world.replayClock);
  assert.equal(world.audio.drive.time, world.replayClock);
  assert.ok(Math.abs(world.vehicle.position.z - 0.3) < 1e-6);
  playback.freezeReplay(true);
  assert.equal(playback.elapsed(0.03), 0);
  assert.equal(world.audio.replayMotor, false);
  playback.freezeReplay(false);
  assert.equal(world.audio.replayMotor, true);
  playback.stop();
  assert.equal(world.audio.replayMotor, false);
});

test("Legacy ghost poses use terrain and never move the player's car", () => {
  const world = {
    ...driver(),
    mode: "race",
    time: 1,
    ghostVisible: true,
    ghostCar: new T.Group(),
    ghostReplay: {
      version: 1,
      time: 2,
      samples: [
        [0, 0, 0, 0],
        [2, 10, 20, 0],
      ],
    },
    atmosphere: { reduced: false },
    routeProgress: () => 0,
    nearest: () => ({ distance: 0 }),
  };
  const playback = new ReplayPlayback(
    world,
    {},
    () => 0,
    () => 1.25,
    () => {},
    () => {},
  );
  playback.step(0.016, {}, null, []);
  assert.deepEqual(world.ghostCar.position.toArray(), [5, 1.25, 10]);
  assert.deepEqual(world.vehicle.position.toArray(), [0, 0, 0]);
  world.time = 3;
  playback.step(0.016, {}, null, []);
  assert.equal(world.ghostCar.visible, false);
});

test("Rain uses replay time, halves the particle budget on low quality and freezes on pause", () => {
  const counts = [];
  const object = new T.LineSegments();
  const world = {
    ...driver(),
    selection: { ...presets.Finland, weather: "rain" },
    time: 10,
    mode: "race",
    miniature: { low: false },
    atmosphere: { reduced: false, update() {} },
    checkpointEffects: { update() {} },
    precipitation: {
      object,
      count: 200,
      update: (_dt, _pos, n) => counts.push(n),
    },
  };
  const presentation = { sound: {} };
  const effects = new StageEffects(
    world,
    presentation,
    () => 0,
    { update() {} },
    { update() {} },
  );
  effects.update(0, 0.016, false, 0, false);
  assert.equal(counts[0], Math.round(200 * shower(10)));
  assert.equal(object.geometry.drawRange.count, counts[0] * 2);
  world.mode = "paused";
  effects.update(0, 0, false, 0, false);
  assert.equal(counts.length, 1);
  world.mode = "finished";
  world.replayEnabled = true;
  world.replayClock = 3;
  world.miniature.low = true;
  effects.update(0, 0.016, true, 0, false);
  assert.equal(counts[1], Math.round(100 * shower(3)));
  assert.equal(presentation.sound.shower, shower(3));
  world.atmosphere.reduced = true;
  effects.update(0, 0.016, true, 0, false);
  assert.equal(counts[2], 100);
  object.geometry.dispose();
  object.material.dispose();
});

test("Camera projection follows mode, aspect and zoom without rebuilding unchanged frames", () => {
  const camera = new T.OrthographicCamera();
  const sizes = [];
  const view = new CameraViewport(camera, {
    resize: (w, h) => sizes.push([w, h]),
  });
  let updates = 0;
  const update = camera.updateProjectionMatrix.bind(camera);
  camera.updateProjectionMatrix = () => {
    updates++;
    update();
  };
  const resize = (clientWidth, clientHeight, mode) =>
    view.resize({ clientWidth, clientHeight }, mode);
  resize(0, 0, "garage");
  assert.ok(camera.projectionMatrix.elements.every(Number.isFinite));
  resize(402, 874, "garage");
  assert.equal(camera.top, 17);
  assert.equal(camera.right, 17 * (402 / 874));
  assert.equal(camera.left, -camera.right);
  assert.equal(camera.near, 0.1);
  assert.equal(camera.far, 350);
  view.project("garage");
  resize(804, 1748, "garage");
  assert.equal(updates, 2);
  view.project("race");
  assert.equal(camera.top, 31);
  assert.equal(camera.bottom, -31);
  camera.zoom = 1.4;
  view.project("race");
  const before = camera.projectionMatrix.clone();
  resize(874, 0, "paused");
  assert.deepEqual(view.dimensions, { width: 804, height: 1748 });
  assert.ok(before.equals(camera.projectionMatrix));
  assert.equal(updates, 4);
  resize(874, 402, "finished");
  assert.equal(camera.right, 31 * (874 / 402));
  assert.equal(updates, 5);
  assert.deepEqual(sizes, [
    [402, 874],
    [804, 1748],
    [874, 402],
  ]);
});

test("Mobile and desktop meshes retain parent, shadows and independent materials", () => {
  const root = new T.Group(),
    car = new T.Group();
  const mobile = new MeshBuilder(root, true),
    desktop = new MeshBuilder(root, false);
  const base = mobile.box(2, 3, 4, "#ffee00");
  const detail = desktop.box(2, 3, 4, "#ffee00", 1, 2, 3, car);
  assert.equal(base.parent, root);
  assert.equal(detail.parent, car);
  assert.deepEqual(detail.position.toArray(), [1, 2, 3]);
  assert.equal(base.geometry.attributes.position.count, 24);
  assert.ok(detail.geometry.attributes.position.count > 24);
  assert.notEqual(base.material, detail.material);
  for (const m of [base, detail]) {
    assert.ok(m.castShadow && m.receiveShadow);
    assert.equal(m.material.roughness, 0.94);
    assert.equal(m.material.metalness, 0);
    assert.equal(m.material.color.getHex(), 0xffee00);
    m.geometry.dispose();
    m.material.dispose();
  }
});

test("garage orbit keeps the parked car and its framing fixed", () => {
  for (const [width, height] of [[390,844], [844,390], [1440,900]]) {
    const rig = new CameraRig();
    const state = {
      ...driver(), camera: new T.OrthographicCamera(), mode: "garage",
      atmosphere: { reduced: false }, angle: 2.9,
    };
    state.vehicle.position.set(31,0.08,-61);
    state.vehicle.rotation.y = state.angle;
    const view = new CameraViewport(state.camera, { resize() {} });
    view.resize({clientWidth:width,clientHeight:height},"garage");
    function frame() {
      rig.update(state,{width,height},false,null,null,0,1/30);
      view.project("garage");
      state.camera.updateMatrixWorld();
      return state.vehicle.position.clone().project(state.camera);
    }
    const start = frame(), eye = state.camera.position.clone();
    for(let i=0;i<300;i++) {
      const p = frame();
      assert.ok(Math.abs(p.x-start.x)<1e-6 && Math.abs(p.y-start.y)<0.025);
      assert.equal(state.vehicle.rotation.y,2.9);
      assert.deepEqual(state.vehicle.position.toArray(),[31,0.08,-61]);
    }
    assert.ok(eye.distanceTo(state.camera.position)>10);
    state.atmosphere.reduced = true;
    frame();
    const frozen = state.camera.position.clone();
    frame();
    assert.ok(frozen.equals(state.camera.position));
  }
});

test("Automatic gearbox follows the same five ratios at phone and desktop rates", async () => {
  const { Transmission } = await load("rally-v2/transmission");
  const { soundMix } = await load("rally-v2/audio");
  for (const hz of [25, 30, 60, 120]) {
    const box = new Transmission();
    const shifts = [];
    const tone = () =>
      soundMix(
        { speed: 16, rpm: box.rpm, throttle: 1, brake: 0, sliding: false },
        "race",
        0,
      ).rate;
    let cut = 0;
    for (let frame = 0; frame <= hz * 3; frame++) {
      const before = box.gear,
        pitch = tone();
      box.step(Math.min(1, frame / (2 * hz)), 1, false, 1 / hz);
      cut += (1 - box.torque) / hz;
      if (box.gear !== before) {
        shifts.push(box.gear);
        assert.ok(box.torque < 1 && box.torque > 0 && tone() < pitch);
      }
    }
    assert.deepEqual(shifts, [2, 3, 4, 5]);
    assert.ok(Math.abs(cut - (4 * 0.073 * 0.43) / 2) < 0.0001);
    box.step(0.4, 0, true, 1 / hz);
    assert.equal(box.gear, 5);
    for (let i = 0; i < 20; i++)
      box.step(i % 2 ? 0.85 : 0.87, 1, false, 1 / hz);
    assert.equal(box.gear, 5);
    box.step(0.6, 0, false, 1 / hz);
    assert.equal(box.gear, 4);
    box.step(-0.4, 0, false, 1 / hz);
    assert.equal(box.gear, 1);
    box.reset();
    assert.equal(box.rpm, 950);
  }
});

test("Replay preserves discrete shifts while interpolating engine revs", () => {
  const state = driver(),
    log = new RunRecording();
  state.gear = 2;
  state.rpm = 6500;
  log.sample(state, 0, false, 1, 0);
  state.time = 0.1;
  state.gear = 3;
  state.rpm = 4800;
  log.sample(state, 0, false, 1, 0);
  assert.equal(log.motorAt(0.01).gear, 2);
  assert.equal(log.motorAt(0.09).gear, 3);
  assert.equal(log.motorAt(0.05).rpm, 5650);
});

test("Mobile Auto holds a fallback tier through a quick restart after sustained load", async () => {
  const { MobileBudget } = await load("rally-v2/mobile");
  for (const initial of [2, 3]) {
    const budget = new MobileBudget();
    let tier = initial;
    for (let i = 0; i < 3; i++) tier = budget.sample(0.06, tier);
    assert.equal(tier, 4);
    budget.newStage();
    for (let i = 0; i < 1200; i++) tier = budget.sample(1 / 60, tier);
    assert.equal(tier, 4);
    for (let i = 0; i < 360; i++) tier = budget.sample(1 / 60, tier);
    assert.equal(tier, 3);
  }
});

test("The broadcast crew uses a single airframe with two moving rotor batches", async () => {
  const { coverage } = await load("rally-v2/coverage");
  const { body, update } = coverage();
  const camera = new T.OrthographicCamera(-30, 30, 20, -20);
  camera.position.set(30, 30, 30);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const p = new T.Vector3();
  update(camera, p, 7, true);
  assert.ok(body.visible);
  assert.equal(body.children.length, 2);
  const [main, tail] = body.children;
  const phase = main.rotation.y,
    spin = tail.rotation.x;
  update(camera, p, 7.1, true);
  assert.ok(main.rotation.y !== phase && tail.rotation.x !== spin);
  update(camera, p, 7.2, false);
  assert.equal(body.visible, false);
  body.traverse((m) => {
    m.geometry.dispose();
    m.material.dispose();
  });
});

test("preflight warms shared shader textures once and revisits reflections after promotion", async () => {
  const { world, preparation } = preflight();
  const texture = new T.Texture();
  const material = new T.ShaderMaterial({
    uniforms: {
      noise: { value: texture },
      mirror: { value: new T.WebGLRenderTarget(1, 1).texture },
      depth: { value: new T.DepthTexture(1, 1) },
    },
  });
  world.scene.add(
    new T.Points(new T.BufferGeometry(), material),
    new T.Sprite(new T.SpriteMaterial({ map: texture })),
  );
  const uploads = [], quality = [];
  world.renderer.initTexture = (t) => uploads.push(t);
  world.miniature = {
    low: true,
    async calibrate() {
      this.low = false;
    },
  };
  preparation.presentation.warmEffects = () => quality.push(world.miniature.low);
  assert.equal(await preparation.prepare(Promise.resolve()), true);
  assert.deepEqual(uploads, [texture]);
  assert.deepEqual(quality, [true, false]);
});

test("countdown ignores loading intervals but still responds to sustained load", async () => {
  const { RenderPipeline } = await load("rally-v2/render-pipeline");
  const { MiniatureRenderer } = await load("rally-v2/miniature");
  const pipe = Object.create(RenderPipeline.prototype);
  const camera = new T.Camera();
  pipe.metrics = { gpuMs: 0, end() {} };
  pipe.miniature = new MiniatureRenderer({ render() {} }, new T.Scene(), camera, true);
  pipe.miniature.set("auto");
  pipe.miniature.setGarage(false);
  pipe.changeMode("countdown", true);
  for (let i = 0; i < 3; i++) pipe.render(camera, 0.07, "countdown", false);
  assert.equal(pipe.miniature.profile, "Balanced");
  for (let i = 0; i < 12; i++) pipe.render(camera, 1 / 35, "countdown", false);
  assert.equal(pipe.miniature.profile, "Performance");
  assert.match(pipe.miniature.profileReason, /countdown/);
});

test("Live gold pace ends on the actual medal target in either direction", async () => {
  const { goldSchedule, targets } = await load("rally-v2/competition");
  const { stagePoints } = await load("rally-core/stages");
  for (const preset of Object.values(presets)) {
    for (const reverse of [false, true]) {
      const selection = { ...preset, reverse };
      const times = [];
      goldSchedule(selection, stagePoints(selection), times);
      assert.equal(times[0], 0);
      assert.equal(+times.at(-1).toFixed(2), targets(selection)[0]);
      assert.ok(times.every((t, i) => !i || t >= times[i - 1]));
    }
  }
});

test("Slow-motion playback retains landing detail between ranked trace points", () => {
  const recording = new RunRecording(), car = driver();
  for (let i = 0; i <= 60; i++) {
    car.time = i / 60;
    car.vehicle.position.y = i === 6 ? 1.8 : 0;
    recording.sample(car, 0, false, 1, 0);
  }
  const { replay, resultReplay } = recording.finish(car, true);
  assert.equal(recording.trace.length, 5);
  assert.equal(replay.samples.length, 5);
  assert.ok(resultReplay.samples.some((s) => s[4] === 1.8));
  assert.ok(resultReplay.samples.every((s, i, a) => !i || s[0] > a[i-1][0]));
});

test("Mobile desert plants keep their height with fewer triangles", async () => {
  const { desertProp } = await load("rally-v2/badlands");
  const { tuft } = await load("rally-v2/undergrowth");
  for (const [model, key] of [[desertProp, "saguaro"], [tuft, "straw"]]) {
    const full = model(key), lite = model(key, true);
    const vertices = g => g.index?.count ?? g.attributes.position.count;
    assert.ok(vertices(lite) < vertices(full) * 0.8);
    full.computeBoundingBox();
    lite.computeBoundingBox();
    assert.ok(lite.boundingBox.max.y > full.boundingBox.max.y * 0.93);
  }
});

const { RaceClock } = await load("rally-v2/race-clock");
test("Identical driving and elapsed time at 20, 30, 60 and 120 Hz", () => {
  const run = (hz) => {
    const car = driver(), motor = new VehicleDynamics(), clock = new RaceClock();
    const surface = { drag: new PuddleDrag(), puddles: [] };
    let steps = 0;
    for (let i = 0; i < 10 * hz; i++) {
      const ticks = clock.advance(1 / hz);
      assert.equal(clock.lost, 0);
      for (let j = 0; j < ticks; j++) {
        car.time += RaceClock.tick;
        motor.step(car, {distance: 1, index: 0}, surface, {impact: assert.fail},
          RaceClock.tick, Math.sin(steps++ / 50), 1, 0, false, 1);
      }
    }
    assert.equal(steps, 600);
    assert.ok(Math.abs(car.time - 10) < 1e-8);
    return [car.vehicle.position.toArray(),car.angle,car.velocity.toArray(),car.gear];
  };
  const expected = run(60);
  for (const hz of [20,30,120]) assert.deepEqual(run(hz), expected);
});

test("Stalls charge full active time without unbounded catch-up", () => {
  const clock = new RaceClock();
  const n = clock.advance(.5);
  assert.equal(n, 8);
  assert.equal(n * RaceClock.tick + clock.lost, .5);
  clock.reset();
  assert.equal(clock.advance(0), 0);
  assert.equal(clock.lost, 0);
});

test("Long runs retain smooth local playback without inflating the submission", () => {
  const car = driver(), rec = new RunRecording();
  for(let i=0;i<=180*60;i++) {
    car.time = i / 60;
    rec.sample(car, 0, false, 1, 0);
  }
  const {replay,resultReplay}=rec.finish(car,true);
  assert.equal(resultReplay.samples.length,3601);
  assert.ok(replay.samples.length<=721);
  assert.equal(replay.samples.length,rec.trace.length);
});

test("Recovery holds the old position until the cut and clears effects once",async()=>{
  const {replayPose}=await load("rally-core/replay");
  const car=driver(),rec=new RunRecording();
  car.vehicle.position.x=30;
  rec.sample(car,0,false,1,0);
  car.vehicle.position.x=0;
  car.time=1.5;
  rec.recover(car,0);
  car.time=2;
  const {resultReplay}=rec.finish(car,false);
  assert.equal(replayPose(resultReplay,.75).x,30);
  assert.equal(replayPose(resultReplay,1.5).x,0);
  assert.ok(rec.crossedCut(1.49,1.51));
  assert.ok(!rec.crossedCut(1.51,1.53));
});

test("A stalled frame charges elapsed time and preserves a valid stationary trace",async()=>{
  const {validateRun,replayAgrees}=await import(await moduleUrl(resolve("lib/rally/validation.ts")));
  const {stagePoints}=await load("rally-core/stages");
  const car=driver(), log=new RunRecording(), points=stagePoints(car.selection);
  car.vehicle.position.copy(points[0]);
  log.sample(car,0,false,0,0);
  log.hold(car,1.75);
  for(let i=1;i<points.length;i++){
    car.time=1.75+i/15;
    car.vehicle.position.copy(points[i]);
    log.sample(car,0,false,1,0);
  }
  const {replay}=log.finish(car,true);
  assert.ok(validateRun(car.selection,car.time,log.trace,car.time));
  assert.ok(replayAgrees(replay,car.selection,0,car.time,log.trace));
});

test("Ranked V2 rejoins pay once per reset and cannot jump ahead", async () => {
  const { validateRun, replayAgrees } = await import(await moduleUrl(resolve("lib/rally/validation.ts")));
  const { stagePoints, checkpointIndices } = await load("rally-core/stages");
  const { replayPose } = await load("rally-core/replay");
  const car = driver(), log = new RunRecording(), points = stagePoints(car.selection);
  const gate = checkpointIndices[1];
  let reset;
  for (let i = 0; i < points.length; i++) {
    car.vehicle.position.copy(points[i]);
    log.sample(car, 0, false, 1, 0);
    if (i === gate + 12 && !reset) {
      for (let n = 0; n < 2; n++) {
        log.beforeRejoin(car);
        reset ??= log.trace.length;
        car.time += 1.5;
        car.vehicle.position.copy(points[gate]);
        log.recover(car, 2);
      }
      i = gate;
    }
    if (i < points.length - 1) car.time += 1 / 15;
  }
  const { replay } = log.finish(car, true);
  const valid = trace => validateRun(car.selection, car.time, trace, car.time - 3, true);
  assert.ok(valid(log.trace));
  assert.ok(replayAgrees(replay, car.selection, 0, car.time, log.trace));
  assert.equal(replayPose(replay, log.trace[reset][0] - 0.2).speed, 0);
  assert.equal(validateRun(car.selection, car.time, log.trace, car.time), false);
  const [t,x,z] = log.trace[reset];
  const next = points[checkpointIndices[2]];
  for (const row of [[t,x,z], [t-0.2,x,z,2], [t,x+1,z,2], [t,next.x,next.z,3]]) {
    const trace = log.trace.slice();
    trace[reset] = row;
    assert.equal(valid(trace), false);
  }
});

test("Retry waits for the first saved ghost and skips repeat compilation for the same car", async () => {
  const { world, preparation, calls } = preflight();
  const model = Promise.resolve();
  await preparation.prepare(model);
  world.mode = "finished";
  const car = new T.Group();
  const compiled = Promise.withResolvers();
  preparation.ghosts.refresh = async () => { preparation.ghosts.car = car; };
  world.renderer.compileAsync = (object, camera, scene) => {
    assert.equal(object, car);
    assert.equal(scene, world.scene);
    assert.equal(camera, world.camera);
    calls.push("compile ghost");
    return compiled.promise;
  };
  preparation.presentation.warmGhost = () => calls.push("draw ghost");
  preparation.refreshGhost();
  const launch = preparation.requestStart(model);
  await Promise.resolve();
  assert.equal(calls.at(-1), "compile ghost");
  compiled.resolve();
  await launch;
  preparation.refreshGhost();
  await preparation.requestStart(model);
  assert.deepEqual(calls.slice(-4), ["compile ghost", "draw ghost", "start", "start"]);
});

test("Changing stage while preparing a new ghost prevents stale drawing and launch", async () => {
  const { preparation, calls } = preflight();
  const staged = Promise.withResolvers();
  preparation.ghosts.refresh = () => staged.promise;
  preparation.presentation.warmGhost = () => calls.push("draw ghost");
  preparation.refreshGhost();
  const launch = preparation.requestStart(Promise.resolve());
  preparation.cancel();
  staged.resolve();
  await launch;
  assert.deepEqual(calls, ["cancel", ""]);
});

test("Slow diagnostics retain only five previous-frame contexts and skip pause gaps", async () => {
  const { SessionPerformance } = await load("rally-v2/session-performance");
  const log = new SessionPerformance();
  log.start();
  for (let i = 0; i < 10; i++) {
    log.beginFrame(i * 40);
    log.sample(1 / 60, "Forest", "High");
    if (i === 3) log.audioEvent("pace note");
    log.submission(i * 40 + 1, i * 40 + 3, 73, 75000);
    log.endFrame(i * 40 + 8, i === 3, i, i * 2, i);
  }
  log.interrupt();
  log.beginFrame(6000);
  log.sample(5, "Forest", "High");
  const report = log.report();
  assert.equal(report.match(/ · slow /g).length, 5);
  assert.match(report, /gate 3, ghost visible, scenery update, \+2 shader programs, pace note, CPU 8.0ms/);
  assert.match(report, /update\/scene\/render 1.0\/2.0\/5.0ms, 73 draws 75000 tris/);
  assert.doesNotMatch(report, /5000ms/);
});

test("A faster local recording replaces the replay without replacing the warmed car", async (t) => {
  const { saveBest } = await load("rally-v2/personal-best");
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const world = {
    ...driver(), mode: "finished", root: new T.Group(),
    callbacks: {}, release: releaseVisual,
  };
  const ghosts = new GhostSession(world);
  const finish = async (time) => {
    const run = new RunRecording();
    world.time = 0;
    run.sample(world, 0, false, 0, 0);
    world.time = world.best = time;
    saveBest(world, time, run.finish(world, true).replay);
    await ghosts.refresh();
  };
  await finish(22);
  const car = ghosts.car;
  assert.ok(car);
  await finish(20);
  assert.equal(ghosts.car, car);
  assert.equal(ghosts.replay.time, 20);
  assert.equal(world.root.children.length, 1);
  ghosts.clear();
});

test("GO reports the last countdown gaps and the actual launch frame without counting the countdown", async () => {
  const { SessionPerformance } = await load("rally-v2/session-performance");
  const log = new SessionPerformance();
  log.start();
  for (const now of [100, 200, 216, 233, 249, 266]) {
    log.beginFrame(now);
    log.endFrame(now + 2, false, 1, 2, 0, "countdown");
  }
  log.beginFrame(283);
  log.audioEvent("pace note");
  log.sample(0.017, "Forest", "Ultra");
  log.endFrame(289, true, 2, 3, 0, "go");
  log.beginFrame(325, 318);
  log.sample(0.042, "Forest", "Ultra");
  const report = log.report();
  assert.match(report, /countdown → GO gaps 16\/17\/16\/17\/17 ms/);
  assert.match(report, /GO \(gate 0, ghost visible, scenery update, \+1 shader programs, pace note, CPU 6.0ms\)/);
  assert.match(report, /callback lag 7.0ms, between callbacks after CPU 36.0ms/);
  assert.match(report, /slow 0.00s 42ms \(gate 0, ghost visible/);
  log.start();
  log.sample(1, "Sandbox", "High");
  log.sample(0.017, "Sandbox", "High");
  assert.doesNotMatch(log.report().split("\n")[0], /GO|slow/);
});

test("preflight skips warm maps until mutation, disposal or context restoration", async () => {
  const { world, preparation } = preflight();
  const map = new T.DataTexture(new Uint8Array(4), 1, 1);
  map.needsUpdate = true;
  world.scene.add(new T.Sprite(new T.SpriteMaterial({ map })));
  let calls = 0;
  world.renderer.initTexture = () => calls++;
  const warm = async () => {
    preparation.cancel();
    assert.equal(await preparation.prepare(Promise.resolve()), true);
  };
  await warm();
  await warm();
  assert.equal(calls, 1);
  map.needsUpdate = true;
  await warm();
  map.dispose();
  await warm();
  preparation.resetTextures();
  await warm();
  assert.equal(calls, 4);
});

test("Tour preloading hands off only the next stage's decoded trees and respects reduced data", async () => {
  const { warmTourImages, takeTourImage } = await load("rally-v2/tour-images");
  const old = globalThis.window, oldImage = globalThis.Image;
  let reduced = false;
  const requests = [];
  globalThis.window = { matchMedia: () => ({ matches: reduced }) };
  globalThis.Image = class {
    async decode() { requests.push(this.src); }
  };
  try {
    const leave = warmTourImages("Japan");
    await Promise.resolve();
    leave();
    assert.equal(requests.length, 3);
    assert.equal(takeTourImage("/rally-v2/sakura.webp").src, "/rally-v2/sakura.webp");
    assert.equal(takeTourImage("/rally-v2/sakura.webp"), undefined);
    reduced = true;
    warmTourImages("Sweden");
    assert.equal(requests.length, 3);
    assert.equal(takeTourImage("/rally-v2/spruce.webp"), undefined);
  } finally {
    if (old) globalThis.window = old;
    else delete globalThis.window;
    if (oldImage) globalThis.Image = oldImage;
    else delete globalThis.Image;
  }
});

test("Victory respects mute and music settings and clears the mix on exit", async () => {
  const { RallyAudio } = await load("rally-v2/audio");
  const cheers = [], scheduled = [];
  const audio = Object.create(RallyAudio.prototype);
  const param = {
    setValueAtTime() {}, linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {}, setTargetAtTime() {},
  };
  Object.assign(audio, {
    mode: "finished", playing: false, master: {},
    sound: { musicEnabled: true, volume: 0.8 },
    clearCheers: () => { cheers.length = 0; },
    cheer: name => cheers.push(name),
    context: {
      currentTime: 2, createPeriodicWave: () => ({}),
      createGain: () => ({ gain: { ...param }, connect() {} }),
      createOscillator: () => ({
        frequency: {}, setPeriodicWave() {}, connect: node => node,
        start(at) { scheduled.push(at); }, stop() {},
      }),
    },
  });
  audio.victory();
  assert.deepEqual(cheers, []);
  audio.playing = true;
  audio.sound.musicEnabled = false;
  audio.victory();
  assert.deepEqual(cheers, ["crowd-cheer", "crowd-applause"]);
  assert.equal(scheduled.length, 0);
  audio.stopVictory();
  audio.sound.musicEnabled = true;
  audio.victory();
  assert.ok(scheduled.length > 0 && Math.min(...scheduled) >= 2);
  assert.ok(audio.sound.fanfareUntil > Math.max(...scheduled));
  audio.stopVictory();
  assert.equal(audio.sound.fanfareUntil, 0);
  assert.equal(audio.finishUntil, 0);
});
