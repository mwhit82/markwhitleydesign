import * as T from 'three';
import {
  stock,
  shelfX,
  dungeonLevel,
  bounds,
  centre,
  clamp,
  floor,
  levels,
  side,
  vault,
  type Run,
  targetTile,
  dist,
} from '@/lib/mine/simulation';

export type Models = Record<string, T.BufferGeometry>;
export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!,
    f = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, 'white');
  f.addColorStop(0.2, '#ffffff88');
  f.addColorStop(0.55, '#ffffff28');
  f.addColorStop(1, '#ffffff00');
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}
let cachedStone: HTMLCanvasElement | undefined;
function stoneCanvas() {
  if (cachedStone) return cachedStone;
  const rand = random(36),
    n = 512,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!,
    pixels = c.createImageData(n, n),
    heights = new Float32Array(n * n);
  for (let k = 4; k <= n; k *= 2) {
    const f = Float32Array.from({ length: k * k }, rand);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = (x * k) / n,
          b = (y * k) / n,
          ix = a | 0,
          iy = b | 0;
        const sample = (j: number) =>
          T.MathUtils.lerp(f[(j % k) * k + ix], f[(j % k) * k + ((ix + 1) % k)], a - ix);
        heights[y * n + x] +=
          (Math.abs(T.MathUtils.lerp(sample(iy), sample(iy + 1), b - iy) - 0.48) - 0.17) *
          Math.pow(k, -0.18);
      }
  }
  for (let j = 0; j < n * n; j++) {
    const v = clamp(153 + heights[j] * 184 - 26 * Math.exp(-Math.abs(heights[j] - 0.02) * 60), 50, 255);
    pixels.data.set([v, v, v, 255], 4 * j);
  }
  c.putImageData(pixels, 0, 0);
  cachedStone = canvas;
  return canvas;
}
function stone() {
  const map = new T.CanvasTexture(stoneCanvas());
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
export function dispose(group: T.Object3D, models: Models) {
  const shared = new Set(Object.values(models)),
    mats = new Set<T.Material>();
  group.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose();
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite) && !shared.has(o.geometry)) o.geometry.dispose();
      mats.add(o.material);
    }
  });
  for (const m of mats) {
    if ('map' in m && m.map instanceof T.Texture) m.map.dispose();
    m.dispose();
  }
}
export function cave(g: Run, models: Models, menu: boolean) {
  const { i } = g,
    l = levels[i],
    rand = random(318 + i),
    root = new T.Group(),
    end = menu ? 36 : g.bell.z + 5;
  const glow = glowTexture(),
    map = stone();
  const stoneMat = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.48,
    roughnessMap: map,
    roughness: 0.65,
    vertexColors: true,
    flatShading: true,
  });
  const steel = new T.MeshStandardMaterial({
    map,
    roughness: 0.57,
    metalness: 0.21,
  });
  const lit = new T.MeshBasicMaterial(),
    block = new T.BoxGeometry(),
    tube = new T.CylinderGeometry(1, 1, 1, 10);
  const gemMat = new T.MeshStandardMaterial({
    roughness: 0.18,
    metalness: 0.12,
    flatShading: true,
    emissive: '#0b1320',
  });
  // Dither close props out of the chase camera, leaving the floor and actor intact.
  const cut = { value: 0 };
  function cutaway(shader: T.WebGLProgramParametersWithUniforms) {
    shader.uniforms.closeCut = cut;
    shader.fragmentShader =
      'uniform float closeCut;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
    #include <clipping_planes_fragment>
    if (closeCut > 0.0) {
      float screenNoise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
      if(1.0/gl_FragCoord.w < closeCut - screenNoise*.6) discard;
    }`,
      );
  }
  if (!menu) for (const mat of [steel, stoneMat, lit, gemMat]) mat.onBeforeCompile = cutaway;
  const rock = Array.from({ length: 4 }, (_, j) => {
    const geo = models['Basalt' + j].clone();
    const p = geo.getAttribute('position'),
      uv = [];
    for (let v = 0; v < p.count; v++)
      uv.push(p.getX(v) * 0.7 + p.getZ(v) * 0.23, p.getY(v) * 0.7 + p.getZ(v) * 0.4);
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return geo;
  });
  // Group repeat geometry by tunnel section for frustum culling.
  const obstacles = new Map<number, T.Group>();
  let section = root;
  function occluder(z: number) {
    section = new T.Group();
    obstacles.set(z, section);
    root.add(section);
  }
  const batches = new Map<
    string,
    {
      geo: T.BufferGeometry;
      mat: T.Material;
      parent: T.Group;
      transforms: T.Matrix4[];
      colors: T.Color[];
    }
  >();
  const helper = new T.Object3D();
  function put(
    geo: T.BufferGeometry,
    mat: T.Material,
    col: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    const key = [section.uuid, geo.uuid, mat.uuid, Math.floor(z / 24)].join('/');
    if (!batches.has(key))
      batches.set(key, {
        geo,
        mat,
        parent: section,
        transforms: [],
        colors: [],
      });
    const batch = batches.get(key)!;
    helper.position.set(x, y, -z);
    helper.scale.set(w, h, d);
    helper.rotation.set(rx, ry, rz);
    helper.updateMatrix();
    batch.transforms.push(helper.matrix.clone());
    batch.colors.push(new T.Color(col));
  }
  const sections: { mesh: T.InstancedMesh; z: number; detail: boolean }[] = [];
  const ornaments: T.Object3D[] = [];
  const lampMats = new Map<string, T.SpriteMaterial>();
  function halo(x: number, y: number, z: number, color: string, size: number) {
    if (!lampMats.has(color))
      lampMats.set(
        color,
        new T.SpriteMaterial({
          map: glow,
          color,
          transparent: true,
          opacity: 0.56,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
    const s = new T.Sprite(lampMats.get(color));
    s.position.set(x, y, -z);
    s.scale.setScalar(size);
    section.add(s);
    ornaments.push(s);
  }
  function sign(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    color = '#ffcb51',
    back = false,
  ) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 112;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#15171e';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 500, 100);
    ctx.font = '900 72px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 256, 82, 470);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const s = new T.Mesh(new T.PlaneGeometry(w, (w * 112) / 512), new T.MeshBasicMaterial({ map: tex }));
    s.position.set(x, y, -z);
    if (!menu) s.material.onBeforeCompile = cutaway;
    if (back) s.rotation.y = Math.PI;
    section.add(s);
    ornaments.push(s);
  }
  const palette = [
      '#776458',
      '#495878',
      '#743943',
      '#284940',
      '#434661',
      '#527996',
      '#8b5029',
      '#552d36',
      '#245866',
      '#423563',
    ],
    accent = [
      '#ffb857',
      '#5bfcff',
      '#ff5725',
      '#92fd63',
      '#ffc364',
      '#8dfbff',
      '#ffbb37',
      '#ff7356',
      '#ff779a',
      '#bf87ff',
    ][i];
  const ground = new T.BufferGeometry(),
    v: number[] = [],
    uv: number[] = [],
    colors: number[] = [];
  function vertex(x: number, z: number) {
    const y = floor(i, z),
      c = centre(i, z),
      k = Math.abs(x - c);
    const shade = new T.Color(palette[i]).multiplyScalar(0.65 + rand() * 0.4);
    const warm = Math.exp(-(((z % 12) - 6) ** 2) / 8 - (k - 4) ** 2 / 16);
    // Bake lamp pools, edge occlusion and the two rails into vertex colours.
    const occlusion = Math.min(1, Math.max(0.45, 1.52 - k * 0.105));
    shade.multiplyScalar(occlusion * (i === 0 && Math.abs(k - 1.2) < 0.45 ? 0.7 : 1));
    shade.add(new T.Color(accent).multiplyScalar(warm * (i === 0 ? 0.55 : 0.31)));
    v.push(x, y, -z);
    uv.push(x / 4, z / 4);
    colors.push(...shade.toArray());
  }
  for (let z = -10; z < end; z += 0.5) {
    const gap = g.gaps.find((p) => Math.abs(z + 0.25 - p.z) < p.size / 2);
    const [a, b] = bounds(i, z, !!g.lesson),
      c = centre(i, z);
    const left = gap?.safe === 1 ? c + 3.6 : a - 1,
      right = gap?.safe === -1 ? c - 3.6 : b + 1;
    const bridge = g.rooms.find((r) => r.exit && z > r.z + 5 && z < r.exit - 3.5);
    const strips = bridge
      ? [
          [left, right],
          [bridge.x - 4, bridge.x + 4],
        ]
      : [[left, right]];
    for (const [start, end] of strips)
      for (let x = start; x < end; x += 1) {
        const hi = Math.min(x + 1, end);
        vertex(x, z);
        vertex(hi, z);
        vertex(hi, z + 0.5);
        vertex(hi, z + 0.5);
        vertex(x, z + 0.5);
        vertex(x, z);
      }
  }
  ground.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  ground.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  ground.computeVertexNormals();
  const groundMesh = new T.Mesh(
    ground,
    new T.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale: 0.29,
      roughnessMap: map,
      roughness: 0.88,
      vertexColors: true,
    }),
  );
  groundMesh.receiveShadow = true;
  root.add(groundMesh);
  const chipsGeo = new T.DodecahedronGeometry(1, 0);
  const smallStone = new T.MeshStandardMaterial({
    roughness: 0.69,
    flatShading: true,
  });
  const pigment = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.53,
  });
  const rubble = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: T.ColorRepresentation,
  ) =>
    put(
      w < 0.79 ? chipsGeo : rock[Math.floor(rand() * 4)],
      w < 0.79 ? smallStone : stoneMat,
      color,
      x,
      y,
      z,
      w,
      h,
      d,
      rand() * 0.46 - 0.23,
      rand() * 0.38 - 0.19,
      rand() * 2,
    );
  const cluster = (x: number, y: number, z: number, size: number, col: string) => {
    for (let m = -2; m <= 2; m++) {
      const h = size * (1 - Math.abs(m) * 0.24) * (0.7 + rand() * 0.4);
      put(
        models.Gem,
        gemMat,
        new T.Color(col).multiplyScalar(1.5 + rand() * 1.4),
        x + m * size * 0.18,
        y + h * 0.47,
        z + rand() * 0.44,
        size * 0.213,
        h,
        size * 0.254,
        -m * 0.36,
        rand() * 0.44 - 0.22,
        rand() * 2,
      );
    }
    halo(x, y + size * 0.46, z - 0.35, col, size * 3);
  };
  // In the Hollow the unsupported span crumbles on approach. Keep the marked side ledge.
  const spans = (!menu && i === 2 ? g.gaps : []).map((gap) => {
    const planks = new T.InstancedMesh(block, steel, 8);
    root.add(planks);
    for (let j = 0; j < 8; j++) planks.setColorAt(j, new T.Color(j % 2 ? '#9f6434' : '#744d38'));
    return { gap, planks };
  });
  const lanterns: T.Group[] = [];
  const crystal = new T.MeshStandardMaterial({
    roughness: 0.14,
    metalness: 0.27,
    transparent: true,
    opacity: 0.79,
    flatShading: true,
    emissive: '#035265',
  });
  if (!menu) {
    for (let z = 9; z < end; z += 28) {
      const x = centre(i, z),
        y = floor(i, z);
      if (i === 9) {
        put(models.Gem, gemMat, '#925af3', x, y + 7, z, 1.5, 2, 1.5);
        for (let k = 0; k < 36; k++) {
          const a = (k * Math.PI) / 18;
          put(
            block,
            lit,
            '#ffd492',
            x + Math.sin(a) * 3,
            y + 7 + Math.cos(a) * 3,
            z,
            0.49,
            0.08,
            0.09,
            -a,
          );
        }
        halo(x, y + 7, z, '#905fff', 11);
      }
      if (i === 0) {
        put(models.Cart, pigment, 'white', x + 3.94, y, z, 0.96, 0.96, 0.96, 0, 0, 0.48);
        const fixture = new T.Group();
        fixture.position.set(x + 1.3, y + 5.81, -(z - 3));
        root.add(fixture);
        for (const [height, h, w, material] of [
          [-0.86, 1.72, 0.033, steel],
          [-1.84, 0.21, 0.38, steel],
          [-2.12, 0.47, 0.176, new T.MeshBasicMaterial({ color: '#fff3b8' })],
        ] as const) {
          const m = new T.Mesh(tube, material);
          m.scale.set(w, h, w);
          m.position.y = height;
          fixture.add(m);
        }
        lanterns.push(fixture);
        halo(x + 1.3, y + 3.68, z - 3, '#ffc45c', 4);
      }
      if (i === 1)
        for (const side of [-1, 1]) {
          for (let j = 0; j < 5; j++) {
            const h = 4 + (j % 3) * 2;
            put(
              models.Gem,
              crystal,
              j % 2 ? '#81fff5' : '#53abff',
              x + side * (6 + j * 0.31),
              y + h * 0.6,
              z + j,
              1,
              h,
              1,
              side * (0.14 + j * 0.084),
            );
            put(
              models.Gem,
              lit,
              '#62fff7',
              x + side * (6 + j * 0.31),
              y + h * 0.6,
              z + j,
              0.21,
              h * 0.83,
              0.2,
              side * (0.14 + j * 0.084),
            );
          }
          halo(x + side * 5, y + 3, z, '#4adfff', 9);
        }
      if (i === 4) {
        for (const side of [-1, 1]) {
          put(models.Sentinel, pigment, 'white', x + side * 4.23, y, z, 1, 1, 1, 0, 0, -side * 0.55);
          for (let k = 0; k < 5; k++)
            put(
              block,
              steel,
              '#585669',
              x + side * (5.5 - k * 0.24),
              y + 1.16 - k * 0.25,
              z - 2 - k * 0.6,
              4,
              0.51,
              0.77,
            );
        }
        put(block, steel, '#796889', x, y + 6, z, 12, 0.89, 2);
        for (let k = -4; k <= 4; k++)
          put(models.Gem, lit, '#96ffeb', x + k, y + 6, z - 1.06, 0.13, 0.24, 0.13);
      }
      if (i === 2)
        for (const side of [-1, 1]) {
          for (let j = 0; j < 6; j++)
            put(
              rock[1],
              stoneMat,
              '#583338',
              x + side * (7 - j * 0.48),
              y + j + 1.2,
              z + 1,
              1.1,
              2,
              1.32,
              -side * 0.43,
            );
          for (let j = 0; j < 5; j++)
            put(
              models.Gem,
              lit,
              '#ff9331',
              x + side * (5.5 - j * 0.36),
              y + j + 1,
              z,
              0.14,
              1,
              0.16,
              side * 0.4,
            );
          halo(x + side * 4, y + 1, z, '#ff5620', 8);
        }
    }
  }
  const cap = i === 3 ? new T.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.56) : null;
  for (let z = menu ? -10 : 0; z < end; z += 2) {
    const c = centre(i, z),
      y = floor(i, z),
      [a, b] = bounds(i, z, !!g.lesson);
    const height = [10, 16, 14, 14, 17, 16, 12, 15, 15, 18][i] + 2 * Math.sin(z * 0.21);
    const base = new T.Color(palette[i]).multiplyScalar(0.7 + rand() * 0.62);
    for (const dir of [-1, 1]) {
      const edge = dir < 0 ? a : b;
      const light = new T.Color(accent).multiplyScalar(0.66 * Math.exp(-(((z % 12) - 6) ** 2) / 7));
      rubble(edge + dir * 2.7, y + 2, z, 3.17, 4 + rand() * 3, 3.47, base.clone().add(light));
      rubble(edge + dir * 2.2, y + height * 0.73, z, 4.53, height * 0.53, 4.56, base);
      for (let j = 0; j < 9; j++) {
        const size = rand() ** 3 * 0.82 + 0.056;
        rubble(
          edge - dir * rand() * 2,
          y + size * 0.18,
          z + rand() * 2,
          size,
          size * 0.72,
          size * 0.8,
          base.clone().add(light),
        );
      }
      // Reuse batched rock, steel and gem meshes for each shaft's landmarks.
      if (i >= 5 && z % 6 === 0) {
        const x = edge - dir * 1.1;
        if (i === 5) {
          cluster(x, y, z, 3 + rand() * 4, '#75cfff');
          for (let j = 0; j < 6; j++) {
            const h = 1 + rand() * 4;
            put(
              models.Gem,
              gemMat,
              '#b3f6ff',
              x - dir * j * 0.68,
              y + 10,
              z + j * 0.48,
              0.52,
              h,
              0.52,
              Math.PI,
            );
          }
        }
        if (i === 6) {
          for (let row = 0; row < 3; row++) {
            const px = x - dir * (row % 2) * 1.4,
              py = y + 2 + row * 2.45;
            for (let k = 0; k < 6; k++) {
              const a = (k * Math.PI) / 3;
              put(
                block,
                steel,
                '#ffb238',
                px + Math.sin(a) * 1.35,
                py + Math.cos(a) * 1.35,
                z,
                1.72,
                0.28,
                1.42,
                -a,
              );
            }
            put(models.Gem, lit, row === 1 ? '#ffdb48' : '#ef7010', px, py, z, 0.98, 1.16, 0.82);
          }
          halo(x, y + 4, z - 1, '#ff8f16', 8);
        }
        if (i === 7) {
          put(tube, steel, '#434552', x, y + 5, z, 0.87, 11, 0.87);
          for (let j = 0; j < 5; j++) {
            put(tube, steel, '#8187a4', x, y + j * 2 + 0.6, z, 1.1, 0.54, 1.1);
            put(tube, lit, '#ff5721', x, y + j * 2 + 1, z, 1, 0.18, 1);
          }
          put(block, steel, '#47566b', x - dir * 2, y + 7, z, 0.75, 6, 0.7, dir * 0.92);
          halo(x, y + 3, z - 1, '#ff4729', 6);
        }
        if (i === 8) {
          for (let j = -3; j <= 3; j++) {
            const h = 2 + rand() * 3,
              a = j * 0.34,
              px = x - Math.sin(a) * h,
              py = y + Math.cos(a) * h;
            put(tube, gemMat, '#ff6078', (x + px) / 2, (y + py) / 2, z, 0.2, h, 0.2, a);
            for (const side of [-1, 1]) {
              put(
                tube,
                gemMat,
                '#ff89af',
                px + side * 0.27,
                py + 0.47,
                z,
                0.12,
                1.2,
                0.12,
                -side * 0.52,
              );
              put(models.Gem, lit, '#ffb6bc', px + side * 0.56, py + 0.96, z, 0.17, 0.23, 0.17);
            }
          }
          halo(x, y + 3, z, '#ff4b89', 7);
        }
        if (i === 9) {
          for (let j = 0; j < 12; j++) {
            const d = 0.05 + rand() ** 4 * 0.29;
            put(
              models.Gem,
              lit,
              j % 2 ? '#ffda89' : '#aaaaff',
              x - dir * rand() * 6,
              y + 4 + rand() * 7,
              z + rand() * 6,
              d,
              d,
              d,
            );
          }
          cluster(x, y, z, 4, '#a361ff');
        }
      }
      if ((i === 1 && z % 6 === 0) || (z % 26 === 0 && i === 2))
        cluster(
          edge - dir * 0.91,
          y,
          z,
          1.6 + rand() * 4,
          i === 1 ? (dir === 1 ? '#318cff' : '#18efdb') : '#fc4723',
        );
      if (cap && z % 6 === 0) {
        // Big luminous gills, speckled caps and trailing vines.
        for (let k = 0; k < 4; k++) {
          const x = edge - dir * (0.9 + rand() * 1.25),
            h = k === 0 ? 3.3 + rand() * 3.7 : 0.38 + rand(),
            pz = z + k * 0.96;
          const col = (z % 12 === 0) === (dir === 1) ? '#d772ff' : '#68ffce';
          const py = floor(i, pz);
          put(tube, steel, '#86af85', x, py + h * 0.49, pz, h * 0.095, h, h * 0.095);
          put(tube, lit, col, x, py + h, pz, h * 0.495, 0.13, h * 0.495);
          put(cap, gemMat, col, x, py + h, pz, h * 0.53, h * 0.34, h * 0.53);
          if (!k) {
            for (let dot = 0; dot < 7; dot++) {
              const theta = dot * 2.4,
                r = 0.14 + (0.29 * (dot % 4)) / 3;
              put(
                cap,
                lit,
                '#fff1be',
                x + Math.cos(theta) * r * h,
                py + h * (1 + 0.34 * Math.sqrt(1 - (r / 0.53) ** 2)),
                pz + Math.sin(theta) * r * h,
                h * 0.048,
                h * 0.04,
                h * 0.048,
              );
            }
            halo(x, py + h, pz, col, 4);
          }
        }
        for (let v = 0; v < 5; v++) {
          const len = rand() * 4 + 2,
            vx = c + dir * (2 + rand() * 3.5);
          put(tube, steel, '#376c37', vx, y + 10 - len / 2, z + v * 0.43, 0.055, len, 0.055);
          put(models.Gem, lit, '#abfb6e', vx, y + 10 - len, z + v * 0.43, 0.08, 0.19, 0.08);
        }
      }
      if (i === 4 && z % 12 === 6) {
        const x = c + dir * 5.52;
        for (let k = 0; k < 8; k++) {
          const size = k === 0 || k === 7 ? 1.05 : 0.79;
          put(tube, steel, k % 2 ? '#726483' : '#766d8b', x, y + k + 0.42, z, size, 0.94, size);
          put(tube, lit, k % 3 ? '#ffbe59' : '#64f9df', x, y + k + 0.914, z, size, 0.055, size);
        }
        for (let tier = 0; tier < 5; tier++)
          put(
            block,
            steel,
            '#837381',
            x - dir * tier * 0.58,
            y + 7.64 + tier * 0.62,
            z,
            3.25,
            0.72,
            2.15,
          );
        put(block, lit, '#56ffed', x - dir * 0.81, y + 3.8, z, 0.18, 2.7, 0.18);
        put(block, steel, '#a57a44', c + dir * 1.5, y + 10.74, z, 3, 0.7, 2);
        if (dir === 1) {
          put(models.Gem, lit, '#ffde67', c, y + 9.34, z, 0.6, 1.2, 0.58);
          halo(c, y + 9.3, z, '#ffb038', 6);
        }
      }
      if (i === 0 && z % 12 === 6) {
        const px = c + dir * 4.95;
        put(block, steel, '#604433', px, y + 2.95, z, 0.47, 6.2, 0.48, dir * 0.062);
        put(block, steel, '#97512b', px - dir * 0.97, y + 4.95, z, 0.32, 3.1, 0.35, dir * 0.89);
        for (const dy of [0.5, 2.9, 4.15])
          put(block, steel, '#43445a', px + dir * (3 - dy) * 0.062, y + dy, z, 0.56, 0.35, 0.534);
        put(block, steel, '#373543', px - dir * 0.29, y + 3.014, z, 0.37, 1.3, 0.48);
        put(block, lit, accent, px - dir * 0.34, y + 3, z, 0.395, 0.88, 0.522);
        halo(px - dir * 0.57, y + 3, z - 0.33, accent, 4.5);
        if (dir === -1) put(block, steel, '#935935', c, y + 5.98, z, 11, 0.48, 0.52);
      }
      if (i === 0 || (i === 2 && z % 18 > 9)) {
        const theta = Math.atan((centre(i, z + 1) - centre(i, z - 1)) * 0.5);
        if (!g.gaps.some((p) => Math.abs(p.z - z) < p.size * 0.5 + 0.92)) {
          put(
            block,
            steel,
            '#a7988b',
            c + dir * 1.22,
            y + 0.092,
            z,
            0.102,
            0.117,
            2.36,
            0,
            Math.atan((floor(i, z + 1) - floor(i, z - 1)) * 0.5),
            -theta,
          );
          if (dir === 1) put(block, steel, '#73503b', c, y + 0.008, z, 3.58, 0.078, 0.24, 0, 0, -theta);
        }
      }
      if (i === 0 || i === 2)
        put(
          tube,
          steel,
          dir > 0 ? '#ae5933' : '#5e5361',
          c + dir * 4.7,
          y + 5.4 + Math.sin(z * 0.12) * 0.23,
          z,
          0.19,
          2.6,
          0.19,
          0,
          1.42,
          -Math.atan((centre(i, z + 1) - centre(i, z - 1)) * 0.5),
        );
    }
    rubble(c, y + height + 3, z, menu || g.lesson ? 9 : 18, 4, 5, base);
    if (z % 6 === 0) rubble(c + rand() * 9 - 4, y + height, z, 1.1, rand() * 3.4, 1.17, base);
    if (i === 2 && z % 10 === 0)
      for (let j = 0; j < 6; j++)
        put(block, steel, '#756469', c - 5, y + 2.6, z, 0.36, 4, 0.35, (j * Math.PI) / 6, 0, 0);
  }
  const gold = '#ffdf49';
  const chambers = (menu ? [] : g.rooms).map((r) => {
    const y = floor(i, r.z),
      at = (d: number) => r.origin + r.dir * d;
    const tone = [
      '#58868e',
      '#5880c8',
      '#bd514a',
      '#bffd53',
      '#eda950',
      '#8dfbff',
      '#ffbb37',
      '#ff7356',
      '#ff779a',
      '#bf87ff',
    ][i];
    const title = r.name.toUpperCase();
    sign(r.dir === 1 ? title + '  →' : '←  ' + title, at(4.7), 3.32 + y, r.z + 1.5, 4.3, gold);
    for (const dir of [-1, 1]) {
      const z = r.z + dir * 4.32;
      for (let d = 8; d < Math.abs(r.x - r.origin) + 20; d += 2.45) {
        if (!r.exit || dir === -1 || Math.abs(at(d) - r.x) > 5)
          rubble(at(d), y + 2, z + dir * 2.24, 2.4, 5.7, 2.4, palette[i]);
        rubble(at(d), y + 5.5, z, 2.7, 1.9, 4.4, palette[i]);
      }
      for (const d of [8.8, Math.abs(r.x - r.origin) - 3.1]) {
        put(block, steel, '#755643', at(d), y + 1.92, z, 0.5, 5.52, 0.5);
        put(block, steel, '#322738', at(d), y + 2, z, 0.6, 1.25, 0.6);
        put(block, lit, gold, at(d), y + 2, z - dir * 0.32, 0.4, 0.78, 0.07);
        halo(at(d), y + 2, z - dir * 0.48, gold, 3.6);
        if (dir === 1) put(block, steel, '#694435', at(d), y + 4.12, r.z, 0.61, 0.61, 9);
      }
      if (!r.exit || dir === -1) cluster(r.x + r.dir * 1.8, y, z - dir * 0.88, 2.9, tone);
      cluster(r.x + r.dir * 16.6, y, z - dir * 1.4, 2.6, l.colors[2]);
      for (let d = 3; d < 10; d += 1.4)
        put(
          block,
          lit,
          gold,
          at(d),
          floor(i, r.z + dir * 0.32) + 0.085,
          r.z + dir * 0.32,
          0.18,
          0.05,
          1,
          0,
          0,
          r.dir * dir * 0.77,
        );
    }
    halo(r.x + r.dir * 16.8, y + 1.6, r.z, '#f6b733', 6);
    const gate = new T.Group();
    if (r.exit) {
      const teal = '#5fffe1';
      root.add(gate);
      gate.position.set(r.x, floor(i, r.z + 4.5), -r.z - 4.5);
      for (let j = -3; j <= 3; j++) {
        const slat = new T.Mesh(block, steel);
        slat.position.set(j, 2, 0);
        slat.scale.set(0.53, 4.8, 0.36);
        gate.add(slat);
      }
      sign('BYPASS', r.x, gate.position.y + 2.95, r.z + 4, 3.35, teal);
      for (let z = r.z + 5; z < r.exit - 2; z += 1.75) {
        const h = floor(i, z);
        for (const side of [-1, 1]) {
          rubble(r.x + side * 5.15, h + 1.92, z, 2.3, 4.95, 2.5, palette[i]);
          put(block, lit, teal, r.x + side * 0.38, h + 0.086, z, 0.14, 0.06, 1, 0, 0, -side * 0.89);
        }
        rubble(r.x, h + 6.42, z, 5, 2.2, 2.35, palette[i]);
      }
      for (let d = 7; d < Math.abs(r.x - r.origin) + 5; d += 2.3) {
        const x = at(d),
          h = floor(i, r.exit);
        rubble(x, h + 2, r.exit + 5.74, 2.5, 4.7, 2.45, palette[i]);
        if (Math.abs(x - r.x) > 5) rubble(x, h + 2, r.exit - 5.63, 2.5, 4.7, 2.1, palette[i]);
        rubble(x, h + 6.6, r.exit, 2.7, 2.4, 5.6, palette[i]);
        for (const side of [-1, 1])
          put(
            block,
            lit,
            teal,
            x,
            floor(i, r.exit + side * 0.36) + 0.08,
            r.exit + side * 0.36,
            0.14,
            0.07,
            1,
            0,
            0,
            -r.dir * side * 0.86,
          );
      }
      sign(r.dir === 1 ? '←  TRACKS' : 'TRACKS  →', r.x, floor(i, r.exit) + 2.72, r.exit + 2.8, 4, teal);
      halo(r.x, floor(i, r.exit) + 2, r.exit, teal, 3.1);
    }
    const core = new T.Mesh(models.Gem, new T.MeshBasicMaterial({ color: '#fffadb' }));
    root.add(core);
    core.scale.set(0.51, 0.8, 0.51);
    for (let k = 0; k < 3; k++)
      put(tube, steel, '#6f5541', r.x, y + 0.14 + k * 0.18, r.z, 1.42 - k * 0.19, 0.21, 1.42 - k * 0.19);
    put(tube, lit, gold, r.x, y + 0.53, r.z, 0.93, 0.095, 0.93);
    halo(r.x, y + 1.65, r.z, gold, 5.4);
    return { r, core, y, gate };
  });
  // Rebuild only the nearby face when a blow lands. Each tile carries
  // separate layers of rock, bright veins and smaller chips that fall away.
  const chips = menu ? [] : g.tiles;
  const blocks = (geo: T.BufferGeometry, mat: T.Material, count: number) => {
    const m = new T.InstancedMesh(geo, mat, count);
    m.frustumCulled = false;
    m.count = 0;
    root.add(m);
    return m;
  };
  const stoneBlocks = blocks(rock[1], stoneMat, chips.length * 7);
  const lines = blocks(block, lit, chips.length * 26);
  const crust = blocks(block, steel, chips.length);
  const vein = blocks(models.Gem, gemMat, chips.length * (g.lesson ? 30 : 10));
  function stamp(
    m: T.InstancedMesh,
    col: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    tilt = 0,
  ) {
    helper.position.set(x, y, -z);
    helper.scale.set(w, h, d);
    helper.rotation.set(angle, 0, tilt);
    helper.updateMatrix();
    m.setMatrixAt(m.count, helper.matrix);
    m.setColorAt(m.count++, new T.Color(col));
  }
  let lastSection = '',
    lastTarget = -1,
    lastHits = -1;
  const cache = new T.Group(),
    lock = new T.Group();
  const dungeon = g.rooms.at(-1);
  if (!menu && dungeon) {
    const r = dungeon,
      y = floor(i, r.z),
      x = (d: number) => r.x + d * r.dir;
    root.add(cache, lock);
    section = lock;
    put(block, steel, '#503471', x(17.5), y + 2.5, r.z, 0.85, 6, 9);
    for (let j = -3; j <= 3; j++) put(block, lit, '#ee85ff', x(17), y + 2, r.z + j, 0.12, 4, 0.12);
    section = root;
    for (const side of [-1, 1]) {
      put(block, steel, '#493452', x(29), y + 2.6, r.z + side * 4.4, 24, 7, 0.9);
      put(block, lit, '#ff9aed', x(29), y + 0.6, r.z + side * 3.88, 24, 0.06, 0.06);
    }
    put(block, steel, '#20172f', x(29), y + 5.4, r.z, 24, 1, 9);
    for (let j = 0; j < 3; j++) {
      const z = r.z + (j % 2 ? -1 : 1) * -1.7;
      put(block, steel, '#493463', x(21 + j * 6), y + 2, z, 1.3, 6, 4.4);
      put(block, lit, '#bf94ff', x(21 + j * 6), y + 2, z + (j % 2 ? -1 : 1) * 2.26, 1.38, 5, 0.09);
    }
    sign('DUNGEON LV ' + dungeonLevel(i), x(16), y + 3.55, r.z, 4, '#e6afff');
    ornaments[ornaments.length - 1].rotation.y = (-r.dir * Math.PI) / 2;
    section = cache;
    put(block, steel, '#f6b434', x(37), y + 0.54, r.z, 1.7, 1, 1.7);
    put(models.Gem, lit, '#ff9bff', x(37), y + 1.67, r.z, 0.48, 0.64, 0.48);
    section = root;
  }
  function survey(t: number, low: boolean, reduced: boolean) {
    lock.visible = !g.dungeonOpen || !dungeon?.found;
    cache.visible = !g.treasure;
    for (const { gap, planks } of spans) {
      const age = gap.brokenAt < 0 ? 0 : t - gap.brokenAt;
      planks.visible = age < 0.88 && Math.abs(g.z - gap.z) < 40 && (!reduced || gap.brokenAt < 0);
      if (!planks.visible) continue;
      for (let j = 0; j < 8; j++) {
        const z = gap.z + gap.size * ((j + 0.5) / 8 - 0.5);
        const fall = Math.max(0, age - j * 0.033);
        helper.position.set(centre(i, z), floor(i, z) - 0.075 - 14 * fall * fall, -z);
        helper.scale.set(7.2, 0.17, 0.49);
        helper.rotation.set(fall * 2, 0, (j % 2 ? 1 : -1) * fall * 0.9);
        helper.updateMatrix();
        planks.setMatrixAt(j, helper.matrix);
      }
      planks.instanceMatrix.needsUpdate = true;
    }
    const range = low ? 38 : 54;
    for (const { mesh, z, detail } of sections)
      mesh.visible = Math.abs(g.z - z) < (detail ? range * 0.57 : range) + 12;
    for (const o of ornaments) o.visible = Math.abs(g.z + o.position.z) < range;
    for (const lamp of lanterns) {
      lamp.visible = Math.abs(g.z + lamp.position.z) < 30;
      lamp.rotation.z = reduced ? 0 : 0.15 * Math.sin(t * 1.3 + lamp.position.z);
    }
    motes.geometry.setDrawRange(0, low ? 370 : 1200);
    if (menu) return;
    for (const { r, core, y, gate } of chambers) {
      if (r.exit) {
        gate.visible = !r.found;
      }
      core.visible = !r.found && dist(r, g) < 25;
      core.rotation.set(0.38, t, 0.44);
      core.position.set(r.x, y + 1.68 + 0.19 * Math.sin(t * 3), -r.z);
    }
    const target = targetTile(g);
    const section =
      (g.lesson?.scanned ? 'lit' : '') +
      g.cycle +
      '/' +
      Math.round(g.z / 8) +
      '/' +
      Math.round(g.x / 5) +
      '/' +
      low;
    const hits = chips.reduce((sum, n) => sum + n.hp, 0);
    if (section === lastSection && target === lastTarget && hits === lastHits) return;
    lastSection = section;
    lastTarget = target;
    lastHits = hits;
    stoneBlocks.count = vein.count = lines.count = crust.count = 0;
    for (const [j, n] of chips.entries()) {
      if (!n.hp || dist(n, g) > (low ? 20 : 29)) continue;
      const chamber = g.rooms[n.index];
      if (n.deep && !chamber.found && dist(chamber, g) > 9) continue;
      const y = floor(i, n.z),
        rr = random(j * 89 + 17),
        damage = n.full - n.hp;
      const tint = new T.Color(palette[i]).multiplyScalar(0.65 + rr() * 0.46);
      stamp(crust, tint.clone().multiplyScalar(0.91), n.x, y + 1.95, n.z, 2.76, 5.15, 2.76);
      for (let v = 0; v < 6 - Math.min(3, damage); v++) {
        stamp(
          stoneBlocks,
          tint.clone().multiplyScalar(0.72 + rr() * 0.52),
          n.x,
          y + Math.floor(v / 2) * 1.42,
          n.z + (v % 2 ? 1 : -1) * (g.lesson ? 0.33 : 0.66),
          1.24 + rr() * 0.15,
          1.03 + rr() * 0.38,
          g.lesson ? 0.8 : 0.96,
          rr() * 0.48,
        );
      }
      const seam = n.relic ? '#ffe897' : n.kind < 0 ? '#977462' : l.colors[n.kind];
      const dir = Math.sign(g.x - n.x) || 1;
      const face = n.x + dir * 1.47;
      if (g.lesson) {
        // Run the training vein across the face towards the tracks, above the stone.
        const tint = g.lesson.scanned ? '#89f4ff' : '#443732';
        for (const side of [-1, 1]) {
          let h = y + 0.79;
          for (let k = 0; k < 10; k++) {
            const x = n.x + (k - 4.5) * 0.25;
            const rise = 0.065 + Math.sin(2 * k) * 0.145;
            const z = n.z + side * 1.42;
            stamp(
              lines,
              tint,
              x,
              h + rise / 2,
              z,
              Math.hypot(0.25, rise) + 0.03,
              0.025,
              0.08,
              0,
              Math.atan2(rise, 0.25),
            );
            if (g.lesson.scanned) {
              const size = 0.08 + rr() * 0.095;
              stamp(
                vein,
                seam,
                x,
                h + rise / 2,
                z,
                size,
                size * (1.25 + rr()),
                0.145,
                0.34 * side,
                rr() * 2 - 1,
              );
              if (k % 2 === 0)
                stamp(
                  vein,
                  '#75bfdf',
                  x + 0.09,
                  h - 0.05,
                  z + side * 0.08,
                  0.08,
                  0.12,
                  0.1,
                  0.25,
                  rr() - 0.5,
                );
            }
            h += rise;
          }
        }
        for (let k = 0; k < damage * 2; k++)
          stamp(
            lines,
            '#151015',
            n.x + Math.cos(k * 2.4) * 0.5,
            y + 1.1 + Math.sin(k * 2.4) * 0.4,
            n.z - 1.7,
            0.085,
            0.73,
            0.06,
            k,
          );
        continue;
      }
      // Veins branch rather than disappearing as their casing splits.
      for (let k = 0; k < 10; k++) {
        const u = k * 0.256 - 1.16;
        const v = 1.43 + Math.sin(u * (2 + n.kind) + j) * 0.14 + u * 0.22;
        stamp(
          vein,
          new T.Color(seam).multiplyScalar(1.4 + rr()),
          face,
          y + v,
          n.z + u,
          0.13,
          0.19 + rr() * 0.09,
          0.078 + damage * 0.017,
          1.3 - 0.38 * Math.cos(u * 3 + j),
        );
        stamp(
          lines,
          seam,
          face,
          y + v,
          n.z + u,
          0.14,
          0.041 + rr() * 0.039,
          0.3,
          0.38 * Math.cos(u * 3 + j),
        );
        if (k % 3 === 1 && n.kind > 0)
          stamp(lines, seam, face, y + v + 0.16, n.z + u, 0.16, 0.38, 0.07, n.kind === 2 ? 0.67 : -0.54);
      }
      if (n.relic)
        for (let k = 0; k < 8; k++)
          stamp(
            lines,
            '#fffadb',
            face,
            y + 2.07 + 0.32 * Math.sin(k * 0.785),
            n.z + 0.32 * Math.cos(k * 0.785),
            0.15,
            0.115,
            0.21,
            k * 0.785,
          );
      for (let k = 0; k < damage * 2; k++) {
        const a = k * 2.4 + j;
        stamp(
          lines,
          '#100d15',
          face + dir * 0.08,
          y + 1.48 + 0.38 * Math.cos(a),
          n.z + 0.38 * Math.sin(a),
          0.15,
          0.78,
          0.046,
          a,
        );
      }
      if (j === target)
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            const u = Math.abs(n.x - g.x) > Math.abs(n.z - g.z);
            const x = u ? n.x + dir * 1.79 : n.x + a * 1.05,
              z = u ? n.z + a * 1.05 : n.z + Math.sign(g.z - n.z) * 1.79;
            stamp(lines, gold, x, y + 1.65 + b * 0.78, z, 0.055, 0.39, 0.055);
            stamp(
              lines,
              gold,
              x - (u ? 0 : a * 0.17),
              y + 1.65 + b * 0.95,
              z - (u ? a * 0.17 : 0),
              u ? 0.055 : 0.39,
              0.055,
              u ? 0.39 : 0.055,
            );
          }
    }
    for (const m of [crust, stoneBlocks, lines, vein]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  for (const p of menu ? [] : g.rock) {
    const y = floor(i, p.z);
    if (p.r === 2.15) {
      put(tube, steel, '#283745', p.x, y + 1.36, p.z, 1.95, 2.72, 1.95);
      continue;
    }
    rubble(p.x, y + p.h * 0.47, p.z, p.r, p.h * 0.65, p.r, palette[i]);
    if (p.h < 3) put(block, steel, '#928686', p.x, y + p.h - 0.1, p.z, 2.95, 0.17, 2.95);
  }
  for (const z of menu ? [] : g.gates) {
    occluder(z);
    const x = centre(i, z),
      y = floor(i, z);
    put(block, steel, '#6c5241', x, y + 2.57, z, 18.4, 2.29, 1.44);
    for (const s of [-1, 1]) {
      put(block, steel, '#26212b', x + s * 3.8, y + 2.44, z, 0.25, 2.6, 1.69);
      sign('SLIDE', x, y + 2.86, z + s * 0.77, 4.6, '#ffcf37', s > 0);
      for (let j = -16; j <= 16; j++)
        put(block, lit, '#ffa52b', x + j * 0.55, y + 1.82, z + s * 0.735, 0.228, 0.62, 0.039, -0.48);
    }
  }
  section = root;
  const spike = new T.ConeGeometry(0.43, 1.9, 6);
  for (const gap of menu ? [] : g.gaps) {
    const c = centre(i, gap.z),
      y = floor(i, gap.z);
    for (const dir of [-1, 1]) {
      const z = gap.z + dir * gap.size * 0.51;
      put(block, steel, '#5e4e4e', c - gap.safe * 2, floor(i, z) - 1.66, z, 11.2, 3.31, 0.28);
      put(block, lit, accent, c - gap.safe * 2, floor(i, z) + 0.04, z, 11.2, 0.08, 0.16);
      sign(g.lesson ? 'Jump' : 'JUMP', c - gap.safe * 3.7, floor(i, z) + 1.25, z, 2.86, accent, dir > 0);
    }
    // Sloping takeoff lips mark both edges of the shortcut.
    for (const dir of [-1, 1]) {
      const z = gap.z + dir * (gap.size / 2 + 1),
        y = floor(i, z);
      put(
        block,
        steel,
        '#b57747',
        c,
        y + 0.09,
        z,
        5,
        0.19,
        2.15,
        0,
        -dir * 0.21 + Math.atan(floor(i, z + 0.5) - floor(i, z - 0.5)),
      );
      for (const sign of [-1, 1])
        put(
          block,
          lit,
          accent,
          c + sign * 0.59,
          y + 0.217,
          z,
          1.5,
          0.06,
          0.19,
          0,
          -dir * 0.21 + Math.atan(floor(i, z + 0.5) - floor(i, z - 0.5)),
          sign * dir * 0.48,
        );
    }
    put(block, lit, '#380d18', c, y - 2.36, gap.z, 38, 0.2, gap.size);
    for (let row = 0; row < 4; row++) {
      const z = gap.z + gap.size * ((row + 0.5) / 4 - 0.5);
      for (let j = -4; j <= 18; j++) {
        const x = centre(i, z) - gap.safe * (j * 0.83 + (row % 2) * 0.32);
        const h = floor(i, z);
        put(spike, steel, '#c4b4bb', x, h - 1.22, z, 1, 1, 1);
        put(spike, lit, '#ff6248', x, h - 0.43, z, 0.19, 0.19, 0.19);
      }
    }
    halo(c, y - 0.88, gap.z, '#ff4615', 7);
  }
  if (!menu) {
    const { x, z } = g.bell,
      y = floor(i, z);
    for (let j = -3; j <= 3; j++) rubble(x + j * 3, y + 4, z + 6, 4, 8, 3, palette[i]);
    if (g.lesson) {
      sign('Seam', g.tiles[0].x, y + 5.1, z, 3.4, '#75ffdd');
      section = root;
    } else {
      occluder(z);
      put(block, steel, '#c97827', x, y + 0.62, z + 1.7, 1.15, 1.24, 0.94);
      put(tube, lit, '#ff3b18', x, y + 1.47, z + 1.7, 0.35, 0.5, 0.35);
      halo(x, y + 1.5, z + 1.7, '#ff421c', 4);
      sign('ALARM', x, y + 3.49, z, 3.9);
      section = root;
      const h = vault(i);
      for (let j = 0; j < 8; j++) {
        const x = centre(i, h) + side(i) * (3 + j * 1.35),
          z = h - 2 + Math.sin(j * 0.6);
        put(models.Gem, lit, l.colors[2], x, floor(i, z) + 0.14, z, 0.11, 0.24, 0.14, -side(i) * 0.65);
      }
      cluster(centre(i, h) + side(i) * 17, floor(i, h), h, 3, l.colors[2]);
    }
  } else {
    cluster(4, 0.08, 4.8, 1.88, '#29f7ff');
    cluster(0.42, 0, 5.6, 1.2, '#ffad25');
    cluster(3.69, 0, 2.9, 0.64, '#50edff');
    for (let k = 0; k < 32; k++) rubble(rand() * 6, 0, 2 + rand() * 5, 0.17, 0.13, 0.22, '#9c8674');
  }
  if (!menu)
    for (const { x, z } of g.refuges) {
      const y = floor(i, z),
        mint = '#53ffcc',
        tilt = Math.atan((floor(i, z + 2) - floor(i, z - 2)) * 0.25);
      for (let k = 0; k < 40; k++) {
        const a = (k * Math.PI) / 20,
          offset = 2.5 * Math.sin(a);
        put(
          block,
          lit,
          mint,
          x + 2.5 * Math.cos(a),
          floor(i, z + offset) + 0.11,
          z + offset,
          0.13,
          0.094,
          0.391,
          0,
          tilt,
          a,
        );
      }
      for (const side of [-1, 1]) {
        put(tube, steel, '#245457', x + side * 1.33, y + 1.32, z + 0.4, 0.11, 2.86, 0.11);
        put(tube, lit, mint, x + side * 1.33, y + 1.49, z + 0.4, 0.122, 2.37, 0.122);
        halo(x + side * 1.33, y + 1.68, z + 0.4, mint, 2.5);
      }
      sign('SAFE ZONE', x, y + 2.76, z + 0.39, 2.9, mint);
      sign('SAFE ZONE', x, y + 2.76, z + 0.41, 2.9, mint, true);
    }
  // The exchange is tucked behind the tram arch, at negative depth.
  if (!menu) {
    const brass = '#dd9147',
      mint = '#7efde5',
      walnut = '#86462f',
      jade = '#214947';
    // Seal the entire end of the mine beyond the stall, including the
    // previously open corners around the tram arch.
    put(block, steel, '#403442', 0, 5, -13.5, 32, 16, 1.2);
    put(block, steel, '#37313c', 0, 8, -3.25, 32, 8, 1);
    for (const dir of [-1, 1]) {
      put(block, steel, '#493743', dir * 10, 2, -3.6, 14, 6, 1.4);
      for (let k = 0; k < 8; k++) rubble(dir * (4 + k * 1.3), 2.6, -3.8, 1.7, 5, 2.35, palette[i]);
    }
    for (let row = 0; row < 10; row++)
      for (let j = -5; j <= 5; j++)
        put(
          block,
          steel,
          (row + j) % 2 ? '#86462f' : '#724333',
          (j + (row % 2) * 0.5) * 1.16,
          row * 0.54 + 0.24,
          -12.74,
          1.135,
          0.512,
          0.25,
        );
    put(block, steel, jade, 0, 2.14, -12.47, 4.93, 2.96, 0.16);
    for (const side of [-1, 1]) put(block, steel, brass, side * 2.47, 2.14, -12.34, 0.088, 2.96, 0.14);
    for (const h of [0.66, 3.62]) put(block, steel, brass, 0, h, -12.34, 5, 0.09, 0.13);
    put(block, steel, '#341a30', 0, 5.25, -8, 34, 0.6, 11);
    for (const side of [-1, 1]) {
      put(block, steel, '#452937', side * 16.3, 2, -8, 1, 7, 11);
      put(block, steel, jade, side * 10.4, 2, -11.8, 11.4, 7, 2);
      put(block, steel, walnut, side * 10.4, 1.93, -4, 11, 5.7, 0.58);
      for (const y of [0.3, 4.36]) put(block, lit, brass, side * 10.4, y, -10.66, 11.4, 0.08, 0.1);
      sign(side > 0 ? 'FIELD KIT' : 'PICKAXES', side * 10.4, 3.86, -10.64, 4, mint, true);
    }
    stock.forEach((item, j) => {
      const x = shelfX(j);
      put(block, steel, walnut, x, 0.52, -10.34, 3.42, 1.04, 1.4);
      put(block, steel, brass, x, 1.05, -10.34, 3.54, 0.12, 1.55);
      put(tube, steel, '#2e2430', x, 1.23, -10.22, 0.77, 0.29, 0.77);
      put(tube, lit, item.color, x, 1.39, -10.22, 0.73, 0.04, 0.73);
      if (j < 3) {
        put(models.Pick, pigment, item.color, x, 1.82, -10.23, 1.31, 1.31, 1.31, 0.3, 0, Math.PI);
      } else if (j === 3) {
        for (const d of [-1, 1])
          put(models.Paw, pigment, item.color, x + d * 0.36, 1.67, -10.16, 1.8, 1.8, 1.8);
      } else if (j === 4) {
        for (let k = -1; k <= 1; k++)
          put(models.Gem, gemMat, item.color, x + k * 0.39, 1.97, -10.2, 0.26, 0.73, 0.3, -k * 0.39);
      } else {
        for (let k = 0; k < 4; k++)
          put(tube, lit, item.color, x, 1.56 + k * 0.3, -10.18, 0.52 - k * 0.1, 0.13, 0.52 - k * 0.1);
      }
      halo(x, 2, -10.48, item.color, 3.45);
      sign(item.name, x, 3.09, -10.5, 2.96, item.color, true);
      sign(item.price + ' cr', x, 0.65, -9.61, 2.27, '#ffdc68', true);
      put(tube, lit, '#ffd280', x, 4.75, -8, 0.47, 0.17, 0.47);
    });
    for (let k = -35; k <= 35; k++) {
      put(block, steel, k % 2 ? '#8b5036' : '#724332', k * 0.46, 0.04, -8, 0.44, 0.1, 10);
    }
    for (const side of [-1, 1]) {
      put(block, steel, brass, side * 4.94, 2.6, -10.5, 0.22, 5, 0.3);
      put(block, steel, jade, side * 4.5, 2.5, -3, 2.9, 5, 0.27);
      put(block, lit, mint, side * 3.15, 2, -3, 0.08, 4, 0.25);
      for (let j = 0; j < 4; j++) {
        const y = 0.65 + j * 0.9;
        put(block, steel, walnut, side * 3.68, y, -12, 3.5, 0.16, 1.2);
        for (let k = 0; k < 6; k++) {
          put(
            models.Gem,
            gemMat,
            new T.Color(l.colors[(k + j) % 3]).multiplyScalar(2.8),
            side * (2.4 + k * 0.48),
            y + 0.34,
            -11.8,
            0.17,
            0.2 + rand() * 0.24,
            0.2,
            (rand() - 0.5) * 0.8,
          );
        }
        put(block, lit, '#ffba54', side * 3.67, y, -11.39, 3.52, 0.04, 0.04);
      }
      for (const z of [-6, -10]) {
        put(tube, steel, brass, side * 3, 4.48, z, 0.041, 1.4, 0.041);
        put(tube, steel, brass, side * 3, 3.76, z, 0.45, 0.18, 0.45);
        put(tube, lit, '#ffda81', side * 3, 3.61, z, 0.23, 0.23, 0.23);
        halo(side * 3, 3.54, z, '#ff9332', 3.4);
      }
    }
    put(block, steel, jade, 0, 0.57, -10.45, 10, 1.14, 1.05);
    put(block, steel, walnut, 0, 1.11, -10.45, 10.2, 0.16, 1.4);
    for (const y of [0.18, 0.88]) put(block, lit, '#ffba54', 0, y, -9.9, 10, 0.036, 0.04);
    for (let j = -12; j <= 12; j++) put(block, steel, brass, j * 0.39, 0.54, -9.9, 0.036, 0.65, 0.06);
    put(block, steel, '#292633', -1.93, 1.44, -10.3, 0.79, 0.5, 0.62);
    sign('SELL', -1.93, 1.53, -9.97, 0.72, mint, true);
    sign('ORE EXCHANGE', 0, 3.08, -12.16, 4.3, mint, true);
    if (!g.lesson) {
      for (const side of [-1, 1]) sign('Mirror', side * 3.75, 3.09, -9.68, 1.79, mint, true);
      sign('← FIELD KIT', 1.63, 0.61, -9.82, 2.58, mint, true);
      sign('PICKS →', -1.63, 0.61, -9.82, 2.58, '#ffd77b', true);
    }
    for (let j = 0; j < 7; j++) {
      const h = 0.09 + rand() * 0.25;
      put(
        tube,
        steel,
        '#ffc54a',
        1.36 + j * 0.25,
        1.19 + h * 0.5,
        -10.2 + rand() * 0.3,
        0.113,
        h,
        0.113,
      );
    }
    put(block, steel, '#3c303c', 0, 3.75, -3, 6.3, 1.55, 0.35);
    sign('SHOP', 0, 3.4, -2.79, 4.34, mint, true);
    sign('TO MINE', 0, 3.4, -3.22, 4.34, mint);
  }
  for (const z of menu ? [11] : [-2]) {
    const y = floor(i, z);
    for (let j = -10; j <= 10; j++) {
      const a = (j * Math.PI) / 20;
      put(
        block,
        steel,
        j % 2 ? '#975130' : '#484957',
        Math.sin(a) * 4.5,
        y + Math.cos(a) * 4.5,
        z,
        0.68,
        1.3,
        2.7,
        -a,
      );
      put(block, lit, '#ffc666', Math.sin(a) * 3.87, y + Math.cos(a) * 3.87, z, 0.45, 0.07, 1, -a);
    }
  }
  for (const { geo, mat, parent, transforms, colors } of batches.values()) {
    const m = new T.InstancedMesh(geo, mat, transforms.length);
    transforms.forEach((t, j) => {
      m.setMatrixAt(j, t);
      m.setColorAt(j, colors[j]);
    });
    const z = Math.floor(-transforms[0].elements[14] / 24) * 24 + 12;
    sections.push({
      mesh: m,
      z,
      detail: geo === chipsGeo || geo === cap || geo === models.Cart || geo === models.Sentinel,
    });
    parent.add(m);
  }
  const dust = new T.BufferGeometry();
  dust.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 1200 }, () => [(rand() - 0.5) * 18, rand() * 9, -rand() * 46 + 18]).flat(),
      3,
    ),
  );
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({
      color: i === 2 ? '#ff8d46' : i === 3 ? '#baff47' : i === 4 ? '#62efff' : '#ffedce',
      opacity: 0.54,
      transparent: true,
      size: i >= 2 ? 0.056 : 0.029,
      depthWrite: false,
    }),
  );
  root.add(motes);
  return { survey, root, motes, glow, obstacles, cut };
}
