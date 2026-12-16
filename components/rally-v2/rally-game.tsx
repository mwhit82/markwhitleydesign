"use client";
import dynamic from "next/dynamic";
import { hasCodriver } from "../rally-core/stages";
import {
  useModalViewport,
  useModalIsolation,
} from "../rally-core/modal-viewport";
import { PauseMenu } from "./pause-menu";
import { warmTourImages } from "./tour-images";
import { FinishBanner } from "./podium";
import { ResultSession, type ResultsState } from "./result-session";
import { locations, destination, presets } from "../rally-core/destinations";
import { quotes } from "./setup";
import { SetupOptions } from "./setup-options";
import { useMenuState, useMenuNavigation } from "./menu-navigation";
import { RaceSetup } from "./race-setup";
import { PreparationBar } from "../rally-core/preparation-bar";
import { HudStore, HudRead } from "./hud-store";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  currentHaptics,
  testHaptics,
  type HapticCapability,
} from "../rally-core/controls";
import { cars, type Mode } from "../rally-core/data";
import styles from "../rally-core/rally.module.css";
import {
  isCircuit,
  stageDefinition,
  trackName,
  weatherNames,
  timeNames,
  timeOfDay,
  type StageSelection,
} from "../rally-core/stages";
import { seasonalDefaults } from "./preferences";
import { usePreferences } from "./use-preferences";
import { HudIcon } from "../rally-core/ui";
import {
  type CheckpointNotice,
  type RunReason,
} from "../rally-core/checkpoints";
import type { GhostSource } from "../rally-core/replay";
import { DrivePad } from "./drive-pad";
import { Instruments, Speedometer, PauseGlass } from "./instruments";
import { GarageLoader } from "./garage";
import { CarPicker } from "./car-picker";
import { GarageMenu } from "./garage-menu";
import seasonStyles from "./seasons.module.css";
import type { Briefing } from "./championship";
const Championship = dynamic(() =>
  import("./championship").then((m) => m.Championship),
);
const Events = dynamic(() => import("./events").then((m) => m.Events));
const Standings = dynamic(() => import("./standings").then((m) => m.Standings));
const Leaderboard = dynamic(() =>
  import("./leaderboard").then((m) => m.Leaderboard),
);
const RaceResults = dynamic(() =>
  import("./race-results").then((m) => m.RaceResults),
);
const ReplayTools = dynamic(() =>
  import("./replay-tools").then((m) => m.ReplayTools),
);
export function PocketRallyV2() {
  return (
    <div className={seasonStyles.preview}>
      <RallyGame />
    </div>
  );
}
function RallyGame() {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<HTMLDivElement>(null);
  const hadNativeFullscreen = useRef(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  useModalViewport(game);
  useModalIsolation(game);
  const [loadingCar, setLoadingCar] = useState(true);
  const [garageShown, setGarageShown] = useState(false);
  const [preparing, setPreparing] = useState("");
  const [codriver, setCodriver] = useState(true);
  const [subtitle, setSubtitle] = useState("");
  const [hapticSupport, setHapticSupport] =
    useState<HapticCapability>("unavailable");
  const [hapticMessage, setHapticMessage] = useState("");
  const toggleCodriver = () => {
    api.current?.toggleCodriver();
    setCodriver(api.current?.codriverEnabled ?? true);
  };
  useEffect(() => {
    const refresh = () => setHapticSupport(currentHaptics());
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [expanded, setExpanded] = useState(true);
  const menus = useMenuState();
  const {
    menuAction,
    resetMenus,
    installHelp,
    setInstallHelp,
    events,
    setEvents,
    allBoards,
    setAllBoards,
    settingsPanel,
    setSettingsPanel,
    setupReturn,
    setupPanel,
    setSetupPanel,
    leaderboard,
    setLeaderboard,
    optionPanel,
    openOptions,
    closeOptions,
  } = menus;
  const [standalone, setStandalone] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [silentReport, setSilentReport] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [performanceVisible, setPerformanceVisible] = useState(false);
  useEffect(() => {
    if (!settingsPanel) setCopyStatus("");
  }, [settingsPanel]);
  const [song, setSong] = useState("");
  const [volume, setVolume] = useState(0.8);
  const [music, setMusic] = useState(true);
  const [audioBusy, setAudioBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const api = useRef<import("./world").RallyWorld | null>(null);
  const [selected, setSelected] = useState(0);
  const [selection, setSelection] = useState<StageSelection>({
    ...presets.Finland,
  });
  const championship = useRef(false);
  const retryLeg = useRef(false);
  const [launchingEvent, setLaunchingEvent] = useState(false);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const celebrated = useRef<number[] | null>(null);
  const [tourResults, setTourResults] = useState(false);
  const {
    controls,
    setControls,
    liveControls,
    screenWeather,
    toggleScreenWeather,
    alias,
    driver,
    setDriver,
    saveDriver,
  } = usePreferences(api);
  const [{ report, result, save }, setResults] = useState<ResultsState>({
    result: null,
  });
  const [results] = useState(() => new ResultSession(setResults));
  useEffect(()=>{
    results.reconnect();
    window.addEventListener("online",results.reconnect);
    return ()=>window.removeEventListener("online",results.reconnect);
  },[results]);
  const [mode, setMode] = useState<Mode>("garage");
  const [ghostSource, setGhostSource] = useState<GhostSource>("personal");
  const [ghostStatus, setGhostStatus] = useState("");
  const [ghostShown, setGhostShown] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || mode !== "garage" || briefing || launchingEvent) return;
    const timer = setTimeout(() => void api.current?.prepareRace(), 200);
    return () => clearTimeout(timer);
  }, [ready, selected, selection, ghostSource, mode, briefing, launchingEvent]);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [replayEnabled, setReplayEnabled] = useState(true);
  const [watchingReplay, setWatchingReplay] = useState(false);
  const [cinematic, setCinematic] = useState(true);
  const showReplay = (watch: boolean) => {
    if (api.current) api.current.cinematic = cinematic;
    if (api.current?.setReplayView(watch)) setWatchingReplay(watch);
  };
  const [graphics, setGraphics] =
    useState<import("./miniature").Graphics>("high");
  const changeGraphics = () => {
    const levels: import("./miniature").Graphics[] = [
      "auto",
      "low",
      "balanced",
      "high",
      "ultra",
    ];
    const next = levels[(levels.indexOf(graphics) + 1) % levels.length];
    setGraphics(next);
    api.current?.setGraphics(next);
  };
  const [checkpointNotices, setCheckpointNotices] = useState<
    CheckpointNotice[]
  >([]);
  const [practice, setPractice] = useState<RunReason[]>([]);
  const [hud] = useState(() => new HudStore());
  const stats = hud.value;
  const [best, setBest] = useState<number | null>(null);
  useEffect(() => {
    const surface = game.current;
    if (!surface) return;
    // Native non-passive touch events cancel iOS long-press selection early.
    // Limit cancellation to held driving controls so normal menu taps still work.
    const preventHold = (event: TouchEvent) => {
      if (
        !(event.target instanceof Element) ||
        !event.target.closest("[data-driving-control]")
      )
        return;
      if (event.cancelable) event.preventDefault();
      window.getSelection()?.removeAllRanges();
    };
    const preventSelection = (event: Event) => event.preventDefault();
    surface.addEventListener("touchstart", preventHold, { passive: false });
    surface.addEventListener("touchmove", preventHold, { passive: false });
    surface.addEventListener("selectstart", preventSelection);
    return () => {
      surface.removeEventListener("touchstart", preventHold);
      surface.removeEventListener("touchmove", preventHold);
      surface.removeEventListener("selectstart", preventSelection);
    };
  }, []);
  useEffect(() => {
    let disposed = false;
    Promise.all([import("./world"), import("./presentation")])
      .then(async ([{ RallyWorld }, { SeasonalPresentation }]) => {
        if (disposed || !host.current) return;
        api.current = new RallyWorld(
          host.current,
          {
            preparation: setPreparing,
            track: setSong,
            vehicleLoading: (busy) => {
              setLoadingCar(busy);
              if (!busy) setGarageShown(true);
            },
            subtitle: setSubtitle,
            stats: hud.set,
            start: () => {
              // Fetch results and replay UI during countdown, before the finish.
              void import("./race-results").catch(() => {});
              setLeaderboard(false);
              if (championship.current && api.current) {
                void import("./championship").catch(() => {});
                const location=destination(api.current.selection);
                const stage=locations.findIndex(l=>l.name===location?.name);
                if (stage >= 0) api.current.performanceSession?.championshipStage(stage + 1);
              }
              if (api.current) results.start(api.current, championship.current, retryLeg.current);
            },
            finish: (...args) => {
              api.current?.performanceSession?.finish();
              if (api.current)
                results.finish(api.current, alias.current, ...args);
            },
            checkpoints: setCheckpointNotices,
            practice: setPractice,
            menu: (action) => menuAction.current(action),
            ghost: setGhostStatus,
            ghostVisibility: setGhostShown,
            mode: (next) => {
              if (next === "countdown") {
                setBriefing(null);
                setTourResults(false);
              }
              if (next !== "finished") setWatchingReplay(false);
              if (next === "garage" || next === "countdown") setNotice("");
              setMode(next);
            },
            pad: setNotice,
            select: setSelected,
            best: setBest,
            audioPlayback: setAudioPlaying,
            audioError: () =>
              setNotice("Sound couldn't start. Tap again to retry."),
          },
          new SeasonalPresentation(presets.Finland),
        );
        if (new URLSearchParams(location.search).get("diagnostics") === "1") {
          api.current.showPerformance(true, true);
          setPerformanceVisible(true);
          setSilentReport(true);
        }
        await api.current.initialize();
        if (disposed || !api.current) return;
        api.current.controls = liveControls.current;
        setGhostSource(api.current.ghostSource);
        setSelection({ ...api.current.selection });
        setCodriver(api.current.codriverEnabled);
        setMuted(api.current.muted);
        setReplayEnabled(api.current.replayEnabled);
        setGraphics(api.current.miniature.graphics);
        setMusic(api.current.musicEnabled);
        setVolume(api.current.musicVolume);
        setReady(true);
      })
      .catch(() => {
        if (disposed) return;
        api.current?.dispose();
        api.current = null;
        setError(
          "The 3D stage could not load. Please try a browser with WebGL enabled.",
        );
      });
    return () => {
      disposed = true;
      api.current?.dispose();
      api.current = null;
    };
  }, [hud, menuAction, setLeaderboard, alias, liveControls, results]);
  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      Boolean(
        (
          navigator as Navigator & {
            standalone?: boolean;
          }
        ).standalone,
      );
    setStandalone(installed);
    if (installed) setExpanded(true);
  }, []);
  useEffect(() => {
    const changed = () => {
      setNativeFullscreen(document.fullscreenElement === game.current);
      if (document.fullscreenElement === game.current) {
        hadNativeFullscreen.current = true;
        setExpanded(true);
      } else if (hadNativeFullscreen.current) {
        hadNativeFullscreen.current = false;
        setExpanded(true);
      }
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [expanded]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 6500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const toggleFullscreen = async () => {
    if (document.fullscreenElement === game.current) {
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          setNotice("Use your browser’s fullscreen exit control.");
          return;
        }
      }
      setExpanded(true);
      return;
    }
    // Expanded layout is also the fallback on browsers without native fullscreen.
    setExpanded(true);
    if (game.current?.requestFullscreen && document.fullscreenEnabled) {
      try {
        await game.current.requestFullscreen();
        return;
      } catch {
        /* Keep the expanded layout. */
      }
    }
    api.current?.blur();
    setInstallHelp(true);
  };
  const toggleSound = async () => {
    if (!api.current) return;
    setAudioBusy(true);
    const next = !muted && (audioPlaying || mode === "paused");
    setMuted(next);
    try {
      await api.current.sound(next);
      setMuted(next);
    } catch {
      setNotice("Sound couldn't start. Tap again to retry.");
    } finally {
      setAudioBusy(false);
    }
  };
  // Display priority only: the notification manager retains its original expiry times.
  const mobileCheckpoint =
    checkpointNotices
      .filter((n) => n.outcome === "missed")
      .sort((a, b) => b.id - a.id)[0] ??
    checkpointNotices.find((n) => n.sectorTime !== undefined) ??
    checkpointNotices.reduce<CheckpointNotice | undefined>(
      (latest, n) => (!latest || n.id > latest.id ? n : latest),
      undefined,
    );
  const car = cars[selected];
  const stage = stageDefinition(selection);
  const yard = selection.yard;
  const nextStage =
    report?.advanced && report.saved && report.times.length < 7
      ? locations[report.times.length]
      : undefined;
  const complete =
    !!report?.advanced && report.times.length === locations.length;
  const retryStage = report?.canRetry ? () => {
    retryLeg.current = true;
    void api.current?.requestStart();
  } : undefined;
  const victory = useCallback(() => {
    if (!report || celebrated.current === report.times) return false;
    celebrated.current = report.times;
    api.current?.audio?.victory();
    return true;
  }, [report]);
  useEffect(() => {
    if (mode === "finished" && nextStage) return warmTourImages(nextStage.name);
  }, [mode, nextStage]);
  const finale =
    complete && mode === "finished" && tourResults && !watchingReplay;
  useEffect(() => {
    if (finale) {
      const audio = api.current?.audio;
      return () => audio?.stopVictory();
    }
  }, [finale]);
  const touring = !!briefing || finale;
  const place = !yard ? destination(selection) : undefined;
  const placeLabel = yard ? "Sandbox" : (place?.name ?? stage.name);
  const selectionChange = useRef(0);
  const loadingSeed = selected + selectionChange.current;
  // Rebuilding a preview also reloads the vehicle. Keep the garage and its
  // focus targets mounted while a picker owns the screen.
  const showLoadingUI = !touring && !menus.open;
  const showingArtwork =
    showLoadingUI && !error && mode === "garage" &&
    (!ready || loadingCar || !garageShown || launchingEvent);
  const editingPractice = !!yard && mode === "paused" && setupPanel;
  const practiceOriginal = useRef<StageSelection | null>(null);
  const openPractice = () => {
    practiceOriginal.current = selection;
    if (api.current?.mode === "race") api.current.pause();
    setSetupPanel(true);
  };
  const closeSetup = () => {
    const original = practiceOriginal.current;
    practiceOriginal.current = null;
    setSetupPanel(false);
    if (!original) return;
    const world = api.current;
    if (!world || world.mode !== "paused") return;
    if (selection === original) {
      world.pause();
      return;
    }
    const keepPosition =
      selection.stage === original.stage &&
      selection.yard === original.yard &&
      selection.reverse === original.reverse;
    const position = world.vehicle.position.clone(),
      angle = world.angle;
    world.garage();
    void world.configure(selection).then(async (mounted) => {
      if (!mounted) return;
      await world.requestStart();
      if (
        keepPosition &&
        world.mode === "race" &&
        world.selection.yard === selection.yard
      ) {
        world.vehicle.position.copy(position);
        world.angle = angle;
        world.vehicle.rotation.y = angle;
      }
    });
  };
  const changeStage = (
    next: StageSelection,
    event?: {
      car: number;
      cup: boolean;
      times?: number[];
      previous?:number[];
    },
  ) => {
    retryLeg.current = false;
    championship.current = event?.cup ?? false;
    const times = event?.times;
    if (times) setBriefing({ times, previous:event?.previous, status: "loading" });
    if (isCircuit(next)) return;
    if (editingPractice) {
      setSelection(next);
      return;
    }
    setLaunchingEvent(!!event && !times);
    const change = ++selectionChange.current;
    setPreparing("Preparing scene…");
    setSelection(next);
    results.reset();
    requestAnimationFrame(() =>
      setTimeout(async () => {
        if (change !== selectionChange.current || !api.current) return;
        const world = api.current;
        const mounted = await world.configure(next, event?.car);
        if (change !== selectionChange.current || world !== api.current) return;
        if (times) {
          const ready = mounted && (await world.prepareRace());
          if (change === selectionChange.current && world === api.current) {
            setPreparing("");
            setBriefing(
              (current) =>
                current && { ...current, status: ready ? "ready" : "failed" },
            );
          }
          return;
        }
        if (!event) {
          if (mounted) void world.prepareRace();
          return;
        }
        try {
          if (mounted) await world.requestStart();
        } finally {
          if (change === selectionChange.current) setLaunchingEvent(false);
        }
      }, 0),
    );
  };
  const mainMenu = () => {
    setBriefing(null);
    setTourResults(false);
    if (api.current) {
      api.current.challenge = undefined;
      setGhostSource(api.current.ghostSource);
    }
    championship.current = false;
    retryLeg.current = false;
    resetMenus();
    results.reset();
    api.current?.garage();
  };
  const onMenuKey = useMenuNavigation(
    game,
    api,
    { ...menus, open: menus.open || touring },
    mode,
    ready,
    garageShown && !showingArtwork,
    watchingReplay,
    () => showReplay(false),
    closeSetup,
    mainMenu,
  );
  // The turn panel stays on the nearest apex even during a compound voice call.
  const cue = /left|right/i.test(subtitle)
    ? /crest/i.test(subtitle)
      ? "Crest"
      : /finish/i.test(subtitle)
        ? "To finish"
        : ""
    : subtitle;
  return (
    <div className={`${styles.page} ${styles.immersivePage}`}>
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>MARK WHITLEY / POCKET RALLY V2</p>
          <h1>
            POCKET<span>RALLY.</span>
          </h1>
        </div>
        <div className={styles.stageInfo}>
          <b>{trackName(selection).toUpperCase()}</b>
          <span>
            {stage.surface} · {weatherNames[selection.weather]} ·{" "}
            {timeNames[timeOfDay(selection)]} ·{" "}
            {selection.reverse ? "Reverse" : "Forward"}
          </span>
        </div>
      </div>
      <div
        ref={game}
        data-stage={selection.stage}
        data-mode={mode}
        data-quality={graphics}
        data-practice={practice.length > 0}
        data-time={timeOfDay(selection)}
        data-steering={controls.steering}
        className={`${styles.game} ${expanded ? styles.expanded : ""}`}
        onPointerDownCapture={(event) => {
          if (!(event.target as HTMLElement).closest("[data-sound-toggle]"))
            api.current?.unlockAudio();
        }}
        onContextMenu={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if ((event.target as HTMLElement).closest("[data-sound-toggle]"))
            return;
          api.current?.unlockAudio();
          const button = (event.target as HTMLElement).closest("button");
          if (
            button &&
            !button.hasAttribute("data-driving-control") &&
            !button.hasAttribute("data-mobile-pause") &&
            !button.hasAttribute("data-start-cue")
          )
            api.current?.uiCue();
        }}
        onKeyDown={onMenuKey}
      >
        <div
          ref={host}
          tabIndex={-1}
          className={styles.canvas}
          aria-label={"Pocket Rally V2 driving stage"}
        />
        {mode !== "race" && (graphics === "high" || graphics === "ultra") && (
          <PauseGlass />
        )}
        {screenWeather &&
          ["snow", "fog", "haze"].includes(selection.weather) && (
            <div
              aria-hidden="true"
              className={`${styles.screenWeather} ${selection.weather === "rain" ? styles.screenRain : selection.weather === "snow" ? styles.screenSnow : styles.screenMist}`}
              data-paused={mode === "paused"}
            >
              {Array.from(
                {
                  length:
                    selection.weather === "rain"
                      ? 8
                      : selection.weather === "snow"
                        ? 12
                        : 3,
                },
                (_, i) => (
                  <i
                    key={i}
                    style={{
                      left: `${i % 2 === 0 ? 2 + ((i * 7) % 19) : 78 + ((i * 7) % 19)}%`,
                      animationDelay: `${-i * 1.3}s`,
                      animationDuration: `${selection.weather === "rain" ? 5 + (i % 3) : 8 + (i % 4)}s`,
                    }}
                  />
                ),
              )}
            </div>
          )}
        {!touring && !showingArtwork && !watchingReplay && !(mode === "celebrating") && (
          <div
            className={styles.topbar}
            aria-label="Game controls"
            inert={!garageShown && !error}
          >
            {mode === "finished" && (
              <button
                aria-label="Toggle background replay"
                title="Background replay"
                aria-pressed={replayEnabled}
                onClick={() => {
                  api.current?.toggleReplay();
                  setReplayEnabled(Boolean(api.current?.replayEnabled));
                }}
              >
                <HudIcon name="replay" />
              </button>
            )}
            {yard && mode === "race" && (
              <button
                data-mobile-control="true"
                data-practice-settings=""
                aria-label="Sandbox setup"
                title="Sandbox setup"
                onClick={openPractice}
              >
                <HudIcon name="settings" />
              </button>
            )}
            {(mode === "race" || mode === "countdown") && (
              <>
                <button
                  data-mobile-control="true"
                  aria-label="Control"
                  title="Control"
                  onClick={() => {
                    api.current?.pause();
                    setSettingsPanel(true);
                  }}
                >
                  <HudIcon name="wheel" />
                </button>
                <button
                  data-mobile-pause="true"
                  aria-label="Pause"
                  title="Pause"
                  onClick={() => api.current?.pause()}
                >
                  <HudIcon name="pause" />
                </button>
              </>
            )}
            {mode === "garage" && (
              <>
                <button
                  aria-label="Control"
                  title="Control"
                  onClick={() => setSettingsPanel(true)}
                >
                  <HudIcon name="wheel" />
                </button>
                {
                  <button
                    aria-label="Leaderboards"
                    title="Leaderboards"
                    onClick={() => setAllBoards(true)}
                  >
                    <HudIcon name="list" />
                  </button>
                }
              </>
            )}
            <button
              data-sound-toggle
              disabled={!ready || audioBusy}
              aria-label={
                muted
                  ? "Enable sound"
                  : audioPlaying || mode === "paused"
                    ? "Mute sound"
                    : "Start sound"
              }
              title={
                muted
                  ? "Enable sound"
                  : audioPlaying || mode === "paused"
                    ? "Mute sound"
                    : "Sound"
              }
              aria-pressed={!muted && (audioPlaying || mode === "paused")}
              onClick={toggleSound}
            >
              <HudIcon name={muted ? "muted" : "sound"} />
            </button>
            <button
              aria-label={nativeFullscreen ? "Exit fullscreen" : "Fullscreen"}
              title={nativeFullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-pressed={nativeFullscreen}
              onClick={toggleFullscreen}
            >
              <HudIcon name={nativeFullscreen ? "contract" : "expand"} />
            </button>
            {!yard &&
              (mode === "race" || mode === "countdown") &&
              ghostSource !== "off" && (
                <button
                  aria-label={ghostShown ? "Hide ghost" : "Show ghost"}
                  title="Ghost · G"
                  aria-pressed={ghostShown}
                  onClick={() => api.current?.toggleGhost()}
                >
                  <HudIcon name="ghost" />
                </button>
              )}
          </div>
        )}
        {installHelp && (
          <div
            className={styles.installHelp}
            data-rally-menu="true"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
          >
            <h2 id="install-title">Play without browser bars</h2>
            <p>
              On iPhone or iPad, launch Pocket Rally as a Home Screen web app.
            </p>
            <ol>
              <li>
                In Chrome or Safari, tap <b>Share</b>.
              </li>
              <li>
                Choose <b>Add to Home Screen</b>. Keep <b>Open as Web App</b> on
                if shown, then tap <b>Add</b>.
              </li>
              <li>
                Open the new <b>Pocket Rally</b> icon and turn your phone
                sideways.
              </li>
            </ol>
            <p className={styles.hint}>
              Needs an internet connection. iOS may still show its home
              indicator.
            </p>
            <button
              className={styles.start}
              onClick={() => setInstallHelp(false)}
            >
              CONTINUE IN BROWSER <HudIcon name="right" />
            </button>
          </div>
        )}
        {notice &&
          !watchingReplay &&
          mode !== "race" &&
          mode !== "countdown" && (
            <div className={styles.notice} role="status">
              {notice}
            </div>
          )}
        {showLoadingUI && !showingArtwork && (
          <PreparationBar
            step={preparing ? quotes[loadingSeed % quotes.length] : ""}
            onCancel={() => api.current?.cancelPreparation()}
          />
        )}
        {showingArtwork && (
          <GarageLoader
            compact={garageShown}
            selection={selection}
            seed={loadingSeed}
          />
        )}
        {!ready && error && (
          <div className={styles.overlay}>
            <h2>{error || "Sculpting the stage…"}</h2>
          </div>
        )}
        {!touring && !showingArtwork && ready && garageShown && mode === "garage" && (
          <GarageMenu
            selected={selected}
            selection={selection}
            driver={driver}
            placeLabel={placeLabel}
            preparing={Boolean(preparing)}
            loadingCar={loadingCar}
            openModes={(button) => {
              setupReturn.current = button;
              setEvents(true);
            }}
            openCars={(button) => {
              setupReturn.current = button;
              menus.setCarPanel(true);
            }}
            setDriver={setDriver}
            saveDriver={saveDriver}
            openSetup={(button) => {
              setupReturn.current = button;
              setSetupPanel(true);
            }}
            start={() => void api.current?.requestStart()}
          />
        )}

        {mode === "celebrating" && (
          <FinishBanner report={report} time={result?.time ?? stats.time} />
        )}
        {(mode === "race" || mode === "countdown") && (
          <>
            {song && audioPlaying && music && volume > 0 && (
              <div key={song} className={styles.song} data-playing-track="">
                ♫ {song}
              </div>
            )}
            {
              <HudRead store={hud}>
                {(stats) => (
                  <Instruments
                    freePlay={!!yard}
                    stats={stats}
                    best={best ?? 0}
                    practice={practice.length > 0}
                    checkpoint={mode === "race" ? mobileCheckpoint : undefined}
                    notice={notice}
                    recover={() => {
                      api.current?.resetPosition();
                      host.current?.focus({ preventScroll: true });
                    }}
                  />
                )}
              </HudRead>
            }
            {api.current && <DrivePad world={api.current} />}
          </>
        )}
        {mode === "countdown" && (
          <HudRead store={hud}>
            {(stats) => (
              <div className={styles.count} data-countdown={"true"}>
                {stats.count > 3 ? (
                  <span style={{ fontSize: 28 }}>{"GET READY"}</span>
                ) : stats.count > 0 ? (
                  stats.count
                ) : (
                  "GO!"
                )}
              </div>
            )}
          </HudRead>
        )}
        {mode === "paused" && !editingPractice && (
          <PauseMenu
            selection={selection}
            time={stats.time}
            resume={() => api.current?.pause()}
            restart={() => api.current?.start()}
            mainMenu={mainMenu}
            openControls={() => setSettingsPanel(true)}
            openPractice={openPractice}
            openBoards={() => setAllBoards(true)}
          />
        )}
        {watchingReplay && (
          <HudRead store={hud}>
            {(stats) => <Speedometer stats={stats} replay />}
          </HudRead>
        )}
        {watchingReplay && (
          <div data-rally-menu="true" data-replay-view="true">
            <button
              type="button"
              data-menu-default
              onClick={() => showReplay(false)}
            >
              <HudIcon name="left" /> Back to results
            </button>
            {
              <button
                type="button"
                data-camera-switch
                aria-pressed={cinematic}
                aria-label={cinematic ? "Trackside camera" : "Overhead camera"}
                onClick={() => {
                  if (api.current) api.current.cinematic = !cinematic;
                  setCinematic(!cinematic);
                }}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                  <rect x="2" y="8" width="13" height="11" rx="2" />
                  <path d="M15 11.5 22 8v11l-7-3.5M5 4h7" />
                </svg>
                {cinematic ? "Trackside" : "Overhead"}
              </button>
            }
            {api.current && (
              <HudRead store={hud}>
                {(s) =>
                  api.current ? (
                    <ReplayTools world={api.current} clock={s.playhead ?? 0} />
                  ) : null
                }
              </HudRead>
            )}
          </div>
        )}
        {mode === "finished" && !watchingReplay && replayEnabled && (
          <div
            className={styles.replayFrame}
            data-replay-overlay={""}
            aria-hidden="true"
          >
            <b>▶ {"Replay"}</b>
          </div>
        )}
        {briefing && (
          <Championship
            times={briefing.times}
            previous={briefing.previous}
            status={briefing.status}
            exit={() => {
              championship.current = false;
              setBriefing(null);
              if (briefing.status === "failed") changeStage(selection);
            }}
            launch={() => {
              if (briefing.status === "failed")
                changeStage(selection, {
                  car: selected,
                  cup: true,
                  times: briefing.times,
                  previous:briefing.previous,
                });
              else if (briefing.status === "ready")
                void api.current?.requestStart();
            }}
          />
        )}
        {finale && report && (
          <Championship
            diagnostics={performanceVisible ? api.current?.performanceSession : undefined}
            times={report.times}
            saving={save?.status === "saving"}
            previous={report.previous}
            retryStage={retryStage}
            keptTime={report.keptTime}
            personalBest={report.personalBest}
            sync={save?.status}
            retry={()=>{if(result)void results.publish(result)}}
            exit={mainMenu}
            launch={() => setTourResults(false)}
            victory={victory}
          />
        )}
        {mode === "finished" && !watchingReplay && !touring && (
          <RaceResults
            world={api.current}
            result={result}
            report={report}
            save={save}
            driver={alias.current}
            best={best}
            selection={selection}
            carName={car.name}
            time={stats.time}
            preparing={Boolean(preparing)}
            retryStage={retryStage}
            nextStage={Boolean(nextStage)}
            complete={complete}
            race={() => {
              if (complete) {
                setTourResults(true);
                return;
              }
              if (nextStage && report) {
                mainMenu();
                changeStage(presets[nextStage.name], {
                  car: selected,
                  cup: true,
                  times: report.times,
                  previous:report.previous,
                });
              } else {
                if (report?.advanced) championship.current = false;
                void api.current?.requestStart();
              }
            }}
            watchReplay={() => showReplay(true)}
            openBoard={() => setLeaderboard(true)}
            mainMenu={mainMenu}
            publishTime={results.publish}
          />
        )}

        {
          <div
            className={styles.codriverSubtitle}
            data-call={"true"}
            role="status"
            style={{
              visibility: mode === "race" && cue ? "visible" : "hidden",
            }}
          >
            <small>
              <HudIcon name="headset" /> {"Co-driver"}
            </small>
            {cue}
          </div>
        }
        {menus.carPanel && (
          <CarPicker
            selected={selected}
            close={() => menus.setCarPanel(false)}
            choose={(index) => {
              if (index !== selected) api.current?.choose(index);
              menus.setCarPanel(false);
            }}
          />
        )}
        {setupPanel && (
          <RaceSetup
            changeStage={changeStage}
            selection={selection}
            editingPractice={editingPractice}
            unchanged={selection === practiceOriginal.current}
            closeSetup={closeSetup}
            openOptions={openOptions}
            ghostSource={ghostSource}
          />
        )}
        {optionPanel && (
          <SetupOptions
            optionPanel={optionPanel}
            selection={selection}
            changeStage={changeStage}
            closeOptions={closeOptions}
            ghostSource={ghostSource}
            ghostStatus={ghostStatus}
            chooseGhost={(source) => {
              setGhostSource(source);
              setGhostShown(true);
              api.current?.setGhost(source);
            }}
          />
        )}
        {events && (
          <Events
            car={selected}
            selection={selection}
            single={() => {
              setEvents(false);
              if (selection.yard) changeStage(presets.Finland);
              setSetupPanel(true);
            }}
            close={() => setEvents(false)}
            launch={(stage, car, cup) => {
              setEvents(false);
              if (cup && destination(stage)?.name === locations[0].name)
                api.current?.performanceSession?.newTour();
              changeStage(stage, { car, cup });
            }}
          />
        )}
        {settingsPanel && (
          <div className={styles.optionScrim}>
            <div
              className={styles.optionPanel}
              role="dialog"
              aria-modal="true"
              aria-label="Control"
              data-rally-menu="true"
            >
              <header>
                <h2>Control</h2>
                <button
                  aria-label="Close control"
                  onClick={() => setSettingsPanel(false)}
                >
                  ×
                </button>
              </header>
              <div className={styles.stageChoices}>
                <button aria-pressed={codriver} onClick={toggleCodriver}>
                  <small>
                    <HudIcon name="headset" /> {"Co-driver"}
                  </small>
                  <strong>
                    {!hasCodriver(selection.stage)
                      ? "Rally only"
                      : codriver
                        ? "On"
                        : "Off"}
                  </strong>
                </button>
                {
                  <button
                    aria-pressed={music}
                    onClick={() => {
                      api.current?.setMusic(!music);
                      setMusic(!music);
                    }}
                  >
                    <small>
                      <HudIcon name="sound" /> Music
                    </small>
                    <strong>{music ? "On" : "Off"}</strong>
                  </button>
                }
                <button
                  onClick={changeGraphics}
                  aria-label={`Graphics: ${graphics}. Change quality`}
                >
                  <small>
                    <HudIcon name="screen" /> {"Graphics"}
                  </small>
                  <strong>
                    {graphics === "low"
                      ? "Performance"
                      : graphics[0].toUpperCase() + graphics.slice(1)}
                  </strong>
                </button>
                <button
                  aria-pressed={screenWeather}
                  onClick={toggleScreenWeather}
                >
                  <small>
                    <HudIcon name="screen" /> {"Snow & mist"}
                  </small>
                  <strong>{screenWeather ? "On" : "Off"}</strong>
                </button>
              </div>
              <div className={styles.secondaryTiles}>
                <button data-sound-toggle onClick={toggleSound}>
                  <HudIcon name={muted ? "muted" : "sound"} />
                  {muted ? "Sound off" : "Sound on"}
                </button>
                <button
                  onClick={() => {
                    api.current?.toggleReplay();
                    setReplayEnabled(Boolean(api.current?.replayEnabled));
                  }}
                >
                  <HudIcon name="replay" />
                  Replay {replayEnabled ? "on" : "off"}
                </button>
                <button onClick={toggleFullscreen}>
                  <HudIcon name={nativeFullscreen ? "contract" : "expand"} />
                  {nativeFullscreen ? "Exit fullscreen" : "Fullscreen"}
                </button>
              </div>
              <section
                className={styles.controlFeedback}
                aria-label="Steering and feedback"
              >
                {
                  <label className={styles.controlRange}>
                    Music volume <strong>{Math.round(volume * 100)}%</strong>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={volume}
                      onChange={(e) => {
                        setVolume(+e.target.value);
                        api.current?.setMusicVolume(+e.target.value);
                      }}
                    />
                  </label>
                }
                <label className={styles.controlRange}>
                  Steering sensitivity{" "}
                  <strong>{controls.sensitivity.toFixed(2)}×</strong>
                  <input
                    type="range"
                    min="0.5"
                    max="1.5"
                    step={0.05}
                    value={controls.sensitivity}
                    onChange={(e) =>
                      setControls((c) => ({
                        ...c,
                        sensitivity: Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <div className={styles.feedbackActions}>
                  <button
                    disabled={hapticSupport === "unavailable"}
                    aria-pressed={controls.haptics}
                    onClick={() =>
                      setControls((c) => ({ ...c, haptics: !c.haptics }))
                    }
                  >
                    {hapticSupport === "controller"
                      ? "Controller rumble"
                      : hapticSupport === "device"
                        ? "Device vibration"
                        : "Haptics unavailable"}
                    {hapticSupport !== "unavailable"
                      ? `: ${controls.haptics ? "On" : "Off"}`
                      : ""}
                  </button>
                  <button
                    disabled={hapticSupport === "unavailable"}
                    onClick={() => void testHaptics().then(setHapticMessage)}
                  >
                    Test feedback
                  </button>
                </div>
                {hapticMessage && <p role="status">{hapticMessage}</p>}
                <p>
                  Vibration needs a supported browser or controller. iPhone/iPad
                  browsers do not support device vibration.
                </p>
                {
                  <button
                    className={styles.diagnostics}
                    aria-pressed={performanceVisible}
                    onClick={() => {
                      api.current?.showPerformance(!performanceVisible);
                      setSilentReport(false);
                      setCopyStatus("");
                      setPerformanceVisible(!performanceVisible);
                    }}
                  >
                    {silentReport
                      ? "Stop diagnostics"
                      : performanceVisible
                        ? "Frame rate on"
                        : "Frame rate off"}
                  </button>
                }
                {performanceVisible && (
                  <details className={styles.frameReport}>
                    <summary>Race performance</summary>
                    <p>
                      Championship stages appear first, followed by other recent runs.
                      P95 is the frame time 95% of
                      frames met. Stalls took over 50 ms. Lean shows the share
                      of frames with reduced effects. Stopping diagnostics or
                      leaving the page clears the report.
                    </p>
                    <pre>
                      {api.current?.performanceSession?.report() ||
                        "Drive a stage to record frame times."}
                    </pre>
                    <button
                      className={styles.diagnostics}
                      onClick={async () => {
                        const report =
                          api.current?.performanceSession?.report();
                        if (!report)
                          return setCopyStatus("Drive a stage first.");
                        try {
                          await navigator.clipboard.writeText(report);
                          setCopyStatus("Report copied");
                        } catch {
                          setCopyStatus("Select the report above to copy it.");
                        }
                      }}
                    >
                      Copy report
                    </button>
                    <span role="status">{copyStatus}</span>
                  </details>
                )}
                {
                  <a
                    className={styles.credits}
                    href="/rally-v2/music.txt"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Music credits ↗
                  </a>
                }
                <div className={styles.controlReset}>
                  <button onClick={() => setControls({ ...seasonalDefaults })}>
                    Reset controls
                  </button>
                  <small>
                    Normal sensitivity · Haptics off
                    <br />
                    Records stay saved.
                  </small>
                </div>
              </section>
            </div>
          </div>
        )}
        {allBoards && (
          <Standings
            selection={selection}
            presets={presets}
            stage={selection.region ?? selection.stage}
            onClose={() => setAllBoards(false)}
          />
        )}
        {leaderboard && (
          <Leaderboard
            onChallenge={
              mode !== "paused"
                ? (run, name) => {
                    mainMenu();
                    if (!api.current) return;
                    api.current.challenge = { run, name };
                    api.current.ghostVisible = true;
                    setGhostShown(true);
                    setGhostSource("rival");
                    changeStage(selection, { car: run.car, cup: false });
                  }
                : undefined
            }
            key={save?.status}
            selection={selection}
            onClose={() => setLeaderboard(false)}
          />
        )}
      </div>
      <div className={styles.below}>
        <div>
          <span className={styles.tag}>{"How to drive"}</span>
          <p>
            <a
              href="/rally-v2/audio/audio-credits.txt"
              target="_blank"
              rel="noreferrer"
            >
              Engine audio credits <HudIcon name="next" />
            </a>
          </p>
          {!standalone && (
            <p>
              <button
                className={styles.installLink}
                onClick={() => {
                  setExpanded(true);
                  api.current?.blur();
                  setInstallHelp(true);
                }}
              >
                Play as a Home Screen app <HudIcon name="next" />
              </button>
            </p>
          )}
          <p>
            <b>Keyboard</b> · WASD / arrows to drive · Space to slide · R to
            recover · G ghost · Esc to pause
          </p>
          <p>
            <b>PS5 controller</b> · Left stick steers · R2 throttle · L2 brake ·
            Cross handbrake · Triangle recover · Square ghost · Options pause
          </p>
          <small>
            On phone or iPad, rotate to landscape and tap Fullscreen for the
            best view. For a controller, connect by USB or Bluetooth and press a
            button. Times are saved on this device.
          </small>
        </div>
      </div>
    </div>
  );
}
