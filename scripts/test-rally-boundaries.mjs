import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { moduleUrl } from "./rally-test-loader.mjs";

for (const [game, other] of [
  ["rally", "rally-v2"],
  ["rally-v2", "rally"],
]) {
  test(`${game} loads without the other client or its assets`, () => {
    const seen = new Set();
    function visit(file) {
      if (seen.has(file)) return;
      seen.add(file);
      const source = readFileSync(file, "utf8");
      assert.ok(
        !source.includes('"/' + other + "/") &&
          !source.includes("'/" + other + "/") &&
          !source.includes("`/" + other + "/"),
        file,
      );
      for (const { fileName: name } of ts.preProcessFile(source, true, true)
        .importedFiles) {
        if (!name.startsWith(".") && !name.startsWith("@/")) continue;
        const target = name.startsWith("@/")
          ? resolve(name.slice(2))
          : resolve(dirname(file), name);
        const dependency = [
          target + ".ts",
          target + ".tsx",
          target + "/index.ts",
          target,
        ].find(existsSync);
        assert.ok(dependency, `${file} imports missing ${name}`);
        assert.ok(
          !dependency.startsWith(resolve("components", other) + "/"),
          `${file} imports ${name}`,
        );
        if (file.startsWith(resolve("components/rally-core") + "/")) {
          assert.ok(
            !dependency.startsWith(resolve("components", game) + "/"),
            `${file} imports ${name}`,
          );
        }
        if (/\.(tsx?|css)$/.test(dependency)) visit(dependency);
      }
    }
    visit(resolve("app/playground", game, "page.tsx"));
    assert.ok(seen.has(resolve("components", game, "world.ts")));
  });
}

test("V2 audio preloads only rally samples and tolerates a missing engine layer", async (t) => {
  const { RallyAudio } = await import(
    await moduleUrl(resolve("components/rally-v2/audio.ts"))
  );
  const requested = new Set();
  t.mock.method(globalThis, "fetch", async (url) => {
    requested.add(url);
    return new Response(new Uint8Array([1]), {
      status: url.endsWith("3-load.wav") ? 404 : 200,
    });
  });
  const audio = Object.create(RallyAudio.prototype);
  audio.abort = new AbortController();
  const samples = await audio.loadAssets();
  assert.equal(requested.size, 46);
  for (const url of requested) {
    assert.ok(
      url.startsWith("/rally-v2/audio/") && existsSync("public" + url),
      url,
    );
    assert.doesNotMatch(url, /kart|recorded-car-[456]/);
  }
  assert.equal(samples.size, 45);
  assert.ok(samples.has("recorded-car-0-load"));
  assert.ok(!samples.has("recorded-car-3-load"));
});
