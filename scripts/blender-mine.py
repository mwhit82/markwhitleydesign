"""Run from project root in Blender 5. Coordinates below are x, up, forward."""
import bpy, random, math, os
from mathutils import Vector
from math import sin,cos,pi
rng=random.Random(21)
bpy.ops.wm.read_factory_settings(use_empty=True)
clay=bpy.data.materials.new('Pigment')
clay.use_nodes=True
nodes=clay.node_tree.nodes
color=nodes.new('ShaderNodeVertexColor')
color.layer_name='Col'
clay.node_tree.links.new(color.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
def part(name):
    global verts,faces,cols,title
    title=name
    verts=[];faces=[];cols=[]
def finish(smooth=True):
    m=bpy.data.meshes.new(title)
    m.from_pydata(verts,[],faces);m.update()
    c=m.color_attributes.new(name='Col',type='BYTE_COLOR',domain='POINT')
    for i,col in enumerate(cols): c.data[i].color=col
    for p in m.polygons:p.use_smooth=smooth
    m.materials.append(clay)
    obj=bpy.data.objects.new(title,m)
    bpy.context.collection.objects.link(obj)
def vertex(p,col,k):
    verts.append((p.x,-p.z,p.y))
    cols.append(tuple((int(col[i:i+2],16)/255)**2.2*k for i in (0,2,4))+(1,))
def form(pos,size,col,axis=(0,1,0),n=14,r=9,shape=None,jitter=0):
    origin=Vector(pos);rot=Vector((0,1,0)).rotation_difference(Vector(axis).normalized())
    start=len(verts)
    for i in range(r+1):
        a=pi*(i/r-.5)
        u,v=shape[i] if shape else (sin(a),cos(a))
        for j in range(n):
            b=j*2*pi/n
            p=rot @ Vector((size[0]*v*cos(b),size[1]*u,size[2]*v*sin(b)))*(1+rng.uniform(-jitter,jitter))
            vertex(origin+p,col,(.78+.22*p.y/max(size))*rng.uniform(.93,1.07))
            if i:
                l=start+i*n+j;h=start+i*n+(j+1)%n
                faces.append((l-n,l,h,h-n))
def limb(a,b,width,col,n=12):
    v=Vector(b)-Vector(a)
    form((Vector(a)+Vector(b))/2,(width,v.length*.64,width),col,v,n,7)
def spike(a,b,w,col):
    v=Vector(b)-Vector(a)
    form(a,(w,v.length,w),col,v,6,3,[(-.16,0),(0,1),(.45,.74),(1,0)])
dark='181828'; fur='393548'; light='514854';skin='827177';ink='100e18';gold='ffb116';strap='76402a';metal='464453';white='fff7e5'
part('Torso')
form((0,1.03,0),(.68,.77,.45),fur)
form((0,1.32,.01),(.86,.5,.47),light)
form((0,1.24,.33),(.55,.46,.21),'ab8b75')
form((0,.68,0),(.57,.33,.4),dark)
for s in (-1,1):
    limb((s*.56,1.58,.22),(s*.36,.96,.48),.088,strap)
    form((s*.4,1.06,.47),(.09,.086,.05),gold)
    for i in range(9):spike((s*(.5+i*.021),1.42,.23),(s*(.46+i*.029),1.04+.03*i,.28),.1,fur)
form((0,1.16,-.41),(.59,.6,.28),strap)
form((0,1.15,-.48),(.55,.55,.28),'c66122')
for s in (-1,1):
    limb((s*.42,.86,-.58),(s*.42,1.55,-.59),.08,dark)
finish()
part('Head')
form((0,.06,0),(.6,.57,.52),dark,n=24,r=16)
for s in (-1,1):
    form((s*.54,.035,0),(.17,.2,.105),light)
    form((s*.56,.04,.055),(.11,.13,.07),skin)
    for j in range(6):
        spike((s*(.39+j*.018),.08,.19),(s*(.31+j*.054),-.44+j*.052,.29),.149,fur if j%2 else light)
    form((s*.21,.05,.404),(.238,.202,.12),skin)
    form((s*.21,.064,.455),(.175,.154,.12),ink)
    form((s*.21,.066,.478),(.148,.138,.115),white)
    form((s*.19,.064,.565),(.091,.104,.065),'994614')
    form((s*.19,.066,.595),(.071,.083,.055),ink)
    form((s*.164,.107,.642),(.024,.024,.016),white,n=8,r=5)
    limb((s*.035,.178,.535),(s*.399,.247,.447),.071,fur)
form((0,-.185,.462),(.4,.233,.204),'b08e7c',n=24)
form((0,-.074,.59),(.185,.101,.094),light)
for s in (-1,1): form((s*.07,-.076,.666),(.044,.03,.021),ink)
limb((-.17,-.237,.66),(.164,-.22,.663),.016,ink)
form((0,.324,-.016),(.625,.39,.56),gold,n=26,r=6,shape=[(-.2,0),(-.18,1),(.16,1),(.59,.85),(.85,.59),(.96,.4),(1,0)])
form((0,.3,.089),(.68,.06,.636),'ffcc27',n=26)
form((0,.437,0),(.617,.055,.565),metal,n=26)
for z,w,c in [(.547,.18,dark),(.598,.153,metal),(.638,.124,white)]:
    form((0,.465,z),(w,w,.08),c,n=18)
for s in (-1,1):form((s*.606,.37,.01),(.045,.045,.045),white)
finish()
for s,name in ((1,'R'),(-1,'L')):
    part('Arm'+name)
    form((s*.08,-.09,0),(.359,.382,.365),fur)
    limb((s*.08,0,0),(s*.31,-.74,.15),.291,fur)
    for i in range(13):
        a=i*2*pi/13
        spike((s*.12+.26*cos(a),-.09,.26*sin(a)),(s*.2+.29*cos(a),-.47+.09*sin(3*a),.29*sin(a)),.11,light if i%3==0 else fur)
    limb((s*.26,-.56,.125),(s*.24,-1.04,.49),.31,dark)
    form((s*.24,-.94,.42),(.294,.1,.277),strap,(0,-1,.5))
    form((s*.22,-1.133,.54),(.32,.225,.26),skin)
    for j in range(4):
        form((s*(j*.137+.017),-1.227,.67),(.092,.155,.137),'655763',n=10)
    form((s*-.04,-1.09,.57),(.118,.156,.164),skin)
    finish()
    part('Leg'+name)
    form((0,-.186,0),(.254,.345,.251),dark)
    form((0,-.52,.084),(.232,.148,.341),skin)
    for i in range(3): form((s*(i-1)*.129,-.55,.324),(.077,.087,.113),light,n=9)
    finish()
part('Buddy')
lemon='ffea00'
form((0,0,0),(.465,.36,.275),lemon,n=30,r=8,shape=[(-.7,0),(-.76,.86),(-.8,1),(-.6,.94),(-.18,.76),(.36,.64),(.76,.46),(.94,.27),(1,0)])
for s in (-1,1):
    form((s*.124,.079,.185),(.033,.046,.032),ink)
    form((s*.495,-.229,.042),(.048,.073,.06),lemon,(s*.36,1,0))
for i in range(-6,7):
    form((i*.016,-.057-.00069*i*i,.213),(.015,.015,.014),ink,n=7,r=5)
finish()
for k,name in enumerate(['Knocker','Skitter','Maw']):
    part(name)
    hue=['513634','382461','412331'][k]
    form((0,0,0),(.745,.91,.694),hue,jitter=.086)
    form((0,-.15,.478),(.604,.646,.36),'080516')
    for s in (-1,1):
        for i in range(8):
            x=(i-3.5)*.119
            y=-.155+s*.53*math.sqrt(1-(x/.545)**2)
            spike((x,y,.756-abs(x)*.23),(x*.83,y-s*rng.uniform(.13,.35),.874),.064,'ffe3ad')
        for i in range(5):
            spike((s*.48,.27-i*.18,.05),(s*rng.uniform(.86,1.23),1-i*.29,-.47),.19,hue)
        for i in range([1,3,2][k]):
            form((s*(.198+i*.159),.535-i*.102,.589),(.129,.138,.111),ink)
            form((s*(.198+i*.159),.535-i*.102,.661),(.085,.092,.077),'ff6338')
        spike((s*.42,.47,0),(s*(.54+.29*k),1.47,-.25),.27,'d5b899')
    finish()
    part(name+'Claw')
    limb((0,0,0),(.78,.32,.12),.125 if k==1 else .237,hue)
    limb((.78,.32,.12),(1.02,-.5,.61),.1 if k==1 else .192,hue)
    for i in range(3):spike((.9+i*.1,-.42,.55),(.84+i*.12,-.885,.81),.076,'fae4c0')
    finish()
for i in range(4):
    part('Basalt'+str(i))
    form((0,0,0),(1,1,1),'bcb8c6',n=8+i,r=5,jitter=.24)
    finish(False)
part('Gem')
form((0,0,0),(1,1,1),'ffffff',n=6,r=4,shape=[(-1,0),(-.76,.94),(.46,1),(.54,1),(1,0)],jitter=.079)
finish(False)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/mine/crew.glb'),export_format='GLB',export_vertex_color='ACTIVE',export_materials='EXPORT',export_yup=True)
