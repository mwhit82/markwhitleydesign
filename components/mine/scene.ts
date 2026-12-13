import * as T from 'three';
import { companion } from './companion';
import { dist, floor, levels, type Run, type Save } from '@/lib/mine/simulation';
import { cave, dispose, random, type Models } from './world';

export function createScene(game: Run, models: Models, menu: boolean) {
  const { survey, root, glow, motes, obstacles, cut } = cave(game, models, menu),
    level = levels[game.i],
    rand = random(59);
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  function mesh(geo: T.BufferGeometry, m: T.Material, parent: T.Object3D, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  // Micro-strands follow the local up axis of the fur, including swinging limbs.
  skin.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 coatPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n coatPos=position;',
      );
    shader.fragmentShader =
      'varying vec3 coatPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      if(diffuseColor.b > diffuseColor.r && diffuseColor.r < .17){
        vec3 cells=floor((coatPos+sin(coatPos.y*13.)*.008)*vec3(190.,24.,190.));
        float grain=fract(sin(dot(cells,vec3(43.2,7.19,13.61)))*2354.17);
        diffuseColor.rgb*=.68+.64*grain;
      }`,
      );
  };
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
  const actor = new T.Group(),
    body = new T.Group();
  const pivot = new T.Group();
  actor.add(pivot);
  pivot.add(body);
  root.add(actor);
  const torso = piece('Torso', body),
    head = piece('Head', torso, 0, 1.845, 0.31);
  const torch = glowAt(head, '#fff4ac', 1.1, 0, 0.461, 0.79);
  const arms = [piece('ArmL', body, -0.64, 1.46, 0), piece('ArmR', body, 0.64, 1.46, 0)];
  const legs = [piece('LegL', body, -0.345, 0.65, 0), piece('LegR', body, 0.345, 0.65, 0)];
  const buddy = piece('Buddy', menu ? actor : root);
  const follow = menu ? null : companion(buddy, body, root, glow);
  const board = piece('Buddy', actor);
  // Bend the tail up so the face looks back at the player on the board.
  board.geometry = board.geometry.clone();
  const vertices = board.geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i);
    vertices.setY(i, vertices.getY(i) + Math.max(0, z - 0.07) ** 2 * 7);
  }
  board.geometry.computeVertexNormals();
  buddy.material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.51,
    emissive: '#554300',
    emissiveIntensity: 0.5,
  });
  board.material = buddy.material;
  const cutter = new T.Group();
  arms[0].add(cutter);
  cutter.position.set(-0.21, -1.23, 0.43);
  cutter.rotation.x = Math.PI;
  const alloy = new T.MeshStandardMaterial({ color: '#514b59', metalness: 0.47 });
  const brass = new T.MeshStandardMaterial({ color: '#ffa515', metalness: 0.28 });
  const bevel = new T.CylinderGeometry(0.32, 0.32, 0.42, 10);
  mesh(bevel, brass, cutter);
  const auger = mesh(new T.ConeGeometry(0.28, 0.68, 8), alloy, cutter, 0, 0.52);
  for (let j = 0; j < 4; j++) {
    const ring = mesh(bevel, j === 0 ? alloy : brass, auger, 0, -0.38 + j * 0.15);
    ring.scale.set(1 - j * 0.22, 0.16, 1 - j * 0.22);
    ring.rotation.z = 0.17;
  }
  const debris = ['#bf9c83', ...level.colors].map(
    (color) => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }),
  );
  const wake = new T.InstancedMesh(
    new T.OctahedronGeometry(0.065),
    new T.MeshBasicMaterial({ color: '#ffdc83' }),
    24,
  );
  wake.frustumCulled = false;
  const fleck = new T.Object3D();
  actor.add(wake);
  const shadow = mesh(
    new T.PlaneGeometry(4, 3),
    new T.MeshBasicMaterial({
      map: glow,
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      opacity: 0.95,
    }),
    root,
  );
  shadow.rotation.x = -Math.PI / 2;
  const fill = new T.HemisphereLight('#fff0df', '#7664ab', 1.52);
  const key = new T.DirectionalLight('#ffebbc', 2.32);
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 30 });
  key.shadow.bias = -0.0008;
  const rim = new T.PointLight(['#47dbff', '#18eaff', '#ff493b'][game.i], menu ? 63 : 31, 12);
  const bounce = new T.PointLight(level.tint, 45, 14);
  const spot = new T.SpotLight('#fff2bd', 118, 20, 0.68, 0.82);
  root.add(fill, key, key.target, rim, bounce, spot, spot.target);
  const monster = new T.Group(),
    name = level.foe.slice(4);
  root.add(monster);
  piece(name, monster);
  const claws = Array.from({ length: game.i === 1 ? 8 : 2 }, (_, j) => {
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
    bank = 0,
    lastHit = 0,
    walk = 0,
    first = true,
    phase = game.phase;
  const cameraGoal = new T.Vector3(),
    look = new T.Vector3();
  function animate(camera: T.PerspectiveCamera, d: number, s: Save, low: boolean) {
    const g = game,
      reduced = s.reduced;
    time += menu && reduced ? 0 : d;
    const t = menu ? time : g.time;
    const move = g.chipped >= 0 && g.hit > 0 ? 0.04 : Math.min(1, Math.hypot(g.vx, g.vz) / 6),
      y = menu ? 0.04 : g.y;
    walk += move * d * 12;
    const swing = Math.sin(walk) * move;
    const tuck = T.MathUtils.smoothstep(Math.min(g.roll, 1 - g.roll), 0, 0.26);
    const ride = g.slide && g.hit <= 0 && !menu;
    slide = T.MathUtils.damp(slide, ride ? 1 : 0, 16, d);
    const turn = Math.atan2(
      Math.sin(g.face + actor.rotation.y - Math.PI),
      Math.cos(g.face + actor.rotation.y - Math.PI),
    );
    bank = T.MathUtils.damp(bank, T.MathUtils.clamp(turn, -0.45, 0.45), 9, d);
    survey(t);
    const hit = g.hit / (0.39 - 0.06 * s.mods[0]);
    const drilling = g.chipped >= 0 && hit > 0;
    cutter.visible = drilling;
    auger.rotation.y = reduced ? 0 : t * 32;
    const punch = Math.sin(hit * Math.PI);
    actor.position.set(menu ? 1.54 : g.x, y, menu ? -4.9 : -g.z);
    const heading = menu ? -0.49 : Math.PI - g.face;
    const delta = heading - actor.rotation.y;
    actor.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (first ? 1 : Math.min(d * 19, 1));
    const mix = T.MathUtils.lerp;
    const surf = slide * (1 - tuck),
      stride = (1 - slide) * (1 - tuck);
    const lean = surf * bank;
    const sway = Math.sin(t * 4.4) * 0.043 * surf * move;
    const slope = -(floor(g.i, g.z + 0.5) - floor(g.i, g.z - 0.5)) * Math.cos(g.face);
    // Rotate around the shoulders and hips as one tucked mass. The board
    // stays tangent to the ground and the chase camera stays level.
    pivot.position.y = mix(1.06, 0.72, tuck) + 0.42 * surf;
    pivot.rotation.x =
      (reduced ? 0 : Math.PI * 2 * T.MathUtils.smoothstep(g.roll, 0.08, 0.92)) + slope * surf;
    pivot.rotation.z = lean * 0.6 + sway;
    pivot.scale.setScalar(1 - 0.29 * tuck);
    body.position.y = -1.06 + stride * (0.018 * Math.sin(t * 3) + Math.abs(swing) * 0.103);
    torso.position.set(0, -0.24 * surf - 0.18 * tuck, -0.3 * surf - 0.64 * tuck);
    torso.rotation.x = 0.054 * move * stride + 0.14 * punch + 0.31 * surf + 0.77 * tuck;
    torso.rotation.y = 0.44 * surf;
    head.position.y = 1.845 - 0.42 * tuck;
    head.rotation.y = menu ? 0.18 + 0.12 * Math.sin(t) : 0.07 * swing * stride - 0.42 * surf;
    head.rotation.x = 0.03 * Math.sin(t * 2) + 0.12 * punch - 0.29 * surf + 0.57 * tuck;
    torch.material.opacity = (menu ? 0.68 : 0.32) * (1 - tuck);
    for (let j = 0; j < 2; j++) {
      const sign = j ? 1 : -1;
      const arm = arms[j],
        leg = legs[j];
      const run = menu
        ? j
          ? -0.39
          : -0.08
        : -0.04 +
          sign * swing * 0.67 -
          (drilling ? (j ? 0.56 : 1.34 + 0.28 * punch) : j ? 1.66 * punch : 0) -
          (!g.ground ? 0.63 : 0);
      arm.position.set(
        sign * (0.64 - 0.19 * tuck),
        1.46 - 0.25 * surf - 0.09 * tuck,
        sign * -0.25 * surf + 0.06 * tuck,
      );
      arm.rotation.set(
        run * stride + (-0.31 + sign * 0.39) * surf - 0.54 * tuck,
        0,
        sign * (0.08 + 0.04 * Math.sin(t * 2)) * stride + sign * 0.49 * surf - lean - sign * 0.54 * tuck,
      );
      leg.position.set(
        sign * (0.345 + 0.055 * surf),
        0.65 - 0.075 * surf + 0.08 * tuck,
        -sign * 0.32 * surf - 0.21 * tuck,
      );
      leg.rotation.x =
        (-sign * swing * 0.79 + (!g.ground ? 0.61 : 0)) * stride - 0.46 * surf - 1.48 * tuck;
      leg.rotation.z = sign * 0.17 * surf;
    }
    const transfer = T.MathUtils.smoothstep(slide, 0.08, 0.82) * (1 - tuck);
    buddy.visible = transfer < 0.999;
    board.visible = transfer > 0.001 && !menu;
    if (menu) {
      const narrow = camera.aspect < 0.75;
      buddy.position.set(narrow ? -0.58 : -1.09, narrow ? 0.43 : 0.51, narrow ? 0.85 : 1.09);
      buddy.rotation.y = 0.42;
      buddy.scale.set(1.96, 1.55 + 0.092 * Math.sin(t * 3), 1.56).multiplyScalar(narrow ? 0.72 : 1);
    } else {
      follow?.(g, d, reduced, transfer, tuck);
      board.rotation.set(slope - 0.08 - (g.ground ? 0 : 0.02 * g.vy), Math.PI, lean * 0.4);
      board.position.set(0, 0.29 - 0.08 * tuck, -0.12);
      board.scale
        .set(2.44 + 0.12 * move, 0.74 - 0.25 * tuck, 4.12 + 0.17 * move)
        .multiplyScalar(transfer);
    }
    wake.visible = surf > 0.5 && g.ground && move > 0.45 && !reduced;
    if (wake.visible) {
      for (let j = 0; j < wake.count; j++) {
        const u = (t * 2.6 + j * 0.618) % 1;
        fleck.position.set(
          (j % 2 ? 1 : -1) * (0.74 + u * (0.35 + (j % 5) * 0.08)),
          0.18 + u * (1 - u) * (j % 4) * 0.58 + u * slope * 2,
          -0.6 - u * 2.4,
        );
        fleck.scale.setScalar((1 - u) * (g.boost ? 1.65 : 0.83));
        fleck.updateMatrix();
        wake.setMatrixAt(j, fleck.matrix);
      }
      wake.instanceMatrix.needsUpdate = true;
    }
    shadow.position.copy(actor.position);
    shadow.position.y = menu ? 0.045 : floor(g.i, g.z) + 0.08;
    shadow.rotation.x = -Math.PI / 2 + (menu ? 0 : floor(g.i, g.z + 0.5) - floor(g.i, g.z - 0.5));
    shadow.visible = g.y > floor(g.i, g.z) - 0.3;
    const forwardX = Math.sin(g.yaw),
      forwardZ = Math.cos(g.yaw);
    if (menu) {
      cameraGoal.set(0.17 * Math.sin(t * 0.29), 1.39 + 0.072 * Math.sin(t * 0.57), -0.11);
      look.set(0.23, 1.29, -5);
      camera.fov = 39;
      if (camera.aspect < 1.49) {
        cameraGoal.x += 0.6;
        look.x += 0.47;
      }
      if (camera.aspect < 1.15) {
        cameraGoal.set(1.14, 1.65, 1.85);
        look.set(1.14, 0.4, -5);
        camera.fov = 46;
      }
    } else {
      const height = 2.18 - slide * 0.43;
      const length = camera.aspect < 0.8 ? 7.5 : 5.86;
      cameraGoal.set(
        g.x - forwardX * length,
        y + height + length * Math.sin(g.pitch),
        -g.z + forwardZ * length,
      );
      look.set(
        g.x + forwardX * 2.65,
        y + height - 0.48 - Math.sin(g.pitch) * 2.65,
        -g.z - forwardZ * 2.65,
      );
      camera.fov = T.MathUtils.lerp(
        camera.fov,
        (camera.aspect < 0.8 ? 72 : 61) + (reduced ? 0 : slide * 6),
        first || phase !== g.phase ? 1 : Math.min(1, 7 * d),
      );
    }
    camera.position.lerp(cameraGoal, first || phase !== g.phase || menu ? 1 : 1 - Math.exp(-d * 21));
    cut.value = menu ? 0 : Math.max(0, actor.position.distanceTo(camera.position) - 0.71);
    for (const [z, group] of obstacles) {
      const between = (z - g.z) * (z + camera.position.z) <= 0;
      group.visible = !between && Math.abs(z - g.z) > 0.9 && Math.abs(z + camera.position.z) > 1;
    }
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    first = false;
    phase = g.phase;
    key.castShadow = !low;
    key.position.copy(actor.position).add(new T.Vector3(menu ? -3 : 4, 7, menu ? 5 : 2));
    key.target.position.copy(actor.position);
    rim.position.copy(actor.position).add(new T.Vector3(2, 3, -2));
    bounce.position.copy(actor.position).add(new T.Vector3(-3, 2, 1));
    spot.position.copy(actor.position);
    spot.position.y += 2;
    spot.target.position.copy(spot.position);
    spot.target.position.x += forwardX * 7;
    spot.target.position.z -= forwardZ * 7;
    spot.target.position.y -= 1.1;
    motes.position.set(actor.position.x, y + Math.sin(t * 0.51), actor.position.z);
    motes.rotation.y = t * 0.022;
    for (const { group, beacon, marker, shards, mat, n } of nodes) {
      group.visible = n.hp > 0 && dist(n, g) < 48;
      if (!group.visible) continue;
      beacon.material.opacity = 0.37 + 0.14 * Math.sin(t * 3 + n.z);
      marker.position.y = 2.2 + 0.1 * Math.sin(t * 3);
      marker.rotation.y = t;
      const damage = n.full - n.hp;
      for (let j = 0; j < shards.length; j++) {
        shards[j].visible = j >= damage;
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
    const caught = g.phase === 'caught',
      warning = g.phase === 'dig' && g.alert > 0;
    monster.visible = !menu && (caught || warning || g.phase === 'chase');
    if (monster.visible) {
      const size = [1.3, 1.11, 2.12][g.i];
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
        scare = 0;
        const wall = g.i === 1;
        const z = warning ? g.z + 8 : g.enemy;
        monster.position.set(
          (warning ? g.x : g.enemyX) + (wall ? Math.sin(t * 2.6) * 4 : Math.sin(t * 3) * 0.69),
          floor(g.i, z) + size + (wall ? 2 + Math.cos(t * 4) : Math.sin(t * 11) * 0.19),
          -z,
        );
        monster.lookAt(actor.position);
        monster.scale.setScalar(warning ? size * Math.min(1, g.alert * 2) : size);
        if (wall) monster.rotateZ(Math.sin(t * 2.6) * 1.44);
      }
      claws.forEach((c, j) => (c.rotation.z = Math.sin(time * 10 + j * 2) * 0.75));
    }
  }
  return {
    root,
    animate,
    dispose() {
      key.shadow.dispose();
      dispose(root, models);
    },
  };
}
