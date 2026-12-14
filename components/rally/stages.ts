import {courseWeather,regions,type Region,type Yard} from "../rally-v2/destinations";
import { CatmullRomCurve3, Vector3 } from 'three';
export const stages = [
  { id:'forest', name:'Forest Run', surface:'Gravel', ground:'#87966d', road:'#baa17e', edge:'#ae9472', sky:'#c6c5a8', dust:'#cab998', grip:1, conditions:['clear','rain','fog'], points:[[-64,55],[-66,18],[-45,-5],[-64,-34],[-35,-58],[1,-48],[24,-66],[61,-48],[64,-14],[36,0],[60,23],[41,55],[5,42],[-20,62],[-49,48]] },
  { id:'mountain', name:'Mountain Pass', surface:'Tarmac', ground:'#8d918a', road:'#666c70', edge:'#b5b1a0', sky:'#c5d4db', dust:'#b2c4cc', grip:1.22, conditions:['clear','rain','fog','snow'], points:[[-66,59],[-61,25],[-29,32],[-40,4],[-65,-8],[-56,-43],[-20,-60],[-6,-25],[21,-43],[54,-59],[65,-25],[34,-5],[57,19],[35,44],[64,60]] },
  { id:'alpine', name:'Alpine Sprint', surface:'Snow', ground:'#dce6e6', road:'#b4cbd4', edge:'#f2f0e8', sky:'#cbdce5', dust:'#f5f7f3', grip:.72, conditions:['clear','snow','fog'], points:[[-65,55],[-42,44],[-57,15],[-38,-8],[-60,-38],[-29,-59],[1,-39],[28,-60],[55,-40],[34,-17],[62,4],[43,31],[13,26],[-6,52],[25,62]] },
  { id:'desert', name:'Desert Dash', surface:'Sand', ground:'#cda577', road:'#e0bc86', edge:'#bb8f60', sky:'#e9c997', dust:'#e5c392', grip:.86, conditions:['clear','wind','haze'], points:[[-64,55],[-62,3],[-37,-18],[-62,-49],[-26,-62],[2,-44],[35,-60],[63,-35],[37,-7],[61,16],[49,54],[16,44],[-4,63],[-26,39]] },
  { id:'kart', name:'Countryside Karting', surface:'Outdoor circuit', ground:'#82956a', road:'#4e555b', edge:'#da6642', sky:'#c0cbd0', dust:'#a9aaa1', grip:1.3, conditions:['clear','rain','fog','snow'], points:[[-58,52],[-62,15],[-62,-45],[-32,-58],[5,-56],[5,-25],[-26,-22],[-27,8],[7,13],[29,-10],[55,-45],[64,-17],[56,20],[33,45],[-3,55],[-35,53]] },
  { id:'nyc', name:'NYC Special', surface:'City tarmac', ground:'#98958a', road:'#51595c', edge:'#cbc8b9', sky:'#bfcbd4', dust:'#a8aaa5', grip:1.22, conditions:['clear','rain','fog'], points:[[-55,52],[-55,28],[-55,-10],[-55,-47],[-45,-55],[-12,-55],[-5,-47],[-5,-20],[6,-13],[47,-48],[59,-39],[59,-10],[48,1],[15,1],[7,10],[7,36],[17,44],[49,44],[56,53],[43,59],[-25,59],[-48,59]] },
  { id:'neon', name:'Neon District', surface:'Hover circuit', ground:'#293044', road:'#33354a', edge:'#7c52ab', sky:'#69758c', dust:'#8794b4', grip:1.22, conditions:['clear','rain','fog'], points:[[-60,54],[-60,15],[-60,-42],[-44,-57],[-12,-57],[4,-45],[4,-13],[25,-13],[53,-47],[63,-28],[63,18],[43,37],[17,37],[0,57],[-35,57]] },
  { id:'mx', name:'Mudworks MX', surface:'Muddy motocross', ground:'#68774c', road:'#806044', edge:'#685035', sky:'#bdc9be', dust:'#a38b6b', grip:.98, conditions:['clear','rain','fog'], points:[[-60,54],[-61,18],[-59,-30],[-43,-56],[-11,-59],[21,-56],[57,-52],[64,-29],[48,-9],[15,-7],[-22,-6],[-29,13],[-10,29],[27,27],[57,42],[47,60],[14,62],[-23,60]] },
] as const;
export type StageId = typeof stages[number]['id'];
export type Weather = 'clear'|'rain'|'fog'|'snow'|'wind'|'haze';
export const timesOfDay = ['sunrise','midday','sunset','night'] as const;
export type TimeOfDay = typeof timesOfDay[number];
export const timeNames:Record<TimeOfDay,string>={sunrise:'Sunrise',midday:'Midday',sunset:'Sunset',night:'Night'};
export type StageSelection = { tour?:2; region?:Region;yard?:Yard;stage: StageId; weather: Weather; reverse: boolean; track?:1|2|3; laps?:1|3|5; circuitVersion?:2; timeOfDay?:TimeOfDay };
export function timeOfDay(s:StageSelection):TimeOfDay{return s.timeOfDay??'midday';}
export const initialStage: StageSelection = {stage:'forest',weather:'clear',reverse:false};
export const weatherNames: Record<Weather,string> = {clear:'Clear',rain:'Rain',fog:'Fog',snow:'Snowfall',wind:'Wind',haze:'Dust haze'};
export function stageDefinition(selection: StageSelection) { return stages.find(s=>s.id===selection.stage)!; }
export function validSelection(value: unknown): value is StageSelection {
  if(!value || typeof value !== 'object') return false;
  const s=value as StageSelection;
  if(s.tour!==undefined&&(s.tour!==2||isCircuit(s)))return false;
  if(s.yard!==undefined)return false;
  if(s.region!==undefined && (typeof s.region!=="string"||!Object.hasOwn(regions,s.region)||regions[s.region].stage!==s.stage||!regions[s.region].conditions.includes(s.weather)))return false;
  return (s.laps===undefined || (s.circuitVersion===2&&[1,3,5].includes(s.laps))) && (s.circuitVersion===undefined||s.circuitVersion===2) && (isCircuit(s)||(s.laps===undefined&&s.circuitVersion===undefined)) && (s.track===undefined || [1,2,3].includes(s.track)) && (trackNumber(s)<=trackNames[s.stage]?.length) && (!['nyc','neon','mx'].includes(s.stage)||(trackNumber(s)===1&&s.circuitVersion===2)) && (s.timeOfDay===undefined || timesOfDay.includes(s.timeOfDay)) && typeof s.reverse==='boolean' && stages.some(stage=>stage.id===s.stage && (s.tour?courseWeather(s):stage.conditions as readonly string[]).includes(s.weather));
}
export function isCircuit(s:Pick<StageSelection,'stage'>){return ['kart','nyc','neon','mx'].includes(s.stage);}
export function boardKey(s:StageSelection):string{
 if(s.yard)return "practice";
 if(s.tour)return "tour2:"+boardKey({...s,tour:undefined});
 if(s.region)return s.region+":"+boardKey({...s,region:undefined});
 if(isCircuit(s)&&s.circuitVersion===2){const key=`v3:${s.stage}:track${trackNumber(s)}:${s.reverse?'reverse':'forward'}:laps${lapCount(s)}`;return s.weather==='clear'&&timeOfDay(s)==='midday'?key:`${key}:${s.weather}:${timeOfDay(s)}`;}
 const key=`v2:${s.stage}:${s.weather}:${s.reverse?'reverse':'forward'}`;const timed=timeOfDay(s)==='midday'?key:`${key}:${timeOfDay(s)}`;return trackNumber(s)===1?timed:`${timed}:track${trackNumber(s)}`;
}
export function mountainStage(s?:StageSelection){
 return !!s?.tour && (s.region==="scotland" || (s.stage==="mountain" && !s.region));
}
export function courseScale(s?: StageSelection){return s?.yard?2:s?.tour?1.42:1;}
export function stageCurve(selection: StageSelection) {
  return new CatmullRomCurve3(routeControlPoints(selection).map(([x,z])=>new Vector3(x,0,z)),isCircuit(selection)&&selection.circuitVersion===2,'catmullrom',.4);
}
export function stagePoints(selection: StageSelection) {
  const points = stageCurve(selection).getSpacedPoints(650);
  if(selection.yard)for(const point of points){point.x=Math.max(-152,Math.min(152,point.x));point.z=Math.max(-142,Math.min(142,point.z));}
  return selection.reverse ? points.reverse() : points;
}
export const checkpointIndices = Array.from({length:18},(_,i)=>Math.round((i+1)*650/18));
export function surfaceGrip(selection: StageSelection) {
  return stageDefinition(selection).grip * (selection.weather==='rain'?.78:selection.weather==='snow'?.82:1);
}

export function compatibleCar(selection:StageSelection,car:number){return Number.isInteger(car)&&(stageVehicle(selection.stage)===null?car>=0&&car<8:car===stageVehicle(selection.stage));}
export function stageTimes(stage:StageId):readonly TimeOfDay[]{return stages.some(s=>s.id===stage)?timesOfDay:[];}

export function trackNumber(s:StageSelection){return s.track??1;}
export const trackNames:Record<StageId,readonly string[]>={forest:['Forest Run','Fern Valley','Pine Ridge'],mountain:['Mountain Pass','Summit Switchbacks','Quarry Road'],alpine:['Alpine Sprint','Glacier Run','Snowbank Trail'],desert:['Desert Dash','Canyon Run','Dune Loop'],kart:['Meadow Circuit','Hedgerow Ring','Downs Sprint'],nyc:['Times Square Loop'],neon:['Neon Overdrive'],mx:['Mudworks Grand Loop']};
export function trackName(s:StageSelection){return s.yard?"Free play":(s.region?regions[s.region].names:trackNames[s.stage])[trackNumber(s)-1];}
// Hand-authored routes, not scaled copies. Existing track-one coordinates are unchanged.
const extraRoutes:Record<StageId,readonly (readonly (readonly [number,number])[])[]>={
 nyc:[],neon:[],mx:[],
 forest:[
 [[-64,58],[-63,18],[-58,-30],[-32,-59],[7,-58],[50,-49],[62,-18],[38,-4],[9,-20],[-16,-4],[-3,25],[30,28],[58,55]],
 [[-62,57],[-33,53],[-15,28],[-42,8],[-61,-20],[-41,-57],[-4,-55],[12,-30],[43,-54],[63,-29],[53,6],[23,6],[15,40],[53,59]]],
 mountain:[
 [[-65,57],[-61,18],[-27,22],[-14,1],[-49,-14],[-61,-43],[-32,-59],[5,-53],[45,-61],[62,-34],[36,-13],[12,3],[47,23],[61,56]],
 [[-63,58],[-31,50],[-48,25],[-63,-2],[-35,-24],[-57,-51],[-18,-60],[8,-38],[39,-56],[62,-31],[29,-8],[48,16],[17,35],[52,59]]],
 alpine:[
 [[-64,58],[-60,18],[-34,-2],[-53,-28],[-42,-57],[-4,-58],[29,-44],[59,-58],[61,-22],[30,-10],[4,10],[28,32],[60,55]],
 [[-62,58],[-28,51],[-6,26],[-30,6],[-58,-12],[-53,-49],[-19,-61],[8,-32],[37,-57],[61,-32],[53,2],[20,4],[9,39],[46,58]]],
 desert:[
 [[-64,58],[-62,13],[-43,-7],[-61,-38],[-33,-60],[6,-56],[45,-47],[61,-18],[35,1],[5,-12],[-8,16],[28,31],[61,57]],
 [[-63,58],[-27,52],[-12,26],[-42,7],[-62,-23],[-40,-56],[-4,-59],[17,-32],[45,-54],[63,-22],[42,4],[12,8],[22,39],[56,58]]],
 kart:[
 [[-62,58],[-61,15],[-60,-46],[-28,-59],[8,-55],[13,-26],[-25,-21],[-31,8],[5,25],[32,3],[37,-40],[63,-33],[62,17],[49,53],[16,58]],
 [[-62,58],[-62,13],[-59,-46],[-27,-59],[7,-55],[5,-24],[-29,-15],[-24,18],[6,39],[32,12],[32,-27],[60,-44],[64,3],[60,56]]]
};
export function routeControlPoints(s:StageSelection):readonly (readonly [number,number])[]{
 if(s.yard)return s.yard.path;
 if(s.tour){
  let line=routeControlPoints({...s,tour:undefined});
  if(!s.region && trackNumber(s)===1){
    // Open the forest approach and give the snow stage a long lakeside straight.
    if(s.stage==="forest")line=[[-64,55],[-63,12],[-61,-34],...line.slice(4)];
    if(s.stage==="alpine")line=[[-65,55],[-61,12],[-57,-38],...line.slice(5)];
  }
  const scale=courseScale(s);
  // Ease alternating kinks into sweepers. Keep both timing lines fixed on the enlarged map.
  return line.map(([x,z],i)=>{
   const a=line[i-1],b=line[i+1];
   if(!a||!b)return [x*scale,z*scale] as const;
   const mix=.105;
   return [(x+mix*(a[0]+b[0]-2*x))*scale,(z+mix*(a[1]+b[1]-2*z))*scale] as const;
  });
 }
 if(s.region){
  if(trackNumber(s)===1)return regions[s.region].points as [number,number][];
  const source=({scotland:"mountain",namibia:"forest",japan:"alpine"} as const)[s.region];
  return extraRoutes[source][trackNumber(s)-2].map(([x,z])=>[-x,z] as const);
 }
 return trackNumber(s)===1?stageDefinition(s).points:extraRoutes[s.stage][trackNumber(s)-2];}

export function lapCount(s:StageSelection){return isCircuit(s)&&s.circuitVersion===2?(s.laps??3):1;}
export function routeLength(s:StageSelection){const points=stagePoints(s);return points.slice(1).reduce((n,p,i)=>n+p.distanceTo(points[i]),0);}

/** Dedicated special vehicles keep existing rally indices and record keys stable. */
export function stageVehicle(stage:StageId):number|null{return ({kart:8,neon:9,mx:10} as Partial<Record<StageId,number>>)[stage]??null;}
export function hasCodriver(stage:StageId){return stageVehicle(stage)===null;}
export function stageLayouts(stage:StageId){return trackNames[stage].map((_,i)=>(i+1) as 1|2|3);}
