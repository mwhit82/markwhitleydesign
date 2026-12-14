import { isVenue, attractions } from './festival';
import { characterParts } from './character-model';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { centre, sizeOf, heightAt, type Game, type Building } from './simulation';
export type Shape = 'box' | 'cone' | 'cylinder' | 'sphere' | 'rock' | 'roof';
export type Part = {
  shape: Shape;
  color: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  ry: number;
  rz: number;
};
export const add = (
  v: Part[],
  shape: Shape,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
  rz = 0,
) => v.push({ shape, color, x, y, z, w, h, d, ry, rz });
export function roofGeometry() {
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [
        -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0, 0.5, -0.5, -0.5, -0.5, 0.5, 0, 0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5,
        -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, -0.5, -0.5, -0.5, 0, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
        -0.5, 0.5, 0, 0.5, 0.5, 0.5, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0.5,
        -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5,
      ],
      3,
    ),
  );
  g.computeVertexNormals();
  return g;
}
export function buildingParts(b: Building, clock: number) {
  const v: Part[] = [],
    c = centre(b),
    s = sizeOf(b),
    base = heightAt(c.x, c.z),
    angle = (b.rotation * Math.PI) / 2;
  const put = (
    shape: Shape,
    col: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
  ) => {
    const co = Math.cos(angle),
      si = Math.sin(angle);
    add(v, shape, col, c.x + x * co + z * si, base + y, c.z + z * co - x * si, w, h, d, ry + angle, rz);
  };
  if (b.kind === 'road') {
    put('box', '#a6a79a', 0, 0.035, 0, 0.98, 0.07, 0.98);
    for (const z of [-0.25, 0.25])
      for (const x of [-0.25, 0.25]) put('box', '#c3c2ae', x, 0.08, z, 0.44, 0.05, 0.43);
    return v;
  }
  put('box', '#8d9b99', 0, 0.15, 0, s + 0.1, 0.3, s + 0.1);
  if (b.progress < 1) {
    const stage = Math.min(4, Math.floor(b.progress * 5)),
      full = buildingParts({ ...b, progress: 1 }, 0),
      highest = Math.max(...full.map((p) => p.y + p.h / 2)) - base;
    const limit = base + highest * [0.12, 0.3, 0.6, 0.88, 1][stage];
    for (const p of full) if (p.y + p.h / 2 <= limit && p.color !== '#bac6c0') v.push(p);
    for (const dx of [-1, 1])
      for (const dz of [-1, 1])
        put('cylinder', '#a98050', dx * s * 0.52, highest * 0.45, dz * s * 0.52, 0.1, highest * 0.9, 0.1);
    for (const y of [0.6, 1.4, 2.2].filter((y) => y < highest))
      for (const z of [-s * 0.52, s * 0.52]) {
        put('box', '#c1a06b', 0, y, z, s + 0.3, 0.1, 0.18);
        put('box', '#956d44', 0, y + 0.35, z, s + 0.3, 0.07, 0.08);
      }
    if (stage >= 1)
      for (const x of [-s * 0.4, s * 0.4])
        put('box', '#805b3e', x, highest * 0.35, 0, 0.15, highest * 0.6, s * 0.8);
    for (let i = 0; i < 3; i++) put('box', '#c59657', s * 0.6, 0.22 + i * 0.12, 0, 0.4, 0.1, 0.8);
    if (stage === 4)
      for (let i = 0; i < 4; i++) {
        const t = (clock + i * 0.2) % 1;
        put(
          'sphere',
          '#ffe6a6',
          Math.sin(i * 1.7) * s * 0.5,
          highest * 0.7 + t * 0.6,
          Math.cos(i * 1.7) * s * 0.5,
          0.07,
          0.07,
          0.07,
        );
      }
    return v;
  }
  if (isVenue(b.kind)) {
    const k = b.kind,
      red = '#c53742',
      cream = '#ffedcc',
      oak = '#713e31',
      gold = '#ffcf78',
      green = '#116057';
    if (s === 2 || ['station', 'inn'].includes(k)) {
      const hue = [red, green, '#41688c', '#bd6130'][attractions.indexOf(k) % 4];
      put('box', oak, 0, 0.58, 0, 1.84, 0.8, 1.45);
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 0.3;
        put('box', i % 2 ? hue : cream, x, 1.85, 0, 0.306, 0.2, 1.92);
        put('sphere', i % 2 ? hue : cream, x, 1.72, 0.91, 0.34, 0.38, 0.22);
        put('sphere', gold, x, 1.5, 0.92, 0.092, 0.092, 0.092);
        if (!['toyshelf', 'cocoa', 'post', 'icing'].includes(k))
          put('sphere', i % 2 ? gold : red, x * 0.8, 1.04, 0.55, 0.16, 0.21, 0.16);
      }
      for (const x of [-0.83, 0.83]) put('box', oak, x, 1.27, 0.65, 0.1, 1, 0.1);
      put('box', hue, 0, 0.55, 0.76, 1.65, 0.58, 0.1);
      put('box', cream, 0, 0.88, 0.75, 1.92, 0.09, 0.29);
      put('sphere', '#efc597', 0.2, 1.36, 0.25, 0.41, 0.42, 0.41);
      put('cone', green, 0.2, 1.64, 0.25, 0.55, 0.36, 0.55);
      put('cylinder', green, 0.2, 1.08, 0.25, 0.45, 0.32, 0.45);
      if (k === 'snowman')
        for (let i = 0; i < 3; i++)
          put('sphere', '#ffffff', -0.6, 0.55 + i * 0.42, 1, 0.68 - i * 0.13, 0.68 - i * 0.13, 0.68 - i * 0.13);
      if (k === 'snowball')
        for (let i = 0; i < 3; i++)
          put('sphere', i === 1 ? cream : red, 0, 2.23, 0.1 * i, 1 - i * 0.32, 1 - i * 0.32, 0.24);
    } else {
      put('cylinder', k === 'rink' ? '#91ddee' : green, 0, 0.3, 0, 3, 0.23, 3);
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          x = Math.cos(a),
          z = Math.sin(a);
        put('sphere', i % 2 ? gold : cream, x * 1.45, 0.52, z * 1.45, 0.17, 0.17, 0.17);
        if (k === 'maze' && i % 4) put('box', green, x, 0.8, z, 0.43, 0.9, 0.42, a);
        if (k === 'carousel') {
          put('cone', i % 2 ? red : cream, x * 0.78, 2.24, z * 0.78, 0.75, 0.62, 0.75);
          if (i % 4 === 0) {
            const spin = a + clock * 0.8;
            put('cylinder', gold, Math.cos(spin), 1.28, Math.sin(spin), 0.066, 1.72, 0.066);
            put('sphere', cream, Math.cos(spin), 1 + 0.14 * Math.sin(clock * 3), Math.sin(spin), 0.53, 0.35, 0.57);
          }
        }
        if (k === 'railway' && i < 5) {
          const spin = a + clock;
          put('box', i ? red : oak, Math.cos(spin), 0.69, Math.sin(spin), 0.33, 0.42, 0.35, -spin);
        }
        if (k === 'parade' && i % 2) put('cylinder', gold, x, 1, z, 0.13, 1 + Math.sin(clock + a) * 0.6, 0.13);
      }
      if (k === 'carousel') {
        put('cylinder', gold, 0, 1.58, 0, 0.18, 2.4, 0.18);
        put('cone', red, 0, 2.65, 0, 2.8, 1.1, 2.8);
        put('sphere', gold, 0, 3.22, 0, 0.32, 0.32, 0.32);
      }
      if (k === 'sled') put('box', cream, 0, 0.75, 0, 2.62, 0.24, 1.45, 0, 0.31);
      if (k === 'deer')
        for (const x of [-0.6, 0.6]) {
          put('sphere', oak, x, 0.97, 0, 0.48, 0.61, 1.11);
          put('sphere', oak, x, 1.4, 0.48, 0.49, 0.57, 0.56);
          put('sphere', red, x, 1.4, 0.77, 0.12, 0.12, 0.12);
          for (const side of [-1, 1]) {
            put('box', gold, x + side * 0.15, 1.76, 0.49, 0.07, 0.46, 0.08, 0, -side * 0.32);
            for (const z of [-0.28, 0.28]) put('box', oak, x + side * 0.12, 0.61, z, 0.12, 0.54, 0.11);
          }
        }
    }
    return v;
  }
  if (b.kind === 'wall' || b.kind === 'gate') {
    if (b.kind === 'wall') {
      put('box', '#a8b4b0', 0, 0.9, 0, 0.96, 1.6, 0.88);
      for (let i = 0; i < 4; i++)
        put('box', '#7c918e', i % 2 ? 0.1 : -0.1, 0.35 + i * 0.35, 0.446, 0.7, 0.035, 0.015);
    } else {
      for (const x of [-0.38, 0.38]) put('box', '#a8b4b0', x, 0.9, 0, 0.22, 1.7, 0.9);
      put('box', '#a8b4b0', 0, 1.6, 0, 0.9, 0.35, 0.9);
      for (const x of [-0.2, 0, 0.2]) put('box', '#98754e', x, 0.85, 0, 0.13, 1.35, 0.15);
    }
    for (const x of [-0.32, 0.32])
      for (const z of [-0.28, 0.28]) put('box', '#dce7dc', x, 1.85, z, 0.28, 0.35, 0.3);
    return v;
  }
  if (b.kind === 'hearth') {
    put('box', '#d0d5c3', 0, 1.2, 0, 2.7, 2.1, 2.7);
    put('box', '#7a8f86', 0, 0.5, 0, 2.9, 0.4, 2.9);
    put('roof', '#36665d', 0, 2.8, 0, 3.25, 1.6, 3.4);
    put('roof', '#e8eee1', 0, 3.03, 0, 2.95, 1.35, 3.35);
    for (const x of [-1.4, 1.4])
      for (const z of [-1.4, 1.4]) {
        put('cylinder', '#b5c1b6', x, 1.7, z, 0.85, 3, 0.85);
        put('cylinder', '#e1e6d8', x, 3.2, z, 1, 0.3, 1);
        put('cone', '#3b6d63', x, 3.8, z, 1.2, 1.2, 1.2);
        put('cone', '#e2ece0', x, 3.97, z, 0.96, 0.94, 0.96);
        put('cylinder', '#bda161', x, 4.5, z, 0.05, 0.6, 0.05);
        put('box', '#ad4546', x + 0.2, 4.65, z, 0.4, 0.25, 0.035);
      }
    put('box', '#654c3b', 0, 0.9, 1.37, 0.7, 1.4, 0.1);
    put('roof', '#a3453d', 0, 1.8, 1.6, 1.1, 0.6, 0.6);
    for (const x of [-0.85, 0.85]) {
      put('box', '#ffcf78', x, 1.5, 1.38, 0.4, 0.65, 0.06);
      put('box', '#5e7467', x, 1.5, 1.42, 0.04, 0.7, 0.04);
    }
    put('cone', '#31594b', 0, 3.9, 0, 0.75, 1.4, 0.75);
    put('sphere', '#ffcf78', 0, 4.7, 0, 0.25, 0.25, 0.25);
  } else if (['home', 'store', 'sawmill', 'workshop', 'lumber', 'quarry'].includes(b.kind)) {
    const workshop = b.kind === 'workshop',
      h = workshop ? 1.8 : 1.2,
      body = workshop ? '#a45644' : b.kind === 'home' ? '#d6bf91' : '#9a8b68';
    put('box', body, 0, 0.3 + h / 2, 0, s - 0.22, h, s - 0.22);
    for (const y of [0.4, h + 0.2]) put('box', '#654d3c', 0, y, 0, s - 0.12, 0.13, s - 0.12);
    for (const x of [-s * 0.42, s * 0.42])
      for (const z of [-s * 0.42, s * 0.42]) put('box', '#654d3c', x, 0.3 + h / 2, z, 0.15, h + 0.1, 0.15);
    put('roof', '#426d5c', 0, h + 0.95, 0, s + 0.45, 1.25, s + 0.5);
    put('roof', '#e0e9dc', 0, h + 1.15, 0, s + 0.18, 1.02, s + 0.4);
    put('box', '#6e5544', 0, 0.8, s * 0.46, 0.45, 1.1, 0.1);
    put('box', '#c3ac75', 0, 0.3, s * 0.55, 0.65, 0.16, 0.4);
    for (const x of [-s * 0.29, s * 0.29]) {
      put('box', '#654d3c', x, 1, s * 0.46, 0.49, 0.63, 0.09);
      put('box', '#ffcf78', x, 1, s * 0.49, 0.36, 0.49, 0.04);
      put('box', '#654d3c', x, 1, s * 0.52, 0.04, 0.52, 0.03);
      put('box', '#654d3c', x, 1, s * 0.52, 0.38, 0.035, 0.03);
    }
    put('box', '#8a8277', s * 0.25, h + 1.1, -s * 0.2, 0.32, 1.4, 0.38);
    put('box', '#d6dfd4', s * 0.25, h + 1.83, -s * 0.2, 0.45, 0.16, 0.51);
    for (let i = 0; i < 7; i++)
      put(
        'sphere',
        i % 2 ? '#ffcf78' : '#af4545',
        -s * 0.43 + i * s * 0.143,
        h + 0.35,
        s * 0.55,
        0.09,
        0.12,
        0.09,
      );
    if (workshop) {
      put('roof', '#b55c45', -0.65, h + 1.2, 0.3, 0.85, 0.65, 0.7);
      put('box', '#ffcf78', -0.65, h + 1.08, 0.65, 0.35, 0.35, 0.03);
      for (let i = 0; i < 3; i++) {
        put('box', i % 2 ? '#ad4847' : '#457a60', s * 0.55, 0.5 + i * 0.17, -0.4 + i * 0.4, 0.5, 0.5, 0.5);
        put('box', '#e8c479', s * 0.55, 0.5 + i * 0.17, -0.4 + i * 0.4, 0.52, 0.07, 0.52);
      }
    }
    if (b.kind === 'store' || b.kind === 'lumber') {
      for (let i = 0; i < 4; i++)
        put(
          'cylinder',
          '#aa8050',
          s * 0.57,
          0.36 + i * 0.14,
          -0.45 + (i % 2) * 0.35,
          0.25,
          0.9,
          0.25,
          0,
          Math.PI / 2,
        );
    }
    if (b.kind === 'sawmill') {
      put('cylinder', '#657b78', s * 0.53, 0.8, 0, 0.7, 0.1, 0.7, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) put('box', '#a88456', s * 0.6, 0.3 + i * 0.1, 0.6, 0.55, 0.08, 0.7);
    }
    if (b.kind === 'quarry')
      for (let i = 0; i < 4; i++)
        put('rock', '#a5b5ad', s * 0.55, 0.35 + i * 0.13, -0.5 + i * 0.3, 0.6, 0.6, 0.6, i);
    // Slow, soft smoke puffs rather than stacked voxel cubes.
    for (let i = 0; i < 3; i++) {
      const t = (clock * 0.24 + i * 0.65) % 2;
      put(
        'sphere',
        '#bac6c0',
        s * 0.25 + t * 0.3,
        h + 2 + t,
        -s * 0.2,
        0.18 + t * 0.22,
        0.23 + t * 0.22,
        0.18 + t * 0.22,
      );
    }
  } else {
    put('cylinder', '#9dafa7', 0, 0.65, 0, 0.9, 1, 0.9);
    put('cylinder', '#d4ddcc', 0, 1.2, 0, 1.08, 0.2, 1.08);
    if (b.kind === 'nutcracker') {
      put('cylinder', '#a54c42', 0, 1.65, 0, 0.45, 0.7, 0.45);
      put('sphere', '#d9b78e', 0, 2.12, 0, 0.4, 0.4, 0.4);
      put('cylinder', '#254940', 0, 2.45, 0, 0.45, 0.42, 0.45);
      put('sphere', '#ffcf78', 0, 2.48, 0.23, 0.1, 0.1, 0.06);
      put('box', '#dec68f', 0, 1.7, 0.24, 0.35, 0.05, 0.04);
      put('cylinder', '#6b5641', 0.3, 1.7, 0, 0.1, 0.9, 0.1);
    }
    if (b.kind === 'snowglobe') {
      put('sphere', '#a7d8d5', 0, 1.65, 0, 0.85, 0.85, 0.85);
      put('cone', '#e8eee1', 0, 1.7, 0, 0.3, 0.5, 0.3);
      put('sphere', '#b6f6f1', 0, 2.2, 0, 0.2, 0.2, 0.2);
    }
    if (b.kind === 'jackbox') {
      put('box', '#a25150', 0, 1.5, 0, 0.7, 0.5, 0.7);
      put('cylinder', '#535b57', 0, 1.9, 0, 0.35, 0.7, 0.35, 0, -0.6);
      put('box', '#e2bc68', 0, 1.5, 0.36, 0.1, 0.5, 0.04);
    }
  }
  if (b.level > 1)
    for (const x of [-s * 0.45, s * 0.45]) put('sphere', '#ffcf78', x, 1.7, s * 0.5, 0.15, 0.15, 0.15);
  return v;
}

export function actors(g: Game) {
  const v: Part[] = [];
  for (const a of [
    ...g.troops,
    ...g.enemies.map((e) => ({ ...e, kind: e.clan })),
    ...g.elves.map((e) => ({ ...e, kind: 'elf' as const })),
    ...(g.santa.recovering <= 0 ? [{ ...g.santa, kind: 'santa' as const }] : []),
  ])
    for (const p of characterParts(a.kind)) {
      if (p.joint === 'cargo') continue;
      v.push({ ...p, x: p.x + a.x, y: p.y + heightAt(a.x, a.z), z: p.z + a.z });
    }
  return v;
}
