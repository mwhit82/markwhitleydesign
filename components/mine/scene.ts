import * as T from 'three';
import { questMirror } from './quest-mirror';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { wardens } from './warden';
import { streams } from './water';
import {
  danger,
  stock,
  auras,
  dist,
  floor,
  inShop,
  levels,
  looks,
  type Run,
  type Save,
} from '@/lib/mine/simulation';
import { cave, dispose, random, type Models } from './world';

export function dye(target: T.BufferGeometry, base: T.BufferGeometry, id: number, pattern: number) {
  const from = base.getAttribute('color'),
    to = target.getAttribute('color');
  const dye = new T.Color(looks[id].color);
  const pos = base.getAttribute('position');
  const scale = pos.count < 1500 ? 5 : 1;
  for (let j = 0; j < from.count; j++) {
    const r = from.getX(j),
      b = from.getZ(j),
      y = from.getY(j);
    if ((id || pattern) && r > 0.4 && b < 0.16 && y > 0.42) {
      const x = pos.getX(j) * scale,
        z = pos.getZ(j) * scale,
        v = pos.getY(j) * scale;
      const shine =
        pattern === 1
          ? Math.max(0, Math.sin(13 * v + 3 * Math.cos(x * 6))) ** 4 * 0.38
          : pattern === 2
            ? Math.max(0, Math.sin(x * 19) * Math.cos(v * 20) * Math.cos(z * 16)) ** 2 * 0.85
            : 0;
      to.setXYZ(j, dye.r * r + shine * 0.73, dye.g * r + shine * 0.91, dye.b * r + shine);
    } else to.setXYZ(j, r, y, b);
  }
  to.needsUpdate = true;
}

export function createScene(game: Run, models: Models, menu: boolean) {
  const { survey, root, glow, motes, obstacles, cut } = cave(game, models, menu),
    level = levels[game.i],
    rand = random(59);
  const skin = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
  });
  function mesh<M extends T.Material>(
    geo: T.BufferGeometry,
    m: M,
    parent: T.Object3D,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function piece(key: string, parent: T.Object3D, x = 0, y = 0, z = 0) {
    const o = mesh(models[key], skin, parent, x, y, z);
    o.castShadow = true;
    return o;
  }
  function glowAt(parent: T.Object3D, col: string, r: number, x: number, y: number, z: number) {
    const o = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color: col,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    );
    parent.add(o);
    o.position.set(x, y, z);
    o.scale.setScalar(r);
    return o;
  }
  const gum = new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.17,
  });
  const slime = mesh(models.Slime, gum, root);
  slime.castShadow = true;
  // Slime portrait and pick on the title screen. In the mine the only visible body parts
  // are the slime's own hands. The shopkeeper has a separate, plum-coloured skin.
  const portraitPick = mesh(models.Pick, skin, root);
  portraitPick.visible = menu;
  if (!menu) {
    const plum = models.Slime.clone(),
      c = plum.getAttribute('color');
    for (let j = 0; j < c.count; j++)
      if (c.getX(j) > 0.4 && c.getZ(j) < 0.2) c.setXYZ(j, c.getX(j) * 0.51, 0.079, c.getY(j) * 1.38);
    slime.geometry = plum;
    slime.rotation.y = Math.PI;
  }
  const coins = new T.Group();
  root.add(coins);
  const gold = new T.MeshStandardMaterial({
    color: '#ffbc11',
    emissive: '#bc6404',
    metalness: 0.35,
  });
  const coin = new T.CylinderGeometry(0.091, 0.091, 0.03, 12);
  if (!menu) for (let j = 0; j < 10; j++) mesh(coin, gold, coins);
  const foreground = new T.Group();
  root.add(foreground);
  foreground.visible = !menu;
  // Hide the first-person hands during each planar reflection pass.
  const reflection = mesh(models.Slime.clone(), gum, root);
  const reflectedPick = mesh(models.Pick, skin.clone(), reflection, 0.77, 0, 0.32);
  reflectedPick.rotation.z = -0.25;
  const mirrorHats = ['Hardhat', 'Crown', 'Cap'].map((key) => mesh(models[key], skin, reflection));
  reflection.visible = false;
  const glitter = Array.from({ length: 21 }, () =>
    mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), menu ? slime : reflection),
  );
  let studio: ReturnType<typeof questMirror> | undefined;
  const mirrors = menu
    ? []
    : [
        ...game.rock.filter((p) => p.r === 2.15),
        ...(game.lesson
          ? []
          : [
              { x: -3.75, z: -9.7 },
              { x: 3.75, z: -9.7 },
            ]),
      ].map((p) => {
        const shop = p.z < 0;
        const face = new Reflector(new T.CircleGeometry(1, 12), {
          textureWidth: 384,
          textureHeight: 384,
          multisample: 0,
          color: 0xa5d2ea,
        });
        face.scale.set(shop ? 1.01 : 1.57, 1.31, 1);
        face.position.set(p.x, shop ? 1.46 : floor(game.i, p.z - 2.24) + 1.39, -p.z + (shop ? 0 : 2.24));
        if (shop) face.rotation.y = Math.PI;
        const frame = mesh(
          new T.TorusGeometry(1.02, 0.054, 5, 12),
          new T.MeshStandardMaterial({ color: '#77d7ff', emissive: '#25649d' }),
          root,
        );
        frame.position.copy(face.position);
        frame.scale.copy(face.scale);
        const render = face.onBeforeRender;
        face.onBeforeRender = function (...args) {
          if (args[0].xr.isPresenting || face.material === studio?.surface) return;
          reflection.visible = true;
          foreground.visible = false;
          try {
            render.apply(face, args);
          } finally {
            foreground.visible = true;
            reflection.visible = false;
          }
        };
        root.add(face);
        return { p, face, planar: face.material };
      });
  const jelly = gum.clone(),
    metal = skin.clone();
  const paw = models.Paw.clone();
  const hands = [-0.5, 0.5].map(() => mesh(paw, jelly, foreground));
  if (menu) slime.geometry = models.Slime.clone();
  jelly.transparent = true;
  jelly.opacity = 0.925;
  const hats = menu ? ['Hardhat', 'Crown', 'Cap'].map((name) => mesh(models[name], skin, slime)) : [];
  const trails = Array.from({ length: 8 }, () =>
    mesh(models.Gem, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }), foreground),
  );
  let equipped = -1;
  const walkers = menu ? null : wardens(root, game, models.Carapace);
  const tool = new T.Group();
  foreground.add(tool);
  const items = [mesh(models.Pick, metal, tool), new T.Group(), new T.Group(), new T.Group()];
  tool.add(...items.slice(1));
  const copper = new T.MeshStandardMaterial({
    color: '#ed8628',
    metalness: 0.48,
    roughness: 0.26,
  });
  const steel = new T.MeshStandardMaterial({
    color: '#434260',
    metalness: 0.35,
    roughness: 0.36,
  });
  const ice = new T.MeshStandardMaterial({
    color: '#66dfff',
    emissive: '#047fad',
    roughness: 0.2,
    flatShading: true,
  });
  const mint = new T.MeshBasicMaterial({ color: '#9ffff2' });
  for (const m of [jelly, metal, copper, steel, ice, mint]) {
    // Reserve a shallow range of the depth buffer for the hands at a rock face.
    m.onBeforeCompile = (shader) => {
      // The lamp sits behind the tool. Exclude its near-field glare but
      // keep the hands lit by the cave, including the coloured rim lights.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        T.ShaderChunk.lights_fragment_begin.replace(
          'getSpotLightInfo( spotLight, geometryPosition, directLight );',
          'directLight.color=vec3(0.); directLight.visible=false; directLight.direction=vec3(0.,1.,0.);',
        ),
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n gl_Position.z=.09*gl_Position.z-.9*gl_Position.w;',
      );
    };
  }
  for (const group of items.slice(1)) {
    mesh(new T.CylinderGeometry(0.045, 0.04, 0.79, 12), steel, group, 0, 0.1);
    for (const y of [-0.27, 0.18, 0.36])
      mesh(new T.CylinderGeometry(0.056, 0.056, 0.037, 14), copper, group, 0, y);
  }
  const rotor = new T.Group();
  items[1].add(rotor);
  mesh(models.DrillRig, metal, rotor);
  mesh(new T.CylinderGeometry(0.12, 0.1, 0.26, 12), copper, rotor, 0, 0.28);
  mesh(new T.ConeGeometry(0.105, 0.31, 9), steel, rotor, 0, 0.57);
  for (let j = 0; j < 6; j++)
    mesh(
      new T.TorusGeometry(0.11 - j * 0.016, 0.013, 6, 14),
      j === 0 ? mint : copper,
      rotor,
      0,
      0.4 + j * 0.046,
    ).rotation.x = 1.32;
  mesh(new T.OctahedronGeometry(0.136), ice, items[2], 0, 0.56).scale.y = 1.45;
  for (const k of [-1, 1])
    mesh(new T.TorusGeometry(0.171, 0.01, 6, 24), mint, items[2], 0, 0.56).rotation.x = k * 0.8;
  const bell = mesh(new T.CylinderGeometry(0.095, 0.19, 0.24, 18), copper, items[3], 0, 0.47);
  mesh(new T.SphereGeometry(0.109, 16, 12), copper, bell, 0, 0.1);
  mesh(new T.SphereGeometry(0.05), mint, bell, 0, -0.156);
  mesh(new T.TorusGeometry(0.19, 0.019, 8, 24), mint, bell, 0, -0.115).rotation.x = 1.57;
  const wave = mesh(
    new T.TorusGeometry(1, 0.036, 7, 56),
    new T.MeshBasicMaterial({
      transparent: true,
      color: '#87fbff',
      depthWrite: false,
    }),
    foreground,
  );
  const bands = [0, 1].flatMap((idx) =>
    [0, 1, 2].map((j) => {
      const band = mesh(
        new T.TorusGeometry(idx ? 0.14 : 0.063, 0.009, 5, 16),
        mint,
        items[idx],
        0,
        idx ? 0.22 + 0.044 * j : 0.108 + j * 0.038,
      );
      band.rotation.x = Math.PI / 2;
      return { band, j };
    }),
  );
  const water = menu ? null : streams(root, game, glow);
  const debris = ['#bf9c83', ...level.colors].map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
      }),
  );
  const actor = new T.Group();
  const shadow = mesh(
    new T.PlaneGeometry(6, 3),
    new T.MeshBasicMaterial({
      map: glow,
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      opacity: 0.93,
    }),
    root,
  );
  shadow.rotation.x = -Math.PI / 2;
  const fill = new T.HemisphereLight('#fff0df', '#7664ab', 1.52);
  const key = new T.DirectionalLight('#ffebbc', 2.32);
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -6,
    right: 6,
    top: 6,
    bottom: -6,
    far: 30,
  });
  key.shadow.bias = -0.0008;
  const rim = new T.PointLight(
    [
      '#47dbff',
      '#18eaff',
      '#ff493b',
      '#82ff83',
      '#8c80ff',
      '#98faff',
      '#ffbc40',
      '#ff4025',
      '#ff8093',
      '#bc7aff',
    ][game.i],
    menu ? 63 : 31,
    12,
  );
  const bounce = new T.PointLight(level.tint, 45, 14);
  const spot = new T.SpotLight('#fff2bd', 118, 20, 0.68, 0.82);
  root.add(fill, key, key.target, rim, bounce, spot, spot.target);
  const monster = new T.Group(),
    name = level.foe.slice(4);
  root.add(monster);
  piece(name, monster);
  const claws = Array.from({ length: name === 'Skitter' ? 8 : 2 }, (_, j) => {
    const p = piece(name + 'Claw', monster, j % 2 ? 0.44 : -0.44, 0, -Math.floor(j / 2) * 0.29);
    if (!(j % 2)) p.scale.x = -1;
    return p;
  });
  for (const s of [-1, 1]) glowAt(monster, '#ff2200', 0.56, s * 0.2, 0.54, 0.78);
  const nodes = menu
    ? []
    : game.nodes.map((n) => {
        const group = new T.Group();
        group.position.set(n.x, floor(game.i, n.z), -n.z);
        root.add(group);
        const col = level.colors[n.kind],
          mat = new T.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.3,
            roughness: 0.15,
            flatShading: true,
            metalness: 0.14,
          });
        const shards = Array.from({ length: 7 }, (_, j) => {
          const o = mesh(models.Gem, mat, group, ((j % 3) - 1) * 0.36, 0.47, 0.35 * Math.sin(j * 2));
          o.rotation.z = (1 - (j % 3)) * 0.52;
          o.rotation.x = (rand() - 0.5) * 1.26;
          o.scale.set(0.23, 0.54 + rand() * 0.42, 0.275);
          return o;
        });
        const beacon = glowAt(group, col, 4, 0, 1, 0);
        const marker = mesh(models.Gem, new T.MeshBasicMaterial({ color: col }), group, 0, 2.22, 0);
        marker.scale.set(0.129, 0.224, 0.129);
        return { group, beacon, marker, shards, mat, n };
      });
  const sparks = Array.from({ length: 18 }, () => ({
    mesh: mesh(models.Gem, skin, root),
    v: new T.Vector3(),
    age: 1,
    home: false,
  }));
  let time = 0,
    scare = 0,
    slide = 0,
    lastHit = 0,
    walk = 0,
    selected = -1,
    swap = 0;
  const look = new T.Vector3();
  function animate(camera: T.PerspectiveCamera, d: number, s: Save, low: boolean, xr?: T.WebGLRenderer) {
    const g = game,
      reduced = s.reduced;
    time += menu && reduced ? 0 : d;
    const t = menu ? time : g.time;
    const y = g.y,
      move = Math.min(1, Math.hypot(g.vx, g.vz) / 7);
    const hit = g.hit / g.swingPeriod;
    hats.forEach((hat, j) => (hat.visible = j + 1 === s.outfit));
    for (const { band, j } of bands) band.visible = j < Math.ceil(s.mods[0] / 2);
    trails.forEach((p, j) => {
      p.visible =
        !menu &&
        !!(s.aura || s.outfit || s.mods[2]) &&
        !reduced &&
        (slide > 0.1 || g.scan > 0 || (!!s.aura && move > 0.5));
      if (!p.visible) return;
      const phase = (t * 1.4 + j / 8) % 1;
      p.position.set(
        (j % 2 ? 1 : -1) * (0.35 + 0.26 * phase),
        -0.21 - 0.17 * phase + 0.034 * Math.sin(j * 7),
        -0.83 + 0.2 * phase,
      );
      p.scale.set(0.008, 0.008, 0.022);
      p.material.color.set(
        s.aura ? auras[s.aura].color : ['#ffffff', '#ffaa27', '#fff07e', '#ff72d7'][s.outfit],
      );
      p.material.opacity = 1 - phase;
    });
    if (s.skin + looks.length * s.pattern !== equipped) {
      equipped = s.skin + looks.length * s.pattern;
      if (menu) dye(slime.geometry, models.Slime, s.skin, s.pattern);
      else {
        dye(paw, models.Paw, s.skin, s.pattern);
        dye(reflection.geometry, models.Slime, s.skin, s.pattern);
      }
    }
    for (const { p, face } of mirrors)
      face.visible =
        p.z < 0
          ? inShop(g) && Math.abs(g.x - p.x) < 7
          : !inShop(g) && dist(g, p) < 16 && g.z < p.z - 2.24;
    glitter.forEach((star, j) => {
      star.visible = !!s.aura && j < 6 + s.aura * 5;
      if (!star.visible) return;
      const a = j * 2.4 + (reduced ? 0 : t * 0.8);
      star.position.set(
        Math.cos(a) * 1.03,
        0.22 + Math.sin(j * 21 + a * 0.5) * 0.86,
        Math.sin(a) * 0.85,
      );
      star.scale.setScalar(0.036 + 0.024 * Math.sin(6 * a));
      star.material.color.set(s.aura === 3 && j % 2 ? '#ffeb97' : auras[s.aura].color);
    });
    reflection.position.set(g.x, g.y + 0.78, -g.z);
    reflection.rotation.y = Math.PI - g.yaw;
    reflection.scale.set(1.15, 1.18 - slide * 0.42, 1.1);
    mirrorHats.forEach((hat, j) => (hat.visible = j + 1 === s.outfit));
    reflectedPick.visible = !!s.pick;
    reflectedPick.material.emissive
      .set(s.pick ? stock[s.pick - 1].color : '#000000')
      .multiplyScalar(0.58);
    metal.emissive
      .set(s.pick && !g.lesson ? stock[s.pick - 1].color : '#000000')
      .multiplyScalar(s.pick === 3 ? 0.95 : 0.32);
    for (const { face, planar } of mirrors) {
      if (xr && face.visible) {
        studio ??= questMirror();
        face.material = studio.surface;
      } else face.material = planar;
    }
    if (xr && studio && mirrors.some((m) => m.face.visible)) studio.update(xr, reflection, g.yaw, d);
    walkers?.();
    survey(t, low, reduced);
    water?.(reduced ? t * 0.4 : t, low);
    const aspect = camera.aspect,
      narrow = aspect < 0.86;
    const shop = inShop(g);
    slime.visible = menu || g.z < 4;
    shadow.visible = slime.visible;
    const bounceY = reduced ? 0 : Math.sin(t * 2.8);
    if (menu) {
      const center = narrow ? 0.1 : aspect < 1.4 ? 0.71 : aspect < 1.85 ? 1.04 : 1.36;
      actor.position.set(center, 0, -4.7);
      slime.scale.set(1.7 - bounceY * 0.04, 1.75 + bounceY * 0.08, 1.56);
      slime.position.set(center, 1.03 + bounceY * 0.05, -4.7);
      slime.rotation.set(0.03, -0.24 + Math.sin(t * 0.7) * 0.08, 0.025 * bounceY);
      portraitPick.position.set(center + 1.48, 0.92, -4.15);
      portraitPick.rotation.set(0.07, -0.38, 0.24 + 0.066 * bounceY);
      portraitPick.scale.setScalar(2.34);
      camera.position.set(0.2 * Math.sin(t * 0.31), 1.7, narrow ? 2.45 : 0.35);
      camera.fov = narrow ? 52 : 44;
      camera.lookAt(narrow ? 0.18 : aspect < 1.4 ? 0.2 : 0, narrow ? 0.33 : 1.36, -4.65);
    } else {
      actor.position.set(g.x, y, -g.z);
      coins.visible = shop && g.receipt > 0 && !reduced;
      if (coins.visible)
        coins.children.forEach((c, j) => {
          const f = Math.max(0, 1.4 - g.receipt - j * 0.044);
          c.visible = f < 0.94;
          c.position.set(
            (j - 4.5) * 0.55 * f,
            1.28 + 4 * f * (1 - f) * (0.68 + 0.24 * Math.sin(j * 6.7)),
            10.34 - f * 0.57,
          );
          c.rotation.set(f * 11, j + f * 7, 0.32);
        });
      const hop = reduced ? 0 : 0.34 * Math.max(0, Math.sin((1.4 - g.receipt) * 5.6)) * g.receipt;
      slime.position.set(0, 1.59 + bounceY * 0.032 + hop, 10.85);
      slime.scale.set(0.86, 0.77 + 0.043 * bounceY, 0.84);
      slide = T.MathUtils.damp(slide, g.slide ? 1 : 0, 12, d);
      walk += move * d * 10;
      const tuck = Math.sin(g.roll * Math.PI);
      const sway = reduced ? 0 : move * (1 - slide) * Number(g.ground);
      const eye = 1.36 - 0.41 * slide - (0.51 - 0.31 * slide) * tuck + 0.017 * Math.sin(walk) * sway;
      camera.position.set(g.x, y + eye, -g.z);
      camera.rotation.set(-g.pitch, -g.yaw, 0, 'YXZ');
      camera.fov = (narrow ? 82 : 74) + (reduced ? 0 : slide * 4);
      foreground.position.copy(camera.position);
      foreground.quaternion.copy(camera.quaternion);
      const span = Math.min(1, aspect * 0.92);
      foreground.scale.setScalar(Math.max(0.48, span));
      if (selected !== g.tool) {
        selected = g.tool;
        swap = 1;
      }
      swap = Math.max(0, swap - d * 4.5);
      const swing = Math.sin(Math.PI * Math.min(1, g.swing / Math.max(0.36, g.swingPeriod)));
      const cast = Math.sin(Math.PI * g.cast * 2);
      const push = g.tool === 0 ? swing : g.tool === 1 ? swing * 0.2 : cast * 0.38;
      const dip = (reduced ? 0 : swap * 0.18) + tuck * 0.15;
      const x = (narrow ? 0.207 : 0.49) + 0.022 * sway * Math.sin(walk * 0.5);
      const dy = (shop ? -0.66 : narrow ? -0.384 : -0.3) + 0.02 * sway * Math.cos(walk) - dip;
      hands[0].position.set(-x, dy - 0.052 - 0.04 * sway * Math.cos(walk), -0.59);
      hands[1].position.set(x - 0.31 * push, dy + 0.15 * push, -0.61 - 0.14 * push);
      for (const hand of hands)
        hand.scale
          .set(
            1 + 0.22 * slide,
            1 - 0.22 * slide + 0.04 * bounceY,
            1.1 + 0.2 * slide + 0.32 * push + (reduced ? 0 : Math.abs(g.vy) * 0.012),
          )
          .multiplyScalar(narrow ? 0.72 : 1);
      tool.position.copy(hands[1].position);
      tool.rotation.set(-0.4 - push * 1.05 - 0.24 * slide, -0.39, 0.18 + push * 0.27);
      tool.scale.setScalar(narrow ? 0.55 : 0.84);
      if (g.tool === 1 && g.chipped >= 0 && hit > 0) {
        const contact = Math.min(1, hit * 5);
        tool.rotation.x -= 0.52 * contact;
        hands[1].position.x *= 1 - 0.44 * contact;
        hands[1].position.y += 0.035 * contact;
        tool.position.copy(hands[1].position);
      }
      if (g.tool === 1 && g.swing > 0) rotor.rotation.y += d * 36;
      if (g.cast > 0) items[2].rotation.y += d * 4;
      items.forEach((item, j) => (item.visible = j === selected));
      wave.visible = g.cast > 0 && !reduced;
      wave.position.set(0, 0, -0.83);
      wave.scale.setScalar(0.02 + (1 - g.cast * 2) * 1.3);
      wave.material.opacity = g.cast * 1.45;
      wave.material.color.set(g.tool === 2 ? '#62eaff' : '#ffcc3c');
    }
    shadow.position.copy(slime.position);
    shadow.position.y = menu ? 0.035 : 1.197;
    camera.updateProjectionMatrix();
    cut.value = menu ? 0 : 0.36;
    for (const [z, group] of obstacles) {
      // Raise the beam in XR instead of forcing the player's head down.
      const assisted = xr && g.gates.includes(z);
      group.position.y = assisted ? 0.94 : 0;
      group.visible = !!assisted || Math.abs(z - g.z) > 0.49;
    }
    key.castShadow = !low;
    key.position.copy(actor.position).add(new T.Vector3(-3, 7, menu ? 5 : 2));
    key.target.position.copy(actor.position);
    rim.position.copy(actor.position).add(new T.Vector3(2, 3, shop ? 2 : -2));
    bounce.position.copy(actor.position).add(new T.Vector3(-3, 2, 1));
    // Set the virtual lamp back to avoid bleaching rock at arm's length.
    spot.position
      .copy(camera.position)
      .addScaledVector(camera.getWorldDirection(look), menu ? 0 : -1.15);
    spot.target.position.copy(camera.position).addScaledVector(camera.getWorldDirection(look), 7);
    const drilling =
      (g.lesson && g.z > 25) ||
      g.rooms.some((r) => Math.abs(g.z - r.z) < 5 && (g.x - r.origin) * r.dir > 7);
    spot.intensity = menu ? 39 : shop ? 64 : drilling ? 14 : 64;
    bounce.intensity = drilling ? 12 : shop ? 38 : 24;
    fill.intensity = menu ? 1.52 : 1.1;
    key.intensity = menu ? 2.32 : 1.85;
    const dim = 1 - danger(g) * (s.gentle ? 0.18 : 0.64);
    key.intensity *= dim;
    fill.intensity *= dim;
    bounce.intensity *= dim;
    spot.intensity *= 0.55 + 0.45 * dim;
    motes.position.set(actor.position.x, y + Math.sin(t * 0.51), actor.position.z);
    motes.rotation.y = t * 0.022;
    for (const { group, beacon, marker, shards, mat, n } of nodes) {
      group.visible = n.hp > 0 && dist(n, g) < (low ? 24 : 37);
      if (!group.visible) continue;
      const hue = level.colors[n.kind];
      mat.color.set(hue);
      mat.emissive.set(hue);
      const near = dist(g, n) < 2.9;
      marker.material.color.set(near ? 'white' : hue);
      marker.position.y = (near ? 1.7 : 2.2) + 0.1 * Math.sin(t * 3);
      beacon.material.color.set(hue);
      beacon.material.opacity = 0.37 + 0.14 * Math.sin(t * 3 + n.z);

      marker.rotation.y = t;
      marker.visible = !near;
      marker.scale.setScalar(g.scan > 0 ? 0.36 : 0.14);
      if (g.scan > 0) beacon.material.opacity = 0.95;
      const damage = n.full - n.hp;
      for (let j = 0; j < shards.length; j++) {
        shards[j].visible = j >= damage && (j < 3 || dist(g, n) < (low ? 14 : 22));
        shards[j].position.y = 0.47 - damage * 0.056;
      }
      mat.emissiveIntensity = g.nodes[g.mined] === n ? 0.32 + hit ** 5 : 0.32;
    }
    if (g.hit > lastHit) {
      const tile = g.tiles[g.chipped],
        n = tile ?? g.nodes[g.mined];
      const edge = tile ? 1.52 : 0;
      for (const p of sparks) {
        p.mesh.material = debris[n.kind + 1];
        p.mesh.position.set(
          n.x - edge * Math.sin(g.face),
          y + (tile ? 1.42 : 0.72),
          -n.z + edge * Math.cos(g.face),
        );
        p.v.set(rand() * 7 - 3.5, rand() * 5 + 1, rand() * 7 - 3.5);
        p.age = 0;
        p.home = n.kind >= 0 && !n.hp;
      }
    }
    lastHit = g.hit;
    for (const p of sparks) {
      p.age += d;
      p.mesh.visible = p.age < 0.62;
      if (p.mesh.visible) {
        p.mesh.scale.setScalar(0.129 * (1 - p.age));
        p.mesh.rotation.x += d * 7;
        p.mesh.rotation.z += d * 4;
        if (p.age > 0.24 && p.home)
          p.mesh.position.lerp(look.copy(actor.position).add(new T.Vector3(0, 1, 0)), d * 13);
        else {
          p.mesh.position.addScaledVector(p.v, d);
          p.v.y -= d * 12;
        }
      }
    }
    const caught = g.phase === 'caught' || g.rampage > 0,
      warning = g.phase === 'dig' && g.hunter > 0;
    monster.visible = !menu && (caught || warning || g.phase === 'chase');
    if (!caught) scare = 0;
    if (monster.visible) {
      const size = [1.3, 1.11, 2.12, 1.35, 1.95, 1.1, 1.4, 1.85, 1.5, 2.2][g.i];
      const gentle = s.gentle || reduced;
      if (caught) {
        scare += d;
        monster.position.copy(camera.position);
        monster.position.addScaledVector(
          camera.getWorldDirection(look),
          gentle ? 5.5 : Math.max(1.87, 6 - scare * 16),
        );
        monster.scale.setScalar(1.07);
        monster.lookAt(camera.position);
      } else {
        const wall = name === 'Skitter';
        const z = warning ? g.hunterZ : g.enemy;
        monster.position.set(
          (warning ? g.hunterX : g.enemyX) +
            (!warning && wall ? Math.sin(t * 2.6) * 4 : Math.sin(t * 3) * 0.69),
          floor(g.i, z) + size + (!warning && wall ? 2 + Math.cos(t * 4) : Math.sin(t * 11) * 0.19),
          -z,
        );
        monster.lookAt(camera.position);
        monster.scale.setScalar(warning ? size * Math.min(1, g.hunter * 2) : size);
        if (wall) monster.rotateZ(Math.sin(t * 2.6) * 1.44);
      }
      if (!gentle && !g.ice) {
        monster.scale.y *= 1 + 0.046 * Math.sin(t * 6);
        monster.rotateZ(0.083 * Math.sin(t * 4.5));
      }
      skin.emissive.set(g.ice > 0 ? '#1689ae' : '#000000');
      claws.forEach((c, j) => (c.rotation.z = g.ice > 0 ? 0.3 : Math.sin(time * 10 + j * 2) * 0.75));
    }
  }
  return {
    root,
    foreground,
    animate,
    dispose() {
      mirrors.forEach(({ face, planar }) => {
        face.material = planar;
        face.dispose();
      });
      studio?.dispose();
      key.shadow.dispose();
      dispose(root, models);
    },
  };
}
