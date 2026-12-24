'use client';
import Link from 'next/link';
import Image from 'next/image';
import {useState,useEffect,type FormEvent} from 'react';
import {ArrowUpRight01Icon,LockIcon,ArrowLeft01Icon} from '@hugeicons/core-free-icons';
import {Icon} from '@/components/icon';
import {titles,parseMeta,type Game,type Snapshot,type Report,type Surface} from '@/lib/studio/report';
import s from './studio.module.css';

const numbers=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const fmt=(v:number|null)=>v===null?'—':numbers.format(v);
const pct=(a:number,b:number)=>b?(100*a/b).toFixed(1)+'%':'—';
const stamp=(iso:string)=>new Date(iso).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'});
const range=(r:{from:string;to:string})=>[r.from,r.to].map(x=>new Date(x).toLocaleDateString('en-GB',{dateStyle:'medium',timeZone:'UTC'})).join(' – ');
const path=(game:Game)=>'/playground/'+game;
function Metrics({values}:{values:[string,string,string][]}){
 return <div className={s.grid}>{values.map(([label,value,note])=><div key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>)}</div>
}
function Breakdown({rows}:{rows:Surface[]}){
 const all=rows[0];
 return <>
  <Metrics values={[
    ['Reach',fmt(all.reach),'Unique accounts'],
    ['Clicks',fmt(all.clicks),pct(all.clicks,all.reach)+' of reach'],
    ['Acquisitions',fmt(all.conversions),pct(all.conversions,all.clicks)+' of clicks'],
    ['Wishlist adds',fmt(all.wishlist),'In this period']
  ]}/>
  <section className={s.panel}>
   <h2>Where people found the game</h2>
   {rows.length===1?<p>No source breakdown in this report.</p>:<div className={s.scroll}>
    <table><thead><tr><th>Surface</th><th>Reach</th><th>Clicks</th><th>Acquired</th><th>Wishlisted</th></tr></thead>
    <tbody>{rows.slice(1).map(r=><tr key={r.name}><th>{r.name}<i style={{width:Math.min(100,100*r.reach/(all.reach||1))+'%'}}/></th><td>{fmt(r.reach)}</td><td>{fmt(r.clicks)}</td><td>{fmt(r.conversions)}</td><td>{fmt(r.wishlist)}</td></tr>)}</tbody></table>
   </div>}
   <p>Meta counts new entitlements as acquisitions. It takes a separate engagement report to know who actually played. Reach can overlap across surfaces.</p>
  </section>
 </>
}
export default function Studio({game}:{game:Game}){
 const [reports,setReports]=useState<Snapshot[]|null>(null);
 const [busy,setBusy]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [preview,setPreview]=useState<Report|null>(null);
 const [which,setWhich]=useState(0),[unityIndex,setUnityIndex]=useState(0);
 const api='/api/studio?game='+game;
 useEffect(()=>{
   const c=new AbortController();
   async function load(){
    try{
     const r=await fetch(api,{signal:c.signal,cache:'no-store'});
     if(r.ok)setReports((await r.json()).reports);
     else if(r.status!==401)setError('Reports unavailable. Please retry.');
    }catch{if(!c.signal.aborted)setError('Could not reach the studio.')}
    finally{if(!c.signal.aborted)setBusy(false)}
   }
   void load();
   const clear=()=>{setReports(null);setPreview(null);setNotice('')};
   const channel=new BroadcastChannel('studio-access');
   channel.onmessage=clear;
   const restore=(e:PageTransitionEvent)=>{if(e.persisted)location.reload()};
   window.addEventListener('pagehide',clear);window.addEventListener('pageshow',restore);
   return ()=>{channel.close();c.abort();window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',restore)};
 },[api]);
 async function post(action:string,data:object={}){
   setBusy(true);setError('');setNotice('');
   try{
     const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
     if(action==='logout'){setReports(null);setPreview(null);const channel=new BroadcastChannel('studio-access');channel.postMessage('out');channel.close()}
     if(r.status===401){setReports(null);setPreview(null);throw Error(action==='login'?'Access key not recognised.':'Session expired. Sign in again.')}
     if(!r.ok)throw Error(action==='logout'?'Sign out failed. Clear site cookies.':'Could not complete the request. Please retry.');
     if(action==='login'){location.reload();return}
     if(action==='save'){setReports((await r.json()).reports);setWhich(0);setUnityIndex(0);setPreview(null);setNotice('Snapshot saved for '+titles[game]+'.')}
   }catch(e){setError(e instanceof Error?e.message:'Request failed.')}
   finally{setBusy(false)}
 }
 function signIn(e:FormEvent<HTMLFormElement>){
   e.preventDefault();const key=new FormData(e.currentTarget).get('key');e.currentTarget.reset();void post('login',{key});
 }
 async function read(file?:File){
   setPreview(null);setNotice('');setError('');
   if(!file)return;
   try{if(file.size>16384)throw Error('Select the smaller surface breakdown export.');setPreview(parseMeta(file.name,await file.text()))}
   catch(e){setError(e instanceof Error?e.message:'Invalid CSV')}
 }
 function unityInput(e:FormEvent<HTMLFormElement>){
   e.preventDefault();const fd=new FormData(e.currentTarget);
   const num=(key:string)=>fd.get(key)?Number(fd.get(key)):null;
   setPreview({source:'unity',hours:Number(fd.get('hours')) as 1|24|168,requests:num('requests'),allocations:num('allocations'),kib:num('kib')});setError('');setNotice('');
 }
 const root='https://developers.meta.com/vr/manage/applications/'+(game==='apezone'?'1455541084317633':'1330504200154656')+'/analytics/';
 const relay='https://cloud.unity.com/organizations/5774192614861/projects/062ad21e-3ce7-454f-b72b-9f753334193f/environments/9315cf5f-9eeb-49e1-852b-2b9acb91670c/';
 const meta=reports?.filter(r=>r.source==='meta')||[],m=meta[which],unity=reports?.filter(r=>r.source==='unity')||[],u=unity[unityIndex];
 const ref=(title:string,href:string)=><a href={href} target="_blank" rel="noopener noreferrer">{title}<Icon icon={ArrowUpRight01Icon} size={15}/></a>;
 return <article className={s.studio}>
  <div className={s.bar}><Link href={path(game)}><Icon icon={ArrowLeft01Icon} size={16}/>{titles[game]}</Link>{reports&&<button disabled={busy} onClick={()=>post('logout')}>Sign out</button>}</div>
  {!reports?<section className={s.login}>
    <Image src={game==='apezone'?'/apezone/hero.webp':'/pocket-racers/snow-forest.webp'} width={900} height={270} alt=""/>
    <form onSubmit={signIn}><small><Icon icon={LockIcon} size={15}/> Pixel Durham · Private</small>
    <h1>{titles[game]} analytics</h1>
    <input type="hidden" autoComplete="username" name="username" value="owner"/>
    <label>Studio access key<input required name="key" type="password" autoComplete="current-password"/></label>
    <button className={s.primary} disabled={busy}>{busy?'Checking access…':'Sign in'}</button>
    {error&&<p role="alert">{error}</p>}</form>
  </section>:<>
   <div className={s.bar}><h1>Studio analytics</h1><nav aria-label="Game">{(Object.keys(titles) as Game[]).map(slug=><a key={slug} aria-current={slug===game?'page':undefined} href={path(slug)+'/analytics'}>{titles[slug]}</a>)}</nav></div>
   <div className={s.bar}><div><h2>Meta Store</h2><p>{m?'Saved '+stamp(m.saved)+' UK · dates in Pacific time':'No report imported yet'}</p></div>
    {m&&<select aria-label="Meta report" value={which} onChange={e=>setWhich(Number(e.target.value))}>{meta.map((x,i)=><option key={x.saved} value={i}>{range(x)} · {stamp(x.saved)}</option>)}</select>}</div>
   {m&&<Breakdown rows={m.rows}/>}
   {meta.length>1&&<details className={s.panel}><summary>Acquisition history · {meta.length} snapshots</summary>
    <p>Each bar shows total acquisitions in one reporting window. Overlapping windows should not be added together.</p>
    <div className={s.scroll}><table><thead><tr><th>Window</th><th>Reach</th><th>Clicks</th><th>Acquired</th></tr></thead><tbody>
    {meta.map(({saved,from,to,rows:[r]})=><tr key={saved}><th>{range({from,to})}<small>{stamp(saved)} UK</small><i style={{width:100*r.conversions/Math.max(1,...meta.map(x=>x.rows[0].conversions))+'%'}}/></th><td>{fmt(r.reach)}</td><td>{fmt(r.clicks)}</td><td>{fmt(r.conversions)}</td></tr>)}
    </tbody></table></div></details>}
   <div className={s.links}>{ref('Funnel',root+'funnel/')}{ref('Engagement',root+'user-engagement/')}{ref('Crashes',root+'crash/')}{ref('Performance',root+'performance/')}</div>
   <div className={s.bar}><div><h2>Unity multiplayer</h2>
    <p>{u?'Previous '+u.hours+' hours · saved '+stamp(u.saved)+' UK':'No Unity snapshot yet'}</p></div>
    {game==='apezone'&&<div className={s.links}>{ref('Lobby',relay+'lobby/overview')}{ref('Relay',relay+'relay/overview')}</div>}</div>
   {unity.length>1&&<label>Unity history<select style={{marginBottom:16}} value={unityIndex} onChange={e=>setUnityIndex(Number(e.target.value))}>{unity.map((x,i)=><option value={i} key={x.saved}>{stamp(x.saved)} UK · {x.hours} hours</option>)}</select></label>}
   {u&&<Metrics values={[[ 'Lobby requests',fmt(u.requests),'Service calls'],['Hosted allocations',fmt(u.allocations),'Relay hosts'],['Bandwidth',fmt(u.kib),'KiB']]}/>}
   <p>Gaps mean no data was reported. Requests and allocations cannot tell us the number of people playing.</p>
   <section className={s.panel}><h2>Update {titles[game]}</h2>
    <p>These snapshots come from the provider dashboards. Import an export or enter the Unity totals to refresh them.</p>
    <div className={s.forms}><label>Meta · Funnel events by surface<input type="file" accept=".csv" disabled={busy} onChange={e=>{void read(e.target.files?.[0]);e.target.value=''}}/><small>Use Download CSV above the Totals table. Check the game before saving. Meta omits its name from this export.</small></label>
    <form onSubmit={unityInput}><label>Unity · Same range on both charts<select name="hours" defaultValue={24}><option value={1}>Last hour</option><option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option></select></label>
    <div className={s.fields}>{['requests','allocations','kib'].map((name,i)=><label key={name}>{['Requests','Allocations','KiB'][i]}<input type="number" min={0} step={i===2?'any':1} name={name} placeholder="—"/></label>)}</div><button disabled={busy}>Preview Unity totals</button></form></div>
    {preview&&<div className={s.review}><strong>{titles[game]} · {preview.source==='meta'?range(preview)+' · '+preview.rows[0].reach+' reached, '+preview.rows[0].clicks+' clicks, '+preview.rows[0].conversions+' acquisitions, '+preview.rows[0].wishlist+' wishlist adds':preview.hours+'h · '+fmt(preview.requests)+' requests, '+fmt(preview.allocations)+' allocations, '+fmt(preview.kib)+' KiB'}</strong>
    <div className={s.links}><button disabled={busy} className={s.primary} onClick={()=>post('save',{report:preview})}>Save snapshot</button><button disabled={busy} onClick={()=>setPreview(null)}>Cancel</button></div></div>}
    <p role="status">{error||notice}</p>
   </section>
  </>}
 </article>
}
