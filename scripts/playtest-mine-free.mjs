// Exercise the public controls and read the same performance display a player can enable.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const out = mkdtempSync(join(tmpdir(), 'slime-'));
console.log('Screenshots', out);
const browser = await chromium.launch({ channel: 'chrome' });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300));
});
const click = (name) => p.getByRole('button', { name }).first().click({ timeout: 10000 });
const wait = (ms) => p.waitForTimeout(ms);
const key = (k) => p.keyboard.press(k, { delay: 60 });
const snap = async (name) => {
  await wait(180);
  await p.screenshot({
    path: join(out, name + '.jpg'),
    quality: 93,
    style: 'output {opacity:0 !important}',
  });
  console.log(name, (await p.locator('body').innerText()).replaceAll('\n', ' ').slice(-185));
};
const until = async (axis, x) => {
  await p.waitForFunction(
    ([axis, x]) => Number(document.querySelector('output').dataset.position.split(',')[axis]) >= x,
    [axis, x],
    { timeout: 12000 },
  );
};
const walk = async (k, axis, x) => {
  await p.keyboard.down(k);
  await until(axis, x);
  await p.keyboard.up(k);
  await wait(350);
};
const mine = async (n, t = 1700) => {
  await p.keyboard.down('f');
  await wait(t);
  await p.keyboard.up('f');
  if (n) await p.getByText(new RegExp('Pack ' + n + '/')).waitFor({ timeout: 2400 });
};
const sell = async (name) => {
  await key('r');
  await snap('counter' + name);
  await key('e');
  await p.getByText(/Sold for/i).waitFor({ timeout: 2000 });
  await snap('sale' + name);
  if (name === 'core') {
    assert.match(await p.locator('body').innerText(), /\+30 included/);
    await key('e');
    await click(/Swift swing/);
    await click('Back');
    await snap('upgrade');
  }
  await key('r');
};
try {
  await p.goto((process.env.SITE_URL || 'http://127.0.0.1:3047') + '/playground/untitled-mine-game');
  await p.getByRole('button', { name: 'Play', exact: true }).waitFor();
  await snap('title');
  await click('Settings');
  await click('Display');
  await p.getByRole('switch', { name: 'Performance display' }).click();
  await click('Back');
  await click('Play');
  await click('Pause');
  await click('Skip tutorial');
  for (const [i, name] of [/Old Works/, /Crystal Depths/, /The Hollow/].entries()) {
    await click(name);
    await wait(1200);
    await snap('cave' + i);
    await walk('w', 2, 5.35);
    await snap('mining' + i);
    await mine(1);
    await snap('ore' + i);
    if (i === 0) {
      await p.mouse.wheel(-365, 45);
      await snap('stream');
      await p.mouse.wheel(365, -45);
      await wait(220);
      await walk('w', 2, 20.75);
      await p.mouse.wheel(393, 0);
      await wait(230);
      await walk('w', 0, 4.85);
      await mine(2);
      await snap('monster');
      await key('3');
      await wait(260);
      await mine(0, 100);
      await snap('ice');
      await key('4');
      await wait(230);
      await mine(0, 110);
      await snap('echo');
      await p.getByText(/banished/i).waitFor({ timeout: 1200 });
      await key('2');
      await p.keyboard.down('w');
      await p.keyboard.down('f');
      await until(0, 12);
      await snap('drill');
      await p.getByText(/Cores 1\/2/).waitFor({ timeout: 12000 });
      await p.keyboard.up('w');
      await p.keyboard.up('f');
      await snap('core');
      await sell('core');
      await key('1');
      await walk('w', 2, 5.35);
      await mine(1);
      await snap('renewed');
    }
    await sell(String(i));
    await key('Escape');
    await click('Change mine');
  }
  await p.reload();
  await p.getByRole('button', { name: 'Play', exact: true }).waitFor();
  await click('Minerals');
  await snap('book');
  assert.match(await p.locator('body').innerText(), /1\/3 galleries/i);
  assert.deepEqual(errors, []);
  console.log('All sales, exploration, magic and reload passed.');
} catch (e) {
  await snap('failure');
  console.log(errors);
  throw e;
} finally {
  await browser.close();
}
