'use client';
import { headset } from './vr';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as T from 'three';
import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Settings02Icon,
  GameController01Icon,
  PauseIcon,
  ArrowUpDoubleIcon,
  GemIcon,
  AlarmClockIcon,
  PlayIcon,
  LockIcon,
  Tick02Icon,
  Backpack01Icon,
  MapsIcon,
  Store01Icon,
  Coins01Icon,
  ScanIcon,
  Radar01Icon,
  Exchange01Icon,
  FastWindIcon,
  Mining01Icon,
  ToolsIcon,
  Location01Icon,
} from '@hugeicons/core-free-icons';
import {
  levels,
  rushBonus,
  multiplier,
  daily,
  stock,
  atMirror,
  auras,
  equipAura,
  purchase,
  shelf,
  owned,
  dungeonLevel,
  closestOre,
  outfits,
  dress,
  canDress,
  relics,
  scanRange,
  type Save,
  rank,
  limit,
  access,
  wear,
  looks,
  pursuing,
  sheltered,
  gear,
  inShop,
  counter,
  sites,
  objective,
  payday,
  targetTile,
  coreQuota,
  ready,
  inGallery,
  dist,
  nearest,
  capacity,
  value,
  premium,
  quote,
  timeString,
  upgrades,
  cost,
  buy,
  centre,
  vault,
  side,
} from '@/lib/mine/simulation';
import { createScene, dye } from './scene';
import { Session, type Panel } from './session';
import styles from './mine.module.css';
import { hint } from './lesson';

const modelUrl = '/mine/slime.glb?v=excavation';
useLoader.preload(GLTFLoader, modelUrl);

function Showcase({ save, reduced, kit }: { save: Save; reduced: boolean; kit: number }) {
  const { scene } = useLoader(GLTFLoader, modelUrl);
  const group = useRef<T.Group>(null);
  const body = useMemo(() => {
    const source = (scene.getObjectByName('Slime') as T.Mesh).geometry;
    const clone = source.clone();
    dye(clone, source, save.skin, save.pattern);
    return clone;
  }, [scene, save.skin, save.pattern]);
  useEffect(() => () => body.dispose(), [body]);
  useFrame(({ clock }) => {
    if (group.current)
      group.current.rotation.y = reduced ? -0.23 : Math.sin(clock.elapsedTime * 0.86) * 0.66;
  });
  const pick = scene.getObjectByName('Pick') as T.Mesh;
  const hat = scene.getObjectByName(['', 'Hardhat', 'Crown', 'Cap'][save.outfit]) as T.Mesh;
  return (
    <>
      <ambientLight intensity={1.65} />
      <directionalLight position={[-3, 6, 4]} intensity={3.5} />
      <group ref={group} position={[0, -0.16, 0]}>
        <mesh geometry={body}>
          <meshPhysicalMaterial vertexColors roughness={0.24} clearcoat={0.7} />
        </mesh>
        {kit >= 3 && (
          <group position={[0.8, 0.1, 0.18]}>
            {kit === 3
              ? [-1, 1].map((j) => (
                  <mesh
                    key={j}
                    geometry={(scene.getObjectByName('Paw') as T.Mesh).geometry}
                    position={[j * 0.18, 0, 0]}
                  >
                    <meshStandardMaterial color={stock[kit].color} />
                  </mesh>
                ))
              : kit === 4
                ? [-1, 0, 1].map((j) => (
                    <mesh
                      key={j}
                      position={[j * 0.19, 0, 0]}
                      rotation={[0, 0, -j * 0.34]}
                      scale={[0.15, 0.41, 0.18]}
                    >
                      <octahedronGeometry />
                      <meshStandardMaterial color={stock[kit].color} emissive="#264aaa" />
                    </mesh>
                  ))
                : [0, 1, 2, 3].map((j) => (
                    <mesh key={j} position={[0, j * 0.14, 0]}>
                      <cylinderGeometry args={[0.25 - j * 0.05, 0.25 - j * 0.05, 0.08, 16]} />
                      <meshStandardMaterial color={stock[kit].color} emissive="#b06315" />
                    </mesh>
                  ))}
          </group>
        )}
        {kit < 3 && !!save.pick && (
          <mesh geometry={pick.geometry} position={[0.77, 0, 0.32]} rotation={[0, 0, -0.25]}>
            <meshStandardMaterial
              vertexColors
              emissive={stock[save.pick - 1].color}
              emissiveIntensity={0.58}
            />
          </mesh>
        )}
        {!!save.aura &&
          Array.from({ length: 6 + save.aura * 5 }, (_, i) => (
            <mesh
              key={i}
              position={[
                Math.cos(i * 2.4) * 1.05,
                0.18 + 0.82 * Math.sin(i * 21),
                Math.sin(i * 2.4) * 0.8,
              ]}
              scale={[0.036, 0.083, 0.036]}
            >
              <octahedronGeometry />
              <meshBasicMaterial color={save.aura === 3 && i % 2 ? '#ffeb97' : auras[save.aura].color} />
            </mesh>
          ))}
        {save.outfit > 0 && (
          <mesh geometry={hat.geometry}>
            <meshStandardMaterial vertexColors />
          </mesh>
        )}
        <mesh position={[0, 0, -0.47]} scale={[0.62, 0.59 + 0.036 * save.mods[1], 0.25]}>
          <boxGeometry />
          <meshStandardMaterial color="#773c28" />
        </mesh>
        <mesh position={[0, 0.07, -0.62]} scale={[0.64, 0.09, 0.07]}>
          <boxGeometry />
          <meshStandardMaterial color="#ffbd38" />
        </mesh>
      </group>
    </>
  );
}
function Mineral({ index, colour }: { index: number; colour: string }) {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden style={{ color: colour }}>
      <g transform={'rotate(' + [20, -14, 0][index] + ' 20 20)'}>
        <path fill="currentColor" d="M20 2 32 12 29 31 18 38 7 29 9 12Z" />
        <path fill="#fff" opacity=".56" d="M20 2 17 14 9 12Z M17 14 18 38 11 27Z" />
        <path fill="#102039" opacity=".41" d="M32 12 22 16 18 38 29 31Z" />
        {index === 2 && <path fill="white" d="M29 1 31 8 38 10 31 12 29 19 27 12 20 10 27 8Z" />}
      </g>
    </svg>
  );
}
function Chart({ s }: { s: Session }) {
  const g = s.g,
    l = levels[g.i];
  const selected = closestOre(g, l.ores.indexOf(g.waypoint));
  const horizontal = (z: number) => 16 + (308 * Math.max(0, z)) / l.depth;
  const vertical = (x: number) => 75 + 1.07 * x;
  const point = (z: number, x = centre(g.i, z)) => horizontal(z) + ',' + vertical(x);
  const path = (end: number) =>
    Array.from({ length: Math.ceil(end / 2) + 1 }, (_, j) => point(Math.min(j * 2, end))).join(' ');
  return (
    <div className={styles.chart}>
      <small>
        {l.name} · {Math.max(0, Math.round(g.z))} / {l.depth} m
      </small>
      <svg
        viewBox="0 0 340 150"
        role="img"
        aria-label="Shaft map. Yellow points along your heading. Dotted routes are unexplored."
      >
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={path(l.depth)} stroke="#455365" strokeWidth="12" />
          <polyline points={path(l.depth)} stroke="#b7c7da" strokeDasharray="2 5" strokeWidth="2" />
          <polyline points={path(g.furthest)} stroke="#6de6d2" strokeWidth="5" />
        </g>
        {g.rooms.map((r, j) => {
          const seen = r.seen || s.save.charted.includes(r.name),
            pinned = g.waypoint === r.name;
          const line = [point(r.z), point(r.z, r.x)];
          if (r.exit) line.push(point(r.exit, r.x), point(r.exit));
          const x = horizontal(r.z),
            y = vertical(r.x + 15 * r.dir);
          return (
            <g key={r.name}>
              <polyline
                points={line.join(' ')}
                fill="none"
                stroke={pinned ? '#ffda35' : seen ? '#6de6d2' : '#9faec1'}
                strokeWidth="3"
                strokeDasharray={seen ? '' : '2 5'}
              />
              <circle
                cx={x}
                cy={y}
                r="10"
                fill={r.found ? '#18766c' : '#263543'}
                stroke={pinned ? '#ffda35' : '#adb4bd'}
              />
              <text x={x} y={y + 4} textAnchor="middle" fill="white" fontSize="12">
                {j + 1}
              </text>
            </g>
          );
        })}
        {g.refuges.map((r) => (
          <circle
            key={r.z}
            cx={horizontal(r.z)}
            cy={vertical(r.x)}
            r="6"
            fill="#10151c"
            stroke="#6de6d2"
            strokeWidth="2"
          />
        ))}
        {g.nodes.map(
          (n, j) =>
            n.hp > 0 && (
              <path
                key={j}
                transform={'translate(' + point(n.z, n.x) + ')'}
                d="M0 -5L4 0L0 5L-4 0Z"
                fill={l.colors[n.kind]}
                stroke={selected === n ? '#ffda35' : '#10151c'}
                strokeWidth={selected === n ? 2 : 1}
              />
            ),
        )}
        <text x="3" y="54" fill="#dce5f1" fontSize="11">
          Shop
        </text>
        <text x="338" y="44" textAnchor="end" fill="#dce5f1" fontSize="11">
          Alarm
        </text>
        <path
          transform={'translate(' + point(g.z, g.x) + ') rotate(' + (g.yaw * 180) / Math.PI + ')'}
          d="M11 0L-8 8L-5 0L-8 -8Z"
          stroke="#10151c"
          strokeWidth="2"
          fill="#ffda35"
        />
      </svg>
      <small className={styles.legend}>
        <b style={{ color: '#ffda35' }}>➤</b> You　
        <b style={{ color: '#6de6d2' }}>○</b> Safe zone　◆ Pin ore
      </small>
      <div className={styles.cargo}>
        {l.ores.map((o, j) => (
          <button
            key={o}
            disabled={!closestOre(g, j)}
            aria-pressed={g.waypoint === o}
            title={'Pin nearest ' + o}
            onClick={() => {
              g.waypoint = g.waypoint === o ? '' : o;
              s.open('play');
            }}
          >
            <Mineral index={j} colour={l.colors[j]} />
            {o} × {g.bag.filter((n) => n === j).length}
          </button>
        ))}
      </div>
      {g.finds > 0 && (
        <small>
          {relics[g.i]} × {g.finds}
        </small>
      )}
    </div>
  );
}
function World({ s }: { s: Session }) {
  const { scene } = useLoader(GLTFLoader, modelUrl);
  const gl = useThree((state) => state.gl),
    camera = useThree((state) => state.camera),
    stage = useThree((state) => state.scene);
  const vr = useRef<ReturnType<typeof headset> | null>(null);
  useEffect(() => {
    let alive = true;
    if (window.isSecureContext && navigator.xr)
      void navigator.xr
        .isSessionSupported('immersive-vr')
        .then((ok) => {
          if (!alive || !ok) return;
          vr.current = headset(gl, camera, s);
          s.requestVR = vr.current.enter;
          s.vrAvailable = true;
          s.refresh();
        })
        .catch(() => {});
    return () => {
      alive = false;
      vr.current?.dispose();
      s.requestVR = undefined;
      s.vrAvailable = false;
    };
  }, [s, camera, gl]);
  const group = useRef<T.Group>(null),
    world = useRef<ReturnType<typeof createScene> | null>(null);
  const g = s.g,
    menu = s.menu;
  useLayoutEffect(() => {
    const models: Record<string, T.BufferGeometry> = {};
    scene.traverse((o) => {
      if (o instanceof T.Mesh) models[o.name] = o.geometry;
    });
    const next = createScene(g, models, menu),
      parent = group.current!;
    world.current = next;
    parent.add(next.root);
    // Compile the new level while the lift overlay is still up.
    if (!menu)
      void gl.compileAsync(parent, camera, stage).catch(() => {
        /* Normal rendering compiles on demand. */
      });
    s.ready = true;
    s.refresh();
    return () => {
      parent.remove(next.root);
      next.dispose();
      world.current = null;
    };
  }, [scene, g, s, menu, gl, camera, stage]);
  useFrame(({ camera, gl, size, setDpr, viewport }, delta) => {
    if (document.hidden || !world.current) return;
    const d = Math.min(0.08, delta);
    if (gl.xr.isPresenting) vr.current?.read(d);
    s.frame(d);
    if (g !== s.g) return;
    const portable = matchMedia('(pointer: coarse)').matches;
    const low =
      gl.xr.isPresenting ||
      (portable && s.save.quality === 'Auto') ||
      s.save.quality === 'Performance' ||
      (s.save.quality === 'Auto' && s.low);
    const factor = s.save.quality === 'Performance' ? 0.75 : s.save.quality === 'High' ? 1.32 : s.scale;
    const ratio = Math.min(
      devicePixelRatio,
      Math.max(0.5, Math.min(portable && low ? 1.2 : 1.5, 1920 / size.width) * factor),
    );
    if (!gl.xr.isPresenting && Math.abs(viewport.dpr - ratio) > 0.01) setDpr(ratio);
    gl.shadowMap.enabled = !low;
    world.current.animate(
      camera as T.PerspectiveCamera,
      s.panel === 'play' || menu ? d : 0,
      { ...s.save, ...(gl.xr.isPresenting ? vr.current?.preview() : undefined), reduced: s.reduced },
      low,
      gl.xr.isPresenting ? gl : undefined,
    );
    if (gl.xr.isPresenting) vr.current?.draw(world.current.root, world.current.foreground);
    else world.current.foreground.visible = !menu;
    s.sample(
      delta,
      gl.info.render.calls,
      gl.info.render.triangles,
      gl.domElement.width,
      gl.domElement.height,
    );
  });
  return (
    <>
      <color attach="background" args={['#10161c']} />
      <fogExp2
        attach="fog"
        args={[
          [
            0x293444, 0x113651, 0x521b25, 0x103531, 0x242143, 0x275274, 0x633917, 0x442735, 0x114054,
            0x25194a,
          ][g.i],
          menu ? 0.066 : 0.043,
        ]}
      />
      <group ref={group} />
    </>
  );
}
function HUD({ s }: { s: Session }) {
  const g = s.g,
    l = levels[g.i],
    chase = g.phase === 'chase',
    j = nearest(g),
    w = !chase ? pursuing(g) : undefined,
    target = w
      ? {
          ...g.refuges.reduce((a, b) => (dist(g, a) < dist(g, b) ? a : b), {
            x: 0,
            z: 0,
          }),
          label: 'Safety',
        }
      : objective(g);
  const angle = Math.atan2(target.x - g.x, target.z - g.z) - g.yaw;
  const near = (z: number) => (z - g.z) * (chase ? -1 : 1);
  const gap = g.gaps.find((p) => near(p.z) > 0 && near(p.z) < 10);
  const gate = g.gates.find((z) => near(z) > 0 && near(z) < 10);
  const k = s.controller,
    touch = s.device === 'touch';
  const alarm = !chase && dist(g, g.bell) < 4 && ready(g);
  const tile = g.tiles[targetTile(g)],
    room = inGallery(g);
  const fork = g.rooms.find(
    (r) => Math.abs(g.z - r.z) < 5 && !r.found && (!g.waypoint || g.waypoint === r.name),
  );
  const toolName = g.tool === 0 && s.save.pick && !g.lesson ? stock[s.save.pick - 1].name : gear[g.tool];
  const deep = room && room === g.rooms.at(-1);
  const mine = touch ? 'Hold Mine' : k ? 'Hold RT' : 'Hold F or click';
  if (g.phase === 'caught') return null;
  const shop = inShop(g),
    rack = g.lesson ? -1 : shelf(g),
    mirror = !g.lesson && atMirror(g),
    trade = mirror || counter(g) || rack >= 0,
    magic = g.tool > 1;
  const safe = !chase && sheltered(g);
  const heat = chase ? Math.max(0, 1 - (g.enemy - g.z) / 22) : 0;
  const cue = hint(s);
  const ore = j >= 0 ? g.nodes[j] : tile;
  const scanning =
    room &&
    g.tiles.some((n) => n.relic && n.hp && g.rooms[n.index] === room && dist(g, n) <= scanRange(s.save));
  const use = touch ? '' : k ? 'X · ' : 'E · ';
  let prompt = '';
  if (w)
    prompt =
      w.kind === 2
        ? 'Violet shade · Frost then bell'
        : w.kind === 1
          ? 'Mint ghost · Ring the bell'
          : 'Warden · Hide or reach safety';
  else if (mirror) prompt = use + 'Try on';
  else if (rack >= 0)
    prompt =
      g.ttl > 0
        ? g.msg
        : stock[rack].name +
          (rack === 5 ? ' × ' + s.save.lures : '') +
          ' · ' +
          (owned(s.save, rack) ? 'Equipped' : use + stock[rack].price.toLocaleString('en-GB') + ' cr');
  else if (shop && g.ttl > 0 && g.receipt > 0) prompt = g.msg;
  else if (shop)
    prompt = trade
      ? value(g)
        ? use + 'Sell for ' + quote(g) + ' credits'
        : touch
          ? 'Walk left for gear, right for picks'
          : use + 'Workshop'
      : 'Walk to the counter';
  else if (alarm) prompt = use + 'Escape for ' + (quote(g) + rushBonus(g)) + ' credits';
  else if (gap && Math.abs(g.x - centre(g.i, g.z)) < 4)
    prompt = touch ? 'Jump' : k ? 'A · Jump' : 'Space · Jump';
  else if (gate && !g.slide && Math.abs(g.x - centre(g.i, gate)) < 9.4)
    prompt = touch ? 'Tap Slide' : k ? 'Hold LB to slide' : 'Hold Shift to slide';
  else if (g.findTime > 0) prompt = relics[g.i] + ' · +' + 100 * multiplier(g.i) + ' credits';
  else if (g.ttl > 0) prompt = g.msg;
  else if (!chase && g.hunter > 0)
    prompt = g.ice > 0 ? 'Ring the echo bell' : l.foe + ' · Frost or echo';
  else if (!chase && g.scan > 0 && scanning) prompt = 'Gold marks the relic';
  else if (!chase && ore)
    prompt = magic
      ? 'Switch to pickaxe or drill'
      : g.hit
        ? ''
        : mine + ' · ' + (l.ores[ore.kind] || 'Shale');
  else if (deep && room.found && !g.dungeonOpen) prompt = 'Dungeon opens at level ' + dungeonLevel(g.i);
  else if (deep && room.found && !g.treasure) prompt = 'Drill through to the dungeon';
  else if (!chase && room?.found && !room.unearthed && (g.x - room.x) * room.dir > -2)
    prompt = 'Scan beyond the core';
  else if (!chase && fork && !room) prompt = 'Drill into ' + fork.name;
  else if (!chase && Math.abs(vault(g.i) - g.z) < 7 && g.nodes.at(-1)?.hp && !g.bag.includes(2))
    prompt = 'Rare ore on the ' + (side(g.i) === 1 ? 'right' : 'left');
  else if (!chase && g.time < 5 && !g.bag.length)
    prompt = touch ? 'Swipe to look' : k ? 'Right stick to look' : 'WASD to move · Drag to look';

  return (
    <div className={styles.hud}>
      <div className={styles.info}>
        {!g.lesson && !chase && (
          <button
            className={styles.packMap}
            aria-label="Inventory and mine map"
            title="Inventory and mine map"
            onClick={() => s.open('map')}
          >
            <Icon icon={MapsIcon} size={20} />
          </button>
        )}
        {g.lesson ? (
          <>
            <span>
              <b>First shift</b>
              <strong>{quote(g)} cr</strong>
            </span>
            <span>
              {g.bag.length}/2 ore <em>{g.lesson.practice ? 'Practice' : 'Iron order'}</em>
            </span>
          </>
        ) : chase ? (
          <b>{timeString(g.clock)}</b>
        ) : (
          <>
            <span>
              <b>Lv {rank(s.save)}</b>{' '}
              <strong>
                Pack {g.bag.length}/{capacity(g, s.save)} · {quote(g)} cr
              </strong>
            </span>
            <progress
              className={styles.xp}
              value={s.save.xp % 100}
              max={100}
              aria-label="Level progress"
            />
            <span>
              {shop
                ? s.save.cash + ' credits'
                : ready(g)
                  ? 'Rush ready'
                  : 'Cores ' + g.cores + '/' + coreQuota(g.i)}
              {w && g.waypoint ? (
                <em className={styles.detour}>{g.waypoint}</em>
              ) : safe ? (
                <em>Safe zone</em>
              ) : null}
            </span>
          </>
        )}
      </div>
      {w && (
        <div className={styles.danger} role="status">
          <b>
            {['Warden', 'Ghost', 'Shade'][w.kind]} · {Math.ceil(dist(g, w))} m
          </b>
          {w.lost > 0 ? 'Stay hidden' : 'Slide away'}
        </div>
      )}
      {shop && !g.lesson && rack < 0 && (
        <div className={styles.order}>
          {g.bag.includes(g.order) ? 'Order filled' : 'Order'} · {l.ores[g.order]} +{premium(g)} cr
        </div>
      )}
      {room && !chase && !w && (
        <div className={styles.survey}>
          <small>{room.name}</small>
          <svg
            viewBox={
              deep
                ? room.dir > 0
                  ? '-1 -7 74 14'
                  : '-73 -7 74 14'
                : room.dir > 0
                  ? '-1 -6 53 12'
                  : '-52 -6 53 12'
            }
            role="img"
            aria-label="Tunnel survey. Yellow dot is you. White diamond marks the core."
          >
            <rect x={room.dir > 0 ? 0 : -51} y="-4.4" width="51" height="8.8" fill="#536174" />
            {deep && (
              <g transform={'translate(' + (room.x - room.origin) + ') scale(' + room.dir + ' 1)'}>
                <rect x="16" y="-4.4" width="24" height="8.8" fill="#53355c" />
                {[21, 27, 33].map((d, k) => (
                  <rect
                    key={d}
                    x={d - 1}
                    y={k % 2 ? -0.8 : -4.4}
                    width="2"
                    height="5.2"
                    fill="#f192ff"
                  />
                ))}
                {!g.treasure && <circle cx="37" cy="0" r="1.4" fill="#ffda40" />}
              </g>
            )}
            <path stroke="#ffda40" strokeDasharray="1 1" d="M0 -6 V6" />
            {g.tiles.map((n, k) =>
              n.hp && g.rooms[n.index] === room ? (
                <rect
                  key={k}
                  x={n.x - room.origin - 1.28}
                  y={room.z - n.z - 1.28}
                  width="2.56"
                  height="2.56"
                  fill={
                    dist(n, g) > 5 && !(g.scan > 0 && dist(n, g) <= scanRange(s.save))
                      ? '#293544'
                      : n.relic
                        ? '#ffe426'
                        : l.colors[n.kind] || '#222530'
                  }
                  stroke={n.relic && g.scan > 0 && dist(n, g) <= scanRange(s.save) ? '#fff' : 'none'}
                  strokeWidth={0.5}
                />
              ) : null,
            )}
            {!room.found && (
              <path
                fill="white"
                transform={'translate(' + (room.x - room.origin) + ')'}
                d="M0 -2 L1.5 0 0 2 -1.5 0Z"
              />
            )}
            <circle
              r="1.25"
              cx={g.x - room.origin}
              cy={room.z - g.z}
              fill="#ffe125"
              stroke="#111"
              strokeWidth=".4"
            />
          </svg>
        </div>
      )}
      {!shop && !(g.lesson && payday(g)) && (
        <div className={styles.target} data-refuge={!!w}>
          <i style={{ transform: 'rotate(' + angle + 'rad)' }} />
          {target.label} &nbsp; {Math.round(dist(g, target))}m
        </div>
      )}
      {g.lesson && (
        <button
          className={styles.skip}
          aria-label="Skip tutorial"
          aria-keyshortcuts="K"
          onClick={() => s.skipLesson()}
        >
          Skip tutorial
          {touch ? <Icon icon={ArrowRight01Icon} size={18} /> : <kbd>{k ? 'D-pad →' : 'K'}</kbd>}
        </button>
      )}
      <button className={styles.pause} aria-label="Pause" onClick={() => s.open('paused')}>
        <Icon icon={PauseIcon} />
      </button>
      {chase && (
        <div className={styles.heat}>
          {l.foe} &nbsp; {Math.max(0, Math.round(g.enemy - g.z))}m behind
          <div style={{ width: heat * 100 + '%' }} />
        </div>
      )}
      {!w && !shop && !chase && !magic && (!g.lesson || cue?.control === 'mine') && (tile || j >= 0) && (
        <progress
          className={styles.fracture}
          aria-label="Mining progress"
          max={1}
          value={j >= 0 ? 1 - g.nodes[j].hp / g.nodes[j].full : 1 - tile.hp / tile.full}
        />
      )}
      {!mirror && <i className={styles.reticle} data-ready={j >= 0 || !!tile || trade} />}
      {!touch && !g.lesson && (
        <div className={styles.belt}>
          {!shop && (
            <span data-active="true">
              {toolName} {magic && g.cool > 0 ? g.cool.toFixed(1) : ''}
            </span>
          )}
          {!shop && <b>{k ? 'RB' : 'Q'} · Switch</b>}
          {!shop && !chase && (
            <b>
              {k ? 'View' : 'C'} · <Icon icon={ScanIcon} />
              {g.recharge > 0 ? Math.ceil(g.recharge) + 's' : 'Scan'}
            </b>
          )}
          {!chase && (
            <b>
              {k ? 'Y' : 'R'} · {shop ? 'Mine' : 'Shop'}
            </b>
          )}
        </div>
      )}
      {touch && (
        <div className={styles.pad} data-hint={cue?.control}>
          <div
            className={styles.stick}
            style={
              s.stick
                ? {
                    left: s.stick.x,
                    top: s.stick.y,
                    bottom: 'auto',
                    transform: 'translate(-50%,-50%)',
                  }
                : { opacity: 0, pointerEvents: 'none' }
            }
            data-control="stick"
            role="group"
            aria-label="Movement stick"
          >
            <i
              style={{
                transform: 'translate(' + s.touch.right * 78 + '%, ' + -s.touch.forward * 78 + '%)',
              }}
            />
          </div>
          <button data-control="ride" aria-pressed={s.touch.slide}>
            <svg
              width="25"
              height="20"
              viewBox="0 0 28 22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M2 9h6M1 13h4m-2 5h21c2 0 2-2 1-3-3-2-2-10-9-10s-6 9-10 10" />
              <path d="M16 10v1m5-1v1m-4 3h3" />
            </svg>
            Slide
          </button>
          <button data-control="jump">
            <Icon icon={ArrowUpDoubleIcon} size={24} />
            Jump
          </button>
          {!chase && (!g.lesson || shop || payday(g)) && (
            <button data-control="market">
              <Icon icon={shop ? ArrowLeft01Icon : Store01Icon} />
              {shop ? 'Return' : 'Shop'}
            </button>
          )}
          {shop && !g.lesson && !mirror && (
            <button data-control="scan" aria-label="Mirror">
              <Icon icon={ScanIcon} />
              Mirror
            </button>
          )}
          {!chase && !shop && (!g.lesson || (g.z >= 23 && !g.nodes[0].hp && !g.lesson.scanned)) && (
            <button data-control="scan" aria-label="Scan" disabled={g.recharge > 0}>
              <Icon icon={ScanIcon} />
              {g.recharge > 0 ? Math.ceil(g.recharge) + 's' : 'Scan'}
            </button>
          )}
          {!shop && (!g.lesson || ((g.lesson.scanned || g.tool === 1) && !payday(g))) && (
            <button data-control="tool" aria-label={'Switch · ' + toolName}>
              <Icon icon={Exchange01Icon} />
              {toolName}
            </button>
          )}
          {(!chase || magic) && (!shop || trade) && (!g.lesson || (shop ? payday(g) : !payday(g))) && (
            <button
              data-control={alarm || trade ? 'alarm' : 'mine'}
              data-ready={
                g.lesson
                  ? cue?.control === 'alarm' || cue?.control === 'mine'
                  : trade || alarm || j >= 0 || !!tile
              }
            >
              <Icon icon={alarm ? AlarmClockIcon : GemIcon} />
              {mirror
                ? 'Try on'
                : rack >= 0
                  ? owned(s.save, rack)
                    ? 'Owned'
                    : 'Buy'
                  : trade
                    ? value(g)
                      ? 'Sell'
                      : 'Gear'
                    : alarm
                      ? 'Alarm'
                      : magic
                        ? 'Cast'
                        : 'Mine'}
            </button>
          )}
        </div>
      )}
      {cue && (
        <div className={styles.coach} role="status">
          <svg viewBox="0 0 52 46" aria-hidden="true">
            <path fill="#8d48da" d="M1 35Q8 31 10 17C14 -2 38 -2 42 17Q45 32 51 35Q52 43 26 43T1 35" />
            <path fill="#c788ff" d="M2 34Q9 28 10 17C14 -2 38 -2 42 17Q44 28 50 34Q50 39 26 39T2 34" />
            <ellipse
              cx="19"
              cy="10"
              rx="5"
              ry="2.5"
              fill="#fff"
              opacity=".5"
              transform="rotate(-30 19 10)"
            />
            <path
              d="M17 21v3m18-3v3M22 30q4 3 8 0"
              strokeWidth="3.4"
              strokeLinecap="round"
              stroke="#241534"
              fill="none"
            />
          </svg>
          <div>
            <strong>{cue.title}</strong>
            <span>{cue.action}</span>
          </div>
        </div>
      )}
      {!cue && prompt && (
        <div className={styles.prompt} data-reward={g.findTime > 0 || (shop && g.receipt > 0)}>
          <strong>{prompt}</strong>
          {shop && g.receipt > 0 && (
            <span>
              +{g.earned} XP {g.levelUp ? ' · Level ' + rank(s.save) : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
const labels: Partial<Record<Panel, string>> = {
  lift: 'Choose a mine',
  gear: 'Workshop',
  mirror: 'Mirror',
  saves: 'Saved games',
  book: 'Minerals',
  help: 'Controls',
  paused: 'Paused',
  map: 'Mine map',
  settings: 'Settings',
  payday: 'First shift complete',
  caught: 'Caught!',
  clear: 'Haul secured',
  leave: 'Leave this mine?',
};

function Choices({
  items,
  active,
  choose,
}: {
  items: string[];
  active: number;
  choose: (i: number) => void;
}) {
  return (
    <div className={styles.choices} role="group" aria-label="Section">
      {items.map((name, i) => (
        <button key={name} aria-pressed={active === i} onClick={() => choose(i)}>
          {name}
        </button>
      ))}
    </div>
  );
}
function Level({ save }: { save: Save }) {
  return (
    <div className={styles.level}>
      <b>Level {rank(save)}</b>
      <progress value={save.xp % 100} max={100} aria-label="Level progress" />
      <span>{save.xp % 100}/100 XP</span>
    </div>
  );
}
function SceneArt({ index }: { index: number }) {
  return (
    <i
      className={styles.art}
      aria-hidden
      style={{ backgroundImage: 'url(/mine/shaft-' + index + '.jpg)' }}
    />
  );
}

function Saves({ s }: { s: Session }) {
  const [confirm, setConfirm] = useState(false);
  const name = s.slots[s.slot];
  if (!s.persistent) return <p>Device storage unavailable</p>;
  if (confirm)
    return (
      <>
        <h3>Erase {name}?</h3>
        <button onClick={() => setConfirm(false)}>Cancel</button>
        <button onClick={() => s.switchSlot(s.slot, true)}>Erase and restart</button>
      </>
    );
  return (
    <>
      <div className={styles.tiles}>
        {s.slots.map((label, i) => {
          const save = s.slot === i ? s.save : s.readSlot(i);
          return (
            <button key={label} aria-pressed={i === s.slot} onClick={() => s.switchSlot(i)}>
              {save ? (
                <SlimeBadge color={looks[save.skin].color} />
              ) : (
                <Icon icon={GameController01Icon} size={32} />
              )}
              <b>{label}</b>
              {save ? (
                <small>
                  Lv {rank(save)} · {save.cash.toLocaleString('en-GB')} cr
                </small>
              ) : (
                <small>New game</small>
              )}
            </button>
          );
        })}
      </div>
      <button
        onClick={() => {
          s.persist();
          s.back();
        }}
      >
        <Icon icon={Tick02Icon} />
        Save {name}
      </button>
      <button onClick={() => setConfirm(true)}>Reset {name}</button>
    </>
  );
}
function SlimeBadge({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 64 40" width="54" height="34" aria-hidden="true">
      <path d="M1 34Q10 31 14 17C22 -4 44 -2 51 18Q54 30 63 34Q55 38 35 35Q15 38 1 34" fill={color} />
      <ellipse cx="24" cy="11" rx="6" ry="3" fill="#ffffff85" />
      <g fill="#14101b">
        <circle cx="26" cy="20" r="2.7" />
        <circle cx="41" cy="20" r="2.7" />
        <path
          d="M28 29 Q33 26 39 29"
          fill="none"
          stroke="#14101b"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
function Workshop({ s }: { s: Session }) {
  const { save } = s;
  const [category, setCategory] = useState(s.panel === 'mirror' ? 1 : 0);
  const [selected, select] = useState(s.panel === 'mirror' ? save.aura : 0);
  const [info, details] = useState(false);
  const names = [
    upgrades,
    auras.map((a) => a.name),
    stock.map((a) => a.name),
    looks.map((a) => a.name),
    outfits,
    ['Plain', 'Ripples', 'Stardust'],
  ][category];
  const i = selected;
  const preview = {
    ...save,
    ...[{}, { aura: i }, { pick: i < 3 ? i + 1 : 0 }, { skin: i }, { outfit: i }, { pattern: i }][
      category
    ],
  };
  const icons = [Mining01Icon, Backpack01Icon, FastWindIcon, Radar01Icon];
  const price = (j: number) =>
    [
      save.mods[j] >= limit(save) ? 0 : cost(save.mods[j]),
      save.auras.includes(j) ? 0 : auras[j]?.price,
      owned(save, j) ? 0 : stock[j]?.price,
      0,
      0,
      0,
    ][category];
  const lock = (j: number) =>
    category === 3 && j && !save.visited.includes(looks[j].mine)
      ? levels[looks[j].mine].name
      : category === 4 && !canDress(save, j)
        ? ['', '1 order', '1 relic', '3 orders'][j]
        : category === 5 && save.charted.length < j
          ? j === 1
            ? '1 gallery'
            : '2 galleries'
          : '';
  const active = [-1, save.aura, save.pick - 1, save.skin, save.outfit, save.pattern][category];
  const costNow = price(i);
  const disabled =
    !!lock(i) ||
    costNow > save.cash ||
    active === i ||
    (category === 0 && !costNow) ||
    (category === 2 && (!costNow || (i === 5 && save.lures >= 9)));
  function apply() {
    if (disabled) return;
    switch (category) {
      case 0:
        buy(save, i);
        break;
      case 1:
        equipAura(save, i);
        break;
      case 2:
        purchase(save, i);
        break;
      case 3:
        wear(save, i);
        break;
      case 4:
        dress(save, i);
        break;
      case 5:
        save.pattern = i;
    }
    s.persist();
  }
  return (
    <>
      <Choices
        items={['Gear', 'Glow', 'Kit', 'Dye', 'Hats', 'Print']}
        active={category}
        choose={(j) => {
          setCategory(j);
          select(Math.max(0, [0, save.aura, save.pick - 1, save.skin, save.outfit, save.pattern][j]));
          details(false);
        }}
      />
      <div className={styles.fitting}>
        <div className={styles.mannequin}>
          <Canvas
            dpr={1}
            camera={{ position: [0, 0.12, 4.35], fov: 35 }}
            frameloop={s.reduced ? 'demand' : 'always'}
          >
            <Suspense fallback={null}>
              <Showcase kit={category === 2 ? i : -1} save={preview} reduced={s.reduced} />
            </Suspense>
          </Canvas>
          <b>{names[i]}</b>
          {category < 3 && category !== 1 && (
            <button aria-label="Item details" aria-expanded={info} onClick={() => details(!info)}>
              ?
            </button>
          )}
        </div>
        <div className={styles.tiles} key={category}>
          {names.map((name, j) => (
            <button
              key={name}
              aria-pressed={i === j}
              onClick={() => {
                select(j);
                details(false);
              }}
            >
              {category === 3 ? (
                <SlimeBadge color={looks[j].color} />
              ) : category === 4 ? (
                <svg width="48" height="34" viewBox="0 0 48 34" aria-hidden="true">
                  <path
                    d={
                      [
                        'M7 26Q24 -8 41 26Z',
                        'M6 26V20A18 16 0 0 1 42 20V26ZM3 29H45',
                        'M7 28L3 7L15 17L24 3L33 17L45 7L41 28Z',
                        'M3 21Q24 -16 45 21Q40 26 29 23V31H19V23Q6 26 3 21',
                      ][j]
                    }
                    fill={['#ffdc50', '#ff9b37', '#ffe568', '#ff8ecb'][j]}
                    stroke="white"
                    strokeWidth="2"
                  />
                </svg>
              ) : category === 1 ? (
                <svg width="44" height="34" viewBox="0 0 44 34" aria-hidden="true" fill={auras[j].color}>
                  {j === 0 ? (
                    <circle cx="22" cy="17" r="10" fill="none" stroke="currentColor" />
                  ) : (
                    Array.from({ length: j }, (_, k) => (
                      <path
                        key={k}
                        transform={
                          [
                            'translate(20 17)',
                            'translate(36 9) scale(.5)',
                            'translate(6 22) scale(.42)',
                          ][k]
                        }
                        d="M0 -16Q1 -2 12 0Q1 2 0 16Q-1 2 -12 0Q-1 -2 0 -16"
                      />
                    ))
                  )}
                </svg>
              ) : (
                <span style={{ color: category === 2 ? stock[j].color : undefined }}>
                  <Icon
                    icon={
                      category === 0
                        ? icons[j]
                        : category === 2
                          ? [
                              Mining01Icon,
                              Mining01Icon,
                              Mining01Icon,
                              FastWindIcon,
                              GemIcon,
                              Radar01Icon,
                            ][j]
                          : [ScanIcon, Radar01Icon, GemIcon][j]
                    }
                    size={28}
                  />
                </span>
              )}
              <b>{name}</b>
              {category === 0 ? (
                <progress max={limit(save)} value={save.mods[j]} aria-label={name} />
              ) : lock(j) ? (
                <Icon icon={LockIcon} size={14} />
              ) : active === j ? (
                <Icon icon={Tick02Icon} size={14} />
              ) : price(j) > 0 ? (
                <small>{price(j).toLocaleString('en-GB')} cr</small>
              ) : null}
            </button>
          ))}
        </div>
      </div>
      {info && (
        <small>
          {category === 2
            ? stock[i].detail
            : ['Faster mining', '+1 space', 'Faster slide', scanRange(save) + ' m range'][i]}
        </small>
      )}
      <button className={styles.gold} disabled={disabled} onClick={apply}>
        {category === 2 && i === 5 && save.lures >= 9
          ? 'Full'
          : lock(i) ||
            (costNow
              ? (category === 0 ? 'Upgrade' : 'Buy') + ' · ' + costNow.toLocaleString('en-GB') + ' cr'
              : category === 0
                ? 'Max'
                : active === i
                  ? 'Equipped'
                  : category === 2
                    ? 'Owned'
                    : 'Equip')}
        <Icon icon={costNow ? Coins01Icon : Tick02Icon} />
      </button>
    </>
  );
}

function Collection({ s }: { s: Session }) {
  const { save } = s;
  const [index, select] = useState(s.menu ? 0 : s.g.i);
  const l = levels[index];
  const step = (by: number) => select((i) => (i + by + levels.length) % levels.length);
  return (
    <div className={styles.collection}>
      <div className={styles.pager}>
        <button aria-label="Previous mine" onClick={() => step(-1)}>
          <Icon icon={ArrowLeft01Icon} />
        </button>
        <span>
          {l.name}
          <small>
            {sites[index].filter((r) => save.charted.includes(r.name)).length}/{sites[index].length}{' '}
            galleries
          </small>
        </span>
        <button aria-label="Next mine" onClick={() => step(1)}>
          <Icon icon={ArrowRight01Icon} />
        </button>
      </div>
      <div className={styles.minerals}>
        {l.ores.map((name, i) => {
          const found = save.book.includes(name);
          return (
            <div key={name}>
              <Mineral index={i} colour={found ? l.colors[i] : '#525b6a'} />
              {found ? name : '?'}
              <small>{['Common', 'Rich', 'Rare'][i]}</small>
            </div>
          );
        })}
      </div>
      <div className={styles.relic}>
        <Icon icon={GemIcon} />
        {save.relics.includes(relics[index]) ? relics[index] : 'Hidden relic'}
        <small>
          {save.relics.length}/{levels.length} relics
        </small>
      </div>
    </div>
  );
}
function Settings({ s }: { s: Session }) {
  const { save } = s;
  const [page, select] = useState(0);
  const toggle = (key: 'gentle' | 'reduced' | 'stats', name: string) => {
    const forced = key === 'reduced' && s.motion.matches;
    return (
      <button
        role="switch"
        aria-checked={forced || save[key]}
        disabled={forced}
        onClick={() => {
          save[key] = !save[key];
          s.persist();
        }}
      >
        {name}
        {forced && <small>System</small>}
        <i />
      </button>
    );
  };
  return (
    <>
      <Choices items={['Game', 'Sound', 'Display']} active={page} choose={select} />
      <div className={styles.prefs}>
        {page === 0 && (
          <>
            {toggle('gentle', 'Gentle scares')}
            {toggle('reduced', 'Reduced motion')}
          </>
        )}
        {page === 1 &&
          (['volume', 'music'] as const).map((key) => (
            <label key={key}>
              {key === 'volume' ? 'Volume' : 'Music'}
              <input
                type="range"
                name={key}
                min="0"
                max="100"
                value={save[key]}
                onChange={(e) => {
                  save[key] = Number(e.target.value);
                  s.persist();
                }}
              />
              <b>{save[key]}%</b>
            </label>
          ))}
        {page === 2 && (
          <>
            <button
              onClick={() => {
                save.quality =
                  save.quality === 'Auto'
                    ? 'Performance'
                    : save.quality === 'Performance'
                      ? 'High'
                      : 'Auto';
                s.persist();
              }}
            >
              Graphics <b>{save.quality}</b>
              <Icon icon={Exchange01Icon} size={17} />
            </button>
            {toggle('stats', 'Performance display')}
          </>
        )}
      </div>
    </>
  );
}
function Guide({ s }: { s: Session }) {
  const devices = ['keyboard', 'touch', 'pad'];
  const [device, setDevice] = useState(devices.indexOf(s.device));
  const [page, select] = useState(0);
  const actions = [
    [
      ['Move', 'WASD', 'Drag left side', 'Left stick'],
      ['Look', 'Drag or arrows', 'Swipe', 'Right stick'],
      ['Jump', 'Space', 'Jump', 'A'],
      ['Slide', 'Shift', 'Slide', 'LB or B'],
      ['Pack & map', 'M or I', 'Tap pack', 'D-pad up'],
      ['Pause', 'Esc', 'Pause', 'Start'],
    ],
    [
      ['Mine or cast', 'Click or F', 'Hold Mine', 'RT'],
      ['Change tool', 'Q or 1–4', 'Tap tool', 'RB'],
      ['Scan', 'C', 'Scan', 'View'],
      ['Shop', 'R', 'Shop', 'Y'],
      ['Sell or alarm', 'E', 'Sell or Alarm', 'X'],
    ],
  ];
  return (
    <>
      <Choices items={['Move', 'Tools', 'Tips']} active={page} choose={select} />
      {page === 2 ? (
        <div className={styles.tips}>
          <p>Use the pickaxe on crystals and the drill on walls.</p>
          <p>Scan past a core to find a relic.</p>
          <p>Hide from Wardens in mint circles.</p>
          <p>Freeze floating monsters, then ring the bell.</p>
          <p>Escape for 25% more credits.</p>
        </div>
      ) : (
        <>
          <div className={styles.guide}>
            {actions[page].map((row) => (
              <div key={row[0]}>
                {row[0]}
                <b>{row[device + 1]}</b>
              </div>
            ))}
          </div>
          <div className={styles.guideFooter}>
            <button className={styles.link} onClick={() => setDevice((device + 1) % 3)}>
              {['Keyboard', 'Touch', 'Controller'][device]} <Icon icon={Exchange01Icon} size={17} />
            </button>
            {s.menu && (
              <button onClick={() => s.play()}>
                {s.save.firstShift === 'new' ? 'Start tutorial' : 'Replay tutorial'}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
function MineMap({ s }: { s: Session }) {
  const { g } = s;
  const drop = daily();
  return (
    <div className={styles.map}>
      <div>
        <Chart s={s} />
        <p>
          Order · {levels[g.i].ores[g.order]} <b>+{premium(g)} cr</b>
        </p>
        <p>
          Rush · {levels[g.i].need} ore, {coreQuota(g.i)} cores
        </p>
      </div>
      <div className={styles.gallery}>
        {g.rooms.map((r, i) => (
          <button
            key={r.name}
            disabled={r.found}
            aria-pressed={r.name === g.waypoint}
            onClick={() => {
              g.waypoint = g.waypoint === r.name ? '' : r.name;
              s.open('play');
            }}
          >
            <em>{i + 1}</em>
            <span>
              {r.name}
              {drop.room === r.name && s.save.lastDrop < drop.day ? ' · Drop' : ''}
              {i === g.rooms.length - 1
                ? s.save.dungeons.includes(g.i)
                  ? ' · Looted'
                  : ' · Dungeon Lv ' + dungeonLevel(g.i)
                : ''}
            </span>
            {r.found ? (
              <Icon icon={Tick02Icon} />
            ) : g.waypoint === r.name ? (
              'Unpin'
            ) : (
              <>
                <small>{r.z} m</small>
                <Icon icon={Location01Icon} size={16} />
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
function Overlay({ s }: { s: Session }) {
  const { panel: p, save, g } = s;
  const [bank, setBank] = useState(0);
  const today = daily(),
    tomorrow = daily(today.day + 1);
  const action = (text: string, go: () => void, primary = false, disabled = false) => (
    <button disabled={disabled} className={primary ? styles.gold : undefined} onClick={go}>
      {text}
      <Icon icon={primary && p !== 'clear' ? PlayIcon : ArrowRight01Icon} />
    </button>
  );
  const shortcuts = (
    <div className={styles.tools}>
      <button aria-label="Controls" title="Controls" onClick={() => s.open('help')}>
        <Icon icon={GameController01Icon} size={24} />
      </button>
      <button aria-label="Settings" title="Settings" onClick={() => s.open('settings')}>
        <Icon icon={Settings02Icon} size={23} />
      </button>
    </div>
  );
  if (p === 'play') return <HUD s={s} />;
  if (p === 'title')
    return (
      <div className={styles.title} data-mine-panel>
        <Link href="/?view=games" className={styles.exit}>
          <Icon icon={ArrowLeft01Icon} />
          Games
        </Link>
        <div className={styles.brand}>
          <h1>
            <span>Untitled</span> Mine Game
          </h1>
          <div className={styles.actions}>
            {s.vrAvailable && (
              <button
                className={styles.gold}
                disabled={s.vrPending}
                onClick={() => void s.requestVR?.()}
              >
                {s.vrPending ? 'Opening VR…' : 'Enter VR'}
                <Icon icon={GameController01Icon} />
              </button>
            )}
            {s.vrError && <small role="alert">{s.vrError}</small>}
            {action(s.ready ? 'Play' : 'Loading…', () => s.play(), true, !s.ready)}
            <div>
              <button onClick={() => s.open('gear')}>
                <Icon icon={ToolsIcon} />
                Workshop
              </button>
              <button onClick={() => s.open('book')}>
                <Icon icon={GemIcon} />
                Minerals
              </button>
            </div>
          </div>
        </div>
        {shortcuts}
        <button className={styles.depth} aria-label="Saved games" onClick={() => s.open('saves')}>
          <Icon icon={Backpack01Icon} />
          {s.slots[s.slot]} · Lv {rank(save)}
          <Icon icon={Exchange01Icon} size={18} />
        </button>
      </div>
    );
  return (
    <div className={styles.scrim} key={p}>
      <section
        className={styles.panel}
        data-screen={p}
        data-mine-panel
        role="dialog"
        aria-modal="true"
        aria-label={labels[p]}
      >
        <header>
          {!['paused', 'caught', 'clear', 'payday'].includes(p) && (
            <button aria-label="Back" className={styles.back} onClick={() => s.back()}>
              <Icon icon={ArrowLeft01Icon} size={24} />
            </button>
          )}
          <h2>{labels[p]}</h2>
          {(p === 'gear' || p === 'mirror') && (
            <b className={styles.cash}>
              <Icon icon={Coins01Icon} />
              {save.cash} cr
            </b>
          )}
          {p === 'book' && (
            <b>
              {save.book.length} of {levels.length * 3}
            </b>
          )}
          {p === 'paused' && shortcuts}
          {p === 'lift' && <b>Level {rank(save)}</b>}
        </header>
        {p === 'lift' && (
          <>
            <Choices items={['Original mines', 'New mines']} active={bank} choose={setBank} />
            <div className={styles.mines}>
              {levels.map((l, i) => {
                if (Math.floor(i / 5) !== bank) return null;
                const locked = rank(save) < access[i];
                return (
                  <button data-destination key={l.name} disabled={locked} onClick={() => s.launch(i)}>
                    <SceneArt index={i} />
                    <span>
                      {l.name}
                      {save.best[i] > 0 && <small>Best {timeString(save.best[i] / 1000)}</small>}
                    </span>
                    {locked ? (
                      <small>
                        <Icon icon={LockIcon} size={16} /> Level {access[i]}
                      </small>
                    ) : (
                      <>
                        <div className={styles.gems} aria-label={l.ores.join(', ')}>
                          {l.colors.map((colour, j) => (
                            <Mineral key={colour} index={j} colour={colour} />
                          ))}
                        </div>
                        <Icon icon={ArrowRight01Icon} />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            <button className={styles.drop} onClick={() => setBank(Math.floor(today.mine / 5))}>
              <span>
                {save.lastDrop === today.day ? 'Drop collected' : 'Daily drop · ' + today.reward + ' cr'}{' '}
                · {levels[today.mine].name} / {today.room}
                <small>
                  Tomorrow · {levels[tomorrow.mine].name} / {tomorrow.room}
                </small>
              </span>
              <Icon icon={GemIcon} />
            </button>
          </>
        )}
        {(p === 'gear' || p === 'mirror') && <Workshop s={s} />} {p === 'saves' && <Saves s={s} />}
        {p === 'book' && <Collection s={s} />}
        {p === 'map' && <MineMap s={s} />}
        {p === 'settings' && <Settings s={s} />}
        {p === 'help' && <Guide s={s} />}
        {p === 'paused' && (
          <>
            <div className={styles.location}>
              <SceneArt index={g.i} />
              <span>
                {g.lesson ? 'First shift' : levels[g.i].name}
                <Level save={save} />
              </span>
            </div>
            {s.vrAvailable && !g.lesson && (
              <button onClick={() => void s.requestVR?.()}>Enter VR</button>
            )}
            {s.vrError && <p>{s.vrError}</p>}
            <div className={styles.pauseMenu}>
              {action('Resume', () => s.open('play'), true)}
              {g.lesson ? (
                <button onClick={() => s.skipLesson()}>Skip tutorial</button>
              ) : (
                <>
                  {g.phase === 'dig' && (
                    <>
                      <button onClick={() => s.open('map')}>
                        <Icon icon={MapsIcon} />
                        Mine map
                      </button>
                      <button onClick={() => s.open('gear')}>
                        <Icon icon={ToolsIcon} />
                        Workshop
                      </button>
                      <button onClick={() => s.open('book')}>
                        <Icon icon={GemIcon} />
                        Minerals
                      </button>
                    </>
                  )}
                  <button onClick={() => s.open(value(g) ? 'leave' : 'lift')}>
                    <Icon icon={ArrowLeft01Icon} />
                    Change mine
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {p === 'payday' && (
          <>
            <div className={styles.receipt}>
              <strong>
                {g.lesson?.practice ? 'Practice sale · ' : '+'}
                {g.banked} credits
              </strong>
              {!g.lesson?.practice && <b>+{g.earned} XP</b>}
              <p>Copper 12 · Iron 23 · Order bonus 30</p>
            </div>
            <p>
              {g.lesson?.practice
                ? 'Your balance is unchanged.'
                : 'You earned enough for an upgrade. Spend your credits in the workshop.'}
            </p>
            {action('Choose a mine', () => s.open('lift'), true)}
            {action('Workshop', () => s.open('gear'))}
          </>
        )}
        {p === 'leave' && (
          <>
            <p>Your unsold haul is worth {quote(g)} credits.</p>
            {action('Keep playing', () => s.open('play'), true)}
            {action('Leave without selling', () => s.open('lift'))}
          </>
        )}
        {p === 'caught' && (
          <>
            <p>Your ore is safe.</p>
            {action('Retry escape', () => s.resume(), true)}
            {action('Return to lift', () => s.open('lift'))}
          </>
        )}
        {p === 'clear' && (
          <>
            <p>
              {s.label} · {timeString(g.clock)} {g.record ? ' · Personal best' : ''}
            </p>
            <div className={styles.receipt}>
              <strong>+{g.banked} credits</strong> <b>+{g.earned} XP</b>
              <p>
                {g.bag.length} ore · {g.cores} cores · Rush +{rushBonus(g)}{' '}
                {g.contract ? ' · Order +' + premium(g) : ''}
              </p>
            </div>
            {levels[g.i + 1] && rank(save) >= access[g.i + 1]
              ? action('Next depth', () => s.launch(g.i + 1), true)
              : action('Change mine', () => s.open('lift'), true)}
            {action('Workshop', () => s.open('gear'))}
            {action('Main menu', () => s.open('title'))}
          </>
        )}
      </section>
    </div>
  );
}
function Fallback() {
  return (
    <div className={styles.fallback}>
      <h1>Untitled Mine Game</h1>
      <p>The mine needs WebGL 2 and hardware acceleration. Check your browser settings and reload.</p>
      <Link href="/?view=games">Back to Games</Link>
    </div>
  );
}
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}
export default function Mine() {
  const [, refresh] = useReducer((x) => x + 1, 0);
  const [s] = useState(() => new Session(refresh)),
    el = useRef<HTMLDivElement>(null);
  useEffect(() => s.attach(el.current!), [s]);
  useLayoutEffect(() => {
    const panel = el.current?.querySelector<HTMLElement>('[data-mine-panel]');
    if (s.panel === 'play') {
      s.restoreFocus = '';
      el.current?.focus({ preventScroll: true });
    }
    if (!panel) return;
    const buttons = Array.from(panel.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const restored =
      s.restoreFocus &&
      buttons.find(
        (button) => (button.getAttribute('aria-label') || button.textContent) === s.restoreFocus,
      );
    s.restoreFocus = '';
    const target =
      restored ||
      buttons.find((b) => b.hasAttribute('data-destination')) ||
      buttons.find((button) => button.classList.contains(styles.gold)) ||
      buttons.find((button) => !button.classList.contains(styles.back)) ||
      buttons[0];
    if (s.panel !== 'title' || restored) target?.focus({ preventScroll: true });
  }, [s.panel, s]);
  const a = s.stats;
  return (
    <div className={styles.game} data-reduced={s.reduced} data-device={s.device} tabIndex={-1} ref={el}>
      <Boundary>
        <Canvas
          shadows="percentage"
          dpr={1}
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
          }}
          camera={{ near: 0.06, far: 95, fov: 52 }}
          fallback={<Fallback />}
        >
          <Suspense fallback={null}>
            <World s={s} />
          </Suspense>
        </Canvas>
        <div className={styles.vignette} />
        <Overlay s={s} />
        {s.controller && s.save.volume > 0 && s.audio.ctx?.state === 'suspended' && (
          <div className={styles.warning}>Tap or press a key for sound</div>
        )}
        {!s.persistent && (
          <div className={styles.warning}>Storage unavailable · progress lasts this session</div>
        )}
        {s.save.stats && (
          <output
            className={styles.stats}
            data-swing={s.g.swing}
            data-roll={s.g.roll}
            data-patrol={s.g.walkers
              .map((w) => [w.x, w.z, Number(w.hunting), w.lost].join(','))
              .join('|')}
            data-position={[s.g.x, s.g.y, s.g.z, s.g.yaw, s.g.enemy].join(',')}
          >
            {a.fps} FPS · p95 {a.p95} ms · {a.calls} calls · {a.triangles} tris · {a.width}×{a.height}
          </output>
        )}
      </Boundary>
    </div>
  );
}
