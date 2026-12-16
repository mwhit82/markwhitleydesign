'use client';
import Image from 'next/image';
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Storybook, Portrait } from './storybook';
import { MapActions, type MapTarget } from './map-actions';
import { MagicPanel } from './magic-panel';
import { decor, trainAt, trials, regions } from './wonders';
import { HolidayPanel } from './holiday-panel';
import { isVenue, elfName, familyName, venues, nights, type Difficulty } from './festival';
import { Metric, Tool, Tally, SymbolIcon } from './village-controls';
import World from './world';
import { ChristmasAudio } from './audio';
import { BuildingPurpose, CrewControls, SupplyGuide, ThreatBrief } from './village-panels';
import type { TipId } from './campaign';
import BuildCatalog from './build-catalog';
import { GameIcon } from './icons';
import * as sim from './simulation';
import type { Game, Kind, Point, TroopKind, Order } from './simulation';
import styles from './game.module.css';
const price = (s: sim.Stock) =>
  Object.entries(s)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${k}`)
    .join(' · ');
type Panel =
  | 'magic'
  | 'holiday'
  | 'build'
  | 'kingdom'
  | 'army'
  | 'help'
  | 'pause'
  | 'night'
  | 'new'
  | 'powers'
  | 'resource'
  | null;
class WorldBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className={styles.failure}>
        <h2>Santa’s Village could not open</h2>
        <p>Refresh this page or try a browser with WebGL enabled. Your last save is preserved.</p>
        <Link href="/?view=games">Return to the playground</Link>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function GameView() {
  const [difficulty, setDifficulty] = useState<Difficulty>('Adventurer');
  const [paintHint, setPaintHint] = useState('');
  const [brush, setBrush] = useState<number | null>(null);
  const [following, follow] = useState<number | null>(null),
    [cinema, setCinema] = useState(false);
  const state = useRef<Game>(sim.newGame());
  const [g, setG] = useState(state.current);
  const [reward, setReward] = useState<sim.VisitReward | null>(null);
  useEffect(() => {
    if (!reward) return;
    const id = setTimeout(() => setReward(null), 3400);
    return () => clearTimeout(id);
  }, [reward]);
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState<Game | null>(null);
  const returnFocus = useRef<Element | null>(null);
  const parentPanel = useRef<Panel>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [moreOrders, setMoreOrders] = useState(false);
  const builder = useRef<number | undefined>(undefined);
  const [quick, setQuick] = useState<MapTarget | null>(null);
  const buildSite = useRef<Point | null>(null);
  const [category, setCategory] = useState('Market');
  const [paused, setPaused] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [power, setPower] = useState<'cheer' | 'blessing' | null>(null);
  const [deposit, setDeposit] = useState<number | null>(null);
  const [ambienceVolume, setAmbienceVolume] = useState(0.5);
  const [build, setBuild] = useState<Kind | null>(null);
  const [preview, setPreview] = useState<Point | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const [rotation, setRotation] = useState(0);
  const [selectedBuilding, setSelectedBuilding] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [order, setOrder] = useState<Order['type'] | null>(null);
  const [rally, setRally] = useState<number | null>(null);
  const [fps, setFps] = useState(0);
  const [focus, setFocus] = useState(0);
  const [cameraTarget, setCameraTarget] = useState<Point>({ x: 0, z: 0 });
  const [reduced, setReduced] = useState(false);
  const [muted, setMuted] = useState(true);
  const [musicVolume, setMusicVolume] = useState(0.45);
  const [sfxVolume, setSfxVolume] = useState(0.65);
  const [prefsReady, setPrefsReady] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [note, setNote] = useState('Progress saves on this device.');
  const [portrait, setPortrait] = useState(false);
  const [hidden, setHidden] = useState(false);
  const listener = useRef<Point & { zoom?: number }>({ x: 0, z: 0 });
  const audio = useRef<ChristmasAudio | null>(null),
    modal = useRef<HTMLElement>(null);
  const refresh = useCallback(() => setG({ ...state.current }), []);
  const persist = useCallback(() => {
    try {
      const raw = sim.saveGame(state.current);
      localStorage.setItem(sim.SAVE_KEY, raw);
      setSaved(sim.loadGame(raw));
      setNote('Progress saved on this device.');
    } catch {
      setNote('Saving is unavailable. Keep this tab open to retain your campaign.');
    }
  }, []);
  useEffect(() => {
    audio.current = new ChristmasAudio();
    try {
      const raw =
        localStorage.getItem(sim.SAVE_KEY) ??
        localStorage.getItem(sim.PREVIOUS_SAVE_KEY) ??
        localStorage.getItem(sim.LEGACY_SAVE_KEY);
      if (raw) {
        const s = sim.loadGame(raw);
        setSaved(s);
        if (!s) setNote('The saved campaign could not be read. Your older save has been left untouched.');
      }
      setMuted(localStorage.getItem('hallowseve26-muted') === 'true');
      const levels = JSON.parse(localStorage.getItem('hallowseve26-volume') ?? '{}');
      if (Number.isFinite(levels.music)) setMusicVolume(Math.max(0, Math.min(1, levels.music)));
      if (Number.isFinite(levels.ambience)) setAmbienceVolume(Math.max(0, Math.min(1, levels.ambience)));
      if (Number.isFinite(levels.sfx)) setSfxVolume(Math.max(0, Math.min(1, levels.sfx)));
    } catch {
      setNote('Device saving is unavailable.');
    }
    setPrefsReady(true);
    const media = matchMedia('(orientation: portrait) and (max-width: 900px)');
    const change = () => setPortrait(media.matches);
    change();
    media.addEventListener('change', change);
    setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches);
    return () => {
      media.removeEventListener('change', change);
      audio.current?.close();
    };
  }, []);
  useEffect(() => {
    if (!prefsReady) return;
    audio.current?.settings(muted, musicVolume, sfxVolume, ambienceVolume);
    try {
      localStorage.setItem('hallowseve26-muted', String(muted));
      localStorage.setItem(
        'hallowseve26-volume',
        JSON.stringify({ music: musicVolume, sfx: sfxVolume, ambience: ambienceVolume }),
      );
    } catch {}
  }, [muted, musicVolume, sfxVolume, ambienceVolume, prefsReady]);
  useEffect(() => {
    setSelected((ids) => {
      const live = ids.filter(
        (id) => id === 0 || g.elves.some((e) => e.id === id) || g.troops.some((t) => t.id === id),
      );
      return live.length === ids.length ? ids : live;
    });
  }, [g.troops, g.elves]);
  const blocking = panel !== null || portrait || hidden;
  const drawer =
    panel === 'kingdom' ||
    panel === 'holiday' ||
    panel === 'magic' ||
    panel === 'army' ||
    panel === 'powers' ||
    panel === 'resource' ||
    panel === 'night';
  const liveView =
    (panel === 'kingdom' || panel === 'holiday') &&
    g.phase === 'day' &&
    !hidden &&
    !portrait &&
    !paused &&
    speed === 1 &&
    sim.dayRemaining(g) > 30;
  const stopped =
    g.phase === 'won' || g.phase === 'lost' || (blocking && !liveView) || paused || g.intro < 3 || power !== null;
  const mutate = (fn: (game: Game) => void) => {
    fn(state.current);
    refresh();
    persist();
  };
  useEffect(() => {
    if (!playing || stopped) return;
    let frame = 0,
      last = performance.now(),
      acc = 0,
      ui = 0,
      save = 0;
    const loop = (now: number) => {
      acc += ((now - last) / 1000) * speed;
      ui += now - last;
      save += now - last;
      last = now;
      let steps = 0;
      while (acc >= 0.05 && steps++ < 160) {
        const day = state.current.day,
          phase = state.current.phase;
        sim.tick(state.current, 0.05);
        const events = sim.drainEvents(state.current);
        for (const event of events) if (event.reward) setReward(event.reward);
        audio.current?.consume(events, listener.current);
        acc -= 0.05;
        if (day !== state.current.day || phase !== state.current.phase) {
          setQuick(null);
          setSelected((ids) => ids.filter((id) => !state.current.elves.some((e) => e.id === id)));
          setCinema(false);
          setReward(null);
          if (state.current.phase === 'day') {
            try {
              if (phase === 'night' && state.current.village.endless) {
                state.current = sim.finishChallenge(
                  state.current,
                  localStorage.getItem(sim.SAVE_KEY + '-dawn') ?? '',
                );
                setSpeed(1);
                acc = 0;
              }
              localStorage.setItem(sim.SAVE_KEY + '-dawn', sim.saveGame(state.current));
            } catch {
              setNote('Dawn checkpoint unavailable.');
            }
          }
          if (state.current.phase === 'night') {
            setSpeed((x) => Math.min(x, 4));
            acc = 0;
            persist();
            break;
          }
          persist();
        }
      }
      if (ui > 66) {
        refresh();
        ui = 0;
      }
      if (save > 15000) {
        persist();
        save = 0;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, stopped, speed, persist, refresh]);
  useEffect(() => {
    const hide = () => {
      setHidden(document.hidden);
      if (document.hidden && playing) persist();
    };
    const unload = () => {
      if (playing) persist();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', unload);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', unload);
    };
  }, [playing, persist]);
  useEffect(() => {
    audio.current?.setScene(g.phase === 'night', stopped || !playing);
    if (hidden) audio.current?.suspend();
    else audio.current?.resume();
  }, [g.phase, stopped, playing, hidden]);
  const close = useCallback(() => {
    void audio.current?.cue('close');
    setPanel(null);
    setOrder(null);
    setRally(null);
  }, []);
  const back = useCallback(() => {
    if (!parentPanel.current) return close();
    setPanel(parentPanel.current);
    parentPanel.current = null;
  }, [close]);
  useEffect(() => {
    if (!panel) {
      parentPanel.current = null;
      if (returnFocus.current instanceof HTMLElement) returnFocus.current.focus({ preventScroll: true });
      returnFocus.current = null;
      return;
    }
    const id = requestAnimationFrame(() => modal.current?.querySelector<HTMLButtonElement>('button')?.focus());
    return () => {
      cancelAnimationFrame(id);
    };
  }, [panel]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (brush !== null) setBrush(null);
        else if (quick) setQuick(null);
        else if (panel) back();
        else if (cinema) setCinema(false);
        else if (following !== null) follow(null);
        else if (power) setPower(null);
        else if (mapOpen) setMapOpen(false);
        else if (build) {
          setBuild(null);
          setHover(null);
        } else if (order || rally) {
          setOrder(null);
          setRally(null);
        } else if (selectedBuilding !== null || selected.length) {
          setSelectedBuilding(null);
          setSelected([]);
        } else if (playing) {
          persist();
          returnFocus.current = document.activeElement;
          setPanel('pause');
        }
      }
      if (
        e.code === 'Space' &&
        playing &&
        !['BUTTON', 'INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault();
        if (!panel) setPaused((p) => !p);
      }
      if (!panel && e.key.toLowerCase() === 'r' && build) setRotation((r) => (r + 1) % 4);
      if (e.key === 'Tab' && panel && modal.current) {
        const list = Array.from(
          modal.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a[href],summary,select,input:not(:disabled)',
          ),
        );
        const first = list[0],
          last = list.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [
    panel,
    build,
    order,
    rally,
    selectedBuilding,
    selected,
    playing,
    quick,
    back,
    persist,
    power,
    cinema,
    following,
    brush,
    mapOpen,
  ]);
  const selectUnits = (ids: number[]) => {
    setSelected(ids);
    if (state.current.intro === 0 && state.current.troops.some((t) => ids.includes(t.id)))
      mutate(() => sim.learn(state.current, 'welcome'));
  };
  const open = (p: Panel) => {
    if (playing && p === 'night' && state.current.phase === 'day')
      mutate(() => sim.learn(state.current, 'sunset'));
    builder.current = undefined;
    setBrush(null);
    setQuick(null);
    buildSite.current = null;
    if (!panel) returnFocus.current = document.activeElement;
    parentPanel.current = panel;
    setMapOpen(false);
    setPower(null);
    setSelectedBuilding(null);
    setSelected([]);
    setPanel(p);
    setMoreOrders(false);
    setBuild(null);
    setHover(null);
    setOrder(null);
    setRally(null);
    if (playing) persist();
  };
  const centreCamera = (p: Point) => {
    follow(null);
    setCameraTarget({ ...p });
    setFocus((n) => n + 1);
  };
  const begin = (resume: boolean, retry?: Game) => {
    setBrush(null);
    state.current =
      retry ?? (resume && saved ? sim.loadGame(sim.saveGame(saved))! : sim.newGame(261225, difficulty));
    if (!resume && !retry) {
      state.current.village.auto = true;
      try {
        localStorage.removeItem(sim.SAVE_KEY + '-dawn');
      } catch {}
    }

    setCinema(false);
    follow(null);
    setPlaying(true);
    setPanel(null);
    setBuild(null);
    setSelected([]);
    setSelectedBuilding(null);
    setOrder(null);
    setRally(null);
    setSpeed(1);
    setMapOpen(false);
    setHover(null);
    setPaused(!!(resume && state.current.migrated));
    state.current.migrated = false;
    setPower(null);
    centreCamera({ x: 0, z: 0 });
    refresh();
    persist();
    void audio.current?.start();
  };
  const tile = (p: Point, screen: { left: number; top: number }, actorId?: number, siteId?: number) => {
    setQuick(null);
    follow(null);
    if (!playing || cinema || blocking || power || ended || !sim.inKingdom(g, p.x, p.z)) return;
    setMapOpen(false);
    if (brush !== null) {
      mutate(() => {
        const error = sim.paint(state.current, { x: Math.round(p.x), z: Math.round(p.z) }, brush);
        setPaintHint(error);
        if (error) {
          void audio.current?.cue('invalid');
        } else state.current.messageTime = 0;
      });
      return;
    }
    if (build) {
      setPreview(null);
      setHover(p);
      if (sim.placementError(state.current, build, p.x, p.z)) void audio.current?.cue('invalid');
      return;
    }
    if (rally !== null) {
      const b = state.current.buildings.find((b) => b.id === rally);
      if (b && !sim.water(p.x, p.z) && !sim.buildingAt(state.current, p.x, p.z)) {
        b.rally = p;
        setRally(null);
        sim.say(state.current, 'Workshop rally point set.');
        refresh();
      }
      return;
    }
    if (order) {
      mutate(() => sim.command(state.current, selected, order, p));
      setOrder(null);
      refresh();
      return;
    }
    setSelectedBuilding(null);
    setMoreOrders(false);
    if (actorId !== undefined) {
      const guest = g.village.families.find((f) => f.id === actorId);
      if (guest) {
        setSelected([]);
        follow(guest.id);
        return;
      }
      if (night && g.elves.some((e) => e.id === actorId)) {
        setSelected([]);
        follow(actorId);
        return;
      }
      selectUnits(selected.length === 1 && selected[0] === actorId ? [] : [actorId]);
      void audio.current?.cue('select');
      return;
    }
    const hit = g.buildings.find((b) => b.id === siteId) ?? sim.buildingAt(g, p.x, p.z);
    const site = hit?.kind === 'road' ? undefined : hit;
    const deposit = !site ? g.deposits.find((d) => d.amount > 0 && sim.distance(d, p) < 1.65) : undefined;
    const shrine = !site && !deposit ? g.shrines.find((s) => sim.distance(s, p) < 1.6) : undefined;
    const camp =
      !site && !deposit && !shrine ? g.camps.find((c) => !c.cleared && sim.distance(c, p) < 2.5) : undefined;
    const point = site ? sim.approach(g, site) : { x: Math.round(p.x), z: Math.round(p.z) };
    if (!point && site) {
      setSelected([]);
      setSelectedBuilding(site.id);
      return;
    }
    if (!point || sim.water(point.x, point.z)) return;
    setQuick({ ...screen, point, site: site?.id, deposit: deposit?.id, shrine: shrine?.id, camp: camp?.id });
  };
  const previewSite = (k: Kind) => {
    setRotation(0);
    setBuild(k);
    const site = buildSite.current ?? sim.suggestedSite(state.current, k);
    setPreview(null);
    setHover(site ?? null);
    if (!buildSite.current) centreCamera(site ? { x: site.x * 0.55, z: site.z * 0.55 } : { x: 0, z: 0 });
    buildSite.current = null;
    setSelectedBuilding(null);
    setPanel(null);
    void audio.current?.cue('select');
  };
  const place = () => {
    if (build && hover && sim.place(state.current, build, hover.x, hover.z, rotation)) {
      if (build !== 'road') {
        setSelectedBuilding(state.current.buildings.at(-1)!.id);
        if (builder.current !== undefined) {
          const site = state.current.buildings.at(-1)!;
          sim.dispatchElf(state.current, builder.current, hover, { type: 'build', buildingId: site.id });
          builder.current = undefined;
        }
        if (state.current.village.auto) sim.staff(state.current);
        else sim.offerTip(state.current, 'builders');
      }
      refresh();
      if (build !== 'road' && build !== 'wall') {
        setBuild(null);
        setHover(null);
      }
      persist();
    }
  };
  const selectedB = g.buildings.find((b) => b.id === selectedBuilding);
  const keep = g.buildings.find((b) => b.kind === 'hearth')!;
  const night = g.phase === 'night';
  const ended = g.phase === 'won' || g.phase === 'lost';
  const atCapacity = sim.population(g) >= sim.capacity(g);
  const pendingHomes = g.buildings.filter((b) => b.kind === 'home' && b.progress < 1).length;
  const housingHelp =
    atCapacity &&
    !night &&
    !ended &&
    (sim.capacity(g) >= 120 ? (
      <p>Village limit reached</p>
    ) : (
      <button
        className={styles.housing}
        onClick={() => {
          setSelected([]);
          previewSite('home');
        }}
      >
        <Image unoptimized src="/hallowseve26/previews/home.svg" width={70} height={54} alt="" />
        <span>
          Build cottage
          <small>
            {pendingHomes ? pendingHomes + ' underway' : 'No free beds'} · {sim.population(g)}/{sim.capacity(g)}
          </small>
        </span>
      </button>
    ));
  const elf = g.elves.find((e) => e.id === selected[0]),
    santaSelected = selected[0] === 0;
  const selectedTroops = g.troops.filter((t) => selected.includes(t.id));
  const issue = build && hover ? sim.placementError(g, build, hover.x, hover.z) : '';
  const v = g.village,
    person = g.elves.find((e) => e.id === following) ?? v.families.find((f) => f.id === following);
  const title: Record<Exclude<Panel, null>, string> = {
    magic: 'Christmas magic',
    holiday: 'Christmas village',
    build: 'Build',
    kingdom: 'Village',
    army: 'Your toy army',
    help: 'Santa’s storybook',
    pause: 'Settings',
    night: 'Tonight’s threat',
    powers: 'Santa’s gifts',
    resource: 'Send a gathering crew',
    new: 'Start a new Christmas?',
  };
  const showTip = (id: TipId) => {
    if (id === 'welcome' || id === 'orders') {
      selectUnits(g.troops.map((t) => t.id));
      centreCamera({ x: 0, z: 0 });
      return;
    }
    if (['powers', 'wounded'].includes(id)) {
      open('powers');
      return;
    }
    if (['sunset', 'witches'].includes(id)) {
      open('night');
      return;
    }
    if (id === 'road') {
      setCategory('Town');
      open('build');
      return;
    }
    if (id === 'crews') {
      setCategory('Market');
      open('build');
      return;
    }
    if (id === 'exhausted') {
      setDeposit(g.deposits.find((d) => d.resource === 'wood' && d.amount > 0)?.id ?? 1);
      open('resource');
      return;
    }
    if (id === 'builders' || id === 'planks' || id === 'blocked') {
      const b =
        id === 'builders'
          ? g.buildings.find((b) => b.progress < 1)
          : id === 'planks'
            ? g.buildings.find((b) => b.kind === 'sawmill')
            : g.buildings.find(
                (b) => b.id === g.elves.find((e) => e.job === 'Route blocked')?.assignment?.buildingId,
              );
      if (b) {
        setSelectedBuilding(b.id);
        centreCamera(sim.centre(b));
      } else open('kingdom');
      return;
    }
    if (id === 'liberate') {
      const camp = g.camps.find((c) => !c.cleared);
      if (camp) centreCamera(camp);
      open('army');
      return;
    }
    open('kingdom');
  };
  return (
    <div
      className={styles.game}
      data-reduced={reduced}
      onPointerDownCapture={(e) => {
        if (quick && !(e.target as HTMLElement).closest('[data-quick]')) setQuick(null);
      }}
      onWheelCapture={() => setQuick(null)}
      onClickCapture={(e) => {
        const button = (e.target as HTMLElement).closest('button');
        if (button && !button.disabled) {
          void audio.current?.start().then(() => audio.current?.cue('click'));
        }
      }}
    >
      <div inert={!!panel} style={{ display: 'contents' }}>
        <div className={styles.world} onPointerLeave={() => setPreview(null)}>
          <WorldBoundary>
            <World
              title={!playing}
              onSquad={(ids) => {
                if (brush !== null) return;
                setQuick(null);
                setSelectedBuilding(null);
                selectUnits(ids);
                setOrder(null);
                setRally(null);
              }}
              follow={following === -1 ? trainAt(v.book) : person}
              g={g}
              build={build}
              hover={preview ?? hover}
              rotation={rotation}
              onHover={(p) => {
                if (!preview || preview.x !== p.x || preview.z !== p.z) setPreview(p);
              }}
              onTile={tile}
              focus={focus}
              cameraTarget={cameraTarget}
              onCameraTarget={(p) => {
                listener.current = p;
                audio.current?.environment(p);
              }}
              reduced={reduced}
              selected={selected}
              selectedBuilding={selectedBuilding}
              onPerformance={setFps}
              powerPreview={power}
              paused={stopped}
              animationSpeed={speed}
            />
          </WorldBoundary>
        </div>
        {!playing ? (
          <div className={styles.titleScreen}>
            <Link className={styles.back} href="/?view=games" aria-label="Back to games">
              <SymbolIcon name="back" />
            </Link>
            <section className={styles.titleCopy}>
              <h1>
                <Image
                  unoptimized
                  priority
                  src="/hallowseve26/logo.webp"
                  width={805}
                  height={489}
                  alt="Santa’s Village"
                />
              </h1>
              <div className={styles.titleActions}>
                <select
                  aria-label="New game difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                >
                  {['Storybook', 'Adventurer', 'Commander'].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                {saved && (
                  <button className={styles.primary} onClick={() => begin(true)}>
                    {saved.village.endless
                      ? 'Continue Christmas Kingdom'
                      : saved.migrated
                        ? 'Continue existing kingdom'
                        : `Continue · ${sim.CHAPTERS[saved.day - 1][0]}`}{' '}
                    <span>↗</span>
                  </button>
                )}
                <button
                  className={saved ? styles.secondary : styles.primary}
                  onClick={() => (saved ? open('new') : begin(false))}
                >
                  New game
                </button>
              </div>
              {note.includes('unavailable') || note.includes('could not') ? <small>{note}</small> : null}
            </section>
          </div>
        ) : cinema ? (
          <button className={styles.exitView} onClick={() => setCinema(false)}>
            Show controls
          </button>
        ) : (
          <>
            <header className={styles.ribbon}>
              <button
                className={styles.clock}
                onClick={() => open('night')}
                aria-label={'Keep ' + Math.max(0, Math.ceil((keep.hp / keep.maxHp) * 100)) + '% · Scout report'}
                title="Scout report"
              >
                <SymbolIcon name={night ? 'moon' : 'sun'} />
                <span>
                  <span>
                    {v.endless
                      ? 'Holiday ' + v.season
                      : sim.CHAPTERS[g.day - 1][0].replace(/([A-Za-z]{3})[a-z]+ /, '$1 ')}
                  </span>
                  <strong>
                    {night
                      ? g.pending.length + g.enemies.filter((e) => !e.campId).length + ' raiders'
                      : v.endless
                        ? 'Challenge'
                        : g.finalSiegeWon
                          ? 'Christmas'
                          : Math.floor(Math.ceil(sim.dayRemaining(g)) / 60) +
                            ':' +
                            String(Math.ceil(sim.dayRemaining(g)) % 60).padStart(2, '0')}
                  </strong>
                </span>
                <i style={{ width: Math.max(0, (keep.hp / keep.maxHp) * 100) + '%' }} />
              </button>
              <button
                data-full={atCapacity}
                className={styles.stores}
                onClick={() => open('holiday')}
                title="Village and visitors"
              >
                {Object.entries(g.stock).map(([k, n]) => (
                  <Tally key={k} icon={k} label={k} value={Math.floor(n)} />
                ))}
                <Tally icon="followers" label="Population" value={sim.population(g) + '/' + sim.capacity(g)} />
                <Tally icon="coin" label="Coins" value={v.coins} />
                <Tally icon="cheer" label="Spirit" value={v.spirit} />
              </button>
              <div className={styles.transport}>
                <Tool
                  icon={paused ? 'play' : 'pause'}
                  label={paused ? 'Resume' : 'Pause'}
                  onClick={() => setPaused(!paused)}
                />
                <select aria-label="Game speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                  {[0.5, 1, 2, 4, 8, 16].map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
                <Tool icon="menu" label="Pause and open settings" onClick={() => open('pause')} />
              </div>
            </header>
            {following === -1 && (
              <div className={styles.goal}>
                <button onClick={() => follow(null)}>Leave train ×</button>
              </div>
            )}
            {person && (
              <div className={styles.goal}>
                <button onClick={() => follow(null)}>
                  {'job' in person
                    ? elfName(person.id) + ' · ' + person.job
                    : familyName(person.id) +
                      ' · ' +
                      Math.floor(person.joy) +
                      '% · ' +
                      venues[person.wish][0]}{' '}
                  ×
                </button>
              </div>
            )}
            {brush === null &&
              !build &&
              !order &&
              !rally &&
              !selected.length &&
              !selectedB &&
              !power &&
              !panel && (
                <>
                  <div className={styles.west}>
                    <Tool icon="map" label="Map" aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)} />
                    <Tool
                      icon="home"
                      label={night ? 'Battle' : 'Keep'}
                      onClick={() => centreCamera(g.enemies.find((e) => !e.campId) ?? keep)}
                    />
                  </div>
                  <div className={styles.east}>
                    {v.endless && !night ? (
                      <button className={styles.magicEntry} onClick={() => open('magic')}>
                        <GameIcon name="cheer" size={22} />
                        Magic
                      </button>
                    ) : (
                      <Tool icon="letter" label="Wishes and visitors" onClick={() => open('holiday')} />
                    )}
                    <Tool icon="view" label="Hide controls" onClick={() => setCinema(true)} />
                  </div>
                </>
              )}
            {mapOpen && (
              <div className={styles.minimap}>
                <svg
                  viewBox="-35 -31 70 62"
                  role="img"
                  aria-label="Village map. Click to move the camera."
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    centreCamera({
                      x: ((e.clientX - r.left) / r.width) * 70 - 35,
                      z: ((e.clientY - r.top) / r.height) * 62 - 31,
                    });
                  }}
                >
                  {v.book.lands.map((i) => (
                    <circle key={i} cx={regions[i][1]} cy={regions[i][2]} r={6.4} fill="#629976" />
                  ))}
                  <ellipse rx="31" ry="29" fill="#557667" />
                  <path d="M 12 -28 Q 5 -5 12 8 T 10 28" fill="none" stroke="#8cbabc" strokeWidth="3" />
                  {g.buildings
                    .filter((b) => b.kind !== 'road')
                    .map((b) => (
                      <rect
                        key={b.id}
                        x={b.x - 1}
                        y={b.z - 1}
                        width={sim.sizeOf(b) + 1}
                        height={sim.sizeOf(b) + 1}
                        fill={b.kind === 'hearth' ? '#fff0b4' : '#d5d9c2'}
                      />
                    ))}
                  {g.camps.map((c) => (
                    <circle key={c.id} cx={c.x} cy={c.z} r="2" fill={c.cleared ? '#aff1c8' : '#d58b73'} />
                  ))}
                  {g.troops.map((t) => (
                    <circle key={t.id} cx={t.x} cy={t.z} r=".65" fill="#caf4df" />
                  ))}
                  {g.enemies
                    .filter((e) => !e.campId)
                    .map((e) => (
                      <circle key={e.id} cx={e.x} cy={e.z} r=".7" fill="#f17b71" />
                    ))}
                  <circle cx={g.santa.x} cy={g.santa.z} r="1.4" fill="#ffcf78" />
                </svg>
                <span>SANTA’S VILLAGE</span>
              </div>
            )}
            {!quick &&
              brush === null &&
              reward &&
              !panel &&
              !build &&
              !selectedB &&
              !night &&
              !power &&
              !ended && (
                <div role="status" className={styles.reward}>
                  <span className={styles.adviserPortrait} data-page="1" />
                  <strong>
                    {familyName(reward.family)} family<small>{sim.CATALOG[reward.venue].name}</small>
                  </strong>
                  <Tally icon="coin" label="Coins" value={'+' + reward.coins} />
                  <Tally icon="cheer" label="Spirit" value={'+' + reward.spirit} />
                </div>
              )}
            {!quick &&
              !reward &&
              g.messageTime > 3 &&
              !panel &&
              !ended &&
              !g.tip &&
              !power &&
              !cinema &&
              !selectedB &&
              !build &&
              !/assigned to|Quiet days|Halloween night|is on his way/.test(g.message) && (
                <div className={styles.toast} role="status">
                  {g.message}
                </div>
              )}
            {selectedB && !build && !panel && !power && (
              <aside className={styles.inspector}>
                <header>
                  <div>
                    <small>
                      {selectedB.progress < 1
                        ? `${Math.floor(selectedB.progress * 100)}% CONSTRUCTED`
                        : `LEVEL ${selectedB.level}`}
                    </small>
                    <h2>{sim.CATALOG[selectedB.kind].name}</h2>
                  </div>
                  <button onClick={() => setSelectedBuilding(null)} aria-label="Close building details">
                    ×
                  </button>
                </header>
                <div className={styles.inspectorBody}>
                  <small>
                    {Math.ceil(selectedB.hp)} / {selectedB.maxHp} health
                  </small>
                  <details>
                    <summary>Details</summary>
                    <p>{sim.CATALOG[selectedB.kind].description}</p>
                    <BuildingPurpose kind={selectedB.kind} />
                  </details>
                  {selectedB.progress < 1 && (
                    <p className={styles.buildTimer}>
                      {
                        ['Foundation', 'Frame', 'Walls', 'Roof', 'Finishing'][
                          Math.min(4, Math.floor(selectedB.progress * 5))
                        ]
                      }{' '}
                      · {sim.constructionStatus(g, selectedB, speed)}
                    </p>
                  )}
                  <CrewControls key={selectedB.id} g={g} b={selectedB} mutate={mutate} />
                  {isVenue(selectedB.kind) && (
                    <p>
                      {v.families.filter((f) => f.target === selectedB.id && f.state === 'playing').length}{' '}
                      enjoying ·{' '}
                      {v.families.filter((f) => f.target === selectedB.id && f.state === 'queuing').length} waiting
                      · {selectedB.kind === 'rink' ? 3 : selectedB.level} spaces
                    </p>
                  )}
                  {selectedB.kind === 'workshop' && (
                    <>
                      {housingHelp}
                      <div className={styles.recruits}>
                        {(Object.keys(sim.TROOPS) as TroopKind[]).map((k) => (
                          <button
                            key={k}
                            disabled={
                              g.day < sim.unlock[k] ||
                              night ||
                              selectedB.progress < 1 ||
                              !sim.canAfford(g, sim.TROOPS[k].cost) ||
                              sim.population(g) >= sim.capacity(g) ||
                              selectedB.queue.length >= 5
                            }
                            onClick={() => {
                              sim.recruit(state.current, selectedB.id, k);
                              refresh();
                            }}
                          >
                            <strong>
                              <Image
                                unoptimized
                                className={styles.troopPortrait}
                                src={`/hallowseve26/previews/${k}.svg`}
                                alt=""
                                width="60"
                                height="48"
                              />{' '}
                              {sim.TROOPS[k].name}
                            </strong>
                            <small>
                              {g.day < sim.unlock[k] ? 'Chapter ' + sim.unlock[k] : price(sim.TROOPS[k].cost)}
                            </small>
                          </button>
                        ))}
                      </div>
                      <div className={styles.recruitQueue} aria-label="Recruitment queue">
                        {selectedB.queue.map((kind, i) => (
                          <Image
                            unoptimized
                            key={`${kind}-${i}`}
                            src={`/hallowseve26/previews/${kind}.svg`}
                            alt={`${i + 1}: ${sim.TROOPS[kind].name}`}
                            width="44"
                            height="38"
                          />
                        ))}
                      </div>
                      <small>
                        {selectedB.queue.length
                          ? `Training ${sim.TROOPS[selectedB.queue[0]].name} · ${selectedB.queue.length} queued`
                          : 'Recruitment queue empty'}
                      </small>
                      <button
                        className={styles.secondary}
                        onClick={() => {
                          setRally(selectedB.id);
                          setSelectedBuilding(null);
                        }}
                      >
                        Set rally point ↗
                      </button>
                    </>
                  )}
                  {!['hearth', 'road'].includes(selectedB.kind) && (
                    <>
                      <button
                        className={styles.secondary}
                        disabled={
                          night ||
                          selectedB.level >= 2 ||
                          selectedB.progress < 1 ||
                          !sim.canAfford(g, sim.upgradeCost(selectedB))
                        }
                        onClick={() => {
                          sim.upgrade(state.current, selectedB.id);
                          refresh();
                        }}
                      >
                        {selectedB.level === 2
                          ? 'Fully upgraded'
                          : `Upgrade · ${price(sim.upgradeCost(selectedB))}`}
                      </button>
                      <button
                        className={styles.textButton}
                        disabled={night}
                        onClick={() => {
                          if (sim.demolish(state.current, selectedB.id)) setSelectedBuilding(null);
                          refresh();
                        }}
                      >
                        Remove · recover half materials
                      </button>
                    </>
                  )}
                </div>
              </aside>
            )}
            {quick && !panel && !build && !ended && !order && !power && (
              <MapActions
                key={quick.left + ',' + quick.top}
                target={quick}
                g={g}
                selected={selected}
                close={() => setQuick(null)}
                run={(fn) => {
                  if (fn(state.current) === false) {
                    void audio.current?.cue('invalid');
                    return;
                  }
                  refresh();
                  persist();
                  setQuick(null);
                  if (!selectedTroops.length) setSelected([]);
                }}
                inspect={() => {
                  setQuick(null);
                  setSelected([]);
                  if (quick.site) setSelectedBuilding(quick.site);
                  else if (quick.deposit) {
                    setDeposit(quick.deposit);
                    open('resource');
                  }
                }}
                build={() => {
                  open('build');
                  buildSite.current = quick.point;
                  builder.current = elf?.id;
                }}
              />
            )}
            <footer
              className={`${styles.commandBar} ${brush === null && !build && !order && !rally && !selected.length ? styles.compactCommands : ''}`}
            >
              {brush !== null ? (
                <>
                  <div className={styles.commandLabel}>
                    <strong>{decor[brush] ?? 'Lay track'}</strong>
                    <span role="status">
                      {paintHint ||
                        (brush === 8
                          ? v.book.route.length
                            ? v.book.route.length + ' tiles · Tap to extend'
                            : 'Tap a destination'
                          : 'Tap the snow')}
                    </span>
                  </div>
                  {brush === 8 && (
                    <button
                      disabled={!v.book.route.length}
                      onClick={() =>
                        mutate(() => {
                          v.book.route = v.book.route.slice(0, -1);
                          v.book.miles = 0;
                        })
                      }
                    >
                      Undo
                    </button>
                  )}
                  <button onClick={() => open('magic')}>Magic</button>
                  <button className={styles.primary} onClick={() => setBrush(null)}>
                    Done
                  </button>
                </>
              ) : build ? (
                <>
                  <div className={styles.commandLabel}>
                    <small>PLACING</small>
                    <strong>{sim.CATALOG[build].name}</strong>
                    <span>
                      {hover
                        ? issue ||
                          'Tap to move · ' +
                            price(sim.CATALOG[build].cost) +
                            (isVenue(build) && venues[build][2] ? ' · ' + venues[build][2] + ' coins' : '')
                        : 'Tap the ground to choose a site'}
                    </span>
                  </div>
                  <button onClick={() => setRotation((r) => (r + 1) % 4)}>↻ {rotation * 90}°</button>
                  <button
                    className={styles.primary}
                    disabled={!hover || !!issue || !sim.canAfford(g, sim.CATALOG[build].cost)}
                    onClick={place}
                  >
                    Build
                  </button>
                  <button
                    onClick={() => {
                      setBuild(null);
                      setHover(null);
                    }}
                    aria-label="Cancel placement"
                  >
                    × Cancel
                  </button>
                </>
              ) : order || rally ? (
                <>
                  <div className={styles.commandLabel}>
                    <small>CHOOSE DESTINATION</small>
                    <strong>{rally ? 'Tap a rally point' : `${order} · tap the ground or an enemy camp`}</strong>
                  </div>
                  <button
                    onClick={() => {
                      setOrder(null);
                      setRally(null);
                    }}
                  >
                    × Cancel
                  </button>
                </>
              ) : elf || santaSelected ? (
                <>
                  <div className={styles.commandLabel}>
                    <strong className={styles.unitCount}>
                      <GameIcon name={elf ? 'followers' : 'santa'} />
                      {elf ? elfName(elf.id) : 'Santa'}
                    </strong>
                    <span>{elf && night ? 'Sheltering' : 'Tap a destination'}</span>
                  </div>
                  {elf ? (
                    <button
                      onClick={() => {
                        follow(elf.id);
                        setSelected([]);
                      }}
                    >
                      <SymbolIcon name="view" /> Follow
                    </button>
                  ) : (
                    <button onClick={() => open('powers')}>
                      <GameIcon name="cheer" /> Powers
                    </button>
                  )}
                  <button onClick={() => setSelected([])} aria-label="Deselect">
                    ×
                  </button>
                </>
              ) : selectedTroops.length ? (
                <>
                  <div className={styles.commandLabel}>
                    <strong className={styles.unitCount}>
                      <GameIcon name="army" /> {selectedTroops.length} selected
                    </strong>
                    {!moreOrders && <span>Tap a destination</span>}
                  </div>
                  <button aria-expanded={moreOrders} onClick={() => setMoreOrders(!moreOrders)}>
                    <SymbolIcon name="menu" />
                    Orders
                  </button>
                  {moreOrders && (
                    <>
                      <button
                        onClick={() => {
                          mutate(() => sim.command(state.current, selected, 'guard', { x: -3, z: 3 }));
                          setSelected([]);
                        }}
                      >
                        Retreat
                      </button>
                      <select
                        value=""
                        aria-label="Save squad"
                        onChange={(e) =>
                          mutate(() => {
                            v.groups[Number(e.target.value)] = [...selected];
                          })
                        }
                      >
                        <option value="" disabled>
                          Save squad
                        </option>
                        {v.groups.map((_, i) => (
                          <option key={i} value={i}>
                            Group {i + 1}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <button
                    aria-label="Deselect"
                    onClick={() => {
                      setSelected([]);
                      setMoreOrders(false);
                    }}
                  >
                    ×
                  </button>
                </>
              ) : (
                <>
                  <button className={styles.buildButton} disabled={night || ended} onClick={() => open('build')}>
                    <GameIcon name="build" /> Build
                  </button>
                  <button onClick={() => open('kingdom')}>
                    <GameIcon name="followers" /> Village
                    {!night && v.rebuild.length > 0 && (
                      <span aria-hidden="true" className={styles.lossCount}>
                        {v.rebuild.length}
                      </span>
                    )}
                  </button>
                  <button onClick={() => open('army')}>
                    <GameIcon name="army" /> Army
                  </button>
                  <button onClick={() => open('powers')}>
                    <GameIcon name="santa" /> Santa
                  </button>
                </>
              )}
            </footer>
          </>
        )}
        {playing && !portrait && !panel && !ended && power && (
          <aside className={styles.powerCard}>
            <header>
              <strong>{sim.POWERS[power].name}</strong>
              <button onClick={() => setPower(null)} aria-label="Cancel ability preview">
                ×
              </button>
            </header>
            <p>{sim.POWERS[power].description}</p>
            <small>
              {sim.POWERS[power].when} · {sim.POWERS[power].cooldown}s cooldown
            </small>
            <button
              className={styles.primary}
              disabled={g.santa.recovering > 0 || (power === 'cheer' ? g.santa.burst : g.santa.blessing) > 0}
              onClick={() => {
                mutate(() => {
                  if (power === 'cheer') sim.cheerBurst(state.current);
                  else sim.blessing(state.current);
                });
                setPower(null);
              }}
            >
              Cast {sim.POWERS[power].name}
              {(power === 'cheer' ? g.santa.burst : g.santa.blessing) > 0
                ? ` · ${Math.ceil(power === 'cheer' ? g.santa.burst : g.santa.blessing)}s remaining`
                : ''}
            </button>
          </aside>
        )}
        {playing &&
          !cinema &&
          !portrait &&
          !panel &&
          !power &&
          !ended &&
          !quick &&
          g.tip &&
          (g.intro < 3 || (!build && !selectedB && !selected.length)) && (
            <aside className={styles.storyTip} data-intro={g.intro < 3} aria-live="polite">
              <Portrait tip={g.tip} />
              <div>
                <p>
                  {g.tip === 'orders' && selectedTroops.length
                    ? 'Tap a spot, then choose Guard.'
                    : sim.TIPS[g.tip].text}
                </p>
                <div className={styles.tipActions}>
                  {!(g.tip === 'orders' && selectedTroops.length > 0) && (
                    <button onClick={() => showTip(g.tip!)}>{sim.TIPS[g.tip].action}</button>
                  )}
                  {g.intro < 3 && (
                    <button
                      className={styles.skipTutorial}
                      onClick={() => mutate(() => sim.skipTutorial(state.current))}
                    >
                      Skip tutorial
                    </button>
                  )}
                  <button
                    onClick={() =>
                      mutate(() => {
                        if (state.current.intro < 3) sim.advanceIntro(state.current);
                        else sim.dismissTip(state.current);
                      })
                    }
                  >
                    {g.intro < 2 ? 'Next' : g.intro === 2 ? 'Defend' : 'Dismiss'}
                  </button>
                </div>
              </div>
            </aside>
          )}
      </div>
      {panel && (
        <div
          className={styles.scrim}
          data-drawer={drawer}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) back();
          }}
        >
          <section
            ref={modal}
            className={`${styles.panel} ${panel === 'build' ? styles.wide : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="panel-title"
          >
            <header className={styles.panelHeader}>
              <div>
                <h2 id="panel-title">{title[panel]}</h2>
              </div>
              {(panel === 'kingdom' || panel === 'holiday') &&
                g.phase === 'day' &&
                speed === 1 &&
                sim.dayRemaining(g) > 30 && (
                  <button
                    className={styles.drawerPause}
                    aria-label={paused ? 'Resume' : 'Pause'}
                    onClick={() => setPaused(!paused)}
                  >
                    <SymbolIcon name={paused ? 'play' : 'pause'} />
                  </button>
                )}
              <button onClick={back} aria-label={parentPanel.current ? 'Back' : 'Close menu'}>
                {parentPanel.current ? <SymbolIcon name="back" /> : '×'}
              </button>
            </header>
            <div className={styles.panelBody} key={panel}>
              {panel === 'build' && (
                <BuildCatalog g={g} category={category} setCategory={setCategory} onBuild={previewSite} />
              )}
              {panel === 'magic' && v.endless && (
                <MagicPanel
                  g={g}
                  mutate={(fn) => mutate(() => fn(state.current))}
                  look={(p) => {
                    centreCamera(p);
                    close();
                  }}
                  draw={(kind) => {
                    setPaintHint('');
                    follow(null);
                    setBrush(kind);
                    close();
                    const station = g.buildings.find((b) => b.kind === 'station' && b.progress === 1);
                    if (kind === 8 && station) centreCamera(v.book.route.at(-1) ?? sim.centre(station));
                  }}
                  ride={() => {
                    follow(-1);
                    close();
                  }}
                  midnight={() => open('night')}
                  build={previewSite}
                />
              )}
              {panel === 'holiday' && (
                <HolidayPanel
                  g={g}
                  mutate={mutate}
                  follow={(id) => {
                    follow(id);
                    setPanel(null);
                  }}
                />
              )}
              {panel === 'kingdom' && (
                <>
                  {v.endless && !night && (
                    <button className={styles.primary} onClick={() => open('magic')}>
                      <GameIcon name="cheer" /> Christmas magic
                    </button>
                  )}
                  <div className={styles.stats}>
                    <Metric icon="followers" value={sim.idleElves(g).length} label="Free elves" />
                    <Metric
                      icon="build"
                      value={Math.max(0, sim.capacity(g) - sim.population(g))}
                      label="Free beds"
                    />
                  </div>
                  {!night && v.rebuild.length > 0 && (
                    <div className={styles.rebuild}>
                      <h3>Rebuild · {v.rebuild.length}</h3>
                      <div className={styles.tiles}>
                        {[...new Set(v.rebuild)].map((kind) => (
                          <button key={kind} onClick={() => previewSite(kind)}>
                            <Image
                              unoptimized
                              src={'/hallowseve26/previews/' + kind + '.svg'}
                              width={90}
                              height={68}
                              alt=""
                            />
                            <span>{sim.CATALOG[kind].name}</span>
                            <small>× {v.rebuild.filter((k) => k === kind).length}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <button className={styles.wishLink} onClick={() => open('holiday')}>
                    <span className={styles.adviserPortrait} data-page="1" /> Visitors & staffing{' '}
                    <span aria-hidden="true">›</span>
                  </button>
                  {!v.rebuild.includes('home') && housingHelp}
                  <h3>Crews</h3>
                  <div className={styles.tiles}>
                    {g.buildings
                      .filter(
                        (b) => ['lumber', 'quarry', 'sawmill', 'workshop'].includes(b.kind) || b.progress < 1,
                      )
                      .map((b) => (
                        <button
                          className={styles.listButton}
                          key={b.id}
                          onClick={() => {
                            setSelectedBuilding(b.id);
                            setPanel(null);
                            centreCamera(sim.centre(b));
                          }}
                        >
                          <Image
                            unoptimized
                            src={'/hallowseve26/previews/' + b.kind + '.svg'}
                            width={90}
                            height={68}
                            alt=""
                          />
                          <span>
                            <GameIcon
                              size={19}
                              name={
                                { lumber: 'wood', quarry: 'stone', sawmill: 'planks', workshop: 'toys' }[
                                  b.kind as 'lumber' | 'quarry' | 'sawmill' | 'workshop'
                                ] ?? 'build'
                              }
                            />
                            {sim.CATALOG[b.kind].name}
                          </span>
                          <small>
                            {b.progress < 1
                              ? Math.floor(b.progress * 100) + '% built'
                              : sim.crewFor(g, b.id).length + ' assigned'}
                          </small>
                        </button>
                      ))}
                  </div>
                  <details>
                    <summary>Elf jobs · {g.elves.length}</summary>
                    <div className={styles.jobs}>
                      {Object.entries(
                        g.elves.reduce<Record<string, number>>((jobs, e) => {
                          jobs[e.job] = (jobs[e.job] ?? 0) + 1;
                          return jobs;
                        }, {}),
                      ).map(([job, n]) => (
                        <p key={job}>
                          <span>{job}</span>
                          <strong>{n}</strong>
                        </p>
                      ))}
                    </div>
                  </details>
                  <details>
                    <summary>Supply guide</summary>
                    <SupplyGuide />
                  </details>
                  <details>
                    <summary>
                      Shrines · {g.shrines.filter((s) => s.restored).length}/{g.shrines.length}
                    </summary>
                    {g.shrines.map((s) => (
                      <button
                        className={styles.listButton}
                        key={s.id}
                        disabled={night || s.restored}
                        onClick={() => {
                          sim.restoreShrine(state.current, s.id);
                          setPanel(null);
                          refresh();
                          centreCamera(s);
                        }}
                      >
                        <span>
                          {s.restored ? '✧' : '◇'} {s.name}
                        </span>
                        <small>{s.restored ? 'Restored' : '+2 rescued elves · send Santa →'}</small>
                      </button>
                    ))}
                  </details>
                  <details>
                    <summary>Halloween camps</summary>
                    {g.camps.map((c) => (
                      <button
                        className={styles.listButton}
                        key={c.id}
                        onClick={() => {
                          centreCamera(c);
                          setPanel(null);
                        }}
                      >
                        <span>{c.name}</span>
                        <small>
                          {c.cleared
                            ? 'Liberated'
                            : `${Math.ceil((c.hp / c.maxHp) * 100)}% stronghold · inspect →`}
                        </small>
                      </button>
                    ))}
                  </details>
                </>
              )}
              {panel === 'army' && (
                <>
                  <button
                    className={styles.secondary}
                    onClick={() =>
                      mutate(() => {
                        v.line = !v.line;
                      })
                    }
                  >
                    Formation · {v.line ? 'Line' : 'Block'}
                  </button>
                  <div className={styles.groups}>
                    {' '}
                    {v.groups.map(
                      (ids, i) =>
                        ids.length > 0 && (
                          <button
                            key={i}
                            className={styles.secondary}
                            disabled={!ids.some((id) => g.troops.some((t) => t.id === id))}
                            onClick={() => {
                              selectUnits(ids);
                              setPanel(null);
                            }}
                          >
                            Group {i + 1}
                          </button>
                        ),
                    )}
                  </div>
                  <details>
                    <summary>Expeditions</summary>
                    {g.camps
                      .filter((c) => !c.cleared)
                      .map((c) => (
                        <button
                          key={c.id}
                          className={styles.listButton}
                          disabled={!g.troops.length}
                          onClick={() => {
                            sim.command(
                              state.current,
                              g.troops.map((t) => t.id),
                              'attack',
                              { x: c.x, z: c.z },
                            );
                            setPanel(null);
                            centreCamera(c);
                            persist();
                          }}
                        >
                          March on {c.name}
                        </button>
                      ))}
                  </details>{' '}
                  <button
                    className={styles.secondary}
                    onClick={() => {
                      sim.command(
                        state.current,
                        g.troops.map((t) => t.id),
                        'guard',
                        { x: 0, z: 3 },
                      );
                      setPanel(null);
                      centreCamera(keep);
                    }}
                  >
                    Defend the Keep
                  </button>
                  <div className={styles.tiles}>
                    {' '}
                    {(Object.keys(sim.TROOPS) as TroopKind[])
                      .filter((k) => g.troops.some((t) => t.kind === k))
                      .map((k) => (
                        <button
                          className={styles.listButton}
                          key={k}
                          disabled={!g.troops.some((t) => t.kind === k)}
                          onClick={() => {
                            selectUnits(g.troops.filter((t) => t.kind === k).map((t) => t.id));
                            setSelectedBuilding(null);
                            setPanel(null);
                          }}
                        >
                          <span>
                            <Image
                              unoptimized
                              className={styles.troopPortrait}
                              src={`/hallowseve26/previews/${k}.svg`}
                              alt=""
                              width="60"
                              height="48"
                            />{' '}
                            {sim.TROOPS[k].name}
                          </span>
                          <small>{g.troops.filter((t) => t.kind === k).length} ready</small>
                        </button>
                      ))}
                  </div>{' '}
                  <button
                    className={styles.primary}
                    disabled={!g.troops.length}
                    onClick={() => {
                      selectUnits(g.troops.map((t) => t.id));
                      setSelectedBuilding(null);
                      setPanel(null);
                    }}
                  >
                    Select all
                  </button>
                  <h3>Recruit</h3>
                  {housingHelp}
                  {g.buildings
                    .filter((b) => b.kind === 'workshop')
                    .map((b) => (
                      <button
                        key={b.id}
                        className={styles.listButton}
                        onClick={() => {
                          setSelectedBuilding(b.id);
                          centreCamera(sim.centre(b));
                          setPanel(null);
                        }}
                      >
                        <span>Toy workshop · level {b.level}</span>
                        <small>
                          {b.progress < 1 ? 'Under construction' : `${b.queue.length} recruits queued · open →`}
                        </small>
                      </button>
                    ))}
                  {!g.buildings.some((b) => b.kind === 'workshop') && (
                    <button
                      className={styles.secondary}
                      onClick={() => {
                        setCategory('Industry');
                        setPanel('build');
                      }}
                    >
                      Build workshop
                    </button>
                  )}
                </>
              )}
              {panel === 'help' && (
                <Storybook
                  night={night}
                  reduced={reduced}
                  act={
                    playing && !portrait
                      ? (id) => {
                          close();
                          showTip(id);
                        }
                      : undefined
                  }
                />
              )}
              {panel === 'pause' && (
                <>
                  <div className={styles.shortcuts}>
                    <button
                      onClick={() => {
                        close();
                        centreCamera(g.santa);
                      }}
                    >
                      <GameIcon name="santa" /> Find Santa
                    </button>
                    <button onClick={() => open('help')}>
                      <SymbolIcon name="help" /> Storybook
                    </button>
                  </div>
                  {!v.endless && Object.keys(sim.TIP_KEYS).length > g.lessons.length && (
                    <button
                      onClick={() => {
                        mutate(() => sim.skipTutorial(state.current));
                        close();
                      }}
                    >
                      Skip tutorial
                    </button>
                  )}
                  <details>
                    <summary>Game status</summary>
                    <p>{note}</p>
                    <p className={styles.performance}>
                      Rendering: {fps} fps · {reduced ? 'reduced effects' : 'full effects'}
                    </p>
                  </details>
                  <button className={styles.primary} onClick={close}>
                    Resume
                  </button>
                  <label className={styles.setting}>
                    Game speed
                    <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                      <option value={0.5}>0.5× · slow</option>
                      <option value={1}>1× · normal</option>
                      <option value={2}>2× · fast</option>
                      <option value={4}>4×</option>
                      <option value={8}>8×</option>
                      <option value={16}>16× · fastest</option>
                    </select>
                  </label>
                  <button
                    className={styles.setting}
                    onClick={() => {
                      setMuted(!muted);
                      void audio.current?.start();
                    }}
                  >
                    Sound <strong>{muted ? 'Off' : 'On'}</strong>
                  </button>
                  <label className={styles.setting}>
                    Music{' '}
                    <input
                      aria-label="Music volume"
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={musicVolume}
                      onChange={(e) => setMusicVolume(Number(e.target.value))}
                    />
                    <strong>{Math.round(musicVolume * 100)}%</strong>
                  </label>
                  <label className={styles.setting}>
                    Sound effects{' '}
                    <input
                      aria-label="Sound effects volume"
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={sfxVolume}
                      onChange={(e) => {
                        setSfxVolume(Number(e.target.value));
                        void audio.current?.cue('select');
                      }}
                    />
                    <strong>{Math.round(sfxVolume * 100)}%</strong>
                  </label>
                  <label className={styles.setting}>
                    World ambience
                    <input
                      aria-label="Ambience volume"
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={ambienceVolume}
                      onChange={(e) => setAmbienceVolume(Number(e.target.value))}
                    />
                    <strong>{Math.round(ambienceVolume * 100)}%</strong>
                  </label>
                  <details>
                    <summary>Audio previews & credits</summary>
                    <div className={styles.audioPreviews}>
                      <button disabled={muted} onClick={() => void audio.current?.preview(false)}>
                        ♪ Snowbound
                      </button>
                      <button disabled={muted} onClick={() => void audio.current?.preview(true)}>
                        ♪ Lantern Watch
                      </button>
                    </div>
                    <small className={styles.audioCredit}>
                      {muted ? 'Sound is muted. Turn it on to preview.' : audio.current?.status} ·{' '}
                      <a href="/hallowseve26/audio/credits.txt" target="_blank" rel="noreferrer">
                        Audio credits
                      </a>
                    </small>
                  </details>
                  <button className={styles.setting} onClick={() => setReduced(!reduced)}>
                    Reduced effects <strong>{reduced ? 'On' : 'Off'}</strong>
                  </button>

                  <button
                    className={styles.textButton}
                    onClick={() => {
                      persist();
                      setPlaying(false);
                      close();
                    }}
                  >
                    Save and return to title
                  </button>
                  <button className={styles.textButton} onClick={() => open('new')}>
                    Start a new campaign
                  </button>
                  <Link className={styles.textButton} href="/?view=games" onClick={persist}>
                    Save and leave game
                  </Link>
                </>
              )}
              {panel === 'night' && (
                <>
                  {v.endless ? (
                    <>
                      <h3>Midnight challenges</h3>
                      <small>Your village returns safely after the challenge.</small>
                      {trials.map(([name, bonus], i) => (
                        <button
                          disabled={night}
                          key={name}
                          className={v.book.trial === i ? styles.primary : styles.secondary}
                          aria-pressed={v.book.trial === i}
                          onClick={() =>
                            mutate(() => {
                              v.book.trial = i;
                            })
                          }
                        >
                          {name} · +{bonus} Spirit {v.book.medals[i] ? ' · ✓ ' + v.book.medals[i] : ''}
                        </button>
                      ))}
                    </>
                  ) : (
                    <h3>{nights[g.day - 1]}</h3>
                  )}
                  <ThreatBrief g={g} />
                  {g.troops.length > 0 ? (
                    <button
                      className={styles.secondary}
                      onClick={() => {
                        selectUnits(g.troops.map((t) => t.id));
                        setOrder('guard');
                        setPanel(null);
                        centreCamera(keep);
                      }}
                    >
                      <GameIcon name="army" /> Position guards
                    </button>
                  ) : (
                    !night && (
                      <button className={styles.secondary} onClick={() => open('army')}>
                        <GameIcon name="army" /> Recruit
                      </button>
                    )
                  )}
                  {!night && (!g.finalSiegeWon || v.endless) && (
                    <button
                      className={styles.primary}
                      onClick={() => {
                        if (v.endless) {
                          try {
                            localStorage.setItem(sim.SAVE_KEY + '-dawn', sim.saveGame(state.current));
                          } catch {
                            setNote('Could not save a return point. Your village remains at peace.');
                            close();
                            return;
                          }
                        }
                        if (v.endless) {
                          centreCamera(sim.centre(keep));
                          setPaused(false);
                        }
                        mutate(() => sim.startNight(state.current));
                        setSpeed((x) => Math.min(4, x));
                        close();
                      }}
                    >
                      {v.endless ? 'Start optional challenge' : 'Call nightfall now'}
                    </button>
                  )}
                  <button className={styles.secondary} onClick={close}>
                    Return to the kingdom
                  </button>
                </>
              )}
              {panel === 'powers' && (
                <>
                  <button
                    className={styles.primary}
                    disabled={v.spirit < 10 || g.santa.recovering > 0 || (night ? v.ward : v.festivalTime) > 0}
                    onClick={() => {
                      mutate(() => sim.useSpirit(state.current));
                      close();
                    }}
                  >
                    {night ? 'Shield village · 20s' : 'Light the tree · 45s festival'} · 10 Spirit
                  </button>

                  {(['cheer', 'blessing'] as const).map((k) => (
                    <button
                      className={styles.listButton}
                      key={k}
                      onClick={() => {
                        setPower(k);
                        setPanel(null);
                        centreCamera(g.santa);
                      }}
                    >
                      <span>
                        <GameIcon name={k} /> {sim.POWERS[k].name}
                      </span>
                      <small>{sim.POWERS[k].description}</small>
                    </button>
                  ))}
                  <button
                    className={styles.secondary}
                    onClick={() => {
                      setPanel(null);
                      centreCamera(g.santa);
                    }}
                  >
                    <GameIcon name="santa" /> Find Santa · {Math.ceil(g.santa.hp)} / 240 health
                  </button>
                </>
              )}
              {panel === 'resource' &&
                (() => {
                  const d = g.deposits.find((d) => d.id === deposit);
                  if (!d) return null;
                  const buildings = g.buildings.filter(
                    (b) =>
                      b.kind === (d.resource === 'wood' ? 'lumber' : 'quarry') &&
                      b.progress === 1 &&
                      sim.distance(sim.centre(b), d) < 13,
                  );
                  return (
                    <>
                      <h3>
                        {d.resource === 'wood' ? 'Snowy forest' : 'Stone deposit'} · {Math.floor(d.amount)}{' '}
                        remaining
                      </h3>
                      <p>
                        Choose a crew below. Elves bring their cargo to reachable storage; supplies are counted
                        only when delivered.
                      </p>
                      {buildings.map((b) => (
                        <CrewControls key={`${b.id}-${d.id}`} g={g} b={b} depositId={d.id} mutate={mutate} />
                      ))}
                      {!buildings.length && (
                        <p>Build a {d.resource === 'wood' ? 'lumber camp' : 'quarry'} within 13 tiles first.</p>
                      )}
                      <button
                        className={styles.secondary}
                        onClick={() => {
                          setPanel(null);
                          centreCamera(d);
                        }}
                      >
                        Return to this deposit
                      </button>
                    </>
                  );
                })()}

              {panel === 'new' && (
                <>
                  <p>
                    This replaces your current story campaign on this device. Your original v2 kingdom remains
                    untouched.
                  </p>
                  <button className={styles.primary} onClick={() => begin(false)}>
                    Start a new Christmas →
                  </button>
                  <button className={styles.secondary} onClick={back}>
                    Keep my current campaign
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {portrait && !panel && (
        <div className={styles.rotate}>
          <span>↻</span>

          <h2>Turn your device sideways</h2>

          <button className={styles.secondary} onClick={() => open(playing ? 'pause' : 'help')}>
            {playing ? 'Settings & return options' : 'How to play'}
          </button>
          <Link href="/?view=games" onClick={() => playing && persist()}>
            Back to games
          </Link>
        </div>
      )}
      {ended && playing && !panel && (
        <div className={styles.scrim}>
          <section className={styles.endPanel}>
            <p className={styles.eyebrow}>
              {v.endless ? 'HOLIDAY ' + v.season : g.phase === 'won' ? 'CHRISTMAS MORNING' : 'THE LAST LANTERN'}
            </p>
            <h2>{g.phase === 'won' ? 'A kingdom full of Christmas.' : 'The light went out.'}</h2>
            <p>
              {g.phase === 'won'
                ? 'The sleigh is home. At sunrise the last parcel lands on a doorstep, and every window sparkles. Your village is yours to keep.'
                : !g.troops.length
                  ? 'The Keep fell without any guards left. Train reinforcements before sunset.'
                  : g.enemies.some((e) => !e.campId && e.clan === 'witch')
                    ? 'Witches broke through. Place rangers or watchtowers near the Keep.'
                    : 'The Keep fell. Bring guards home before nightfall.'}
            </p>
            <div className={styles.stats}>
              <Metric
                icon="cheer"
                value={g.phase === 'won' || v.endless ? 12 : g.day - 1}
                label="Nights survived"
              />
              <Metric icon="army" value={g.kills} label="Raiders defeated" />
              <Metric icon="followers" value={v.happy} label="Happy families" />
              <Metric icon="toys" value={v.visits} label="Visits" />
            </div>
            {g.phase === 'won' ? (
              <button className={styles.primary} onClick={() => mutate(() => sim.continueKingdom(state.current))}>
                Continue in Christmas Kingdom
              </button>
            ) : (
              <button
                className={styles.primary}
                onClick={() => {
                  try {
                    const retry = sim.loadGame(localStorage.getItem(sim.SAVE_KEY + '-dawn') ?? '');
                    if (
                      retry &&
                      retry.phase === 'day' &&
                      retry.day === g.day &&
                      retry.village.endless === v.endless
                    )
                      begin(false, retry);
                    else setNote('No matching dawn checkpoint.');
                  } catch {
                    setNote('Checkpoint unavailable.');
                  }
                }}
              >
                {v.endless ? 'Return to peaceful kingdom' : 'Retry from dawn'}
              </button>
            )}
            <p>{note}</p>
            <button className={styles.secondary} onClick={() => open('new')}>
              Begin a new Christmas →
            </button>
            <button
              className={styles.secondary}
              onClick={() => {
                setPlaying(false);
                persist();
              }}
            >
              Return to title
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
