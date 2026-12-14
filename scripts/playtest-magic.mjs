import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { moduleUrl } from './rally-test-loader.mjs';
const s = await import(await moduleUrl(resolve('components/hallowseve26/simulation.ts')));
const { chromium } = createRequire(import.meta.url)(process.env.HALLOWS_PLAYWRIGHT || 'playwright');
const loop = Number(process.argv[2] || 1),
  touch = loop === 4;
const dir = '/tmp/magic-' + loop;
await mkdir(dir, { recursive: true });
// Late-game fixture. All interactions after loading go through the public game UI.
const g = s.newGame();
g.day = 12;
g.intro = 3;
g.tip = null;
g.phase = 'won';
g.pending = [];
g.enemies = [];
g.finalSiegeWon = true;
for (const c of g.camps) {
  c.cleared = true;
  c.hp = 0;
}
s.continueKingdom(g);
g.village.spirit = 5000;
g.village.coins = 500;
g.village.auto = true;
g.stock = { wood: 500, stone: 500, planks: 500, toys: 500 };
for (const kind of ['station', 'carousel', 'workshop', 'rink', 'deer', 'maze', 'cocoa']) {
  const p = kind === 'station' ? { x: -7, z: 6 } : s.suggestedSite(g, kind);
  assert.ok(p && s.place(g, kind, p.x, p.z), kind + ' ' + g.message);
  g.buildings.at(-1).progress = 1;
}
if (touch && process.env.TEST_DEFEAT) {
  g.buildings.find((b) => b.kind === 'hearth').hp = 1;
  g.troops = [];
  g.santa.recovering = 500;
}
assert.ok(s.loadGame(s.saveGame(g)), 'invalid fixture');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({
  viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 800 },
  hasTouch: touch,
  reducedMotion: touch ? 'reduce' : 'no-preference',
});
page.on('response', (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url());
});
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !errors.includes(m.text())) {
    console.log('Console', m.text().slice(0, 400));
    errors.push(m.text());
  }
});
page.on('pageerror', (e) => errors.push(e.stack || e.message));
page.setDefaultTimeout(9000);
const click = async (name) => {
  const button = page.getByRole('button', { name, exact: typeof name === 'string' }).first();
  await (touch ? button.tap() : button.click());
};
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => {
  await wait(450);
  await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 88 });
};
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('hallowseve26-save-v4')));
const menu = async (section) => {
  await click('Magic');
  await click(section);
};
const tap = async (x, y) => {
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await wait(250);
};
try {
  await page.goto((process.env.SITE_URL || 'http://127.0.0.1:3261') + '/playground/hallowseve26', {
    timeout: 60000,
  });
  await page.evaluate((raw) => localStorage.setItem('hallowseve26-save-v4', raw), s.saveGame(g));
  await page.reload();
  await click(/^Continue/);
  await wait(1200);
  await shot('holiday');
  if (loop === 1) {
    await page.getByRole('button', { name: 'Magic', exact: true }).focus();
    await page.keyboard.press('Enter');
    await shot('book');
    await click(/^Decorate/);
    await click(/^Lantern/);
    await tap(800, 518);
    await tap(850, 490);
    await shot('lanterns');
    await click('Done');
    assert.ok((await read()).village.book.marks.length);
    await page.reload();
    await click(/^Continue/);
    await wait(800);
    await menu(/^Memories/);
    await shot('memory');
    await click(/^Visitor scrapbook/);
    await shot('album');
    await page.keyboard.press('Escape');
    assert.ok((await read()).village.book.marks.length);
  } else if (loop === 2) {
    for (const [i, name] of [
      /^Grand Christmas/,
      /^Tree of/,
      /^North Pole/,
      /^Crystal Ice/,
      /^Aurora Observatory/,
      /^Santa’s Flying/,
      /^Grand Toy/,
      /^Kingdom Above/,
    ].entries()) {
      await menu(/^Wonders/);
      await click(name);
      await click(/^Enchant /);
      await shot('project' + i);
    }
    await menu(/^Celebrate/);
    await click(/^New Year/);
    await shot('fireworks');
    assert.equal((await read()).village.book.built.length, 8);
    await page.getByLabel('Game speed').selectOption('16');
    await wait(4000);
    await page.getByLabel('Game speed').selectOption('1');
    await menu(/^Celebrate/);
    await click(/^Northern Lights/);
    await shot('aurora');
    assert.equal((await read()).village.book.party, 4);
  } else if (loop === 3) {
    await menu(/^Wonders/);
    await click(/^North Pole/);
    await click(/^Enchant /);
    await menu(/^Specialists/);
    await click(/^Pippin/);
    await shot('specialist');
    await menu(/^Railway/);
    await click(/^Lay track/);
    await shot('station');
    await tap(330, 460);
    await tap(375, 570);
    await shot('line');
    await click('Done');
    console.log('route', (await read()).village.book.route);
    await menu(/^Railway/);
    await click(/^Freight/);
    await click(/^Ride along/);
    await wait(12000);
    await shot('train');
    await click(/^Leave train/);
    await click('Magic');
    assert.ok((await read()).village.book.trips);
  } else {
    await click('Magic');
    await shot('book');
    await click(/^Explore/);
    await click(/^Sugarpine/);
    await shot('land');
    await menu(/^Midnight/);
    await click(/^Witches/);
    await shot('trial');
    await click('Start optional challenge');
    await wait(1200);
    await shot('battle');
    assert.equal((await read()).village.book.trial, 1);
    await page.getByLabel('Game speed').selectOption('16');
    if (process.env.TEST_DEFEAT) {
      await page.getByRole('button', { name: 'Return to peaceful kingdom' }).waitFor({ timeout: 40000 });
      await click('Return to peaceful kingdom');
    } else {
      await page.getByText('Holiday 2', { exact: true }).first().waitFor({ timeout: 40000 });
    }
    await shot(process.env.TEST_DEFEAT ? 'retry' : 'return');
    const restored = await read();
    assert.equal(restored.phase, 'day');
    assert.deepEqual(restored.village.book.lands, [0]);
    assert.equal(restored.village.book.medals[1], process.env.TEST_DEFEAT ? 0 : 1);
    assert.deepEqual(
      restored.buildings.map((b) => b.id),
      g.buildings.map((b) => b.id),
    );
  }
  assert.deepEqual(errors, []);
  console.log('Passed', loop, (await read()).village.book);
} catch (err) {
  await shot('error');
  console.error(errors, await page.locator('body').innerText());
  throw err;
} finally {
  await browser.close();
}
