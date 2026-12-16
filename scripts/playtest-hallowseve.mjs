import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)(process.env.HALLOWS_PLAYWRIGHT || 'playwright');
const mode = process.argv[2] || 'opening',
  dir = '/tmp/hallows-' + mode;
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const touch = mode === 'touch' || mode === 'skip';
const page = await browser.newPage({
  viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 800 },
  hasTouch: touch,
  reducedMotion: touch ? 'reduce' : 'no-preference',
});
const errors = [],
  start = Date.now(),
  log = [];
const note = (...msg) => {
  const line = [((Date.now() - start) / 1000).toFixed(1), ...msg];
  log.push(line);
  console.log(...line);
};
page.on('pageerror', (e) => {
  errors.push(e.message);
  note(e.message.slice(0, 200));
});
page.on('response', (r) => {
  if (r.status() >= 400) note(r.status(), r.url());
});
const click = async (name) => {
  const b = page.getByRole('button', { name, exact: typeof name === 'string' }).first();
  await (touch ? b.tap() : b.click());
};
const wait = (ms) => page.waitForTimeout(ms);
const performanceCheck = async () => {
  await click('Pause and open settings');
  await page.getByText('Game status', { exact: true }).click();
  note('Performance', (await body()).match(/Rendering:.*fps.*/)?.[0]);
  await page.keyboard.press('Escape');
};
const shot = async (name) => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 85 });
const body = () => page.locator('body').innerText();
const speed = async (n) => page.getByLabel('Game speed').selectOption(String(n));
page.setDefaultTimeout(6500);
try {
  await page.goto((process.env.SITE_URL || 'http://127.0.0.1:3256') + '/playground/hallowseve26', {
    timeout: 60000,
  });
  await page.getByLabel('New game difficulty').waitFor({ timeout: 30000 });
  await wait(1800);
  await shot('title');
  if (mode === 'controls') {
    await page.getByLabel('New game difficulty').click();
    await shot('difficulty');
    await page.keyboard.press('Escape');
  }
  await page.getByLabel('New game difficulty').selectOption(process.env.DIFFICULTY || 'Adventurer');
  await click('New game');
  await shot('intro');
  if (mode === 'controls') {
    await click('Meet your guards');
    await wait(400);
    await shot('selected');
    await page.mouse.click(722, 506);
    const actions = page.getByRole('group', { name: 'Map actions' });
    await actions.waitFor();
    await wait(200);
    await shot('orders');
    await actions.getByRole('button', { name: /guard/i }).click();
    await page.getByRole('button', { name: 'Defend', exact: true }).waitFor();
    await click('Deselect');
    await click('Village');
    await wait(650);
    await shot('crews');
    await click('Visitors & staffing');
    await wait(650);
    await shot('visitors');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
  if (mode === 'final') {
    await page.keyboard.down('Shift');
    await page.mouse.move(275, 160);
    await page.mouse.down();
    await page.mouse.move(870, 540, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await shot('squad');
    if (await page.getByRole('button', { name: 'Deselect' }).isVisible()) {
      await click('Orders');
      await page.getByLabel('Save squad').selectOption('0');
      await click(/Deselect/);
    }
  }
  if (mode === 'skip') await click('Skip tutorial');
  else {
    for (let i = 0; i < 2; i++)
      if (await page.getByRole('button', { name: 'Next', exact: true }).isVisible()) await click('Next');
    await click('Defend');
  }
  await speed(8);
  await page.getByText('Nov 1', { exact: true }).waitFor({ timeout: 25000 });
  note(await body());
  await speed(1);
  await shot('morning');
  if (mode === 'skip' && (await page.getByRole('button', { name: 'Open the market' }).isVisible()))
    throw new Error('Tutorial returned after skip');
  if (mode === 'controls') {
    await page.mouse.click(327, 222);
    await click('Build here');
    await click('Choose a site');
    await shot('quick-build');
    await click('Cancel placement');
  }
  await click('Build');
  await page.locator('img[src*=cocoa]').first().waitFor();
  await wait(350);
  await shot('market');
  await click('Choose a site');
  await shot('site');
  await click('Build');
  await click('Close building details');
  await speed(8);
  await wait(5000);
  note(await body());
  await shot('sale');
  await performanceCheck();
  const build = async (tab, item) => {
    await click('Build');
    await click(tab);
    await click(new RegExp('^' + item, 'i'));
    await click('Choose a site');
    await click('Build');
    await click('Close building details');
    note('Placed', item);
  };
  const dismiss = async () => {
    const b = page.getByRole('button', { name: 'Dismiss', exact: true });
    if (await b.isVisible()) await b.click();
  };
  const dates = [
    'October 31',
    'November 1',
    'November 5',
    'November 12',
    'November 19',
    'November 26',
    'December 1',
    'December 6',
    'December 12',
    'December 18',
    'December 23',
    'December 24',
  ];
  const next = async (d) => {
    await dismiss();
    if (
      await page
        .getByRole('button', { name: /^Keep .*Scout report/ })
        .getByText(/\d+:\d+/)
        .count()
    ) {
      await click(/^Keep \d+%/);
      await wait(300);
      await shot('scouts');
      await click('Call nightfall now');
    }
    await speed(16);
    await page
      .getByText(d === 12 ? /A kingdom full of Christmas/ : dates[d].replace(/([a-z]{3})[a-z]+ /i, '$1 '), {
        exact: true,
      })
      .waitFor({ timeout: 35000 });
    if (d < 12) await speed(1);
    note('Dawn', d + 1, (await body()).replaceAll('\n', ' '));
    await shot('dawn-' + (d + 1));
  };
  const recruit = async () => {
    await click('Army');
    await click(/Toy workshop · level/);
    for (const k of ['Snowball ranger', 'Snowball ranger', 'Nutcracker guard', 'Snowball ranger']) {
      const b = page.getByRole('button', { name: new RegExp(k) }).first();
      if (await b.isEnabled()) await b.click();
    }
    await click('Close building details');
  };
  if (mode === 'housing') {
    await speed(1);
    await build('Industry', 'Toy workshop');
    await speed(16);
    await wait(5400);
    await speed(1);
    await click('Army');
    await click(/Toy workshop · level/);
    for (let i = 0; i < 5; i++) await click(/^Nutcracker guard/);
    await speed(8);
    await wait(3400);
    await speed(1);
    for (let i = 0; i < 2; i++) await click(/^Nutcracker guard/);
    await shot('no-beds');
    await click(/^Build cottage/);
    await click('Build');
    await click('Close building details');
    await speed(8);
    await wait(5900);
    await speed(1);
    await click('Army');
    await click(/Toy workshop · level/);
    await click(/^Nutcracker guard/);
    await shot('housed');
  } else if (mode === 'retry') {
    for (let i = 0; i < 9 && !/The light went out/.test(await body()); i++) {
      await dismiss();
      if (
        await page
          .getByRole('button', { name: /^Keep .*Scout report/ })
          .getByText(/\d+:\d+/)
          .count()
      ) {
        await click(/^Keep \d+%/);
        await wait(300);
        await shot('scouts');
        await click('Call nightfall now');
      }
      await speed(16);
      await page
        .getByText(/^\d+:\d+$|The light went out/)
        .first()
        .waitFor({ timeout: 30000 });
    }
    await shot('before-retry');
    await click('Retry from dawn');
    await page.getByText(/^\d+:\d+$/).waitFor();
    await shot('after-retry');
    note('Retried', await body());
    await click('Village');
    await page.getByText(/^Rebuild ·/).waitFor();
    await wait(600);
    await shot('rebuild');
    await click(/^Hot chocolate/);
    await page.getByLabel('Cancel placement').waitFor();
    await shot('replacement');
    await click('Build');
    await click('Close building details');
    await click('Village');
    if (await page.getByRole('button', { name: /^Hot chocolate .*×/ }).count())
      throw new Error('Replaced cocoa stall still listed');
    await page.getByRole('button', { name: /^Hot chocolate .*built/ }).waitFor();
    await wait(350);
    await shot('restored');
  } else if (mode === 'controls') {
    await click('Pause and open settings');
    await page.getByText('Audio previews & credits').click();
    await click('♪ Snowbound');
    await click('♪ Lantern Watch');
    await page.getByText(/Snowbound · Lantern Watch/).waitFor();
  } else if (touch) {
    await page.setViewportSize({ width: 390, height: 844 });
    await wait(500);
    await shot('portrait');
    await page.setViewportSize({ width: 844, height: 390 });
    await wait(500);
    await page.reload();
    await click(/^Continue/);
    await wait(1800);
    await shot('resume');
  } else {
    await speed(1);
    await build('Defence', 'Watchtower');
    if (mode !== 'tourism') await build('Industry', 'Toy workshop');
    await speed(16);
    await wait(6200);
    await next(2);
    await build('Market', 'Gingerbread bakery');
    if (mode !== 'tourism') await build('Defence', 'Watchtower');
    else await build('Market', 'Christmas post');
    await speed(16);
    await wait(3600);
    await speed(1);
    if (mode !== 'tourism') await recruit();
    await speed(16);
    await wait(3900);
    await next(3);
  }
  if (['tourism', 'industry', 'balanced', 'campaign', 'final'].includes(mode)) {
    const full = ['campaign', 'final'].includes(mode);
    for (let d = 4; d <= (full ? 12 : 6); d++) {
      await dismiss();
      if (d === 4 && mode !== 'tourism') await build('Town', 'Elf cottage');
      if (d === 4 && mode === 'tourism') await build('Market', 'Village inn');
      if (d === 5) await (mode === 'industry' ? build('Industry', 'Sawmill') : build('Market', 'Frozen lake'));
      if (d === 6 && mode !== 'industry') await build('Market', 'Christmas Express');
      if (d >= 7 && d % 2 === 1) await build('Defence', 'Watchtower');
      if (d === 8) await build('Market', 'Little railway');
      if (d === 10) await build('Market', 'Light parade');
      if (d === 12) await build('Defence', 'Frost beacon');
      await speed(16);
      await wait(4100);
      await speed(1);
      if (mode !== 'tourism') await recruit();
      await speed(16);
      await wait(3600);
      await speed(1);
      if (mode !== 'tourism') {
        await click('Army');
        await page.getByText('Expeditions', { exact: true }).click();
        const march = page.getByRole('button', { name: /March on/ }).first();
        if (await march.isVisible()) {
          await march.click();
          await speed(16);
          await wait(4500);
          await speed(1);
          await click('Army');
        }
        await click('Defend the Keep');
      }
      if (d === 6 || d === 10) {
        await performanceCheck();
        await click('Santa');
        await click(/Light the tree/);
        await shot('festival-' + d);
      }
      if (d === 6 && !full) {
        note('chapter six', await body());
        break;
      }
      await speed(16);
      await wait(3150);
      await next(d);
    }
    if (full) {
      await click('Continue in Christmas Kingdom');
      await speed(1);
      await shot('holiday');
      await build('Market', 'Snowman garden');
      await speed(8);
      await wait(4000);
      await speed(1);
      await performanceCheck();
      await page.reload();
      await click(/^Continue/);
      await wait(1800);
      await page
        .getByText(/^Holiday [0-9]+$/)
        .first()
        .waitFor();
      await shot('resumed');
      note('reloaded', await body());
      if (mode === 'final') {
        await click('Magic');
        await click(/^Wonders/);
        await click(/^Tree of a Thousand Wishes/);
        await click(/^Enchant /);
        await wait(1300);
        await shot('wish-tree');
        await click('Magic');
        await click(/^Celebrate/);
        await click(/^Northern Lights/);
        await wait(900);
        await shot('northern-lights');
        note('earned Spirit spent', await body());
      }
    }
  }
} catch (e) {
  note(e.message.slice(0, 600), await body());
  await shot('failed');
  process.exitCode = 1;
} finally {
  await writeFile(dir + '/run.json', JSON.stringify({ log, errors }, null, 2));
  await browser.close();
  if (errors.length) process.exitCode = 1;
}
