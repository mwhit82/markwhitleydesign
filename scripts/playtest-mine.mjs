// Real browser inputs, no teleporting or injected progression. Run against a local production build.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { moduleUrl } from './rally-test-loader.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const { levels, layout, centre, floor, coreQuota } = await import(
  await moduleUrl(resolve('lib/mine/simulation.ts'))
);
const hollow = process.argv.includes('--hollow');
const survey = hollow || process.argv.includes('--survey');
const first = hollow ? 2 : 0;
const end = hollow ? 3 : levels.length;
const rare = !process.argv.includes('--recovery'),
  port = Number(process.env.PORT || 3047);
const out = fs.mkdtempSync(join(tmpdir(), 'mine-play-'));
console.log('Playtest output', out);
const log = (...items) => {
  console.log(...items);
  fs.appendFileSync(join(out, 'run.txt'), items.join(' ') + '\n');
};
{
  const b = await chromium.launch({ channel: 'chrome' }),
    p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('response', (r) => {
    if (r.status() >= 400) log(r.status(), r.url());
  });
  p.on('pageerror', (e) => log(e));
  p.on('console', (m) => {
    if (m.type() === 'error') log(m.text().slice(0, 400));
  });
  let held = [],
    frame = '';
  const sleep = (t) => p.waitForTimeout(t),
    snap = async (name) => p.screenshot({ path: join(out, name + '.jpg'), quality: 89 });
  const click = async (name) => p.getByRole('button', { name }).first().click({ timeout: 5000 });
  const keys = async (...next) => {
    for (const k of held) if (!next.includes(k)) await p.keyboard.up(k);
    for (const k of next) if (k && !held.includes(k)) await p.keyboard.down(k);
    held = next.filter(Boolean);
  };
  const sense = async () => {
    const [pos, text, info] = await p.evaluate(() => {
      const o = document.querySelector('output');
      return [o?.dataset.position, document.body.innerText, o?.innerText];
    });
    if (frame !== info) {
      frame = info;
      log(frame);
    }
    const [x, y, z, yaw, enemy] = (pos || '').split(',').map(Number);
    return { x, y, z, yaw, enemy, text };
  };
  try {
    await p.goto('http://127.0.0.1:' + port + '/playground/untitled-mine-game');
    await p.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 17000 });
    await sleep(1400);
    await snap('title');
    await click('Settings');
    await click('Display');
    await p.getByRole('switch', { name: 'Performance display' }).click();
    await click('Back');
    await click('Play');
    await click('Pause');
    await click('Skip tutorial');
    await click(hollow ? /The Hollow/ : /Old Works/);
    await sleep(1200);
    for (let i = first; i < end; i++) {
      const g = layout(i),
        l = levels[i];
      log('Starting', l.name);
      await snap('spawn' + i);
      let picture = false,
        lastJump = 0,
        miss = !rare,
        fall = false,
        shot = false;
      const path = (z) => {
        let x = centre(i, z);
        for (const r of g.rock) {
          const d = Math.abs(z - r.z);
          if (d < 7) {
            const dir = Math.sign(centre(i, r.z) - r.x);
            const off = dir * 1.52 + centre(i, r.z);
            x += (off - x) * Math.min(1, (7 - d) / 4);
          }
        }
        return x;
      };
      const travel = async (goal, mining = false, chase = false) => {
        let t = Date.now(),
          slow = 0,
          prev = 0,
          tries = 0,
          stuck = 0;
        while (Date.now() - t < 23000) {
          const { x, y, z, text, enemy } = await sense();
          if (/Caught!|Retry escape/i.test(text)) {
            await keys();
            return 'caught';
          }
          if (/Haul secured|All depths clear|Main menu/i.test(text)) {
            await keys();
            return 'clear';
          }
          const dir = chase ? -1 : 1,
            d = dir * (goal.z - z);
          if (!chase && Math.hypot(x - goal.x, z - goal.z) < 1.86) {
            await keys();
            await sleep(180);
            if (mining) {
              const before = (await sense()).text;
              log('mining', i, Math.round(z), Math.round(x), before.match(/Pack.*/)?.[0]);

              await p.mouse.move(1000, 780);
              await p.mouse.down();
              await sleep(goal.kind === 2 ? 1920 : 1680);
              await p.mouse.up();
              const a = await sense();
              log(a.text.match(/Pack.*/)?.[0], a.text.match(/\+ .*/)?.[0]);
              if (!shot) {
                await snap('dig' + i);
                shot = true;
              } else if (before.includes('1/')) {
                await snap('warning' + i);
              }
            }
            return 'done';
          }
          if (!chase && (y < floor(i, z) - 0.92 || text.includes('Jump or go around')) && !fall) {
            fall = true;
            miss = false;
            log('fell at', z);
            await keys();
            await sleep(480);
            continue;
          }
          if (Math.abs(z - prev) < 0.08) slow++;
          else slow = 0;
          prev = z;
          let tx = d < 6 && !chase ? goal.x : path(z + dir * 2.3);
          if (chase && z < 10) tx = 0;
          if (slow > 16 && d > 4) {
            stuck = Date.now() + 440;
            tries++;
            slow = 0;
            log('stuck', x, z, tx);
          }
          if (stuck > Date.now()) tx = x + (tries % 2 ? 1 : -1) * 5;
          const dx = (tx - x) * dir;
          const gap = g.gaps.find((h) => (h.z - z) * dir < 4.82 && (h.z - z) * dir > 1.9);
          const jump = gap && Date.now() - lastJump > 720 && !miss;
          if (jump) {
            lastJump = Date.now();
            log('jump', z.toFixed(1));
          }
          if (!chase && fall && z > g.gaps[0].z + 1) miss = false;
          const keylist = [
            d > 1.05 ? 'w' : d < -1.05 && !chase ? 's' : '',
            dx > 0.84 ? 'd' : dx < -0.84 ? 'a' : '',
            d > 6 || chase || g.gates.some((c) => Math.abs(c - z) < 2.6) ? 'Shift' : '',
            jump ? 'Space' : '',
          ];
          if (chase && z < 4) keylist[0] = 'w';
          await keys(...keylist);
          if (chase && !picture && z < l.depth - 6) {
            picture = true;
            await snap('race' + i);
          }
          if (chase && enemy - z < 1.65) {
            await keys();
            await sleep(950);
          }
          await sleep(49);
        }
        throw Error('stalled going to ' + JSON.stringify(goal) + ' ' + JSON.stringify(await sense()));
      };
      async function align(z) {
        await keys();
        await sleep(180);
        for (let j = 0; j < 48; j++) {
          const dz = z - (await sense()).z;
          if (Math.abs(dz) < 0.38) break;
          await keys(dz > 0 ? 'w' : 's');
          await sleep(48);
          if (Math.abs(dz) < 1.3) {
            await keys();
            await sleep(160);
          }
        }
        await keys();
        await sleep(270);
      }
      async function dig(r) {
        const across = r.dir === 1 ? 'd' : 'a',
          back = r.dir === 1 ? 'a' : 'd';
        const rich = survey && r.exit;
        await align(r.z + (rich ? 2.8 : 0));
        await snap('fork' + i + r.name);
        const yaw = survey ? (r.dir * Math.PI) / 2 / 0.004 : 0;
        if (yaw) {
          await p.mouse.move(960, 540);
          await p.mouse.wheel(yaw, 0);
          await sleep(380);
          await snap('face' + i + r.name);
        }
        if (survey) await p.keyboard.press('2');
        await keys(yaw ? 'w' : across, 'f');
        let shot = false;
        const stop = Date.now() + 18000;
        while (Date.now() < stop) {
          const v = await sense();
          if (!shot && (v.x - r.origin) * r.dir > 10) {
            await snap('cut' + i + r.name);
            shot = true;
          }
          if ((v.x - r.x) * r.dir > -0.9) break;
          await sleep(69);
        }
        await keys();
        if (survey) await p.keyboard.press('1');
        if (yaw) {
          await p.mouse.wheel(-yaw, 0);
          await sleep(280);
          if (rich) await align(r.z);
        }
        await sleep(330);
        const v = await sense();
        log('Reached', r.name, v.x, v.z, v.text.replaceAll('\n', ' '));
        await snap('core' + i + r.name);
        assert(Math.abs(v.x - r.x) < 2, 'Failed to dig into ' + r.name);
        if (rare && r.exit) {
          await keys('w');
          const deadline = Date.now() + 5100;
          while ((await sense()).z < r.exit - 0.62 && Date.now() < deadline) await sleep(46);
          await keys();
          await sleep(240);
          const pos = await sense();
          assert(Math.abs(pos.z - r.exit) < 1.3, 'Bypass did not open ' + r.name);
          log('Bypass', r.name, pos.z);
          await snap('bypass' + i + r.name);
        }
        await keys(back);
        const exit = Date.now() + 8000;
        while (((await sense()).x - r.origin) * r.dir > 0.83 && Date.now() < exit) await sleep(47);
        await keys();
        await sleep(210);
      }
      const rooms = survey
        ? i === 0
          ? [g.rooms[0], g.rooms[2]]
          : g.rooms.slice(-coreQuota(i))
        : g.rooms.slice(0, coreQuota(i));
      await travel(g.nodes[0], true);
      for (const room of rooms) {
        if (survey) {
          await p.keyboard.press('Escape');
          await click('Mine map');
          await snap('survey' + i + room.name);
          await click(new RegExp(room.name, 'i'));
          await sleep(290);
          assert((await sense()).text.toLowerCase().includes(room.name.toLowerCase()));
        }
        const n = g.nodes.find((n) => n.z === room.z);
        await travel(n, room === rooms[0]);
        await dig(room);
      }
      // The survey route already dug up the rare mineral inside the wall.
      // A duplicate from the vault can displace the only copper in the pack.
      if (rare && !survey) {
        const a = g.nodes.at(-1);
        await travel({ z: a.z, x: centre(i, a.z) });
        await snap('secret' + i);
        await travel(a, true);
        await snap('rare' + i);
        await travel({ z: a.z, x: centre(i, a.z) });
      }
      await travel(g.bell);
      await snap('alarm' + i);
      const quote = (await sense()).text.match(/Pack [\d/]+ · (\d+) cr/i);
      assert(quote, 'Expected the shop price before the alarm');
      await p.keyboard.down('e');
      await sleep(180);
      await p.keyboard.up('e');
      log('CHASE', i, (await sense()).text.replaceAll('\n', ' '));
      if (!rare) {
        await sleep(2000);
        await snap('pursuit' + i);
        await click('Retry escape');
        log('caught and retried', i);
      }
      for (let j = 0; j < 6; j++) {
        const state = await travel({ x: 0, z: 0 }, false, true);
        log('end', i, state);
        if (state === 'clear') break;
        assert(j < 5, 'Escape retry limit');
        await click('Retry escape');
      }
      await snap('finish' + i);
      const receipt = (await sense()).text;
      assert(
        receipt.includes('+' + Math.ceil(Number(quote[1]) * 1.25) + ' credits'),
        'Wrong rush payout',
      );
      log((await sense()).text.replaceAll('\n', ' '));
      if (i !== end - 1) {
        await click('Next depth');
        await sleep(750);
      }
    }
    log(hollow ? 'HOLLOW COMPLETE' : 'CAMPAIGN COMPLETE');
    await click('Workshop');
    await click('Swift swing');
    await click('Slime slide');
    await click('Ore pack');
    await snap('shop');
    await click('Back');
    await click('Main menu');
    await click('Minerals');
    if (survey) {
      await click('Next mine');
      await click('Next mine');
    }
    await snap('book');
    log('book', await p.locator('body').innerText());
    if (survey) assert.match(await p.locator('body').innerText(), /3\/5 galleries/i);
    if (rare) assert.match(await p.locator('body').innerText(), hollow ? /3 of 30/ : /30 of 30/);
    await p.reload();
    await p.getByRole('button', { name: 'Play', exact: true }).waitFor();
    if (survey) {
      await click('Minerals');
      await click('Next mine');
      await click('Next mine');
      assert.match(await p.locator('body').innerText(), /3\/5 galleries/i);
      await click('Back');
    }
    await click('Play');
    await click('Skip tutorial');
    await snap('reload');
    log('reload', await p.locator('body').innerText());
    assert(await p.getByRole('button', { name: /The Hollow/ }).isEnabled());
    let records = await p.getByText(/Best /i).count();
    await click('New mines');
    records += await p.getByText(/Best /i).count();
    assert.equal(records, end - first);
  } catch (e) {
    log(e.stack?.slice(0, 900));
    await snap('failed');
    log((await sense()).text);
    throw e;
  } finally {
    await b.close();
  }
}
