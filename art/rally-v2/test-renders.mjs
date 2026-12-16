import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("all four Unity outputs are 4K", async () => {
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    const image = await readFile("art/rally-v2/" + season + ".png");
    assert.equal(image.readUInt32BE(16), 3840);
    assert.equal(image.readUInt32BE(20), 2160);
  }
});
