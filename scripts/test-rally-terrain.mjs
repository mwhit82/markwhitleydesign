import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import * as T from "three";
import { moduleUrl } from "./rally-test-loader.mjs";

const load = async (name) =>
  import(await moduleUrl(resolve("components", name + ".ts")));
const { terrain } = await load("rally-v2/terrain");
const { fieldMaterials } = await load("rally-v2/field-materials");
const { stagePoints } = await load("rally-core/stages");

test("jump colours and driving heights match mesh triangles out to the stretched edge", () => {
  const selection = {
    stage: "forest",
    track: 1,
    weather: "snow",
    reverse: false,
  };
  const jump = new T.Mesh(
    new T.PlaneGeometry(355, 313, 4, 3),
    new T.MeshStandardMaterial(),
  );
  jump.name = "jump-earth";
  const base = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  const height = terrain(
    {
      selection,
      points: stagePoints(selection),
      root: jump,
      atmosphere: { reserved: () => false },
    },
    base,
    selection.stage,
  );
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  const { position, color, uv } = jump.geometry.attributes;
  assert.equal(jump.material, base.material);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = -position.getY(i);
    ray.ray.origin.set(x, 100, z);
    const hit = ray.intersectObject(base, false)[0];
    assert.ok(Math.abs(hit.point.y - height(x, z)) < 1e-5);
    assert.ok(
      new T.Vector2().fromBufferAttribute(uv, i).distanceTo(hit.uv) < 1e-6,
    );
    const { a, b, c } = hit.face;
    const expected = new T.Vector3();
    for (const [index, weight] of [
      [a, hit.barycoord.x],
      [b, hit.barycoord.y],
      [c, hit.barycoord.z],
    ])
      expected.addScaledVector(
        new T.Vector3().fromBufferAttribute(
          base.geometry.attributes.color,
          index,
        ),
        weight,
      );
    assert.ok(
      expected.distanceTo(new T.Vector3().fromBufferAttribute(color, i)) < 1e-6,
    );
  }
});

function compile(material) {
  const shader = {
    uniforms: {},
    vertexShader: T.ShaderLib.standard.vertexShader,
    fragmentShader: T.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader, {});
  return shader;
}
function setup(weather, wear, mobile) {
  const earth = new T.MeshStandardMaterial();
  const inputs = {
    weather,
    wear,
    mobile,
    reduced: false,
    timeOfDay: "night",
    extent: 1.42,
    wind: { value: 0 },
    driver: { value: new T.Vector3() },
    cloudTime: { value: 0 },
    powder: { value: 0 },
    exposure: { value: new T.Vector3() },
    trail: { value: [] },
  };
  const materials = fieldMaterials(earth, inputs);
  return { earth, inputs, materials };
}

test("wet terrain with tyre wear uses a separate shader variant", () => {
  const wear = new T.DataTexture();
  const { earth, inputs } = setup("rain", wear, true);
  const plain = setup("rain", undefined, true).earth;
  assert.notEqual(earth.customProgramCacheKey(), plain.customProgramCacheKey());
  const { uniforms } = compile(earth);
  assert.equal(uniforms.vergeWear.value, wear);
  assert.equal(uniforms.vergeScale.value, inputs.extent);
  assert.equal(compile(plain).uniforms.vergeWear, undefined);
  assert.equal(uniforms.powder, undefined);
});

test("snow, cloud drift and wind remain live across both material tiers", () => {
  for (const mobile of [false, true]) {
    const { earth, inputs, materials } = setup("snow", undefined, mobile);
    const ground = compile(earth);
    assert.equal(ground.uniforms.powder, inputs.powder);
    assert.equal(ground.uniforms.drift, inputs.cloudTime);
    assert.equal(
      materials.leaf.type,
      mobile ? "MeshLambertMaterial" : "MeshStandardMaterial",
    );
    const { material, shadow } = materials.canopy(new T.Texture(), 0xffffff);
    for (const m of [materials.leaf, material]) {
      const { uniforms } = compile(m);
      assert.equal(uniforms.breeze, inputs.wind);
      assert.equal(uniforms.driver, inputs.driver);
    }
    for (const m of [material, shadow])
      assert.match(compile(m).vertexShader, /mod\(variation,4\.\)/);
  }
});
