/* eslint-disable @next/next/no-img-element -- Locally captured, pre-sized WebP previews need no image service. */
"use client";
import {stageVehicle,hasCodriver} from './stages';
import {useModalViewport,useModalIsolation} from "./modal-viewport";
import {ReplayTools,ShareResult} from "../rally-v2/replay-tools";
import {Events} from "../rally-v2/events";
import {FinishBanner,MedalTimes,Podium} from "../rally-v2/podium";
import {recordFinish} from "../rally-v2/competition";
import {courseWeather,weatherDetail,locations,quotes,destination,regions,presets,sandbox} from "../rally-v2/destinations";
import {RouteEditor,SetupArt} from "../rally-v2/route-editor";
import {PreparationBar} from './preparation-bar';
import {SelectionCard} from "./selection-card";
import {previewImage} from "./preview-manifest";
import {HudStore,HudRead} from "./hud-store";
import {FriendRaces} from "./friend-races";
import { useEffect, useRef, useState } from "react";


import {defaultControls,readControls,currentHaptics,testHaptics,type HapticCapability,type ControlSettings} from "./controls";
import {Standings} from "./standings";
import { cars, formatTime, type Mode } from "./data";
import styles from "./rally.module.css";
import { boardKey, isCircuit, lapCount, routeLength, stages, initialStage, stageDefinition, trackName, trackNames, trackNumber, weatherNames, stageTimes, timeNames, timeOfDay, timesOfDay, type TimeOfDay, type StageSelection, type Weather } from "./stages";
import { driverAlias, recordTime, validAlias } from "../rally-v2/score";
import { Leaderboard, type RaceResult } from "./leaderboard";
import { HudIcon } from "./ui";
import { reasonText, type CheckpointNotice, type RunReason } from "./checkpoints";
import type { GhostSource } from "./replay";
type Edition = {
  presets: Record<string, StageSelection>;
  GarageLoader: typeof import("../rally-v2/four-seasons").GarageLoader;
  DrivePad: typeof import("../rally-v2/drive-pad").DrivePad;
  Speedometer: typeof import("../rally-v2/instruments").Speedometer;
  Instruments: typeof import("../rally-v2/instruments").Instruments;
  PauseGlass: typeof import("../rally-v2/instruments").PauseGlass;
  Presentation: typeof import("../rally-v2/presentation").SeasonalPresentation;
  SeasonSelect: React.ComponentType<{selection:StageSelection;change:(s:StageSelection)=>void}>;
  initial: StageSelection;
  preview: (stage:string)=>string|undefined;
};
const seasonalDefaults:ControlSettings={...defaultControls,sensitivity:1.05};
export function RallyGame({immersive=false,edition}:{immersive?:boolean;edition?:Edition}={}) {
  const label=(text:string)=>edition?text:text.toUpperCase();
  const prefix=edition?"rally2:":"";
  const SeasonSelect=edition?.SeasonSelect;
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<HTMLDivElement>(null);
  const hadNativeFullscreen = useRef(false);
  const [nativeFullscreen,setNativeFullscreen]=useState(false);
  useModalViewport(game);useModalIsolation(game);
  const [inRoom,setInRoom]=useState(false);
  const [loadingCar,setLoadingCar]=useState(!!edition);
  const [garageShown,setGarageShown]=useState(false);
  const [preparing,setPreparing]=useState("");
  const [friendsOpen,setFriendsOpen]=useState(0);
  const [driverView,setDriverView]=useState(false);
  const toggleCamera=()=>{api.current?.toggleCamera();setDriverView(api.current?.driverCamera?.enabled??false);};
  const [codriver,setCodriver]=useState(true);
  const [subtitle,setSubtitle]=useState("");
  const [hapticSupport,setHapticSupport]=useState<HapticCapability>('unavailable');
  const [hapticMessage,setHapticMessage]=useState("");
  const toggleCodriver=()=>{api.current?.toggleCodriver();setCodriver(api.current?.codriverEnabled??true);};
  useEffect(()=>{const refresh=()=>setHapticSupport(currentHaptics());refresh();const timer=window.setInterval(refresh,1000);return ()=>window.clearInterval(timer);},[]);
  const [expanded, setExpanded] = useState(immersive);
  const [installHelp, setInstallHelp] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [audioPlaying,setAudioPlaying]=useState(false);
  const [performanceVisible,setPerformanceVisible]=useState(false);
  const [song,setSong]=useState("");
  const [volume,setVolume]=useState(.8);
  const [music,setMusic]=useState(true);
  const [audioBusy, setAudioBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const api = useRef<import("./world").RallyWorld | null>(null);
  const [selected, setSelected] = useState(0);
  const [selection, setSelection] = useState<StageSelection>({...(edition?.initial??initialStage)});
  const [events,setEvents]=useState(false);
  const championship=useRef(false);
  const [report,setReport]=useState<ReturnType<typeof recordFinish>>();
  const [allBoards,setAllBoards]=useState(false);
  const [settingsPanel,setSettingsPanel]=useState(false);
  const setupReturn=useRef<HTMLButtonElement|null>(null);
  const [setupPanel,setSetupPanel]=useState(false);
  const defaults=edition?seasonalDefaults:defaultControls;
  const [controls,setControls]=useState<ControlSettings>(defaults);
  const [loadedControls,setLoadedControls]=useState(false);
  useEffect(()=>{
    try{setControls(loadControls(prefix,!!edition));}catch{}
    setLoadedControls(true);
  },[prefix,edition]);
  useEffect(()=>{
    if(!loadedControls)return;
    if(api.current)api.current.controls=controls;
    const saved=edition?{...controls,version:2}:controls;
    try{localStorage.setItem(prefix+"rally-controls",JSON.stringify(saved));}catch{}
  },[controls,prefix,loadedControls,edition]);
  const [leaderboard, setLeaderboard] = useState(false);
  const alias=useRef("");
  const [driver,setDriver]=useState("");
  useEffect(()=>{if(edition){alias.current=driverAlias();setDriver(alias.current);}},[edition]);
  const [save,setSave]=useState<{attempt:RaceResult;status:"saving"|"saved"|"failed"|"offline"}>();
  const publishTime=(attempt:RaceResult)=>{
    setSave({attempt,status:"saving"});
    void recordTime(attempt,alias.current).then(async saved=>{
      const retryable=await attempt.run;
      setSave(current=>current?.attempt===attempt?{attempt,status:saved?"saved":retryable?"failed":"offline"}:current);
    });
  };
  const [result, setResult] = useState<RaceResult|null>(null);
  const run = useRef<Promise<string|null>>(Promise.resolve(null));
  const [mode, setMode] = useState<Mode>("garage");
  const [ghostSource,setGhostSource]=useState<GhostSource>("personal");
  const [ghostStatus,setGhostStatus]=useState("");
  const [ghostShown,setGhostShown]=useState(true);
  const [ready, setReady] = useState(false);
  useEffect(()=>{if(!ready||mode!=='garage')return;const timer=setTimeout(()=>void api.current?.prepareRace(),200);return()=>clearTimeout(timer);},[ready,selected,selection,ghostSource,mode]);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [replayEnabled,setReplayEnabled]=useState(true);
  const [watchingReplay, setWatchingReplay] = useState(false);
  const [cinematic,setCinematic]=useState(true);
  const wasWatching = useRef(false);
  const showReplay = (watch: boolean) => {
    if(api.current)api.current.cinematic=cinematic;
    if (api.current?.setReplayView(watch)) setWatchingReplay(watch);
  };
  const [graphics,setGraphics]=useState<import('./miniature').Graphics>('high');
  const changeGraphics=()=>{const levels:import('./miniature').Graphics[]=['auto','low','balanced','high','ultra'];const next=edition?levels[(levels.indexOf(graphics)+1)%levels.length]:graphics==='auto'?'high':graphics==='high'?'low':'auto';setGraphics(next);api.current?.setGraphics(next);};
  const [screenWeather,setScreenWeather]=useState(true);
  useEffect(()=>{try{setScreenWeather(localStorage.getItem(prefix+"rally-screen-weather")!=="off");}catch{}},[prefix]);
  const toggleScreenWeather=()=>{setScreenWeather(on=>{try{localStorage.setItem(prefix+"rally-screen-weather",on?"off":"on");}catch{}return !on;});};
  const [checkpointNotices,setCheckpointNotices]=useState<CheckpointNotice[]>([]);
  const [practice,setPractice]=useState<RunReason[]>([]);
  const [optionPanel,setOptionPanel]=useState<'stage'|'weather'|'direction'|'ghost'|'time'|'track'|'laps'|'editor'|null>(null);
  const optionOpener=useRef<HTMLButtonElement|null>(null);
  const menuAction=useRef<(action:'next'|'previous'|'activate'|'back'|'left'|'right')=>void>(()=>{});
  const hud=useRef(new HudStore()).current;
  const stats=hud.value;
  const [best, setBest] = useState<number | null>(null);
  useEffect(() => {
    const surface = game.current;
    if (!surface) return;
    // Native non-passive touch events cancel iOS long-press selection early.
    // Limit cancellation to held driving controls so normal menu taps still work.
    const preventHold = (event: TouchEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-driving-control]")) return;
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
    import("./world")
      .then(({ RallyWorld }) => {
        if (disposed || !host.current) return;
        api.current = new RallyWorld(host.current, {
          preparation:setPreparing,
          track:setSong,
          vehicleLoading:busy=>{
            setLoadingCar(busy);
            if(!busy)setGarageShown(true);
          },
          subtitle:setSubtitle,
          stats: hud.set,
          start: () => {
            setLeaderboard(false);setResult(null);setReport(undefined);setSave(undefined);
            const world=api.current;
            run.current=fetch('/api/rally/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...(edition?{edition:"v2"}:{}),selection:world?.selection,car:world?.selected,...(edition&&championship.current?{championship:true}:{})})}).then(async response=>response.ok?(await response.json()).run:null).catch(()=>null);
          },
          finish: (time,trace,replay,eligibility) => {
            const attempt={time,trace,replay,...eligibility,penalty:api.current?.recoveryPenalty??0,run:run.current};
            const w=api.current;
            setReport(edition&&w&&eligibility.eligible&&trace.length?recordFinish(w,time,trace,championship.current):undefined);
            setResult(attempt);
            if(edition && eligibility.eligible && trace.length)publishTime(attempt);
          },
          checkpoints:setCheckpointNotices,
          practice:setPractice,
          menu:action=>menuAction.current(action),
          ghost: setGhostStatus,
          ghostVisibility: setGhostShown,
          mode: next=>{
            if(next!=="finished") setWatchingReplay(false);
            if(edition&&(next==="garage"||next==="countdown"))setNotice("");
            setMode(next);
          },
          pad: setNotice,
          select: setSelected,
          best: setBest,
          audioPlayback:setAudioPlaying,
          audioError: () => setNotice("Sound couldn't start. Tap again to retry."),
        },edition ? new edition.Presentation(edition.initial) : undefined);
        try{api.current.controls=loadControls(prefix,!!edition);}catch{}
        setGhostSource(api.current.ghostSource);setSelection({...api.current.selection});
        setCodriver(api.current.codriverEnabled);setDriverView(api.current.driverCamera?.enabled??false);
        setMuted(api.current.muted);setReplayEnabled(api.current.replayEnabled);
        setGraphics(api.current.miniature.graphics);
        setMusic(api.current.musicEnabled);setVolume(api.current.musicVolume);
        setReady(true);
      })
      .catch(() =>
        setError(
          "The 3D stage could not load. Please try a browser with WebGL enabled.",
        ),
      );
    return () => {
      disposed = true;
      api.current?.dispose();
      api.current = null;
    };
  }, [hud,edition,prefix]);
  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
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
    const next = !muted && (audioPlaying || mode==='paused');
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
  const touchButton = (key: string, label: React.ReactNode, name: string) => (
    <button
      key={key}
      data-driving-control="true"
      aria-label={name}
      onPointerDownCapture={event=>{if(!(event.target as HTMLElement).closest("[data-sound-toggle]"))api.current?.unlockAudio();}}
        onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.held="true";
        if(api.current)api.current.touchActive=event.pointerType==="touch";
        api.current?.keys.add(key);
      }}
      onPointerUp={e => {api.current?.unlockAudio();delete e.currentTarget.dataset.held;api.current?.keys.delete(key);}}
      onPointerCancel={e => {delete e.currentTarget.dataset.held;api.current?.keys.delete(key);}}
      onLostPointerCapture={e => {delete e.currentTarget.dataset.held;api.current?.keys.delete(key);}}
    >
      {label}
    </button>
  );
  // Display priority only: the notification manager retains its original expiry times.
  const mobileCheckpoint = checkpointNotices.filter(n=>n.outcome==='missed').sort((a,b)=>b.id-a.id)[0]
    ?? checkpointNotices.reduce<CheckpointNotice | undefined>((latest,n)=>!latest||n.id>latest.id?n:latest,undefined);
  const car = cars[selected];
  const stage = stageDefinition(selection);
  const yard=edition && selection.yard;
  const place=edition && !yard ? destination(selection):undefined;
  const region=selection.region && regions[selection.region];
  const placeLabel=yard?"Sandbox":place?.name??stage.name;
  const routes=region?.names??trackNames[selection.stage];
  const conditions=yard?Object.keys(weatherNames) as Weather[]:edition?courseWeather(selection):stage.conditions;
  const daylight=region?.times??stageTimes(selection.stage);
  const selectionChange=useRef(0);
  const loadingQuote=quotes[(selected+selectionChange.current)%quotes.length];
  const editingPractice=!!yard && mode==="paused" && setupPanel;
  const practiceOriginal=useRef<StageSelection|null>(null);
  const openPractice=()=>{
    practiceOriginal.current=selection;
    if(api.current?.mode==="race")api.current.pause();
    setSetupPanel(true);
  };
  const closeSetup=()=>{
    const original=practiceOriginal.current;
    practiceOriginal.current=null;
    setSetupPanel(false);
    if(!original)return;
    const world=api.current;
    if(!world || world.mode!=="paused")return;
    if(selection===original){world.pause();return;}
    const keepPosition=selection.stage===original.stage && selection.yard===original.yard && selection.reverse===original.reverse;
    const position=world.vehicle.position.clone(), angle=world.angle;
    world.garage();
    world.configure(selection);
    void world.requestStart().then(()=>{
      if(keepPosition && world.mode==="race" && world.selection.yard===selection.yard){
        world.vehicle.position.copy(position);
        world.angle=angle;
        world.vehicle.rotation.y=angle;
      }
    });
  };
  const changeStage = (next: StageSelection, event?:{car:number;cup:boolean}) => {
    championship.current=event?.cup??false;
    next=isCircuit(next)?{...next,laps:next.laps??3,circuitVersion:2}:{...next,laps:undefined,circuitVersion:undefined};
    if(editingPractice){setSelection(next);return;}
    const change=++selectionChange.current;setPreparing("Preparing scene…");setSelection(next);setResult(null);
    requestAnimationFrame(()=>setTimeout(()=>{if(change!==selectionChange.current||!api.current)return;api.current.configure(next);if(event){if(api.current.selected!==event.car)api.current.choose(event.car);void api.current.requestStart();}else void api.current.prepareRace();},0));
    try{localStorage.setItem(prefix+"rally-time-of-day",timeOfDay(next));}catch{}
  };
  const mainMenu=()=>{if(api.current){api.current.challenge=undefined;setGhostSource(api.current.ghostSource);}championship.current=false;setEvents(false);setSettingsPanel(false);setAllBoards(false);setLeaderboard(false);setOptionPanel(null);setResult(null);setSave(undefined);run.current=Promise.resolve(null);api.current?.garage();};
  const openOptions=(panel:NonNullable<typeof optionPanel>,button:HTMLButtonElement)=>{optionOpener.current=button;setOptionPanel(panel);};
  const closeOptions=()=>{setOptionPanel(null);requestAnimationFrame(()=>optionOpener.current?.focus());};
  const optionTitle=optionPanel==="editor"?"Build a track":optionPanel==="stage"&&edition?"Destination":optionPanel==="track"&&yard?"Terrain":optionPanel==='laps'?'Race laps':optionPanel==='track'?'Choose track':optionPanel==='time'?'Time of day':optionPanel==='stage'?'Choose stage':optionPanel==='weather'?'Choose weather':optionPanel==='direction'?'Route direction':'Ghost rival';
  const options=optionPanel==="stage"&&edition?[...Object.entries(presets).map(([value,p])=>({value,label:value,detail:destination(p)!.area,selected:value===placeLabel})),{value:"Sandbox",label:"Sandbox",detail:"Untimed free play",selected:!!yard}]
    :optionPanel==="track"&&yard?stages.filter(s=>!isCircuit({stage:s.id})).map(s=>({value:s.id,label:s.surface,detail:s.name,selected:s.id===selection.stage}))
    :optionPanel==='laps'?([1,3,5] as const).map(n=>({value:String(n),label:`${n} ${n===1?'lap':'laps'}`,detail:'Separate records and ghosts',selected:lapCount(selection)===n})):optionPanel==='track'?routes.map((name,i)=>({value:String(i+1),label:name,detail:isCircuit(selection)?'Closed circuit':'Point-to-point rally',selected:trackNumber(selection)===i+1})):optionPanel==='time'?daylight.map(t=>({value:t,label:timeNames[t],detail:place?place.area+' · '+place.clock[timesOfDay.indexOf(t)]:t==='night'?'Moonlight and headlights':t==='midday'?'Bright skies':t==='sunrise'?'First light':'Golden hour',selected:timeOfDay(selection)===t})):optionPanel==='stage'?stages.filter(s=>!edition||!isCircuit({stage:s.id})).map(s=>({value:s.id,label:s.name,detail:s.surface,selected:selection.stage===s.id})):
    optionPanel==='weather'?conditions.map(w=>({value:w,label:weatherNames[w],detail:edition?weatherDetail[w]:w==='clear'?'Open skies':w==='fog'||w==='haze'?'Reduced visibility':'Changing conditions',selected:selection.weather===w})):
    optionPanel==='direction'?[{value:'forward',label:'Forward',detail:'Original route',selected:!selection.reverse},{value:'reverse',label:'Reverse',detail:'Same stage, other direction',selected:selection.reverse}]:
    [{value:'off',label:'Off',detail:'Just you and the stage',selected:ghostSource==='off'},{value:'personal',label:'My best',detail:'Your fastest clean run on this device',selected:ghostSource==='personal'},{value:'leader',label:'Leaderboard best',detail:'Fastest submitted run · same car and conditions',selected:ghostSource==='leader'},...(edition?[{value:'rival',label:'Next rival',detail:'One place above your all-time rank · same car and conditions',selected:ghostSource==='rival'}]:[])];
  const previewSelection=(value:string):StageSelection=>{
    switch(optionPanel){
      case "stage":return presets[value]??selection;
      case "track":return yard?{...selection,stage:value as StageSelection["stage"]}:{...selection,track:Number(value) as 1|2|3};
      case "weather":return {...selection,weather:value as Weather};
      case "time":return {...selection,timeOfDay:value as TimeOfDay};
      default:return selection;
    }
  };
  const selectOption=(value:string)=>{
    if(optionPanel==="stage"&&edition)changeStage(value==="Sandbox"?sandbox():{...presets[value]});
    else if(optionPanel==='stage')changeStage({...selection,stage:value as StageSelection['stage'],weather:'clear',timeOfDay:value==='neon'?'night':value==='mx'?'midday':timeOfDay(selection),track:1});
    if(optionPanel==='laps')changeStage({...selection,laps:Number(value) as 1|3|5,circuitVersion:2});
    if(optionPanel==="track"&&yard)changeStage({...selection,stage:value as StageSelection["stage"]});
    else if(optionPanel==='track')changeStage({...selection,track:Number(value) as 1|2|3});
    if(optionPanel==='time')changeStage({...selection,timeOfDay:value as TimeOfDay});
    if(optionPanel==='weather')changeStage({...selection,weather:value as Weather});
    if(optionPanel==='direction')changeStage({...selection,reverse:value==='reverse'});
    if(optionPanel==='ghost'){setGhostSource(value as GhostSource);setGhostShown(true);api.current?.setGhost(value as GhostSource);}
    closeOptions();
  };
  menuAction.current=action=>{
    if(action==='back'){
      if(watchingReplay){showReplay(false);return;}
      const nestedBack=game.current?.querySelector<HTMLButtonElement>('[data-menu-back]');
      if(nestedBack){nestedBack.click();return;}
      if(api.current?.roomMenuOpen){api.current.onRoomBack?.();return;}
      if(allBoards)setAllBoards(false);else if(optionPanel)closeOptions();else if(setupPanel)closeSetup();else if(leaderboard)setLeaderboard(false);else if(settingsPanel)setSettingsPanel(false);else if(installHelp)setInstallHelp(false);else if(api.current?.mode==='paused')api.current.pause();else if(api.current?.mode==='finished')mainMenu();
      return;
    }
    const menus=game.current?.querySelectorAll<HTMLElement>('[data-rally-menu]');
    const menu=menus?.[menus.length-1];if(!menu)return;if(menu.dataset.carousel&&action!=='activate'){menu.querySelector<HTMLButtonElement>(action==='next'?'[data-carousel-next]':'[data-carousel-previous]')?.click();return;}
    const buttons=Array.from(menu.querySelectorAll<HTMLElement>('button:not(:disabled),summary,input,select,a[href],[data-time-list]')).filter(el=>el.getClientRects().length>0);
    if(!buttons.length)return;
    const current=buttons.indexOf(document.activeElement as HTMLElement);
    if(action==='activate'){
      const target=current<0?menu.querySelector<HTMLElement>('[data-menu-default]')||buttons[0]:buttons[current];
      target.focus();if(target.tagName==='BUTTON'||target.tagName==='A'||target.tagName==='SUMMARY')target.click();else if(target instanceof HTMLSelectElement){target.selectedIndex=(target.selectedIndex+1)%target.options.length;target.dispatchEvent(new Event('change',{bubbles:true}));}return;
    }
    if(buttons[current]?.hasAttribute('data-time-list')&&(action==='previous'||action==='next')){
      const list=buttons[current],down=action==='next';
      if(down?list.scrollTop+list.clientHeight<list.scrollHeight-1:list.scrollTop>1){
        list.scrollBy({top:(down?1:-1)*Math.max(60,list.clientHeight*.75)});return;
      }
    }
    if(edition && current>=0){
      const origin=buttons[current].getBoundingClientRect();
      const horizontal=action==='left'||action==='right', sign=action==='left'||action==='previous'?-1:1;
      const choices=buttons.map(el=>{
        const r=el.getBoundingClientRect(),x=r.left+r.width/2-origin.left-origin.width/2,y=r.top+r.height/2-origin.top-origin.height/2;
        const forward=sign*(horizontal?x:y),across=Math.abs(horizontal?y:x);
        return {el,score:forward>4?forward+across*2:Infinity};
      }).sort((a,b)=>a.score-b.score);
      if(Number.isFinite(choices[0].score)){choices[0].el.focus();return;}
      if(horizontal)return;
    }
    const next=current<0?(action==='next'?0:buttons.length-1):(current+(action==='next'?1:-1)+buttons.length)%buttons.length;
    buttons[next].focus();
  };
  useEffect(()=>{
    if(api.current)api.current.menuOpen=api.current.roomMenuOpen||Boolean(optionPanel||setupPanel||leaderboard||installHelp||events||allBoards||settingsPanel);
    const menus=game.current?.querySelectorAll<HTMLElement>('[data-rally-menu]');const menu=menus?.[menus.length-1];
    const returning = wasWatching.current && !watchingReplay;
    wasWatching.current = watchingReplay;
    const opener = returning ? menu?.querySelector<HTMLElement>('[data-watch-replay]') : null;
    if(!setupPanel && !events && setupReturn.current?.isConnected && mode==="garage"){
      // Wait until the dialog observer has removed inert from the garage.
      const trigger=setupReturn.current;
      const frame=requestAnimationFrame(()=>{
        trigger.focus({preventScroll:true});
        setupReturn.current=null;
      });
      return ()=>cancelAnimationFrame(frame);
    }
    (opener || menu?.querySelector<HTMLElement>('[data-menu-default]') || menu?.querySelector<HTMLElement>('button'))?.focus();
  },[mode,watchingReplay,optionPanel,setupPanel,leaderboard,installHelp,ready,garageShown,events,allBoards,settingsPanel]);
  // The turn panel stays on the nearest apex even during a compound voice call.
  const cue = edition && /left|right/i.test(subtitle)
    ? /crest/i.test(subtitle) ? "Crest" : /finish/i.test(subtitle) ? "To finish" : ""
    : subtitle;
  const checkpointHud=<div className={styles.checkpointStack} data-paused={mode==='paused'} aria-live="polite" aria-atomic="false">
          {checkpointNotices.map(n=><div key={n.id} data-mobile-visible={n.id===mobileCheckpoint?.id} className={`${styles.checkpointToast} ${n.outcome==='missed'?styles.missedToast:''}`} style={{animationDuration:`${n.duration}s`}}>
            <span className={styles.checkpointSymbol}>{n.outcome==='missed'?'!':'✓'}</span>
            <div><strong>{n.outcome==='missed'?'MISSED CHECKPOINT':'CHECKPOINT'} {String(n.checkpoints[0]).padStart(2,'0')}{n.checkpoints.length>1?`–${String(n.checkpoints.at(-1)).padStart(2,'0')}`:n.outcome==='accepted'?'/18':''}</strong><small>{n.outcome==='missed'?'Practice run':formatTime(n.time)}</small>{n.delta!==undefined&&<small className={n.delta<=0?styles.ahead:styles.behind}>≈ {n.delta<=0?'−':'+'}{Math.abs(n.delta).toFixed(2)} {n.delta<=0?'ahead':'behind'}</small>}</div>
          </div>)}
        </div>;
  return (
    <div className={`${styles.page} ${immersive?styles.immersivePage:""}`}>
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>MARK WHITLEY / POCKET RALLY V5</p>
          <h1>
            POCKET<span>RALLY.</span>
          </h1>
        </div>
        <div className={styles.stageInfo}>
          <b>{trackName(selection).toUpperCase()}</b>
          <span>{stage.surface} · {weatherNames[selection.weather]} · {(isCircuit(selection)?`${lapCount(selection)} laps · ${timeNames[timeOfDay(selection)]}`:timeNames[timeOfDay(selection)])} · {selection.reverse?"Reverse":"Forward"}</span>
        </div>
      </div>
      <div
        ref={game}
        data-stage={selection.stage}
        data-mode={mode}
        data-quality={edition?graphics:undefined}
        data-practice={practice.length>0}
        data-time={timeOfDay(selection)}
        data-steering={controls.steering}
        className={`${styles.game} ${expanded ? styles.expanded : ""}`}
        onPointerDownCapture={event=>{if(!(event.target as HTMLElement).closest("[data-sound-toggle]"))api.current?.unlockAudio();}}
        onContextMenu={(event) => event.preventDefault()}
        onClickCapture={event=>{if((event.target as HTMLElement).closest("[data-sound-toggle]"))return;api.current?.unlockAudio();const button=(event.target as HTMLElement).closest("button");if(button&&!button.hasAttribute("data-driving-control")&&!button.hasAttribute("data-start-cue"))api.current?.uiCue();}}
        onKeyDown={event=>{
          if(!(optionPanel||setupPanel||leaderboard||installHelp||events||allBoards||settingsPanel||mode==='garage'||mode==='paused'||mode==='finished'))return;
          if((event.target as HTMLElement).matches('input,select,textarea')&&!(event.key==='Tab'&&(event.target as HTMLElement).closest('[data-timing-board]')))return;
          if(edition && (event.key==="ArrowLeft"||event.key==="ArrowRight")){
            event.preventDefault();event.stopPropagation();menuAction.current(event.key==="ArrowLeft"?"left":"right");return;
          }
          if(event.key==='ArrowDown' ||event.key==='ArrowUp'){
            event.preventDefault();event.stopPropagation();menuAction.current(event.key==='ArrowDown'?'next':'previous');
          }
          if(event.key==='Tab' && (optionPanel||setupPanel||leaderboard||installHelp||events||allBoards||settingsPanel||mode==='paused')){
            event.preventDefault();const menus=game.current?.querySelectorAll<HTMLElement>('[data-rally-menu]');const menu=menus?.[menus.length-1];const items=Array.from(menu?.querySelectorAll<HTMLElement>('button:not(:disabled),summary,input,select,a[href],[data-time-list]')??[]).filter(el=>el.getClientRects().length);if(items.length){const index=items.indexOf(document.activeElement as HTMLElement);items[(index+(event.shiftKey?-1:1)+items.length)%items.length].focus();}
          }
        }}
      >
        <div
          ref={host}
          tabIndex={edition?-1:undefined}
          className={styles.canvas}
          aria-label={edition?"Pocket Rally V2 driving stage":"Isometric clay rally driving stage"}
        />
        {edition && mode!=="race" && (graphics==="high"||graphics==="ultra") && <edition.PauseGlass/>}
        {screenWeather && ((!edition && selection.weather==='rain') || ['snow','fog','haze'].includes(selection.weather)) && <div aria-hidden="true" className={`${styles.screenWeather} ${selection.weather==='rain'?styles.screenRain:selection.weather==='snow'?styles.screenSnow:styles.screenMist}`} data-paused={mode==='paused'}>
          {Array.from({length:selection.weather==='rain'?8:selection.weather==='snow'?12:3},(_,i)=><i key={i} style={{left:`${i%2===0?2+(i*7)%19:78+(i*7)%19}%`,animationDelay:`${-i*1.3}s`,animationDuration:`${selection.weather==='rain'?5+i%3:8+i%4}s`}}/>)}
        </div>}
        {!watchingReplay && !(edition&&mode==="celebrating") && <div className={styles.topbar} aria-label="Game controls" inert={!!edition&&!garageShown&&!error}>
          {(mode==='finished'||(!edition&&mode!=='garage'))&&<button aria-label={mode==='finished'?'Toggle background replay':'Toggle driver-seat camera'} title="Camera view" aria-pressed={mode==='finished'?replayEnabled:driverView} onClick={mode==='finished'?()=>{api.current?.toggleReplay();setReplayEnabled(Boolean(api.current?.replayEnabled));}:toggleCamera}><HudIcon name={mode==='finished'?'replay':'wheel'}/></button>}
          {yard && mode==="race" && <button data-mobile-control="true" data-practice-settings="" aria-label="Sandbox setup" title="Sandbox setup" onClick={openPractice}><HudIcon name="settings"/></button>}
          {(mode==='race'||mode==='countdown') && <><button data-mobile-control="true" aria-label="Control" title="Control" onClick={()=>{if(!api.current?.live)api.current?.pause();setSettingsPanel(true);}}><HudIcon name="wheel"/></button><button data-mobile-pause="true" aria-label="Pause" title="Pause" onClick={()=>api.current?.pause()}><HudIcon name="pause"/></button></>}
          {mode==='garage'&&<><button aria-label="Control" title="Control" onClick={()=>setSettingsPanel(true)}><HudIcon name="wheel"/></button>{edition&&<button title="Events" aria-label="Events" onClick={e=>{setupReturn.current=e.currentTarget;setEvents(true)}}><svg width="23" height="23" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#ffe000" strokeWidth="2" strokeLinejoin="round"><path d="M6 3h12v5a6 6 0 0 1-12 0zM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 3v6m-5 1h10"/></svg></button>}{<button aria-label="Leaderboards" title="Leaderboards" onClick={()=>setAllBoards(true)}><HudIcon name="list"/></button>}</>}
          <button data-sound-toggle disabled={!ready||audioBusy} aria-label={muted?'Enable sound':audioPlaying||mode==='paused'?'Mute sound':'Start sound'} title={muted?'Enable sound':audioPlaying||mode==='paused'?'Mute sound':'Sound'} aria-pressed={!muted&&(audioPlaying||mode==='paused')} onClick={toggleSound}><HudIcon name={muted?'muted':'sound'}/></button>
          <button aria-label={nativeFullscreen?'Exit fullscreen':'Fullscreen'} title={nativeFullscreen?'Exit fullscreen':'Fullscreen'} aria-pressed={nativeFullscreen} onClick={toggleFullscreen}><HudIcon name={nativeFullscreen?'contract':'expand'}/></button>
          {!inRoom && !yard && (mode==='race'||mode==='countdown') && ghostSource!=='off' && <button aria-label={ghostShown?'Hide ghost':'Show ghost'} title="Ghost · G" aria-pressed={ghostShown} onClick={()=>api.current?.toggleGhost()}><HudIcon name="ghost"/></button>}
        </div>}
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
              CONTINUE IN BROWSER <HudIcon name="right"/>
            </button>
          </div>
        )}
        {notice && !watchingReplay && mode!=='race' && mode!=='countdown' && (
          <div className={styles.notice} role="status">
            {notice}
          </div>
        )}
        {!edition && mode === "garage" && (
          <div className={styles.rotateHint}>
            ↻ Rotate to landscape for a wider track and bigger controls.
          </div>
        )}
        <PreparationBar step={edition && preparing?loadingQuote:preparing} onCancel={()=>api.current?.cancelPreparation()}/>
        {edition&&!error&&mode==="garage"&&(!ready||loadingCar)&&
          <edition.GarageLoader compact={garageShown} quote={loadingQuote}/>}
        {!ready && (!edition||error) && (
          <div className={styles.overlay}>
            <h2>{error || "Sculpting the stage…"}</h2>
          </div>
        )}
        {ready && (!edition||garageShown) && mode === "garage" && (
          <>
            <div className={styles.garageCopy} data-edition={edition?"seasons":undefined}><img src={edition?"/rally-v2/wordmark.svg":"/rally/pocket-rally-logo.svg"} alt={edition?"Pocket Rally V2":"Pocket Rally"}/>
            </div>
            <div className={styles.garage} data-season-garage={edition?"true":undefined} data-rally-menu="true">
              <div className={styles.garageScroll}>
              <div className={styles.carSelect}>
                <button
                  disabled={stageVehicle(selection.stage)!==null} aria-label="Previous car"
                  onClick={() => api.current?.choose(selected - 1)}
                >
                  <HudIcon name="left"/>
                </button>
                <div>
                  <span className={styles.eyebrow}>
                    {stageVehicle(selection.stage)!==null?'SPECIAL STAGE':`${car.year} / ${String(selected + 1).padStart(2,"0")} ${edition?"of":"OF"} 08`}
                  </span>
                  <h3>{car.name}</h3>
                  <p>{car.trait}</p>
                </div>
                <button
                  disabled={stageVehicle(selection.stage)!==null} aria-label="Next car"
                  onClick={() => api.current?.choose(selected + 1)}
                >
                  <HudIcon name="right"/>
                </button>
              </div>
              {edition && <label data-driver-name="">
                <span>Driver name</span>
                <input value={driver} maxLength={20} autoComplete="nickname" aria-label="Leaderboard name"
                  title="Leaderboard name · Eligible times post automatically" onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}} onChange={e=>setDriver(e.target.value)}
                  onBlur={e=>{
                    const value=e.target.value.trim();
                    if(validAlias(value)){
                      alias.current=value;
                      try{localStorage.setItem("rally2:name",value);}catch{}
                    }
                    setDriver(alias.current);
                  }}/>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 16L16 4Q18 2 20 4T20 8L8 20L3 21Z M14 6L18 10"/></svg>
              </label>}
              <button className={styles.raceSetup} onClick={e=>{setupReturn.current=e.currentTarget;setSetupPanel(true)}}><HudIcon name="settings"/><span><strong>{yard?"Sandbox setup":"Race setup"}</strong><small>{edition?placeLabel+" · ":""}{trackName(selection)} · {weatherNames[selection.weather]} · {timeNames[timeOfDay(selection)]}</small></span><HudIcon name="next"/></button>
              
              </div><div className={styles.garageActions}>
              <button
                className={styles.start}
                data-menu-default="true"
                data-start-cue="true" disabled={inRoom||!!preparing||loadingCar} onClick={() => void api.current?.requestStart()}
              >
                {label(loadingCar?"Loading…":preparing?"Preparing…":yard?"Free play":"Start stage")} <span><HudIcon name="next"/></span>
              </button>
              {SeasonSelect?<SeasonSelect selection={selection} change={changeStage}/>: <button className={styles.friendAction} onClick={()=>setFriendsOpen(n=>n+1)}><HudIcon name="people"/> Race friends</button>}
              </div>
            </div>
          </>
        )}
        <HudRead store={hud}>{stats=><>{isCircuit(selection)&&['race','countdown','celebrating'].includes(mode)&&<div className={styles.lapCard} aria-label="Lap information">
          <small>{mode==='celebrating'?'FINISHED':stats.lap===lapCount(selection)?'FINAL LAP':'CIRCUIT RACE'}</small>
          <strong>LAP <b>{Math.min(stats.lap,lapCount(selection))}</b><span> / {lapCount(selection)}</span></strong>
          <div className={styles.lapProgressLabel}><span>Lap progress</span><b>{Math.round(stats.lapProgress*100)}%</b></div>
          <div className={styles.lapProgress} role="progressbar" aria-label="Current lap progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stats.lapProgress*100)}><div style={{width:`${stats.lapProgress*100}%`}}/></div>
          <span className={styles.lastLap}>LAST LAP <b>{stats.lastLap>0?formatTime(stats.lastLap):'—'}</b></span>
        </div>}
        </>}</HudRead>
        {mode === "celebrating" && edition && <FinishBanner report={report} time={result?.time??stats.time}/>}
        {mode === "celebrating" && !edition && <div className={styles.arrival} role="status"><strong>{label(result?.eligible?"Stage complete":"Practice finish")} · {formatTime(result?.time ?? stats.time)}</strong></div>}
        {(mode === "race" || mode === "countdown") && (
          <>
            {edition&&song&&audioPlaying&&mode==="race"&&music&&volume>0&&<div key={song} className={styles.song} data-playing-track="">♫ {song}</div>}
            {edition?<HudRead store={hud}>{stats=><edition.Instruments
              freePlay={!!yard} stats={stats} best={best??0} laps={lapCount(selection)}
              practice={practice.length>0} checkpoint={mode==="race"?mobileCheckpoint:undefined}
              notice={notice} recover={()=>{api.current?.resetPosition();host.current?.focus({preventScroll:true});}}
            />}</HudRead>:<HudRead store={hud}>{stats=><><div className={styles.raceHudStack}><div className={styles.timer}>
              <small>{isCircuit(selection)?'RACE TIME':'STAGE TIME'}</small>
              <strong>{formatTime(stats.time)}</strong>
              <span className={styles.bestTime}>BEST <b>{best ? formatTime(best) : "—"}</b></span>
              {isCircuit(selection)&&<span className={styles.mobileLap}>LAP {Math.min(stats.lap,lapCount(selection))} / {lapCount(selection)}</span>}
              {!isCircuit(selection)&&<div className={styles.progress} aria-label="Stage progress"><div style={{width:`${stats.progress*100}%`}}/></div>}
              {practice.length>0 && <em className={styles.practice}>! PRACTICE RUN</em>}
            <button
              className={styles.recover}
              onClick={() => {api.current?.resetPosition(); if(edition)host.current?.focus({preventScroll:true});}}
            >
              <HudIcon name="recover"/> Recover +1.5s
            </button>
            </div>
            {mode==='race'&&checkpointHud}
            {notice&&<div className={styles.notice} role="status">{notice}</div>}
            </div>
            <div className={styles.speed}>
              <strong>{stats.speed}</strong>
              <small>KM/H</small>
              <div className={styles.revs} role="meter" aria-label="Engine revs" aria-valuemin={0} aria-valuemax={7400} aria-valuenow={stats.rpm}>
                <div style={{ width: `${stats.rpm / 7400 * 100}%` }} />
              </div>
              <small>{stats.limited ? "LIMIT" : `${stats.rpm.toLocaleString()} RPM`}</small>
            </div>
            </>}</HudRead>}
            {edition && api.current ? <edition.DrivePad world={api.current}/> : <div
              className={styles.touchControls}
              aria-label="Touch driving controls"
            >
              <div className={styles.steeringPad}>
                {touchButton("KeyA", <HudIcon name="left"/>, "Steer left")}{touchButton("KeyD", <HudIcon name="right"/>, "Steer right")}
              </div>
              <div className={styles.pedalPad}>

                {touchButton("KeyS", "Brake", "Brake")}
                {touchButton("KeyW", "Go", "Accelerate")}
              </div>
            </div>}


          </>
        )}
        {mode === "countdown" && (
          <HudRead store={hud}>{stats=><div className={styles.count} data-countdown={edition?"true":undefined}>
            {stats.count > 3 ? <span style={{fontSize:28}}>{selection.stage==='nyc'?'TO THE GRID':'GET READY'}</span> : stats.count > 0 ? stats.count : "GO!"}
          </div>}</HudRead>
        )}
        {mode === "paused" && !editingPractice && (
          <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Pause menu" data-rally-menu="true">
            <div className={styles.pauseCard} data-season-pause={edition?"true":undefined}>
              <span className={styles.tag}>{label("Service break")}</span>
              <h2>{label("Paused")}<span>.</span></h2>
              <p>{trackName(selection)} · {(isCircuit(selection)?`${lapCount(selection)} laps · ${timeNames[timeOfDay(selection)]}`:timeNames[timeOfDay(selection)])}{!yard&&" / "+formatTime(stats.time)}</p>
              <button className={styles.start} data-menu-default="true" onClick={()=>api.current?.pause()}>{label("Resume")} <span><HudIcon name="right"/></span></button>
              <button className={styles.menuButton} disabled={inRoom} onClick={()=>api.current?.start()}>{yard?"Return to start":"Restart stage"} <span>↻</span></button>
              <button className={styles.menuButton} onClick={mainMenu}>Main menu <small>Ends this run</small></button>
            <div className={`${styles.secondaryTiles} ${styles.menuUtilities}`}><button onClick={()=>setSettingsPanel(true)}><HudIcon name="wheel"/>Control</button>{yard?<button onClick={openPractice}><HudIcon name="settings"/>Sandbox setup</button>:<button onClick={()=>setAllBoards(true)}><HudIcon name="list"/>Leaderboards</button>}</div>
            </div>
          </div>
        )}
        {watchingReplay && edition && <HudRead store={hud}>{stats=><edition.Speedometer stats={stats} replay/>}</HudRead>}
        {watchingReplay && (
          <div data-rally-menu="true" data-replay-view="true">
            <button type="button" data-menu-default onClick={() => showReplay(false)}>
              <HudIcon name="left"/> Back to results
            </button>
            {edition && <button type="button" data-camera-switch aria-pressed={cinematic} aria-label="Cinematic replay" onClick={()=>{
              if(api.current)api.current.cinematic=!cinematic;
              setCinematic(!cinematic);
            }}>{cinematic?"Trackside":"Overhead"} <span aria-hidden="true">↻</span></button>}
            {edition&&api.current&&<HudRead store={hud}>{s=>api.current?<ReplayTools world={api.current} clock={s.playhead??0}/>:null}</HudRead>}
          </div>
        )}
        {mode === "finished"&&!watchingReplay&&replayEnabled&&<div className={styles.replayFrame} data-replay-overlay={edition?"":undefined} aria-hidden="true"><b>▶ {label("Replay")}</b></div>}
        {mode === "finished" && !watchingReplay && !inRoom && <div className={`${styles.overlay} ${styles.finishResults}`} role="dialog" aria-label="Race results" data-rally-menu="true">
          <div className={styles.resultSummary} data-podium={report?"true":undefined}>
          {report&&result?<Podium report={report} time={result.time} best={best}/>:<><small>{label(result?.eligible?"Stage complete":"Practice finish")}</small><h2>{formatTime(result?.time??stats.time)}</h2></>}
          <p>{trackName(selection)} · {car.name}</p>
          {result&&!result.eligible?<p className={styles.practiceReason}>{result.reasons.map(r=>reasonText[r]).join(' · ')} — not ranked</p>:!report&&<p>{best?'Best '+formatTime(best):'First finish'}</p>}
          {edition && save && save.attempt===result && <p data-ranking={save.status} role="status">
            {save.status==="saved" ? <><HudIcon name="check"/> Recorded · {alias.current}</> : save.status==="saving" ? "Saving time…" : save.status==="failed" ? <button onClick={()=>publishTime(save.attempt)}>Time not posted · Retry</button> : "Offline · Time not posted"}
          </p>}
          <details onToggle={event=>{
            if(report && event.currentTarget.open)event.currentTarget.scrollIntoView({block:"nearest"});
          }}>
            <summary>Details</summary>
            {edition&&api.current&&result?.eligible&&<ShareResult world={api.current}/>}
            <p>{weatherNames[selection.weather]} · {timeNames[timeOfDay(selection)]} · {selection.reverse?'Reverse':'Forward'}{isCircuit(selection)?` · ${lapCount(selection)} laps`:''}</p>
            {Boolean(result?.penalty)&&<p>Recovery +{result!.penalty!.toFixed(2)}s included</p>}
            {!edition&&<p>Last lap: {stats.lastLap?formatTime(stats.lastLap):'—'}</p>}
          </details></div>
          <div className={styles.resultActions} data-replay-actions={edition ? "true" : undefined}>
            <button className={styles.start} data-menu-default disabled={Boolean(preparing)} onClick={()=>{if(report?.advanced&&report.saved&&report.times.length<7){mainMenu();changeStage(presets[locations[report.times.length].name],{car:selected,cup:true})}else{if(report?.advanced)championship.current=false;void api.current?.requestStart()}}}>{report?.advanced&&report.saved&&report.times.length<7?"Next stage":"Race again"} <HudIcon name="right"/></button>
            {edition && <button type="button" data-watch-replay disabled={Boolean(preparing)} onClick={() => showReplay(true)}>
              <HudIcon name="replay"/> Watch replay
            </button>}
            <button onClick={()=>setLeaderboard(true)}><HudIcon name="list"/>{edition?"Leaderboard":"Submit score"}</button>
            <button onClick={mainMenu}><HudIcon name="left"/>Main menu</button>
          </div>
        </div>}
        {!edition&&(mode==='paused'||mode==='celebrating')&&checkpointHud}
        {<div className={styles.codriverSubtitle} data-call={edition?"true":undefined} role="status" style={{visibility:mode==='race'&&cue?'visible':'hidden'}}><small><HudIcon name="headset"/> {label("Co-driver")}</small>{cue}</div>}
        {setupPanel&&<div className={styles.optionScrim}><section className={styles.optionPanel} role="dialog" aria-modal="true" aria-label={yard?"Sandbox setup":"Race setup"} data-rally-menu="true"><header><h2>{yard?"Sandbox setup":"Race setup"}</h2><button aria-label={yard?"Close sandbox setup":"Close race setup"} onClick={closeSetup}>×</button></header>
              <div data-visual-setup={edition?"":undefined} className={styles.stageChoices}>
                {editingPractice?<button onClick={closeSetup} data-apply-practice=""><small>Free play</small><strong>{selection===practiceOriginal.current?"Resume":"Apply & drive"}</strong><HudIcon name="right"/></button>:<button onClick={e=>openOptions('stage',e.currentTarget)}>{edition&&<SetupArt kind="stage" selection={selection}/>}<small>{edition?"Destination":"ENVIRONMENT"}</small><strong>{placeLabel}</strong><span><HudIcon name="next"/></span></button>}
                <button onClick={e=>openOptions('track',e.currentTarget)}>{edition&&<SetupArt kind="track" selection={selection}/>}<small>{yard?"Terrain":`${label("Track")} ${trackNumber(selection)} / ${routes.length}`}</small><strong>{yard?stage.surface:trackName(selection)}</strong><HudIcon name="next"/></button>
                <button onClick={e=>openOptions("weather",e.currentTarget)}>{edition&&<SetupArt kind="weather" selection={selection}/>}<small>{label("Weather")}</small><strong>{weatherNames[selection.weather]}</strong><HudIcon name="next"/></button>
                <button onClick={e=>openOptions("time",e.currentTarget)}>{edition&&<SetupArt kind="time" selection={selection}/>}<small>{label("Time of day")}</small><strong>{timeNames[timeOfDay(selection)]}</strong><HudIcon name="next"/></button>
                {isCircuit(selection)&&<button onClick={e=>openOptions("laps",e.currentTarget)}><small>RACE LENGTH · {Math.round(routeLength(selection)*lapCount(selection))} M</small><strong>{lapCount(selection)} laps</strong><HudIcon name="next"/></button>}
                <button onClick={e=>openOptions('direction',e.currentTarget)}>{edition&&<SetupArt kind="direction" selection={selection}/>}<small>{label("Route")}</small><strong>{selection.reverse?'Reverse':'Forward'}</strong><span><HudIcon name="next"/></span></button>
                {yard?<button onClick={e=>openOptions("editor",e.currentTarget)}>{edition&&<SetupArt kind="editor" selection={selection}/>}<small>{yard.path.length} points</small><strong>Build a track</strong><HudIcon name="next"/></button>:<button onClick={e=>openOptions('ghost' ,e.currentTarget)}>{edition&&<SetupArt kind="ghost" selection={selection}/>}<small>{label("Ghost")}</small><strong>{ghostSource==='off'?'Off':ghostSource==='personal'?'My best':ghostSource==='rival'?'Next rival':'Leaderboard'}</strong><span><HudIcon name="next"/></span></button>}
              </div>
              {edition&&!yard && <MedalTimes selection={selection}/>}
        </section></div>}
        {optionPanel && (edition?[]:["stage","track","weather","time"]).includes(optionPanel) && <SelectionCard key={optionPanel} title={optionTitle} options={options.map(o=>({...o,image:(optionPanel==="stage"?edition?.preview(o.value):undefined)??previewImage(optionPanel,o.value,selection)}))} onSelect={selectOption} onClose={closeOptions}/> }
        {optionPanel && !(edition?[]:["stage","track","weather","time"]).includes(optionPanel) && <div className={styles.optionScrim}><div className={styles.optionPanel} role="dialog" aria-modal="true" aria-label={optionTitle} data-rally-menu="true">
          <header><div><span className={styles.tag}>{label("Service park / select")}</span><h2>{optionTitle}</h2></div><button aria-label="Close options" onClick={closeOptions}>×</button></header>
          {!edition&&(optionPanel==='weather'||optionPanel==='time')&&<small>Illustrative game screenshots</small>}
          {optionPanel==='ghost'&&ghostStatus&&<p>{ghostStatus}</p>}
          {optionPanel==="editor"?<RouteEditor selection={selection} save={next=>{changeStage(next);closeOptions()}}/>:<div className={styles.optionList} data-conditions={edition&&(optionPanel==="weather"||optionPanel==="time")?optionPanel:undefined}>{options.map(o=><button key={o.value} aria-pressed={o.selected} data-menu-default={o.selected||undefined} data-setup-option={edition?"":undefined} onClick={()=>selectOption(o.value)}>{edition&&["stage","track","weather","time"].includes(optionPanel)&&<SetupArt kind={optionPanel==="track"&&yard?"stage":optionPanel} selection={previewSelection(o.value)}/>}{!edition&&["stage","track","weather","time"].includes(optionPanel)&&<img className={styles.optionPreview} alt="" loading="lazy" src={`/rally/previews/${optionPanel==='stage'?`${o.value}-1`:optionPanel==='track'?`${selection.stage}-${o.value}`:optionPanel==='weather'?`weather-${o.value}`:`time-${o.value}`}.webp`}/>}<span>{o.label}<small>{o.detail}</small></span><b>{o.selected?'✓':<HudIcon name="right"/>}</b></button>)}</div>}
        </div></div>}
        {events&&edition&&<Events car={selected} preview={edition.preview} close={()=>setEvents(false)} launch={(stage,car,cup)=>{setEvents(false);changeStage(stage,{car,cup})}}/>}
        {settingsPanel&&<div className={styles.optionScrim}><div className={styles.optionPanel} role="dialog" aria-modal="true" aria-label="Control" data-rally-menu="true"><header><h2>Control</h2><button aria-label="Close control" onClick={()=>setSettingsPanel(false)}>×</button></header><div className={styles.stageChoices}>
                {!edition&&<button onClick={toggleCamera} aria-pressed={driverView}><small><HudIcon name="wheel"/> CAMERA</small><strong>{driverView?"Driver seat":"Isometric"}</strong></button>}
                <button aria-pressed={codriver} disabled={stageVehicle(selection.stage)!==null} onClick={toggleCodriver}><small><HudIcon name="headset"/> {label("Co-driver")}</small><strong>{!hasCodriver(selection.stage)?'Rally only':codriver?'On':'Off'}</strong></button>
                {edition&&<button aria-pressed={music} onClick={()=>{api.current?.setMusic(!music);setMusic(!music);}}><small><HudIcon name="sound"/> Music</small><strong>{music?"On":"Off"}</strong></button>}
                <button onClick={changeGraphics} aria-label={`Graphics: ${graphics}. Change quality`}><small><HudIcon name="screen"/> {label("Graphics")}</small><strong>{graphics==='low'&&edition?'Performance':graphics[0].toUpperCase()+graphics.slice(1)}</strong></button>
                <button aria-pressed={screenWeather} onClick={toggleScreenWeather}><small><HudIcon name="screen"/> {edition?"Snow & mist":"SCREEN WEATHER"}</small><strong>{screenWeather?"On":"Off"}</strong></button>
              </div><div className={styles.secondaryTiles}><button data-sound-toggle onClick={toggleSound}><HudIcon name={muted?'muted':'sound'}/>{muted?'Sound off':'Sound on'}</button><button onClick={()=>{api.current?.toggleReplay();setReplayEnabled(Boolean(api.current?.replayEnabled));}}><HudIcon name="replay"/>Replay {replayEnabled?'on':'off'}</button><button onClick={toggleFullscreen}><HudIcon name={nativeFullscreen?'contract':'expand'}/>{nativeFullscreen?'Exit fullscreen':'Fullscreen'}</button></div><section className={styles.controlFeedback} aria-label="Steering and feedback">
          {edition&&<label className={styles.controlRange}>Music volume <strong>{Math.round(volume*100)}%</strong><input type="range" min="0" max="1" step=".05" value={volume} onChange={e=>{setVolume(+e.target.value);api.current?.setMusicVolume(+e.target.value)}}/></label>}
          <label className={styles.controlRange}>Steering sensitivity <strong>{controls.sensitivity.toFixed(edition?2:1)}×</strong><input type="range" min="0.5" max="1.5" step={edition?0.05:0.1} value={controls.sensitivity} onChange={e=>setControls(c=>({...c,sensitivity:Number(e.target.value)}))}/></label>
          <div className={styles.feedbackActions}>
            <button disabled={hapticSupport==='unavailable'} aria-pressed={controls.haptics} onClick={()=>setControls(c=>({...c,haptics:!c.haptics}))}>{hapticSupport==='controller'?'Controller rumble':hapticSupport==='device'?'Device vibration':'Haptics unavailable'}{hapticSupport!=='unavailable'?`: ${controls.haptics?'On':'Off'}`:''}</button>
            <button disabled={hapticSupport==='unavailable'} onClick={()=>void testHaptics().then(setHapticMessage)}>Test feedback</button>
          </div>
          {hapticMessage&&<p role="status">{hapticMessage}</p>}
          <p>Vibration needs a supported browser or controller. iPhone/iPad browsers do not support device vibration.</p>
          {edition&&<button className={styles.diagnostics} aria-pressed={performanceVisible} onClick={()=>{api.current?.showPerformance(!performanceVisible);setPerformanceVisible(!performanceVisible)}}>Frame rate {performanceVisible?"on":"off"}</button>}
          {edition&&performanceVisible&&<details className={styles.frameReport}>
            <summary>Race performance</summary>
            <p>Last 12 runs, newest first. P95 is the frame time 95% of frames met. Stalls took over 50 ms. Turning off the counter clears this report.</p>
            <pre>{api.current?.performanceSession?.report()||"Drive a stage to record frame times."}</pre>
          </details>}
          {edition&&<a className={styles.credits} href="/rally-v2/music.txt" target="_blank" rel="noreferrer">Music credits ↗</a>}
          <div className={styles.controlReset}><button onClick={()=>setControls({...defaults})}>Reset controls</button><small>Normal sensitivity · Haptics off<br/>Records stay saved.</small></div>
        </section></div></div>}
        {allBoards&&<Standings selection={edition?selection:undefined} presets={edition?.presets} stage={selection.region??selection.stage} onClose={()=>setAllBoards(false)}/>}
        {!edition&&<FriendRaces openRequest={friendsOpen} mode={mode} ready={ready} world={()=>api.current} selection={selection} car={selected} onActive={setInRoom} onSetup={(s,car)=>{const w=api.current;if(!w)return;if(w.mode!=='garage')w.garage();if(boardKey(w.selection)!==boardKey(s))w.configure(s);if(w.selected!==car)w.choose(car);setSelection({...s});setSelected(car);}}/>}
        {leaderboard && <Leaderboard onChallenge={edition&&!inRoom&&mode!=="paused"?(run,name)=>{
            mainMenu();
            if(!api.current)return;
            api.current.challenge={run,name};api.current.ghostVisible=true;setGhostShown(true);setGhostSource("rival");
            changeStage(selection,{car:run.car,cup:false});
          }:undefined} key={edition?save?.status:undefined} seasons={!!edition} selection={selection} result={edition?null:result} onClose={()=>setLeaderboard(false)} />}
      </div>
      <div className={styles.below}>
        <div>
          <span className={styles.tag}>{label("How to drive")}</span>
          <p><a href="/rally/audio-credits.txt" target="_blank" rel="noreferrer">Engine audio credits <HudIcon name="next"/></a></p>
          {!standalone && (
            <p>
              <button
                className={styles.installLink}
                onClick={() => { setExpanded(true); api.current?.blur(); setInstallHelp(true); }}
              >
                Play as a Home Screen app <HudIcon name="next"/>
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

function loadControls(prefix:string,seasonal:boolean) {
  const saved=JSON.parse(localStorage.getItem(prefix+"rally-controls")||"null");
  const controls=readControls(saved);
  // Migrate the old default once. Choosing 1.00 manually now sticks.
  if(seasonal && !saved?.version && controls.sensitivity===1) controls.sensitivity=seasonalDefaults.sensitivity;
  return controls;
}
