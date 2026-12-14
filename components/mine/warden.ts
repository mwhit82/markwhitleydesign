import * as T from 'three';
import { dist, floor, type Run } from '@/lib/mine/simulation';

// All wardens share the same three batches, including the animated limbs.
export function wardens(root: T.Group, g: Run, armour: T.BufferGeometry) {
  const rock = new T.MeshStandardMaterial({ roughness: 0.57, metalness: 0.24, flatShading: true });
  const stone = new T.InstancedMesh(new T.DodecahedronGeometry(1), rock, 32 * g.walkers.length);
  const band = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 12), rock, 20 * g.walkers.length);
  const glow = new T.InstancedMesh(
    new T.SphereGeometry(1, 14, 10),
    new T.MeshBasicMaterial(),
    12 * g.walkers.length,
  );
  const shell = new T.InstancedMesh(
    armour,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.21 }),
    g.walkers.length,
  );
  const batches = [stone, band, glow, shell];
  for (const batch of batches) {
    batch.frustumCulled = false;
    root.add(batch);
  }
  const body = new T.Object3D(),
    part = new T.Object3D(),
    color = new T.Color();
  function add(
    batch: T.InstancedMesh,
    tint: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    rx = 0,
    rz = 0,
  ) {
    part.position.set(x, y, z);
    part.rotation.set(rx, 0, rz);
    part.scale.set(a, b, c);
    part.updateMatrix();
    part.matrix.premultiply(body.matrix);
    batch.setMatrixAt(batch.count, part.matrix);
    batch.setColorAt(batch.count++, color.set(tint));
  }
  const slate = [
      '#414053',
      '#274571',
      '#562c3c',
      '#234448',
      '#523577',
      '#467ca1',
      '#965421',
      '#692e2b',
      '#b25076',
      '#623cb1',
    ][g.i],
    coal = '#191827',
    gold = '#c17a32';
  return () => {
    for (const batch of batches) batch.count = 0;
    for (const w of g.walkers) {
      if (w.banished || g.phase !== 'dig' || dist(w, g) > 40) continue;
      const pulse = w.hunting
          ? w.notice > 0 && Math.sin(w.notice * 6) > 0
            ? '#fff9aa'
            : '#ff2816'
          : w.investigate > 0 || w.search > 0
            ? '#61dbff'
            : '#ffb43c',
        stride = Math.sin(w.stride),
        bob = 0.064 * Math.abs(stride);
      body.position.set(w.x, floor(g.i, w.z), -w.z);
      body.rotation.set(
        w.hunting ? 0.18 : 0.045 * Math.sin(g.time * 2),
        Math.PI - w.yaw,
        0.03 * stride,
        'YXZ',
      );
      body.updateMatrix();
      if (w.kind) {
        const col = w.frozen ? '#99efff' : w.kind === 1 ? '#6fffc6' : '#b578ff';
        const y = 1.6 + Math.sin(g.time * 3 + w.home) * 0.16;
        add(stone, coal, 0, y, 0, 0.64, 0.74, 0.61);
        for (const side of [-1, 1]) {
          add(glow, col, side * 0.23, y + 0.08, 0.53, 0.145, 0.18, 0.1);
          add(stone, col, side * 0.46, y + 0.52, 0, 0.15, 0.5, 0.16, 0, -side * 0.36);
        }
        for (let k = -2; k <= 2; k++)
          add(
            stone,
            col,
            k * 0.21,
            y - 0.66,
            0.18 * Math.sin(g.time * 3 + k),
            0.12,
            0.3 + 0.16 * Math.cos(k + g.time * 4),
            0.14,
          );
        continue;
      }
      add(shell, '#ffffff', 0, bob, 0, 1, 1, 1);
      const blink = Math.sin(g.time * 2 + w.home) > 0.99 && !w.hunting ? 0.04 : 0.255;
      add(stone, coal, 0, 1.31 + bob, 0, 0.63, 0.64, 0.45);
      add(stone, slate, 0, 1.72 + bob, 0, 0.85, 0.61, 0.53);
      add(band, gold, 0, 1.1 + bob, 0, 0.57, 0.16, 0.45);
      add(stone, coal, 0, 2.15 + bob, 0.14, 0.64, 0.56, 0.51);
      add(band, gold, 0, 2.2 + bob, 0.52, 0.347, 0.2, 0.347, Math.PI / 2);
      add(band, coal, 0, 2.2 + bob, 0.635, 0.308, 0.08, 0.308, Math.PI / 2);
      add(glow, pulse, 0, 2.2 + bob, 0.67, 0.255, blink, 0.092);
      add(stone, coal, 0, 2.2 + bob, 0.754, 0.054, blink * 0.68, 0.033);
      add(glow, '#ffffe7', -0.108, 2.28 + bob, 0.755, 0.047, 0.047, 0.021);
      for (const k of [-1, 1]) {
        const swing = k * stride,
          lift = Math.max(0, k * Math.cos(w.stride)) * 0.27;
        add(stone, slate, k * 0.34, 0.76 + lift * 0.65, 0.19 * swing, 0.29, 0.51, 0.32, -0.43 * swing);
        add(stone, coal, k * 0.34, 0.28 + lift, 0.33 * swing + 0.1, 0.34, 0.31, 0.48);
        add(band, gold, k * 0.34, 0.43 + lift, 0.3 * swing, 0.32, 0.125, 0.345);
        add(stone, slate, k * 0.84, 1.73 + bob, 0, 0.44, 0.47, 0.52, 0.21, k * 0.4);
        add(stone, coal, k * 1.05, 1.29 + bob, -0.25 * swing, 0.26, 0.55, 0.3, 0.55 * swing);
        add(band, gold, k * 1.11, 1.05 + bob, -0.38 * swing, 0.34, 0.21, 0.35, 0.52 * swing);
        add(
          stone,
          slate,
          k * 1.14,
          0.78 + bob + 0.12 * swing * swing,
          -0.5 * swing + 0.03,
          0.44,
          0.5,
          0.43,
          0.62 * swing,
        );
        add(stone, gold, k * 0.47, 2.49 + bob, 0.1, 0.15, 0.39, 0.16, 0.13, -k * 0.54);
        add(stone, coal, k * 0.625, 2.77 + bob, 0.14, 0.09, 0.28, 0.104, -0.14, -k * 0.28);
        for (let j = 0; j < 3; j++)
          add(
            glow,
            pulse,
            k * (0.17 + j * 0.056),
            1.38 + j * 0.124 + bob,
            0.447,
            0.096,
            0.034,
            0.041,
            0,
            k * 0.32,
          );
      }
    }
    for (const batch of batches) {
      batch.visible = batch.count > 0;
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  };
}
