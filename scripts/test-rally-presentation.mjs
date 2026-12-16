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
  const ghostCar = new T.Group();
  ghostCar.visible = false;
  ghostCar.position.set(4, 6, 8);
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
  const gate = new T.Group();
  gate.name = "start-gantry";
  gate.visible = false;
  const w = {
    scene: new T.Scene().add(gate),
    renderer,
    ghostCar,
    points: Array.from({ length: 36 }, () => new T.Vector3()),
  };
  assert.throws(
    () =>
      life.warmStart(
        w,
        {
          preview() {
            assert.equal(gate.visible, true);
            assert.equal(ghostCar.visible, true);
            assert.deepEqual(ghostCar.position.toArray(), [0, 0, 0]);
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
  assert.equal(gate.visible, false);
  assert.equal(ghostCar.visible, false);
  assert.deepEqual(ghostCar.position.toArray(), [4, 6, 8]);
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
  assert.equal(pool.rx, 4 * 0.86);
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

const { SpatialAudio } = await load("spatial-audio");
const { VehiclePresentation } = await load("vehicle-presentation");

function audioFixture() {
  const sound = { impact: 0 };
  const spatial = new SpatialAudio(sound);
  const camera = new T.Camera();
  const world = {
    vehicle: new T.Group(),
    velocity: new T.Vector3(20, 0, 0),
    angle: 0,
    selection: {},
    audio: { crowdDistance: Infinity },
    nearest: (x) => ({ distance: 7.6 + x }),
  };
  const field = {
    bridges: [new T.Vector3(-12, 0, 0), new T.Vector3(4, 0, 0)],
    crowds: [new T.Vector3(-3, 0, 0), new T.Vector3(20, 0, 0)],
    passBy: () => 0.5,
  };
  const update = () =>
    spatial.update(
      world,
      camera,
      field,
      { submerged: () => true },
      true,
      20,
      7,
      { halfWidth: 0.85, axle: 1.33 },
    );
  return { camera, sound, world, field, update };
}

test("crowd and water follow the nearest source as the replay camera turns", () => {
  const { camera, sound, world, field, update } = audioFixture();
  update();
  assert.equal(world.audio.crowdDistance, 3);
  assert.equal(sound.pan, -0.78);
  assert.equal(sound.waterPan, 0.8);
  camera.rotation.y = Math.PI;
  update();
  assert.equal(sound.pan, 0.78);
  assert.equal(sound.waterPan, -0.8);
  field.bridges.length = field.crowds.length = 0;
  update();
  assert.equal(sound.pan, 0);
  assert.equal(sound.waterPan, 0);
  assert.equal(sound.stream, 0);
});

test("directed replay applies Doppler and airborne tyres stop making verge and water noise", () => {
  const { camera, sound, world, update } = audioFixture();
  world.directing = true;
  camera.position.x = 20;
  update();
  assert.ok(sound.doppler > 1);
  assert.equal(sound.edge, 0.5);
  assert.equal(sound.edgePan, 0.5);
  assert.equal(sound.wet, true);
  camera.position.x = -20;
  world.inFlight = true;
  update();
  assert.ok(sound.doppler < 1);
  assert.equal(sound.edge, 0);
  assert.equal(sound.edgePan, 0);
  assert.equal(sound.wet, false);
  world.directing = false;
  update();
  assert.equal(sound.doppler, 1);
});

test("garage shadow stays level and racing shadow follows the wheel heights", (t) => {
  const saved = globalThis.document;
  t.after(() => {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  });
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const car = new VehiclePresentation();
  const root = new T.Group();
  car.attach(root);
  const patch = root.getObjectByName("tyre-contact");
  const w = { mode: "garage", vehicle: new T.Group() };
  const samples = [];
  const surface = (x, z) => {
    samples.push([x, z]);
    return 1 + x * 0.2 + z * 0.1;
  };
  car.projectShadow(w, surface);
  assert.deepEqual(samples, [[0, 0]]);
  assert.equal(patch.position.y, 1.036);
  const normal = () => new T.Vector3(0, 1, 0).applyQuaternion(patch.quaternion);
  assert.ok(normal().distanceTo(new T.Vector3(0, 1, 0)) < 1e-8);
  w.mode = "race";
  car.projectShadow(w, surface);
  assert.deepEqual(samples.slice(1), [
    [-0.85, 1.33],
    [0.85, 1.33],
    [-0.85, -1.33],
    [0.85, -1.33],
    [0, 0],
  ]);
  assert.ok(
    normal().distanceTo(new T.Vector3(-0.2, 1, -0.1).normalize()) < 1e-8,
  );
  car.clear();
  car.projectShadow(w, surface);
  assert.equal(samples.length, 6);
});

test("outcrops reuse ground grain without modifying the terrain sampler or adding triangles", async () => {
  const { landmark } = await load("landmarks");
  const stage = { stage: "mountain", weather: "clear" };
  const map = new T.Texture();
  map.repeat.set(24, 24);
  const plain = landmark(stage, 1);
  const rock = landmark(stage, 1, map);
  assert.equal(rock.material.map, map);
  assert.deepEqual(map.repeat.toArray(), [24, 24]);
  assert.equal(rock.geometry.index.count, plain.geometry.index.count);
  const { uv, position } = rock.geometry.attributes;
  assert.equal(uv.count, position.count);
  assert.ok(uv.array.every(Number.isFinite));
  assert.ok(Math.max(...uv.array) - Math.min(...uv.array) > 1 / 24);
});

test("wet roads anchor reflections to the surface on mobile and desktop", async () => {
  const { prepareRoad } = await load("road-materials");
  for (const mobile of [true, false]) {
    const road = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial());
    const selection = { stage: "mountain", region: "japan", track: 1, weather: "rain" };
    const moisture = { value: 1 };
    prepareRoad({ selection, miniature: { mobile } }, road, { moisture }, { value: 10 });
    const shader = {
      uniforms: {},
      fragmentShader: "#include <color_fragment>\n#include <roughnessmap_fragment>",
    };
    road.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.rainDepth, moisture);
    const surface = shader.fragmentShader.split("float wetPatch=")[1];
    assert.match(surface, /diffuseColor\.g.*;[\s\S]*diffuseColor\.rgb\*=shade/);
    assert.doesNotMatch(surface, /elapsed|sin\(|cos\(/);
    assert.match(surface, mobile ? /wetPatch\*wetPatch/ : /wetPatch.*texelRoughness/);
  }
});

test("pause fades the race bus and only suspends after its own cue", async () => {
  const { RallyAudio } = await load("audio");
  const audio = Object.create(RallyAudio.prototype);
  const events = [];
  const context = {
    state: "running",
    currentTime: 1,
    destination: {},
    createGain: () => ({
      gain: {},
      connect: target => assert.equal(target, context.destination),
      disconnect() {},
    }),
    createBufferSource: () => ({
      playbackRate: {}, connect() {}, start() {}, disconnect() {}, stop() {},
    }),
    async suspend() { events.push("suspend"); },
    async resume() {},
  };
  Object.assign(audio, {
    context, mode: "race", playing: true, interval: null, generation: 0,
    buffers: new Map([["ui-select", {}]]), voiceLayers: [],
    ambience: { pause() {} }, onPlayback() {},
    master: { gain: {
      cancelScheduledValues() {},
      setTargetAtTime(value, time, duration) { events.push([value, time, duration]); },
    } },
  });
  audio.setMode("paused");
  assert.deepEqual(events, [[0, 1, 0.009]]);
  assert.equal(audio.uiLayer.source.playbackRate.value, 0.68);
  const first = audio.uiLayer.source;
  audio.cue("select");
  first.onended();
  assert.equal(events.length, 1);
  audio.uiLayer.source.onended();
  assert.equal(events[1], "suspend");
  audio.cue("select");
  audio.setMode("race");
  audio.uiLayer.source.onended();
  assert.equal(events.length, 2, "a late cue cannot suspend a resumed race");
});

test("Reflection warmup includes culled scenery and brake sprites, excluding the ghost only", () => {
  const scene = new T.Scene();
  const car = new T.Group(), ghost = new T.Group(), lamp = new T.Sprite(), tree = new T.Mesh();
  lamp.name = "brake-halo";
  lamp.visible = tree.visible = false;
  car.add(lamp);
  scene.add(ghost, car, tree);
  const environment = new StageEnvironment();
  const world = { scene, vehicle: car, ghostCar: ghost, miniature: { low: false } };
  const field = { cells: [{ mesh: tree, detail: false }] };
  environment.water = {
    update(_dt, _rings, _renderer, _scene, _camera, hidden) {
      assert.ok(tree.visible && lamp.visible);
      assert.ok(hidden.includes(ghost) && !hidden.includes(car));
      throw Error("interrupted reflection");
    },
  };
  assert.throws(() => environment.warmEffects(world, field), /interrupted reflection/);
  assert.equal(environment.hidden.length, 0);
  assert.ok(!tree.visible && !lamp.visible && ghost.visible);
});

test("The extra warm view follows the first substantial bend", async () => {
  const { openingBend } = await load("render-lifecycle");
  for (const bend of [49, 83]) {
    const points = Array.from({length: 130}, (_,i) =>
      new T.Vector3(Math.min(i,bend),0,Math.max(0,i-bend)));
    assert.ok(Math.abs(openingBend(points)-bend) <= 1);
  }
});

test("Retry warmup restores a hidden ghost and the renderer even on a failed draw", () => {
  const ghost = new T.Group();
  ghost.visible = false;
  let region = new T.Vector4(4, 5, 40, 60), scissor = false;
  const renderer = {
    shadowMap: { autoUpdate: true },
    getScissor: v => v.copy(region),
    getScissorTest: () => scissor,
    setScissorTest: value => { scissor = value; },
    setScissor: (...args) => { region = args.length === 1 ? args[0] : new T.Vector4(...args); },
    render() {
      assert.ok(ghost.visible && scissor);
      assert.equal(renderer.shadowMap.autoUpdate, false);
      throw Error("interrupted draw");
    },
  };
  const lifecycle = new RenderLifecycle();
  assert.throws(() => lifecycle.warmGhost({renderer, scene: new T.Scene()}, ghost), /interrupted draw/);
  assert.ok(!ghost.visible && !scissor && renderer.shadowMap.autoUpdate);
  assert.deepEqual(region.toArray(), [4, 5, 40, 60]);
});
