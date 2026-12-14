import {MobileBudget, renderRatio} from '../rally-v2/mobile';
import * as T from 'three';
export type Graphics='auto'|'high'|'low'|'balanced'|'ultra';
export function initialGraphics(saved:string|null,migrated:boolean):Graphics{return migrated&&(saved==='auto'||saved==='high'||saved==='low')?saved:saved==='low'?'low':'high';}
// Two bad windows lower quality. Require six healthy windows before retrying a
// higher tier to avoid constantly reallocating render targets near the limit.
export class FrameBudget {
 private elapsed=0; private frames=0; private missed=0; private slow=0; private healthy=0;
 sample(dt:number,tier:number){
   if(dt<=0||dt>=.25)return tier;
   this.elapsed+=dt;this.frames++;if(dt>.025)this.missed++;
   if(this.elapsed<2)return tier;
   const fps=this.frames/this.elapsed, misses=this.missed/this.frames;
   this.elapsed=0;this.frames=0;this.missed=0;
   this.slow=fps<53||misses>.12?this.slow+1:0;
   this.healthy=fps>=58&&misses<.02?this.healthy+1:0;
   if(this.slow>=2&&tier<2){this.slow=0;return tier+1;}
   if(this.healthy>=6&&tier>0){this.healthy=0;return tier-1;}
   return tier;
 }
}
export class MiniatureRenderer {
  private budget: FrameBudget | MobileBudget;
  private bufferRatio = 0;
  get lean() {
    return !!this.prefix && (this.tier >= 3 || (this.graphics==='auto' && this.budget instanceof MobileBudget && this.budget.lean));
  }
  graphics: Graphics = 'high';
  low = false;
  private tier = 0;
  private slow = 0;
  private frames = 0;
  private total = 0;
  private width = 1;
  private height = 1;
  constructor(
    private renderer: T.WebGLRenderer,
    private scene: T.Scene,
    private camera: T.Camera,
    private sun: T.DirectionalLight,
    private prefix = '',
    readonly mobile = false,
  ) {
    this.budget = prefix ? new MobileBudget() : new FrameBudget();
    if (mobile) this.graphics = 'auto';
    try {
      const g = localStorage.getItem(this.prefix + 'rally-graphics'),
        migrated = localStorage.getItem(this.prefix + 'rally-graphics-v43');
      this.graphics =
        this.prefix && (g===null || g==='balanced'||g==='ultra') ? g??'auto' : initialGraphics(g, Boolean(migrated));
      localStorage.setItem(this.prefix + 'rally-graphics', this.graphics);
      localStorage.setItem(this.prefix + 'rally-graphics-v43', '1');
      localStorage.removeItem(this.prefix + 'rally-miniature-focus');
    } catch {}
    this.resetTier();
    this.apply();
  }
  private pendingTier?:number;
  private measured=false;
  private garage=true;
  get profile(){return ['Ultra','High','Balanced','Performance','Safe'][this.tier];}
  // Measure the actual scene after shader warmup, once per Auto session.
  async calibrate(cancel:()=>boolean){
    if(!this.prefix||this.graphics!=='auto'||this.measured)return;
    const samples:number[]=[];
    let previous=0;
    for(let i=0;i<12;i++){
      const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve));
      if(cancel()||this.graphics!=='auto'||document.hidden)return;
      if(i>2)samples.push(now-previous);
      previous=now;
      this.renderer.render(this.scene,this.camera);
    }
    samples.sort((a,b)=>a-b);
    this.measured=true;
    this.tier=samples[6]>33.8?3:samples[6]>21?2:1;
    this.apply();
  }
  setGarage(value:boolean){
    if(!this.prefix||this.garage===value)return;
    this.garage=value;
    if(value && this.pendingTier!==undefined && this.graphics==="auto"){
      this.tier=this.pendingTier;
      this.apply();
    }
    this.pendingTier=undefined;
    if(this.budget instanceof MobileBudget)this.budget.newStage();
    this.resizeMobile();
  }
  private resetTier() {
    this.pendingTier=undefined;
    if(this.prefix){
      this.measured=false;
      this.tier={ultra:0,high:1,auto:2,balanced:2,low:3}[this.graphics];
      return;
    }
    this.tier =
      this.graphics === 'low'
        ? 2
        : this.mobile
          ? 1
          : this.graphics === 'auto' && matchMedia('(pointer:coarse)').matches
            ? 1
            : 0;
  }
  private resizeMobile() {
    if (this.width < 2 || this.height < 2) return;
    const ratio=renderRatio(this.width,this.height,this.garage&&this.graphics==='auto'&&!this.measured?2:this.tier,typeof devicePixelRatio==='number'?devicePixelRatio:2);
    if (ratio === this.bufferRatio) return;
    this.bufferRatio = ratio;
    this.renderer.setDrawingBufferSize(this.width, this.height, ratio);
  }
  private apply() {
    this.low = this.prefix?this.tier>=2:this.tier>0;
    if (this.prefix) this.resizeMobile();
    else {
      const ratio = Math.min(
        devicePixelRatio,
        this.graphics === 'high' ? 1.35 : [1, 0.85, 0.7][this.tier],
      );
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(this.width, this.height);
      const size =
        this.graphics === 'high' ? 2048 : this.tier === 2 ? 512 : 1024;
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
        this.sun.shadow.mapSize.set(size, size);
      }
    }
    this.scene.traverse((o) => {
      if (o.userData.miniatureDetail) o.visible = !this.low;
      if (
        o instanceof T.InstancedMesh &&
        o.geometry.getAttribute('particleAlpha')
      ) {
        o.userData.fullCount ??= o.count;
        o.count = Math.ceil(o.userData.fullCount * (this.prefix?[1, 0.85, 0.6, 0.4, 0.25]:[1,.6,.35])[this.tier]);
      }
    });
  }
  set(graphics: Graphics) {
    if (!this.prefix || graphics !== this.graphics) {
      this.budget = this.prefix ? new MobileBudget() : new FrameBudget();
      this.graphics = graphics;
      this.resetTier();
    }
    this.slow = 0;
    this.frames = 0;
    this.total = 0;
    try {
      localStorage.setItem(this.prefix + 'rally-graphics', graphics);
    } catch {}
    this.apply();
  }
  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    if (this.prefix) {
      this.bufferRatio = 0;
      this.resizeMobile();
    }
  }

  render(camera: T.Camera, dt: number, active: boolean,gpuMs=0) {
    if (this.prefix) {
      if (active && this.graphics === 'auto') {
        const tier = this.budget.sample(dt, this.tier,gpuMs);
        // A larger drawing buffer and denser foliage can hitch together.
        // On mobile, use headroom for smooth driving until the next garage.
        if (tier < this.tier && !this.garage && (tier===0 || (this.mobile && tier===1))) {
          this.pendingTier=tier;
        } else if (tier !== this.tier) {
          this.pendingTier=undefined;
          this.tier = tier;
          this.apply();
        } else if(this.lean) {
          this.pendingTier=undefined;
        }
      }
    } else if (
      active &&
      dt < 0.25 &&
      this.graphics === 'auto' &&
      this.tier < 2
    ) {
      this.frames++;
      this.total += dt;
      if (this.total >= 2) {
        this.slow = this.frames / this.total < 53 ? this.slow + this.total : 0;
        this.frames = 0;
        this.total = 0;
        if (this.slow >= 4) {
          this.tier++;
          this.slow = 0;
          this.apply();
        }
      }
    }
    this.renderer.render(this.scene, camera);
  }
  dispose() {}
}
/** Small deterministic textures are shared per world, avoiding multi-megabyte terrain downloads. */
export function clayMaps(){const n=128,data=new Uint8Array(n*n*4),rough=new Uint8Array(n*n*4);let seed=32;for(let i=0;i<n*n;i++){seed=(seed*1664525+1013904223)>>>0;const grain=(seed%31)-15,x=i%n,y=Math.floor(i/n),ridge=Math.sin(Math.hypot(x-51,y-63)*1.7)*5;data.set([128+grain*.35+ridge,128+grain*.35,253,255],i*4);rough.set([205+grain,205+grain,205+grain,255],i*4);}const normal=new T.DataTexture(data,n,n),roughness=new T.DataTexture(rough,n,n);for(const t of [normal,roughness]){t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;}return {normal,roughness};}
export function textureClay(root:T.Object3D,maps:ReturnType<typeof clayMaps>){let normalUsed=false,roughUsed=false;root.traverse(o=>{if(!(o instanceof T.Mesh)||!o.geometry.attributes.uv)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!(m instanceof T.MeshStandardMaterial)||m.transparent||m.emissiveIntensity>1)continue;if(!m.normalMap){m.normalMap=maps.normal;m.normalScale.set(.10,.10);normalUsed=true;}if(!m.roughnessMap){m.roughnessMap=maps.roughness;roughUsed=true;}m.needsUpdate=true;}});if(!normalUsed)maps.normal.dispose();if(!roughUsed)maps.roughness.dispose();}
/** One trunk and one foliage instance batch, plus a separate optional detail batch. */
export function miniatureTrees(places:{x:number;z:number;h:number}[],snow:boolean){const group=new T.Group(),o=new T.Object3D();const trunks=new T.InstancedMesh(new T.CylinderGeometry(.27,.4,1,6),new T.MeshStandardMaterial({color:'#76573c',roughness:1}),places.length),leaves=new T.InstancedMesh(new T.SphereGeometry(1,6,4),new T.MeshStandardMaterial({color:snow?'#d5ded9':'#6b8343',roughness:.95}),places.length*4),detail=new T.InstancedMesh(new T.SphereGeometry(1,6,4),new T.MeshStandardMaterial({color:snow?'#eee9d6':'#839654',roughness:1}),places.length*3);detail.userData.miniatureDetail=true;
 places.forEach((p,i)=>{o.position.set(p.x,p.h*.28,p.z);o.scale.set(1,p.h*.55,1);o.updateMatrix();trunks.setMatrixAt(i,o.matrix);for(let j=0;j<4;j++){const a=j*2.4;o.position.set(p.x+Math.sin(a)*.6,p.h*(.53+j*.10),p.z+Math.cos(a)*.6);o.scale.set(p.h*.24,p.h*.25,p.h*.23);o.updateMatrix();leaves.setMatrixAt(i*4+j,o.matrix);leaves.setColorAt(i*4+j,new T.Color(snow?'#e1e6dc':['#6b8343','#567345','#7b8c4d'][i%3]));}for(let j=0;j<3;j++){o.position.set(p.x+Math.sin(j*2.1)*1.3,p.h*.56,p.z+Math.cos(j*2.1)*1.3);o.scale.setScalar(p.h*.16);o.updateMatrix();detail.setMatrixAt(i*3+j,o.matrix);}});for(const m of [trunks,leaves,detail]){m.castShadow=true;m.receiveShadow=true;m.computeBoundingSphere();const cells=new Map<string,number[]>();for(let i=0;i<m.count;i++){m.getMatrixAt(i,o.matrix);const e=o.matrix.elements,key=Math.floor(e[12]/40)+','+Math.floor(e[14]/40);const list=cells.get(key)??[];list.push(i);cells.set(key,list);}for(const indices of cells.values()){const batch=new T.InstancedMesh(m.geometry,m.material,indices.length);batch.userData={...m.userData};batch.castShadow=true;batch.receiveShadow=true;indices.forEach((index,i)=>{m.getMatrixAt(index,o.matrix);batch.setMatrixAt(i,o.matrix);if(m.instanceColor){const color=new T.Color();m.getColorAt(index,color);batch.setColorAt(i,color);}});batch.computeBoundingSphere();group.add(batch);}m.dispose();}return group;}
export function roadsideDetails(points:T.Vector3[],reserved:(x:number,z:number)=>boolean,color:string){const group=new T.Group(),o=new T.Object3D(),places:T.Vector3[]=[];for(let i=8;i<points.length;i+=4){const a=points[i-1],b=points[i],n=new T.Vector3(b.z-a.z,0,a.x-b.x).normalize();for(const side of [-1,1]){const p=b.clone().addScaledVector(n,side*(8.4+(i%7)*.3));if(!reserved(p.x,p.z)&&points.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>7.5))places.push(p);}}const mat=new T.MeshStandardMaterial({color,roughness:1}),mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),mat,places.length);places.forEach((p,i)=>{o.position.copy(p).setY(.12);o.rotation.set(.1,i*.7,0);o.scale.set(.2+(i%3)*.08,.18,.28);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});mesh.receiveShadow=true;mesh.userData.miniatureDetail=true;group.add(mesh);return group;}

export function groundGrain(color:string){const data=new Uint8Array(256*256*4),base=new T.Color(color).convertLinearToSRGB();let seed=42;for(let i=0;i<256*256;i++){seed=(seed*1664525+1013904223)>>>0;const patch=.97+.015*Math.sin(i%256*.11+Math.floor(i/256)*.07),noise=(seed%25)-12;data.set([Math.max(0,Math.min(255,base.r*255*patch+noise)),Math.max(0,Math.min(255,base.g*255*patch+noise)),Math.max(0,Math.min(255,base.b*255*patch+noise)),255],i*4);}const t=new T.DataTexture(data,256,256);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(12,12);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;}

export function masonryTexture(){const n=128,data=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const row=Math.floor(y/16),edge=y%16<1||(x+(row%2)*16)%32<1,grain=(x*13+y*7)%11;const v=edge?170:225+grain;data.set([v,v,v,255],(y*n+x)*4);}const t=new T.DataTexture(data,n,n);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,3);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;}
