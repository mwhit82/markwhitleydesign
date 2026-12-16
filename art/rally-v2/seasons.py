"""Run in Blender 5.x from repository root. Build the shared prop library and Cycles plates."""
import bpy, numpy as np, random as rng, math, sys, json
from math import sin, cos, pi, sqrt, atan2
from mathutils import Vector, Matrix
from pathlib import Path
from functools import lru_cache
root=Path.cwd()
out=root/'art/rally-v2'
tmp=Path('/private/tmp')
args=sys.argv[sys.argv.index('--')+1:]
season=int(args[0])
width=int(args[1])
names=['spring','summer','autumn','winter']
name=names[season]
u=rng.uniform
pick=rng.choice
rng.seed(59)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
@lru_cache(None)
def rgb(code):
    return tuple((int(code[i:i+2],16)/255)**2.2 for i in (0,2,4))
def tint(c,s=1):
    return tuple(v*s for v in (rgb(c) if isinstance(c,str) else c))
def material(label,rough=.84):
    mat=bpy.data.materials.new(label)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    bs=nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    attr=nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Col'
    mat.node_tree.links.new(attr.outputs[0],bs.inputs['Base Color'])
    return mat
basic=material('Field colours')
class Batch:
    def __init__(self):
        self.v=[];self.f=[];self.c=[]
    def poly(self,points,c):
        i=len(self.v)
        self.v.extend(points);self.f.append(tuple(range(i,i+len(points))))
        self.c.extend([tint(c)+(1,)]*len(points))
    def rod(self,a,b,r,s,c,n=6):
        a,b=Vector(a),Vector(b)
        axis=(b-a).normalized()
        e=axis.orthogonal().normalized();f=axis.cross(e)
        ring=[e*cos(i*2*pi/n)+f*sin(i*2*pi/n) for i in range(n)]
        p=[a+x*r for x in ring];q=[b+x*s for x in ring]
        for i in range(n):
            self.poly([p[i-1],p[i],q[i],q[i-1]],c)
        if s:self.poly(q,c)
    def box(self,p,d,c,rot=0,tilt=0):
        m=Matrix.Rotation(rot,3,'Z')@Matrix.Rotation(tilt,3,'X')
        a=[Vector(p)+m@Vector((x*d[0]/2,y*d[1]/2,z*d[2]/2)) for z in [-1,1] for y in [-1,1] for x in [-1,1]]
        for face in [(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)]:
            self.poly([a[i] for i in face],c)
    def stone(self,p,d,c,n=7,irreg=.2):
        a=[]
        for h,r in [(-.65,.82),(.13,1),(.7,.65),(.9,.23)]:
            ring=[]
            for j in range(n):
                t=(j+h*.32)*2*pi/n
                ring.append(Vector(p)+Vector((d[0]*r*cos(t)*u(1-irreg,1+irreg),d[1]*r*sin(t)*u(1-irreg,1+irreg),d[2]*(h+u(-irreg,irreg)*.6))))
            if a:
                for j in range(n):self.poly([a[j-1],a[j],ring[j],ring[j-1]],tint(c,u(.78,1.13)))
            a=ring
        self.poly(a,c)
    def build(self,label,mat=basic):
        mesh=bpy.data.meshes.new(label)
        mesh.from_pydata(self.v,[],self.f)
        attr=mesh.color_attributes.new(name='Col',type='BYTE_COLOR',domain='POINT')
        attr.data.foreach_set('color',np.asarray(self.c,dtype='f').ravel())
        obj=bpy.data.objects.new(label,mesh)
        scene.collection.objects.link(obj)
        mesh.materials.append(mat)
        return obj
assets={}
def add(label,b):
    assets[label]=b.build(label)
def pine(snow,rich):
    b=Batch()
    b.rod((0,0,-.25),(0,0,8),.19,.035,'624532')
    for i in range(105 if rich else 49):
        h=i/(105 if rich else 49);z=1.2+6.8*h
        t=i*2.4+u(-.18,.18);l=(1-h)**.76*u(1.45,2.55)+.05
        x=Vector((cos(t),sin(t),0));y=Vector((-sin(t),cos(t),0))
        p=Vector((0,0,z));q=p+x*l+Vector((0,0,-l*.26+.08))
        c=tint(pick(['1e4836','294e38','355a39','375a42','255346']),u(.6,1.1)+h*.6)
        if rich:b.rod(p,q,.04,.009,'4b3c2e',4)
        for j in range(11 if rich else 3):
            k=j/(11 if rich else 3)
            a=p.lerp(q,k)
            length=(l*.35+.16)*(1-k*.8)
            end=a+x*(length*.78)+y*((1 if j%2 else -1)*length*.8)+Vector((0,0,u(-.22,.14)))
            w=(.19 if rich else .34)*(1-.52*h)
            mid=a.lerp(end,.5)
            for sign in [-1,1]:
                edge=mid+y*w*sign+Vector((0,0,-w*.8))
                b.poly([a,edge,end,mid+Vector((0,0,.08))],tint(c,u(.73,1.3)))
                if snow and rng.random()<.83:
                    b.poly([a+Vector((0,0,.09)),edge+Vector((0,0,.06)),end+Vector((0,0,.05)),mid+Vector((0,0,.20))],pick(['eeeeef','f7fbff','e4ecf4']))
            if rich:
                for m in range(5):
                    f=a.lerp(end,u(.1,.9))
                    b.poly([f-y*.06,f+y*.06,f+x*u(.04,.19)+y*u(-.24,.24)+Vector((0,0,u(-.3,.12)))],c)
    return b
def hardwood(fall,rich):
    b=Batch()
    b.rod((0,0,-.22),(.16,0,6),.24,.09,'514234',8)
    for j in range(23 if rich else 14):
        t=j*2.4;r=u(.6,2.3)*(1-.55*j/23)
        p=Vector((r*cos(t),r*sin(t),u(3.4,5.1)+j*.115))
        b.rod((0,0,p.z-2.2),p,.088,.023,'655142',5)
        col=pick(['a33813','bc4311','cc6210','e08712','e6ac24'] if fall else ['528422','79a630','4e7d1f','87b642'])
        for k in range(8 if rich else 2):
            a=p+Vector([u(-.82,.82) for _ in range(3)])
            if rich:b.rod(p,a,.034,.008,'534132',3)
            b.stone(a,(.73,.76,.58) if rich else (1,1,1),tint(col,u(.48,.94)),4,.38)
            for _ in range(58 if rich else 6):
                q=a+Vector([u(-.8,.8) for _ in range(3)])
                v=Vector([u(-.19,.19) for _ in range(3)])
                b.poly([q-v,q+v,q+Vector((.09,-.04,.17))],tint(col,u(.85,1.6)))
    return b
for rich in [False,True]:
    for i,key in enumerate(['fir','frost','beech','maple']):
        add(key+('_film' if rich else ''),pine(i==1,rich) if i<2 else hardwood(i==3,rich))
for label,col in [('granite','84786c'),('sandstone','bb6640'),('snowrock','b2beca')]:
    b=Batch()
    for i in range(4):
        b.stone((u(-.47,.47),u(-.5,.5),.28),(u(.5,1),u(.5,1),u(.5,1.1)),tint(col,u(.7,1.2)))
    add(label,b)
for label,col in [('grass','829636'),('straw','c9a357'),('sedge','8f642d')]:
    b=Batch()
    for j in range(28):
        x=u(-.24,.24);y=u(-.24,.24);h=u(.15,.49)
        b.poly([(x-.032,y,-.04),(x+.032,y+.016,0),(x+x*.64+.07,y*1.7,h)],tint(col,u(.42,1.63)))
    add(label,b)
b=Batch()
for i in range(5):
    t=i*1.3;h=u(.2,.52);p=(cos(t)*.18,sin(t)*.18,h)
    b.rod((0,0,0),p,.018,.01,'68852a',3);b.stone(p,(.075,.075,.052),pick(['fff3da','ffcb18','bcb1ff']),4)
add('flowers',b)
b=Batch()
for i in range(32):
    t=i*2.4;r=u(.16,.68)
    b.poly([(-.067*sin(t),.067*cos(t),.01),(.067*sin(t),-.067*cos(t),.02),(cos(t)*r,sin(t)*r,u(.24,.9))],pick(['688365','738348','7d935e']))
add('agave',b)
b=Batch()
for x,y,h,w in [(0,0,4,.25),(.74,0,2.8,.185),(-.6,0,3.35,.15)]:
    b.rod((x,0,1.64 if x else -.25),(x,0,h),w,w,'487344',10)
    b.stone((x,0,h),(w,w,w),'5b8144')
    if x:b.rod((0,0,1.56),(x,0,1.7),w,w,'497241')
    for t in range(9):
        a=cos(t*.698)*w;d=sin(t*.698)*w
        b.rod((x+a,d,1.7 if x else .02),(x+a,d,h),.015,.012,'88984d',3)
add('saguaro',b)
for winter in [False,True]:
    b=Batch()
    b.box((0,0,1.6),(5.5,4.2,3.2),'845137')
    for i in range(18):b.box((0,0,i*.18+.08),(5.6,4.27,.152),tint('915634',u(.72,1.15)))
    for side in [-1,1]:
        b.poly([(side*2.75,-2.1,3.2),(side*2.75,2.1,3.2),(side*2.75,0,4.71)],'76432a')
        b.box((0,side*1.31,3.85),(6.35,3.25,.21),'39332e',0,-side*.57)
        for x in range(-15,16):
            b.box((x*.2,side*1.31,3.97),(.035,3.25,.045),'574337',0,-side*.57)
        if winter:b.box((0,side*1.31,4.04),(6.42,3.27,.23),'fafcff',0,-side*.57)
        for x in [-1.75,0,1.75]:
            for w,h,z,c in [(1.13,1.4,1.75,'38261d'),(.93,1.18,1.75,'ffb442' if winter else '83a1a2'),(.065,1.2,1.75,'593221'),(.98,.07,1.75,'593221'),(1.25,.12,1.06,'d7c29a')]:
                b.box((x,side*(2.15+.014*(1.5-w)+(.03 if h<.1 else 0)),z),(w,.1,h),c)
    b.box((1.7,.58,4.7),(.58,.54,1.74),'855545')
    b.box((1.7,.58,5.58),(.74,.74,.12),'282a28')
    add('chalet' if winter else 'lodge',b)
b=Batch()
for x in [-1.8,1.8]:b.box((x,0,.55),(.15,.16,1.5),'72513a')
for z in [.48,1.05]:b.box((0,.082,z),(3.65,.084,.17),'ae8254')
add('fence',b)
b=Batch()
b.rod((0,0,-.2),(0,0,7),.125,.09,'5c3a28')
for z in [5.9,6.64]:
    b.box((0,0,z),(2.6,.14,.13),'775338')
    for x in [-1.12,-.55,.55,1.12]:b.rod((x,0,z),(x,0,z+.28),.063,.072,'a1c5bc')
add('power',b)
for label,col in [('service','e9e4d2'),('rescue','df4d1c')]:
    b=Batch()
    b.box((0,0,.94),(2.22,4.95,1.05),col)
    b.box((0,.6,1.92),(2.22,3.75,1.34),col)
    b.box((0,-1.65,1.8),(2.12,.86,.75),'223337')
    b.box((0,-1.65,2.22),(2.2,1.08,.14),col)
    b.box((0,.5,1.49),(2.26,3.7,.25),'cc3222' if label=='service' else 'ffce4b')
    b.box((0,-2.48,.8),(2.3,.17,.44),'242728')
    for s in [-1,1]:
        b.box((.78*s,-2.5,1.2),(.51,.11,.23),'fff4bd')
        for y in [-1.58,1.6]:
            b.rod((.83*s,y,.49),(1.18*s,y,.49),.48,.48,'222427',12)
            b.rod((1.16*s,y,.49),(1.2*s,y,.49),.29,.29,'9fa7a2',12)
    add(label,b)
for j in range(4):
    b=Batch();col=['ff5017','204585','efb029','355858'][j]
    for side in [-1,1]:
        b.rod((.16*side,0,.12),(.092*side,0,.92),.084,.123,'273245')
        b.box((.16*side,-.05,.08),(.18,.34,.16),'322e29')
        b.rod((side*.21,0,1.41),(side*.34,-.12,1.21),.096,.089,col)
        b.rod((side*.34,-.12,1.21),(side*.17,-.32,1.54 if j==1 else 1.03),.093,.07,col)
    b.rod((0,0,.81),(0,0,1.45),.233,.26,col,9)
    if j==0:b.rod((0,0,1.09),(0,0,1.19),.26,.26,'ffffbb',9)
    b.stone((0,-.03,1.65),(.157,.185,.23),'da9161')
    b.stone((0,0,1.78),(.175,.19,.125),col)
    if j==1:b.box((0,-.31,1.56),(.38,.29,.19),'202028')
    add('fan'+str(j),b)
if season==0:
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(out))
    from roadside import build
    build(Batch,add)
    for key,obj in assets.items():obj.select_set(not key.endswith('_film'))
    bpy.ops.export_scene.gltf(filepath=str(root/'public/rally-v2/field.glb'),export_format='GLB',use_selection=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
if '--props-only' in args:
    sys.exit(0)
for obj in assets.values():obj.hide_render=True;obj.hide_set(True)
def place(key,x,y,z,s=1,t=0):
    o=bpy.data.objects.new(key,assets[key].data)
    scene.collection.objects.link(o);o.location=(x,y,z);o.scale=(s,s,s) if isinstance(s,(float,int)) else s;o.rotation_euler.z=t
    return o
route=np.array(json.loads((tmp/'pocket-routes.json').read_text())[season])
route=route[(abs(route)<47).all(axis=1)]
rng.seed(1234+season)
nr=np.random.default_rng(1312)
n=721
X,Y=np.meshgrid(np.linspace(-36,36,n),np.linspace(-36,36,n))
D=np.ones_like(X)*100
for px,py in route:D=np.minimum(D,(X-px)**2+(Y-py)**2)
D=np.sqrt(D)
def noise(size):
    a=nr.normal(0,1,(size,size));p=np.linspace(0,size-1,n)
    return np.array([np.interp(p,np.arange(size),r) for r in np.array([np.interp(p,np.arange(size),r) for r in a]).T])
fine=noise(660);mid=noise(123);wide=noise(17)
clip=lambda x:np.clip(x,0,1)
edge=D+.16*mid+.1*fine+.25*wide
bank=clip((edge-5.38)/2)
ground=['657035','ae6236','72512d','d4dfea'][season]
road=['815e40','d68e58','484446','b3bfcc'][season]
track=np.exp(-((D-1.04)/.24)**2)
H=bank*(.17+season*.06+np.maximum(0,wide)*clip((D-6)/5)*1.46+mid*.097+fine*.044)+.008*fine-.023*track
if season==3:H+=bank*.46
if season==1:H+=bank*clip((-X-7)/9)*2
wet=clip((mid*.55+wide*.54+fine*.09-.22)*3)*(1-bank) if season in (0,2) else X*0
C=np.array(rgb(road))[None,None,:]*(1-bank[:,:,None])+np.array(rgb(ground))[None,None,:]*bank[:,:,None]
# Fine striations and two fresh wheel paths follow the corner entry.
for side in [-1,1]:
    line=X-side*1.045-Y*.206-.027*Y*Y
    mark=clip((-Y-1.1)*4)*clip((Y+12)*2)
    C*=(1-(.3+.11*np.sin(line*80))*np.exp(-(line/.206)**6)*mark)[:,:,None]
    H-=.019*np.exp(-(line/.212)**4)*mark
C*=np.clip(1+fine*.128+mid*.093+wide*.085-track*.25-wet*.35+bank*(.24*fine+.25*mid),.18,1.7)[:,:,None]
idx=np.arange(n*n).reshape(n,n)[:-1,:-1].ravel()
mesh=bpy.data.meshes.new('Hand graded landscape')
mesh.vertices.add(n*n);mesh.vertices.foreach_set('co',np.stack([X,Y,H],axis=-1).astype('f').ravel())
mesh.loops.add(len(idx)*4);mesh.loops.foreach_set('vertex_index',np.stack([idx,idx+1,idx+n+1,idx+n],axis=1).astype('i').ravel())
mesh.polygons.add(len(idx));mesh.polygons.foreach_set('loop_start',np.arange(0,4*len(idx),4,dtype='i'))
mesh.update()
mesh.color_attributes.new(name='Col',type='BYTE_COLOR',domain='POINT').data.foreach_set('color',np.dstack([C,np.ones_like(X)]).astype('f').ravel())
mesh.attributes.new('Rough','FLOAT','POINT').data.foreach_set('value',(.79-wet*.67).astype('f').ravel())
terrain=bpy.data.objects.new('Stage',mesh);scene.collection.objects.link(terrain)
mat=material('Road texture');nodes=mat.node_tree.nodes;link=mat.node_tree.links.new
noiseNode=nodes.new('ShaderNodeTexNoise');noiseNode.inputs['Scale'].default_value=980;noiseNode.inputs['Detail'].default_value=5
bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.48;bump.inputs['Distance'].default_value=.025
link(noiseNode.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],nodes.get('Principled BSDF').inputs['Normal'])
attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='Rough';link(attr.outputs['Fac'],nodes.get('Principled BSDF').inputs['Roughness'])
mesh.materials.append(mat)
def sample(data,x,y):return float(data[round(y*10)+360,round(x*10)+360])
def h(x,y):return sample(H,x,y)
def dist(x,y):return sample(D,x,y)
def spot(label,x,y,s=1,t=0):return place(label,x,y,h(x,y)-.04,s,t)
stone=['granite','sandstone','granite','snowrock'][season]
grass=['grass','straw','sedge','straw'][season]
tree=['beech_film','saguaro','maple_film','frost_film'][season]
b=Batch()
for _ in range(13500):
    x,y=u(-23,23),u(-22,23);d=dist(x,y)
    if d>5.94:
        if season==0:spot('flowers' if rng.random()<.074 else grass,x,y,u(.67,1.55),u(0,6))
        if season==2 and rng.random()<.41:spot(grass,x,y,u(.6,1.22),u(0,6))
        if season==1 and rng.random()<.1:spot(pick(['agave',grass,grass]),x,y,u(.56,1.5),u(0,6))
    if (d>4.6 or rng.random()<.24) and season!=3:
        c=pick(['d18522','f3af23','ba3915','8f4926']) if season==2 else tint(ground if d>5 else road,u(.34,1.67))
        z=h(x,y)+.012
        size=u(.024,.14)
        b.poly([(x-size,y,z),(x,y+size,z+.035),(x+size,y,z),(x,y-size*.6,z+.021)],c)
    if d>5 and rng.random()<.065:spot(stone,x,y,u(.044,.42),u(0,6))
    elif 4.5<d<5.9 or rng.random()<.035:
        q=u(.013,.078)
        b.stone((x,y,h(x,y)),(q,q,q*.64),tint(ground,u(.3,1.28)),4)
for _ in range(190):
    x,y=u(-25,26),u(-22,27);d=dist(x,y)
    if d<7.3 or (5<x<14 and -14<y<2) or (-14<x<-5 and -7<y<14) or (5<x<14 and -14<y<3):continue
    if x<0 and y<0 and x>-15 and y>-16:continue
    if season==1 and (x<-13 or y>14):
        spot(stone,x,y,(u(2,4.1),u(2,4),u(2,6.8)),u(0,6))
    else:spot('fir_film' if season in (0,2) and rng.random()<.32 else tree,x,y,u(.71,1.5),u(0,6))
for x,y in [(-16,8),(-14,3),(-9,13),(-16,-3),(-12,-10),(-7,-12),(8,-10),(13,-6),(16,3),(-7,16)]:
    if dist(x,y)>6.4 and (x,y)!=(8,-10):spot(tree,x,y,u(.74,1.15),u(0,6))
if season!=1:
    spot('chalet' if season==3 else 'lodge',-11.5,7.4,1.19,-.28)
else:
    for j in range(3):spot(stone,-11+j*.87,7+j*2,(3,3,3+j),u(0,6))
    for x,y in [(-7.5,7),(-12,2),(7,-4)]:spot('saguaro',x,y,1.15)
for i in range(4):
    x=-6.92;y=-4+i*3.59
    spot('fence',x,y,1,pi/2)
for i in range(13):
    x,y=u(-8.73,-7.25),u(-4.4,5.2);spot('fan'+str(i%4),x,y,u(.9,1.16),u(1,2.2))
for x,y in [(-11,-3),(9,-6)]:
    if dist(x,y)>7.5:spot('rescue' if x>0 else 'service',x,y,1,.2)
for i in range(3):
    x,y=-10,-10+i*12
    spot('power',x,y,.92,pi/2)
    if i:
        for offset in [-1.05,1.05]:
            for j in range(16):
                def cord(v):return (x+offset,y-12+12*v,6.31+h(x,y-12)*(1-v)+h(x,y)*v-sin(v*pi)*.71)
                b.rod(cord(j/16),cord((j+1)/16),.016,.016,'231f1b',3)
skip=set()
for y in [-9,-3,3,9,15]:
    for x in range(-13,15):
        if 5.9<dist(x,y)<6.9 and (x,y) not in skip:
            skip.update((q,y) for q in range(x,x+6))
            z=h(x,y)
            b.rod((x,y,z),(x,y,z+1.22),.052,.052,'e2d6ab')
            b.box((x,y,z+1.11),(.69,.08,.46),'ec3c14',-.54)
            b.box((x,y,z+1.11),(.17,.09,.32),'faf1db',-.54)
if season==0:
    water=bpy.data.materials.new('Collected rain')
    water.use_nodes=True
    shader=water.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(.085,.102,.11,1)
    shader.inputs['Metallic'].default_value=.62;shader.inputs['Roughness'].default_value=.117
    pools=Batch()
    for x,y,rx,ry in [(3.4,2.3,.86,2.4),(-3.7,-2.5,.81,1.56),(2.6,-6,.49,1.32),(-1.47,5.12,1.24,.38)]:
        pools.poly([(x+rx*cos(j*.19635)*u(.87,1.08),y+ry*sin(j*.19635)*u(.86,1.08),.011) for j in range(32)],'393831')
    pools.build('Puddles',water)
for i in range(540):
    y=u(-6,-1.69);x=pick([-1,1])+u(-.15,.15)*(-y)+.23*y+.027*y*y
    z=u(.02,.72)*(-y/6)**2
    r=u(.008,.055)
    b.stone((x,y,z),(r,r,r),tint(road,u(.4,1.6)),3)
b.build('Details')
bpy.ops.import_scene.gltf(filepath=str(root/'public/rally/v4/car-0.glb'))
for o in list(scene.objects):
    if not o.parent and o.type=='EMPTY':
        print("car-root",o.name);o.matrix_world=Matrix.Rotation(pi-.23,4,"Z")@o.matrix_world;o.location.z-=.012
for m in bpy.data.materials:
    if not m.use_nodes:continue
    bs=m.node_tree.nodes.get('Principled BSDF')
    if not bs:continue
    for key,metal,rough,colour in [('blue',.44,.21,'1246d0'),('gold',.53,.27,'ffb90a'),('glazing',.42,.12,'192e3f'),('rubber',.03,.86,'201f1f'),('alloy',.76,.22,'bec9d0')]:
        if key in m.name.lower():
            bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
            bs.inputs['Base Color'].default_value=rgb(colour)+(1,)
            bs.inputs['Coat Weight'].default_value=.45 if rough<.29 else 0
    if 'Ivory' in m.name or 'Tail' in m.name:
        bs.inputs['Emission Color'].default_value=rgb('ff3611' if 'Tail' in m.name else 'ffe5a1')+(1,)
        bs.inputs['Emission Strength'].default_value=1.9
world=bpy.data.worlds.new('Sky');scene.world=world;world.use_nodes=True
background=world.node_tree.nodes['Background']
background.inputs[0].default_value=rgb(['c0d8f4','b4dafa','bbcdec','abc9ff'][season])+(1,)
background.inputs[1].default_value=[.84,.83,.68,.88][season]
bpy.ops.object.light_add(type='SUN',location=(5,12,15))
sun=bpy.context.object
sun.data.energy=[4.3,6,5.3,4.2][season];sun.data.angle=.095
sun.data.color=rgb(['fff1d6','ffe0bc','ffca8b','fff0dd'][season])
sun.rotation_euler=Vector((-.76,-.62,[-1.25,-1.7,-.62,-.93][season])).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add()
cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=[32,36,33,32][season]
target=Vector((.66,2.6,.6))
cam.location=target+Vector([(-17,-24,30),(-14,-24,26),(-17,-23,32),(-19,-20,33)][season])
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES'
scene.render.resolution_x=width;scene.render.resolution_y=width*9//16;scene.render.resolution_percentage=100
scene.cycles.samples=10 if width>1600 else 4
scene.cycles.use_denoising=True;scene.cycles.max_bounces=3
scene.cycles.sample_clamp_indirect=3
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='METAL';prefs.get_devices()
for device in prefs.devices:device.use=device.type=='METAL'
if "--metal" in args and any(x.use for x in prefs.devices):scene.cycles.device='GPU'
print('Rendering with',scene.cycles.device,flush=True)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=[.4,.13,.65,.08][season]
scene.render.filepath=str(tmp/(name+'-plate.png'))
if width>1600:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)
bpy.ops.render.render(write_still=True)
