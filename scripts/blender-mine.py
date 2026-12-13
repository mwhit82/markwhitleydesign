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
ink='170f20'
lemon='ffda04'
# Smooth superellipse profile with two low flared tips from the original drawing.
part('Slime')
profile=[(-.76,0),(-.79,.52),(-.8,.94),(-.754,1),(-.687,.96),(-.62,.84),(-.44,.73),(-.21,.65),(.08,.587),(.355,.512),(.61,.426),(.79,.337),(.92,.23),(.98,.118),(1,0)]
form((0,0,0),(1,.68,.68),lemon,n=64,r=len(profile)-1,shape=profile)
for s in (-1,1):
    form((s*.225,.21,.347),(.054,.08,.047),ink,n=24,r=15)
    form((s*.231-.012,.243,.383),(.015,.019,.012),'fffaf5')
    form((s*.34,.052,.335),(.082,.031,.023),'ffa627')
    form((s*1.035,-.453,.084),(.096,.127,.125),lemon,(s*.44,1,0),n=20,r=12)
for j in range(-12,13):
    x=j*.015
    form((x,-.113-x*x,.463-.53*x*x),(.026,.026,.022),ink,n=9,r=6)
# Two soft highlights and bubbles sitting inside the jelly.
for x,y,z,w in [(-.197,.485,.222,.079),(-.28,.422,.212,.031),(.346,.31,.216,.022)]:
    form((x,y,z),(w,w*.53,w*.59),'fff49c',(.46,1,0))
finish()
part('Paw')
form((0,0,0),(.14,.124,.15),lemon,n=32,r=18)
form((-.081,.056,-.061),(.079,.068,.096),'ffdf0a',n=20,r=10)
for j in range(3):
    form((.021+j*.034,.093,.032),(.014,.023,.032),'fff491',n=9,r=6)
finish()
# Curved, bevelled ore pick with a bright cutting edge and copper ferrules.
part('Pick')
def band(y,w,h,c):
    form((0,y,0),(w,h,w),c,n=16,r=5,shape=[(-1,0),(-1,.88),(-.73,1),(.73,1),(1,.88),(1,0)])
band(.12,.041,.444,'9a4c29')
for j in range(10):band(-.236+.031*j,.051,.017,'342036' if j%2 else '4e3540')
for y in [-.29,.074,.398,.454,.61]:band(y,.056,.025,'ffa939')
band(.525,.083,.071,'49344b')
for s in (-1,1):
    for j in range(14):
        u=j/13
        w=(1-u**2)*.055+.003
        for k in range(8):
            b=2*pi*k/8
            v=Vector((s*(.037+.356*u),.53-.159*u*u+w*cos(b),w*sin(b)))
            vertex(v,('95fdff' if j>10 else '7483a1' if k in [1,2,7] else '39405d' if k in [3,5,6] else 'dce8fb'),1)
            if j:
                t=len(verts)-1
                q=t+1 if k<7 else t-7
                f=(t-8,q-8,q,t)
                faces.append(f if s==1 else f[::-1])
    form((0,.525,s*.086),(.041,.041,.015),'ffb329')
    form((0,.525,s*.096),(.021,.021,.008),'7ffefa')
finish(False)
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
        # Mineral armour, luminous irises and distinct swept crests.
        for j in range(5+k):
            a=j*.42
            x=s*(.35+.26*sin(a))
            spike((x,.76-.18*a,-.13*a),(x*(1.08+k*.18),1.1-.19*a,-.44-.2*a),.16,['866348','6a67bb','9e3631'][k])
        for j in range([1,3,2][k]):
            x=s*(.198+j*.159)
            form((x,.535-j*.102,.732),(.043,.052,.019),'fff89d')
        limb((s*.04,.738,.39),(s*.43,.617,.53),.09,'241a29')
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
# Low-cost bevels with baked edge highlights and a shaded underside.
def plate(pos,size,col,axis=(0,1,0),n=10):
    form(pos,size,col,axis,n,5,[(-1,0),(-1,.87),(-.77,1),(.77,1),(1,.87),(1,0)])
part('Cart')
for i in range(5):
    plate((0,.41+i*.225,0),(.87+i*.047,.124,1.23+i*.071),'995337' if i%2 else '713a2a',n=8)
for side in (-1,1):
    for corner in (-1,1):
        z=corner*.87
        plate((side*.79,.29,z),(.343,.13,.343),'363043',(1,0,0))
        plate((side*.929,.29,z),(.174,.052,.174),'db8740',(1,0,0))
        limb((side*.74,.33,z),(side*1.02,1.43,z),.083,'485464')
        for y in (.6,1.2):
            form((side*(.78+.22*y),y,z),(.058,.058,.058),'ffc56d',n=6,r=4)
    for i in range(6):
        x=side*rng.uniform(.03,.55)
        form((x,1.52,rng.uniform(-1.,1.)),(.32,.3,.35),'3c3950',n=6,r=4,jitter=.21)
        spike((x,1.6,i*.31-.82),(x*1.44,1.84+rng.random()*.37,i*.31-.96),.135,'ffa735')
finish(False)
part('Sentinel')
for y,w,h in [(.22,1.28,.3),(.71,1,.25),(1.53,.76,.78),(2.44,.98,.38),(3.58,.9,.9)]:
    plate((0,y,0),(w,h,w*.77),'676682',n=8)
for side in (-1,1):
    spike((side*.56,4.17,0),(side*.94,5.04,-.26),.31,'d89b41')
    limb((side*.97,2.48,0),(side*.62,1.47,.85),.36,'504f6a')
    plate((side*.336,3.68,.684),(.175,.092,.055),'75ffed')
    limb((side*.68,3.93,.522),(side*.1,3.86,.678),.091,'f9be59')
for y in (.52,1.04,2.83,4.31):
    plate((0,y,0),(1,.067,.797),'d89b41')
finish(False)
part('Carapace')
for side in (-1,1):
    for j in range(3):
        x=side*(.78+j*.072)
        plate((x,1.94-j*.143,0),(.49,.15,.58),'626788' if j!=1 else 'ca7f3b',(side*.39,1,0),8)
    for j in range(3):
        spike((side*(.62+j*.185),2.,-.04),(side*(.7+j*.27),2.46-.09*j,-.31),.12,'ffaf53')
    limb((side*.56,2.59,.375),(side*.08,2.466,.68),.083,'c77e3e')
finish(False)
part('Hardhat')
plate((0,.543,0),(.524,.041,.49),'ff8620')
form((0,.568,0),(.438,.294,.413),'ffad20',n=18)
plate((0,.66,.411),(.113,.06,.113),'302639',(0,0,1))
plate((0,.66,.478),(.084,.02,.084),'fff1b8',(0,0,1))
finish()
part('Crown')
plate((0,.562,0),(.429,.093,.41),'ffb50b')
for j in range(8):
    x,z=.362*cos(j*pi/4),.362*sin(j*pi/4)
    spike((x,.623,z),(x*1.21,.879,z*1.21),.129,'ffd049')
    form((x*1.21,.879,z*1.21),(.052,.062,.052),'fffbe7')
finish(False)
part('Cap')
form((0,.601,0),(.636,.254,.579),'e45097',n=20)
for j in range(11):
    a=j*2*pi/11
    form((.485*cos(a),.754,.442*sin(a)),(.075,.045,.07),'fff3cb',n=8,r=5)
finish()
part('DrillRig')
for y,w,c in [(.157,.109,'384263'),(.193,.124,'ffb72a'),(.267,.141,'325179'),(.358,.134,'ffe5a3')]:
    plate((0,y,0),(w,.025,w),c,n=16)
for j in range(12):
    a=j*pi/6
    limb((.123*cos(a),.211,.123*sin(a)),(.123*cos(a),.345,.123*sin(a)),.013,'7bf6ff' if j%2 else '243458',6)
finish(False)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/mine/slime.glb'),export_format='GLB',export_vertex_color='ACTIVE',export_materials='EXPORT',export_yup=True)
