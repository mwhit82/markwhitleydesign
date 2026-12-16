import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { moduleUrl } from "./rally-test-loader.mjs";
const load = async (name) =>
  import(await moduleUrl(resolve("components", name + ".ts")));
const { ResultSession } = await load("rally-v2/result-session");
const { startRun } = await load("rally-v2/score");
const { readBest, saveBest, personalReplay } = await load(
  "rally-v2/personal-best",
);
const {
  loadControls,
  saveControls,
  driverAlias,
  readPreference,
  savePreference,
} = await load("rally-v2/preferences");
const { presets } = await load("rally-core/destinations");

const world = {
  selection: presets.Finland,
  selected: 0,
  recoveryPenalty: 0,
  flightTime: 1,
  startBest: null,
  sectorGates: [8, 16],
};
const trace = [
  [0, 0, 0],
  [24, 1, 1],
];
const eligible = { eligible: true, reasons: [] };
const response = (data) => ({ ok: true, json: async () => data });
function storage(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  return data;
}

test("Delayed scores cannot replace a new attempt or consume its token", async (t) => {
  storage(t);
  const requests = [],
    states = [];
  const old = Promise.withResolvers(),
    posting = Promise.withResolvers(),
    done = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    assert.equal(body.edition, "v2");
    if (url.endsWith("/start"))
      return response({ run: body.championship ? "old" : "new" });
    if (body.run === "old") {
      posting.resolve();
      return old.promise;
    }
    return response({ saved: true });
  });
  const session = new ResultSession((s) => {
    states.push(s);
    if (s.save?.status === "saved") done.resolve();
  });
  session.start(world, true);
  session.finish(world, "First Driver", 24, trace, undefined, eligible);
  await posting.promise;
  const stale = states.at(-1).result;
  session.start(world, false);
  session.finish(world, "Next Driver", 25, trace, undefined, eligible);
  session.finish(world, "Next Driver", 25, trace, undefined, eligible);
  await done.promise;
  old.resolve(response({ saved: false }));
  await new Promise((resolve) => setImmediate(resolve));
  await session.publish(stale);
  assert.equal(states.at(-1).result.time, 25);
  assert.equal(states.at(-1).save.status, "saved");
  assert.deepEqual(
    requests.filter((r) => r.run).map((r) => [r.name, r.run]),
    [
      ["First Driver", "old"],
      ["Next Driver", "new"],
    ],
  );
});

test("A failed submission can retry without duplicating the local trophy or career totals", async (t) => {
  const data = storage(t);
  let posts = 0,
    current;
  const failure = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async (url) =>
    url.endsWith("/start")
      ? response({ run: "one" })
      : response({ saved: ++posts > 1 }),
  );
  const session = new ResultSession((s) => {
    current = s;
    if (s.save?.status === "failed") failure.resolve();
  });
  session.start(world, false);
  session.finish(world, "Test Driver", 24, trace, undefined, eligible);
  await failure.promise;
  assert.deepEqual(current.report.sectors, [8, 8, 8]);
  await session.publish(current.result);
  assert.equal(current.save.status, "saved");
  assert.equal(posts, 2);
  assert.equal(JSON.parse(data.get("rally2:career:1")).stages, 1);
});

test("Offline, practice and free play never post a score", async (t) => {
  storage(t);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    throw Error("Offline");
  });
  assert.equal(
    await startRun(
      { ...world.selection, yard: { path: [], features: 1 } },
      0,
      false,
    ),
    null,
  );
  const done = Promise.withResolvers();
  let current;
  const session = new ResultSession((s) => {
    current = s;
    if (s.save?.status === "offline") done.resolve();
  });
  session.start(world, false);
  session.finish(world, "Test Driver", 24, trace, undefined, eligible);
  await done.promise;
  assert.ok(current.report);
  session.start(world, false);
  session.finish(
    { ...world, recoveryPenalty: 1.5 },
    "Test Driver",
    25,
    [],
    undefined,
    { eligible: false, reasons: ["missed-checkpoint"] },
  );
  assert.equal(current.result.penalty, 1.5);
  assert.equal(current.report, undefined);
  assert.equal(current.save, undefined);
  assert.deepEqual(calls, ["/api/rally/start", "/api/rally/start"]);
});

test("Control migration preserves explicit sensitivity, rejects broken settings and isolates Classic", (t) => {
  const data = storage(t);
  data.set("rally-controls", "original");
  savePreference("rally-controls", "broken");
  assert.equal(loadControls().sensitivity, 1.05);
  savePreference("rally-controls", JSON.stringify({ sensitivity: 1 }));
  assert.equal(loadControls().sensitivity, 1.05);
  saveControls({ steering: "arrows", sensitivity: 1, haptics: true });
  assert.equal(loadControls().sensitivity, 1);
  assert.ok(loadControls().haptics);
  assert.equal(data.get("rally-controls"), "original");
  assert.equal(driverAlias(), readPreference("name"));
});

test("Personal bests require matching car, time and board, even with corrupted storage", (t) => {
  storage(t);
  const replay = {
    version: 1,
    time: 24,
    car: 0,
    selection: world.selection,
    samples: [
      [0, 0, 0, 0],
      [24, 1, 1, 0],
    ],
  };
  saveBest(world, 24, replay);
  assert.equal(readBest(world), 24);
  assert.deepEqual(personalReplay({ ...world, best: 24 }), replay);
  assert.equal(personalReplay({ ...world, best: 23 }), null);
  assert.equal(readBest({ ...world, selected: 1 }), null);
  assert.equal(readBest({ ...world, selection: presets.Japan }), null);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw Error("Unavailable");
    },
  });
  assert.equal(readBest(world), null);
  assert.equal(personalReplay(world), null);
  assert.equal(loadControls().sensitivity, 1.05);
  assert.doesNotThrow(() => saveBest(world, 24, replay));
});

test("Tour retries restore the original token and drain in race order after a lost response", async t=>{
  const data=storage(t);
  const url=await moduleUrl(resolve("components/rally-v2/tour-sync.ts"));
  const queue=await import(url+"#first");
  const seen=[];
  t.mock.method(globalThis,"fetch",async(_,options)=>{
    const {run}=JSON.parse(options.body);
    seen.push(run);
    if(seen.length===1)throw Error("response lost");
    return response({saved:true,counted:run!=="invalid"});
  });
  const leg=run=>({run:Promise.resolve(run),time:24,trace});
  assert.equal(await queue.submitLeg(leg("first"),"Driver"),false);
  assert.equal(JSON.parse(data.get("rally2:pending-tour-v1")).length,1);
  const resumed=await import(url+"#second");
  assert.equal(await resumed.submitLeg(leg("second"),"Driver"),true);
  assert.deepEqual(seen,["first","first","second"]);
  assert.equal(await resumed.submitLeg(leg("invalid"),"Driver"),"unranked");
  await resumed.flushTour();
  assert.equal(seen.length,4);
  assert.equal(data.get("rally2:pending-tour-v1"),"[]");
});

test("Championship retries keep one fastest split per stage, including the finale", async t => {
  storage(t);
  const { recordFinish, profile, targets } = await load("rally-v2/competition");
  const stages = Object.values(presets);
  const run = (index, time, retry, selected = 0) =>
    recordFinish({ ...world, selection: stages[index], selected }, time, trace, true, retry);
  assert.equal(run(0, 25, true).advanced, false);
  const times = [];
  for (const [index, stage] of stages.entries()) {
    const [gold, silver, bronze] = targets(stage);
    const first = run(index, bronze, false);
    assert.equal(first.level, 2);
    assert.equal(first.canRetry, true);
    assert.equal(run(index, gold, true, 1).advanced, false);
    const improved = run(index, silver, true);
    assert.equal(improved.canRetry, true);
    times.push(silver);
    assert.deepEqual(improved.times, times);
    const slower = run(index, bronze, true);
    assert.equal(slower.keptTime, silver);
    assert.deepEqual(slower.times, times);
    const fastest = run(index, gold, true);
    times[index] = gold;
    assert.equal(fastest.canRetry, false);
    assert.deepEqual(fastest.times, times);
    assert.deepEqual(profile().times, times);
    if (index) assert.equal(run(index - 1, gold, true).advanced, false);
  }
  assert.equal(profile().bestTotal, times.reduce((a,b)=>a+b,0));
  const fresh = run(0, 30, false);
  assert.deepEqual(fresh.previous, times);
  assert.deepEqual(fresh.times, [30]);
});

test("A new Finland finish replaces only partial tour splits and locks the garage car", async t => {
  storage(t);
  const { profile, recordFinish } = await load("rally-v2/competition");
  const stages = Object.values(presets);
  const finish = (stage, selected, cup = true, retry = false) =>
    recordFinish({ ...world, selection: stages[stage], selected }, 25, trace, cup, retry);
  for (let i = 0; i < 7; i++) finish(i, 0);
  finish(0, 0);
  finish(1, 0);
  const before = profile();
  assert.deepEqual(finish(0, 1, false).times, [25, 25]);
  assert.equal(finish(0, 1, true, true).advanced, false);
  const start = finish(0, 1);
  assert.ok(start.advanced);
  assert.deepEqual(start.times, [25]);
  assert.deepEqual(start.previous, before.previous);
  assert.equal(profile().bestTotal, before.bestTotal);
  assert.equal(profile().car, 1);
  assert.equal(finish(1, 0).advanced, false);
  assert.deepEqual(finish(1, 1).times, [25, 25]);
});
