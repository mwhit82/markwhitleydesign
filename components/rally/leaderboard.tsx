"use client";
import {TimingBoard} from "../rally-v2/timing-board";
import {compatibleCar} from './stages';
import { useEffect, useRef, useState } from 'react';
import { cars, formatTime } from './data';
import { isCircuit, lapCount, boardKey, trackName, weatherNames, timeOfDay, timeNames, type StageSelection } from './stages';
import styles from './rally.module.css';
import {reasonText, type Eligibility} from "./checkpoints";
import {matchingReplay} from "./replay";
import type { Replay } from "./replay";
import {BoardPeriodPicker,useBoardPeriod} from './board-period';
export type RaceResult = Eligibility & {time:number;penalty?:number;trace:number[][];replay?:Replay;run:Promise<string|null>};
type Entry = {rank:number;name:string;time:number;car:number;mine:boolean};
export function Leaderboard({selection,result,onClose,seasons=false,onChallenge}:{onChallenge?:(run:Replay,name:string)=>void;seasons?:boolean;selection:StageSelection;result:RaceResult|null;onClose:()=>void}) {
  const {period,setPeriod,window,setWindow,rollover}=useBoardPeriod();
  const generation=useRef(0);
  const [entries,setEntries]=useState<Entry[]>([]);
  const [me,setMe]=useState<Entry|null>(null);
  const [more,setMore]=useState(false);
  const [filter,setFilter]=useState('');
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [gap,setGap]=useState<number|null>(null);
  const [name,setName]=useState('');
  const [submitted,setSubmitted]=useState(false);
  const [revision,setRevision]=useState(0);
  const key=boardKey(selection);
  useEffect(()=>{try {setName(localStorage.getItem(seasons?'rally2:name':'rally-name')||'');} catch {}},[seasons]);
  const query=new URLSearchParams({...(seasons?{edition:"v2"}:{}),period,...(selection.tour?{tour:"2"}:{}),...(selection.region?{region:selection.region}:{}),stage:selection.stage,weather:selection.weather,reverse:String(selection.reverse),timeOfDay:timeOfDay(selection),track:String(selection.track??1),...(isCircuit(selection)?{laps:String(selection.laps??3),circuitVersion:'2'}:{}),...(filter?{car:filter}:{})}).toString();
  useEffect(()=>{
    const version=++generation.current;
    const abort=new AbortController();
    setWindow(null);
    setLoading(true); setError(''); setEntries([]); setMe(null); setMore(false);
    fetch(`/api/rally/leaderboard?${query}`,{signal:abort.signal}).then(async response=>{
      const data=await response.json(); if(!response.ok) throw new Error(data.error);
      if(version!==generation.current)return;
      setEntries(data.entries);setMe(data.me);setGap(data.gap??null);setMore(data.more);setWindow(data.window);
    }).catch(e=>{if(!abort.signal.aborted)setError(e.message || 'Could not load leaderboard.');}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});
    return ()=>{abort.abort();generation.current=version+1;};
  },[key,query,revision,rollover,setWindow]);
  const showMore=async()=>{
    if(loading)return;
    const version=generation.current;
    setLoading(true);setError('');
    try {
      const response=await fetch(`/api/rally/leaderboard?${query}&offset=${entries.length}${period==='weekly'&&window?.week?`&week=${window.week}`:''}`);
      const data=await response.json();if(version!==generation.current)return;
      if(response.status===409){setRevision(r=>r+1);return;}
      if(!response.ok)throw new Error(data.error);
      setEntries(current=>[...current,...data.entries]);setMe(data.me);setGap(data.gap??null);setMore(data.more);
    }catch(e){if(version===generation.current)setError(e instanceof Error?e.message:'Could not load more times.');}finally{if(version===generation.current)setLoading(false);}
  };
  const submit=async(event:React.FormEvent)=>{
    event.preventDefault(); if(!result)return;
    setBusy(true);setMessage('');
    try {
      const run=await result.run;
      if(!run)throw new Error('This run was not connected to the leaderboard. Try a new run once it is available.');
      const response=await fetch('/api/rally/leaderboard',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...result,...(seasons?{edition:"v2"}:{}),run,name:name.trim()})});
      const data=await response.json(); if(!response.ok)throw new Error(data.error);
      try{localStorage.setItem(seasons?'rally2:name':'rally-name',name.trim());}catch{}
      setSubmitted(true);setMessage('Time submitted to the week your run started and to all time. Each board keeps your fastest run.');setRevision(r=>r+1);
    }catch(e){setMessage(e instanceof Error?e.message:'Could not submit time.');}finally{setBusy(false);}
  };
  async function challenge(e:Entry){
    if(busy||!onChallenge)return;
    const id=generation.current;
    setBusy(true);setError("");
    try{
      const params=new URLSearchParams(query);
      for(const [key,val] of Object.entries({rank:e.rank,time:e.time,name:e.name,car:e.car,allCars:filter?"0":"1"}))params.set(key,String(val));
      const response=await fetch("/api/rally/ghost?"+params,{signal:AbortSignal.timeout(6000)});
      if(id!==generation.current)return;
      const data=await response.json();
      if(id!==generation.current)return;
      if(!response.ok||!matchingReplay(data.replay,selection,e.car,e.time))setError(response.status===409?"Standings changed. Refresh to race this driver.":"No recording for this time. Try another driver.");
      else onChallenge(data.replay,e.name);
    }catch{if(id===generation.current)setError("Recording unavailable. Try again.");}
    finally{setBusy(false);}
  }
  if(seasons&&!result)return <TimingBoard challenge={onChallenge&&!busy&&!loading?challenge:undefined} selection={selection} query={query} period={period} setPeriod={setPeriod} rows={entries} mine={me?[me]:[]} busy={loading} error={error} gap={gap} close={onClose} retry={()=>setRevision(n=>n+1)} more={more?showMore:undefined}
    control={<select aria-label="Filter by car" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All cars</option>{cars.map((car,i)=>compatibleCar(selection,i)&&<option key={i} value={i}>{car.name}</option>)}</select>}/>;
  const row=(entry:Entry)=><><b>#{entry.rank}</b><span>{entry.name}{entry.mine?' · You':''}<small>{cars[entry.car]?.name || 'Rally car'}</small></span><strong>{formatTime(entry.time)}</strong></>;
  return <div className={styles.leaderboard} data-rally-menu="true" role="dialog" aria-modal="true" aria-label="Stage leaderboard" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}}}>
    <header><div><span className={styles.tag}>STAGE LEADERBOARD</span><h2>{trackName(selection)}</h2><p>{weatherNames[selection.weather]} · {timeNames[timeOfDay(selection)]} · {selection.reverse?'Reverse':'Forward'}{isCircuit(selection)?` · ${lapCount(selection)} laps`:''}</p></div><button autoFocus onClick={onClose} aria-label="Close leaderboard">Close ×</button></header>
    <BoardPeriodPicker period={period} onChange={setPeriod} window={window}/>
    {result && !submitted && (result.eligible && result.trace.length ? <form onSubmit={submit}><label>Driver name<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={20} required placeholder="Your name" autoComplete="nickname" /></label><button disabled={busy||loading||Boolean(error)} type="submit">{busy?'Submitting…':`Submit ${formatTime(result.time)}`}</button><small>Public name · best time per driver on this browser. Clearing cookies or switching devices creates a new driver.</small></form>:<p>{result.reasons.map(r=>reasonText[r]).join(" · ")}. Practice time: {formatTime(result.time)}. Complete a clean run to rank.</p>)}
    {message&&<p role="status">{message}</p>}
    <label className={styles.boardFilter}>Show<select value={filter} onChange={e=>setFilter(e.target.value)} disabled={loading}><option value="">All cars</option>{cars.map((c,i)=>compatibleCar(selection,i)&&<option value={i} key={c.name}>{c.name}</option>)}</select></label>
    {error&&<p role="status">{error} <button onClick={()=>setRevision(r=>r+1)}>Retry</button></p>}
    <div className={styles.boardRows} tabIndex={0} aria-label="Ranked times"><ol>{entries.map(entry=><li key={entry.rank} className={entry.mine?styles.myRow:''}>{row(entry)}</li>)}</ol>{!loading&&!error&&!entries.length&&<p>{period==='weekly'?'No times this week yet. Set the first one.':'No all-time records yet. Set the first one.'}</p>}{loading&&<p role="status">Loading times…</p>}{more&&<button disabled={loading} onClick={showMore}>Show 20 more</button>}</div>
    {seasons&&me&&<p role="status">Your position #{me.rank} · {me.rank===1?"Leading the board":gap!==null?`+${gap.toFixed(2)}s to #${me.rank-1}`:"Ranked"}</p>}
    {me&&!entries.some(e=>e.mine)&&<div className={styles.myRank}><small>YOUR POSITION</small><div>{row(me)}</div></div>}
    {!me&&!loading&&!error&&<p>{seasons?"Finish a clean run to see your position.":"Complete and submit a run to see your position."}</p>}
  </div>;
}
