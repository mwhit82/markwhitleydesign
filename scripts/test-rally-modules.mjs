import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";

const load = async (name) =>
  import(await moduleUrl(resolve("components", name + ".ts")));
const { VehicleDynamics } = await load("rally-v2/vehicle-dynamics");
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
  run.markPractice("car-recovered");
  run.markPractice("car-recovered");
  assert.deepEqual(reasons, [["car-recovered"]]);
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
