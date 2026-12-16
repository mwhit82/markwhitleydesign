import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {gradeHeight,rampHeight,legacyRamps,type Ramp} from './jumps';
/** Localised tessellation shares the road texture's world UVs. The flat stamped
 * route remains intact beneath raised earth; only the raised spans need triangles. */
export function roadRelief(points:T.Vector3[],ramps:Ramp[]=legacyRamps,extent=1,halfWidth=5.6){
 const roadParts:T.BufferGeometry[]=[new T.PlaneGeometry(170*extent,160*extent)],earthParts:T.BufferGeometry[]=[];
 const apron=halfWidth+2.4, bank=halfWidth+7.4;
 const sides=[-bank,-apron,-halfWidth,0,halfWidth,apron,bank];
 // A jump can overlap a mountain grade. Join the intervals before tessellating
 // so the shared section is drawn and sampled exactly once.
 const spans=ramps.map(r=>({lo:r.index-(r.half??12),hi:r.index+(r.half??12)}));
 const graded=ramps.some(r=>r.grade);
 if(graded){
  spans.sort((a,b)=>a.lo-b.lo);
  for(let i=spans.length-1;i>0;i--){
   if(spans[i].lo>spans[i-1].hi)continue;
   spans[i-1].hi=Math.max(spans[i].hi,spans[i-1].hi);
   spans.splice(i,1);
  }
 }
 for(const {lo,hi} of spans)for(const earth of [false,true]){
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  let row=0;
  for(let index=lo;index<=hi;index++){
   // Halve straight grade strips, keeping bends, launch ramps and seams dense.
   if(graded && index%2 && index>lo && index<hi &&
     !ramps.some(r=>!r.grade&&Math.abs(r.index-index)<=(r.half??12)+1) &&
     points[index].clone().sub(points[index-1]).normalize().dot(points[index+1].clone().sub(points[index]).normalize())>.9995)continue;
   const pass=gradeHeight(index,ramps),jump=rampHeight(index,ramps)-pass;
   const p=points[index],direction=points[index+1].clone().sub(points[index-1]).normalize();
   for(const side of sides){const x=p.x+direction.z*side,z=p.z-direction.x*side;
    const bench=pass*(1-.62*T.MathUtils.smoothstep(Math.abs(side),halfWidth,bank));
    const height=bench+jump*T.MathUtils.clamp(((earth?bank:apron)-Math.abs(side))/(earth?7.4:2.4),0,1)+(earth?-.34:.015);
    vertices.push(x,-z,height);uv.push((x/extent+85)/170,(80-z/extent)/160);
   }
   if(index<hi){const n=row++*sides.length;for(let j=0;j<sides.length-1;j++)indices.push(n+j,n+j+7,n+j+1,n+j+1,n+j+7,n+j+8);}
  }
  for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3).map(n=>n*3);if((vertices[b]-vertices[a])*(vertices[c+1]-vertices[a+1])-(vertices[b+1]-vertices[a+1])*(vertices[c]-vertices[a])<0)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();(earth?earthParts:roadParts).push(geo);
 }
 // Work in plane coordinates (world X, negative world Z). Preserve every
 // shoulder triangle, even on self-overlapping hairpins.
 const bounds=roadParts.slice(1).map(part=>{
   part.computeBoundingBox();
   return part.boundingBox!.expandByScalar(.0001);
 });
 const road=mergeGeometries(roadParts)!,earth=earthParts.length?mergeGeometries(earthParts)!:new T.BufferGeometry();[...roadParts,...earthParts].forEach(g=>g.dispose());return {road,earth,bounds};
}
