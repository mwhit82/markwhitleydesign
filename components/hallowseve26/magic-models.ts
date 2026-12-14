import { add, type Part } from './models';
import { centre, heightAt, water, type Game } from './simulation';
import { active, regions, trainAt } from './wonders';
const gold = '#ffcf78',
  red = '#bd3343',
  pine = '#105746',
  white = '#fff2df',
  ice = '#9ceaff',
  oak = '#6a3933',
  blue = '#305389';
export function enchantedVillage(g: Game, t: number, parts: Part[]) {
  const b = g.village.book;
  const gem = (x: number, y: number, z: number, r: number, color = gold) =>
    add(parts, 'sphere', color, x, y, z, r, r, r);
  const tower = (x: number, y: number, z: number, h: number, color: string) => {
    add(parts, 'cylinder', color, x, y + h * 0.4, z, 0.62, h * 0.8, 0.62);
    add(parts, 'cone', color === ice ? white : red, x, y + h * 0.91, z, 0.89, h * 0.43, 0.89);
    gem(x, y + h * 1.14, z, 0.19);
    for (let j = 0; j < 4; j++)
      gem(x + 0.3 * Math.sin(j * 1.571), y + h * 0.64, z + 0.3 * Math.cos(j * 1.571), 0.17);
  };
  for (const { x, z, kind } of b.marks) {
    const y = heightAt(x, z);
    if (kind < 2) {
      add(parts, 'box', kind ? gold : white, x, y + 0.07, z, 0.99, 0.09, 0.99);
      for (const s of [-1, 1])
        add(parts, 'box', kind ? oak : red, x + s * 0.24, y + 0.13, z, 0.1, 0.03, 0.92, 0.22);
    } else if (kind === 2) {
      add(parts, 'cylinder', pine, x, y + 0.7, z, 0.12, 1.4, 0.12);
      gem(x, y + 1.48, z, 0.48);
      add(parts, 'cone', red, x, y + 1.83, z, 0.6, 0.35, 0.6);
      gem(x, y + 2, z, 0.15, white);
    } else if (kind === 3) {
      for (let i = 0; i < 3; i++) {
        add(parts, 'cone', pine, x, y + 0.66 + i * 0.48, z, 1.4 - i * 0.28, 1.25, 1.4 - i * 0.28);
        add(parts, 'cone', white, x, y + 0.89 + i * 0.48, z, 0.94 - i * 0.17, 0.84, 0.94 - i * 0.17);
        gem(x + 0.26, y + 0.5 + i * 0.44, z + 0.24, 0.16);
      }
    } else if (kind === 4) {
      for (let i = 0; i < 2; i++) {
        const h = y + 0.25 + i * 0.47;
        add(parts, 'box', i ? pine : red, x, h, z, 0.77, 0.45, 0.77, i * 0.4);
        add(parts, 'box', gold, x, h, z, 0.12, 0.48, 0.8, i * 0.4);
        add(parts, 'box', gold, x, h, z, 0.8, 0.48, 0.12, i * 0.4);
      }
    } else if (kind === 5) {
      for (const s of [-1, 1])
        for (let i = 0; i < 9; i++)
          add(parts, 'cylinder', i % 2 ? white : red, x + s * 0.48, y + i * 0.2, z, 0.19, 0.21, 0.19);
      for (let i = 0; i <= 10; i++)
        gem(x + 0.48 * Math.cos(i * 0.314), y + 1.62 + 0.48 * Math.sin(i * 0.314), z, 0.21, i % 2 ? white : red);
    } else for (let i = 0; i < 4; i++) add(parts, 'box', ice, x, y + 1, z, 0.11, 1.35, 0.13, t * 0.35, i * 0.785);
  }
  for (const i of b.lands) {
    const [, x, z] = regions[i],
      y = heightAt(x, z);
    add(parts, 'cylinder', oak, x, y + 1.8, z, 0.1, 3.6, 0.1);
    add(parts, 'box', b.found.includes(i) ? gold : red, x + 0.55, y + 3, z, 1.1, 0.69, 0.08);
    gem(x, y + 3.68, z, 0.24);
    for (let j = 0; j < 32; j++)
      gem(
        x + 5.9 * Math.cos((j * Math.PI) / 16),
        y + 0.46,
        z + 5.9 * Math.sin((j * Math.PI) / 16),
        0.16,
        b.found.includes(i) ? gold : ice,
      );
  }
  for (const site of g.buildings) {
    if (site.progress < 1) continue;
    const { x, z } = centre(site),
      y = heightAt(x, z);
    if (site.kind === 'carousel' && active(g, 0)) {
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10 + t * 0.8;
        gem(x + 1.38 * Math.cos(a), y + 2.13, z + 1.38 * Math.sin(a), 0.19, i % 2 ? gold : white);
      }
      add(parts, 'cone', gold, x, y + 3.46, z, 0.6, 0.8, 0.6);
    }
    if (site.kind === 'rink' && active(g, 3))
      for (const s of [-1, 1]) {
        tower(x + s * 1.2, y, z - 1, 2.7, ice);
        tower(x + s * 1.2, y, z + 1, 1.5, ice);
        add(parts, 'box', ice, x, y + 1, z - 1.18, 2, 0.48, 0.22);
      }
    if (site.kind === 'maze' && active(g, 4)) {
      tower(x, y, z, 2, blue);
      gem(x, y + 2, z, 1.65, blue);
      add(parts, 'cylinder', gold, x, y + 2.93, z, 0.4, 1.84, 0.4, t * 0.4, 0.99);
    }
    if (site.kind === 'workshop' && active(g, 6)) {
      for (let i = 0; i < 2; i++) {
        const h = y + 4.6 - i * 0.7;
        add(parts, 'box', i ? red : pine, x + i - 0.5, h, z, 0.83, 0.73, 0.83);
        add(parts, 'box', gold, x + i - 0.5, h, z, 0.14, 0.77, 0.85);
      }
    }
    if (site.kind === 'deer' && active(g, 5))
      deer(x + 2 * Math.sin(t), y + 3.5 + 0.6 * Math.sin(2 * t), z + 1.5 * Math.cos(t));
  }
  function deer(x: number, y: number, z: number) {
    add(parts, 'sphere', oak, x, y, z, 0.48, 0.56, 1.1);
    gem(x, y + 0.43, z + 0.43, 0.55, oak);
    gem(x, y + 0.46, z + 0.72, 0.18, red);
    for (const s of [-1, 1]) {
      add(parts, 'box', gold, x + s * 0.22, y + 0.82, z + 0.45, 0.08, 0.47, 0.09, 0, -s * 0.43);
      for (const a of [-1, 1])
        add(
          parts,
          'box',
          oak,
          x + s * 0.16,
          y - 0.29,
          z + a * 0.34,
          0.12,
          0.45,
          0.12,
          0,
          0.35 * Math.sin(4 * t + a),
        );
    }
  }
  if (b.built.includes(1))
    for (let i = 0; i < Math.min(56, 10 + b.wishes); i++) {
      const a = i * 2.4 + t * 0.32,
        r = 1.5 - i * 0.018;
      gem(2 + r * Math.cos(a), 1 + i * 0.084, 1 + r * Math.sin(a), 0.16, i % 2 ? ice : gold);
    }
  if (b.built.includes(7)) {
    const y = 6 + 0.2 * Math.sin(t);
    for (let i = 0; i < 8; i++)
      add(parts, 'sphere', white, -3 + Math.sin(i) * 1.2, y, -3 + Math.cos(i) * 1.2, 2.5, 1.2, 2.5);
    tower(-3, y, -3, 3, white);
    for (const s of [-1, 1]) tower(-3 + s * 1.2, y, -2.6, 1.9, blue);
  }
  const railHeight = (x: number, z: number) => Math.max(0.2, heightAt(x, z)) + 0.18;
  b.route.forEach(({ x, z }, i) => {
    const prev = b.route[i - 1],
      y = railHeight(x, z);
    if (water(x, z)) add(parts, 'box', oak, x, y - 0.48, z, 0.96, 0.82, 0.96);
    add(parts, 'box', oak, x, y - 0.12, z, 0.95, 0.12, 0.95);
    if (prev)
      for (const s of [-1, 1]) {
        const dx = x - prev.x;
        add(
          parts,
          'box',
          gold,
          (x + prev.x) / 2 + (dx ? 0 : s * 0.26),
          y,
          (z + prev.z) / 2 + (dx ? s * 0.26 : 0),
          0.08,
          0.08,
          1.06,
          dx ? Math.PI / 2 : 0,
        );
      }
  });
  if (b.route.length >= 4 && active(g, 2))
    for (let i = 0; i < 3; i++) {
      const { x, z, angle } = trainAt(b, i * 0.94)!;
      const y = railHeight(x, z) + (b.service === 2 ? 3.8 + 0.4 * Math.sin(t) : 0);
      add(parts, 'box', i ? red : pine, x, y + 0.43, z, 0.71, 0.57, 0.89, angle);
      add(parts, 'box', i && b.service === 1 ? oak : white, x, y + 0.77, z, 0.78, 0.14, 0.94, angle);
      if (!i) {
        add(parts, 'cylinder', oak, x, y + 1, z, 0.25, 0.45, 0.25);
        for (let j = 0; j < 3; j++) {
          const u = (t + j / 3) % 1;
          gem(x - u * 0.42, y + 1.3 + u, z, 0.15 + u * 0.22, white);
        }
      } else if (b.service !== 1) {
        gem(x, y + 1, z, 0.38, '#ffd0a4');
        add(parts, 'cone', i === 1 ? red : pine, x, y + 1.24, z, 0.5, 0.45, 0.5);
        gem(x, y + 1.45, z, 0.1, white);
      } else {
        add(parts, 'box', oak, x, y + 0.98, z, 0.54, 0.4, 0.58, angle);
        add(parts, 'box', gold, x, y + 0.98, z, 0.1, 0.42, 0.6, angle);
      }
      for (const s of [-1, 1]) {
        gem(x + s * 0.34 * Math.cos(angle), y + 0.51, z - s * 0.34 * Math.sin(angle), 0.22);
        gem(x + s * 0.34 * Math.cos(angle), y + 0.18, z - s * 0.34 * Math.sin(angle), 0.31, oak);
      }
    }
  if (g.phase !== 'day') return;
  if (b.party === 3)
    for (let i = 0; i < 5; i++)
      deer(2 + 3 * Math.cos(t + i), 3 + 0.4 * Math.sin(t * 3 + i), 1 + 3 * Math.sin(t + i));
  if (b.party === 0 || b.party === 1)
    for (let i = 0; i < 21; i++) {
      const a = t * 0.62 + i * 0.3,
        x = 2 + Math.cos(a) * 2.6,
        z = 1 + Math.sin(a) * 2.6,
        h = 1.6 + 0.4 * Math.sin(i + t * 2);
      gem(x, h, z, 0.29);
      if (b.party === 1) {
        add(parts, 'box', i % 2 ? pine : red, x, h - 0.58, z, 0.46, 0.71, 0.46);
        gem(x, h - 0.13, z, 0.44, white);
      }
    }
  if (b.party === 5)
    for (let i = 0; i < 3; i++) {
      const d = (t * 0.52 + i * 0.33 + 0.15) % 1;
      for (let j = 0; j < 42; j++) {
        const r = 2.8 * d * Math.sin(j * 4),
          a = j * 2.4;
        gem(
          2 + (i - 1) * 4 + r * Math.cos(a),
          7 + 2.7 * d * Math.cos(j * 4) - d * d * 2,
          1 + r * Math.sin(a),
          0.28 * (1 - d * d),
          [gold, ice, red][i],
        );
      }
    }
}
