import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { moduleUrl } from "./rally-test-loader.mjs";
import ts from "typescript";
import * as crypto from "node:crypto";

const load = async (name) => import(await moduleUrl(resolve(name + ".ts")));
const stages = await load("components/rally-core/stages");
const { SeasonalSound, playlist } = await load("components/rally-v2/sound");
const selection = {
  stage: "forest",
  track: 1,
  reverse: false,
  weather: "rain",
  timeOfDay: "sunrise",
};

test("A fresh race advances the playlist, pausing preserves it and every track is licensed", async () => {
  const credits = await readFile("public/rally-v2/music.txt", "utf8");
  const music = new SeasonalSound(selection);
  const seen = new Set();
  let last;
  for (let j = 0; j < playlist.length * 2; j++) {
    music.changeMode("countdown", true);
    const current = music.index;
    assert.notEqual(current, last);
    last = current;
    assert.ok(!seen.has(current));
    seen.add(current);
    if (seen.size === playlist.length) seen.clear();
    music.changeMode("race");
    music.changeMode("paused");
    music.changeMode("race");
    assert.equal(music.index, current);
    music.changeMode("paused");
  }
  music.changeMode("garage");
  assert.equal(music.index, -1);
  assert.ok(playlist.length >= 5);
  for (const { file, name } of playlist) {
    assert.ok(credits.includes(name.split(" · ")[1]));
    const bytes = await readFile("public/rally-v2/" + file + ".m4a");
    assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
    assert.ok(bytes.length < 3000000);
  }
  assert.equal(credits.match(/freemusicarchive.org/g).length, 4);
  assert.equal(credits.match(/opengameart.org/g).length, 3);
});
test("all eight V2 cars have an embedded livery, garage LOD and four named axles", async () => {
  for (let i = 0; i < 8; i++) {
    const b = await readFile("public/rally-v2/cars/" + i + ".glb");
    const model = JSON.parse(
      b.subarray(20, 20 + b.readUInt32LE(12)).toString(),
    );
    assert.ok(b.length < 550000 && model.images[0].bufferView !== undefined);
    assert.equal(
      model.nodes.filter((x) =>
        /^wheel_(front|rear)_(left|right)$/.test(x.name),
      ).length,
      4,
    );
    for (const part of [
      "garage_detail",
      "headlamp",
      "taillamp",
      "reverse_lamp",
    ])
      assert.ok(model.nodes.some((x) => x.name.startsWith(part)));
  }
});

// Exercise the real HTTP handlers and trace validator with an isolated store.
// The Python fixtures run the Redis Lua itself.
test("V2 clean runs, weekly and personal ranks, leader replay and one-time submission stay separate from Classic", async () => {
  const tokens = new Map(),
    board = new Map();
  const fakeStore = {
    configured: () => true,
    sameOrigin: () => true,
    player: async () => "driver",
    rateLimit: async () => true,
    async redis(cmd, key, ...args) {
      if (cmd === "SET") {
        const token = JSON.parse(args[0]);
        token.started -= 70000;
        tokens.set(key, JSON.stringify(token));
        return "OK";
      }
      if (cmd === "GET") return tokens.get(key);
      if (cmd === "EVAL") {
        if (args[0] === 1) return board.get(args[1]) || [];
        const [, token, ...rest] = args;
        if (!tokens.delete(token)) return 0;
        for (const b of rest.slice(0, args[0] - 1))
          board.set(b, [String(rest.at(-5)), rest.at(-4), rest.at(-3)]);
        return 1;
      }
      const data = board.get(key.replace(/:info$/, ""));
      if (cmd === "ZRANGE") return data ? ["driver", data[0]] : [];
      if (cmd === "ZCARD") return data ? 1 : 0;
      if (cmd === "ZRANK") return data ? 0 : null;
      if (cmd === "HMGET") return [data[1]];
      if (cmd === "HGET") return data[1];
      if (cmd === "ZSCORE") return data[0];
      throw Error(cmd);
    },
  };
  const imports = {
    competition: await load("components/rally-v2/competition"),
    store: fakeStore,
    stages,
    "node:crypto": crypto,
    edition: await load("lib/rally/edition"),
    period: await load("lib/rally/period"),
    validation: await load("lib/rally/validation"),
    replay: await load("components/rally-core/replay"),
  };
  async function route(name) {
    const js = ts.transpileModule(
      await readFile("app/api/rally/" + name + "/route.ts", "utf8"),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
        },
      },
    ).outputText;
    const api = {};
    new Function("exports", "require", js)(
      api,
      (key) => imports[key.split("/").at(-1)],
    );
    return api;
  }
  const start = await route("start"),
    scores = await route("leaderboard"),
    ghost = await route("ghost");
  const post = (body) =>
    new Request("https://local.test/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  const edition = "v2",
    car = 0;
  const { run } = await (
    await start.POST(post({ edition, car, selection }))
  ).json();
  assert.ok(run && tokens.has("rally2:run:" + run));
  const points = stages.stagePoints(selection);
  const time = 65,
    trace = points.map((p, i) => [i / 10, p.x, p.z]);
  const replay = {
    version: 2,
    time,
    selection,
    car,
    samples: trace.map((row) => [...row, 0, 0.08, 0, 0]),
  };
  const payload = { edition, run, name: "Test Driver", time, trace, replay };
  assert.equal(
    (await scores.POST(post({ ...payload, edition: "classic" }))).status,
    400,
  );
  assert.equal((await scores.POST(post(payload))).status, 200);
  assert.equal((await scores.POST(post(payload))).status, 400);
  assert.equal(board.size, 4);
  assert.ok([...board.keys()].every((k) => k.startsWith("rally2:")));
  const url =
    "https://local.test/?" + new URLSearchParams({ ...selection, car });
  assert.equal((await (await scores.GET(new Request(url))).json()).total, 0);
  const rank = await (
    await scores.GET(new Request(url + "&edition=v2"))
  ).json();
  assert.equal(rank.me.rank, 1);
  assert.equal(
    (await (await ghost.GET(new Request(url + "&edition=v2"))).json()).replay
      .time,
    time,
  );
  const challenge=url+"&edition=v2&period=weekly&rank=1&time=65&name=Test+Driver";
  assert.equal((await (await ghost.GET(new Request(challenge))).json()).replay.time,time);
  assert.equal((await ghost.GET(new Request(challenge+"&allCars=1"))).status,200);
  assert.equal((await ghost.GET(new Request(challenge.replace("65","66")))).status,409);
  assert.equal((await ghost.GET(new Request(challenge.replace("rank=1","rank=-1")))).status,400);
  assert.equal((await (await ghost.GET(new Request(url))).json()).replay, null);
});

test("Daily resets at London midnight and always picks a valid course and car", async () => {
  const { daily, matches } = await load("components/rally-v2/competition");
  assert.equal(daily(new Date("2026-07-01T23:00:00Z")).date, "2026-07-02");
  assert.equal(daily(new Date("2026-12-01T23:00:00Z")).date, "2026-12-01");
  for (let i = 0; i < 365; i++) {
    const d = daily(new Date(Date.UTC(2026, 0, i + 1)));
    assert.ok(
      stages.validSelection(d.selection) &&
        stages.compatibleCar(d.selection, d.car),
    );
    assert.ok(matches(d.selection, d.car, d));
    assert.ok(
      !matches({ ...d.selection, reverse: !d.selection.reverse }, d.car, d),
    );
  }
});
test("Tour resumes in order with the same car and saves aggregate and splits", async (t) => {
  const { recordFinish, profile, tourStage } = await load(
    "components/rally-v2/competition",
  );
  const { presets } = await load("components/rally-core/destinations");
  const values = new Map(),
    old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  });
  let i = 0;
  for (const selection of Object.values(presets)) {
    const w = {
      selection,
      selected: 3,
      startBest: null,
      sectorGates: [12, 25],
      flightTime: 1,
    };
    assert.equal(tourStage(selection), ++i);
    if (i > 1)
      assert.ok(!recordFinish({ ...w, selected: 1 }, 38, [], true).advanced);
    const report = recordFinish(w, 38, [], true);
    assert.equal(report.times.length, i);
    assert.deepEqual(report.sectors, [12, 13, 13]);
    assert.equal(profile().times.length, i);
  }
  assert.equal(profile().bestTotal, 266);
  const retry = recordFinish({
    selection: Object.values(presets)[0], selected: 3, startBest: 38,
    sectorGates: [10, 27], flightTime: 0,
  }, 39, [], false);
  assert.deepEqual(retry.ideal, [10, 13, 12]);
});
test("Auto preserves capped 30 fps detail but steps down for an overloaded GPU", async () => {
  const { MobileBudget } = await load("components/rally-v2/mobile");
  for (const gpu of [0, 12, 32]) {
    const budget = new MobileBudget();
    let tier = 1;
    for (let i = 0; i < 100; i++) tier = budget.sample(1 / 30, tier, gpu);
    assert.equal(tier > 1, gpu === 32);
  }
});
