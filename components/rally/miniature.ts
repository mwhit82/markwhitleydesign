import * as T from 'three';
export type Graphics='auto'|'high'|'low';
export function initialGraphics(saved:string|null,migrated:boolean):Graphics{return migrated&&(saved==='auto'||saved==='high'||saved==='low')?saved:saved==='low'?'low':'high';}
export class MiniatureRenderer{
 graphics:Graphics='high';low=false;private tier=0;private slow=0;private frames=0;private total=0;private width=1;private height=1;
 constructor(private renderer:T.WebGLRenderer,private scene:T.Scene,_camera:T.Camera,private sun:T.DirectionalLight){try{const g=localStorage.getItem('rally-graphics'),migrated=localStorage.getItem('rally-graphics-v43');this.graphics=initialGraphics(g,Boolean(migrated));localStorage.setItem('rally-graphics',this.graphics);localStorage.setItem('rally-graphics-v43','1');localStorage.removeItem('rally-miniature-focus');}catch{}this.resetTier();this.apply();}
 private resetTier(){this.tier=this.graphics==='low'?2:this.graphics==='auto'&&matchMedia('(pointer:coarse)').matches?1:0;}
 private apply(){this.low=this.tier>0;const ratio=Math.min(devicePixelRatio,this.graphics==='high'?1.35:[1,.85,.7][this.tier]);this.renderer.setPixelRatio(ratio);this.renderer.setSize(this.width,this.height);const size=this.graphics==='high'?2048:this.tier===2?512:1024;if(this.sun.shadow.mapSize.x!==size){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(size,size);}this.scene.traverse(o=>{if(o.userData.miniatureDetail)o.visible=!this.low;if(o instanceof T.InstancedMesh&&o.geometry.getAttribute('particleAlpha')){o.userData.fullCount??=o.count;o.count=Math.ceil(o.userData.fullCount*[1,.6,.35][this.tier]);}});}
 set(graphics:Graphics){this.graphics=graphics;this.resetTier();this.slow=0;this.frames=0;this.total=0;try{localStorage.setItem('rally-graphics',graphics);}catch{}this.apply();}
 resize(w:number,h:number){this.width=w;this.height=h;}
 render(camera:T.Camera,dt:number,active:boolean){if(active&&dt<.25&&this.graphics==='auto'&&this.tier<2){this.frames++;this.total+=dt;if(this.total>=2){this.slow=this.frames/this.total<53?this.slow+this.total:0;this.frames=0;this.total=0;if(this.slow>=4){this.tier++;this.slow=0;this.apply();}}}this.renderer.render(this.scene,camera);}
 dispose(){}

}
