'use client';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Mesh, MeshStandardMaterial } from 'three';
import { dayRemaining } from './simulation';
import { useState, memo, useMemo, useRef, useLayoutEffect, useEffect } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { regions } from './wonders';
import { festivities } from './festivities';
import { SquadSelection } from './squad-selection';
import { Snow, Lanterns, Aurora } from './winter';
import Characters from './characters';
import { POWERS } from './campaign';
import { OrbitControls } from '@react-three/drei';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  InstancedMesh,
  Object3D,
  MOUSE,
  TOUCH,
  Vector3,
  Group,
  PCFShadowMap,
} from 'three';
import type { OrbitControls as Controls } from 'three-stdlib';
import {
  biome,
  riverX,
  heightAt,
  territory,
  centre,
  sizeOf,
  CATALOG,
  placementError,
  type Game,
  type Point,
  type Kind,
} from './simulation';

import { add, roofGeometry, buildingParts, type Part, type Shape } from './models';
const noop = () => {};
const hash = (x: number, z: number) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function Batch({
  parts,
  shape,
  color,
  night,
  smooth,
  opacity = 1,
}: {
  parts: Part[];
  shape: Shape;
  color: string;
  night: boolean;
  smooth: boolean;
  opacity?: number;
}) {
  const ref = useRef<InstancedMesh>(null);
  const targets = useRef<Float32Array | null>(null);
  const count = useRef(0);
  const roof = useMemo(() => (shape === 'roof' ? roofGeometry() : undefined), [shape]);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const o = new Object3D(),
      array = ref.current.instanceMatrix.array;
    const next = new Float32Array(parts.length * 3);
    parts.forEach((p, i) => {
      next.set([p.x, p.y, p.z], i * 3);
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.ry, p.rz);
      o.scale.set(p.w, p.h, p.d);
      o.updateMatrix();
      if (smooth && count.current === parts.length) {
        o.matrix.elements[12] = array[i * 16 + 12];
        o.matrix.elements[13] = array[i * 16 + 13];
        o.matrix.elements[14] = array[i * 16 + 14];
      }
      ref.current!.setMatrixAt(i, o.matrix);
    });
    targets.current = next;
    count.current = parts.length;
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [parts, smooth]);
  useFrame((_, dt) => {
    if (!smooth || !ref.current || !targets.current) return;
    const a = ref.current.instanceMatrix.array,
      t = targets.current,
      f = Math.min(1, dt * 22);
    for (let i = 0; i < count.current; i++)
      for (let j = 0; j < 3; j++) a[i * 16 + 12 + j] += (t[i * 3 + j] - a[i * 16 + 12 + j]) * f;
    ref.current.instanceMatrix.needsUpdate = true;
  });
  useEffect(() => () => roof?.dispose(), [roof]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} castShadow receiveShadow raycast={noop}>
      {shape === 'box' ? (
        <boxGeometry />
      ) : shape === 'cone' ? (
        <coneGeometry args={[0.5, 1, 8]} />
      ) : shape === 'cylinder' ? (
        <cylinderGeometry args={[0.5, 0.5, 1, 10]} />
      ) : shape === 'sphere' ? (
        <sphereGeometry args={[0.5, 10, 8]} />
      ) : shape === 'rock' ? (
        <icosahedronGeometry args={[0.5, 0]} />
      ) : (
        <primitive object={roof!} attach="geometry" />
      )}
      <meshStandardMaterial
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
        color={color}
        roughness={0.87}
        emissive={color === '#ffcf78' || color === '#b6f6f1' ? color : '#000000'}
        emissiveIntensity={night ? 1.4 : 0.28}
      />
    </instancedMesh>
  );
}
const Models = memo(function Models({
  parts,
  night = false,
  smooth = false,
  opacity = 1,
}: {
  parts: Part[];
  night?: boolean;
  smooth?: boolean;
  opacity?: number;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, Part[]>();
    for (const p of parts) {
      const key = p.shape + p.color;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(p);
    }
    return [...m.values()];
  }, [parts]);
  return (
    <>
      {groups.map((p) => (
        <Batch
          key={p[0].shape + p[0].color}
          parts={p}
          shape={p[0].shape}
          color={p[0].color}
          night={night}
          smooth={smooth}
          opacity={opacity}
        />
      ))}
    </>
  );
});
function pine(v: Part[], x: number, z: number, h: number, snow: boolean) {
  const y = heightAt(x, z);
  add(v, 'cylinder', '#695141', x, y + h * 0.25, z, 0.18, h * 0.5, 0.18);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.65 - i * 0.16);
    add(v, 'cone', i === 0 ? '#214b43' : '#336454', x, y + h * (0.42 + i * 0.2), z, w, h * 0.56, w);
    if (snow) add(v, 'cone', '#dce9df', x, y + h * (0.52 + i * 0.2), z, w * 0.72, h * 0.4, w * 0.72);
  }
}
function terrain(lands: number[]) {
  const g = new BufferGeometry(),
    pos: number[] = [],
    colors: number[] = [];
  const c = new Color();
  const palette = { snow: '#dce9fb', forest: '#92b4c9', pumpkin: '#c4c9d5', marsh: '#8eaabb' };
  for (let x = -32; x < 36; x++)
    for (let z = -30; z < 30; z++) {
      if (!territory(lands, x + 0.5, z + 0.5)) continue;
      for (const [dx, dz] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 1],
        [1, 0],
      ]) {
        const px = x + dx,
          pz = z + dz;
        pos.push(px, heightAt(px, pz), pz);
        c.set(palette[biome(px, pz) as keyof typeof palette]);
        c.multiplyScalar(0.94 + hash(x, z) * 0.12);
        colors.push(c.r, c.g, c.b);
      }
    }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
function landscape(g: Pick<Game, 'buildings' | 'camps' | 'shrines'>, clearings: Point[], lands: number[]) {
  const v: Part[] = [];
  for (let x = -30; x <= 35; x += 1.7)
    for (let z = -28; z <= 28; z += 1.7) {
      if (!territory(lands, x, z)) continue;
      const r = hash(x, z),
        b = biome(x, z),
        y = heightAt(x, z);
      if (
        !territory(lands, x + 1.8, z) ||
        !territory(lands, x - 1.8, z) ||
        !territory(lands, x, z + 1.8) ||
        !territory(lands, x, z - 1.8)
      ) {
        add(v, 'rock', '#66777a', x, y - 1.5, z, 2.8, 3.3, 2.5, r * 6);
        add(v, 'rock', '#435965', x, -3, z, 2.7, 2.6, 2.8, r * 5);
      }
      if (
        g.buildings.some(
          (b) => Math.abs(centre(b).x - x) < sizeOf(b) / 2 + 1 && Math.abs(centre(b).z - z) < sizeOf(b) / 2 + 1,
        ) ||
        lands.some((i) => Math.hypot(x - regions[i][1], z - regions[i][2]) < 4.5) ||
        clearings.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5) ||
        Math.hypot(x + 1, z) < 9 ||
        Math.abs(x - riverX(z)) < 3 ||
        g.camps.some((c) => Math.hypot(c.x - x, c.z - z) < 4) ||
        g.shrines.some((s) => Math.hypot(s.x - x, s.z - z) < 2.5)
      )
        continue;
      if ((b === 'forest' && r > 0.29) || (b === 'snow' && r > 0.81))
        pine(v, x, z, 2.2 + r * 2.5, b === 'snow' || r > 0.28);
      else if (b === 'pumpkin' && r > 0.73) {
        add(v, 'cylinder', '#695141', x, y + 1, z, 0.2, 2, 0.2);
        for (let i = 0; i < 3; i++)
          add(v, 'rock', i % 2 ? '#cb9c50' : '#b77343', x + (i - 1) * 0.45, y + 2 + i * 0.2, z, 1.8, 1.7, 1.7, i);
      } else if (b === 'pumpkin' && r < 0.23) {
        add(v, 'sphere', '#cd7c31', x, y + 0.22, z, 0.55, 0.44, 0.55);
        add(v, 'cylinder', '#5a6040', x, y + 0.5, z, 0.09, 0.2, 0.09);
      } else if (b === 'marsh' && r > 0.7) {
        add(v, 'cylinder', '#5f5e65', x, y + 1, z, 0.22, 2, 0.22, 0.3, 0.15);
        add(v, 'cylinder', '#5f5e65', x + 0.3, y + 1.7, z, 0.12, 1, 0.12, 0, -0.8);
        add(v, 'sphere', '#b6f6f1', x + 0.3, y + 0.6, z, 0.1, 0.1, 0.1);
      } else if (r > 0.87) add(v, 'rock', '#9ba79d', x, y + 0.25, z, 0.8, 0.6, 1, r * 5);
    }
  // Timber bridges, with planks, stone abutments, and railings.
  for (const z of [-12, 9]) {
    const x = riverX(z);
    for (let i = -4; i <= 4; i++) add(v, 'box', '#927657', x + i * 0.5, 0.32, z, 0.46, 0.18, 2.5);
    for (const dz of [-1.15, 1.15]) {
      add(v, 'box', '#705542', x, 0.9, z + dz, 4.7, 0.12, 0.12);
      for (const dx of [-2, -1, 0, 1, 2]) add(v, 'box', '#705542', x + dx, 0.65, z + dz, 0.16, 1, 0.16);
    }
    for (const dx of [-2.4, 2.4]) add(v, 'box', '#a2ada5', x + dx, 0.12, z, 0.55, 0.6, 2.8);
  }
  return v;
}
function landmarks(g: Game) {
  const v: Part[] = [];
  for (const d of g.deposits) {
    if (d.amount <= 0) continue;
    if (d.resource === 'wood') {
      for (let i = 0; i < 5; i++)
        pine(v, d.x + Math.sin(i * 1.3) * 1.2, d.z + Math.cos(i * 1.3) * 1.2, 2.3 + i * 0.25, true);
    } else
      for (let i = 0; i < 5; i++)
        add(
          v,
          'rock',
          '#acbcb6',
          d.x + Math.sin(i) * 0.8,
          heightAt(d.x, d.z) + 0.4 + i * 0.1,
          d.z + Math.cos(i) * 0.8,
          1.4,
          1.4,
          1.3,
          i,
        );
  }
  for (const s of g.shrines) {
    const y = heightAt(s.x, s.z);
    add(v, 'cylinder', '#a4b2aa', s.x, y + 0.15, s.z, 2.4, 0.3, 2.4);
    add(v, 'cylinder', s.restored ? '#c9b981' : '#776b8c', s.x, y + 1, s.z, 0.5, 1.6, 0.5);
    add(v, 'rock', s.restored ? '#ffcf78' : '#b6f6f1', s.x, y + 2, s.z, 0.8, 1, 0.8);
    for (let i = 0; i < 6; i++)
      add(v, 'cylinder', '#a7b4aa', s.x + Math.sin(i) * 1, y + 0.5, s.z + Math.cos(i) * 1, 0.15, 0.8, 0.15);
  }
  for (const c of g.camps) {
    const y = heightAt(c.x, c.z);
    if (c.cleared) {
      add(v, 'cylinder', '#8c7552', c.x, y + 1.5, c.z, 0.12, 3, 0.12);
      add(v, 'box', '#4a9970', c.x + 0.5, y + 2.7, c.z, 1, 0.6, 0.05);
      continue;
    }
    add(v, 'cylinder', '#625464', c.x, y + 0.2, c.z, 4, 0.4, 4);
    add(
      v,
      'cone',
      c.clan === 'pumpkin' ? '#9a5b38' : c.clan === 'witch' ? '#665078' : '#858477',
      c.x,
      y + 1.7,
      c.z,
      3,
      3,
      3,
    );
    add(v, 'cone', '#3d3848', c.x, y + 3.4, c.z, 3.6, 2.3, 3.6);
    add(v, 'sphere', '#ffcf78', c.x, y + 1.5, c.z + 1.4, 0.5, 0.65, 0.1);
    for (let i = 0; i < 8; i++) {
      const x = c.x + Math.sin(i) * 3,
        z = c.z + Math.cos(i) * 3;
      add(v, 'cone', '#6c5551', x, y + 0.7, z, 0.3, 1.8, 0.3);
    }
  }
  return v;
}
function Camera({
  follow,
  focus,
  target,
  onCameraTarget,
}: {
  follow?: Point;
  focus: number;
  target: Point;
  onCameraTarget: (p: Point & { zoom?: number }) => void;
}) {
  const ref = useRef<Controls>(null),
    { camera, size } = useThree(),
    baseZoom = useRef(0),
    t = useRef(target);
  t.current = target;
  useEffect(() => {
    // Keep the same framing across rotation, including any player zoom.
    const scale = Math.max(7, Math.min(size.width / 28, size.height / 19));
    const ratio = baseZoom.current ? camera.zoom / baseZoom.current : 1;
    camera.zoom = Math.min(105, Math.max(6, scale * ratio));
    baseZoom.current = scale;
    camera.updateProjectionMatrix();
  }, [camera, size]);
  useEffect(() => {
    if (!ref.current) return;
    const v = new Vector3(t.current.x, 0, t.current.z),
      delta = v.clone().sub(ref.current.target);
    camera.position.add(delta);
    ref.current.target.copy(v);
    ref.current.update();
  }, [focus, camera]);
  useFrame(() => {
    if (!ref.current) return;
    const p = ref.current.target;
    if (follow) {
      const dx = (follow.x - p.x) * 0.16,
        dz = (follow.z - p.z) * 0.16;
      camera.position.x += dx;
      camera.position.z += dz;
      p.x += dx;
      p.z += dz;
    }
    const x = Math.max(-30, Math.min(34, p.x)),
      z = Math.max(-29, Math.min(29, p.z));
    camera.position.x += x - p.x;
    camera.position.z += z - p.z;
    p.set(x, 0, z);
    onCameraTarget({ x, z, zoom: camera.zoom });
  });
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enableRotate
      minPolarAngle={0.42}
      maxPolarAngle={1.28}
      enableDamping
      dampingFactor={0.15}
      minZoom={6}
      maxZoom={105}
      mouseButtons={{ LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }}
      touches={{ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE }}
    />
  );
}
function Water() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = Math.sin(clock.elapsedTime * 0.7) * 0.025;
  });
  const points = useMemo(() => Array.from({ length: 57 }, (_, i) => ({ z: i - 28, x: riverX(i - 28) })), []);
  return (
    <group ref={ref}>
      {points.map((p) => (
        <mesh key={p.z} position={[p.x, -0.1, p.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={noop}>
          <planeGeometry args={[2.7, 1.1]} />
          <meshStandardMaterial color="#6caaad" metalness={0.3} roughness={0.22} />
        </mesh>
      ))}
    </group>
  );
}
export type WorldProps = {
  title: boolean;
  onSquad: (ids: number[]) => void;
  follow?: Point;
  g: Game;
  build: Kind | null;
  hover: Point | null;
  rotation: number;
  onHover: (p: Point) => void;
  onTile: (p: Point, screen: { left: number; top: number }, actorId?: number, siteId?: number) => void;
  focus: number;
  cameraTarget: Point;
  onCameraTarget: (p: Point & { zoom?: number }) => void;
  reduced: boolean;
  selected: number[];
  selectedBuilding: number | null;
  onPerformance: (fps: number) => void;
  powerPreview: 'cheer' | 'blessing' | null;
  paused: boolean;
  animationSpeed: number;
};
function Scene({
  title,
  onSquad,
  follow,
  g,
  build,
  hover,
  rotation,
  onHover,
  onTile,
  focus,
  cameraTarget,
  onCameraTarget,
  reduced,
  selected,
  selectedBuilding,
  onPerformance,
  powerPreview,
  paused,
  animationSpeed,
}: WorldProps) {
  const lands = g.village.book.lands;
  const ground = useMemo(() => terrain(lands), [lands]);
  const { buildings: sites, camps, shrines } = g;
  const count = sites.length;
  const { marks: ornaments, route, party } = g.village.book;
  const land = useMemo(
    () => landscape({ buildings: sites.slice(0, count), camps, shrines }, [...ornaments, ...route], lands),
    [sites, count, camps, shrines, ornaments, route, lands],
  );
  const [kit, setKit] = useState<Record<string, Mesh>>({});
  useEffect(() => {
    let alive = true;
    const loaded: Record<string, Mesh> = {};
    new GLTFLoader().load(
      '/hallowseve26/village.glb',
      ({ scene }) => {
        scene.traverse((o) => {
          if (o instanceof Mesh) {
            if (!alive) {
              o.geometry.dispose();
              return;
            }
            o.material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.89 });
            loaded[o.name] = o;
          }
        });
        if (alive) setKit(loaded);
      },
      undefined,
      () => {},
    );
    return () => {
      alive = false;
      for (const m of Object.values(loaded)) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
      }
    };
  }, []);
  const glow =
    g.phase === 'night'
      ? 1
      : party >= 4
        ? 1
        : party === 0
          ? 0.8
          : g.finalSiegeWon
            ? 0.25
            : Math.max(0, 1 - dayRemaining(g) / 65, 0.6 - g.time / 40);
  const storm = party === 2 ? 1.6 : 0.5 + 0.5 * Math.sin(g.elapsed * 0.031 + g.day * 1.7);
  const decorations = festivities(g, reduced);
  const buildings = useMemo(
    () =>
      g.buildings
        .filter((b) => b.progress < 1 || !kit[b.kind])
        .flatMap((b) => buildingParts(b, reduced ? 0 : g.elapsed)),
    [g, reduced, kit],
  );
  const marks = landmarks(g),
    night = g.phase === 'night' || g.phase === 'lost';
  const down = useRef<{ x: number; y: number } | null>(null);
  const timing = useRef({ seconds: 0, frames: 0 });
  useFrame((_, dt) => {
    timing.current.seconds += dt;
    timing.current.frames++;
    if (timing.current.seconds >= 2) {
      onPerformance(Math.round(timing.current.frames / timing.current.seconds));
      timing.current = { seconds: 0, frames: 0 };
    }
  });
  const fingers = useRef(new Set<number>()),
    multi = useRef(false);
  useEffect(() => {
    const release = (e: PointerEvent) => {
      fingers.current.delete(e.pointerId);
      if (!fingers.current.size) {
        multi.current = false;
        down.current = null;
      }
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);
  useEffect(() => () => ground.dispose(), [ground]);
  const point = (e: ThreeEvent<PointerEvent>) => ({ x: Math.round(e.point.x), z: Math.round(e.point.z) });
  const pointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    fingers.current.add(e.pointerId);
    if (fingers.current.size > 1) multi.current = true;
    down.current = { x: e.clientX, y: e.clientY };
  };
  const pointerUp = (e: ThreeEvent<PointerEvent>, p?: Point, actorId?: number, siteId?: number) => {
    e.stopPropagation();
    if (!multi.current && down.current && Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) < 7)
      onTile(p ?? point(e), { left: e.clientX, top: e.clientY }, actorId, siteId);
    fingers.current.delete(e.pointerId);
    if (!fingers.current.size) multi.current = false;
    down.current = null;
  };
  return (
    <>
      <color attach="background" args={[night ? '#203772' : '#b5d3ed']} />
      <fog attach="fog" args={[night ? '#203772' : '#b5d3ed', 60, 126 - storm * 21]} />
      <ambientLight intensity={1.04 - glow * 0.38} color={night ? '#849bfa' : '#ebf2ff'} />
      <hemisphereLight args={['#c9e9f1', '#596551', night ? 0.5 : 1.3]} />
      <directionalLight
        position={[-18, 35, 12]}
        intensity={2.33 - glow * 1.36 - storm * 0.25}
        color={new Color('#fff0df')
          .lerp(new Color('#ffb274'), Math.min(1, glow * 2))
          .lerp(new Color('#7296fc'), Math.max(0, glow * 2 - 1))}
        castShadow={!reduced}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-normalBias={0.04}
      />
      {!build && <SquadSelection troops={g.troops} onSelect={onSquad} />}
      <Camera follow={follow} focus={focus} target={cameraTarget} onCameraTarget={onCameraTarget} />
      <mesh
        geometry={ground}
        receiveShadow
        onPointerDown={pointerDown}
        onPointerMove={(e) => build && e.pointerType === 'mouse' && !e.buttons && onHover(point(e))}
        onPointerUp={(e) => pointerUp(e)}
        onPointerCancel={() => {
          fingers.current.clear();
          multi.current = false;
          down.current = null;
        }}
      >
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
      <Water />
      <pointLight position={[2, 2.7, 1.8]} color="#ffc348" intensity={glow * 27} distance={6} />
      <pointLight position={[-4, 1.8, 3.5]} color="#ff9944" intensity={glow * 19} distance={6} />
      {g.buildings.map((b) => {
        const m = kit[b.kind];
        if (!m || b.progress < 1) return null;
        const p = centre(b);
        return (
          <mesh
            key={'house' + b.id}
            geometry={m.geometry}
            material={m.material}
            castShadow
            receiveShadow
            position={[p.x, heightAt(p.x, p.z), p.z]}
            rotation={[0, (b.rotation * Math.PI) / 2, 0]}
            scale={b.kind === 'hearth' ? 0.79 : sizeOf(b) / 2}
            raycast={noop}
            dispose={null}
          />
        );
      })}
      {g.buildings.map((b) => {
        if (b.progress < 1) return null;
        const m =
          kit[
            b.kind === 'cocoa'
              ? 'mugs'
              : b.kind === 'icing' || b.kind === 'bakery'
                ? 'biscuits'
                : b.kind === 'toyshelf' || b.kind === 'post' || b.kind === 'workshop'
                  ? 'packages'
                  : ''
          ];
        if (!m) return null;
        const p = centre(b),
          r = (b.rotation * Math.PI) / 2,
          shop = ['bakery', 'workshop'].includes(b.kind);
        return (
          <group key={'shelf' + b.id} position={[p.x, heightAt(p.x, p.z), p.z]} rotation={[0, r, 0]}>
            <mesh
              geometry={m.geometry}
              material={m.material}
              position={[0, shop ? 0.08 : 0.93, shop ? sizeOf(b) * 0.5 + 0.21 : 0.81]}
              raycast={noop}
              dispose={null}
            />
          </group>
        );
      })}
      {kit.fir && (
        <mesh
          geometry={kit.fir.geometry}
          material={kit.fir.material}
          position={[2, 0.14, 1]}
          scale={
            (g.village.book.built.includes(1) ? 0.14 + Math.min(0.46, g.village.book.wishes * 0.012) : 0) +
            0.62 +
            g.day * 0.032 +
            (g.village.lit ? 0.2 : 0)
          }
          castShadow
          raycast={noop}
          dispose={null}
        />
      )}
      {g.village.lit && <pointLight color="#ffd27c" intensity={45} distance={8} position={[2, 3, 1]} />}
      {party === 4 && <Aurora time={reduced ? 0 : g.elapsed} />}
      {!reduced && <Snow paused={paused && !title && g.intro === 3} storm={storm} />}
      {g.troops
        .filter((t) => selected.includes(t.id))
        .map((t) => (
          <mesh
            key={'aim' + t.id}
            position={[t.order.target.x, 0.35, t.order.target.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={noop}
          >
            <ringGeometry args={[0.3, 0.41, 16]} />
            <meshBasicMaterial color="#d18825" />
          </mesh>
        ))}
      <Models parts={land} />
      <Lanterns parts={[decorations, buildings]} light={0.15 + 0.85 * glow} />
      <Models parts={decorations} night={night || glow > 0.3} />
      <Models parts={buildings} night={night} />
      <Characters g={g} paused={paused} reduced={reduced} speed={animationSpeed} />
      <Models parts={marks} night={night} />
      {!build &&
        g.deposits
          .filter((d) => d.amount > 0)
          .map((d) => (
            <mesh
              key={`deposit-${d.id}`}
              position={[d.x, heightAt(d.x, d.z) + 1, d.z]}
              onPointerDown={pointerDown}
              onPointerUp={(e) => pointerUp(e, d)}
            >
              <cylinderGeometry args={[1.5, 1.5, 2, 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          ))}
      {!build &&
        [g.santa, ...g.elves, ...g.village.families, ...g.troops].map((a, i) => (
          <mesh
            key={`hit-${i}`}
            position={[a.x, heightAt(a.x, a.z) + 0.8, a.z]}
            onPointerDown={pointerDown}
            onPointerUp={(e) => pointerUp(e, { x: a.x, z: a.z }, 'id' in a ? a.id : 0)}
          >
            <cylinderGeometry args={[0.48, 0.48, 1.6, 6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
      {!build &&
        g.buildings
          .filter((b) => b.kind !== 'road')
          .map((b) => (
            <mesh
              key={b.id}
              position={[centre(b).x, heightAt(b.x, b.z) + 1, centre(b).z]}
              onPointerDown={pointerDown}
              onPointerUp={(e) => pointerUp(e, { x: b.x, z: b.z }, undefined, b.id)}
            >
              <boxGeometry args={[sizeOf(b), 2.8, sizeOf(b)]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          ))}
      {g.buildings
        .filter((b) => b.kind === 'hearth' || b.kind === 'workshop' || b.kind === 'home' || b.kind === 'cocoa')
        .slice(0, reduced ? 2 : 5)
        .map((b) => (
          <group key={`light${b.id}`}>
            {glow > 0 && (
              <>
                <pointLight
                  position={[centre(b).x + 0.5, 1.55, centre(b).z + sizeOf(b) * 0.55]}
                  color="#ffac4e"
                  intensity={43 * glow}
                  distance={11}
                  decay={1.6}
                />
                <mesh
                  position={[centre(b).x, heightAt(b.x, b.z) + 0.05, centre(b).z]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  raycast={noop}
                >
                  <circleGeometry args={[5, 40]} />
                  <meshBasicMaterial color="#ffcd80" transparent opacity={0.07} depthWrite={false} />
                </mesh>
              </>
            )}
          </group>
        ))}
      {[...g.troops, ...g.elves, { ...g.santa, id: 0 }]
        .filter((t) => selected.includes(t.id))
        .map((t) => (
          <group key={'chosen' + t.id} position={[t.x, heightAt(t.x, t.z) + 0.1, t.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noop} renderOrder={40}>
              <ringGeometry args={[0.39, 0.72, 40]} />
              <meshBasicMaterial color="#092c59" transparent depthWrite={false} depthTest={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noop} renderOrder={41}>
              <ringGeometry args={[0.45, 0.65, 40]} />
              <meshBasicMaterial color="#28fff3" transparent depthWrite={false} depthTest={false} />
            </mesh>
            <group position={[0, 2.72, 0]} rotation={[Math.PI, 0, 0]}>
              <mesh raycast={noop} renderOrder={42}>
                <coneGeometry args={[0.39, 0.61, 6]} />
                <meshBasicMaterial color="#092c59" transparent depthTest={false} depthWrite={false} />
              </mesh>
              <mesh raycast={noop} renderOrder={43}>
                <coneGeometry args={[0.29, 0.44, 6]} />
                <meshBasicMaterial color="#28fff3" transparent depthTest={false} depthWrite={false} />
              </mesh>
            </group>
          </group>
        ))}
      {selectedBuilding !== null &&
        g.buildings
          .filter((b) => b.id === selectedBuilding)
          .map((b) => (
            <mesh
              key="selection"
              position={[centre(b).x, heightAt(b.x, b.z) + 0.08, centre(b).z]}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={noop}
            >
              <ringGeometry args={[sizeOf(b) * 0.75, sizeOf(b) * 0.75 + 0.2, 40]} />
              <meshBasicMaterial color="#16ccdd" />
            </mesh>
          ))}
      {build && hover && territory(lands, hover.x, hover.z) && (
        <>
          <Models
            opacity={0.52}
            parts={buildingParts(
              {
                ...hover,
                id: -1,
                kind: build,
                rotation,
                progress: 1,
                level: 1,
                hp: 1,
                maxHp: 1,
                cooldown: 0,
                inventory: { wood: 0, planks: 0, stone: 0, toys: 0 },
                queue: [],
              },
              0,
            )}
          />
          {build && hover && territory(lands, hover.x, hover.z) && (
            <mesh
              position={[
                hover.x + (CATALOG[build].size - 1) / 2,
                heightAt(hover.x, hover.z) + 0.12,
                hover.z + (CATALOG[build].size - 1) / 2,
              ]}
              rotation={[0, (rotation * Math.PI) / 2, 0]}
              raycast={noop}
            >
              <boxGeometry args={[CATALOG[build].size, 0.15, CATALOG[build].size]} />
              <meshBasicMaterial
                color={placementError(g, build, hover.x, hover.z) ? '#ed8179' : '#9ee8bd'}
                transparent
                opacity={0.65}
              />
            </mesh>
          )}
        </>
      )}
      {g.effects
        .filter((e) => !reduced || !e.kind)
        .map((e) => {
          const t = 1 - e.life / e.total;
          return (
            <mesh
              key={e.id}
              position={[
                e.from.x + (e.to.x - e.from.x) * t,
                1 +
                  heightAt(e.to.x, e.to.z) +
                  Math.sin(t * Math.PI) * (e.kind === 'completion' ? 3 : e.kind ? 0.65 : 2),
                e.from.z + (e.to.z - e.from.z) * t,
              ]}
              raycast={noop}
            >
              <sphereGeometry args={[e.kind ? 0.065 : 0.12, 6, 4]} />
              <meshBasicMaterial color={e.color} transparent opacity={1 - t * 0.7} />
            </mesh>
          );
        })}
      {g.troops
        .filter((t) => t.hp < t.maxHp || selected.includes(t.id))
        .map((t) => (
          <group
            key={`hp-${t.id}`}
            position={[t.x, heightAt(t.x, t.z) + 2.15, t.z]}
            rotation={[0, Math.PI / 4, 0]}
          >
            <mesh raycast={noop}>
              <boxGeometry args={[0.8, 0.08, 0.04]} />
              <meshBasicMaterial color="#183530" />
            </mesh>
            <mesh position={[-0.4 * (1 - t.hp / t.maxHp), 0, 0.025]} raycast={noop}>
              <boxGeometry args={[0.8 * Math.max(0, t.hp / t.maxHp), 0.065, 0.02]} />
              <meshBasicMaterial color={t.hp < t.maxHp * 0.4 ? '#ef8e75' : '#b9df9f'} />
            </mesh>
          </group>
        ))}
      {powerPreview && (
        <group>
          <mesh
            position={[g.santa.x, heightAt(g.santa.x, g.santa.z) + 0.12, g.santa.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={noop}
          >
            <ringGeometry args={[POWERS[powerPreview].radius - 0.12, POWERS[powerPreview].radius, 64]} />
            <meshBasicMaterial
              color={powerPreview === 'cheer' ? '#ffe29a' : '#b5eaff'}
              transparent
              opacity={0.9}
            />
          </mesh>
          <mesh
            position={[g.santa.x, heightAt(g.santa.x, g.santa.z) + 0.1, g.santa.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={noop}
          >
            <circleGeometry args={[POWERS[powerPreview].radius, 64]} />
            <meshBasicMaterial color="#c7ecdf" transparent opacity={0.09} depthWrite={false} />
          </mesh>
        </group>
      )}
      {g.santa.shield > 0 && (
        <mesh position={[g.santa.x, 1, g.santa.z]} raycast={noop}>
          <sphereGeometry args={[POWERS.blessing.radius, 24, 12]} />
          <meshBasicMaterial color="#bce9ed" transparent opacity={0.07} wireframe />
        </mesh>
      )}
    </>
  );
}
export default function World(props: WorldProps) {
  return (
    <Canvas
      shadows={props.reduced ? false : { type: PCFShadowMap }}
      orthographic
      camera={{ position: [38, 43, 38], zoom: 18, near: 0.1, far: 180 }}
      dpr={props.reduced ? 1 : [1, 1.5]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <Scene {...props} />
    </Canvas>
  );
}
