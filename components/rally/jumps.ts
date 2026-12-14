import * as T from 'three';
import type {StageSelection} from './stages';
export type Ramp={index:number;height:number;half?:number;show?:boolean;compact?:boolean;grade?:boolean};
export const legacyRamps:Ramp[]=[{index:135,height:.85},{index:325,height:2.2},{index:515,height:.85}];
/** Bidirectional straight-run clearance, measured in world units rather than sample count. */
export function selectRamps(points:T.Vector3[],selection:StageSelection,compact=false):Ramp[]{
 if(selection.stage==='kart')return [];
 const step=points.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(points[i]),0)/(points.length-1),half=Math.ceil((compact?7:9)/step),clear=Math.max(Math.ceil((compact?17:28)/step),half*(compact?2:3)+1),chosen:Ramp[]=[];
 const candidates=Array.from({length:Math.max(0,points.length-clear*2)},(_,i)=>i+clear).sort((a,b)=>points[a].x-points[b].x||points[a].z-points[b].z);
 for(const i of candidates){
  if(compact && Math.min(i,points.length-1-i)*step<27)continue;
  if(chosen.some(r=>Math.abs(r.index-i)*step<65))continue;
  const direction=points[i+clear].clone().sub(points[i-clear]).normalize();
  let valid=true;
  for(let j=i-clear;j<i+clear;j+=2){const d=points[Math.min(j+2,points.length-1)].clone().sub(points[j]).normalize();if(d.dot(direction)<(compact?.94:.965)){valid=false;break;}}
  if(!valid)continue;
  // Avoid another section of road running through the supporting embankment.
  if(points.some((p,j)=>Math.abs(j-i)>(compact?Math.ceil(21/step):clear)&&p.distanceTo(points[i])<18))continue;
  chosen.push({index:i,...(compact?{compact}:{}),height:compact?1.85:selection.stage==='nyc'?1.35:selection.stage==='mx'?4:selection.stage==='neon'?1.8:chosen.length===0?2.8:1.6,half,show:selection.stage!=='nyc'&&chosen.length===0});if(chosen.length===(compact?1:selection.stage==='mx'?5:3))break;
 }
 return chosen;
}
// A jump on a pass is measured from the local grade, not sea level.
export function gradeHeight(index:number,ramps:Ramp[]){
 let y=0;
 for(const r of ramps)if(r.grade){
   const u=Math.abs(index-r.index)/(r.half??12);
   if(u<1)y+=r.height*(1-u*u*(3-2*u));
 }
 return y;
}
export function rampHeight(index:number,ramps:Ramp[]=legacyRamps){
 let y=0,graded=false;
 for(const r of ramps){
  if(r.grade){graded=true;continue;}
  const half=r.half??12,u=(index-(r.index-half))/(2*half);
  if(u>0&&u<1)y=Math.max(y,r.height*Math.sin(Math.PI*u)**2);
 }
 return graded?y+gradeHeight(index,ramps):y;
}
export function elevationPose(index:number,speed:number,reduced=false,ramps:Ramp[]=legacyRamps){
 let y=rampHeight(index,ramps),pitch=0,roll=0;
 for(const r of ramps){if(r.grade)continue;const half=r.half??12,u=(index-(r.index-half))/(2*half),lift=Math.max(0,Math.min(1,(speed-7)/18));
  if(u>0&&u<1)pitch=-Math.sin(2*Math.PI*u)*r.height*.12;
  if(u>.5&&u<1.3){y+=r.height*lift*Math.sin((u-.5)/.8*Math.PI);pitch*=.5;}
  if(!reduced&&u>=1.3&&u<1.55){const t=(u-1.3)/.25;roll=Math.sin(t*Math.PI*4)*(1-t)*lift*.06;}
 }return {y,pitch,roll};
}
