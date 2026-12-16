import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { moduleUrl } from './rally-test-loader.mjs';
import assert from 'node:assert/strict';
const sim = await import(await moduleUrl(resolve('components/hallowseve26/simulation.ts')));
const { chromium } = createRequire(import.meta.url)(process.env.HALLOWS_PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const touch of [false, true]) {
    const width = touch ? 844 : 1280,
      height = touch ? 390 : 800;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: touch ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const wait = (ms) => page.waitForTimeout(ms);
    const shot = (name) => page.screenshot({ path: '/tmp/orders-' + width + '-' + name + '.jpg', quality: 86 });
    const button = async (name) => {
      const el = page.getByRole('button', { name, exact: typeof name === 'string' }).first();
      await (touch ? el.tap() : el.click());
    };
    const body = () => page.locator('body').innerText();
    const menu = page.getByRole('group', { name: 'Map actions' });
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('hallowseve26-save-v4')));
    const tap = async (x, z, y = 0) => {
      const scale = Math.min(width / 28, height / 19);
      const px = width / 2 + ((x - z) * scale) / Math.sqrt(2);
      const py = height / 2 + ((x + z) * 0.442 - (sim.heightAt(x, z) + y) * 0.781) * scale;
      await (touch ? page.touchscreen.tap(px, py) : page.mouse.click(px, py));
      await wait(350);
      console.log(width, x, z, (await body()).split('16×').at(-1).slice(0, 180));
    };
    page.setDefaultTimeout(6000);
    try {
      const g = sim.newGame();
      g.phase = 'day';
      g.intro = 3;
      g.tip = null;
      g.tipQuiet = 100;
      g.pending = [];
      g.day = 2;
      g.village.nextTrain = 100;
      await page.goto((process.env.SITE_URL || 'http://127.0.0.1:3275') + '/playground/hallowseve26', {
        timeout: 60000,
      });
      await page.evaluate((raw) => localStorage.setItem('hallowseve26-save-v4', raw), sim.saveGame(g));
      await page.reload();
      await button(/^Continue/);
      await wait(1200);
      await shot('start');
      await tap(-4, 4, 0.85);
      await shot('elf');
      assert.match(await body(), /Tap a destination/);
      assert.equal(await menu.count(), 0);
      await tap(2.5, 5.5, 1);
      await shot('mine');
      await menu.getByRole('button', { name: 'Mine' }).click();
      assert.equal((await read()).elves.find((e) => e.id === g.elves[2].id).assignment.depositId, 4);
      await tap(3, 8, 0.7);
      await shot('reverse');
      await button('Mine');
      assert.equal((await read()).elves.filter((e) => e.assignment?.depositId === 4).length, 2);
      await tap(-1, 4, 0.85);
      await tap(5, 1);
      await shot('santa');
      await button('Shield');
      assert.equal((await read()).santa.arrival, 'blessing');
      await tap(5, -3);
      await shot('ground');
      await button('Send elf');
      assert.ok((await read()).elves.some((e) => e.destination));
      await tap(-4, 1, 0.85);
      await tap(5, 4);
      await shot('guard');
      await button('Guard');
      assert.deepEqual((await read()).troops[0].order.target, { x: 5, z: 4 });
      await button('Orders');
      await wait(300);
      await shot('squad');
      await page.getByLabel('Save squad').selectOption('0');
      await button('Deselect');
      await tap(2.5, 5.5, 1);
      await button('Details');
      await button('Close building details');
      await tap(-7, 6);
      await menu.getByRole('button', { name: 'Guard' }).click();
      await shot('summon');
      await button('Nearest');
      assert.equal(
        (await read()).troops.filter((t) => t.order.target.x === -7 && t.order.target.z === 6).length,
        1,
      );
      await tap(6, -2);
      await button('Send Santa');
      await menu.getByRole('button', { name: 'Cheer' }).click();
      assert.equal((await read()).santa.arrival, 'cheer');
      await tap(-2, 5, 0.85);
      await tap(6, 5);
      await button('Build here');
      await button('Choose a site');
      await button('Build');
      const save = await read();
      assert.equal(save.elves.find((e) => e.id === g.elves[5].id).assignment.buildingId, save.buildings.at(-1).id);
      assert.deepEqual(errors, []);
      console.log('PASS', width);
    } catch (e) {
      await shot('failed');
      console.error(errors, await body());
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
