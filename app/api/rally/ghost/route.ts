import {periodBoardKey,readBoardWindow} from "../../../../lib/rally/period";
import {competition,supportsStage} from '../../../../lib/rally/edition';
import { configured, player, redis } from '../../../../lib/rally/store';
import { validSelection, boardKey } from '../../../../components/rally-core/stages';
import { validCar } from '../../../../lib/rally/validation';
import { matchingReplay } from '../../../../components/rally-core/replay';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Read the leader, metadata and recording atomically so a concurrent PB cannot mix runs.
const readLeader=`local rank=0
if ARGV[2] then rank=tonumber(ARGV[2])-1
elseif ARGV[1] then
 local mine=redis.call('ZRANK',KEYS[1],ARGV[1])
 if not mine or mine==0 then return {} end
 rank=mine-1
end
local rows=redis.call('ZRANGE',KEYS[1],rank,rank,'WITHSCORES'); if #rows==0 then return {} end; return {rows[2],redis.call('HGET',KEYS[1]..':info',rows[1]) or '',redis.call('HGET',KEYS[1]..':replays',rows[1]) or ''}`;
export async function GET(request:Request){
 if(!configured())return Response.json({error:'Ghost unavailable'},{status:503});
 try{
  const q=new URL(request.url).searchParams;
  const space=competition(q.get('edition'));
  const selection={...(q.has('tour')?{tour:Number(q.get('tour'))}:{}),...(q.has('region')?{region:q.get('region')}:{}),...(q.has('laps')?{laps:Number(q.get('laps'))}:{}),...(q.has('circuitVersion')?{circuitVersion:Number(q.get('circuitVersion'))}:{}),stage:q.get('stage'),weather:q.get('weather'),reverse:q.get('reverse')==='true',timeOfDay:q.get('timeOfDay')??'midday',track:q.has('track')?Number(q.get('track')):1},car=Number(q.get('car'));
  if(!space||!validSelection(selection)||!supportsStage(space,selection)||q.get('car')===null||!validCar(car,selection))return Response.json({error:'Invalid ghost selection'},{status:400});
  const rival=space==="rally2"&&q.get("rival")==="1";
  const id=rival?await player():null;
  if(rival&&!id)return Response.json({replay:null,name:null,time:null},{headers:{"Cache-Control":"no-store"}});
  const rank=Number(q.get("rank")),period=readBoardWindow(q);
  if(q.has("rank")&&(!period||space!=="rally2"||rival||!Number.isInteger(rank)||rank<1||rank>100020))return Response.json({error:"Invalid recording"},{status:400});
  const base=`${space}:${boardKey(selection)}`;
  const key=rank&&period?periodBoardKey(q.get("allCars")==="1"?base:base+":car"+car,period):base+":car"+car;
  const rows=await redis<string[]>('EVAL',readLeader,1,key,...(rank?["",rank]:id?[id]:[]));
  if(!rows.length)return Response.json({replay:null,name:null,time:null},{headers:{'Cache-Control':'no-store'}});
  const time=Number(rows[0])/1000,info=JSON.parse(rows[1]||'{}'),replay=JSON.parse(rows[2]||'null');
  if(rank&&(info.car!==car||time!==Number(q.get("time"))||info.name!==q.get("name")))return Response.json({error:"Standings changed. Refresh the board."},{status:409});
  return Response.json({name:info.name,time,replay:matchingReplay(replay,selection,car,time)?replay:null},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Ghost unavailable'},{status:503});}
}
