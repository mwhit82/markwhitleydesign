// Render the actual score and effects on the Web Audio clock without needing speakers.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';
const { chromium } = createRequire(import.meta.url)(process.env.MINE_PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const js = ts.transpileModule(readFileSync('components/mine/sound.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  await page.addScriptTag({ content: 'window.exports={};' + js });
  const levels = await page.evaluate(async () => {
    const result = {};
    for (const cue of [
      'lift',
      'dig',
      'chase',
      'hit',
      'crumble',
      'drill',
      'sale',
      'ice',
      'echo',
      'splash',
      'stomp',
      'spotted',
      'stream',
      'roll',
      'gem',
      'caught',
      'gentle',
      'silent',
      'musicOff',
      'effectsOnly',
    ]) {
      const ctx = new OfflineAudioContext(2, 48000, 24000),
        sound = new window.exports.MineAudio();
      sound.init(ctx);
      sound.mix(cue === 'silent' ? 0 : 80, ['musicOff', 'effectsOnly'].includes(cue) ? 0 : 65);
      sound.score(
        ['lift', 'dig', 'chase'].includes(cue) ? cue : cue === 'musicOff' ? 'dig' : 'quiet',
        1,
      );
      sound.schedule(1.9);
      if (cue === 'stream') sound.stream(0.9);
      if (!['lift', 'dig', 'chase', 'musicOff'].includes(cue))
        sound.play(
          cue === 'gentle' || cue === 'silent' ? 'caught' : cue === 'effectsOnly' ? 'hit' : cue,
          cue === 'gentle',
          1,
          1,
        );
      const rendered = await ctx.startRendering();
      let rms = 0;
      for (const sample of rendered.getChannelData(0)) rms += sample * sample;
      result[cue] = Math.sqrt(rms / rendered.length);
    }
    return result;
  });
  console.log('Offline levels (RMS)', levels);
  for (const [cue, rms] of Object.entries(levels)) {
    if (['silent', 'musicOff'].includes(cue)) assert.equal(rms, 0, cue);
    else assert(rms > 0.0001 && rms < 1, cue);
  }
  assert(levels.gentle < levels.caught * 0.55);
} finally {
  await browser.close();
}
