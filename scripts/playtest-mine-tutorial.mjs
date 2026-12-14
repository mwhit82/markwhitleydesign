// Exercise the first sale through browser controls. The performance display supplies position.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const out = mkdtempSync(join(tmpdir(), 'first-shift-'));
console.log(out);
const errors = [];
const url = (process.env.SITE_URL || 'http://127.0.0.1:3047') + '/playground/untitled-mine-game';
try {
  for (const mode of ['keyboard', 'touch', 'pad']) {
    const touch = mode === 'touch',
      pad = mode === 'pad';
    const p = await browser.newPage({
      isMobile: touch,
      hasTouch: touch,
      viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      reducedMotion: pad ? 'reduce' : 'no-preference',
    });
    p.setDefaultTimeout(6500);
    p.on('pageerror', (e) => errors.push(e.message));
    const wait = (ms) => p.waitForTimeout(ms);
    const snap = async (name) => {
      await wait(180);
      await p.screenshot({
        path: join(out, mode + '-' + name + '.jpg'),
        quality: 90,
        style: 'output{opacity:0}',
      });
    };
    const btn = (name) => p.getByRole('button', { name, exact: typeof name === 'string' }).first();
    const click = (name) => (touch ? btn(name).tap() : btn(name).click());
    const expectText = async (text) =>
      p
        .getByText(text, { exact: !text.includes('ore') })
        .first()
        .waitFor();
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('mw.mine.v1')));
    await p.goto(url);
    await btn('Play').waitFor({ timeout: 18000 });
    await click('Settings');
    await click('Display');
    await p.getByRole('switch', { name: 'Performance display' }).click();
    await click('Back');
    if (pad)
      await p.evaluate(() => {
        window.pad = {
          index: 0,
          mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
        };
        Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
      });
    const cdp = await p.context().newCDPSession(p);
    const fingers = new Map();
    const send = (type) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] });
    const hold = async (control, down) => {
      const [key, id, index] = {
        stick: ['w', 1, -1],
        jump: ['Space', 2, 0],
        mine: ['f', 3, 7],
        scan: ['c', 4, 8],
        tool: ['2', 5, 5],
        market: ['r', 6, 3],
        alarm: ['e', 7, 2],
        ride: ['Shift', 8, 4],
      }[control];
      if (pad)
        return p.evaluate(
          ([i, v]) => {
            if (i === -1) window.pad.axes[1] = v ? -1 : 0;
            else window.pad.buttons[i].pressed = v;
          },
          [index, down],
        );
      if (!touch) return down ? p.keyboard.down(key) : p.keyboard.up(key);
      if (!down) {
        fingers.delete(id);
        return send('touchEnd');
      }
      const r = await p.locator('[data-control="' + control + '"]').boundingBox();
      const pt = { id, x: r.x + r.width / 2, y: r.y + r.height / 2 };
      fingers.set(id, pt);
      await send('touchStart');
      if (control === 'stick') {
        pt.y -= r.height * 0.4;
        await send('touchMove');
      }
    };
    const press = async (control, ms = 140) => {
      await hold(control, true);
      await wait(ms);
      await hold(control, false);
      await wait(185);
    };
    const until = (z) =>
      p.waitForFunction(
        (z) => Number(document.querySelector('output').dataset.position.split(',')[2]) >= z,
        z,
      );
    try {
      if (pad) {
        await btn('Play').focus();
        await press('jump');
      } else await click('Play');
      await expectText('First shift');
      await btn('Skip tutorial').waitFor();
      if (touch) await btn('Slide').waitFor();
      await snap('start');
      await hold('stick', true);
      await until(4.6);
      await hold('stick', false);
      await expectText('Mine copper with the pickaxe');
      await snap('copper');
      await press('mine', 1120);
      await expectText('1/2 ore');
      await snap('beam');
      if (touch) await press('ride');
      else await hold('ride', true);
      await hold('stick', true);
      if (touch) await until(18.1);
      else await until(19.2);
      await hold('jump', true);
      await until(27.65);
      await hold('jump', false);
      await hold('stick', false);
      if (touch) await press('ride');
      else await hold('ride', false);
      await snap('scan');
      await press('scan');
      await snap('switch');
      await press('tool');
      await snap('drill');
      await press('mine', 1100);
      await expectText('2/2 ore');
      await snap('shop');
      await press('market');
      await snap('sell');
      if (touch) {
        await hold('alarm', true);
        await wait(300);
        assert.equal(await p.getByRole('dialog').count(), 0);
        await hold('alarm', false);
      } else await press('alarm');
      await expectText('Choose a mine');
      await expectText('+65 credits · +16 XP');
      assert.equal(await p.getByRole('dialog').count(), 1);
      await btn(/Old Works/).waitFor();
      await snap('complete');
      const s = await saved();
      assert.equal(s.firstShift, 'complete');
      assert.equal(s.cash, 65);
      assert.equal(s.sales, 1);
      assert.equal(s.xp, 16);
      if (pad) {
        // A single confirm on the focused mine must work without a mouse.
        await press('jump');
      } else {
        await click('Workshop');
        await click(/Swift swing/);
        await click(/Upgrade · 60 cr/);
        await click('Back');
        assert.equal((await saved()).cash, 5);
        await click(/Old Works/);
      }
      await expectText('Cores 0/2');
      await hold('stick', true);
      await until(3);
      await hold('stick', false);
      assert.equal((await saved()).sales, 1);
      if (mode === 'keyboard' && !process.argv.includes('--first-sale')) {
        await hold('stick', true);
        await until(10);
        await hold('stick', false);
        await expectText('Red eye! It saw you.');
        await snap('spotted');
        await expectText('Wardens ignore magic');
        await snap('warden');
        await p.keyboard.down('s');
        await p.waitForFunction(
          () => Number(document.querySelector('output').dataset.position.split(',')[2]) < 2.35,
        );
        await p.keyboard.up('s');
        await wait(250);
        assert.equal((await saved()).wardenTip, false);
        // Two exposed deposits wake the Knocker. Approach the second from the tracks.
        await hold('stick', true);
        await until(5.7);
        await hold('stick', false);
        await press('mine', 1150);
        await hold('stick', true);
        await until(21.15);
        await hold('stick', false);
        await p.keyboard.down('d');
        await p.waitForFunction(
          () => Number(document.querySelector('output').dataset.position.split(',')[0]) > 4.75,
        );
        await p.keyboard.up('d');
        await press('mine', 1320);
        await expectText('Freeze the Knocker');
        await snap('knocker');
        await p.keyboard.press('3');
        await press('mine');
        await expectText('Banish it before it thaws');
        await snap('ice');
        await p.keyboard.press('4');
        await press('mine');
        assert.equal((await saved()).magicTip, false);
      }
      await p.reload();
      await click('Play');
      await expectText('Practice');
      if (touch) await click('Skip tutorial');
      else await p.keyboard.press('k');
      await expectText('Choose a mine');
      await click('Back');
      await click('Controls');
      await click('Replay tutorial');
      await expectText('Practice');
      await click('Pause');
      await click('Skip tutorial');
      assert.equal((await saved()).cash, pad ? 65 : 5);
      console.log(mode, 'passed');
      await p.close();
    } catch (e) {
      console.log(
        mode,
        await p.locator('body').innerText(),
        await p
          .locator('output')
          .getAttribute('data-position', { timeout: 500 })
          .catch(() => ''),
        errors,
      );
      await snap('failure');
      throw e;
    }
  }
  const existing = await browser.newPage({
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
    isMobile: true,
  });
  existing.on('pageerror', (e) => errors.push(e.message));
  await existing.addInitScript(() =>
    localStorage.setItem(
      'mw.mine.v1',
      JSON.stringify({ version: 1, cash: 234, xp: 125, visited: [0], sales: 3 }),
    ),
  );
  await existing.goto(url);
  const tap = (name) => existing.getByRole('button', { name, exact: true }).tap({ timeout: 14000 });
  await tap('Play');
  await existing.getByText('Practice', { exact: true }).waitFor();
  await existing.screenshot({ path: join(out, 'tablet.jpg') });
  await existing.setViewportSize({ width: 844, height: 390 });
  await existing.waitForTimeout(450);
  await existing.screenshot({ path: join(out, 'landscape.jpg') });
  await tap('Skip tutorial');
  await existing.getByText('Choose a mine', { exact: true }).waitFor();
  assert.equal(await existing.evaluate(() => JSON.parse(localStorage.getItem('mw.mine.v1')).cash), 234);
  await existing.close();
  console.log('legacy save passed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
