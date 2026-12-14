// A fresh browser profile. Earn both new destinations without injecting game state.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const out = mkdtempSync(join(tmpdir(), 'wardens-'));
console.log('Output', out);
const browser = await chromium.launch({ channel: 'chrome' });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300));
});
p.setDefaultTimeout(9000);
const btn = (name) => p.getByRole('button', { name }).first();
const click = (name) => btn(name).click();
const wait = (ms) => p.waitForTimeout(ms);
const key = (k) => p.keyboard.press(k, { delay: 60 });
const body = () => p.locator('body').innerText();
const snap = async (name) => {
  await wait(150);
  await p.screenshot({
    path: join(out, name + '.jpg'),
    quality: 89,
    style: 'output{opacity:0!important}',
  });
  console.log(name, (await body()).replaceAll('\n', ' ').slice(0, 142));
};
async function walk(key, axis, delta, target) {
  await p.keyboard.down(key);
  await p.waitForFunction(
    ([axis, delta, target]) =>
      delta * (Number(document.querySelector('output').dataset.position.split(',')[axis]) - target) >= 0,
    [axis, delta, target],
    { timeout: 4500 },
  );
  await p.keyboard.up(key);
  await wait(130);
}
const hunting = () =>
  p.waitForFunction(
    () =>
      document
        .querySelector('output')
        .dataset.patrol.split('|')
        .some((w) => w.split(',')[2] === '1'),
    null,
    { timeout: 12500 },
  );
async function sale() {
  await walk('w', 2, 1, 5.2);
  await p.keyboard.down('f');
  await p.getByText(/Pack 1\//).waitFor();
  await p.keyboard.up('f');
  await key('r');
  await key('e');
  await p.getByText(/Sold for/i).waitFor();
}
async function excavate(dir, z) {
  await walk('w', 2, 1, z - 0.63);
  await key('2');
  await p.mouse.move(700, 410);
  await p.mouse.wheel((dir * Math.PI) / 2 / 0.004, 0);
  await wait(300);
  await snap('seam' + dir);
  await p.keyboard.down('w');
  await p.keyboard.down('f');
  await p.waitForFunction(() => document.body.innerText.includes('Cores 1/'), null, { timeout: 15000 });
  await key('c');
  await snap('relic-scan' + dir);
  await p.waitForFunction(
    ([dir]) =>
      dir * Number(document.querySelector('output').dataset.position.split(',')[0]) >=
      (dir === 1 ? 39 : 40),
    [dir],
    { timeout: 15000 },
  );
  await p.keyboard.up('w');
  await p.keyboard.up('f');
  await snap('vault' + dir);
  await key('Escape');
  await click('Mine map');
  await snap('map' + dir);
  await click('Back');
  await click('Resume');
  await key('r');
  await key('e');
  await p.getByText(/Sold for/i).waitFor();
}
try {
  await p.goto((process.env.SITE_URL || 'http://127.0.0.1:3048') + '/playground/untitled-mine-game');
  await btn(/^Play$/i).waitFor();
  await click('Settings');
  await click('Display');
  await p.getByRole('switch', { name: 'Performance display' }).click();
  await click('Back');
  await click(/^Play$/i);
  await click('Pause');
  await click('Skip tutorial');
  assert(await btn(/Spore Gardens/).isDisabled());
  assert(await btn(/Sunken Ruins/).isDisabled());
  await snap('lift');
  await click(/Old Works/);
  await wait(850);
  await snap('entry');
  await walk('w', 2, 1, 9.95);
  await hunting();
  await snap('hunt');
  await key('4');
  await key('f');
  await snap('bell');
  assert.match(await body(), /Warden ·/i);
  await walk('a', 0, -1, -3.95);
  await snap('refuge');
  assert.match(await body(), /Safe zone/i);
  assert.doesNotMatch(await body(), /Warden ·|Warden tagged/i);
  await key('1');
  await key('r');
  await snap('wall');
  await key('r');
  for (let n = 0; n < 6; n++) {
    await sale();
    await key('r');
  }
  await snap('entrance');
  assert.match(await body(), /Lv 1/i);
  await excavate(1, 22);
  await snap('level2');
  await key('e');
  await click('Colours');
  await click(/Blue raspberry/);
  await click('Hats');
  await click(/Star crown/);
  await click('Patterns');
  await click(/Ripples/);
  await click('Gear');
  await click(/Echo scanner/);
  await btn(/Swift swing/).scrollIntoViewIfNeeded();
  await snap('cosmetics');
  await click('Back');
  await key('Escape');
  await click('Change mine');
  assert(await btn(/Spore Gardens/).isEnabled());
  await click(/Spore Gardens/);
  await wait(1100);
  await snap('garden');
  await key('Escape');
  await click('Workshop');
  assert.match(await body(), /4 upgrade tiers/i);
  await click('Colours');
  await click(/Glow moss/);
  await click('Back');
  await click('Resume');
  await excavate(-1, 24);
  await key('Escape');
  await click('Change mine');
  await snap('level4');
  await click(/Sunken Ruins/);
  await wait(900);
  await snap('ruins');
  await key('Escape');
  await click('Workshop');
  assert.match(await body(), /5 upgrade tiers/i);
  await click('Colours');
  await click(/Royal jelly/);
  await click('Gear');
  await click(/Swift swing/);
  await snap('workshop');
  await click('Back');
  await click('Resume');
  await snap('royal');
  await p.reload();
  await btn(/^Play$/i).waitFor();
  await wait(520);
  await snap('reload');
  await click('Workshop');
  assert.match(await body(), /1\/5/);
  await click('Colours');
  assert.equal(await btn(/Royal jelly/).getAttribute('aria-pressed'), 'true');
  await click('Patterns');
  assert.equal(await btn(/Ripples/).getAttribute('aria-pressed'), 'true');
  await click('Hats');
  assert.equal(await btn(/Star crown/).getAttribute('aria-pressed'), 'true');
  await click('Back');
  await click(/^Play$/i);
  await click('Skip tutorial');
  await click(/Crystal Depths/);
  await wait(1100);
  await snap('crystal');
  assert.deepEqual(errors, []);
  console.log('Patrol, immunity, safe zone, XP, places, cosmetics, tiers and reload passed.');
} catch (e) {
  await snap('failure');
  console.log(errors);
  throw e;
} finally {
  await browser.close();
}
