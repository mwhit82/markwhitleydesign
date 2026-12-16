import * as T from 'three';
import type {CheckpointEvent} from './checkpoints';
export class CheckpointEffects {
 group=new T.Group();
 private flags:{mesh:T.Mesh;original:T.Material|T.Material[]}[][]=Array.from({length:18},()=>[]);
 private states=new Set<number>();
 private materials:Record<'accepted'|'missed',T.MeshStandardMaterial>;
 private particles:T.InstancedMesh;
 private positions=Array.from({length:96},()=>new T.Vector3());
 private velocities=Array.from({length:96},()=>new T.Vector3());
 private life=new Float32Array(96);
 private cursor=0;
 private dirty=true;
 private dummy=new T.Object3D();
 private panels=new Map<string,T.CanvasTexture>();
 private face(symbol:string){
  const cached=this.panels.get(symbol);
  if(cached)return cached;
  const canvas=document.createElement("canvas");canvas.width=128;canvas.height=96;
  const c=canvas.getContext("2d")!;
  const passed=symbol==="✓", missed=symbol==="!",finish=symbol==="⚑";
  const ink="#09090f", accent=passed?"#82ffce":missed?"#ff795d":"#ffe000";
  c.fillStyle=ink;c.fillRect(0,0,128,96);
  c.fillStyle=accent;c.fillRect(3,3,122,90);
  c.fillStyle=ink;c.fillRect(7,7,114,82);
  if(finish){
   for(let i=0;i<6;i++)for(let j=0;j<4;j++)if((i+j)%2===0){
    c.fillStyle=j===3?accent:"#ffffff";c.fillRect(10+18*i,12+18*j,18,18);
   }
  }else{
   c.fillStyle=accent;c.font="italic 900 69px system-ui, sans-serif";c.textAlign="center";c.textBaseline="middle";
   c.fillText(symbol,62,51,105);
   for(let i=0;i<3;i++){
    c.fillStyle=["#ab66ff","#ff9984",accent][i];c.fillRect(34+i*21,82,18,7);
   }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  this.panels.set(symbol,map);
  return map;
 }
 private history:CheckpointEvent[]=[];
 private playhead=-1;
 constructor(private reduced:boolean,private seasonal=false,private sharedPanels?:Map<string,T.CanvasTexture>){
  if(sharedPanels)this.panels=sharedPanels;
  const material=(symbol:string,color:string)=>{
   if(this.seasonal){const map=this.face(symbol);return new T.MeshStandardMaterial({map,roughness:.6,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.48});}
   const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const c=canvas.getContext('2d')!;
   c.fillStyle=color;c.fillRect(0,0,64,64);c.fillStyle='#fff0d4';c.font='bold 52px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(symbol,32,35);
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return new T.MeshStandardMaterial({map,roughness:1,emissive:color,emissiveIntensity:.35});
  };
  this.materials={accepted:material('✓','#247250'),missed:material('!','#a76816')};
  this.particles=new T.InstancedMesh(new T.PlaneGeometry(.16,.28),new T.MeshBasicMaterial({side:T.DoubleSide}),96);
  this.particles.frustumCulled=false;this.particles.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const colors=this.seasonal?['#ffe000','#aa72ff','#fff','#ffbd62']:['#f9c447','#e95c40','#73c5ac','#f8eed6'];
  for(let i=0;i<96;i++)this.particles.setColorAt(i,new T.Color(colors[i%4]));
  this.group.add(this.particles);this.update(0);
 }
 // These canvas maps aren't in the scene until a car crosses a gate.
 warm(renderer:T.WebGLRenderer){
  for(const material of Object.values(this.materials))if(material.map)renderer.initTexture(material.map);
 }
 // Submit the two sign material variants and particle buffer once while
 // the garage is still displayed. Preserve flags when starting from a replay.
 preview(draw:()=>void){
  const pair=this.flags[0];
  const original=pair.map(f=>f.mesh.material),visible=this.particles.visible;
  try{
   pair.forEach((f,i)=>f.mesh.material=i?this.materials.missed:this.materials.accepted);
   this.particles.visible=true;
   draw();
  }finally{
   pair.forEach((f,i)=>f.mesh.material=original[i]);
   this.particles.visible=visible;
  }
 }
 register(index:number,mesh:T.Mesh){
  if(this.seasonal && mesh.material instanceof T.MeshStandardMaterial){
   const mat=mesh.material;
   mat.map=this.face(index===17?"⚑":String(index+1).padStart(2,"0"));
   mat.color.set(0xffffff);mat.roughness=.56;mat.emissiveMap=mat.map;
  }
  this.flags[index].push({mesh,original:mesh.material});}
 // Reconstruct accepted and missed gates at the actual crossing times,
 // including after a replay loop. Do not re-emit live HUD notices.
 seek(time:number){
  if(this.playhead<0 || (this.playhead>0 && this.history[this.playhead-1].time>time)){
   this.clearFlags();
   this.playhead=0;
  }
  while(this.playhead<this.history.length && this.history[this.playhead].time<=time){
   const event=this.history[this.playhead++];
   for(const flag of this.flags[event.checkpoint-1])flag.mesh.material=this.materials[event.outcome];
  }
 }
 emit(events:CheckpointEvent[]){
  if(this.seasonal)this.history.push(...events);
  for(const event of events){
   const index=event.checkpoint-1;if(this.states.has(index))continue;this.states.add(index);this.dirty=true;
   for(const flag of this.flags[index]){
    flag.mesh.material=this.materials[event.outcome];
    if(event.outcome==='accepted'&&!this.reduced)for(let j=0;j<24;j++){
     const i=this.cursor++%96;this.positions[i].copy(flag.mesh.position);this.velocities[i].set((Math.random()-.5)*4,3+Math.random()*3,(Math.random()-.5)*4);this.life[i]=1.25;
    }
   }
  }
 }
 reset(){this.history.length=0;this.playhead=-1;this.clearFlags();}
 private clearFlags(){this.dirty=true;this.states.clear();this.life.fill(0);for(const pair of this.flags)for(const f of pair)f.mesh.material=f.original;this.update(0);}
 update(dt:number){
  if(!this.dirty&&!this.particles.visible)return;
  this.dirty=false;let live=false;
  for(let i=0;i<96;i++){
   this.life[i]=Math.max(0,this.life[i]-dt);const alive=this.life[i]>0;live ||= alive;
   if(alive){this.velocities[i].y-=dt*6;this.positions[i].addScaledVector(this.velocities[i],dt);}
   this.dummy.position.copy(this.positions[i]);this.dummy.scale.setScalar(alive?Math.min(1,this.life[i]*3):0);this.dummy.rotation.set(i+this.life[i]*4,i,this.life[i]*2);this.dummy.updateMatrix();this.particles.setMatrixAt(i,this.dummy.matrix);
  }
  this.particles.visible=live;this.particles.instanceMatrix.needsUpdate=true;
 }
 dispose(){
  // Detach borrowed maps before the stage root releases its materials.
  // Keep the live state and checkpoint history local to this stage.
  const release=(m:T.Material)=>{
   if(this.sharedPanels && m instanceof T.MeshStandardMaterial){
    m.map=null;
    m.emissiveMap=null;
   }
   m.dispose();
  };
  if(!this.sharedPanels){
   for(const map of this.panels.values())map.dispose();
   this.panels.clear();
  }
  for(const m of Object.values(this.materials)){
   if(!this.seasonal)m.map?.dispose();
   release(m);
  }
  for(const pair of this.flags)for(const f of pair){
   if(Array.isArray(f.original))f.original.forEach(release);
   else release(f.original);
  }
 }
}
