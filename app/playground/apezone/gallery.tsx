'use client';
import {useState} from 'react';
import Image from 'next/image';
import {PlayIcon} from '@hugeicons/core-free-icons';
import {Icon} from '@/components/icon';
import s from './page.module.css';
const scenes=[
 ['vault','Trailer','A tour of ApeZone'],
 ['vault','Portal Hall','The illuminated tunnel leading into Portal Hall'],
 ['flume','Tidefall','The view from inside a flume at Tidefall'],
 ['ocean','Deep dive','A whale passes the wreck below the high dive'],
 ['spirit','Lost Forest','A forest spirit among the trees'],
 ['mimic','The Mimic','The Mimic in the darkness']
];
export default function Gallery(){
 const [i,set]=useState(0);
 const [file,label,alt]=scenes[i];
 return <section aria-label="Game trailer and screenshots" className={s.media}>
  <div className={s.screen}>
   {i===0?<video aria-label="ApeZone trailer with instrumental soundtrack" controls playsInline preload="none" poster="/apezone/vault.webp" src="/apezone/trailer.mp4"/>:<Image src={'/apezone/'+file+'.webp'} alt={alt} width={1500} height={844} priority/>}
  </div>
  <div className={s.strip}>{scenes.map(([key,title],n)=><button key={title} aria-pressed={i===n} onClick={()=>set(n)}>
    <Image src={'/apezone/'+(n===0?'cover':key)+'.webp'} width={360} height={203} alt=""/>
    <span>{!n&&<Icon icon={PlayIcon} size={14}/>}{title}</span></button>)}</div>
  <div className={s.caption} aria-live="polite">{i!==0?<>{label} · {alt}</>:<>36 seconds · Game footage captured in Unity. Music from <a href="https://audionautix.com/free-music/house">Latin House Bed by Jason Shaw</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), trimmed and faded.</>}</div>
 </section>
}
