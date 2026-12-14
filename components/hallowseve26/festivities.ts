import { enchantedVillage } from './magic-models';
import { add, type Part } from './models';
import { centre, heightAt, type Game } from './simulation';

export function festivities(g: Game, reduced: boolean) {
  const parts: Part[] = [],
    t = reduced ? 0 : g.elapsed,
    v = g.village;
  const oak = '#6a3933',
    red = '#bd3343',
    gold = '#ffcf78',
    green = '#105746',
    snow = '#fff2df';
  for (const b of g.buildings) {
    if (b.progress !== 1) continue;
    const { x, z } = centre(b),
      y = heightAt(x, z);
    if (b.kind === 'road' && b.z === 3 && b.x % 3 === 0) {
      const px = x + 0.38,
        pz = z + 0.42;
      add(parts, 'cylinder', green, px, y + 0.78, pz, 0.084, 1.55, 0.084);
      add(parts, 'box', gold, px, y + 1.6, pz, 0.25, 0.34, 0.25);
      add(parts, 'cone', red, px, y + 1.88, pz, 0.49, 0.28, 0.49);
      add(parts, 'sphere', snow, px, y + 2.04, pz, 0.13, 0.13, 0.13);
      if (x < 6)
        for (let i = 1; i < 12; i++) {
          const u = i / 12;
          add(
            parts,
            'sphere',
            i % 2 ? gold : red,
            px + 3 * u,
            y + 1.64 - 0.35 * Math.sin(Math.PI * u),
            pz,
            0.09,
            0.09,
            0.09,
          );
        }
    }
    if (['workshop', 'home', 'inn', 'bakery'].includes(b.kind) && !reduced) {
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.24 + i / 4) % 1,
          r = 0.14 + 0.28 * p;
        add(
          parts,
          'sphere',
          '#e2e7ed',
          x + 0.55 + p * 0.65,
          y + (b.kind === 'home' ? 2.8 : 4.2) + p * 1.42,
          z - 0.45,
          r,
          r,
          r,
        );
      }
    }
    if (b.kind === 'station' && !v.book.route.length) {
      for (let i = -6; i <= 6; i++) {
        add(parts, 'box', oak, x + i * 0.5, y + 0.09, z + 1.79, 0.16, 0.09, 0.84);
      }
      for (const side of [-1, 1])
        add(parts, 'box', '#38474b', x, y + 0.16, z + 1.79 + side * 0.27, 6.44, 0.075, 0.08);
      const phase = reduced ? 0 : g.phase === 'night' ? 0 : Math.max(0, Math.abs(v.nextTrain - 8) - 2);
      for (let i = 0; i < 3; i++) {
        const px = x + 1.36 - i * 1.5 + Math.sign(8 - v.nextTrain) * phase * 0.31;
        add(parts, 'box', i ? red : green, px, y + 0.67, z + 1.79, 1.32, 0.67, 0.78);
        add(parts, 'box', snow, px, y + 1.06, z + 1.79, 1.39, 0.14, 0.85);
        for (const j of [-0.4, 0, 0.4]) {
          add(parts, 'box', gold, px + j, y + 0.77, z + 2.19, 0.24, 0.31, 0.035);
          add(parts, 'sphere', oak, px + j, y + 0.32, z + 2.15, 0.37, 0.37, 0.15);
        }
        if (!i) add(parts, 'cylinder', oak, px + 0.39, y + 1.29, z + 1.79, 0.29, 0.42, 0.29);
      }
    }
  }
  if (g.phase === 'night' || v.festivalTime > 0 || v.endless) {
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4 + t * 0.45,
        r = 1.5 + Math.sin(i * 7) * 0.48;
      add(
        parts,
        'sphere',
        gold,
        2 + r * Math.cos(a),
        0.5 + ((i * 0.32 + t * 0.43) % 4),
        1 + r * Math.sin(a),
        0.085,
        0.085,
        0.085,
      );
    }
  }
  // Each completed holiday adds a string of glass lanterns to the square.
  if (v.endless)
    for (let i = 0; i < Math.min(24, v.season * 4); i++) {
      const a = (i * Math.PI) / 12;
      add(
        parts,
        'sphere',
        i % 3 === 0 ? gold : i % 3 === 1 ? red : '#b6f6f1',
        2 + Math.cos(a) * 1.85,
        0.52 + Math.sin(t * 1.5 + a) * 0.12,
        1 + Math.sin(a) * 1.85,
        0.19,
        0.19,
        0.19,
      );
    }
  if (v.endless) enchantedVillage(g, t, parts);
  return parts;
}
