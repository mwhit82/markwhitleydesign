import { gateRadius } from "./course-width";
import { rejoinPenalty } from "./checkpoints";
import { mountainStage,courseScale,lapCount, boardKey, validSelection, compatibleCar, stagePoints, checkpointIndices, type StageSelection } from './stages';
export type GhostSource = 'off' | 'personal' | 'leader' | 'rival';
export type Replay = { version:1|2; car:number; selection:StageSelection; time:number; samples:number[][] };
export function replayKey(selection:StageSelection,car:number) {return `rally-replay:${boardKey(selection)}:${car}`;}
export function validReplay(value:unknown): value is Replay {
 if(!value || typeof value!=='object')return false;
 const r=value as Replay;
 if(![1,2].includes(r.version) || !Number.isInteger(r.car)||r.car<0||r.car>10||!validSelection(r.selection)||!compatibleCar(r.selection,r.car)||!Number.isFinite(r.time)||r.time<=0||r.time>600||!Array.isArray(r.samples)||r.samples.length<2||r.samples.length>2600)return false;
 const extent=courseScale(r.selection),maxHeight=mountainStage(r.selection)?64:16;
 let previous=-1;
 for(const s of r.samples){if(!Array.isArray(s)||s.length!==(r.version===2?7:4)||!s.every(Number.isFinite)||s[0]<0||s[0]<previous||s[0]>r.time+.01||Math.abs(s[1])>100*extent||Math.abs(s[2])>100*extent)return false;if(r.version===2&&(s[4]<-.5||s[4]>maxHeight||Math.abs(s[5])>1.2||Math.abs(s[6])>1.2))return false;previous=s[0];}
 return r.samples[0][0]<=.1 && Math.abs(previous-r.time)<.01;
}
export function headingBetween(a:number,b:number,t:number){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
// Ranked V2 ghosts hold at the departure point until the penalty expires.
function rejoinGap(a:number[],b:number[]){
 return Math.abs(b[0]-a[0]-rejoinPenalty)<0.00001;
}
export function replayPose(r:Replay,time:number) {
 if(time<0||time>r.time)return null;
 let lo=0,hi=r.samples.length-1;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(r.samples[mid][0]<=time)lo=mid;else hi=mid;}
 const a=r.samples[lo],b=r.samples[hi],t=Math.max(0,Math.min(1,(time-a[0])/Math.max(.000001,b[0]-a[0])));
 if(r.selection?.tour===2 && rejoinGap(a,b) && time<b[0])
  return {x:a[1],z:a[2],angle:a[3],y:a[4],pitch:a[5],roll:a[6],vx:0,vz:0,speed:0};
 const extra=r.version===2?{y:a[4]+(b[4]-a[4])*t,pitch:a[5]+(b[5]-a[5])*t,roll:a[6]+(b[6]-a[6])*t}:{};
 const duration=Math.max(.001,b[0]-a[0]);
 return {...extra,vx:(b[1]-a[1])/duration,vz:(b[2]-a[2])/duration,x:a[1]+(b[1]-a[1])*t,z:a[2]+(b[2]-a[2])*t,angle:headingBetween(a[3],b[3],t),speed:Math.hypot(b[1]-a[1],b[2]-a[2])/Math.max(.001,b[0]-a[0])};
}
export function matchingReplay(r:unknown,selection:StageSelection,car:number,time?:number):r is Replay {
 return validReplay(r)&&r.car===car&&boardKey(r.selection)===boardKey(selection)&&(time===undefined||Math.abs(r.time-time)<.001);
}

// Approximate entry times into the same seven-unit checkpoint circles, from 4 Hz samples.
export function checkpointSplits(replay:Replay):(number|undefined)[]{
 const radius=replay.selection.tour===2?gateRadius:7;
 const points=stagePoints(replay.selection),times:(number|undefined)[]=Array(18*lapCount(replay.selection)).fill(undefined);let cursor=0;
 for(let i=1;i<replay.samples.length&&cursor<times.length;i++){
  const a=replay.samples[i-1],b=replay.samples[i],dx=b[1]-a[1],dz=b[2]-a[2],length=dx*dx+dz*dz;
  if(replay.selection.tour===2 && rejoinGap(a,b))continue;
  while(cursor<times.length){
   const p=points[checkpointIndices[cursor%18]],x=a[1]-p.x,z=a[2]-p.z,c=x*x+z*z-radius*radius;
   const along=2*(x*dx+z*dz),disc=along*along-4*length*c;
   const u=c<=0?0:length>0&&disc>=0?(-along-Math.sqrt(disc))/(2*length):-1;
   if(u<0||u>1)break;
   if(cursor%18===17){const previous=points[649];if(dx*(p.x-previous.x)+dz*(p.z-previous.z)<=0)break;}
   times[cursor++]=a[0]+(b[0]-a[0])*u;
  }
 }
 return times;
}

// Kept only for the instant replay. The server and personal ghost format stay unchanged.
export type MotorSample={hand?:boolean;steer?:number;time:number;speed:number;rpm:number;limited:boolean;throttle:number;brake:number;corner:number;sliding:boolean};
export function replayMotor(samples:MotorSample[],time:number){
 if(!samples.length)return;
 let lo=0,hi=samples.length-1;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(samples[mid].time<=time)lo=mid;else hi=mid;}
 const a=samples[lo],b=samples[hi];
 const t=Math.max(0,Math.min(1,(time-a.time)/Math.max(.001,b.time-a.time)));
 return {...(t<.5?a:b),speed:a.speed+(b.speed-a.speed)*t,rpm:a.rpm+(b.rpm-a.rpm)*t};
}
