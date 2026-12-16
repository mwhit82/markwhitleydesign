import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";

const load = async (name) =>
  import(await moduleUrl(resolve("components", name + ".ts")));
const { FieldVisibility, Scatter } = await load("rally-v2/field-visibility");

function field(xs, mobile = true) {
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    xs.length,
  );
  xs.forEach((x, i) => {
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, 0));
    mesh.setColorAt(i, new T.Color(i / xs.length, 0, 0));
  });
  const cell = {
    mesh,
    x: 0,
    z: 0,
    detail: true,
    count: xs.length,
    shadow: true,
    scatter: new Scatter(mesh),
  };
  const visibility = new FieldVisibility(
    mobile,
    [cell],
    new T.BufferGeometry(),
  );
  const camera = new T.OrthographicCamera(-10, 10, 10, -10);
  const car = new T.Vector3();
  return { mesh, camera, car, visibility };
}

test("stationary field keeps uploads idle and camera movement updates transforms and tints together", () => {
  const { mesh, camera, car, visibility } = field([0, 30]);
  visibility.update(car, false, camera);
  assert.equal(mesh.count, 1);
  const versions = () => [
    mesh.instanceMatrix.version,
    mesh.instanceColor.version,
  ];
  const initial = versions();
  visibility.update(car, false, camera);
  visibility.invalidate();
  visibility.update(car, false, camera);
  assert.deepEqual(versions(), initial);
  camera.position.x = 30;
  visibility.update(car, false, camera);
  assert.equal(mesh.count, 1);
  assert.equal(mesh.instanceMatrix.array[12], 30);
  assert.equal(mesh.instanceColor.array[0], 0.5);
  assert.deepEqual(
    versions(),
    initial.map((v) => v + 1),
  );
  visibility.update(car, false);
  assert.equal(mesh.count, 2);
  visibility.update(car, false, camera);
  assert.equal(mesh.count, 1);
});

test("mobile ground cover uses different speed thresholds to avoid detail flicker", () => {
  const { mesh, camera, car, visibility } = field(
    Array.from({ length: 10 }, (_, i) => i),
  );
  const count = (speed, low = false) => {
    visibility.update(car, low, camera, new T.Vector3(speed, 0, 0));
    return mesh.count;
  };
  assert.deepEqual(
    [count(22), count(24), count(22), count(20), count(20, true), count(20)],
    [10, 5, 5, 10, 2, 10],
  );
});

test("desktop keeps full ground cover at speed and extends the leading edge only", () => {
  const { mesh, camera, car, visibility } = field([-18, 0, 1, 18], false);
  visibility.update(car, false, camera, new T.Vector3(30, 0, 0));
  assert.equal(mesh.count, 3);
  assert.equal(mesh.instanceMatrix.array[12], 0);
  assert.equal(mesh.instanceMatrix.array[44], 18);
});

test("mobile foliage reduces only edge density and keeps stable colours and transforms", () => {
  const { mesh } = field(
    Array.from({ length: 80 }, (_, i) => (i % 2 ? 10 : 1)),
  );
  const scatter = new Scatter(mesh, false, true);
  const projection = new T.Matrix4().makeScale(0.1, 0.1, 0.1);
  scatter.select(projection, 1);
  assert.ok(mesh.count > 40 && mesh.count < 80);
  let close = 0;
  for (let i = 0; i < mesh.count; i++) {
    const x = mesh.instanceMatrix.array[i * 16 + 12];
    const id = Math.round(mesh.instanceColor.array[i * 3] * 80);
    assert.equal(x, id % 2 ? 10 : 1);
    if (x === 1) close++;
  }
  assert.equal(close, 40);
  const version = mesh.instanceMatrix.version;
  scatter.select(projection, 1);
  assert.equal(mesh.instanceMatrix.version, version);
});

test("adaptive edge thinning recovers at rest and preserves the centre", () => {
  const { mesh, car, camera } = field(Array.from({ length: 100 }, (_, i) => i % 2 ? 7 : 1));
  const scatter = new Scatter(mesh, false, true);
  const visibility = new FieldVisibility(true, [
    { mesh, scatter, detail: true, count: 100, x: 0, z: 0, shadow: false },
  ], new T.BufferGeometry());
  const select = (pressure) => {
    visibility.update(car, false, camera, undefined, pressure);
    const xs = Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]);
    assert.equal(xs.filter((x) => x === 1).length, 50);
    return xs;
  };
  const full = select(false);
  const reduced = select(true);
  assert.ok(reduced.length < full.length);
  assert.deepEqual(select(true), reduced);
  assert.deepEqual(select(false), full);
});

test("only the previously padded side delays a moving camera refresh", () => {
  const { car, camera, visibility } = field([0, 10, -10]);
  const speed = new T.Vector3(16, 0, 0);
  visibility.update(car, false, camera, speed);
  const start = visibility.revision;
  car.x = camera.position.x = 1.5;
  visibility.update(car, false, camera, speed);
  assert.equal(visibility.revision, start);
  car.x = camera.position.x = -1.5;
  visibility.update(car, false, camera, speed.negate());
  assert.equal(visibility.revision, start + 1);
});

test("wide rock batches retain visible edges while skipping offscreen flat mesas", () => {
  const geometry = new T.BoxGeometry(24, 2, 2);
  geometry.computeBoundingSphere();
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 2);
  mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(19, 0, 0));
  mesh.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 17, 0));
  for (let i = 0; i < 2; i++) mesh.setColorAt(i, new T.Color());
  const scatter = new Scatter(mesh, true, false, true);
  const camera = new T.OrthographicCamera(-10, 10, 10, -10);
  scatter.select(camera.projectionMatrix, 1);
  assert.equal(mesh.count, 1);
  assert.equal(mesh.instanceMatrix.array[12], 19);
  scatter.select(camera.projectionMatrix, 1, 0, 0.3);
  assert.equal(mesh.count, 2);
});
