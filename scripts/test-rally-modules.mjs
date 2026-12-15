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
