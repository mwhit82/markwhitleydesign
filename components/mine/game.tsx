'use client';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as T from 'three';
import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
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
  SkiIcon,
} from '@hugeicons/core-free-icons';
import {
  levels,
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
import { createScene } from './scene';
import { Session, type Panel } from './session';
import styles from './mine.module.css';

function World({ s }: { s: Session }) {
  const { scene } = useLoader(GLTFLoader, '/mine/slime.glb');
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
    s.ready = true;
    s.refresh();
    return () => {
      parent.remove(next.root);
      next.dispose();
      world.current = null;
    };
  }, [scene, g, s, menu]);
  useFrame(({ camera, gl, size, setDpr, viewport }, delta) => {
    if (document.hidden || !world.current) return;
    const d = Math.min(0.08, delta);
    s.frame(d);
    if (g !== s.g) return;
    const portable = matchMedia('(pointer: coarse)').matches;
    const low =
      (portable && s.save.quality === 'Auto') ||
      s.save.quality === 'Performance' ||
      (s.save.quality === 'Auto' && s.low);
    const factor = s.save.quality === 'Performance' ? 0.75 : s.save.quality === 'High' ? 1.32 : s.scale;
    const ratio = Math.min(
      devicePixelRatio,
      Math.max(0.5, Math.min(portable && low ? 1.2 : 1.5, 1920 / size.width) * factor),
    );
    if (Math.abs(viewport.dpr - ratio) > 0.01) setDpr(ratio);
    gl.shadowMap.enabled = !low;
    world.current.animate(
      camera as T.PerspectiveCamera,
      s.panel === 'play' || menu ? d : 0,
      { ...s.save, reduced: s.reduced },
      low,
    );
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
        args={[[0x293444, 0x113651, 0x521b25, 0x103531, 0x242143][g.i], menu ? 0.066 : 0.043]}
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
          ...g.refuges.reduce((a, b) => (dist(g, a) < dist(g, b) ? a : b), { x: 0, z: 0 }),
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
  const mine = touch ? 'Hold Mine' : k ? 'Hold RT' : 'Hold click or F';
  let prompt = '';
  if (g.phase === 'caught') return null;
  const shop = inShop(g),
    trade = counter(g),
    magic = g.tool > 1,
    shortcut = touch ? 'Tap Shop' : k ? 'Y' : 'R';
  if (shop)
    prompt = trade
      ? value(g)
        ? (touch ? 'Tap Sell' : k ? 'X' : 'E') + '  /  Sell for ' + quote(g) + ' credits'
        : (touch ? 'Tap Gear' : k ? 'X' : 'E') +
          ' / Workshop   ·   ' +
          (touch ? 'Return' : k ? 'Y' : 'R') +
          ' / Mine'
      : 'Walk up to the counter';
  else if (w && magic && !g.hunter) prompt = 'Wardens resist magic · Glide away';
  else if (g.hunter > 0)
    prompt = g.ice > 0 ? 'Use the echo bell for bonus credits' : l.foe + ' · Use frost or echo!';
  else if (!chase && magic && (tile || j >= 0)) prompt = 'Switch to pickaxe or drill';
  else if (!chase && tile && j < 0)
    prompt =
      mine + ' / ' + (l.ores[tile.kind] || 'Shale') + '  ' + (tile.full - tile.hp) + ' / ' + tile.full;
  else if (!chase && j >= 0)
    prompt =
      mine +
      '   /   ' +
      l.ores[g.nodes[j].kind] +
      '   ' +
      (g.nodes[j].full - g.nodes[j].hp) +
      ' / ' +
      g.nodes[j].full;
  else if (!chase && room)
    prompt = room.found
      ? room.exit
        ? 'Teal arrows lead to the bypass'
        : 'Follow your tunnel back'
      : 'Move forward while mining';
  else if (!chase && fork) prompt = fork.name + '  /  Follow the yellow arrows';
  else if (alarm) prompt = (touch ? 'Tap Alarm' : k ? 'X' : 'E') + '   /   Wake ' + l.foe + ' and run';
  else if (gap && Math.abs(g.x - centre(g.i, g.z)) < 4)
    prompt = touch ? 'Jump the gap' : (k ? 'A' : 'Space') + '   /   Jump';
  else if (gate && !g.slide && Math.abs(g.x - centre(g.i, gate)) < 5)
    prompt = 'Keep moving to roll under';
  else if (!chase && Math.abs(vault(g.i) - g.z) < 7 && g.nodes.at(-1)?.hp && !g.bag.includes(2))
    prompt = 'Rare signal   /   Check the ' + (side(g.i) === 1 ? 'right' : 'left') + ' wall';
  else if (!chase && g.bag.length > 0 && g.time < 22)
    prompt = shortcut + '  /  Sell your haul at any time';
  else if (!w && g.time < 7)
    prompt = touch
      ? 'Stick to move  /  Swipe to look'
      : k
        ? 'Left stick to move   /   Right stick to look'
        : 'WASD to move   /   Drag or L to look   /   Shift to glide';
  else if (g.alert > 0) prompt = 'Something heard you…';

  const safe = !chase && sheltered(g);
  const heat = chase ? Math.max(0, 1 - (g.enemy - g.z) / 22) : 0;
  return (
    <div className={styles.hud}>
      <div className={styles.info}>
        <small>
          {shop ? 'Ore exchange' : l.name} · {s.save.cash} cr
        </small>
        <strong>
          {chase
            ? 'Escape ' + timeString(g.clock)
            : `Pack ${g.bag.length}/${capacity(g, s.save)} · ${quote(g)} cr`}
        </strong>
        <span>
          <b className={styles.rank}>Lv {rank(s.save)}</b> ·{' '}
          {shop
            ? 'Sales ' + s.save.sales
            : ready(g)
              ? 'Optional rush ready'
              : 'Cores ' + g.cores + '/' + coreQuota(g.i)}
        </span>
      </div>
      {w && (
        <div className={styles.danger} role="status">
          <b>Warden · {Math.ceil(dist(g, w))} m</b>
          {w.lost > 0
            ? 'Stay hidden'
            : w.notice > 0
              ? 'Spotted! Glide away'
              : 'Hide or follow the arrow'}
        </div>
      )}
      {safe && <div className={styles.safe}>Safe zone</div>}
      {!chase && !room && (
        <div className={styles.order}>
          <small>{g.bag.includes(g.order) ? 'Order filled' : 'Shop order'}</small>
          {l.ores[g.order]} · +{premium(g)} cr
        </div>
      )}
      {room && !chase && (
        <div className={styles.survey}>
          <small>{room.name}</small>
          <svg
            viewBox={room.dir > 0 ? '-1 -6 36 12' : '-35 -6 36 12'}
            role="img"
            aria-label="Tunnel survey. Yellow dot is you. White diamond marks the core."
          >
            <rect x={room.dir > 0 ? 0 : -34} y="-4.4" width="34" height="8.8" fill="#536174" />
            <path stroke="#ffda40" strokeDasharray="1 1" d="M0 -6 V6" />
            {g.tiles.map((n, k) =>
              n.hp && g.rooms[n.index] === room ? (
                <rect
                  key={k}
                  x={n.x - room.origin - 1.28}
                  y={room.z - n.z - 1.28}
                  width="2.56"
                  height="2.56"
                  fill={l.colors[n.kind] || '#222530'}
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
      <div className={styles.target} data-refuge={!!w}>
        <i style={{ transform: 'rotate(' + angle + 'rad)' }} />
        {target.label} &nbsp; {Math.round(dist(g, target))}m
      </div>
      <button className={styles.pause} aria-label="Pause" onClick={() => s.open('paused')}>
        <Icon icon={PauseIcon} />
      </button>
      {chase && (
        <div className={styles.heat}>
          {l.foe} &nbsp; {Math.max(0, Math.round(g.enemy - g.z))}m behind
          <div style={{ width: heat * 100 + '%' }} />
        </div>
      )}
      <i className={styles.reticle} data-ready={j >= 0 || !!tile || trade} />
      {!touch && (
        <div className={styles.belt}>
          {gear.map((item, i) => (
            <span key={item} data-active={i === g.tool}>
              {k ? '' : i + 1 + ' '}
              {item}
              {i === g.tool && magic && g.cool > 0 && !(g.ice && g.hunter && i === 3)
                ? ' ' + g.cool.toFixed(1)
                : ''}
            </span>
          ))}
          <b>{k ? 'RB' : 'Q'} · Switch</b>
          {!chase && (
            <b>
              {k ? 'Y' : 'R'} · {shop ? 'Mine' : 'Shop'}
            </b>
          )}
        </div>
      )}
      {touch && (
        <div className={styles.pad}>
          <div className={styles.stick} data-control="stick" role="group" aria-label="Movement stick">
            <i
              style={{
                transform: 'translate(' + s.touch.right * 78 + '%, ' + -s.touch.forward * 78 + '%)',
              }}
            />
          </div>
          <button data-control="ride" aria-pressed={s.touch.slide}>
            <Icon icon={SkiIcon} />
            Glide
          </button>
          <button data-control="jump">
            <Icon icon={ArrowUpDoubleIcon} size={24} />
            Jump
          </button>
          {!chase && <button data-control="market">{shop ? 'Return' : 'Shop'}</button>}
          <button data-control="tool">
            {gear[g.tool]}
            <small>Switch</small>
          </button>
          {(!chase || magic) && (
            <button
              data-control={alarm || trade ? 'alarm' : 'mine'}
              data-ready={trade || alarm || j >= 0 || !!tile}
            >
              <Icon icon={alarm ? AlarmClockIcon : GemIcon} />
              {trade ? (value(g) ? 'Sell' : 'Gear') : alarm ? 'Alarm' : magic ? 'Cast' : 'Mine'}
            </button>
          )}
        </div>
      )}
      <div className={styles.prompt}>
        {shop && g.bag.length > 0 && (
          <strong>
            {l.ores
              .map((name, i) => [name, g.bag.filter((n) => n === i).length])
              .filter(([, n]) => n)
              .map(([name, n]) => name + ' × ' + n)
              .join(' · ')}
          </strong>
        )}
        {g.ttl > 0 && <strong>{g.msg}</strong>}
        {shop && g.receipt > 0 && (
          <span>
            +{g.earned} XP {g.levelUp ? ' · Level ' + rank(s.save) + ' reached!' : ''}
          </span>
        )}
        {prompt && <span>{prompt}</span>}
      </div>
    </div>
  );
}
const labels: Partial<Record<Panel, string>> = {
  lift: 'Choose depth',
  gear: 'Workshop',
  book: 'Mineral book',
  help: 'How to play',
  paused: 'Paused',
  settings: 'Settings',
  caught: 'Caught!',
  clear: 'Haul secured',
};
function Overlay({ s }: { s: Session }) {
  const p = s.panel,
    save = s.save,
    g = s.g;
  const btn = (text: string, go: () => void, accent = false, disabled = false) => (
    <button disabled={disabled} className={accent ? styles.gold : ''} onClick={go}>
      {text}
      <Icon icon={ArrowRight01Icon} />
    </button>
  );
  const settings = (
    <>
      <button onClick={() => s.open('help')}>
        <Icon icon={GameController01Icon} />
        Controls
      </button>
      <button onClick={() => s.open('settings')}>
        <Icon icon={Settings02Icon} />
        Settings
      </button>
    </>
  );
  const toggle = (key: 'reduced' | 'gentle' | 'stats', text: string) => (
    <button
      aria-pressed={save[key]}
      onClick={() => {
        save[key] = !save[key];
        s.persist();
      }}
    >
      {text}
      <b>{save[key] || (key === 'reduced' && s.reduced) ? 'On' : 'Off'}</b>
    </button>
  );
  if (p === 'play') return <HUD s={s} />;
  if (p === 'title')
    return (
      <div className={styles.title} data-mine-panel>
        <Link href="/?view=games" className={styles.exit}>
          <Icon icon={ArrowLeft01Icon} /> Games
        </Link>
        <div className={styles.brand}>
          <h1>
            <span>Untitled</span>
            <span>Mine</span>
            <span>Game</span>
          </h1>
          <div className={styles.actions}>
            {btn(
              s.ready ? 'Play' : 'Loading…',
              () => {
                s.audio.open();
                s.open('lift');
              },
              true,
              !s.ready,
            )}
            <div>
              {btn('Workshop', () => s.open('gear'))}
              {btn('Minerals', () => s.open('book'))}
            </div>
          </div>
        </div>
        <div className={styles.tools}>{settings}</div>
        <div className={styles.depth}>
          Level {rank(save)} &nbsp; / &nbsp; {save.xp % 100} of 100 XP
        </div>
      </div>
    );
  return (
    <div className={styles.scrim}>
      <section className={styles.panel} data-mine-panel aria-label={labels[p]}>
        <div className={styles.rankHeader}>
          <small>
            Level {rank(save)} · {save.xp % 100}/100 XP
          </small>
          <small>{save.cash} credits</small>
          <progress aria-label="XP to next level" max={100} value={save.xp % 100} />
        </div>
        <h2>{labels[p]}</h2>
        {p === 'lift' && (
          <>
            {levels.map((l, i) => (
              <button key={l.name} disabled={rank(save) < access[i]} onClick={() => s.launch(i)}>
                <b style={{ color: l.tint }}>0{i + 1}</b>
                <span>
                  {l.name}
                  <small>
                    {rank(save) < access[i] ? 'Unlock at level ' + access[i] : l.ores.join(' · ')}
                    {save.best[i] ? ' · Best ' + timeString(save.best[i] / 1000) : ''}
                  </small>
                </span>
                {rank(save) < access[i] ? <b>Lv {access[i]}</b> : <Icon icon={ArrowRight01Icon} />}
              </button>
            ))}
            <p>
              Sell ore to earn XP. Every new mine unlocks a skin. From your second mine on, each
              discovery adds an upgrade tier.
            </p>
            <p>
              Contains jump scares.{' '}
              <button className={styles.inline} onClick={() => s.open('settings')}>
                Adjust intensity
              </button>
            </p>
          </>
        )}
        {p === 'gear' && (
          <>
            {upgrades.map((u, i) => (
              <button
                key={u}
                disabled={save.mods[i] >= limit(save) || save.cash < cost(save.mods[i])}
                onClick={() => {
                  buy(save, i);
                  s.persist();
                }}
              >
                <span>
                  {u} · {save.mods[i]}/{limit(save)}
                  <small>{['Strike faster', 'Carry an extra deposit', 'Slide faster'][i]}</small>
                </span>
                <b>{save.mods[i] === limit(save) ? 'Max' : cost(save.mods[i]) + ' cr'}</b>
              </button>
            ))}
            <p>
              {save.visited.length} of {levels.length} mines visited · {limit(save)} upgrade tiers.{' '}
              {save.visited.length < levels.length
                ? 'Visit different mines to unlock more.'
                : 'All tiers unlocked.'}
            </p>
            <small>Cosmetics · {looks[save.skin].name}</small>
            <div className={styles.looks}>
              {looks.map((look, i) => {
                const locked = i !== 0 && !save.visited.includes(look.mine);
                return (
                  <button
                    key={look.name}
                    disabled={locked}
                    aria-pressed={save.skin === i}
                    onClick={() => {
                      if (wear(save, i)) s.persist();
                    }}
                  >
                    <i style={{ backgroundColor: look.color }} />
                    <span>
                      {look.name}
                      <small>
                        {locked
                          ? 'Visit ' + levels[look.mine].name
                          : save.skin === i
                            ? 'Equipped'
                            : 'Equip'}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {p === 'book' && (
          <>
            {levels.map((l, i) => (
              <div key={l.name} className={styles.book}>
                <small>
                  {l.name} · {sites[i].filter((r) => save.charted.includes(r.name)).length}/
                  {sites[i].length} galleries
                </small>
                {l.ores.map((o, j) => (
                  <span key={o} style={{ color: save.book.includes(o) ? l.colors[j] : '#aaacb0' }}>
                    {save.book.includes(o) ? o : '???'}
                  </span>
                ))}
              </div>
            ))}
            <p>
              {save.book.length} of {levels.length * 3} recovered. Look for hidden chambers near the
              alarm.
            </p>
          </>
        )}
        {p === 'settings' && (
          <>
            {toggle('gentle', 'Gentle scares')}
            {toggle('reduced', 'Reduced motion')}
            {(['volume', 'music'] as const).map((key) => (
              <label key={key}>
                {key === 'volume' ? 'Master' : 'Music'}
                <input
                  name={key}
                  aria-label={key === 'volume' ? 'Master volume' : 'Music volume'}
                  type="range"
                  min={0}
                  max={100}
                  value={save[key]}
                  onChange={(e) => {
                    save[key] = Number(e.target.value);
                    s.persist();
                  }}
                />
                <b>{save[key]}%</b>
              </label>
            ))}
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
            </button>
            {toggle('stats', 'Performance display')}
            <p>
              Gentle scares soften the sound and remove close-up lunges. System reduced motion also
              applies.
            </p>
          </>
        )}
        {p === 'help' && (
          <>
            {[
              ['Move', 'WASD', 'Left stick'],
              ['Look', 'Drag / arrows / L', 'Right stick'],
              ['Glide', 'Hold Shift', 'LB / B'],
              ['Jump / rebound', 'Space', 'A'],
              ['Mine / cast', 'Hold click or F', 'RT'],
              ['Switch tool', '1–4 or Q', 'RB'],
              ['Shop / mine', 'R', 'Y'],
              ['Sell / alarm', 'E', 'X'],
              ['Pause', 'Esc', 'Start'],
            ].map((r) => (
              <div className={styles.row} key={r[0]}>
                {r.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            ))}
            <p>
              Swipe to look. Tap Glide to slide and Switch to cycle tools. Use the pickaxe on crystals
              and the drill on walls. Freeze a floating monster and ring the echo bell for credits.
              Walking Wardens resist both tools. Break sight, glide away or reach a mint safe zone. Tap
              Shop and Sell to bank your haul.
            </p>
          </>
        )}
        {p === 'paused' && (
          <>
            {btn('Resume', () => s.open('play'), true)}
            {settings}
            {g.phase === 'dig' && g.cores < g.rooms.length && (
              <>
                <small>Choose a gallery · Pin to compass</small>
                <div className={styles.gallery}>
                  {g.rooms.map((r) => (
                    <button
                      key={r.name}
                      disabled={r.found}
                      aria-pressed={g.waypoint === r.name}
                      onClick={() => {
                        g.waypoint = g.waypoint === r.name ? '' : r.name;
                        s.open('play');
                      }}
                    >
                      <span>
                        {r.name}
                        <small>
                          {r.found
                            ? 'Core secured'
                            : g.waypoint === r.name
                              ? 'Unpin'
                              : save.charted.includes(r.name)
                                ? 'Charted'
                                : 'Uncharted'}
                        </small>
                      </span>
                      <b>
                        {r.dir > 0 ? '→' : '←'} {r.z}m
                      </b>
                    </button>
                  ))}
                </div>
              </>
            )}
            {g.phase === 'dig' && (
              <>
                <p>
                  Optional rush · Collect {levels[g.i].need} ore and {coreQuota(g.i)} cores, then ring
                  the alarm and race back to the lift.
                </p>
                {btn('Workshop', () => s.open('gear'))}
              </>
            )}
            {btn(value(g) ? 'Abandon haul' : 'Choose depth', () => s.open('lift'))}
          </>
        )}
        {p === 'caught' && (
          <>
            <p>
              {levels[g.i].foe} caught up. Your ore is safe. Slide downhill and jump before the gaps.
            </p>
            {btn('Retry escape', () => s.resume(), true)}
            {btn('Return to lift', () => s.open('lift'))}
          </>
        )}
        {p === 'clear' && (
          <>
            <p>
              {s.label} &nbsp; / &nbsp; {timeString(g.clock)} {g.record ? ' · Personal best' : ''}
            </p>
            <p>
              {g.bag.length} ore · {g.cores} cores · +{g.banked} credits · +{g.earned} XP
              <br />
              {Array.from(new Set(g.bag.map((k) => levels[g.i].ores[k]))).join(' · ')}
            </p>
            {btn(
              !levels[g.i + 1] || rank(save) < access[g.i + 1] ? 'Choose depth' : 'Next depth',
              () =>
                !levels[g.i + 1] || rank(save) < access[g.i + 1] ? s.open('lift') : s.launch(g.i + 1),
              true,
            )}
            {btn('Workshop', () => s.open('gear'))}
            {btn('Main menu', () => s.open('title'))}
          </>
        )}
        {!['caught', 'clear', 'paused'].includes(p) && btn('Back', () => s.back())}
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
  useEffect(() => {
    if (s.panel === 'play') el.current?.focus();
    else if (s.panel !== 'title')
      el.current
        ?.querySelector<HTMLButtonElement>('[data-mine-panel] button:enabled')
        ?.focus({ preventScroll: true });
  }, [s.panel]);
  const a = s.stats;
  return (
    <div className={styles.game} data-device={s.device} tabIndex={-1} ref={el}>
      <Boundary>
        <Canvas
          shadows="percentage"
          dpr={1}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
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
