import {daily,matches,tourStage} from '../../../../components/rally-core/competition';
import {competition,supportsStage} from '../../../../lib/rally/edition';
import {boardWindow,readBoardWindow,periodBoardKey} from '../../../../lib/rally/period';
import { configured, player, redis, rateLimit, sameOrigin } from '../../../../lib/rally/store';
import { boardKey, validSelection, type StageSelection } from '../../../../components/rally-core/stages';
import { validName, validateRun, validCar, replayAgrees } from '../../../../lib/rally/validation';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const unavailable=()=>Response.json({error:'Shared leaderboards are not connected yet. Personal bests still save on this device.'},{status:503});
export async function GET(request:Request) {
  if(!configured()) return unavailable();
  try {
    const q=new URL(request.url).searchParams;
  const space=competition(q.get('edition'));
    const window=readBoardWindow(q);
    if(!window)return Response.json({error:'Invalid leaderboard period'},{status:400});
    if(q.has('week')&&q.get('week')!==window.week)return Response.json({error:'A new week has started. Refreshing the board.'},{status:409});
    const selection={...(q.has('tour')?{tour:Number(q.get('tour'))}:{}),...(q.has('region')?{region:q.get('region')}:{}),...(q.has('laps')?{laps:Number(q.get('laps'))}:{}),...(q.has('circuitVersion')?{circuitVersion:Number(q.get('circuitVersion'))}:{}),stage:q.get('stage'),weather:q.get('weather'),reverse:q.get('reverse')==='true',timeOfDay:q.get('timeOfDay')??'midday',track:q.has('track')?Number(q.get('track')):1};
    const offset=Number(q.get('offset')||0),car=q.get('car');
    if(!space||!validSelection(selection)||!supportsStage(space,selection)||!Number.isInteger(offset)||offset<0||offset>100000 || (car!==null&&!validCar(Number(car),selection))) return Response.json({error:'Invalid board'},{status:400});
    const challenge=q.has('daily')?daily():null;
    if(challenge&&(space!=="rally2"||challenge.date!==q.get('daily')||car===null||!matches(selection,Number(car),challenge)))return Response.json({error:'Challenge has changed'},{status:409});
    // Compare cumulative times only against drivers who reached this leg.
    const leg=Number(q.get("leg"));
    if(space==="rally2" && q.get("championship")==="1" && Number.isInteger(leg) && leg>=1 && leg<=7){
      const key="rally2:tour:1"+(leg===7?"":":through:"+leg);
      const ms=Number(q.get("ms"));
      if(!Number.isInteger(ms)||ms<1||ms>4200000)return Response.json({error:"Invalid split"},{status:400});
      const id=await player();
      const [ahead,first,own,nearest]=await Promise.all([
        redis<number>("ZCOUNT",key,"-inf","("+ms),
        redis<string[]>("ZRANGE",key,0,0,"WITHSCORES"),
        id?redis<string|null>("ZSCORE",key,id):null,
        redis<string[]>("ZREVRANGEBYSCORE",key,"("+ms,"-inf","WITHSCORES","LIMIT",0,2),
      ]);
      // A previous personal best isn't an extra opponent.
      const rank=1+ahead-(own!==null && Number(own)<ms?1:0);
      const rival = nearest?.[nearest[0] === id ? 3 : 1];
      return Response.json({rank,...(rival && {next:Number(rival)/1000}),leader:first?.[1]?Number(first[1])/1000:null},{headers:{"Cache-Control":"no-store"}});
    }
    const weekly=q.get("championship")==="weekly";
    const tour=weekly||q.get("championship")==="1";
    if(tour&&(space!=="rally2"||challenge||car!==null))return Response.json({error:"Invalid championship"},{status:400});
    const board=weekly?periodBoardKey("rally2:tour:1",boardWindow("weekly")):tour?"rally2:tour:1":challenge?'rally2:daily:'+challenge.date:periodBoardKey(`${space}:${boardKey(selection)}${car===null?'':`:car${car}`}`,window);
    const id=await player();
    const [rows,total,rank]=await Promise.all([redis<string[]>('ZRANGE',board,offset,offset+19,'WITHSCORES'),redis<number>('ZCARD',board),id?redis<number|null>('ZRANK',board,id):null]);
    const ids=rows.filter((_,i)=>i%2===0);
    const metadata=ids.length?await redis<(string|null)[]>('HMGET',`${board}:info`,...ids):[];
    const entries=ids.map((member,i)=>({...JSON.parse(metadata[i]||'{}'),rank:offset+i+1,time:Number(rows[i*2+1])/1000,mine:member===id}));
    let me=null;
    if(id && rank!==null) {
      const [info,score]=await Promise.all([redis<string|null>('HGET',`${board}:info`,id),redis<string>('ZSCORE',board,id)]);
      me={...JSON.parse(info||'{}'),rank:rank+1,time:Number(score)/1000,mine:true};
    }
    const ahead=space==='rally2'&&rank!==null&&rank>0 ? await redis<string[]>('ZRANGE',board,rank-1,rank-1,'WITHSCORES'):null;
    const gap=me&&ahead?.[1] ? Math.max(0,me.time-Number(ahead[1])/1000) : null;
    return Response.json({entries,total,me,gap,more:offset+20<total,window},{headers:{'Cache-Control':'no-store'}});
  } catch {return Response.json({error:'Leaderboard temporarily unavailable. Try again shortly.'},{status:503});}
}
const saveScript=`
local receipt='tour:'..ARGV[1]..':'..ARGV[2]..':'
local raw=redis.call('GET',KEYS[1])
if not raw then return 0 end
if tonumber(ARGV[5])>0 and (raw==receipt..'1' or raw==receipt..'0') then return 1+tonumber(string.sub(raw,-1)) end
if string.sub(raw,1,5)=="tour:" then return 0 end
redis.call('DEL',KEYS[1])
local stage=tonumber(ARGV[5]) or 0
local counted=0
local count=#KEYS
if stage>0 then count=count-2 end
for i=2,count do
 local old=redis.call('ZSCORE',KEYS[i],ARGV[1])
 if not old or tonumber(ARGV[2])<tonumber(old) then
  redis.call('ZADD',KEYS[i],ARGV[2],ARGV[1])
  redis.call('HSET',KEYS[i]..':info',ARGV[1],ARGV[3])
  if (i<=3 or (i<=5 and string.sub(KEYS[i],1,7)=='rally2:')) and ARGV[4]~='' then redis.call('HSET',KEYS[i]..':replays',ARGV[1],ARGV[4]) else redis.call('HDEL',KEYS[i]..':replays',ARGV[1]) end
 end
 if i==4 or i==5 then redis.call('EXPIRE',KEYS[i]..':replays',691200) end
 if i==6 then
  redis.call('EXPIRE',KEYS[i],172800)
  redis.call('EXPIRE',KEYS[i]..':info',172800)
 end
end
-- Only accumulate independently validated stages in sequence for this driver.
if stage>0 then
 local progress=KEYS[count+1]
 local cup=KEYS[count+2]
 local prior=redis.call('HGET',progress,'stage')
 local week=string.match(KEYS[4],':week:(.+)$')
 local retry=ARGV[7]=='retry'
 local sameCar=redis.call('HGET',progress,'car')==ARGV[6]
 local previous=tonumber(redis.call('HGET',progress,'last'))
 local repeatLeg=retry and sameCar and tonumber(prior)==stage and previous
 local advance=not retry and (stage==1 or (sameCar and tonumber(prior)==stage-1))
 if advance or repeatLeg then
  local leg=tonumber(ARGV[2])
  local total=leg
  if repeatLeg then
   -- Replacing the last split is atomic. Never add the same stage twice.
   leg=math.min(leg,previous)
   total=tonumber(redis.call('HGET',progress,'time'))-previous+leg
  elseif stage>1 then
   total=total+tonumber(redis.call('HGET',progress,'time'))
  end
  if stage==1 and week and (advance or leg<previous) then
   redis.call('HSET',progress,'week',week)
  end
  -- Retain the final split too, until a new tour starts or progress expires.
  redis.call('HSET',progress,'stage',stage,'car',ARGV[6],'time',total,'last',leg)
  redis.call('EXPIRE',progress,2592000)
  counted=1
  if stage<7 then
   local split=cup..':through:'..stage
   local bestSplit=redis.call('ZSCORE',split,ARGV[1])
   if not bestSplit or total<tonumber(bestSplit) then redis.call('ZADD',split,total,ARGV[1]) end
  else
   local best=redis.call('ZSCORE',cup,ARGV[1])
   if not best or total<tonumber(best) then
    redis.call('ZADD',cup,total,ARGV[1])
    redis.call('HSET',cup..':info',ARGV[1],ARGV[3])
   end
   if week and redis.call('HGET',progress,'week')==week then
    local board=cup..':week:'..week
    local weeklyBest=redis.call('ZSCORE',board,ARGV[1])
    if not weeklyBest or total<tonumber(weeklyBest) then
     redis.call('ZADD',board,total,ARGV[1])
     redis.call('HSET',board..':info',ARGV[1],ARGV[3])
     redis.call('EXPIRE',board,1209600)
     redis.call('EXPIRE',board..':info',1209600)
    end
   end
  end
 end
end
if stage>0 then
 -- Keep a short, player-bound acknowledgement for a lost HTTP response.
 redis.call('SET',KEYS[1],receipt..counted,'EX',1800)
 return 1+counted
end
return 1`;
export async function POST(request:Request) {
  if(!configured()) return unavailable();
  if(!sameOrigin(request)) return Response.json({error:'Invalid origin'},{status:403});
  try {
    if(Number(request.headers.get('content-length'))>300000) return new Response(null,{status:413});
    const text=await request.text(); if(text.length>300000) return new Response(null,{status:413});
    const {run,name,time,trace,replay,edition}=JSON.parse(text);
    const space=competition(edition);
    if(!space)return Response.json({error:"Invalid competition"},{status:400});
    if(typeof run!=='string'||!/^[a-f0-9-]{36}$/.test(run)||!validName(name)) return Response.json({error:'Use a name with 2–20 letters, numbers, spaces, dots, underscores or hyphens.'},{status:400});
    const id=await player(); if(!id) return Response.json({error:'Start a new run to submit a time.'},{status:403});
    if(!await rateLimit(id,'submit',6)) return Response.json({error:'Please wait a minute before submitting again.'},{status:429});
    const raw=await redis<string|null>('GET',`${space}:run:${run}`);
    if(!raw) return Response.json({error:'This run expired or was already submitted. Start a new run.'},{status:400});
    const receipt='tour:'+id+':'+Math.round(time*1000)+':';
    if(space==='rally2' && (raw===receipt+'1'||raw===receipt+'0'))
      return Response.json({saved:true,counted:raw.endsWith('1')});
    if(raw.startsWith('tour:'))return Response.json({error:'Already submitted'},{status:409});
    const stored=JSON.parse(raw) as {player:string;selection:StageSelection;car:number;started:number;championship?:boolean;retry?:boolean};
    if(stored.player!==id || !validateRun(stored.selection,time,trace,(Date.now()-stored.started)/1000,space==="rally2")) return Response.json({error:'This run could not be verified. Try again and pass every checkpoint.'},{status:400});
    if(replay!==undefined && !replayAgrees(replay,stored.selection,stored.car,time,trace))return Response.json({error:'Replay does not match this run.'},{status:400});
    const board=`${space}:${boardKey(stored.selection)}`;
    const window=boardWindow('weekly',new Date(stored.started));
    const challenge=daily(new Date(stored.started));
    const extra=space==="rally2"&&matches(stored.selection,stored.car,challenge)?["rally2:daily:"+challenge.date]:[];
    const stage=space==="rally2"&&stored.championship?tourStage(stored.selection):0;
    if(stage)extra.push("rally2:tour:1:progress:"+id,"rally2:tour:1");
    const saved=await redis<number>('EVAL',saveScript,5+extra.length,`${space}:run:${run}`,board,`${board}:car${stored.car}`,periodBoardKey(board,window),periodBoardKey(`${board}:car${stored.car}`,window),...extra,id,Math.round(time*1000),JSON.stringify({name:name.trim(),car:stored.car}),replay ? JSON.stringify(replay) : "",stage,stored.car,...(stage && stored.retry ? ["retry"] : []));
    if(!saved) return Response.json({error:'Run already submitted.'},{status:409});
    return Response.json({saved:true,week:window.week,...(stage?{counted:saved===2}:{})});
  } catch {return Response.json({error:'Could not submit the time. Please try again.'},{status:503});}
}
