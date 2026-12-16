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
const { Field } = await load("rally-v2/landscape");
const { terrain, isScenic } = await load("rally-v2/terrain");
const { surface, SeasonalSound } = await load("rally-v2/sound");
const { SeasonalPresentation, Gantry } = await load("rally-v2/presentation");
const { StageProgress } = await load("rally-v2/stage-progress");
const { RaceFlow } = await load("rally-v2/race-flow");
const { CodriverSession } = await load("rally-v2/codriver-session");
const { AudioSession } = await load("rally-v2/audio-session");
const { ReplayPlayback } = await load("rally-v2/replay-playback");
function bindPlayback(world, resetDust = () => {}, invalidateStats = () => {}) {
  world.playback = new ReplayPlayback(world, world.presentation, () => 0, (_x, _z, y) => y, resetDust, invalidateStats);
  world.codriver = new CodriverSession(world);
  world.flow = new RaceFlow(world, world);
}

const { RallyWorld } = await load("rally-v2/world");
const { replayKey } = await load("rally-core/replay");
const { stagePoints, stages, boardKey } = await load("rally-core/stages");
const { releaseVisual } = await load("rally-core/visual-resources");
const { soundMix } = await load("rally-v2/audio");
const { WheelWake } = await load("rally-v2/wake");
const { finishLayout } = await load("rally-v2/atmosphere");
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
      progress: new StageProgress({}),
      best: null,
      vehicle: new T.Group(),
      velocity: new T.Vector3(),
      angle: 0,
      arrivalFrom: new T.Vector3(),
      callbacks: { finish() {}, best() {}, mode() {} },
      haptics: { stop() {} },
      keys: new Set(),
    });
    w.session = new AudioSession(w, w.presentation.sound);
    w.time = 0;
    bindPlayback(w);
    w.flow.recording.sample(w, 0, false, 0, 0);
    w.time = 65;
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
  world.miniature.mobile = true;
  wake.update(world, 1 / 60, 0, true);
  assert.equal(wake.mesh.count, 24);
  world.miniature.lean = true;
  wake.update(world, 1 / 60, 0, true);
  assert.equal(wake.mesh.count, 16);
  world.miniature.mobile = false;
  assert.equal(wake.mesh.geometry.drawRange.count, 18);
  world.miniature.low = false;
  wake.update(world, 1 / 60, 0, false);
  assert.equal(
    wake.mesh.geometry.drawRange.count,
    wake.mesh.geometry.index.count,
  );
  assert.ok(
    wake.mesh.instanceMatrix.array.slice(36 * 16).every((n) => n === 0),
  );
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
  audio.musicLevel = node();
  audio.started = true;
  audio.mix(soundMix(d, "race", 0), d, "race", 0, false);
  const music = audio.musicLevel.gain.value;
  assert.ok(music > 0);
  audio.wet = true;
  audio.mix(soundMix(d, "race", 0), d, "race", 0, false);
  assert.ok(audio.musicLevel.gain.value < music);
  audio.wet = false;
  audio.slip = 1;
  audio.mix(soundMix(d, "race", 0), d, "race", 0, false);
  assert.ok(audio.musicLevel.gain.value < music);
  audio.slip = 0;
  audio.mix(soundMix(d, "race", 0), d, "race", 0, false);
  assert.equal(audio.musicLevel.gain.value, music);
  audio.mix(soundMix(d, "race", 0), d, "race", 0, true);
  assert.ok(audio.engine.gain.value < volume * 0.55);
  assert.ok(audio.musicLevel.gain.value < music * 0.4);
  audio.setMusic(false);
  audio.mix(soundMix(d, "race", 0), d, "race", 0, false);
  assert.equal(audio.musicLevel.gain.value, 0);
  assert.equal(sources.length, 8);
  audio.silence();
  audio.dispose();
  assert.ok(sources.every((s) => s.stopped));
});

test("V2 prepares only the isometric view and never warms a rival pool", async () => {
  const world = Object.create(RallyWorld.prototype);
  const compiled = [];
  let warmed = 0;
  let ghosts = 0,
    sounds = 0;
  Object.assign(world, {
    presentation: new SeasonalPresentation(selection),
    selection,
    selected: 0,
    callbacks: {},
    scene: new T.Scene(),
    camera: new T.OrthographicCamera(),

    checkpointEffects: {
      warm() {
        warmed++;
      },
    },
    renderer: {
      async compileAsync(_, camera) {
        compiled.push(camera);
      },
      render() {},
    },
    ghosts: {
      source: "personal",
      async prepare() {
        ghosts++;
      },
    },
    async ensureAudio() {
      sounds++;
    },
  });
  const { RacePreparation } = await load("rally-v2/race-preparation");
  world.stage = { mounted: true };
  world.vehicles = { pending: Promise.resolve() };
  world.preparation = new RacePreparation(world, world.presentation, world.ghosts, {});
  assert.equal(world.toggleCamera, undefined);
  assert.equal(world.rivals, undefined);
  assert.equal(world.driverCamera, undefined);
  assert.ok(await world.prepareRace());
  assert.ok(await world.prepareRace());
  assert.deepEqual(compiled, [world.camera]);
  assert.equal(warmed, 1);
  assert.equal(ghosts, 1);
  assert.equal(sounds, 1);
});

test("Sponsor bridges stay solid above the car while timing gates clear the sightline", () => {
  const camera = new T.OrthographicCamera();
  camera.position.set(28, 36, 28);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  for (const sponsor of [true,false]) for (const angle of [0, 1.44, Math.PI]) {
    const gate = new T.Group();
    gate.name = sponsor ? "sponsor-gantry" : "start-gantry";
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
    assert.equal(banner.material.depthWrite,sponsor);
    assert.equal(banner.material.transparent,!sponsor);
    if(sponsor)assert.equal(banner.material.opacity,1);else assert.ok(banner.material.opacity < 0.15);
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
  presentation.warmEffects(world);
  presentation.environment.water = {
    update: (_dt, _waves, _renderer, _scene, camera) => {
      passes++;
      for (const x of [-85, 85])
        for (const z of [-80, 80]) {
          const screen = new T.Vector3(x, 0, z).project(camera);
          assert.ok(
            Math.abs(screen.x) < 1 &&
              Math.abs(screen.y) < 1 &&
              Math.abs(screen.z) < 1,
          );
        }
    },
  };
  presentation.warmEffects(world);
  world.miniature.low = true;
  presentation.warmEffects(world);
  assert.equal(passes, 1);
});

test("Touch detection survives rotation and a connected pointer without penalising desktop windows", async () => {
  const { mobileDevice, renderRatio, pixelCaps } =
    await load("rally-v2/mobile");
  assert.ok(mobileDevice(false, 5, "iPhone CriOS Mobile", 402));
  assert.ok(mobileDevice(false, 5, "Macintosh Safari", 1024));
  assert.ok(mobileDevice(true, 0, "", 720));
  assert.ok(!mobileDevice(false, 0, "Macintosh Safari", 390));
  assert.ok(!mobileDevice(false, 5, "Windows", 1080));
  for (const [width, height] of [
    [402, 874],
    [874, 402],
    [1366, 1024],
  ]) {
    for (const [tier, max] of pixelCaps.entries()) {
      const ratio = renderRatio(width, height, tier, 3);
      assert.ok(ratio <= 2 && ratio > 0);
      assert.ok(Math.floor(width * ratio) * Math.floor(height * ratio) <= max);
    }
  }
});

test("Auto ignores isolated pauses, limits repeated stalls and restores detail after sustained headroom", async () => {
  const { MobileBudget } = await load("rally-v2/mobile");
  const { MiniatureRenderer } = await load("rally-v2/miniature");
  const budget = new MobileBudget();
  assert.equal(budget.sample(1.8, 1), 1);
  assert.deepEqual(
    [0.08, 0.08, 0.08].map((dt) => budget.sample(dt, 1)),
    [1, 1, 3],
  );
  const buffers = [];
  const camera = new T.Camera();
  const renderer = {
    setDrawingBufferSize: (w, h, r) => buffers.push([w, h, r]),
    render() {},
  };
  const mini = new MiniatureRenderer(
    renderer,
    new T.Scene(),
    camera,
    true,
  );
  mini.resize(874, 402);
  mini.resize(874, 402);
  mini.setGarage(false);
  const initial = buffers.length;
  for (let i = 0; i < 72; i++) mini.render(camera, 1 / 40, true);
  assert.ok(mini.lean);
  mini.set("auto");
  for (let i = 0; i < 1000; i++) mini.render(camera, 1 / 60, true);
  assert.ok(!mini.lean);
  assert.ok(buffers.length > initial + 1);
  mini.set("high");
  assert.ok(!mini.low && !mini.lean);
  assert.ok(buffers.at(-1)[2] > 1);
  mini.set("low");
  assert.ok(mini.lean);
});

test("Auto resists isolated stalls, steps down under load, then restores detail", async () => {
  const { MobileBudget } = await load("rally-v2/mobile");
  const budget = new MobileBudget();
  let tier = 0;
  function frames(n, dt) {
    for (let i = 0; i < n; i++) tier = budget.sample(dt, tier);
  }
  frames(1, 0.11);
  frames(140, 1 / 60);
  assert.equal(tier, 0);
  frames(12, 1 / 40);
  assert.equal(tier, 1);
  frames(12, 1 / 40);
  assert.equal(tier, 2);
  frames(480, 1 / 60);
  assert.equal(tier, 2);
  frames(1600, 1 / 60);
  assert.equal(tier, 0);
});

test("Tyre ribbons follow the car, break at recovery, follow surface heights and have bounded storage", async () => {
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

test("All four presets limit scenery work across 104 desktop camera positions", () =>
  checkScenery(false));
test("All four presets limit scenery work across 104 mobile camera positions", () =>
  checkScenery(true));

test("Mobile race view shows 6–7% more road in both orientations", async () => {
  const { raceZoom } = await load("rally-v2/mobile");
  for (const aspect of [393 / 852, 852 / 393, 1024 / 768]) {
    for (const reveal of [0, 0.5, 1]) {
      const desktop = raceZoom(false, reveal);
      assert.equal(desktop, 1.19 - 0.2 * reveal);
      const width = 62 * aspect / raceZoom(true, reveal);
      const gain = width / (62 * aspect / desktop);
      assert.ok(gain > 1.06 && gain < 1.07);
    }
  }
});

async function checkScenery(mobile) {
  const { raceZoom } = await load("rally-v2/mobile");
  const { Atmosphere } = await load("rally-v2/atmosphere");
  const { Supporters } = await load("rally-v2/supporters");
  const { RouteIndex } = await load("rally-core/route-index");
  const original = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = (_path, onLoad) => {
    onLoad();
    return new T.Texture({ width: 1024, height: 1024 });
  };
  try {
    for (const stage of ["forest", "desert", "mountain", "alpine"]) {
      const s = { ...selection, stage, track: stage === "desert" ? 2 : 1 };
      const points = stagePoints(s),
        index = new RouteIndex(points);
      const fans = new Supporters();
      const atmosphere = new Atmosphere(points, s, mobile, fans);
      assert.equal(fans.people.length, 72);
      assert.equal(atmosphere.people, undefined);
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
      const world = {
        points,
        atmosphere,
        selection: s,
        obstacles,
        miniature: { mobile },
      };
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
      camera.zoom = raceZoom(mobile);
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
        field.update(p, mobile, 0.016, camera);
        if (mobile && i === 0) {
          const batches = field.cells.filter(
            (cell) => cell.scatter && cell.mesh.count,
          );
          assert.ok(batches.length);
          for (const { mesh, scatter, detail } of batches) {
            const versions = [
              mesh.instanceMatrix.version,
              mesh.instanceColor.version,
            ];
            scatter.select(field.visibility.projection, detail ? 5 : 1);
            assert.deepEqual(
              [mesh.instanceMatrix.version, mesh.instanceColor.version],
              versions,
            );
          }
        }
        fans.update(camera, i * 0.016);
        assert.ok(
          fans.people.length > 72 &&
            fans.people.length <= fans.mesh.instanceMatrix.count,
        );
        assert.ok(fans.mesh.count < fans.people.length);
        f.setFromProjectionMatrix(
          m.multiplyMatrices(
            camera.projectionMatrix,
            camera.matrixWorldInverse,
          ),
        );
        for (const o of [...field.group.children, fans.mesh]) {
          if (!o.visible || (o.frustumCulled && !f.intersectsObject(o)))
            continue;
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
      assert.ok(total / 26 < (mobile ? 85000 : 200000), stage);
      assert.ok(off / 26 < (mobile ? 15000 : 90000), stage);
      releaseVisual(atmosphere.group);
      releaseVisual(field.group);
      releaseVisual(base);
    }
  } finally {
    T.TextureLoader.prototype.load = original;
  }
}

test("Racing wear cuts the apex, widens on entry and exit, and fades into the ground", async () => {
  const { roadPixels, racingLine } = await load("rally-v2/road");
  const bend = [];
  for (let i = -35; i < 0; i++) bend.push(new T.Vector3(0, 0, i));
  for (let i = 0; i <= 16; i++) {
    const a = (i * Math.PI) / 32;
    bend.push(new T.Vector3(10 * (1 - Math.cos(a)), 0, 10 * Math.sin(a)));
  }
  for (let i = 1; i <= 35; i++) bend.push(new T.Vector3(10 + i, 0, 10));
  const line = racingLine(bend);
  assert.ok(line[43] > 1);
  assert.ok(Math.min(...line.slice(0, 35)) < -0.4);
  assert.ok(Math.min(...line.slice(52)) < -0.4);
  const straight = Array.from(
    { length: 100 },
    (_, i) => new T.Vector3(0, 0, i - 50),
  );
  assert.ok(racingLine(straight).every((v) => !v));
  const { pixels } = roadPixels(straight, "forest", false, 512);
  const alpha = (x) =>
    pixels[(256 * 512 + Math.round(256 + (x * 512) / 170)) * 4 + 3];
  assert.equal(alpha(0), 255);
  assert.ok(alpha(7.6) > 0 && alpha(7.6) < 255);
  assert.equal(alpha(11), 0);
  for (const stage of ["forest", "mountain", "desert", "alpine"]) {
    for (const track of [1, 2, 3]) {
      const points = stagePoints({ ...selection, stage, track });
      const forward = roadPixels(points, stage, false, 128).guide;
      const reverse = roadPixels(
        points.slice().reverse(),
        stage,
        false,
        128,
      ).guide.reverse();
      for (const [i, p] of forward.entries()) {
        assert.ok(p.distanceTo(points[i]) <= 2.921);
        assert.ok(p.distanceTo(reverse[i]) < 0.001);
      }
    }
  }
});

test("Wheel spray follows the material, responds to braking and stops uploading while coasting", () => {
  const w = {
    selection: { ...selection, stage: "desert", weather: "clear" },
    velocity: new T.Vector3(0, 0, 22),
    vehicle: new T.Group(),
    mode: "race",
    selected: 0,
    miniature: { low: false },
    angle: 0,
  };
  const wake = new WheelWake(w);
  const { instanceMatrix, material } = wake.mesh;
  const dt = 1 / 60;
  wake.update(w, dt, 1, false);
  const data = instanceMatrix.array,
    lights = material.uniforms.lamps.value;
  assert.ok(data[0] < 0 && data[16] > 0 && data[2] < 0 && data[18] < 0);
  assert.ok(data[12] > data[14], "warm dust");
  const first = data.slice(0, 16);
  for (let i = 0; i < 8; i++) wake.update(w, dt, 2, true, true);
  assert.ok(material.uniforms.lamps.value > lights);
  assert.deepEqual(data.slice(0, 16), first);
  assert.ok(data[32 + 14] > data[32 + 12], "cool spray");
  const version = instanceMatrix.version;
  wake.update(w, dt, 0, false, false, false, true);
  assert.equal(instanceMatrix.version, version);
  w.velocity.setScalar(0);
  for (let i = 0; i < 210; i++) wake.update(w, dt, 0, false);
  assert.equal(instanceMatrix.version, version);
  assert.ok(!wake.mesh.visible);
  wake.reset();
  assert.ok(data.every((v) => v === 0));
  let disposed = 0;
  material.uniforms.turbulence.value.addEventListener(
    "dispose",
    () => disposed++,
  );
  releaseVisual(wake.mesh);
  assert.equal(disposed, 1);
});

test("Dry tarmac stays clear until a slide or shoulder contact, and water splashes sleep between puddles", async () => {
  const { SurfaceEffects } = await load("rally-core/surface-effects");
  const fx = new SurfaceEffects(selection, stagePoints(selection), false);
  const p = new T.Vector3(100, 0, 100);
  const buffer = fx.splashes.instanceMatrix;
  const start = buffer.version;
  fx.update(0.03, p, 0, 19, true);
  assert.equal(buffer.version, start);
  const pool = fx.puddles[0];
  fx.update(0.03, p.set(pool.x, 0, pool.z), 0, 19, true);
  assert.ok(fx.splashes.visible);
  p.set(100, 0, 100);
  for (let i = 0; i < 60; i++) fx.update(0.02, p, 0, 19, true);
  assert.ok(!fx.splashes.visible);
  const end = buffer.version;
  fx.update(0.02, p, 0, 19, true);
  assert.equal(buffer.version, end);
  releaseVisual(fx.group);
  const w = {
    selection: { ...selection, stage: "mountain", weather: "clear" },
    velocity: new T.Vector3(0, 0, 20),
    vehicle: new T.Group(),
    mode: "race",
    miniature: { low: false },
    angle: 0,
  };
  const wake = new WheelWake(w);
  wake.update(w, 0.02, 0, false);
  assert.ok(!wake.mesh.visible);
  wake.update(w, 0.02, 0, false, false, true);
  assert.ok(wake.mesh.visible);
  wake.reset();
  wake.update(w, 0.02, 4, false);
  assert.ok(wake.mesh.visible);
  releaseVisual(wake.mesh);
});

test("The wet stage clips the mirror to visible water and restores the main render state", async () => {
  const { TrialWater } = await load("rally-core/clay-trial-water");
  const pools = [
    { x: 6, z: 0, level: 0.078, rx: 4, rz: 5.2 },
    { x: -120, z: 80, level: 0.078, rx: 4, rz: 5.2 },
  ];
  const camera = new T.OrthographicCamera(-44, 44, 31, -31, 0.1, 350);
  camera.position.set(28, 36, 28);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const scene = new T.Scene(),
    object = new T.Group();
  const water = new TrialWater(pools, true);
  const clip = [],
    target = null;
  let active = target,
    calls = 0;
  const renderer = {
    shadowMap: { autoUpdate: true },
    clippingPlanes: clip,
    getRenderTarget: () => active,
    setRenderTarget: (t) => (active = t),
    clear() {},
    render(_, mirror) {
      calls++;
      assert.equal(active.width, 256);
      assert.equal(object.visible, false);
      assert.ok(mirror.right - mirror.left < 14);
      for (const p of [
        new T.Vector3(6, 0.078, 5.2),
        new T.Vector3(2, 0.078, 0),
        new T.Vector3(10, 0.078, 0),
      ]) {
        p.project(mirror);
        assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1);
      }
    },
  };
  for (let i = 0; i < 3; i++)
    water.update(1 / 60, [], renderer, scene, camera, [object]);
  assert.equal(calls, 1);
  assert.equal(active, target);
  assert.equal(renderer.clippingPlanes, clip);
  assert.ok(
    renderer.shadowMap.autoUpdate && object.visible && water.group.visible,
  );
  assert.equal(camera.right, 44);
  water.dispose();
});

test("V2 deadlines follow the actual display phase without 8/25 ms judder", async () => {
  const { pacedFrame } = await load("rally-core/frame-pacing");
  for (const hz of [59.94, 60, 90, 119.88, 120, 144]) {
    for (const phase of [0, 6.32, 11, 14.4]) {
      let previous = 0,
        last = 0,
        count = 0;
      for (let i = 1; i <= hz * 20; i++) {
        const now = 1000 + phase + (i * 1000) / hz + Math.sin(i) * 0.4;
        const next = pacedFrame(now, previous, 1000 / 60, true);
        if (next === null) continue;
        if (last)
          assert.ok(
            now - last < (hz === 90 || hz === 144 ? 23 : 18),
            hz + " Hz at " + phase,
          );
        last = now;
        previous = next;
        count++;
      }
      assert.ok(count >= 1197 && count <= 1201);
      assert.equal(
        pacedFrame(last + 1000, previous, 1000 / 60, true),
        last + 1000,
      );
    }
  }
});

for (const edition of ["classic", "v2"])
  test(`All eight ${edition} cars roll in vehicle space at 30, 60 and 120 Hz`, async () => {
    for (let i = 0; i < 8; i++) {
      const { scene } = await parse(
        await readFile(
          (edition === "classic"
            ? "public/rally/v4/car-"
            : "public/rally-v2/cars/") +
            i +
            ".glb",
        ),
      );
      scene.traverse(
        (o) =>
          (o.name = o.name.replace(
            /^(wheel_(front|rear)_(left|right))[_.]?\d+$/,
            "$1",
          )),
      );
      scene.rotation.y = 0.82;
      const v = new SeasonalPresentation(selection);
      assert.ok(v.finishCar(scene));
      const gear = v.car.gear;
      const world = {
        vehicle: scene,
        angle: 0,
        velocity: new T.Vector3(),
        selection,
        atmosphere: { reduced: false },
        mode: "race",
      };
      const { wheels, body } = gear;
      assert.equal(wheels.length, 4);
      if (edition === "v2") {
        world.mode = "garage";
        gear.update(world, 1 / 30, 0, false, false, false);
        const face = scene.getObjectByName("rolling-rim");
        assert.ok(face.isInstancedMesh);
        assert.equal(face.count, 4);
        assert.equal(face.visible, false);
        for (const w of wheels) {
          assert.ok(
            w.spin.children.some(
              (c) => c.name.startsWith("wheel_insert") && c.visible,
            ),
          );
          assert.ok(w.pivot.quaternion.equals(w.base), "parked wheels stay straight");
        }
        world.mode = "race";
        world.velocity.z = 5;
        gear.update(world, 1 / 60, 1, false, false, false);
        assert.ok(face.visible);
        for (const [index, w] of wheels.entries()) {
          assert.ok(
            !w.spin.children.some(
              (c) => c.name.startsWith("wheel_insert") && c.visible,
            ),
          );
          const sample = () => {
            scene.updateMatrixWorld(true);
            const matrix = new T.Matrix4();
            face.getMatrixAt(index, matrix);
            const side = Math.sign(w.pivot.position.x);
            const expected = w.spin.matrixWorld.clone()
              .multiply(new T.Matrix4().makeTranslation(side * 0.126, 0, 0))
              .multiply(new T.Matrix4().makeRotationY(side * Math.PI / 2));
            matrix.premultiply(face.matrixWorld);
            assert.ok(matrix.elements.every((n, i) => Math.abs(n - expected.elements[i]) < 1e-5));
            assert.ok(Math.abs(face.geometry.attributes.rimBlur.getX(index) - w.blur.value) < 1e-5);
            return new T.Vector3(0, 0.3, 0).applyMatrix4(matrix)
              .applyMatrix4(w.pivot.matrixWorld.clone().invert());
          };
          const old = sample();
          gear.update(world, 1 / 60, 1, false, false, false);
          assert.ok(sample().distanceTo(old) > 0.05);
        }
        const [left, right] = wheels.filter((w) => w.front);
        assert.notEqual(left.pivot.rotation.y, right.pivot.rotation.y);
        world.ghostCar = scene.clone(true);
        world.velocity.set(0, 0, 0);
        gear.update(world, 1 / 60, 0, false, false, false);
        const ghost = world.ghostCar.getObjectByName("rolling-assembly");
        const start = ghost.rotation.x;
        const player = wheels[0].spin.rotation.x;
        world.ghostCar.position.z += 0.19;
        gear.update(world, 1 / 60, 0, false, false, false);
        assert.notEqual(ghost.rotation.x, start);
        assert.equal(wheels[0].spin.rotation.x, player);
        assert.equal(world.ghostCar.getObjectByName("rolling-rim").visible, false);
        world.ghostCar = null;
        world.mode = "finished";
        world.replayEnabled = true;
        world.resultReplay = {};
        gear.update(world, 1 / 60, 0, false, false, false);
        const phase = left.spin.rotation.x;
        scene.position.z += 0.21;
        gear.update(world, 1 / 60, 0, false, false, false);
        assert.notEqual(phase, left.spin.rotation.x);
        world.mode = "race";
        gear.update(world, 1 / 60, 0, false, false, false);
      }
      for (const hz of [30, 60, 120]) {
        v.recover();
        for (const w of wheels) w.spin.rotation.x = 0;
        const circumference = wheels[0].radius * 2 * Math.PI;
        world.velocity.set(0, 0, circumference);
        const tick = (steer = 0, lock = false) =>
          gear.update(world, 1 / hz, steer, lock, false, false);
        for (let k = 0; k < hz; k++) {
          tick();
          for (const w of wheels) {
            const expected = ((k + 1) * 2 * Math.PI) / hz;
            const actual = w.sign * w.spin.rotation.x;
            assert.ok(
              Math.abs(Math.cos(expected) - Math.cos(actual)) < 0.00001,
            );
            assert.ok(
              Math.abs(Math.sin(expected) - Math.sin(actual)) < 0.00001,
            );
          }
        }
        world.velocity.z = -circumference;
        tick();
        for (const w of wheels)
          assert.ok(Math.sin(w.sign * w.spin.rotation.x) < 0);
        const locked = wheels.filter((w) => !w.front);
        const phase = locked.map((w) => w.spin.rotation.x);
        world.velocity.z = 22;
        tick(1, true);
        assert.deepEqual(
          locked.map((w) => w.spin.rotation.x),
          phase,
        );
        assert.ok(
          wheels.filter((w) => w.front).every((w) => w.blur.value > 0.95),
        );
        world.velocity.x = -2;
        world.velocity.z = 16;
        tick(1);
        assert.ok(body.rotation.z < 0 && body.rotation.x > 0);
        assert.ok(Math.abs(body.rotation.z) < 0.1);
        const roll = body.rotation.z;
        gear.update(world, 0, 0, false, false, false);
        assert.equal(body.rotation.z, roll);
        v.recover();
        assert.equal(body.rotation.z, 0);
        for (const w of wheels) assert.equal(w.pivot.position.y, w.rest);
        assert.equal(scene.rotation.y, 0.82);
      }
      releaseVisual(scene);
    }
  });

test("Each rear tyre samples its own soil, standing water and asphalt edge", () => {
  const w = {
    vehicle: new T.Group(),
    selection,
    angle: 0,
    selected: 0,
    mode: "race",
    velocity: new T.Vector3(0, 0, 18),
    miniature: { low: false },
    nearest: (x) => ({ distance: x > 0 ? 8.5 : 2 }),
  };
  const wake = new WheelWake(w, [
    { x: -1, z: -1.63, angle: 0, rx: 0.5, rz: 0.6 },
  ]);
  wake.update(w, 1 / 60, 1, false);
  const a = wake.mesh.instanceMatrix.array;
  assert.ok(a[14] > a[12], "blue standing water");
  assert.ok(a[28] > a[30], "brown forest shoulder");
  releaseVisual(wake.mesh);
  w.selection = { ...selection, stage: "mountain", weather: "clear" };
  const road = new WheelWake(w, []);
  road.update(w, 1 / 60, 0, false);
  const b = road.mesh.instanceMatrix.array;
  assert.ok(b[0] > 0 && b[7] > 0);
  assert.equal(b[23], 0, "only the tyre on the shoulder throws dirt");
  releaseVisual(road.mesh);
});

test("Flat-road shortcut agrees with the rendered mesh including shoulders and crests", async () => {
  const { roadRelief } = await load("rally-core/road-relief");
  const { selectRamps } = await load("rally-core/jumps");
  const { StageSession } = await load("rally-v2/stage-session");
  let probes = 0,
    skipped = 0;
  for (const stage of ["forest", "mountain", "alpine", "desert"]) {
    for (const reverse of [false, true]) {
      const s = {
        ...selection,
        stage,
        reverse,
        track: stage === "desert" ? 2 : 1,
      };
      const points = stagePoints(s),
        ramps = selectRamps(points, s);
      const { road, earth, bounds } = roadRelief(points, ramps);
      const surface = new T.Mesh(road, new T.MeshStandardMaterial());
      surface.rotation.x = -Math.PI / 2;
      surface.position.y = 0.04;
      surface.updateMatrixWorld(true);
      const world = new StageSession({ selection: s });
      const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
      Object.assign(world, { roadSurface: surface, surfaceRay: ray });
      for (let j = 0; j < points.length; j += 3)
        for (const shift of [-7, 0, 7]) {
          const x = points[j].x + shift,
            z = points[j].z - shift * 0.3;
          world.rampBounds = undefined;
          const baseline = world.playbackHeight(x, z, 0);
          world.rampBounds = bounds;
          ray.ray.origin.y = -1;
          assert.ok(Math.abs(baseline - world.playbackHeight(x, z, 0)) < 1e-6);
          if (ray.ray.origin.y === -1) skipped++;
          probes++;
        }
      releaseVisual(surface);
      earth.dispose();
    }
  }
  assert.ok(skipped > probes * 0.5);
  console.log("Flat-road rays avoided", skipped, "of", probes);
});

test("The verge eases in and an Impreza can pull away and turn even at a dead stop", async () => {
  const { pace, vergeDrag, steeringAuthority, deflect, edgeTurn } =
    await load("rally-v2/driving");
  assert.equal(vergeDrag(7.6, false), 0.12);
  assert.ok(vergeDrag(7.7, false) < 0.13);
  assert.ok(vergeDrag(7, false) < vergeDrag(10, false));
  assert.ok(vergeDrag(20, true) > vergeDrag(20, false));
  assert.ok(steeringAuthority(0, 0, 0, true) > 0.65);
  assert.ok(steeringAuthority(0, 0, 1, true) < 0);
  assert.equal(steeringAuthority(0, 0, 0, false), 0);
  for (const hz of [30, 60, 120]) {
    let v = 0;
    for (let i = 0; i < hz * 5; i++)
      v = (v + (15 * pace) / hz) * Math.exp(-vergeDrag(12, false) / hz);
    const fractionOfTopSpeed = v / (25 * pace);
    assert.ok(fractionOfTopSpeed > 0.75 && fractionOfTopSpeed < 0.8);
    let angle = -Math.PI / 2;
    for (let i = 0; i < hz; i++) angle += edgeTurn(angle, 1, 0, 1 / hz);
    assert.ok(Math.sin(angle) >= 0);
  }
  const v = new T.Vector3(-10, 0, 14);
  assert.equal(deflect(v, 1, 0), 10);
  assert.equal(v.z, 14);
  assert.ok(v.x > 0);
  assert.equal(deflect(v, 1, 0), 0);
});

test("Full-speed V2 recordings stay inside leaderboard movement limits even at the frame cap", async () => {
  const { RunRecording } = await load("rally-v2/run-recording");
  const { pace } = await load("rally-v2/driving");
  // Samples are due every 250 ms, with at most one 40 ms simulation step of overshoot.
  for (const hz of [25, 30, 60, 120]) {
    const recording = new RunRecording();
    const car = { vehicle: new T.Group(), velocity: new T.Vector3(0, 0, 25 * pace), angle: 0, time: 0 };
    for (let frame = 0; frame <= hz * 3; frame++) {
      car.time = frame / hz;
      car.vehicle.position.copy(car.velocity).multiplyScalar(car.time);
      recording.sample(car, 0, false, 1, 0);
    }
    assert.ok(recording.trace.length >= 11);
    for (let i = 1; i < recording.trace.length; i++) {
      const [t, , z] = recording.trace[i];
      const [last, , start] = recording.trace[i - 1];
      assert.ok(z - start <= 27 * (t - last) + 1.2);
    }
  }
});

test("Power slides keep low speed grip and recover on counteracting lateral slip", async () => {
  const { cornerGrip, frontBite } = await load("rally-v2/driving");
  const grip = (speed, lateral, steer, brake = 0) =>
    cornerGrip(1, speed, lateral, steer, 1, brake);
  assert.equal(grip(5, 0, 1), 1);
  assert.equal(grip(20, 0, 0), 1);
  assert.ok(grip(20, 0, 1) < 0.65);
  assert.ok(grip(20, 0, -1, 1) < grip(20, 0, -1));
  assert.ok(grip(20, 16, 1) > grip(20, 0, 1));
  assert.equal(grip(20, 21, 1), 1);
  assert.equal(grip(20, -8, 1), 1);
  assert.equal(grip(20, 8, -1), 1);
  for (const side of [-1, 1]) {
    assert.ok(grip(12, 4 * side, side) < 0.1);
    const bite = frontBite(20, 6 * side, side, 1);
    assert.ok(bite < frontBite(20, 6 * side, -side, 1) * 0.6);
    assert.ok(bite < frontBite(20, 20 * side, side, 1));
    assert.equal(cornerGrip(1, 20, 6 * side, side, 0, 0), 1);
  }
});

test("Slide recovery carries momentum without generating speed", async () => {
  const { carrySlide } = await load("rally-v2/driving");
  for (const sign of [-1, 1]) {
    const v = new T.Vector3(sign * 8, 0, 15);
    const direction = v.clone().normalize();
    carrySlide(v, 21, 0);
    assert.equal(v.length(), 17);
    carrySlide(v, 21, 1);
    assert.ok(v.length() > 17 && v.length() < 21);
    assert.ok(direction.distanceTo(v.clone().normalize()) < 1e-6);
  }
});

test("Full pace at race sampling intervals passes server verification", async () => {
  const { validateRun } = await import(await moduleUrl(resolve("lib/rally/validation.ts")));
  const { pace } = await load("rally-v2/driving");
  for (const { id } of stages.filter(s => isScenic(s.id))) {
    const course = { ...selection, stage: id, weather: "clear" };
    const points = stagePoints(course);
    const trace = [];
    const sample = p => trace.push([trace.length / 4, p.x, p.z]);
    for (let i = 0; i < 32; i++) sample(points[0]);
    const step = 25 * pace / 4;
    let left = step;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], distance = a.distanceTo(b);
      while (left <= distance) {
        sample(a.clone().lerp(b, left / distance));
        left += step;
      }
      left -= distance;
    }
    sample(points.at(-1));
    const time = trace.at(-1)[0];
    assert.ok(validateRun(course, time, trace, time), id);
  }
});

test("Replay gates change only at their crossing and rewind on loop", async () => {
  const { CheckpointEffects } = await load("rally-core/checkpoint-effects");
  const fx = new CheckpointEffects(true, true);
  const gates = [new T.Mesh(), new T.Mesh()];
  gates.forEach((mesh, i) => fx.register(i, mesh));
  const before = gates.map(g => g.material);
  fx.emit([{ checkpoint: 1, time: 1, outcome: "accepted" },
    { checkpoint: 2, time: 3, outcome: "missed" }]);
  const after = gates.map(g => g.material);
  for (const time of [0, 1, 3, 0, 2, 4]) {
    fx.seek(time);
    gates.forEach((gate, i) => assert.equal(gate.material, (time >= 1 + i * 2 ? after : before)[i]));
  }
  fx.reset();
  fx.seek(5);
  assert.equal(gates[0].material, before[0]);
  fx.dispose();
});

test("Automatic leaderboard saves skip practice, retry failure and deduplicate finishes", async t => {
  const { recordTime } = await load("rally-v2/score");
  let count = 0;
  t.mock.method(globalThis, "fetch", async () => Response.json({ saved: ++count > 1 }));
  const run = { trace: [[0, 0, 0]], eligible: true, run: Promise.resolve("token") };
  assert.equal(await recordTime({ ...run, eligible: false }, "Driver"), false);
  assert.equal(count, 0);
  assert.equal(await recordTime(run, "Driver"), false);
  const saved = recordTime(run, "Driver");
  assert.equal(saved, recordTime(run, "Driver"));
  assert.equal(await saved, true);
  assert.equal(await recordTime(run, "Driver"), true);
  assert.equal(count, 2);
});

test("Water spray follows wheel contact, speed and pause with a single fixed batch", async () => {
  const { Shallows } = await load("rally-v2/water");
  const face = new T.Mesh(new T.CircleGeometry(1));
  const pool = [{ x: 0, z: 0, rx: 4, rz: 5.2, angle: 0 }];
  const water = new Shallows([face], false);
  const v = new T.Vector3(),
    car = new T.Vector3();
  const step = (speed, dt = 1 / 60) =>
    water.update(dt, false, pool, car, 0, speed, v.set(0, 0, speed));
  step(0);
  assert.equal(water.sheets.visible, false);
  step(4);
  assert.ok(water.sheets.visible);
  const m = water.sheets.instanceMatrix;
  const slow = m.array[5];
  const clock = water.uniforms.clock.value;
  step(20, 0);
  assert.equal(water.uniforms.clock.value, clock);
  water.reset();
  step(23);
  assert.ok(
    Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => m.array[i * 16 + 5])) >
      2 * slow,
  );
  assert.ok(water.waves.some((w) => w.w > 0.9));
  car.x = 4.1;
  water.reset();
  step(14);
  const live = Array.from({ length: 64 }, (_, i) => i * 16).filter(
    (i) => m.array[i + 3] >= 0,
  );
  assert.equal(live.length, 2);
  assert.ok(live.every((i) => m.array[i] < 4 && m.array[i + 4] < 0));
  car.x = 50;
  const version = m.version;
  for (let i = 0; i < 90; i++) step(15);
  assert.equal(water.sheets.visible, false);
  assert.equal(m.version, version);
  water.dispose();
  releaseVisual(water.sheets);
  releaseVisual(face);
});

test("Start preflight draws hidden buffers and restores the scissor, car effects and shadows", () => {
  const presentation = new SeasonalPresentation(selection);
  const wake = new T.Mesh(),
    tracks = new T.Mesh();
  wake.visible = false;
  tracks.geometry.setDrawRange(6, 24);
  presentation.environment.wake = { mesh: wake };
  presentation.environment.tracks = { mesh: tracks };
  let region = new T.Vector4(3, 4, 110, 75),
    scissor = false,
    draws = 0;
  const renderer = {
    shadowMap: { autoUpdate: true },
    getScissor: (v) => v.copy(region),
    setScissor: (...args) =>
      (region = args.length === 1 ? args[0] : new T.Vector4(...args)),
    getScissorTest: () => scissor,
    setScissorTest: (value) => (scissor = value),
    render() {
      assert.ok(wake.visible && scissor);
      assert.equal(tracks.geometry.drawRange.count, 12);
      assert.equal(renderer.shadowMap.autoUpdate, false);
      draws++;
    },
  };
  presentation.warmStart(
    { points: stagePoints(selection), renderer, scene: new T.Scene() },
    { preview: (draw) => draw() },
  );
  assert.equal(draws, 2); // Start and opening bend, even with fallback scenery.
  assert.equal(wake.visible, false);
  assert.equal(scissor, false);
  assert.equal(renderer.shadowMap.autoUpdate, true);
  assert.deepEqual(region.toArray(), [3, 4, 110, 75]);
  assert.deepEqual(tracks.geometry.drawRange, { start: 6, count: 24 });
});

test("The Bach playlist advances, ducks for calls, mutes separately and releases on exit", async (t) => {
  const bytes = await readFile("public/rally-v2/bach-goldberg-05.m4a");
  assert.ok(bytes.length > 850000 && bytes.length < 1000000);
  assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
  const saved = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    if (saved === undefined) delete globalThis.window;
    else globalThis.window = saved;
  });
  t.mock.method(globalThis, "fetch", async (path) => {
    assert.match(path, /^\/rally-v2\/bach-goldberg-0[1458]\.m4a$/);
    return { ok: true, arrayBuffer: async () => bytes };
  });
  const sound = new SeasonalSound(selection);
  const level = {
    gain: {
      value: 1,
      cancelScheduledValues() {},
      setTargetAtTime(x) {
        this.value = x;
      },
    },
    connect() {},
    disconnect() {},
  };
  const source = {
    connect: () => level,
    start() {
      this.started = true;
    },
    stop() {
      this.stopped = true;
    },
    disconnect() {},
  };
  sound.context = {
    decodeAudioData: async (b) => b,
    createGain: () => level,
    createBufferSource: () => source,
  };
  sound.master = {};
  await sound.loadMusic();
  assert.ok(source.started && !source.loop);
  assert.equal(source.buffer, bytes);
  sound.setMusic(false);
  assert.equal(sound.musicEnabled, false);
  sound.silence();
  assert.equal(level.gain.value, 0);
  sound.dispose();
  assert.ok(source.stopped);
});

test("Watch replay restarts the recording and preserves the run and background preference", () => {
  const center = new T.Vector3(10, 0, 8);
  const world = Object.assign(Object.create(RallyWorld.prototype), {
    mode: "finished",
    vehicle: new T.Group(),
    atmosphere: { layout: { center, angle: 0.3 } },
    checkpointEffects: { seek() {} },
    velocity: new T.Vector3(),
    unlockAudio() {},
    replayClock: 12,
    time: 22,
    keys: new Set(),
    haptics: { stop() {} },
    callbacks: { mode() {} },
    showSubtitle() {},
  });
  bindPlayback(world);
  assert.equal(world.setReplayView(true), false);
  const recording = { time: 22, samples: [[0, 1, 2, 0], [22, 4, 5, 0]] };
  world.resultReplay = recording;
  for (const autoplay of [true, false]) {
    if (!autoplay) world.toggleReplay();
    assert.equal(world.setReplayView(true), true);
    assert.equal(world.replayEnabled, true);
    assert.equal(world.replayClock, 0);
    world.replayClock = 6;
    world.vehicle.position.set(4, 0, 5);
    world.setReplayView(false);
    assert.equal(world.replayEnabled, autoplay);
    assert.equal(world.vehicle.position.equals(center), !autoplay);
    assert.equal(world.time, 22);
    assert.equal(world.resultReplay, recording);
  }
  world.setReplayView(true);
  world.setMode("garage");
  assert.equal(world.replayEnabled, false);
  assert.equal(world.setReplayView(true), false);
});

test("each thumb owns its steering or pedal through launch, slides and releases", async () => {
  const { DriveInput } = await load("rally-v2/drive-input");
  const input = new DriveInput();
  const world = Object.assign(Object.create(RallyWorld.prototype), {
    keys: new Set(),
    driveInput: input,
    mode: "countdown",
    haptics: { stop() {} },
    callbacks: { mode() {} },
    showSubtitle() {},
  });
  bindPlayback(world);
  input.press(1, "go");
  input.press(2, "right");
  world.setMode("race");
  assert.equal(input.steer, 1);
  for (let i = 0; i < 12; i++) {
    input.press(3, "left");
    assert.equal(input.steer, -1);
    input.press(4, "left");
    input.release(3);
    input.release(3);
    assert.equal(input.steer, -1);
    input.slide(4, "right");
    assert.equal(input.steer, 1);
    input.slide(4, "left");
    input.press(5, "brake");
    assert.ok(input.go && input.brake);
    assert.equal(input.steer, -1);
    input.release(5);
    input.release(4);
    assert.equal(input.steer, 1);
    assert.ok(input.go && !input.brake);
  }
  world.setMode("paused");
  input.slide(2, "left");
  assert.equal(input.steer, 0);
  assert.ok(!input.go && !input.brake);
});

test("brake alone starts reverse promptly with stronger reverse pull and unchanged braking with Go", async () => {
  const { brakeForce } = await load("rally-v2/driving");
  assert.equal(brakeForce(-9, 0), 11.4);
  assert.equal(brakeForce(0, 1), 8);
  assert.equal(brakeForce(10, 1), 25);
  for (const hz of [30, 60, 120]) {
    let speed = 0;
    for (let i = 0; i < hz * 0.4; i++)
      speed = (speed - brakeForce(speed, 0) / hz) * Math.exp(-0.12 / hz);
    assert.ok(speed < -7 && speed > -7.5);
  }
});

test("Jump photographers fire locally during flight and respect reduced motion", async () => {
  const { Atmosphere } = await load("rally-v2/atmosphere");
  const { selectRamps } = await load("rally-core/jumps");
  const points = stagePoints(selection);
  const ramps = selectRamps(points, selection, true);
  const fans = { mesh: new T.Group(), add() {}, move() {} };
  const scene = new Atmosphere(points, selection, true, fans, ramps);
  const press = scene.spectators.filter(p => p.press);
  assert.equal(press.length, 6);
  const { origin, dir, trigger } = press[0].press;
  const car = origin.clone().addScaledVector(dir, trigger);
  const lit = () => press.filter(p => scene.flashes.instanceMatrix.array[p.camera*16] > 0);
  scene.update(.04, 0, car, 20, true, false);
  assert.equal(lit().length, 0);
  scene.update(.04, 0, car, 20, true, true);
  assert.ok(lit().length > 0 && lit().length < press.length);
  scene.reduced = true;
  scene.update(.04, 0, car, 20, true, true);
  assert.equal(lit().length, 0);
});

test("Wheel tracks age independently, freeze when paused and expire even at rest",async()=>{
  const {WheelTracks}=await load("rally-v2/tracks");
  const tr=new WheelTracks(selection,()=>0);
  const geo=tr.mesh.geometry;
  const p=new T.Vector3();
  tr.update(p,0,0);
  tr.update(p.setZ(1),0,1);
  tr.advance(3);
  tr.update(p.setZ(2),0,1);
  assert.equal(geo.attributes.markBorn.getX(0),0);
  assert.equal(geo.attributes.markBorn.getX(8),3);
  tr.advance(4.99);
  tr.advance(0);
  assert.equal(geo.drawRange.count,24);
  tr.advance(.02);
  assert.equal(geo.drawRange.count,0);
  releaseVisual(tr.mesh);
});

test("Playback uses recorded travel for wheel spray and clears it when parked",async()=>{
  const {replayPose}=await load("rally-core/replay");
  const pose=replayPose({version:1,time:1,samples:[[0,0,0,0],[1,-6,18,0]]},.5);
  assert.equal(pose.vx,-6);
  assert.equal(pose.vz,18);
  const w={mode:"finished",selection:{...selection,stage:"alpine"},miniature:{low:false},vehicle:new T.Group(),velocity:new T.Vector3(pose.vx,0,pose.vz),angle:pose.angle,resultReplay:{},replayEnabled:true};
  const wake=new WheelWake(w);
  for(let i=0;i<15;i++) wake.update(w,1/60,6,false);
  assert.ok(wake.mesh.visible);
  w.replayEnabled=false;
  wake.update(w,1/60,0,false);
  assert.ok(!wake.mesh.visible);
  releaseVisual(wake.mesh);
});

test("Auto preserves capped frame rates and defers High and Ultra upgrades to the mobile garage", async () => {
  const { MobileBudget } = await load("rally-v2/mobile");
  const { MiniatureRenderer } = await load("rally-v2/miniature");
  const budget = new MobileBudget();
  let tier = 1;
  for (let i = 0; i < 12; i++) tier = budget.sample(1 / 35, tier);
  assert.equal(tier, 2);
  for (const gpu of [0, 12]) {
    const capped = new MobileBudget();
    let level = 2;
    for (let i = 0; i < 750; i++) level = capped.sample(1 / 30, level, gpu);
    assert.equal(level, 2);
  }
  const renderer = { render() {}, setDrawingBufferSize() {} };
  const camera = new T.Camera();
  const mini = new MiniatureRenderer(
    renderer,
    new T.Scene(),
    camera,
    true,
  );
  mini.resize(1366, 1024);
  mini.setGarage(false);
  for (let i = 0; i < 750; i++) mini.render(camera, 1 / 60, true);
  assert.equal(mini.profile, "Balanced");
  mini.setGarage(true);
  assert.equal(mini.profile, "High");
  mini.setGarage(false);
  for (let i = 0; i < 750; i++) mini.render(camera, 1 / 60, true);
  assert.equal(mini.profile, "High");
  mini.setGarage(true);
  assert.equal(mini.profile, "Ultra");
});

test("Replay engine and dial follow the recorded run through a lift and loop", async () => {
  const { replayMotor } = await load("rally-core/replay");
  const samples = [
    { time: 0.05, speed: 2, rpm: 1400, throttle: 1, limited: false },
    { time: 1, speed: 22, rpm: 6600, throttle: 1, limited: true },
    { time: 1.5, speed: 16, rpm: 3400, throttle: 0, limited: false },
  ];
  assert.equal(replayMotor([], 0), undefined);
  assert.equal(replayMotor(samples, 1.25).rpm, 5000);
  assert.equal(replayMotor(samples, 1.25).speed, 19);
  assert.equal(replayMotor(samples, 1.1).limited, true);
  assert.equal(replayMotor(samples, 1.6).throttle, 0);
  assert.equal(replayMotor(samples, 0).speed, 2);
});

test("night lighting covers the route in both directions and keeps towers off the racing line", async () => {
  const {sandbox}=await load("rally-v2/setup");
  const { presets } = await load("rally-core/destinations");
  const { courseScale } = await load("rally-core/stages");
  const { planLights, bakeLights } = await load("rally-v2/floodlights");
  const routes = [sandbox()];
  for (const preset of Object.values(presets))
    for (const track of [1, 2, 3])
      for (const reverse of [false, true])
        routes.push({ ...preset, track, reverse });
  for (const route of routes) {
    const points = stagePoints(route);
    const span = 208 * courseScale(route);
    const towers = planLights(points, [], () => 0);
    for (const lamp of towers)
      assert.ok(
        points.every(
          (p) => (p.x - lamp.x) ** 2 + (p.z - lamp.z) ** 2 >= 7.5 ** 2,
        ),
      );
    const map = bakeLights(towers, span);
    const { width, data } = map.image;
    const pixel = (x) => Math.floor(width * (0.5 + x / span));
    const lit = points.filter(
      (p) => data[4 * (pixel(p.x) + width * pixel(p.z)) + 1] > 50,
    );
    assert.ok(lit.length > points.length * 0.7, JSON.stringify(route));
    map.dispose();
  }
});

test("night lamps share two draws, clear obstacles and align the light map to world space", async () => {
  const { planLights, bakeLights, floodlightRig, illuminate } = await load(
    "rally-v2/floodlights",
  );
  const points = stagePoints(selection);
  const ground = (x, z) => z * 0.1;
  const obstacle = { ...planLights(points, [], ground)[0], radius: 4 };
  const towers = planLights(points, [obstacle], ground);
  assert.ok(
    towers.every((t) => Math.hypot(t.x - obstacle.x, t.z - obstacle.z) > 6),
  );
  const rig = floodlightRig(towers, true, new T.Vector3());
  assert.equal(rig.length, 2);
  assert.ok(
    rig.every(
      (m) => m.isInstancedMesh && m.count === towers.length && !m.castShadow,
    ),
  );
  const map = bakeLights(towers, 208);
  const road = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshStandardMaterial(),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(27, 0, -25);
  illuminate(road, map, 208, 4);
  assert.equal(road.material.lightMap, map);
  assert.equal(map.channel, 1);
  const uv = road.geometry.attributes.uv1;
  assert.equal(uv.getX(0), 0.625);
  assert.equal(uv.getY(0), 0.375);
  releaseVisual(new T.Group().add(...rig, road));
});

test("Verge plants keep the mobile triangle budget and darken toward the roots", async () => {
  const { tuft } = await load("rally-v2/undergrowth");
  for (const name of ["fern", "bracken", "grass", "sedge", "straw"]) {
    const g = tuft(name);
    const { position, color, normal } = g.attributes;
    assert.equal(position.count / 3, /fern|bracken/.test(name) ? 88 : 28);
    assert.ok(color.getY(2) > color.getY(0));
    for (let i = 0; i < normal.count; i++)
      assert.ok(new T.Vector3().fromBufferAttribute(normal, i).length() > 0.99);
    g.dispose();
  }
});

test("Terrain contact shadows follow the van without overwriting floodlight coordinates", async () => {
  const { groundContacts } = await load("rally-v2/undergrowth");
  const base = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshStandardMaterial());
  const lights = base.geometry.attributes.uv.clone();
  base.geometry.setAttribute("uv1", lights);
  const stamp = groundContacts(base, 1);
  stamp("service", 0, 0, 0, 1);
  stamp("rescue", 10, 0, Math.PI / 2, 1);
  const map = base.material.aoMap;
  const sample = (x, z) => map.image.data[(512 + z * 4) * 1024 + 512 + x * 4];
  assert.equal(map.channel, 2);
  assert.equal(base.geometry.attributes.uv1, lights);
  assert.ok(sample(0, 2) < sample(2, 0));
  assert.ok(sample(12, 0) < sample(10, 2));
  assert.equal(sample(5, 0), 255);
  let released = false;
  map.addEventListener("dispose", () => { released = true; });
  releaseVisual(base);
  assert.ok(released);
});

test("Road wear leaves compacted wheel paths, loose banks and patchy rain film", async () => {
  const { roadPixels } = await load("rally-v2/road");
  const straight = Array.from({ length: 101 }, (_, i) => new T.Vector3(0, 0, i - 50));
  const size = 1024;
  const bake = (stage, wet = false) => roadPixels(straight, stage, wet, size).pixels;
  const sample = (pixels, lateral, channel = 0) => {
    let sum = 0, count = 0;
    for (let z = 210; z < 814; z++) {
      for (const sign of [-1, 1]) {
        const x = Math.floor(size * (0.5 + sign * lateral / 170));
        sum += pixels[(z * size + x) * 4 + channel];
        count++;
      }
    }
    return sum / count;
  };
  const dry = bake("forest"), rain = bake("forest", true);
  for (const pixels of [dry, rain, bake("desert"), bake("alpine")]) {
    assert.ok(sample(pixels, 0.96) + 8 < sample(pixels, 1.5));
    assert.ok(sample(pixels, 0.96) + 6 < sample(pixels, 0));
  }
  const darkening = (channel) => sample(dry, 0.96, channel) - sample(rain, 0.96, channel);
  assert.ok(darkening(0) > darkening(2) + 6);
  assert.equal(sample(dry, 5.6, 3), sample(rain, 5.6, 3));
  let damp = 0, soaked = 0;
  for (let z = 210; z < 814; z++) {
    const k = (z * size + 518) * 4;
    if (dry[k] - rain[k] < 15) damp++;
    if (dry[k] - rain[k] > 25) soaked++;
  }
  assert.ok(damp > 20 && soaked > 20);
});

test("Utah outcrops and plants stay within their original mesh budgets", async () => {
  const { desertProp, sandstoneGrain } = await load("rally-v2/badlands");
  const budgets = {
    sandstone: 188, mesa0: 188, mesa1: 376, mesa2: 564,
    agave: 32, pear: 342, yucca: 104, saguaro: 446,
  };
  for (const [key, limit] of Object.entries(budgets)) {
    const g = desertProp(key);
    assert.ok(g.index.count > 0 && g.index.count <= limit * 3, key);
    for (const attribute of Object.values(g.attributes))
      assert.ok(attribute.array.every(Number.isFinite), key);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y < 0.1 && g.boundingBox.max.y > 0.4, key);
    g.dispose();
  }
  assert.equal(desertProp("rescue"), undefined);
  const grain = sandstoneGrain();
  assert.ok(grain.image.data.byteLength <= 256 * 256 * 4);
  assert.ok(grain.generateMipmaps);
  grain.dispose();
});

test("Utah arch openings stay clear between the piers and share the rock texture", async () => {
  const { canyonLandmark, sandstoneGrain } = await load("rally-v2/badlands");
  const grain = sandstoneGrain();
  for (const variant of [0, 2, 3]) {
    const mesh = canyonLandmark(variant, grain);
    assert.equal(mesh.material.map, grain);
    const ray = new T.Raycaster(new T.Vector3(0, 3, 12), new T.Vector3(0, 0, -1));
    assert.equal(ray.intersectObject(mesh).length, 0);
    ray.ray.direction.set(0, 1, 0);
    ray.ray.origin.z = 0;
    assert.ok(ray.intersectObject(mesh).length);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  grain.dispose();
});

test("Utah arch shadows stay attached to both feet with an open gap at night", async () => {
  const { canyonLandmark, sandstoneGrain, shadeCanyon } = await load("rally-v2/badlands");
  const { groundContacts } = await load("rally-v2/undergrowth");
  const arch = canyonLandmark(0, sandstoneGrain());
  arch.position.set(12, 0, 6);
  arch.rotation.y = Math.PI / 2;
  const base = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial());
  const stamp = groundContacts(base, 1);
  const data = base.material.aoMap.image.data;
  const shade = (x, z) => data[(512 + 4 * z) * 1024 + 512 + 4 * x];
  shadeCanyon(0, arch, null, stamp);
  assert.ok(shade(12, 1) < 100 && shade(12, 11) < 100);
  assert.ok(shade(12, 6) > 220);
  assert.equal(shade(17, 6), 255);
  shadeCanyon(0, arch, new T.Vector3(-0.5, 1, 0).normalize(), stamp);
  assert.ok(shade(17, 6) < 170);
  assert.equal(shade(7, 6), 255);
  releaseVisual(arch);
  releaseVisual(base);
});

test("Repeated wheel contact deepens worn lines after marks fade, never across replay resets", async () => {
  const { WheelTracks } = await load("rally-v2/tracks");
  const tr = new WheelTracks(selection, () => -8);
  const { geometry } = tr.mesh;
  const drive = () => {
    tr.update(new T.Vector3(), 0, 0);
    tr.update(new T.Vector3(0, 0, 1), 0, 0);
    return geometry.attributes.color.getY(0);
  };
  assert.equal(drive(), 0);
  assert.ok(Math.abs(geometry.attributes.position.getY(0) + 7.971) < .001);
  tr.advance(6);
  assert.equal(geometry.drawRange.count, 0);
  const second = drive();
  assert.ok(second > 0);
  tr.advance(6);
  assert.ok(drive() > second);
  tr.advance(31);
  assert.equal(drive(), 0);
  tr.advance(6);
  tr.reset();
  assert.equal(drive(), 0);
  releaseVisual(tr.mesh);
});

test("Loose surfaces bank at the edges of slides and water breaks tyre ribbons", async () => {
  const { WheelTracks } = await load("rally-v2/tracks");
  for (const [stage, weather, loose] of [
    ["alpine", "clear", true],
    ["forest", "rain", true],
    ["desert", "clear", true],
    ["mountain", "clear", false],
    ["mountain", "snow", true],
  ]) {
    const tr = new WheelTracks({ ...selection, stage, weather }, () => 0);
    const geo = tr.mesh.geometry;
    const pixels = tr.mesh.material.map.image.data;
    assert.equal(pixels.some((v, i) => i % 4 === 2 && v > 0), loose);
    const drive = (z, slip, water = false) =>
      tr.update(new T.Vector3(0, 0, z), 0, slip, water);
    drive(0, 0);
    drive(1, 0);
    drive(2, 9);
    const { position, color } = geo.attributes;
    assert.ok(position.getX(11) > position.getX(3));
    assert.equal(position.getX(3), position.getX(9));
    assert.ok(color.getX(10) > color.getX(2));
    drive(3, 2, true);
    drive(4, 2);
    assert.equal(geo.drawRange.count, 24);
    drive(5, 2);
    assert.equal(geo.drawRange.count, 36);
    releaseVisual(tr.mesh);
  }
});

test("Floodlight lenses aim down at the road on either bank, including sloped ground", async () => {
  const { planLights, floodlightRig } = await load("rally-v2/floodlights");
  const path = Array.from({length: 151}, (_, i) => new T.Vector3(0, 0, i));
  const towers = planLights(path, [], x => .37 * x);
  const rig = floodlightRig(towers, false, new T.Vector3());
  const [heads, halos] = rig;
  assert.equal(heads.material.side, T.FrontSide);
  assert.ok(towers.some(t => t.x < 0) && towers.some(t => t.x > 0));
  const {color, normal} = heads.geometry.attributes;
  const lenses = [];
  for (let i = 0; i < color.count; i++)
    if (color.getX(i) > .98 && color.getY(i) > .98) lenses.push(i);
  assert.equal(lenses.length, 16);
  for (const [i,t] of towers.entries()) {
    const m = new T.Matrix4();
    halos.getMatrixAt(i, m);
    const origin = new T.Vector3().setFromMatrixPosition(m);
    for (const index of lenses) {
      const direction = new T.Vector3().fromBufferAttribute(normal, index).transformDirection(m);
      assert.ok(direction.y < 0 && direction.x * t.x < 0);
      const target = origin.clone().addScaledVector(direction, -origin.y/direction.y);
      assert.ok(Math.abs(target.x) < .66);
    }
  }
  releaseVisual(new T.Group().add(...rig));
});

test("V2 turn dial follows the stage in driving order across all 42 layouts", async () => {
  const { presets } = await load("rally-core/destinations");
  const { stageCalls, nextTurn } = await load("rally-v2/navigation");
  for (const preset of Object.values(presets))
    for (const track of [1, 2, 3])
      for (const reverse of [false, true]) {
        const points = stagePoints({ ...preset, track, reverse });
        const distances = [0];
        for (let i = 1; i < points.length; i++)
          distances.push(
            distances[i - 1] + points[i].distanceTo(points[i - 1]),
          );
        const notes = stageCalls(points, distances, [{ index: 1 }]);
        assert.equal(notes[0].text, "Crest");
        assert.equal(notes.at(-1).text, "To finish");
        assert.ok(nextTurn(notes, 0));
        const span = Math.max(
          3,
          Math.round((16 * (points.length - 1)) / distances.at(-1)),
        );
        for (const { index, distance } of notes.slice(1, -1)) {
          const turn = nextTurn(notes, distance - 5);
          assert.equal(turn.metres, 5);
          assert.ok(
            Number.isInteger(turn.grade) && turn.grade >= 0 && turn.grade <= 5,
          );
          const incoming = points[index].clone().sub(points[index - span]);
          const outgoing = points[index + span].clone().sub(points[index]);
          assert.equal(
            turn.side,
            incoming.cross(outgoing).y < 0 ? "right" : "left",
          );
          assert.equal(nextTurn(notes, distance).metres, 0);
          assert.ok((nextTurn(notes, distance + 2)?.metres ?? Infinity) >= 22);
        }
        assert.equal(nextTurn(notes, distances.at(-1)), undefined);
      }
});

test("Destination props use one bounded geometry per place", async () => {
  const { presets } = await load("rally-core/destinations");
  const { roadside } = await load("rally-v2/roadside");
  for (const preset of Object.values(presets)) {
    const geometry = roadside(preset);
    const positions = geometry.attributes.position;
    assert.ok(positions.count && positions.array.every(Number.isFinite));
    assert.ok((geometry.index?.count ?? positions.count) <= 700 * 3);
    geometry.dispose();
  }
});

test("Each destination has a single culled wildlife batch on clear ground", async () => {
  const { presets } = await load("rally-core/destinations");
  const { species } = await load("rally-v2/wildlife");
  const old = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = () =>
    new T.Texture({ width: 1024, height: 1024 });
  try {
    assert.equal(new Set(Object.values(presets).map(species)).size, 7);
    for (const s of Object.values(presets)) {
      const points = stagePoints(s),
        layout = finishLayout(points);
      const world = {
        points,
        selection: s,
        obstacles: [],
        roadHeightAt: () => 0,
        passAt: () => 0,
        miniature: { mobile: true },
        atmosphere: {
          layout,
          reserved: (x, z) =>
            Math.hypot(x - layout.center.x, z - layout.center.z) < 15,
        },
      };
      const base = new T.Mesh(
        new T.BoxGeometry(),
        new T.MeshStandardMaterial(),
      );
      const height = terrain(world, base, s.stage);
      const field = new Field(
        world,
        s.stage,
        (await parse(buffer)).scene,
        height,
        base,
      );
      const batches = field.cells.filter(
        (c) => c.mesh.name === "season-wildlife",
      );
      assert.equal(batches.length, 1);
      const [{ mesh, count, scatter }] = batches;
      assert.ok(scatter && count > 0 && count <= 24);
      assert.ok(mesh.geometry.index.count / 3 <= 1000);
      assert.deepEqual(
        new Set(mesh.geometry.attributes.head.array),
        new Set([0, 1]),
      );
      const matrix = new T.Matrix4();
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, matrix);
        const [x, y, z] = matrix.elements.slice(12);
        assert.ok(Math.abs(y - height(x, z)) < 0.02);
        assert.ok(points.every((p) => Math.hypot(p.x - x, p.z - z) > 9.4));
      }
      releaseVisual(field.group);
      releaseVisual(base);
    }
  } finally {
    T.TextureLoader.prototype.load = old;
  }
});

test("V2 braking and linked bends respect speed and ignore crests", async () => {
  const { nextTurn, rejoin } = await load("rally-v2/navigation");
  const notes = [
    { distance: 20, clips: ["hairpin-left"] },
    { distance: 30, clips: ["crest"] },
    { distance: 50, clips: ["3-right"] },
  ];
  assert.deepEqual(nextTurn(notes, 0, 25), {
    grade: 0, side: "left", metres: 20, urgent: true,
    after: { grade: 3, side: "right" },
  });
  assert.deepEqual(nextTurn(notes, 0, 8), { grade: 0, side: "left", metres: 20 });
  const points = [0, 1, 2, 20].map(x => new T.Vector3(x, 0, 0));
  const car = points.at(-1);
  assert.deepEqual(rejoin(points, [1, 2], 1, car, 1), { angle: -45, metres: 18 });
  assert.equal(rejoin(points, [1, 2], 2, car, 1), undefined);
});

test("Seeking a paused replay resets surface history and synchronises gates", () => {
  const effects = [];
  const w = Object.assign(Object.create(RallyWorld.prototype), {
    resultReplay: { time: 20 },
    presentation: { clearTyres: () => effects.push("tracks"), recover: () => effects.push("wake") },
    checkpointEffects: { seek: t => effects.push(t) },
  });
  bindPlayback(w, () => effects.push("dust"), () => effects.push("stats"));
  w.playback.watching = true;
  w.freezeReplay(true);
  w.seekReplay(9);
  assert.deepEqual(effects, ["tracks", "wake", "dust", 9, "stats"]);
  assert.equal(w.replayClock, 9);
  assert.equal(w.playback.frozen, true);
  w.seekReplay(-3);
  assert.equal(w.replayClock, 0);
  w.seekReplay(40);
  assert.ok(w.replayClock < 20 && w.replayClock > 19.9);
});

test("Auto remembers a failed quality level across short stages and recovers after headroom", async () => {
  const { MobileBudget } = await load("rally-v2/mobile");
  for (const overloaded of [Array(12).fill(1 / 35), Array(3).fill(.07)]) {
    const budget = new MobileBudget();
    let tier = 0;
    for (const dt of overloaded) tier = budget.sample(dt, tier);
    assert.ok(tier > 0);
    const safe = tier;
    for (let stage = 0; stage < 2; stage++) {
      budget.newStage();
      for (let i = 0; i < 600; i++) tier = budget.sample(1 / 60, tier);
      assert.equal(tier, safe);
    }
    for (let i = 0; i < 600; i++) tier = budget.sample(1 / 60, tier);
    assert.ok(tier < safe);
  }
});

test("Performance report captures stalls and quality shifts, excludes pauses and caps history", async () => {
  const { SessionPerformance } = await load("rally-v2/session-performance");
  const log = new SessionPerformance();
  assert.equal(log.report(), "");
  for (let stage = 0; stage < 14; stage++) {
    log.start();
    log.sample(1, "loading", "High");
    for (let i = 0; i < 60; i++) log.sample(1 / 60, "Run " + stage, "High");
    log.interrupt();
    log.sample(6, "return", "High");
    log.sample(.32, "Run " + stage, "Balanced");
  }
  const lines = log.report().split("\n");
  assert.equal(lines.length, 12);
  assert.match(lines[0], /^Run 13 .*46 fps .*p95 17 ms .*1 stall .*peak 320 ms .*High → Balanced/);
  assert.match(lines.at(-1), /^Run 2 /);
});

test("V2 axle loads distinguish powered slides, lift-off, flicks and a neutral reset", async () => {
  const { AxleLoad } = await load("rally-v2/driving");
  for (const hz of [30, 60, 120]) {
    const input = (car, steer, gas, brake, active=true) => {
      const rig = new AxleLoad();
      for (let i=0;i<hz/2;i++) rig.update(1/hz, car, 20, 0, -1, 1, 0, true);
      rig.update(1/hz, car, 20, 0, steer, gas, brake, active);
      return rig;
    };
    for (let i=0;i<8;i++) {
      const power=input(i,-1,1,0);
      assert.ok(input(i,1,1,0).yaw>power.yaw);
      assert.ok(input(i,-1,0,.55).grip<input(i,-1,0,0).grip);
      assert.equal(input(i,-1,1,0,false).yaw,1);
      power.reset();
      assert.equal(power.grip,1);
    }
    assert.ok(input(4,-1,1,0).grip<input(0,-1,1,0).grip);
    assert.ok(input(0,-1,1,0).grip<input(5,-1,1,0).grip);
  }
});

test("Surface grip depends on the drawn line and elapsed conditions", async () => {
  const { roadGrip, saturation } = await load("rally-v2/driving");
  for(const weather of ["rain","snow"]){
    assert.ok(roadGrip(weather,25,3)<roadGrip(weather,2,3));
    assert.ok(roadGrip(weather,25,0)>roadGrip(weather,25,3));
    assert.ok(roadGrip(weather,600,4)>=.85);
  }
  assert.equal(roadGrip("clear",1,0),roadGrip("clear",60,0));
  assert.equal(saturation(0),0);
  assert.ok(saturation(20)<saturation(40));
});

test("Rain churns up the verge, stage wear survives tread fade and resets on replay", async () => {
  const { WheelTracks } = await load("rally-v2/tracks");
  const tr = new WheelTracks({...selection,weather:"rain",tour:2},()=>0);
  const drive = (edge,water=false) => {
    tr.update(new T.Vector3(0,0,0),0,4,water,edge);
    tr.update(new T.Vector3(0,0,1),0,4,water,edge);
    return tr.wear.image.data.reduce((total,x)=>total+x,0);
  };
  const road = drive(0);
  assert.ok(road>0);
  tr.advance(6);
  assert.equal(tr.mesh.geometry.drawRange.count,0);
  assert.ok(tr.wear.image.data.some(v=>v>0));
  tr.reset();
  assert.equal(drive(1,true),0);
  assert.ok(drive(1)>road);
  tr.wear.dispose();
  releaseVisual(tr.mesh);
});

test("Aerial shots follow the car, vary by location and avoid a blocked bank", async () => {
  const { ReplayDirector } = await load("rally-v2/director");
  const run = {selection:{stage:"forest"},time:12,version:2,
    samples:Array.from({length:49},(_,i)=>[i/4,0,i*3,0,i===16?2:0,0,0])};
  const director=new ReplayDirector();
  const view=t=>director.frame(run,t,new T.Vector3(0,0,t*12),.48);
  director.prepare(run,()=>0);
  const finland=view(.5);
  assert.ok(view(2).zoom>finland.zoom);
  run.selection.region="scotland";
  director.prepare(run,()=>0,(x)=>x<0?22:0);
  assert.notDeepEqual(view(.5).position,finland.position);
  assert.ok(view(4).position.x>0);
  assert.ok(director.rate(4.25,12)<.6);
  assert.equal(director.rate(6,12),1);
});

test("concurrent vehicle and field parses reuse bytes but own their scene resources", async (t) => {
  const { loadVehicle } = await load("rally-v2/vehicle-visual");
  const { fieldLibrary } = await load("rally-v2/landscape");
  const fetchBlob = globalThis.fetch;
  const downloads = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).startsWith("blob:")) return fetchBlob(url);
    downloads.push(String(url));
    return new Response(await readFile("public" + url));
  });
  for (const parseScene of [() => loadVehicle(4), () => fieldLibrary(() => true)]) {
    const [a, b] = await Promise.all([parseScene(), parseScene()]);
    const first = a.getObjectByProperty("isMesh", true);
    const second = b.getObjectByProperty("isMesh", true);
    assert.notEqual(first.geometry, second.geometry);
    assert.notEqual(first.material, second.material);
    const position = second.geometry.attributes.position;
    const x = position.getX(0);
    first.geometry.attributes.position.setX(0, x + 10);
    releaseVisual(a);
    assert.equal(position.getX(0), x);
    releaseVisual(b);
  }
  assert.deepEqual(downloads, ["/rally-v2/cars/4.glb", "/rally-v2/field.glb"]);
});

test("menu recordings shuffle without repeating at a playlist boundary", async () => {
  const sound = new SeasonalSound(selection);
  const songs = [];
  for (let i = 0; i < 12; i++) {
    songs.push(sound.piano);
    sound.nextPiano();
  }
  for (let i = 0; i < songs.length; i += 4) {
    assert.deepEqual(songs.slice(i, i + 4).sort(), ["01", "04", "05", "08"]);
    if (i) assert.notEqual(songs[i - 1], songs[i]);
  }
  for (const song of new Set(songs)) {
    const data = await readFile("public/rally-v2/bach-goldberg-" + song + ".m4a");
    assert.equal(data.toString("ascii", 4, 8), "ftyp");
  }
});

test("Repeated overload sheds effects before pixels and holds the lower tier through a stage break",async()=>{
  const {MobileBudget}=await load("rally-v2/mobile");
  const budget=new MobileBudget();
  let tier=0;
  for(let i=0;i<3;i++)tier=budget.sample(.026,tier);
  assert.equal(budget.lean,true);
  assert.equal(tier,0);
  for(let i=0;i<21;i++)tier=budget.sample(.026,tier);
  assert.equal(tier,2);
  budget.newStage();
  for(let i=0;i<1500;i++)tier=budget.sample(1/60,tier);
  assert.equal(tier,2);
  for(let i=0;i<1200;i++)tier=budget.sample(1/60,tier);
  assert.ok(tier<2);
});

test("Finish truss stays solid over the car and shares the cloth print and lighting budget", async () => {
  const { finishGantry } = await load("rally-v2/finish-gantry");
  for (const night of [false, true]) {
    const gate = new T.Group();
    gate.name = "finish-gantry";
    finishGantry(gate, night);
    const rig = new Gantry(gate);
    const camera = new T.OrthographicCamera();
    rig.update(new T.Vector3(), camera, false, 3);
    assert.equal(gate.userData.finishWind.value, 3);
    assert.equal(gate.children.length, night ? 4 : 3);
    assert.ok(gate.children.every(o => o.isMesh));
    const cloth = gate.getObjectByName("finish-fabric");
    assert.equal(cloth.material.map, cloth.material.emissiveMap);
    assert.equal(cloth.material.depthWrite, true);
    assert.equal(cloth.material.transparent, false);
    const shader = { uniforms: {}, vertexShader: "#include <begin_vertex>" };
    cloth.material.onBeforeCompile(shader);
    rig.update(new T.Vector3(), camera, false, 0);
    assert.equal(shader.uniforms.finishWind.value, 0);
    rig.update(new T.Vector3(), camera, true);
    assert.equal(gate.visible, false);
  }
});

test("Desktop and mobile Auto probe Ultra before launch and fall back on a slow trial", async () => {
  const { MiniatureRenderer } = await load("rally-v2/miniature");
  const old = globalThis.requestAnimationFrame;
  try {
    for (const [warm, trial, expected, frames, mobile = true] of [
      [8.4, 16.7, "Ultra", 23, false],
      [16.7, 24, "High", 23, false],
      [25, 16.7, "Balanced", 12, false],
      [16.7, 16.7, "Ultra", 23],
      [16.7, 23, "High", 23],
      [16.7, 40, "High", 23],
      [20, 16.7, "High", 12],
      [25, 16.7, "Balanced", 12],
    ]) {
      let n = 0, time = 0;
      globalThis.requestAnimationFrame = callback => callback(time += ++n <= 12 ? warm : trial);
      const mini = new MiniatureRenderer(
        { render() {}, setDrawingBufferSize() {} }, new T.Scene(), new T.Camera(), mobile,
      );
      mini.resize(820, 1180);
      await mini.calibrate(() => false);
      await mini.calibrate(() => false);
      assert.equal(mini.profile, expected);
      assert.equal(n, frames);
    }
  } finally {
    if (old) globalThis.requestAnimationFrame = old;
    else delete globalThis.requestAnimationFrame;
  }
});

test("Off-road reverse helps recovery without changing forward braking or road speed", async () => {
  const { brakeForce, vergeDrag } = await load("rally-v2/driving");
  const { roadHalfWidth } = await load("rally-core/course-width");
  assert.equal(brakeForce(12, 0, 14), brakeForce(12, 0));
  assert.equal(brakeForce(-4, 1, 14), brakeForce(-4, 1));
  assert.equal(brakeForce(-4, 0, roadHalfWidth), brakeForce(-4, 0));
  for (const hz of [30, 60, 120]) {
    const backOut = (distance) => {
      let v = 0;
      for (let i = 0; i < hz; i++)
        v = (v - brakeForce(v, 0, distance) / hz) * Math.exp(-vergeDrag(14, false) / hz);
      return -v;
    };
    const gain = backOut(14) / backOut(0);
    assert.ok(gain > 1.1 && gain < 1.2);
  }
});

test("Graded jumps support the extra car width on both edges", async () => {
  const { roadHalfWidth } = await load("rally-core/course-width");
  const { roadRelief } = await load("rally-core/road-relief");
  const { Relief } = await load("rally-v2/crest");
  const points = Array.from({ length: 101 }, (_, i) => new T.Vector3(0, 0, i - 50));
  const { road, earth } = roadRelief(points, [
    { index: 50, half: 30, height: 15, grade: true },
    { index: 50, half: 10, height: 2 },
  ], 1, roadHalfWidth);
  const surface = new Relief();
  surface.add(road, 0.04);
  assert.ok(surface.height(0, 0) > 10);
  for (const x of [-7.59, 7.59])
    assert.ok(Math.abs(surface.height(x, 0) - surface.height(0, 0)) < 0.001);
  road.dispose();
  earth.dispose();
});

test("A decoded race song is scheduled once ahead of GO with a fallback for late decoding", () => {
  for (const decoded of [true, false]) {
    const sound = new SeasonalSound(selection);
    const starts = [];
    const song = { start: at => starts.push(at) };
    sound.index = 0;
    sound.context = { currentTime: 10 };
    sound.mode = "countdown";
    if (decoded) sound.music = song;
    sound.cueRace(0.25);
    sound.cueRace(0.2);
    assert.deepEqual(starts, decoded ? [10.25] : []);
    sound.music = song;
    sound.changeMode("race");
    assert.deepEqual(starts, [decoded ? 10.25 : 0]);
  }
});

test("championship signs share only artwork and release it once at world teardown", async () => {
  const { CheckpointEffects } = await load("rally-core/checkpoint-effects");
  const { releaseVisual } = await load("rally-core/visual-resources");
  const maps = new Map();
  let disposed = 0;
  for (let i = 0; i < 2; i++) {
    const fx = new CheckpointEffects(false, true, maps);
    const flag = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
    fx.register(0, flag);
    assert.equal(flag.material.map, maps.get("01"));
    if (!i) for (const map of maps.values()) map.addEventListener("dispose", () => disposed++);
    if (!i) fx.emit([{ checkpoint: 1, time: 1, outcome: "accepted" }]);
    fx.dispose();
    releaseVisual(flag);
    assert.equal(disposed, 0);
  }
  for (const map of maps.values()) map.dispose();
  assert.equal(disposed, 3);
});

test("Auto accepts a single hitch, with extra tolerance only for recent sustained Ultra", async () => {
  const { MiniatureRenderer } = await load("rally-v2/miniature");
  const old = globalThis.localStorage;
  const memory = new Map();
  try {
    globalThis.localStorage = {
      getItem: key => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
      removeItem: key => memory.delete(key),
    };
    async function trial(last, seventh = 18) {
      const mini = new MiniatureRenderer(
        { render() {}, setDrawingBufferSize() {} }, new T.Scene(), new T.Camera(), true,
      );
      mini.resize(402, 690);
      mini.measureFrames = async (_, n) => n === 9 ? Array(9).fill(17) : [...Array(6).fill(17), seventh, last];
      await mini.calibrate(() => false);
      return mini;
    }
    assert.equal((await trial(62)).profile, "High");
    const stable = await trial(43);
    assert.equal(stable.profile, "Ultra");
    stable.setGarage(false);
    for(let i=0;i<740;i++) stable.render(new T.Camera(), 1/60, true);
    assert.equal((await trial(62)).profile, "High");
    stable.render(new T.Camera(), 1/60, false, 0, "finished");
    assert.equal((await trial(62)).profile, "Ultra");
    assert.equal((await trial(62, 28)).profile, "High");
    assert.equal((await trial(102)).profile, "High");
  } finally {
    if (old) globalThis.localStorage = old;
    else delete globalThis.localStorage;
  }
});
