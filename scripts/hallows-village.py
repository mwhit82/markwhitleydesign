"""Run from project root with Blender --background --factory-startup --python scripts/hallows-village.py"""
import bpy, bmesh, math, random, os
from mathutils import Matrix, Vector
from math import sin, cos, pi
random.seed(26)
bpy.ops.wm.read_factory_settings(use_empty=True)
snow='f6fbff'; gold='ffbd49'; red='b52542'; green='125349'; oak='623037'; cream='ffe5ad'
def start():
    global bm,paint
    bm=bmesh.new()
    paint=bm.verts.layers.float_color.new('COLOR_0')
def part(c,x,y,z,w,d,h,angle=0,shape='box'):
    m=Matrix.Translation((x,-y,z)) @ Matrix.Rotation(angle,4,'Y') @ Matrix.Diagonal((w,d,h,1))
    if shape=='box':
        pts=bmesh.ops.create_cube(bm,size=1,matrix=m)['verts']
    elif shape=='ball':
        pts=bmesh.ops.create_icosphere(bm,subdivisions=2,radius=.5,matrix=m)['verts']
    else:
        pts=bmesh.ops.create_cone(bm,cap_ends=True,segments=12,radius1=.5,radius2=.05 if shape=='cone' else .5,depth=1,matrix=m)['verts']
    for p in pts:
        k=(.82+.18*min(1,p.co.z))*(.94+random.random()*.10)
        p[paint]=[k*(int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
def ball(c,x,y,z,r):part(c,x,y,z,r,r,r,0,'ball')
def finish(name):
    # Retain hard silhouettes and share smooth ornament normals.
    for f in bm.faces:
        if len(f.verts)==3:f.smooth=True
    mesh=bpy.data.meshes.new(name)
    bm.normal_update();bm.to_mesh(mesh);bm.free()
    mesh.color_attributes.active_color=mesh.color_attributes[0]
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
def cottage(name,c,roof):
    start()
    part(oak,0,0,.11,1.96,1.94,.22)
    part(c,0,0,.79,1.78,1.65,1.35)
    for x in [-.86,.86]:
        for y in [-.82,.82]:part(oak,x,y,.85,.13,.13,1.4)
        part(oak,x,0,.9,.14,.9,.85)
        part(gold,x*1.1,0,.9,.04,.79,.68)
        part(oak,x*1.14,0,.9,.04,.06,.7)
        part(oak,x*1.14,0,.9,.04,.8,.06)
    part(oak,0,.86,.66,.56,.11,1.25)
    part(roof,0,.935,.63,.43,.06,1.1)
    ball(gold,.135,.98,.6,.08)
    for i in range(12):
        ball(red if i%4==0 else green,.15*cos(i*pi/6),.99,1.05+.15*sin(i*pi/6),.115)
    for x in [-.56,.56]:
        part(oak,x,.84,.91,.51,.09,.68)
        part(gold,x,.903,.91,.41,.05,.55)
        part(oak,x,.945,.91,.05,.06,.56)
        part(oak,x,.945,.91,.42,.05,.05)
        part(snow,x,.935,.59,.55,.16,.09)
    for i in range(9):
        part(c,0,0,1.45+i*.103,1.78-i*.19,1.64,.11)
    for sign in [-1,1]:
        part(roof,sign*.55,0,1.91,1.66,2.13,.21,sign*.79)
        part(snow,sign*.55,0,2.055,1.66,2.18,.15,sign*.79)
        for i in range(9):
            ball(snow,sign*1.065,-.97+i*.24,1.51,.26+random.random()*.11)
            ball(gold if i%2 else red,sign*i*.124,1.09,2.35-i*.128,.095)
    part(red,.55,-.45,2.32,.31,.34,1)
    part(snow,.55,-.45,2.8,.42,.44,.14)
    part(oak,0,.84,1.82,.46,.09,.46,pi/4)
    ball(gold,0,.88,1.82,.36)
    finish(name)
for spec in [('home',cream,red),('workshop','cc4b37',green),('inn','e59955',red),('bakery','d78955','803548'),('station','79b3a2',red)]:cottage(*spec)
start()
part(oak,0,0,1,.25,.25,2)
for i in range(5):
    r=1.45-i*.22
    z=1.25+i*.66
    part(green if i%2 else '1e6a54',0,0,z,2*r,2*r,1.9,0,'cone')
    part(snow,0,0,z+.27,1.63*r,1.63*r,1.49,0,'cone')
    for j in range(24):
        a=j*pi/12+i
        ball([red,gold,'fff9ad','59c3be'][j%4],cos(a)*r*.9,sin(a)*r*.9,z-.77+.1*cos(4*a),.14 if j%2 else .19)
for i in range(4):part(gold,0,0,4.95,.105,.18,.97,i*pi/4)
for i in range(10):
    a=i*pi/5;x=cos(a)*1.1;y=sin(a)*1.1
    part(red if i%2 else green,x,y,.18,.4,.4,.36)
    part(gold,x,y,.18,.09,.42,.4)
finish('fir')
start()
for i in [-1,1]:
    for j in [-1,1]:
        x=i*1.42;y=j*1.42
        part('af483a',x,y,1.52,1.1,1.1,3)
        for side in [-1,1]:
            part(gold,x+.56*side,y,2.35,.06,.36,.61)
            part(gold,x,y+.56*side,2.35,.36,.06,.61)
        part(cream,x,y,2.96,1.24,1.24,.21)
        part(green,x,y,3.86,1.79,1.79,1.83,0,'cone')
        part(snow,x,y,4.09,1.46,1.46,1.56,0,'cone')
        ball(gold,x,y,4.98,.24)
part(cream,0,0,1.25,3.53,3.53,2.5)
part(red,0,0,2.65,3.68,3.67,.49)
part(snow,0,0,2.92,3.81,3.78,.16)
for i in [-1,1]:
    part(oak,0,i*1.8,1,1.31,.15,2)
    part(green,0,i*1.89,.9,1.08,.06,1.8)
    for j in range(7):ball(gold,j*.25-.75,i*1.9,2.5+.05*cos(j),.15)
    for j in [-.5,.5]:part(gold,i*1.8,j,1.4,.09,.45,.94)
part(red,0,0,3.53,1.64,1.65,1.3)
part(green,0,0,5,2.59,2.59,2.14,0,'cone')
part(snow,0,0,5.28,2,2,1.74,0,'cone')
for i in range(12):ball(gold,.49*cos(i*pi/6),.84,3.47+.49*sin(i*pi/6),.11)
part(oak,0,.88,3.64,.07,.08,.38)
part(oak,.1,.88,3.47,.24,.08,.07)
ball(gold,0,0,6.22,.34)
# Timber lintels, snow ledges and sculpted bay windows.
for side in [-1,1]:
    for j in [-1,1]:
        x=side*1.42;y=j*1.42
        for n in range(4):
            part(oak,x,y,.36+n*.39,1.13,1.13,.038)
        for n in [-1,1]:
            part(oak,x+n*.48,y,.94,.076,1.16,1.78)
            part(cream,x+n*.19,y+j*.57,2.34,.058,.06,.73)
            part(oak,x+n*.57,y,2.31,.05,.38,.06)
        part(snow,x,y+j*.6,2,.6,.16,.12)
        part(snow,x+side*.59,y,2,.16,.58,.12)
    part(cream,0,side*1.94,1,.048,.04,1.8)
    for n in range(15):
        a=pi*n/14
        ball(green,.69*cos(a),side*1.96,1.62+.53*sin(a),.19)
        if n%3==0:ball(red,.69*cos(a),side*2.04,1.62+.53*sin(a),.13)
for j in range(4):
    part('907b70',0,2.02+j*.16,.2-j*.05,1.48,.23,.36-j*.1)
finish('hearth')
# Enamel nameplates and wrapped packages for the market counter.
start()
for i in range(5):
    x=(i-2)*.28
    part([red,green,gold][i%3],x,.02,.13,.25,.26,.25)
    part(cream,x,.02,.13,.066,.27,.27)
    for side in [-1,1]:ball(gold,x+side*.05,.02,.29,.088)
finish('packages')
start()
for i in range(3):
    x=(i-1)*.32
    part(cream,x,0,.145,.22,.22,.29,0,'cylinder')
    part(oak,x,0,.294,.2,.2,.024,0,'cylinder')
    ball(snow,x+.03,0,.31,.085)
    for n in range(6):ball(cream,x+.1+.07*sin(n*pi/5),0,.15+.08*cos(n*pi/5),.048)
finish('mugs')
start()
for i in range(4):
    x=(i-1.5)*.31
    part('b46a3a',x,0,.2,.18,.12,.23)
    ball('c27e4e',x,0,.38,.21)
    for side in [-1,1]:
        ball('ba6935',x+side*.07,0,.077,.14)
        ball('ba6935',x+side*.11,0,.22,.1)
        ball(cream,x+side*.04,.093,.39,.042)
    ball(red,x,.07,.24,.055)
finish('biscuits')

bpy.ops.wm.save_as_mainfile(filepath='/tmp/hallows-village.blend')
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/hallowseve26/village.glb'),export_vertex_color='ACTIVE',export_materials='NONE')
