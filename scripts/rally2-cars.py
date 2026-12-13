"""Run in Blender 5 with --background --factory-startup --python scripts/rally2-cars.py.
One GLB per selection. Garage-only geometry is batched separately for race culling.
"""
import bpy, math, numpy as np, sys
from pathlib import Path
from math import pi, sin, cos, sqrt
from mathutils import Vector
from collections import defaultdict
out=Path.cwd()/'public/rally-v2/cars'
out.mkdir(parents=True, exist_ok=True)
# length, half width, axle spacing, belt, roof, windscreen, roof front/back, rear screen, base, flank colours
spec=[
 (4.56,1.01,2.66,1.07,1.61,-1.00,-.32,.85,1.55,'0745cc','ffdc13','042378'),
 (4.27,1.04,2.55,1.06,1.65,-1.02,-.35,.82,1.67,'f5f5ec','0053ac','29a9dd'),
 (4.55,1.02,2.64,1.01,1.48,-1.06,-.27,.66,1.84,'f6f5ee','058051','e71c28'),
 (4.10,1.02,2.54,1.12,1.70,-.93,-.44,1.26,1.76,'fff8ed','0c3276','e71d3b'),
 (4.78,1.01,2.82,1.09,1.64,-1.02,-.39,.9,1.63,'edf4fa','173c92','4b9ce1'),
 (4.08,.96,2.51,1.07,1.68,-.95,-.39,1.19,1.8,'db1828','151822','e9e2cc'),
 (3.87,.94,2.44,1.06,1.61,-.94,-.32,1.15,1.72,'f5f3e9','e22e26','195cb7'),
 (3.97,.95,2.48,1.05,1.62,-.94,-.31,1.05,1.66,'0c3599','dca83a','f7df74')]
def col(h):return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
def material(name,h,r=.36,metal=.12):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=col(h)
 b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=col(h)
 b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=r
 return m
def livery():
 # Front half of the atlas wraps both doors, back half projects onto the bonnet.
 y,x=np.indices((512,1024))/512
 t=x*.5
 rgb=lambda h:[int(h[j:j+2],16) for j in (0,2,4)]
 a=np.zeros((512,1024,4),dtype='float32');a[:,:,:3]=rgb(base);a[:,:,3]=255
 k=[.16+.58*t**3,.05+.75*t**2,.95-1.1*t,.1+.67*t,.13+.63*t**2,.3+.22*t,.10+.9*t**3,.07+.15*t][i]
 u=y*2-k
 for lo,hi,c in [(-.17,.07,second),(.10,.26,accent),(.29,.32,accent)]:
  a[(u>lo)&(u<hi)&(y<.5),:3]=rgb(c)
 if i==0:
  for xx,yy,rr in [(.34,.27,.05),(.69,.28,.048),(.62,.34,.027),(.38,.16,.028)]:
   a[(np.abs(t-xx)*3+abs(y-yy)<rr),:3]=rgb(accent)
 q=(y-.75)*4
 u=q+([.0,.10,.64,.0,.21,.0,.3,.0][i])*(1-3*t)
 for side in (-1,1):
  for lo,hi,c in [(.45,.55,accent),(.57,.61,second),(.64,.66,accent)]:
   a[(side*u>lo)&(side*u<hi)&(y>=.5),:3]=rgb(c)
 img=bpy.data.images.new('stage graphics',1024,512,alpha=False)
 img.pixels.foreach_set((a/255).ravel());img.pack()
 m=material('Clay body • livery','ffffff',.24,.32)
 n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=img;m.node_tree.links.new(n.outputs[0],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
 return m
def empty(name,parent=None,p=(0,0,0)):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.parent=parent;o.location=p;return o
def face(m,v,uv=None):
 points,faces,coords=batch[(parent,group,m)]
 faces.append(tuple(range(len(points),len(points)+len(v))));points.extend(v);coords.extend(uv or [(0,0)]*len(v))
def quad(m,a,b,c,d):face(m,[a,b,c,d])
def box(m,p,d,rounding=0,rotation=0):
 # Extruded soft corners, rotation about local X.
 x,y,z=p;w,l,h=[v*.5 for v in d];r=min(rounding,w,l)
 loops=[]
 for dz in (-h,h):
  ring=[]
  for sx,sy,angle in [(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)]:
   for n in range(3 if r else 1):
    a=math.radians(angle+n*45);dx=sx*(w-r)+cos(a)*r;dy=sy*(l-r)+sin(a)*r
    ring.append((x+dx,y+dy*cos(rotation)-dz*sin(rotation),z+dy*sin(rotation)+dz*cos(rotation)))
  loops.append(ring)
 a,b=loops;face(m,a[::-1]);face(m,b)
 for j in range(len(a)):quad(m,a[j-1],a[j],b[j],b[j-1])
def rod(m,a,b,r,n=8):
 a=Vector(a);b=Vector(b);v=(b-a).normalized();u=v.orthogonal().normalized()*r;w=v.cross(u)
 ring=[u*cos(2*pi*j/n)+w*sin(2*pi*j/n) for j in range(n)]
 face(m,[a+d for d in reversed(ring)]);face(m,[b+d for d in ring])
 for j,d in enumerate(ring):quad(m,a+ring[j-1],a+d,b+d,b+ring[j-1])
def flush():
 for (ob,name,m),(verts,faces,uv) in batch.items():
  mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.materials.append(m);mesh.update()
  if m==stripe:
   layer=mesh.uv_layers.new()
   for l in mesh.loops:layer.data[l.index].uv=uv[l.vertex_index]
  if name=='coachwork':
   for f in mesh.polygons:f.use_smooth=True
  o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.parent=ob
  # Two-sided lamp panels and flush transfers.
  m.use_backface_culling=False
def build(index):
 global parent,group,batch,i,base,accent,second,stripe
 bpy.ops.wm.read_factory_settings(use_empty=True)
 i=index;L,W,wb,B,H,F,A,C,R,base,accent,second=spec[i];E=L/2;ax=wb/2
 batch=defaultdict(lambda:([],[],[]));root=parent=empty('vehicle_'+str(i))
 group='coachwork'
 paint=material('paint enamel',base,.24,.35);stripe=livery()
 ink=material('trim','101721',.42);metal=material('chrome','d3d8dd',.22,.79)
 glass=material('glazing','213848',.115,.53);rubber=material('tyre','17191b',.8)
 red=material('taillamp lens','de0a13',.19);light=material('headlamp lens','fff4d0',.15)
 amber=material('indicators','ff8614');white=material('sponsorship','fffefa')
 blue=material('livery',accent);gold=material('alloy','ffbf38' if i in (0,7) else 'eeeef1',.26,.45)
 def arch(y):return min(abs(y-ax),abs(y+ax))
 def waist(y):return B-(.11 if i!=2 else .19)*max(0,(F-y)/(F+E))**1.8
 def width(y):return W-.14*max(0,(abs(y)-E+.28)/.28)**2+.055*max(0,1-(arch(y)/.68)**2)
 def ring(y):
  d=arch(y);w=width(y);b=waist(y)
  bottom=.265 if d>.505 else .427+sqrt(max(0,.505**2-d*d))
  shoulder=max(bottom+.015,b-.11)
  return [(s*x,y,z) for s in (-1,1) for x,z in ([(w-.038,bottom),(w,shoulder),(w-.028,b-.022),(w-.12,b+.02),(0,b+.055)] if s<0 else [(w-.12,b+.02),(w-.028,b-.022),(w,shoulder),(w-.038,bottom)])]
 ys=sorted(set([-E,E,F,R]+[round(j*L/36-E,5) for j in range(1,36)]+[s*ax+.506*cos(pi*j/16) for s in (-1,1) for j in range(17)]+[s*ax+d for s in (-1,1) for d in (-.502,.502)]))
 rings=[ring(y) for y in ys]
 for a,b in zip(rings,rings[1:]):
  for j in range(8):
   pts=[a[j],a[j+1],b[j+1],b[j]]
   uv=[((y+E)/L,.75+x*.225/W if j in (2,3,4,5) else max(.005,min(.49,(z-.25)*.55))) for x,y,z in pts]
   face(stripe,pts,uv)
 for r in [rings[0],rings[-1][::-1]]:face(paint,r)
 group='body'
 box(ink,(0,0,.31),(1.62,L-.22,.17),.1)
 # Raked greenhouse, black pillars, window reveals and rain gutters.
 w=W-.108;rw=W-(.235 if i in (3,5,6) else .287);z=B+.012
 box(paint,(0,(A+C)/2,H),(rw*2+.05,C-A+.05,.074),.095)
 for s in (-1,1):
  y,top=(F,A) if s<0 else (R,C)
  quad(glass,(-w,y,z),(w,y,z),(rw,top,H),(-rw,top,H))
  for side in (-1,1):rod(paint,(side*w,y,z),(side*rw,top,H),.045)
  if s<0:
   end=top+(y-top)*.17
   quad(blue,(-rw,top-.009,H),(rw,top-.009,H),(rw+.03,end-.009,H-.17*(H-z)),(-rw-.03,end-.009,H-.17*(H-z)))
   for side in (-1,1):rod(ink,(side*.61,F+.02,z+.05),(side*.61+.46,F+.12,z+.12),.014)
  quad(glass,(s*w,F,z),(s*w,R,z),(s*rw,C,H),(s*rw,A,H))
  rod(paint,(s*rw,A,H),(s*rw,C,H),.035)
  rod(ink,(s*w,F,z),(s*w,R,z),.029)
  mid=.21 if i in (0,3,4,5) else .46
  rod(ink,(s*w,mid,z),(s*rw,mid+.055,H),.05)
  rod(paint,(s*w,R-.24,z),(s*rw,C-.09,H),.086)
  box(paint,(s*(W+.065),F+.28,B+.136),(.226,.18,.117),.07)
  box(ink,(s*(W+.074),F+.365,B+.135),(.17,.024,.093),.01)
  box(ink,(s*(W-.01),0,.29),(.11,wb-1,.081),.02)
  box(white,(s*(W+.006),-.13,.704),(.014,.59,.509))
  box(ink,(s*(W+.017),-.13,.91),(.014,.59,.093))
  # Door numbers, seven segment block.
  for j,(dy,dz) in enumerate([(0,.138),(.083,.072),(.083,-.072),(0,-.138),(-.083,-.072),(-.083,.072),(0,0)]):
   if str(j) in ['12','01643','01623','5612','05623','056234','012','0123456'][i]:
    box(ink,(s*(W+.02),-.13+s*dy,.665+dz),(.012,.18 if j in (0,3,6) else .046,.044 if j in (0,3,6) else .15))
  box(ink,(s*(W+.006),mid-.12,B-.147),(.027,.18,.041))
  for cy in [-ax,ax]:
   box(ink,(s*(W-.115),cy+.475,.30),(.31,.052,.41))
   for k in range(16):
    def lip(j,d):
     a=j*pi/16;y=cy+d*cos(a)
     return (s*(width(y)+.006),y,.427+d*sin(a))
    quad(ink if i in (5,6,7) else paint,lip(k,.48),lip(k,.525),lip(k+1,.525),lip(k+1,.48))
 for end in (-1,1):
  box(paint,(0,end*(E-.09),.49),(W*1.94,.275,.321),.11)
  box(ink,(0,end*(E-.068),.31),(W*1.93,.24,.07),.065)
 box(ink,(0,-E-.052,.493),(1.028,.032,.226),.013)
 box(ink,(0,-E-.013,.79),(1.727,.042,.222),.01)
 if i==2:
  for s in (-1,1):box(paint,(s*.618,-E+.19,.907),(.448,.28,.035),.015,.118)
 if i in (0,1,4):
  for h in (.744,.845):box(metal,(0,-E-.047,h),(.76,.022,.019))
 if i==3:
  box(ink,(0,-E-.04,.8),(.592,.08,.325))
  for x in (-.282,.282):box(metal,(x,-E-.082,.8),(.022,.016,.325))
 if i in (0,1,2,3,6):
  box(paint,(0,A+.221,H+.077),(.462,.302,.09),.045,-.14)
  box(ink,(0,A+.068,H+.085),(.358,.015,.053))
 if i in (1,3,4,5,6):
  for x in (-.52,.52):
   box(blue,(x,(A+C)/2,H+.04),(.072,C-A,.009))
 if i==0:
  for x in (-.28,.28):
   for j in range(3):
    box(blue,(x+(j-1)*.063,-1.757,waist(-1.757)+.055),(.041,.32,.019),0,.11)
 if i in (5,6,7):box(ink,(0,C,H+.034),(1.57,.172,.048),.02)
 box(red,(.45,-E-.059,.364),(.104,.08,.041))
 box(blue,(0,-E-.042,.79),(.144,.025,.078))
 box(ink,(0,E+.017,.831),(1.75,.04,.25))
 box(amber,(0,E+.046,.747),(.56,.05,.162))
 for s in (-1,1):
  group='body'
  box(ink,(s*.725,-E-.047,.50),(.243,.033,.163))
  box(amber,(s*.839,-E-.051,.779),(.1,.052,.145))
  group='headlamp'
  if i in (3,5):
   for x in (.467,.705):rod(light,(s*x,-E-.03,.799),(s*x,-E-.074,.799),.102,16)
  else:box(light,(s*.603,-E-.051,.807),(.404,.05,.12 if i==2 else .173),.023)
  group='taillamp';box(red,(s*.654,E+.04,.85),(.446,.063,.174),.022)
  group='reverse_lamp';box(white,(s*.488,E+.077,.82),(.083,.018,.077))
 group='body'
 if i in (0,1,2,3):
  box(paint,(0,F-.31,B+.079),(.59,.415,.114),.051,.1)
  box(ink,(0,F-.512,B+.059),(.514,.033,.07))
  for s in (-1,1):
   for j in range(3):box(ink,(s*.475,F-.44+j*.09,waist(F-.44+j*.09)+.052),(.186,.05,.023))
 if i<5:
  wings=[1.392] if i==0 else [1.29,1.821] if i==1 else [1.283] if i==2 else [1.773] if i==3 else [1.35]
  for h in wings:
   wy=E-.228 if i!=3 else R-.21
   box(paint,(0,wy,h),(1.91,.315,.076),.048,-.12)
   for s in (-1,1):rod(paint,(s*.791,wy-.106,B),(s*.791,wy,h),.067)
   if i==1:rod(paint,(0,wy-.287,B),(0,wy,h),.042)
 # High-detail fittings are toggled as a batch, sharing the underlying paint and rubber.
 group='garage_detail'
 rod(ink,(0,C-.21,H),(0,C+.031,H+.425),.012)
 rod(metal,(.58,E-.2,.282),(.58,E+.084,.282),.069,16)
 rod(ink,(.58,E+.08,.282),(.58,E+.086,.282),.054,16)
 for j in range(13):box(metal,((j-6)*.073,-E-.071,.497),(.008,.009,.209))
 for s in (-1,1):
  for j in range(4):box(ink,(s*(.49+.093*j),E+.077,.874),(.007,.01,.108))
  for k in range(2):rod(metal,(s*(.44+.245*k),-E-.024,.61),(s*(.44+.245*k),-E-.117,.61),.114,16)
  for k in range(2):rod(light,(s*(.44+.245*k),-E-.117,.61),(s*(.44+.245*k),-E-.121,.61),.09,16)
 for s in (-1,1):
  for n,y in [('front',-ax),('rear',ax)]:
   parent=empty('wheel_'+n+'_'+('left' if s<0 else 'right'),root,(s*(W-.126),y,.43))
   group='wheel'
   rod(rubber,(-.155,0,0),(.155,0,0),.43,32)
   rod(gold,(s*.154,0,0),(s*.168,0,0),.312,24)
   rod(ink,(s*.168,0,0),(s*.173,0,0),.265,24)
   for j in range(7 if i==0 else 5):
    a=2*pi*j/(7 if i==0 else 5)
    rod(gold,(s*.182,0,0),(s*.18,.284*cos(a),.284*sin(a)),.042,5)
   rod(gold,(s*.15,0,0),(s*.226,0,0),.084)
   group='garage_detail'
   for j in range(5):
    a=2*pi*j/5;b=.056*cos(a);c=.056*sin(a)
    rod(ink,(s*.222,b,c),(s*.232,b,c),.014,6)
   for j in range(36):
    a=2*pi*j/36
    box(rubber,(0,-.426*sin(a),.426*cos(a)),(.321,.04,.025),0,a)
 flush()
 bpy.ops.export_scene.gltf(filepath=str(out/f'{i}.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_yup=True)
for index in range(8):build(index)
