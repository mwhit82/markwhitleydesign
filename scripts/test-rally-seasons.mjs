import "./rally-test-canvas.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { moduleUrl } from "./rally-test-loader.mjs";

// Node has no DOM image decoder. Exercise the real GLB geometry and transforms.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({
  width: 1,
  height: 1,
  close() {},
});
const load = async (name) =>
  import(await moduleUrl(resolve("components/" + name + ".ts")));
const { Field, terrain, isScenic } = await load("rally-v2/landscape");
const { surface, SeasonalSound } = await load("rally-v2/sound");
const { SeasonalPresentation, Gantry } = await load("rally-v2/presentation");
const { RallyWorld } = await load("rally/world");
const { replayKey } = await load("rally/replay");
const { stagePoints, stages, boardKey } = await load("rally/stages");
const { releaseVisual } = await load("rally/visual-resources");
const { soundMix } = await load("rally/audio");
const { WheelWake } = await load("rally-v2/wake");
const { finishLayout } = await load("rally/atmosphere");
const buffer = await readFile("public/rally-v2/field.glb");
const parse = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
    "",
  );
const selection = {
  stage: "forest",
  weather: "rain",
  track: 1,
  reverse: false,
};

test("all four seasons have lightweight thumbnails and a compact prop library", async () => {
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    assert.ok(
      (await readFile("public/rally-v2/" + season + ".webp")).length < 90000,
    );
  }
  assert.ok(buffer.length < 1024 * 1024);
  const { scene } = await parse(buffer);
  for (const key of [
    "workshop",
    "windsock",
    "marshalFlag",
    "footbridge",
    "timber",
    "stump",
    "bracken",
    "fern",
    "mesa2",
    "snowbank",
    "pear",
  ])
    assert.ok(scene.getObjectByName(key), key);
  assert.equal(scene.children.length, 37);
  for (const child of scene.children)
    assert.ok(child.geometry.attributes.color);
  releaseVisual(scene);
});

test("every seasonal route in both directions preserves obstacles, upright props and clear roads", async () => {
  const old = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = () =>
    new T.Texture({ width: 1024, height: 1024 });
  try {
    for (const { id } of stages.filter((s) => isScenic(s.id)))
      for (const track of [1, 2, 3])
        for (const reverse of [false, true]) {
          const s = {
              ...selection,
              stage: id,
              track,
              reverse,
              weather: "clear",
            },
            points = stagePoints(s);
          const layout = finishLayout(points),
            { center } = layout;
          const obstacles = [{ x: -73, z: 69, radius: 1.5 }];
          const world = {
            points,
            selection: s,
            obstacles,
            atmosphere: {
              layout,
              reserved: (x, z) => Math.hypot(x - center.x, z - center.z) < 15,
            },
          };
          const base = new T.Mesh(
            new T.BoxGeometry(),
            new T.MeshStandardMaterial(),
          );
          const height = terrain(world, base, id);
          const field = new Field(
            world,
            id,
            (await parse(buffer)).scene,
            height,
            base,
          );
          assert.deepEqual(obstacles, [{ x: -73, z: 69, radius: 1.5 }]);
          assert.ok(field.cells.length < 600);
          assert.ok(field.cells.some((c) => c.mesh.name.startsWith("season-")));
          const matrix = new T.Matrix4();
          for (const { mesh, count } of field.cells) {
            for (let i = 0; i < count; i++) {
              mesh.getMatrixAt(i, matrix);
              assert.ok(matrix.elements[5] > 0.01);
              assert.ok(
                Math.abs(matrix.elements[6]) < 0.00001,
                "no leaked pitch from foliage",
              );
              assert.ok(Number.isFinite(matrix.elements[13]));
            }
          }
          for (const p of points) assert.ok(height(p.x, p.z) < 0);
          field.update(points[0], false, 0.01);
          const full = field.cells.reduce(
            (n, c) => n + (c.mesh.visible ? c.mesh.count : 0),
            0,
          );
          field.update(points[0], true, 0.01);
          assert.ok(
            field.cells.reduce(
              (n, c) => n + (c.mesh.visible ? c.mesh.count : 0),
              0,
            ) < full,
          );
          assert.ok(
            field.cells.every((c) => !c.canopy?.visible || !c.mesh.visible),
          );
          releaseVisual(field.group);
          releaseVisual(base);
        }
  } finally {
    T.TextureLoader.prototype.load = old;
  }
});

test("classic bests, ghost data and mute state stay isolated from the preview", async () => {
  const memory = new Map(),
    prior = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => memory.get(k),
    setItem: (k, v) => memory.set(k, v),
  };
  const key = replayKey(selection, 0),
    pb = "pocket-rally-best-" + boardKey(selection) + "-0";
  memory.set(key, "original");
  memory.set(pb, "72");
  memory.set("rally-muted", "false");
  try {
    const w = Object.create(RallyWorld.prototype);
    Object.assign(w, {
      presentation: new SeasonalPresentation(selection),
      selection,
      mode: "race",
      time: 65,
      selected: 0,
      cleanRun: true,
      trace: [],
      replaySamples: [
        [0, 0, 0, 0],
        [65, 1, 1, 0],
      ],
      best: null,
      vehicle: new T.Group(),
      velocity: new T.Vector3(),
      angle: 0,
      arrivalFrom: new T.Vector3(),
      reasons: [],
      callbacks: { finish() {}, best() {}, mode() {} },
      haptics: { stop() {} },
      keys: new Set(),
    });
    w.completeRun();
    await w.sound(true);
    assert.equal(memory.get(key), "original");
    assert.equal(memory.get(pb), "72");
    assert.equal(memory.get("rally-muted"), "false");
    assert.equal(memory.get("rally2:" + pb), "65");
    assert.equal(JSON.parse(memory.get("rally2:" + key)).time, 65);
    assert.equal(memory.get("rally2:rally-muted"), "true");
  } finally {
    globalThis.localStorage = prior;
  }
});

test("eleven vehicles bind without moving wheel pivots or changing their world footprint", async () => {
  const presentation = new SeasonalPresentation(selection);
  for (let i = 0; i <= 10; i++) {
    const dir = i < 9 ? "v4" : i === 9 ? "v52" : "v5";
    const { scene } = await parse(
      await readFile("public/rally/" + dir + "/car-" + i + ".glb"),
    );
    scene.traverse(
      (o) =>
        (o.name = o.name.replace(
          /^(wheel_(front|rear)_(left|right))[_.]?[0-9]+$/,
          "$1",
        )),
    );
    const before = new T.Box3()
      .setFromObject(scene, true)
      .getSize(new T.Vector3());
    presentation.finishCar(scene);
    const after = new T.Box3()
      .setFromObject(scene, true)
      .getSize(new T.Vector3());
    assert.ok(
      before.distanceTo(after) < 0.12,
      JSON.stringify({ i, before, after }),
    );
    releaseVisual(scene);
  }
});

test("wet contacts and terrain select different mixes, with fixed particle budgets", () => {
  assert.equal(surface(selection, false, false), "gravel");
  assert.equal(surface(selection, true, false), "grass");
  assert.equal(surface(selection, true, true), "water");
  for (const [stage, expected] of [
    ["alpine", "snow"],
    ["desert", "sand"],
    ["mountain", "asphalt"],
    ["mx", "mud"],
  ])
    assert.equal(surface({ ...selection, stage }, false, false), expected);
  const world = {
    selection,
    velocity: new T.Vector3(0, 0, 20),
    vehicle: new T.Group(),
    mode: "race",
    miniature: { low: false },
    angle: 0,
  };
  const wake = new WheelWake(world);
  for (let i = 0; i < 550; i++) wake.update(world, 1 / 60, 2, false);
  assert.equal(wake.mesh.count, 96);
  world.miniature.low = true;
  wake.update(world, 1 / 60, 0, true);
  assert.equal(wake.mesh.count, 36);
  world.mode = "garage";
  wake.update(world, 1 / 60, 0, false);
  assert.ok(!wake.mesh.visible);
  releaseVisual(wake.mesh);
});

test("audio graph has fixed sources, softens the engine under speech and releases each source", () => {
  const sources = [];
  const param = () => ({
    value: 0,
    setTargetAtTime(x) {
      this.value = x;
    },
    setValueAtTime(x) {
      this.value = x;
    },
    cancelScheduledValues() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const node = () => ({
    gain: param(),
    pan: param(),
    Q: param(),
    frequency: param(),
    playbackRate: param(),
    connect(to) {
      return to;
    },
    disconnect() {},
    start() {
      sources.push(this);
    },
    stop() {
      this.stopped = true;
    },
    setPeriodicWave() {},
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 22050,
    createBuffer: () => ({ getChannelData: () => new Float32Array(66000) }),
    createGain: node,
    createBiquadFilter: node,
    createStereoPanner: node,
    createOscillator: node,
    createPeriodicWave() {},
    createBufferSource: node,
  };
  const audio = new SeasonalSound(selection);
  audio.connect(ctx, node());
  const d = { speed: 18, throttle: 0.8, brake: 0, sliding: false, rpm: 5300 };
  for (let i = 0; i < 400; i++) {
    ctx.currentTime += 0.05;
    audio.mix(soundMix(d, "race", 0), d, "race", 0, false);
  }
  const volume = audio.engine.gain.value;
  audio.mix(soundMix(d, "race", 0), d, "race", 0, true);
  assert.ok(audio.engine.gain.value < volume * 0.55);
  assert.equal(sources.length, 8);
  audio.silence();
  audio.dispose();
  assert.ok(sources.every((s) => s.stopped));
});

test("V2 prepares only the isometric view and never warms a rival pool", async () => {
  const world = Object.create(RallyWorld.prototype);
  const compiled = [];
  let ghosts = 0,
    sounds = 0;
  Object.assign(world, {
    presentation: new SeasonalPresentation(selection),
    selection,
    selected: 0,
    preparationId: 0,
    callbacks: {},
    scene: new T.Scene(),
    camera: new T.OrthographicCamera(),
    rivals: { hidePool() {} },
    renderer: {
      async compileAsync(_, camera) {
        compiled.push(camera);
      },
      render() {},
    },
    async prepareGhost() {
      ghosts++;
    },
    async ensureAudio() {
      sounds++;
    },
  });
  world.toggleCamera();
  assert.equal(world.driverCamera, undefined);
  assert.ok(await world.prepareRace());
  assert.ok(await world.prepareRace());
  assert.deepEqual(compiled, [world.camera]);
  assert.equal(ghosts, 1);
  assert.equal(sounds, 1);
});

test("Gantry clears the sightline on both approaches while the timing strip stays solid", () => {
  const camera = new T.OrthographicCamera();
  camera.position.set(28, 36, 28);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  for (const angle of [0, 1.44, Math.PI]) {
    const gate = new T.Group();
    gate.name = "sponsor-gantry";
    gate.rotation.y = angle;
    const banner = new T.Mesh(),
      strip = new T.Mesh();
    banner.position.y = 5.6;
    gate.add(banner, strip);
    const sign = new Gantry(gate);
    sign.update(new T.Vector3(), camera, true);
    assert.equal(gate.visible, false);
    sign.update(new T.Vector3(-3.73, 0, -3.73), camera, false);
    assert.equal(gate.visible, true);
    assert.ok(banner.material.opacity < 0.15);
    assert.equal(strip.material.opacity, 1);
    sign.update(new T.Vector3(18, 0, 18), camera, false);
    assert.equal(banner.material.opacity, 1);
    releaseVisual(gate);
  }
});

test("Only high detail wet starts warm a reflection before racing", () => {
  const presentation = new SeasonalPresentation(selection);
  let passes = 0;
  const world = { miniature: { low: false } };
  presentation.warmReflections(world);
  presentation.water = { update: () => passes++ };
  presentation.warmReflections(world);
  world.miniature.low = true;
  presentation.warmReflections(world);
  assert.equal(passes, 1);
});

test("Auto resists isolated stalls, steps down under load, then restores detail", async () => {
  const { FrameBudget } = await load("rally/miniature");
  const budget = new FrameBudget();
  let tier = 0;
  function frames(n, dt) {
    for (let i = 0; i < n; i++) tier = budget.sample(dt, tier);
  }
  frames(1, 0.11);
  frames(140, 1 / 60);
  assert.equal(tier, 0);
  frames(240, 1 / 40);
  assert.equal(tier, 1);
  frames(220, 1 / 40);
  assert.equal(tier, 2);
  frames(480, 1 / 60);
  assert.equal(tier, 2);
  frames(1140, 1 / 60);
  assert.equal(tier, 0);
});

test("Tyre ribbons persist, break at recovery, follow surface heights and have bounded storage", async () => {
  const { WheelTracks } = await load("rally-v2/tracks");
  const tracks = new WheelTracks(selection, (x, z) => z * 0.1);
  const geo = tracks.mesh.geometry;
  const car = new T.Vector3(0, 0, 0);
  for (let i = 0; i < 10; i++) tracks.update(car.set(0, i * 0.1, i), 0, 1);
  assert.equal(geo.drawRange.count, 108);
  assert.ok(Math.abs(geo.attributes.position.getY(71) - 0.929) < 0.001);
  tracks.disconnect();
  tracks.update(car.set(0, 0, 1), 0, 1);
  assert.equal(geo.drawRange.count, 108);
  for (let i = 2; i < 2900; i++) tracks.update(car.set(0, i * 0.1, i), 0, 2);
  assert.equal(geo.drawRange.count, geo.index.count);
  tracks.reset();
  assert.equal(geo.drawRange.count, 0);
  releaseVisual(tracks.mesh);
});

test("All four presets keep cars above the actual mesh and limit scenery work across 104 camera positions", async () => {
  const { Atmosphere } = await load("rally/atmosphere");
  const { RouteIndex } = await load("rally/route-index");
  const original = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = (_path, onLoad) => {
    onLoad();
    return new T.Texture({ width: 1024, height: 1024 });
  };
  try {
    for (const stage of ["forest", "desert", "mountain", "alpine"]) {
      const s = { ...selection, stage, track: stage === "desert" ? 2 : 1 };
      const points = stagePoints(s),
        layout = finishLayout(points),
        index = new RouteIndex(points);
      const atmosphere = Object.assign(Object.create(Atmosphere.prototype), {
        layout,
        reservedPath: layout.approach.getPoints(24),
      });
      let seed = 42;
      const random = () =>
          ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
        obstacles = [];
      for (let i = 0; i < 170; i++) {
        const x = (random() - 0.5) * 158,
          z = (random() - 0.5) * 148;
        if (index.nearest(x, z).distance < 9 || atmosphere.reserved(x, z))
          continue;
        obstacles.push({ x, z, radius: 1.5 });
        random();
        if (stage === "mountain") random();
      }
      const world = { points, atmosphere, selection: s, obstacles };
      const base = new T.Mesh(
        new T.BoxGeometry(),
        new T.MeshStandardMaterial(),
      );
      const height = terrain(world, base, stage);
      base.updateMatrixWorld();
      const presentation = Object.assign(new SeasonalPresentation(s), {
        height,
      });
      const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
      for (let i = 0; i < 32; i++) {
        const x = 77 * Math.cos(i * 2.7),
          z = 75 * Math.sin(i * 0.71);
        ray.ray.origin.set(x, 20, z);
        const sample = ray.intersectObject(base, false)[0].point.y;
        assert.ok(Math.abs(height(x, z) - sample) < 0.00001);
        assert.ok(presentation.groundAt(x, z) > sample);
      }
      const field = new Field(
        world,
        stage,
        (await parse(buffer)).scene,
        height,
        base,
      );
      for (const { canopy } of field.cells) {
        if (!canopy) continue;
        assert.equal(canopy.customDepthMaterial.map, canopy.material.map);
        const depth = { vertexShader: T.ShaderLib.depth.vertexShader };
        canopy.customDepthMaterial.onBeforeCompile(depth);
        assert.match(depth.vertexShader, /mod\(variation,4/);
      }
      if (stage !== "desert") assert.ok(field.bridges.length, stage + " creek");
      const camera = new T.OrthographicCamera(-49.6, 49.6, 31, -31, 0.1, 350);
      camera.zoom = 1.19;
      camera.updateProjectionMatrix();
      field.group.updateMatrixWorld();
      const f = new T.Frustum(),
        m = new T.Matrix4(),
        sphere = new T.Sphere();
      let total = 0,
        off = 0;
      for (let i = 0; i < 650; i += 25) {
        const p = points[i];
        camera.position.copy(p).add(new T.Vector3(28, 36, 28));
        camera.lookAt(p);
        field.update(p, false, 0.016, camera);
        f.setFromProjectionMatrix(
          m.multiplyMatrices(
            camera.projectionMatrix,
            camera.matrixWorldInverse,
          ),
        );
        for (const o of field.group.children) {
          if (!o.visible || !f.intersectsObject(o)) continue;
          const tri =
            (o.geometry.index?.count ?? o.geometry.attributes.position.count) /
            3;
          total += tri * (o.count ?? 1);
          if (!o.isInstancedMesh) continue;
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          for (let j = 0; j < o.count; j++) {
            o.getMatrixAt(j, m);
            sphere.copy(o.geometry.boundingSphere).applyMatrix4(m);
            if (!f.intersectsSphere(sphere)) off += tri;
          }
        }
      }
      console.log(
        stage,
        Math.round(total / 26),
        "average submitted prop triangles,",
        Math.round(off / 26),
        "offscreen",
      );
      assert.ok(total / 26 < 200000, stage);
      assert.ok(off / 26 < 90000, stage);
      releaseVisual(field.group);
      releaseVisual(base);
    }
  } finally {
    T.TextureLoader.prototype.load = original;
  }
});
