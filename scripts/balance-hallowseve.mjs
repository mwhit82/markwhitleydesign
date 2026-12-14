/** Real resource strategy comparison. Uses the same commands and fixed steps as the UI. */
import { moduleUrl } from './rally-test-loader.mjs';
import { resolve } from 'node:path';
const s = await import(await moduleUrl(resolve('components/hallowseve26/simulation.ts')));
function run(seed, policy, difficulty) {
  const g = s.newGame(seed, difficulty);
  g.village.auto = true;
  const advance = (n) => {
    for (let i = 0; i < n * 20; i++) {
      s.tick(g, 0.05);
      s.drainEvents(g);
    }
  };
  const build = (k) => {
    const p = s.suggestedSite(g, k);
    if (p && s.place(g, k, p.x, p.z)) s.staff(g);
  };
  const team = () => g.troops.map((t) => t.id);
  for (let i = 0; i < 3; i++) s.advanceIntro(g);
  for (let day = 2; day <= 13; day++) {
    for (let i = 0; i < 360 && g.phase === 'night'; i++) advance(1);
    if (g.phase !== 'day' || day === 13) break;
    if (!s.loadGame(s.saveGame(g))) throw Error('Unreadable checkpoint at day ' + day);
    if (policy === 'idle') {
      advance(s.dayDuration(g));
      continue;
    }
    if (day === 2) {
      build('cocoa');
      build('nutcracker');
      build('workshop');
    } else if (day === 3) {
      build('bakery');
      build('nutcracker');
    } else if (day === 4) build('home');
    else if (day === 5) build('rink');
    else if (day === 6) build('station');
    else if (day % 2 === 1) build('nutcracker');
    advance(60);
    const w = g.buildings.find((b) => b.kind === 'workshop');
    if (w) for (const k of ['ranger', 'ranger', 'infantry', 'ranger']) s.recruit(g, w.id, k);
    advance(55);
    if (day >= 4 && policy === 'commanded') {
      const c = g.camps.find((c) => !c.cleared);
      if (c) s.command(g, team(), 'attack', { x: c.x, z: c.z });
    }
    advance(65);
    if (policy === 'commanded') s.command(g, team(), 'guard', { x: 0, z: 3 });
    advance(48);
    s.startNight(g);
  }
  return {
    seed,
    policy,
    difficulty,
    day: g.day,
    phase: g.phase,
    keep: Math.ceil(g.buildings[0].hp),
    liberated: g.camps.filter((c) => c.cleared).length,
    happy: g.village.happy,
    elapsed: Math.round(g.elapsed),
  };
}
for (const seed of [261225, 17, 83])
  for (const policy of ['idle', 'built', 'commanded'])
    console.log(JSON.stringify(run(seed, policy, 'Adventurer')));
for (const difficulty of ['Storybook', 'Commander'])
  console.log(JSON.stringify(run(261225, 'commanded', difficulty)));
