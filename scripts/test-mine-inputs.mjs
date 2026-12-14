// Chrome emulation for simultaneous touch contacts and the standard Gamepad layout.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const out = mkdtempSync(join(tmpdir(), 'mine-inputs-'));
console.log('Screenshots', out);
const b = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  for (const device of ['touch', 'pad']) {
    const p = await b.newPage({
      hasTouch: device === 'touch',
      isMobile: device === 'touch',
      viewport: device === 'touch' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 360));
    });
    const sleep = (t) => p.waitForTimeout(t),
      snap = async (name) => p.screenshot({ path: join(out, name + '.jpg'), quality: 92 }),
      ready = async () =>
        p.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 18000 });
    const read = async () =>
      p.evaluate(() => {
        const o = document.querySelector('output');
        return [o?.dataset.position?.split(',').map(Number), o?.dataset.roll, document.body.innerText];
      });
    const tap = async (name) => p.getByRole('button', { name }).first().tap({ timeout: 4000 });
    await p.goto('http://127.0.0.1:' + (process.env.PORT || 3047) + '/playground/untitled-mine-game');
    await ready();
    await sleep(650);
    if (device === 'touch') {
      await snap('title-touch');
      await tap('Workshop');
      const section = p.getByRole('group', { name: 'Section' });
      for (const [width, height] of [
        [390, 844],
        [844, 390],
        [820, 1180],
      ]) {
        await p.setViewportSize({ width, height });
        await sleep(250);
        const bar = await section.boundingBox();
        for (const name of ['Gear', 'Colours', 'Hats', 'Patterns']) {
          await tap(name);
          const active = section.getByRole('button', { name, pressed: true });
          await active.waitFor({ timeout: 2000 });
          assert(Math.abs((await section.boundingBox()).y - bar.y) < 1, name + ' moved the tabs');
          const clipped = await p
            .getByRole('dialog')
            .locator('button')
            .evaluateAll((buttons) =>
              buttons
                .filter((button) => {
                  const r = button.getBoundingClientRect();
                  return (
                    r.top < 0 ||
                    r.left < 0 ||
                    r.bottom > innerHeight ||
                    r.right > innerWidth ||
                    r.width < 44 ||
                    r.height < 44
                  );
                })
                .map((button) => button.innerText),
            );
          assert.deepEqual(clipped, [], name + ' controls at ' + width);
        }
      }
      await tap('Back');
      await p.setViewportSize({ width: 390, height: 844 });
      await tap('Settings');
      await snap('settings');
      await tap('Display');
      await p.getByRole('switch', { name: 'Performance display' }).tap();
      await tap('Back');
      await tap('Play');
      await tap('Skip tutorial');
      await tap('Back');
      await tap('Play');
      await p.getByText('Practice', { exact: true }).waitFor();
      await tap('Skip tutorial');
      await tap(/Old Works/);
      await sleep(700);
      await snap('start-touch');
      const cdp = await p.context().newCDPSession(p);
      const fingers = new Map(),
        send = async (type) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] });
      const point = async (control) => {
        let b = await p.locator('[data-control="' + control + '"]').boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      const down = async (id, pt) => {
        fingers.set(id, { ...pt, id });
        await send('touchStart');
      };
      const move = async (id, pt) => {
        fingers.set(id, { ...pt, id });
        await send('touchMove');
      };
      const up = async (id) => {
        fingers.delete(id);
        await send('touchEnd');
      };
      const stick = { x: 132, y: 463 };
      await down(2, await point('mine'));
      await sleep(170);
      fingers.clear();
      await send('touchCancel');
      await sleep(550);
      assert.equal(await p.locator('output').getAttribute('data-swing'), '0');
      await down(1, stick);
      await sleep(110);
      const floating = await point('stick');
      assert(Math.hypot(stick.x - floating.x, stick.y - floating.y) < 2);
      await move(1, { x: stick.x - 10, y: stick.y - 46 });
      await sleep(880);
      await up(1);
      await sleep(185);
      console.log('touch moved', await read());
      await down(2, await point('mine'));
      await sleep(1360);
      await up(2);
      await sleep(160);
      await snap('mined');
      assert.match((await read())[2], /Pack 1/);
      await down(3, { x: 222, y: 360 });
      await move(3, { x: 285, y: 366 });
      await sleep(200);
      await up(3);
      assert((await read())[0][3] > 0.1);
      await down(3, { x: 285, y: 366 });
      await move(3, { x: 222, y: 360 });
      await up(3);
      await p.setViewportSize({ width: 844, height: 390 });
      await sleep(700);
      await snap('wide');
      const joy = await point('stick');
      await down(1, joy);
      await move(1, { x: joy.x, y: joy.y - 52 });
      await down(2, await point('ride'));
      await sleep(140);
      await sleep(230);
      await snap('ride');
      await down(3, await point('jump'));
      await sleep(210);
      console.log('ride jump', await read());
      await snap('jump');
      assert((await read())[0][1] > 1.1);
      fingers.clear();
      await send('touchEnd');
      await tap('Pause');
      await sleep(210);
      await snap('paused');
      await tap('Mine map');
      await tap(/Foundry/);
      await sleep(180);
      assert.match((await read())[2], /Foundry/i);
      await sleep(1050);
      const z = (await read())[0][2];
      await sleep(300);
      assert(Math.abs((await read())[0][2] - z) < 0.2);
      await p.setViewportSize({ width: 820, height: 1024 });
      await sleep(400);
      await snap('tablet');
      const tablet = await point('stick');
      const waitFor = async (test) => {
        const stop = Date.now() + 12000;
        while (Date.now() < stop) {
          const v = await read();
          if (test(v)) return;
          await sleep(35);
        }
        throw Error('Touch route stalled ' + JSON.stringify(await read()));
      };
      await down(1, tablet);
      await move(1, { x: tablet.x, y: tablet.y - 63 });
      await waitFor(([pos]) => pos[2] >= 21.25);
      await up(1);
      await sleep(280);
      await down(1, tablet);
      await move(1, { x: tablet.x + 62, y: tablet.y });
      await down(2, await point('mine'));
      await waitFor(([pos]) => pos[0] > 12);
      await tap('Scan');
      await snap('drill-touch');
      await waitFor(([, , text]) => text.includes('Cores 1/2'));
      await up(1);
      await up(2);
      await snap('core-touch');
      await tap(/Switch/);
      await sleep(230);
      assert.match((await read())[2], /Drill/i);
      await tap('Shop');
      await sleep(230);
      await snap('counter-touch');
      await tap('Sell');
      await sleep(240);
      assert.match((await read())[2], /Sold for/i);
      await tap('Gear');
      await sleep(180);
      assert.match((await read())[2], /Swift swing/i);
      await snap('workshop-touch');
      await tap('Back');
      await tap('Return');
      await sleep(230);
      assert.match((await read())[2], /Pack 0/);
      await p.close();
    } else {
      const settings = p.getByRole('button', { name: 'Settings' });
      await settings.focus();
      await p.keyboard.press('Enter');
      await p.getByRole('dialog', { name: 'Settings' }).waitFor();
      await p.keyboard.press('Shift+Tab');
      assert(
        await p.getByRole('button', { name: 'Back' }).evaluate((e) => e === document.activeElement),
      );
      await p.keyboard.press('Shift+Tab');
      assert(
        await p
          .getByRole('switch')
          .last()
          .evaluate((e) => e === document.activeElement),
      );
      await p.keyboard.press('Escape');
      assert(await settings.evaluate((e) => e === document.activeElement));
      await p.getByRole('button', { name: 'Play', exact: true }).focus();
      await p.evaluate(() => {
        window.pads = [
          {
            mapping: 'standard',
            index: 0,
            axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
          },
        ];
        Object.defineProperty(navigator, 'getGamepads', { value: () => window.pads });
      });
      const press = async (i, ms = 120) => {
        await p.evaluate((i) => (window.pads[0].buttons[i].pressed = true), i);
        await sleep(ms);
        await p.evaluate((i) => (window.pads[0].buttons[i].pressed = false), i);
        await sleep(130);
      };
      const axis = async (i, v) => p.evaluate(([i, v]) => (window.pads[0].axes[i] = v), [i, v]);
      await press(0);
      assert.match(await p.locator('body').innerText(), /First shift/i);
      await press(15);
      assert.match(await p.locator('body').innerText(), /Choose a mine/i);
      await press(0);
      await sleep(720);
      await snap('pad');
      await press(12);
      assert.match((await read())[2], /Mine map/i);
      await press(1);
      await axis(1, -1);
      await sleep(890);
      await axis(1, 0);
      await press(7, 1180);
      console.log('pad mine', await read());
      assert.match((await read())[2], /Pack 1/);
      await press(8);
      await press(5);
      assert.match(await p.locator('[data-active="true"]').innerText(), /Drill/i);
      await press(3);
      assert.match((await read())[2], /Sell for/i);
      await press(2);
      assert.match((await read())[2], /Sold for/i);
      await press(3);
      assert.match((await read())[2], /Pack 0/);
      await press(9);
      await press(12);
      await press(0);
      await press(13);
      await press(0);
      await press(13);
      await press(13);
      await press(13);
      await press(14);
      assert.equal(await p.locator('input[name="music"]').inputValue({ timeout: 2000 }), '50');
      await press(1);
      await press(13);
      await press(0);
      await axis(1, -1);
      await p.evaluate(() => (window.pads[0].buttons[4].pressed = true));
      await sleep(600);
      await press(0);
      await snap('pad-jump');
      await sleep(850);
      await press(0);
      await sleep(720);
      await snap('pad-gate');
      await sleep(270);
      await snap('pad-roll');
      await sleep(330);
      await snap('pad-out');
      await sleep(120);
      await snap('pad-tuck');
      await p.evaluate(() => (window.pads = []));
      await sleep(280);
      console.log('disconnect', await read());
      assert.match((await read())[2], /Paused/i);
      await p.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log('input smoke passed');
} finally {
  console.log('errors', errors);
  await b.close();
}
