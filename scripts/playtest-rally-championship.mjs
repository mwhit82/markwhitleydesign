// Run against a local production build. Supply RALLY_PLAYWRIGHT when Playwright
// is installed outside the repo. Scores never leave this test browser.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { moduleUrl } from "./rally-test-loader.mjs";
const { chromium } = createRequire(import.meta.url)(
  process.env.RALLY_PLAYWRIGHT || "playwright",
);
const { validateRun, replayAgrees } = await import(
  await moduleUrl(resolve("lib/rally/validation.ts"))
);
const port = Number(process.env.PORT || 3000);
const presets = [
  [402, 690, 0],
  [844, 390, 1],
  [820, 1080, 2],
  [1280, 760, 3],
  [390, 760, 0],
];
const [width, height, car] = presets[Number(process.argv[2] || 0)];
const mobile = width < 1000;
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    deviceScaleFactor: mobile ? 3 : 1,
    reducedMotion: width === 820 ? "reduce" : "no-preference",
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(25000);
  const errors = [],
    scores = [],
    starts = new Map();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/rally/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    let body = { entries: [], total: 0 };
    if (url.searchParams.get("leg") === "7") body = { rank: 1, leader: Number(url.searchParams.get("ms")) / 1000 };
    if (req.method() === "POST") {
      const data = req.postDataJSON();
      if (url.pathname.endsWith("/start")) {
        body = { run: randomUUID() };
        starts.set(body.run, { ...data, at: Date.now() });
      } else {
        const start = starts.get(data.run);
        const valid =
          !!start &&
          start.championship &&
          start.car === car &&
          validateRun(
            start.selection,
            data.time,
            data.trace,
            (Date.now() - start.at) / 1000,
            true,
          ) &&
          replayAgrees(
            data.replay,
            start.selection,
            car,
            data.time,
            data.trace,
          );
        scores.push({
          valid,
          time: data.time,
          leg: start?.selection.region ?? start?.selection.stage,
        });
        body = { saved: true, counted: true };
      }
    }
    await route.fulfill({ json: body });
  });
  // Expose the local world only inside this page, without any product test flag.
  // Use the same held keys as the keyboard sampler and never move the vehicle.
  await page.route("**/chunks/*.js*", async (route) => {
    const response = await route.fetch(),
      code = await response.text();
    await route.fulfill({
      response,
      body: code.replace(
        /this.contact.place\((\w+).vehicle,/,
        "this.contact.place((window.rallyTest=$1).vehicle,",
      ),
    });
  });
  // Exercise the actual copy action without touching the system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => { window.tourCopy = text; } },
    });
  });
  await page.goto(`http://127.0.0.1:${port}/playground/rally-v2?diagnostics=1`);
  const click = (name) => page.getByRole("button", { name }).first().click();
  const launch = page.locator("[data-start-cue]:enabled");
  await launch.waitFor();
  await page.waitForFunction(() => !!window.rallyTest);
  if (car) {
    await page.evaluate((i) => window.rallyTest.choose(i), car);
    await page.waitForFunction(
      (i) => window.rallyTest.selected === i && !!window.rallyTest.vehicle,
      car,
    );
    await launch.waitFor();
  }
  await click(/Race modes/);
  await page.locator('[data-mode-name="Championship"]').click();
  await page.locator("[data-launch]").click();
  for (let i = 0; i < 7; i++) {
    await page.waitForSelector("[data-mode=race]");
    const result = await page.evaluate(
      () =>
        new Promise((done, fail) => {
          const w = window.rallyTest,
            start = performance.now();
          function tick() {
            if (w.mode !== "race") {
              w.keys.clear();
              done({
                clean: w.cleanRun,
                gates: w.checkpoint,
                total: w.checkpoints.length,
                metrics: w.performanceSession.tourReport().split("\n").at(-1),
              });
              return;
            }
            if (performance.now() - start > 85000) {
              fail(new Error("Stage timeout"));
              return;
            }
            const pos = w.vehicle.position,
              v = w.velocity.length();
            const index = w.nearest(pos.x, pos.z).index;
            const point = (n) =>
              w.points[Math.min(w.points.length - 1, index + n)];
            const ahead = point(Math.round(6 + v * 0.25)),
              bend = point(27);
            const yaw = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
            const err = Math.atan2(
              Math.sin(w.angle - yaw),
              Math.cos(w.angle - yaw),
            );
            const dyaw = Math.atan2(bend.x - ahead.x, bend.z - ahead.z) - yaw;
            const target = Math.max(
              11,
              32 - 17 * Math.abs(Math.sin(dyaw)) - Math.abs(err) * 9,
            );
            for (const [key, on] of [
              ["ArrowRight", err > 0.09],
              ["ArrowLeft", err < -0.09],
              ["ArrowUp", v < target],
              ["ArrowDown", v > target + 3],
            ])
              if (on) w.keys.add(key);
              else w.keys.delete(key);
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        }),
    );
    console.log(result.metrics);
    assert.ok(result.clean);
    assert.equal(result.gates, result.total);
    if (i < 6) {
      await click(/^Next stage/);
      await launch.waitFor();
      assert.equal(await page.locator("[data-season-garage]").count(), 0);
      await launch.click();
    }
  }
  await page.getByLabel("Race results", { exact: true }).waitFor();
  assert.equal(await page.locator("[data-tour-card]").count(), 0);
  await click(/Championship results/);
  await page.getByText("World tour winner!", { exact: true }).waitFor();
  if (width !== 820) await page.locator("[data-victory]").waitFor();
  await page.getByLabel("Championship complete", { exact: true }).waitFor();
  await click(/^Copy report$/);
  const report = await page.evaluate(() => window.tourCopy);
  assert.match(report, /7\/7 stages captured/);
  assert.match(report, /First → last/);
  assert.match(report, /Worst intervals/);
  for (const field of ["load ms", "scenery + foliage", "vehicle ", "audio ",
    "shaders ", "peak weather particles", "countdown → GO"]) {
    assert.equal(report.split(field).length - 1, 7, field);
  }
  assert.doesNotMatch(report, /https?:\/\//);
  await click(/Standings/);
  await click(/Back to tour/);
  await click(/Japan stage details/);
  await click(/Watch replay/);
  await click(/Back to results/);
  await click(/Championship results/);
  assert.equal(await page.locator("[data-victory]").count(), 0);
  await click(/Main menu/);
  await launch.waitFor();
  console.table(scores);
  assert.equal(scores.length, 7);
  assert.ok(scores.every((s) => s.valid));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
