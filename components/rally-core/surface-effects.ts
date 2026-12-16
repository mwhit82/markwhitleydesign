import * as T from 'three';
import {rampHeight,legacyRamps,type Ramp} from './jumps';
import {PuddleDrag,insidePuddle} from './puddles';
import type {StageSelection} from './stages';
export const TRACK_CAP=512,SPLASH_CAP=64;
/** Two batched meshes, fixed allocations. Cosmetic only: never alters grip or collision. */
export class SurfaceEffects {
 group=new T.Group();drag=new PuddleDrag();
 tracks:T.InstancedMesh;splashes:T.InstancedMesh;
 puddles:{x:number;z:number;y:number;radius:number;angle:number;rx:number;rz:number}[]=[];
 private age=new Float32Array(TRACK_CAP).fill(8);
 private travelled=0;private bornDistance=new Float32Array(TRACK_CAP);
 private alpha=new T.InstancedBufferAttribute(new Float32Array(TRACK_CAP),1);
 private life=new Float32Array(SPLASH_CAP);
 useWheelSpray=false;
 private splashRemaining=0;
 private positions=new Float32Array(SPLASH_CAP*3);
 private velocities=new Float32Array(SPLASH_CAP*3);
 private cursor=0;private splashCursor=0;private clock=0;private splashClock=0;
 private object=new T.Object3D();private previous=new T.Vector3();private hasPrevious=false;
 mud=0;snow=0;
 private selection:StageSelection;
 constructor(selection:StageSelection,points:T.Vector3[],private reduced:boolean,private routePoints:T.Vector3[]=points,private ramps:Ramp[]=legacyRamps,seasonal=false,bridges:readonly T.Vector3[]=[]){
  this.selection=selection;
  this.group.name="surface-effects";
  const material=new T.MeshBasicMaterial({color:selection.stage==='alpine'?'#667f85':'#51402c',transparent:true,depthWrite:false,opacity:.32,polygonOffset:true,polygonOffsetFactor:-1});
  const geometry=new T.PlaneGeometry(.32,1);
  geometry.setAttribute('trailAlpha',this.alpha);
  material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute float trailAlpha; varying float vTrailAlpha;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTrailAlpha=trailAlpha;');
   shader.fragmentShader='varying float vTrailAlpha;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vTrailAlpha;');
  };
  material.customProgramCacheKey=()=> 'rally-trail-v1';
  this.tracks=new T.InstancedMesh(geometry,material,TRACK_CAP);this.tracks.frustumCulled=false;this.tracks.renderOrder=2;this.tracks.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(this.tracks);
  this.splashes=new T.InstancedMesh(new T.IcosahedronGeometry(.13,0),new T.MeshBasicMaterial({color:'#d2e8ea',transparent:true,opacity:.65,depthWrite:false}),SPLASH_CAP);this.splashes.frustumCulled=false;this.splashes.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(this.splashes);
  if(selection.weather==='rain'||selection.stage==='mx'){
   const geo=new T.CircleGeometry(1,18),mat=new T.MeshStandardMaterial({color:'#7d9b9d',roughness:.12,metalness:.15,transparent:true,opacity:.65,depthWrite:false});
   // Sample flat stretches on both sides of the racing line. Keep classic
   // puddles unchanged and cap V2 water meshes even on long sandbox routes.
   const sites=seasonal ? wetSites(points,this.ramps,bridges) : [83,197,395,427,592];
   for(const index of sites){
    if(!seasonal && rampHeight(index,this.ramps)>.05)continue;
    const p=points[index],next=points[index+1],a=Math.atan2(next.x-p.x,next.z-p.z);
    const side=index%2?1:-1;
    const offset=seasonal ? .75+2.55*Math.abs(Math.sin(index*.73)) : 1;
    const x=p.x+Math.cos(a)*side*offset,z=p.z-Math.sin(a)*side*offset;
    const rx=seasonal?2.05+1.45*Math.abs(Math.sin(index*.39)):4;
    const rz=seasonal?2.85+2.45*Math.abs(Math.cos(index*.74)):5.2;
    const mesh=new T.Mesh(geo,mat);mesh.rotation.set(-Math.PI/2,0,a);mesh.scale.set(rx,rz,1);mesh.position.set(x,.065,z);mesh.renderOrder=1;this.group.add(mesh);this.puddles.push({x,z,y:.065,radius:rz,angle:a,rx,rz});
   }
  }
  this.reset();
 }
 reset(){this.splashRemaining=0;this.splashes.visible=false;this.drag.reset();this.mud=0;this.snow=0;this.clock=0;this.splashClock=0;this.hasPrevious=false;this.age.fill(8);this.travelled=0;this.bornDistance.fill(0);this.alpha.array.fill(0);this.alpha.needsUpdate=true;this.life.fill(0);this.object.scale.setScalar(0);this.object.updateMatrix();for(let i=0;i<TRACK_CAP;i++)this.tracks.setMatrixAt(i,this.object.matrix);for(let i=0;i<SPLASH_CAP;i++)this.splashes.setMatrixAt(i,this.object.matrix);this.tracks.instanceMatrix.needsUpdate=true;this.splashes.instanceMatrix.needsUpdate=true;}
 update(dt:number,car:T.Vector3,angle:number,speed:number,racing:boolean){
  if(dt<=0)return;
  this.clock+=dt;this.splashClock-=dt;
  const distance=this.hasPrevious?car.distanceTo(this.previous):0;
  if(racing&&speed>1){
   const accumulation=surfaceAccumulation(this.selection,dt,speed,this.mud,this.snow);
   this.mud=accumulation.mud;this.snow=accumulation.snow;
   if(this.tracks.visible&&this.clock>=.06&&distance>.28&&distance<5){
    const dx=car.x-this.previous.x,dz=car.z-this.previous.z;
    for(const side of (this.selection.stage==='mx'?[0]:[-1,1])){
     const i=this.cursor++%TRACK_CAP;
     const nearest=this.routePoints.reduce((best,p,j)=>Math.hypot(p.x-car.x,p.z-car.z)<Math.hypot(this.routePoints[best].x-car.x,this.routePoints[best].z-car.z)?j:best,0);
     this.object.position.set((car.x+this.previous.x)/2+Math.cos(angle)*side,.073+rampHeight(nearest,this.ramps),(car.z+this.previous.z)/2-Math.sin(angle)*side);
     this.object.rotation.set(-Math.PI/2,0,Math.atan2(dx,dz));this.object.scale.set(1,Math.min(2.5,distance+.1),1);this.object.updateMatrix();this.tracks.setMatrixAt(i,this.object.matrix);this.age[i]=0;this.bornDistance[i]=this.travelled;
    }
    this.travelled+=distance;this.tracks.instanceMatrix.needsUpdate=true;this.previous.copy(car);this.clock=0;
   }
   if(!this.useWheelSpray&&this.splashClock<=0&&this.puddles.some(p=>(this.selection.stage==='mx'?[0]:[-1,1]).some(side=>insidePuddle(p,car.x+Math.cos(angle)*side,car.z-Math.sin(angle)*side)))){
    this.splashClock=.12;this.splashRemaining=.85;
    for(let n=0;n<(this.reduced?4:Math.min(28,10+Math.floor(speed)));n++){
     const i=this.splashCursor++%SPLASH_CAP,j=i*3,side=n%2?1:-1;
     this.life[i]=.85;this.positions.set([car.x+Math.cos(angle)*side*(this.selection.stage==='mx'?.2:1),.2,car.z-Math.sin(angle)*side],j);
     this.velocities.set([Math.cos(angle)*side*(3+speed*.25),3.5+Math.random()*3,-Math.sin(angle)*side*(3+speed*.25)],j);
    }
   }
  }
  if(!this.hasPrevious||!racing||distance>=5||speed<=1){this.previous.copy(car);this.hasPrevious=true;}
  if(this.tracks.visible){for(let i=0;i<TRACK_CAP;i++){this.age[i]=Math.min(8,this.age[i]+dt);this.alpha.setX(i,Math.max(0,Math.min(1-this.age[i]/8,1-(this.travelled-this.bornDistance[i])/61.5)));}this.alpha.needsUpdate=true;}
  // Idle splashes have no geometry to submit or matrices to upload.
  if(this.splashRemaining<=0)return;
  this.splashRemaining-=dt;this.splashes.visible=this.splashRemaining>0;
  for(let i=0;i<SPLASH_CAP;i++){
   if(this.life[i]<=0)continue;this.life[i]=Math.max(0,this.life[i]-dt);const j=i*3;this.velocities[j+1]-=dt*8;
   for(let k=0;k<3;k++)this.positions[j+k]+=this.velocities[j+k]*dt;
   this.object.position.set(this.positions[j],Math.max(.08,this.positions[j+1]),this.positions[j+2]);this.object.rotation.set(0,0,0);this.object.scale.setScalar(this.life[i]/.85);this.object.updateMatrix();this.splashes.setMatrixAt(i,this.object.matrix);
  }this.splashes.instanceMatrix.needsUpdate=true;
 }
}
export function createMud(color:string,length=4.1){
 const material=new T.MeshStandardMaterial({color,roughness:1,transparent:true,opacity:0,depthWrite:false});
 const mud=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,64);mud.name='car-mud';mud.castShadow=false;
 const o=new T.Object3D();let seed=13;const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 for(let i=0;i<64;i++){
  const side=i%2?1:-1;
  if(i<48){o.position.set(side*1.08,.65+rand()*.5,(rand()-.5)*(length-.25));o.scale.set(.025,.09+rand()*.16,.12+rand()*.23);}
  else if(i<56){o.position.set((rand()-.5)*1.8,.7+rand()*.25,length/2+.035);o.scale.set(.15+rand()*.2,.10+rand()*.12,.035);}
  else{o.position.set((rand()-.5)*1.6,1.38,1.25+rand()*.5);o.scale.set(.12+rand()*.2,.025,.15+rand()*.2);}
  o.rotation.set(0,0,rand());o.updateMatrix();mud.setMatrixAt(i,o.matrix);
 }
 return mud;
}

export function surfaceAccumulation(s:StageSelection,dt:number,speed:number,mud:number,snow:number){
 if(dt<=0||speed<=1||(s.stage==='kart'&&s.weather!=='rain'&&s.weather!=='snow'))return {mud,snow};
 const snowy=s.stage==='alpine'||s.weather==='snow',wet=s.weather==='rain';
 return {mud:Math.min(1,mud+dt*speed*(snowy?.00012:(s.stage==='mountain'||s.stage==='nyc')?(wet?.0012:.00035):wet?.0025:.0015)),snow:Math.min(1,snow+dt*(snowy?(s.weather==='snow'?.018:.007):0))};
}
export function createSnow(length=4.1){
 const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:'#f2f6ed',roughness:1,transparent:true,opacity:0,depthWrite:false}),48);mesh.name='car-snow';
 const o=new T.Object3D();let seed=37;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
 for(let i=0;i<48;i++){
  if(i<24){o.position.set((rand()-.5)*1.65,2.115,(rand()-.5)*1.35-.12);o.scale.set(.15+rand()*.17,.04+rand()*.09,.14+rand()*.2);}
  else if(i<36){o.position.set((rand()-.5)*1.65,1.395,length/2-.6+(rand()-.5)*.55);o.scale.set(.15+rand()*.18,.045,.10+rand()*.14);}
  else if(i>=42){o.position.set((rand()-.5)*1.65,.75+rand()*.2,length/2+.035);o.scale.set(.16,.1,.045);}
  else {const side=i%2?1:-1;o.position.set(side*1.09,.88+(i%3)*.12,(i%4<2?1:-1)*1.3);o.scale.set(.035,.14,.24);}
  o.rotation.set(0,rand()*3,0);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
 }return mesh;
}

/** Small deposits on kart nose and side pods; helmet, lamps and steering remain clear. */
export function createKartCoating(snow:boolean){
 const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({color:snow?'#edf1e9':'#6b5840',roughness:1,transparent:true,opacity:0,depthWrite:false}),24);mesh.name=snow?'car-snow':'car-mud';const o=new T.Object3D();
 for(let i=0;i<24;i++){if(i<12)o.position.set((i%4-1.5)*.32,.86,1+(Math.floor(i/4)-1)*.2);else o.position.set(i%2?.85:-.85,.94,((i-12)%6-2.5)*.24);o.scale.set(.14,.025,.12);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);}return mesh;
}

// Try one flat patch per tenth before filling gaps on mountain stages.
// Distance checks use world space so the other side of a hairpin counts.
function wetSites(points:T.Vector3[], ramps:Ramp[], bridges:readonly T.Vector3[]) {
 const end=points.length-1;
 const sites:number[]=[];
 const elevated=points.filter((_,i)=>rampHeight(i,ramps)>.03);
 const candidates:number[]=[];
 for(let i=13;i<end-15;i+=3){
  const p=points[i];
  if(Math.abs(i-Math.round(i*18/end)*end/18)<5)continue;
  if(bridges.some(b=>b.distanceToSquared(p)<14**2))continue;
  if(elevated.some(q=>q.distanceToSquared(p)<6.5**2))continue;
  candidates.push(i);
 }
 for(const spacing of [28,19]){
  for(let sector=0;sector<10 && sites.length<10;sector++){
   const middle=(sector+.5)*end/10;
   let best=-1;
   for(const i of candidates){
    const distance=Math.abs(i-middle);
    if(spacing===28 && distance>end/20)continue;
    if(best>=0 && distance>=Math.abs(best-middle))continue;
    if(sites.some(j=>points[j].distanceToSquared(points[i])<spacing**2))continue;
    best=i;
   }
   if(best>=0)sites.push(best);
  }
 }
 return sites.sort((a,b)=>a-b);
}
