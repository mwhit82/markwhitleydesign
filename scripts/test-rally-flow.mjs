import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (name) =>
  import(await moduleUrl(resolve("components/rally-v2", name + ".ts")));
const { RaceFlow } = await load("race-flow");
const { CheckpointRecovery } = await load("checkpoint-recovery");
const { StageProgress } = await load("stage-progress");
const { CodriverSession } = await load("codriver-session");

function fixture() {
  const modes = [],
    calls = [];
  const progress = new StageProgress({});
  const world = {
    mode: "garage",
    selection: { tour: 2, stage: "forest", weather: "rain" },
    ghostSource: "personal",
    callbacks: {
      mode: (m) => modes.push(m),
      pad() {},
      subtitle: (text) => calls.push(text),
    },
    keys: new Set(),
    atmosphere: { reset() {} },
    uiCue() {},
    ensureAudio: async () => {},
    muted: true,
    vehicle: new T.Group(),
    velocity: new T.Vector3(),
    get cleanRun() { return progress.cleanRun; },
    get checkpoint() {
      return progress.checkpoint;
    },
    checkpoints: [5],
    points: Array.from(
      { length: 651 },
      (_, i) => new T.Vector3(Math.min(i, 24), 0, Math.max(0, i - 24)),
    ),
    routeProgress: ({ x, z }) => x + z,
  };
  const stage = {
    ramps: [],
    effects: { surface: { drag: { reset() {} } }, reset() {} },
  };
  const codriver = new CodriverSession(world);
  const recovery = new CheckpointRecovery(
    world,
    stage,
    undefined,
    undefined,
    undefined,
    codriver,
  );
  world.resetPosition = () => recovery.resetPosition();
  const flow = new RaceFlow(world, {
    stage,
    progress,
    codriver,
    playback: { stop() {} },
    haptics: { stop() {} },
    ghosts: { reference: () => null, cancelPending() {} },
  });
  flow.start();
  return { world, flow, progress, codriver, modes, calls };
}

test("launch preserves held inputs and retry resets the shared stage progress", () => {
  const { world, flow, progress, modes } = fixture();
  assert.equal(world.countdown, 3);
  world.keys.add("ArrowUp");
  world.touchHeld = true;
  flow.setMode("race");
  assert.ok(world.keys.has("ArrowUp") && world.touchHeld);
  progress.checkpoint = 1;
  progress.sectorGates.push(4);
  progress.splitReference = [3];
  world.resetPosition();
  flow.pause();
  assert.equal(world.keys.size, 0);
  assert.equal(world.touchHeld, false);
  flow.start();
  assert.deepEqual(modes, ["countdown", "race", "paused", "countdown"]);
  assert.equal(world.countdown, 1);
  assert.equal(world.checkpoint, 0);
  assert.equal(world.recoveryPenalty, 0);
  assert.ok(progress.cleanRun);
  assert.deepEqual(progress.sectorGates, []);
  assert.deepEqual(progress.splitReference, []);
});

test("recovery rewinds corner calls and charges each recovery once", () => {
  const { world, flow, progress, codriver, calls } = fixture();
  flow.setMode("race");
  progress.checkpoint = 1;
  world.vehicle.position.copy(world.points[5]);
  for (let i = 0; i < 2; i++) {
    world.velocity.set(10, 0, 0);
    codriver.update();
    assert.ok(calls.at(-1));
    world.vehicle.position.copy(world.points[30]);
    world.resetPosition();
    assert.equal(world.velocity.length(), 0);
    assert.equal(world.vehicle.position.x, 5);
    assert.equal(world.vehicle.position.z, 0);
    assert.equal(calls.at(-1), "");
  }
  assert.equal(calls[0], calls[2]);
  assert.deepEqual(progress.reasons, []);
  assert.ok(world.cleanRun);
  assert.equal(world.time, 3);
  assert.equal(world.recoveryPenalty, 3);
  assert.equal(world.checkpoint, 1);
});

test("sandbox skips countdown, penalties and turn calls", () => {
  const { world, flow, progress, codriver, modes } = fixture();
  world.selection.yard = true;
  flow.start();
  world.resetPosition();
  assert.deepEqual(modes, ["countdown", "race"]);
  assert.equal(world.recoveryPenalty, 0);
  assert.ok(progress.cleanRun);
  assert.equal(codriver.guidance(), undefined);
});

test("Nearby switchbacks cannot advance gold pace beyond the next checkpoint", () => {
  const {world,flow,progress}=fixture();
  flow.setMode("race");
  world.checkpoints=[5,20,45];
  progress.checkpoint=1;
  world.vehicle.position.x=40;
  assert.equal(flow.paceIndex(),20);
  world.vehicle.position.x=0;
  assert.equal(flow.paceIndex(),5);
  progress.markPractice("missed-checkpoint");
  assert.equal(flow.goldDelta(),undefined);
});

test("Countdown previews the opening turn without starting voice or rejoin logic", () => {
  const { world, calls, codriver } = fixture();
  codriver.pace.notes = [{ distance: 48, clips: ["3-right"] }];
  assert.deepEqual(codriver.guidance(), { grade: 3, side: "right", metres: 48 });
  assert.equal(world.time, 0);
  assert.deepEqual(calls, []);
});
