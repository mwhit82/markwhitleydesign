import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (name) =>
  import(await moduleUrl(resolve("components/rally-v2/" + name + ".ts")));
const { serviceRoad } = await load("verges");
const { ContactShadow } = await load("contact");
const { RunningGear } = await load("running-gear");
const { RoadFilm, StageFinish } = await load("finish");

test("All three service vans travel headlamps first, in both lanes and after wrapping", async () => {
  const data = await readFile("public/rally-v2/field.glb");
  const { scene } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    "",
  );
  const road = new T.Group(),
    tick = serviceRoad(road, scene, "forest");
  const vans = road.getObjectByName("service-traffic");
  const traffic = ["estate", "hatch", "saloon"].map((name) =>
    road.getObjectByName("passing-" + name),
  );
  assert.ok(traffic.every((mesh) => mesh.count === 2));
  const { position, color } = vans.geometry.attributes;
  const front = new T.Vector3();
  let lamps = 0;
  for (let i = 0; i < position.count; i++) {
    if (color.getX(i) > 0.95 && color.getY(i) > 0.84) {
      front.z += position.getZ(i);
      lamps++;
    }
  }
  assert.ok(lamps > 0);
  front.normalize();
  const prev = new T.Matrix4(),
    next = new T.Matrix4();
  let wraps = 0;
  for (let step = 0; step < 80; step++) {
    tick(step, -66);
    const lane = [[], []];
    for (const mesh of [vans, ...traffic]) {
      for (let j = 0; j < mesh.count; j++) {
        mesh.getMatrixAt(j, next);
        const sign = Math.sign(next.elements[12] + 89);
        assert.equal(next.elements[10], sign);
        const positions = lane[sign === 1 ? 0 : 1],
          z = next.elements[14];
        for (const other of positions) {
          const gap = Math.abs(other - z);
          assert.ok(
            Math.min(gap, 216 - gap) > 12,
            "traffic stays separated around the wrap",
          );
        }
        positions.push(z);
      }
    }
    const previous = traffic.map((mesh) => mesh.instanceMatrix.array.slice());
    const start = vans.instanceMatrix.array.slice();
    tick(step + 1, -66);
    traffic.forEach((mesh, j) => {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, next);
        const dz = next.elements[14] - previous[j][i * 16 + 14];
        assert.ok(
          Math.abs(
            next.elements[10] * (dz - 216 * Math.round(dz / 216)) - 6.1,
          ) < 0.0001,
        );
      }
    });
    for (let i = 0; i < vans.count; i++) {
      prev.fromArray(start, i * 16);
      vans.getMatrixAt(i, next);
      const dz = next.elements[14] - prev.elements[14];
      const delta = dz - 216 * Math.round(dz / 216);
      if (Math.abs(dz) > 100) wraps++;
      const heading = front.clone().transformDirection(next);
      assert.ok(heading.z * delta > 6.09);
      assert.equal(prev.elements[12], next.elements[12]);
    }
  }
  assert.ok(wraps >= 6);
  tick(82, 0);
  assert.equal(vans.visible, false);
  assert.ok(traffic.every((mesh) => !mesh.visible));
});

test("Garage contact patches match all four wheels through a full rotation and sun shadows return on track", () => {
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const shadow = new ContactShadow();
  const car = new T.Group(),
    body = new T.Group();
  body.name = "vehicle_0";
  car.add(body);
  const shell = new T.Mesh();
  shell.name = "garage_detail";
  shell.castShadow = true;
  body.add(shell);
  const pivots = [];
  for (const side of [-1, 1])
    for (const axle of [-1, 1]) {
      const pivot = new T.Group();
      pivot.position.set(side * 0.837, 0.368, axle * 1.33);
      pivot.name = "wheel_" + axle + "_" + side;
      pivot.add(new T.Mesh());
      body.add(pivot);
      pivots.push(pivot);
    }
  const gear = new RunningGear(car, pivots, true);
  const w = {
    vehicle: car,
    mode: "garage",
    atmosphere: { reduced: false },
    selection: { stage: "forest" },
    velocity: new T.Vector3(),
    angle: 0,
  };
  car.position.set(-64, 0.08, 55);
  for (let degree = 0; degree <= 360; degree += 3) {
    car.rotation.y = (degree * Math.PI) / 180;
    gear.update(w, 1 / 30, 0, false, false, false);
    assert.equal(shell.castShadow, false);
    shadow.place(car, 0.04, 0, 0, 0.837, 1.33);
    for (const wheel of pivots) {
      const centre = wheel.getWorldPosition(new T.Vector3());
      const point = shadow.mesh.localToWorld(
        new T.Vector3(Math.sign(wheel.position.x) * 0.85, 0, wheel.position.z),
      );
      assert.ok(Math.hypot(centre.x - point.x, centre.z - point.z) < 1e-6);
    }
  }
  w.mode = "race";
  gear.update(w, 1 / 60, 0, false, false, false);
  assert.equal(shell.castShadow, true);
  shadow.place(car, 0.04, 0.12, -0.32, 0.837, 1.33);
  const normal = new T.Vector3(0, 1, 0).applyQuaternion(shadow.mesh.quaternion);
  assert.ok(
    normal.distanceTo(new T.Vector3(-0.12, 1, 0.32).normalize()) < 1e-6,
  );
  car.rotation.set(0, 1.1, 0, "YXZ");
  const surface = (x, z) => (x + 64) * .12 - (z - 55) * .32;
  shadow.sample(car, .837, 1.33, surface);
  const incline = new T.Vector3(0, 1, 0).applyQuaternion(shadow.mesh.quaternion);
  assert.ok(incline.distanceTo(normal) < 1e-6);
  const planted = shadow.mesh.material.opacity;
  car.position.y += 2;
  shadow.sample(car, .837, 1.33, surface);
  assert.ok(shadow.mesh.material.opacity < planted && shadow.mesh.scale.z > 1);
  assert.ok(Math.abs(shadow.mesh.position.y - .036) < 1e-6);
  w.mode = "garage";
  gear.update(w, 1 / 30, 0, false, false, false);
  assert.equal(shell.castShadow, false);
});
test("Dirt, slush and water depend on the driven surface and stay attached until rinsed or reset", () => {
  const run = (stage, weather, hz, verge = false, slip = 0) => {
    const film = new RoadFilm({ stage, weather });
    for (let i = 0; i < hz * 10; i++)
      film.advance(1 / hz, 14, slip, verge, false, false);
    return film;
  };
  const wet = run("forest", "rain", 30),
    dry = run("forest", "clear", 60);
  assert.ok(wet.state.x > dry.state.x);
  assert.ok(dry.state.x > run("mountain", "clear", 60).state.x);
  assert.ok(run("forest", "rain", 60, true).state.x > wet.state.x);
  assert.ok(run("forest", "rain", 60, false, 5).state.x > wet.state.x);
  assert.ok(wet.state.distanceTo(run("forest", "rain", 120).state) < 1e-8);
  const alpine = run("alpine", "snow", 60);
  assert.ok(alpine.state.y > alpine.state.x);
  const before = wet.state.clone();
  wet.advance(0, 15, 4, false, true, false);
  wet.advance(1, 0, 0, false, false, false);
  wet.advance(1, 24, 0, false, true, true);
  assert.deepEqual(before, wet.state);
  wet.advance(0.3, 22, 0, false, true, false);
  assert.ok(wet.state.x < before.x && wet.state.z > 0.9);
  wet.advance(5, 12, 0, true, false, false);
  assert.ok(wet.state.z < 0.7);
  wet.reset();
  assert.deepEqual(wet.state.toArray(), [0, 0, 0.45]);
});

test("Nearby tree placements affect the reflection map and share a single texture across paint and glass", () => {
  const finish = new StageFinish(
    { stage: "forest", weather: "rain" },
    "forest",
    new T.Vector3(0, 1, 0),
    new T.Color(),
    new T.Color(),
  );
  const pixels = finish.map.image.data;
  const centre = 4 * (128 * 256 + 128);
  assert.equal(pixels[centre], 0);
  finish.addProp("grass", 0, 0, 1);
  assert.equal(pixels[centre], 0);
  finish.addProp("beech", 0, 0, 1);
  assert.equal(pixels[centre], 255);
  const plate = new T.MeshPhysicalMaterial(),
    window = new T.MeshStandardMaterial();
  for (const m of [plate, window]) {
    finish.bind(m, m === window);
    const { vertexShader, fragmentShader } = T.ShaderLib.physical;
    const shader = { vertexShader, fragmentShader, uniforms: {} };
    m.onBeforeCompile(shader);
    assert.equal(shader.uniforms.fieldMask.value, finish.map);
    assert.equal(shader.uniforms.roadFilm.value, finish.film.state);
    assert.match(shader.fragmentShader, /vec3 ray=/);
    assert.match(shader.fragmentShader, /float coverage=/);
  }
  assert.notEqual(
    plate.customProgramCacheKey(),
    window.customProgramCacheKey(),
  );
  let count = 0;
  finish.map.addEventListener("dispose", () => count++);
  finish.dispose();
  assert.equal(count, 1);
});

test("Dawn and dusk have opposing low light, with distinct skies in all weather", async () => {
  const { daylight } = await load("daylight");
  for (const stage of ["forest", "alpine", "mountain", "desert"])
    for (const weather of ["clear", "rain", "snow", "haze", "fog"]) {
      const [rise, noon, set, night] = [
        "sunrise",
        "midday",
        "sunset",
        "night",
      ].map((timeOfDay) => daylight({ stage, timeOfDay, weather }));
      assert.ok(rise.direction.x < 0 && set.direction.x > 0);
      assert.ok(
        noon.direction.y > 2 * Math.max(rise.direction.y, set.direction.y),
      );
      assert.ok(rise.sky.b > set.sky.b && set.sun.g < rise.sun.g);
      assert.ok(
        night.environment < rise.environment && night.power < noon.power,
      );
      assert.equal(
        new Set([rise, noon, set, night].map((l) => l.horizon.getHex())).size,
        4,
      );
    }
});

test("Wet-weather wipers sweep out and back while dry blades remain parked", async () => {
  const { sweep } = await load("finish");
  for (const weather of ["clear", "fog", "haze", "wind"])
    assert.equal(sweep(weather, 0.4), 0);
  for (const [weather, hz] of [
    ["rain", 1.28],
    ["snow", 0.81],
  ]) {
    assert.equal(sweep(weather, 0), 0);
    assert.equal(sweep(weather, 0.5 / hz), 1);
    assert.equal(sweep(weather, 1 / hz), 0);
  }
});

test("Tyres and moving rims share the body film and preserve spoke animation", () => {
  const finish = new StageFinish(
    { stage: "forest", weather: "snow" },
    "forest",
    new T.Vector3(0, 1, 0),
    new T.Color(),
    new T.Color(),
  );
  for (const rim of [false, true]) {
    const m = new T.MeshStandardMaterial();
    m.onBeforeCompile = (shader) => {
      shader.uniforms.spinBlur = { value: 0.5 };
    };
    finish.bindWheel(m, rim);
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    m.onBeforeCompile(shader);
    assert.equal(shader.uniforms.roadFilm.value, finish.film.state);
    assert.equal(shader.uniforms.spinBlur.value, 0.5);
    assert.ok(
      shader.fragmentShader.includes(rim ? "wheelPoint.xy" : "wheelPoint.yz"),
    );
  }
  finish.dispose();
});

test("Trackside cameras track smoothly within each shot, slow at jumps and normalise on flat ground", async () => {
  const { ReplayDirector, shower } = await load("director");
  const director = new ReplayDirector();
  const replay = {
    version: 2,
    time: 8,
    samples: Array.from({ length: 33 }, (_, i) => [
      i / 4,
      0,
      i * 3,
      0,
      i === 8 ? 8 : 6,
      0,
      0,
    ]),
  };
  director.prepare(replay, () => 6);
  assert.ok(director.rate(2, 8) < 0.6);
  assert.equal(director.rate(5, 8), 1);
  assert.equal(director.rate(7.9, 8), 1);
  const view = (t) =>
    director.frame(replay, t, new T.Vector3(0, 6, t * 12), 0.48);
  const move=view(1).position.distanceTo(view(2).position);
  assert.ok(move>0 && move<3);
  assert.ok(view(1).position.distanceTo(view(1.016).position)<.05);
  director.prepare(replay,()=>6,undefined,[{x:2.1,z:77,radius:1}]);
  assert.equal(director.moment(0),2);
  assert.ok(Math.abs(director.moment(1)-6.5)<.3);
  assert.equal(director.moment(2),2);
  assert.notDeepEqual(view(1).position, view(4).position);
  for (let i = 0; i < 900; i++)
    assert.ok(shower(i / 10) > 0.43 && shower(i / 10) <= 1);
});

test("The cabinet recognises existing personal bests once per course and keeps Classic separate", async (t) => {
  const { presets } = await load("../rally-core/destinations");
  const { cabinet } = await load("competition");
  const { boardKey } = await import(
    await moduleUrl(resolve("components/rally-core/stages.ts"))
  );
  const saved = globalThis.localStorage;
  t.after(() => {
    globalThis.localStorage = saved;
  });
  const prefix = "pocket-rally-best-" + boardKey(presets.Finland) + "-";
  const storage = new Map([
    [prefix + "0", "12"],
    ["rally2:" + prefix + "0", "24"],
    ["rally2:" + prefix + "3", "23"],
  ]);
  globalThis.localStorage = {
    length: storage.size,
    key: (i) => [...storage.keys()][i],
    getItem: (k) => storage.get(k),
  };
  const records = cabinet();
  assert.equal(records.length, 1);
  assert.equal(records[0].car, 3);
  assert.equal(records[0].level, 0);
});

test("Haze stays at the same depth relative to the driver across replay cuts", async () => {
  const { daylight, followHaze } = await load("daylight");
  const { presets } = await load("../rally-core/destinations");
  const camera = new T.OrthographicCamera();
  const fog = new T.Fog(0xffffff);
  const car = new T.Vector3(64, 15, -40);
  for (const preset of Object.values(presets)) {
    const light = daylight(preset);
    for (const distance of [24, 53.55, 76]) {
      camera.position.copy(car).addScaledVector(new T.Vector3(.6, .8, 0), distance);
      camera.lookAt(car);
      followHaze(fog, camera, car, light.near, light.far);
      assert.ok(fog.near > 0 && fog.far > fog.near);
      assert.ok(Math.abs(fog.near - distance - light.near + 53.55) < 1e-5);
      assert.ok(T.MathUtils.smoothstep(distance, fog.near, fog.far) < .1);
    }
  }
});

test("Mobile shadows change sides at sunset, soften in rain and leave floodlights clear", async () => {
  const { sunlightShadows, groundContacts, shareGroundShade } = await load("undergrowth");
  const { daylight } = await load("daylight");
  const terrain = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial());
  const stamp = groundContacts(terrain, 1);
  const map = terrain.material.aoMap;
  const sample = (timeOfDay, weather) => {
    const light = daylight({stage:"forest", timeOfDay, weather});
    map.image.data.fill(255);
    const cast = sunlightShadows(stamp, light.direction, light.shadow);
    cast("beech",0,0,1,0);
    let left=0, right=0;
    for (let y=384;y<640;y++) for(let x=384;x<640;x++) {
      const value = 255 - map.image.data[y*1024+x];
      if (x<512) left+=value;
      else right+=value;
    }
    return [left,right];
  };
  const dawn=sample("sunrise","clear"), dusk=sample("sunset","clear");
  assert.ok(dawn[1]>dawn[0] && dusk[0]>dusk[1]);
  assert.ok(sample("sunset","rain")[0] < dusk[0]);
  assert.deepEqual(sample("night","clear"),[0,0]);
  const road=new T.Mesh(new T.PlaneGeometry(128,128), new T.MeshStandardMaterial());
  road.rotation.x=-Math.PI/2;
  const lights=road.geometry.attributes.uv.clone();
  road.geometry.setAttribute("uv1",lights);
  shareGroundShade(road,map,1);
  assert.equal(road.material.aoMap,map);
  assert.equal(road.geometry.attributes.uv1,lights);
  assert.equal(road.geometry.attributes.uv2.getY(0),.25);
  road.geometry.dispose();
  road.material.dispose();
  terrain.geometry.dispose();
  terrain.material.dispose();
  map.dispose();
});

const { Air, windScale } = await load("air");

test("Wind follows the terrain and leaves stay still when playback stops", () => {
  const air = new Air();
  const w = {
    vehicle: new T.Group(),
    miniature: { mobile: true },
    mode: "finished",
    velocity: new T.Vector3(),
    selection: { stage: "mountain", weather: "clear" },
  };
  const floor = (x, z) => 14 + x * 0.12 - z * 0.24;
  air.update(w, undefined, 0.5, floor);
  const { mesh } = air;
  const { motion, density } = mesh.geometry.attributes;
  const matrix = new T.Matrix4();
  const kinds = new Set();
  for (let i = 0; i < mesh.count; ++i) {
    mesh.getMatrixAt(i, matrix);
    const { x, y, z } = new T.Vector3().setFromMatrixPosition(matrix);
    assert.ok(y > floor(x, z));
    assert.ok(density.getX(i) > 0);
    kinds.add(motion.getX(i));
  }
  assert.deepEqual(kinds, new Set([1, 2]));
  const frame = mesh.instanceMatrix.array.slice();
  air.update(w, undefined, 0, floor);
  assert.deepEqual(mesh.instanceMatrix.array, frame);
  air.update(w, undefined, 0.25, floor);
  assert.notDeepEqual(mesh.instanceMatrix.array, frame);
});

test("Mobile wind effects stay within budget across quality and weather changes", () => {
  assert.ok(windScale("wind") > windScale("clear"));
  assert.ok(windScale("fog") < windScale("clear"));
  const air = new Air();
  const w = {
    vehicle: new T.Group(),
    miniature: { mobile: true, low: false },
    mode: "race",
    velocity: new T.Vector3(10, 0, 14),
  };
  for (const [stage, weather] of [
    ["desert", "wind"],
    ["forest", "snow"],
    ["mountain", "rain"],
    ["alpine", "clear"],
  ]) {
    w.selection = { stage, weather };
    for (const low of [true, false]) {
      w.miniature.low = low;
      for (let i = 0; i < 24; i++) {
        w.vehicle.position.set(-543 + i * 7, 0, -220 - i * 3);
        air.update(w, undefined, 0.1);
        const { instanceMatrix, count } = air.mesh;
        assert.ok(count <= (low ? 11 : 33));
        if (count) {
          assert.equal(instanceMatrix.updateRanges[0].count, count * 16);
          assert.ok(instanceMatrix.array.every(Number.isFinite));
        }
      }
    }
  }
});

test("Sliding through autumn verges scatters leaves across the path and resets on recovery", () => {
  const air = new Air();
  const w = {
    vehicle: new T.Group(),
    miniature: { mobile: true, low: true },
    mode: "race",
    velocity: new T.Vector3(21, 0, 0),
    angle: 1.2,
    selection: { stage: "mountain", weather: "clear" },
  };
  const step = (distance) => {
    w.vehicle.position.x += 0.35;
    air.update(w, undefined, 1 / 60, () => 8, distance);
  };
  for (let i = 0; i < 20; i++) step(5);
  const count = () => {
    const m = air.mesh.instanceMatrix;
    let leaves = 0;
    for (let i = 0; i < air.mesh.count; i++)
      if (Math.abs(m.array[i * 16] - 0.44) < 0.001) leaves++;
    return leaves;
  };
  assert.equal(count(), 3);
  const m = air.mesh.instanceMatrix.array;
  const sides = [m[14], m[30], m[46]];
  assert.ok(m[13] > 8 && Math.min(...sides) < 0 && Math.max(...sides) > 0);
  for (let i = 0; i < 60; i++) step(-1);
  assert.equal(count(), 0);
  for (let i = 0; i < 20; i++) step(5);
  air.resetScatter();
  step(5);
  assert.equal(count(), 0);
  w.selection.weather = "snow";
  for (let i = 0; i < 20; i++) step(5);
  assert.equal(count(), 0);
});

test("Wheel travel follows a single raised corner, releases in flight and settles after landing", () => {
  const car = new T.Group(), model = new T.Group();
  car.add(model);
  const pivots = [];
  for (const z of [1.33,-1.33]) for (const x of [-.85,.85]) {
    const pivot = new T.Group();
    pivot.position.set(x,.37,z);
    model.add(pivot);
    pivots.push(pivot);
  }
  const gear = new RunningGear(car,pivots,true);
  const world = { mode:"race", vehicle:car, atmosphere:{reduced:false},
    angle:0, velocity:new T.Vector3(), selection:{stage:"forest"} };
  car.position.y = .08;
  const heights = new Float64Array([.12,.04,.04,.04]);
  const step = (flying=false) => gear.update(world,1/60,0,false,flying,false,heights);
  for (let i=0;i<12;i++) step();
  const y = (i) => pivots[i].getWorldPosition(new T.Vector3()).y;
  assert.ok(Math.abs(y(0)-y(1)-.08)<.001);
  assert.ok(Math.abs(y(1)-y(3))<.001);
  for (let i=0;i<24;i++) step(true);
  assert.ok(Math.abs(y(0)-y(1))<.001);
  heights.fill(.04);
  world.crest = {compression:-.075};
  step();
  assert.ok(gear.body.position.y < -.07);
  world.crest.compression = 0;
  for (let i=0;i<45;i++) step();
  assert.ok(Math.abs(gear.body.position.y)<.001);
  gear.reset();
  assert.ok(pivots.every(p=>p.position.y===.37));
});

test("Japan scatters petals in spring, preserves snow and leaves Corsica autumnal", () => {
  const w = {
    vehicle: new T.Group(),
    miniature: { mobile: true, low: false },
    mode: "race",
    velocity: new T.Vector3(0, 0, 18),
    angle: 0,
    selection: { stage: "mountain", region: "japan", weather: "rain", timeOfDay: "night" },
  };
  function kinds() {
    const air = new Air();
    for (let i = 0; i < 15; i++) air.update(w, undefined, 1/60, () => 1, 5);
    const mesh = air.mesh;
    const flow = mesh.geometry.attributes.motion;
    return Array.from({ length: mesh.count }, (_, i) => flow.getX(i));
  }
  const japan = kinds();
  assert.ok(japan.includes(3) && !japan.includes(2));
  assert.equal(japan.filter(k => k === 4).length, 2);
  w.selection.timeOfDay = "midday";
  w.selection.weather = "snow";
  assert.ok(kinds().every(k => k < 3));
  w.selection.weather = "clear";
  w.selection.region = undefined;
  assert.ok(kinds().includes(2) && !kinds().includes(3));
});

test("Night service lights stay local and reflectors respond to the forward cone", async () => {
  const { bakeLights, lightCrowds, reflectivity } = await load("floodlights");
  const map = bakeLights([], 192);
  lightCrowds(map, 192, [{ x: 0, z: 0 }, { x: -96, z: -96 }]);
  const { data, width } = map.image;
  const center = 4 * (width + 1) * width / 2;
  assert.ok(data[center] > data[center+1] && data[center+1] > data[center+2]);
  assert.equal(data[center + 4 * 20], 0);
  assert.equal(data[4 * (width - 1)], 0);
  assert.ok(reflectivity(0, 12, 0, 1) > .9);
  assert.equal(reflectivity(0, 12, 0, -1), 0);
  assert.equal(reflectivity(9, 4, 0, 1), 0);
  assert.equal(reflectivity(32, 0, 1, 0), 0);
  map.dispose();
});

test("World tour reflections include trees beyond the original map edge", () => {
  const finish = new StageFinish(
    { stage: "forest", tour: true, weather: "rain" },
    "forest", new T.Vector3(0, 1, 0), new T.Color(), new T.Color(),
  );
  finish.addProp("beech", 126, 0, 1);
  const shader = { ...T.ShaderLib.physical, uniforms: {} };
  const paint = new T.MeshPhysicalMaterial();
  finish.bind(paint, false);
  paint.onBeforeCompile(shader);
  const span = shader.uniforms.canopySpan.value;
  const col = Math.round((126 / span + 0.5) * 256);
  assert.ok(col < 256 && finish.map.image.data[4 * (128 * 256 + col)] > 0);
  paint.dispose();
  finish.dispose();
});

test("Trackside slides and finishes stay at race speed, with brief water-entry accents", async () => {
  const { ReplayDirector } = await load("director");
  const director = new ReplayDirector();
  const run = {
    time: 22,
    samples: Array.from({ length: 221 }, (_, i) => [i / 10, 0, i * 2, .86, 0, 0, 0]),
  };
  director.prepare(run, () => 0, undefined, [{ x: 2.3, z: 110, radius: 1 }]);
  for (const [t] of run.samples) assert.equal(director.rate(t, run.time), 1);
  director.prepare(run, () => 0, undefined, [], (_x, z) => z % 80 < 8);
  assert.ok(director.rate(4.13, run.time) < .6);
  assert.equal(director.rate(5, run.time), 1);
  // Bound the extra time even on a road covered with puddles.
  let clock = 0, frames = 0;
  while (clock < run.time) {
    clock += director.rate(clock, run.time) / 60;
    frames++;
  }
  assert.ok(frames / 60 < run.time + 1);
  director.prepare(run, () => 0);
  assert.equal(director.rate(4.13, run.time), 1);
});
