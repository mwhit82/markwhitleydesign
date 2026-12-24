export const titles = {'apezone':'ApeZone','pocket-racers-vr':'Pocket Racers VR'};
export type Game = keyof typeof titles;
export type Surface={name:string;reach:number;clicks:number;conversions:number;wishlist:number};
export type MetaReport={source:'meta';from:string;to:string;rows:Surface[]};
export type UnityReport={source:'unity';hours:1|24|168;requests:number|null;allocations:number|null;kib:number|null};
export type Report=MetaReport|UnityReport;
export type Snapshot=Report & {saved:string};

function dateOK(d:string) {
  return typeof d==='string' && /^20\d\d-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10)===d && d<=new Date().toISOString().slice(0,10);
}
function count(x:unknown):x is number {return typeof x==='number' && Number.isSafeInteger(x) && x>=0 && x<1e12}
// Rebuild from an allowlist so extra fields such as account IDs never reach storage.
export function validate(input:unknown):Report {
  const r=input as Report;
  if(r?.source==='unity' && [1,24,168].includes(r.hours) && [r.requests,r.allocations].every(x=>x===null||count(x)) &&
    (r.kib===null||Number.isFinite(r.kib)&&r.kib>=0&&r.kib<1e15)){
    return {source:'unity',hours:r.hours,requests:r.requests,allocations:r.allocations,kib:r.kib};
  }
  if(r?.source!=='meta'||!dateOK(r.from)||!dateOK(r.to)||r.from>r.to||!Array.isArray(r.rows)||!r.rows.length||r.rows.length>40)
    throw Error('Check the report dates and file format.');
  const seen=new Set<string>();
  const rows=r.rows.map(row=>{
    const {name,reach,clicks,conversions,wishlist}=row;
    if(typeof name!=='string'||!/^[A-Za-z][A-Za-z &/().+_-]{0,49}$/.test(name)||seen.has(name.toLowerCase())||
      ![reach,clicks,conversions,wishlist].every(count)) throw Error('Check the source names and totals.');
    seen.add(name.toLowerCase());
    return {name,reach,clicks,conversions,wishlist};
  });
  if(rows[0].name!=='All') throw Error('Include the All row first. Surface counts can overlap.');
  return {source:'meta',from:r.from,to:r.to,rows};
}
export function parseMeta(filename:string,csv:string): MetaReport {
  const match=/^funnel_events_by_surface_(\d{4}-\d\d-\d\d)_to_(\d{4}-\d\d-\d\d)(?: \(\d+\))?\.csv$/i.exec(filename);
  const [header,...body]=csv.trim().split(/\r?\n/);
  if(!match || header.replace(/"/g,'')!=='Surface,Reach,Clicks,Conversions,App adds to wishlist') throw Error('Use the original Funnel events by surface CSV with its dates in the filename.');
  const rows=body.map(line=>{
    const parts=line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(v=>v.trim().replace(/^"(.*)"$/,'$1'));
    if(parts.length!==5||parts.slice(1).some(v=>!/^([0-9]+|\d{1,3}(,\d{3})+)$/.test(v))) throw Error('Expected five columns with numeric totals.');
    const [reach,clicks,conversions,wishlist]=parts.slice(1).map(v=>Number(v.replaceAll(',','')));
    return {name:parts[0],reach,clicks,conversions,wishlist};
  });
  return validate({source:'meta',from:match[1],to:match[2],rows}) as MetaReport;
}
