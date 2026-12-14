import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const out = mkdtempSync(join(tmpdir(), 'mine-map-'));
console.log(out);
const browser = await chromium.launch({ channel: 'chrome' });
const names = ['Frostline', 'Honeycomb', 'Storm Forge', 'Coral Rift', 'Starfall'];
const errors = [];
try {
  for (const [j, name] of names.entries()) {
    const [width, height] = process.argv.includes('--art')
      ? [1100, 680]
      : [
          [390, 844],
          [820, 1180],
          [1440, 900],
          [844, 390],
          [1280, 800],
        ][j];
    const touch = width <= 844;
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      colorScheme: j % 2 ? 'dark' : 'light',
    });
    p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => {
      console.error(e.message.slice(0, 180));
      errors.push(e.message);
    });
    if (j)
      await p.addInitScript(() =>
        localStorage.setItem('mw.mine.v1', JSON.stringify({ version: 1, xp: 500, quality: 'High' })),
      );
    const click = async (name) => {
      const b = p.getByRole('button', { name, exact: typeof name === 'string' }).first();
      await (touch ? b.tap() : b.click());
    };
    const shot = async (tag) => p.screenshot({ path: join(out, j + tag + '.jpg') });
    const sleep = (t) => p.waitForTimeout(t);
    const hold = async (k, t) => {
      await p.keyboard.down(k);
      await sleep(t);
      await p.keyboard.up(k);
    };
    try {
      await p.goto((process.env.SITE_URL || 'http://127.0.0.1:3170') + '/playground/untitled-mine-game');
      await click('Play');
      await click('Skip tutorial');
      await click('New mines');
      await sleep(420);
      if (!process.argv.includes('--art')) {
        const ok = await p.evaluate(async (i) => {
          const img = new Image();
          img.src = '/mine/shaft-' + i + '.jpg';
          await img.decode();
          return img.naturalWidth > 0;
        }, 5 + j);
        assert(ok);
      }
      await shot('lift');
      await click(new RegExp(name));
      await sleep(1450);
      await shot('spawn');
      console.log(name, (await p.locator('body').innerText()).slice(0, 110));
      if (process.argv.includes('--art')) {
        await p.screenshot({
          path: 'public/mine/shaft-' + (5 + j) + '.jpg',
          clip: { x: 100, y: 12, width: 900, height: 460 },
          quality: 82,
          style: '[class*="hud"]{display:none!important}',
        });
        continue;
      }
      if (touch) await click('Inventory and mine map');
      else await p.keyboard.press(j === 2 ? 'i' : 'm');
      await p.getByRole('img', { name: /Shaft map/ }).waitFor();
      await shot('map');
      const bounds = await p.getByRole('dialog').boundingBox();
      assert(
        bounds.y >= 0 && bounds.y + bounds.height <= height && bounds.width <= width,
        'Map fits ' + width,
      );
      const pin = ['Snowdrift', 'Waxworks', 'Dynamo', 'Shallows', 'Orbit'][j];
      await click(new RegExp(pin));
      await sleep(200);
      await hold('w', 800);
      await hold('f', 1550);
      await shot('haul');
      const body = await p.locator('body').innerText();
      console.log(body.slice(0, 170));
      assert.match(body, /Pack 1/);
      await p.keyboard.press('i');
      await p.getByText(/× 1/).first().waitFor();
      const rich = ['Aquamarine', 'Citrine', 'Cobalt', 'Spinel', 'Alexandrite'][j];
      await click(new RegExp(rich + ' ×'));
      await sleep(250);
      assert.match(await p.locator('body').innerText(), new RegExp(rich));
      await shot('tracking');
      await p.keyboard.press('r');
      await sleep(400);
      await p.keyboard.press('e');
      await sleep(350);
      assert.match(await p.locator('body').innerText(), /Sold for/i);
      console.log(name, 'sold');
    } catch (e) {
      await shot('error');
      console.log(String(e).slice(0, 300));
      errors.push(name);
    } finally {
      await p.close();
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
