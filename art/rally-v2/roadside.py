"""Pocket Rally roadside library. Blender axes use Z for elevation."""
from math import pi, cos, sin
from random import Random

def build(Batch,add):
    r=Random(176)
    u=r.uniform
    for n in range(3):
        b=Batch()
        # Interlocking tilted sediment shelves with a weathered sandstone cap.
        for column in range(n+1):
            x=column*.59
            h=(1.45-column*.38)*u(.87,1.26)
            ring=[(cos(i*pi/5)*u(.74,1.12),sin(i*pi/5)*u(.7,1.08)) for i in range(10)]
            prev=[]
            for j,(z,w,col) in enumerate([(-.35,1,'914a32'),(.08,.95,'ac5438'),(.13,.88,'d88a54'),(.42,.84,'b85e3d'),(.48,.86,'ea9c69'),(.54,.77,'9e452e'),(.8,.71,'c86f46'),(.85,.72,'e8945d'),(.98,.61,'a45437'),(1,.53,'f3a86e')]):
                a=[(x+dx*w,dy*w*.84,z*h+.08*dx+.09*dy+u(-.026,.026)) for dx,dy in ring]
                if prev:
                    for i in range(10): b.poly([prev[i-1],prev[i],a[i],a[i-1]],col)
                prev=a
            b.poly(a,'ec9c63')
        add('mesa'+str(n),b)
    for i in range(2):
        b=Batch()
        for k in range(8):
            a=k*2.4
            x,y=cos(a)*.4,sin(a)*.4
            if i==0:
                b.stone((x,y,.47+u(-.2,.2)),(.24,.17,.43),r.choice(['758144','84924c','415832']),5)
                if k%3==0:b.stone((x,y,.9),(.095,.09,.12),'cc4834',4)
            else:
                b.rod((x,y,0),(x*1.25,y*1.25,u(.4,1.3)),.11,.065,'849163',5)
        add('pear' if not i else 'yucca',b)
    for key,col in [('fern','59873c'),('bracken','b57522')]:
        b=Batch()
        for i in range(11):
            t=i*2.4; x,y=cos(t),sin(t);h=u(.55,1.17)
            for j in range(4):
                l=j/4
                a=(x*l*h,y*l*h,.62*h*sin(l*2.45))
                d=((l+.28)*x*h,(l+.28)*y*h,.62*h*sin((l+.28)*2.45))
                for side in [-1,1]:
                    b.poly([a,d,(d[0]-side*y*.16,d[1]+side*x*.16,d[2]-.075)],col if j>1 else '415c26')
        add(key,b)
    for key in ['timber','stump']:
        b=Batch()
        for i in range(5 if key=='timber' else 1):
            x,z=(i%3-1)*.52,.24
            if i>=3:x+=.27;z+=.45
            a,c=((x,-1.64,z),(x,u(1.46,1.74),z)) if key=='timber' else ((0,0,-.3),(0,0,.61))
            b.rod(a,c,.27,.24,'574035',8)
            e=(0,.024,0) if key=='timber' else (0,0,.024)
            b.rod(c,tuple(c[j]+e[j] for j in range(3)),.207,.207,'e8be81',8)
            b.rod(a,tuple(a[j]-e[j] for j in range(3)),.236,.236,'c59464',8)
            if key=='stump':
                for j in range(5):b.stone((.25*cos(j),.22*sin(j),.09),(.3,.24,.17),'5a712e',4)
        add(key,b)
    b=Batch()
    for i in range(3):b.stone((u(-.15,.15),i*.94-.94,.06),(.61,1.13,u(.35,.8)),'e3edff',7,.115)
    add('snowbank',b)
    # Tyre racks, open service shelter, striped wind sock and race timing kit.
    b=Batch()
    for x in [-2.3,2.3]:
        for y in [-1.66,1.66]:b.rod((x,y,0),(x,y,2.76),.047,.047,'d2d1c4')
        b.box((x*.52,0,3.16),(2.84,3.72,.11),'e64519',pi/2,-.35 if x<0 else .35)
        b.box((x,0,2.63),(.09,3.6,.34),'263738')
        for i in range(5):b.box((x*1.025,i*.38-.8,2.64),(.04,.3,.19),'f7e4bb')
    b.box((0,0,3.63),(.22,3.82,.09),'f6ae47')
    for i in range(3):
        b.box((.4,i*.51-.6,.51),(1.15,.48,.94),'b02d1a')
        for j in range(4):b.box((.986,i*.51-.6,.24+j*.18),(.035,.31,.04),'eeeece')
    for i in range(3):
        for j in range(4):
            b.rod((-1.5,i-.98,j*.32),(-1.5,i-.98,j*.32+.302),.455,.455,'232626',12)
    add('workshop',b)
    b=Batch()
    b.rod((0,0,0),(0,0,5.7),.056,.041,'54504c')
    for i in range(6):
        b.rod((i*.44,0,5.67-i*.09),((i+1)*.44,0,5.58-i*.09),.35-i*.041,.309-i*.041,'eb421b' if i%2==0 else 'fff5db',8)
    add('windsock',b)
    b=Batch()
    b.rod((0,0,0),(0,0,2.8),.036,.036,'f5e5cf')
    for i in range(6):
        for j in range(3):
            b.box((.13+.25*i,0,2.68-.25*j),(.25,.024,.25),'f6f4e3' if (i+j)%2 else '112621')
    add('marshalFlag',b)
    b=Batch()
    for x in [-1.52,1.52]:
        for y in [-1.4,1.4]:b.box((x,y,.48),(.18,.18,1.65),'63422b')
        b.box((x,0,1.15),(.16,3.15,.18),'be9254')
    for j in range(15):b.box((0,j*.22-1.55,.36),(3.2,.21,.12),r.choice(['a16f44','845637','c38b58']))
    add('footbridge',b)
