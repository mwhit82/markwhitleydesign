"""Blender 5 --background --factory-startup --python scripts/rally2-scenery.py

Replace the four roadside models in field.glb. Blender -Y faces the road.
Each prop has one material, with paint, reflections and occlusion in Col.
"""
import bpy
from math import sin, cos, pi
from pathlib import Path
from mathutils import Vector

file = Path.cwd() / "public/rally-v2/field.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(file))
material = bpy.data.objects["service"].data.materials[0]


class Model:
    def __init__(self):
        self.points, self.faces, self.colors = [], [], []

    def face(self, pts, color, shade=1):
        start = len(self.points)
        self.points.extend(pts)
        self.faces.append(tuple(range(start, len(self.points))))
        colors = color if isinstance(color, list) else [color] * len(pts)
        for c in colors:
            self.colors.append([min(1, shade*(int(c[k:k+2],16)/255)**2.2) for k in (0,2,4)]+[1])

    def panel(self, x, y, z, width, height, color, side=0):
        across = Vector((0, width/2, 0) if side else (width/2, 0, 0))
        p, up = Vector((x,y,z)), Vector((0,0,height/2))
        self.face([p-across-up,p+across-up,p+across+up,p-across+up],color)

    def box(self, x,y,z,w,d,h,c):
        rings = [[(x+i*w/2,y+j*d/2,z+k*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for k in (-1,1)]
        self.join(*rings,c)
        self.face(rings[1],c)
        self.face(rings[0][::-1],c,.48)

    def join(self, a,b,c):
        for j in range(len(a)):
            self.face([a[j-1],a[j],b[j],b[j-1]],c)

    def save(self, name):
        obj = bpy.data.objects[name]
        mesh = bpy.data.meshes.new(name+" detail")
        mesh.from_pydata(self.points,[],self.faces)
        col=mesh.color_attributes.new(name="Col",type="BYTE_COLOR",domain="POINT")
        for attr,c in zip(col.data,self.colors):
            attr.color=c
        mesh.materials.append(material)
        obj.data=mesh


ink, rubber, silver = "141c25","222328","b7bab8"
glass=["152233","1a2535","6a879b","43546b"]


def van(rescue):
    m=Model()
    paint="c93919" if rescue else "dee0d9"
    stripe="ffd449" if rescue else "222e45"
    # Stepped bonnet, raked screen, rounded corners and a raised cargo roof.
    def ring(w,front,back,z):
        return [(-w+.14,front,z),(w-.14,front,z),(w,front+.16,z),(w,back-.1,z),
                (w-.1,back,z),(-w+.1,back,z),(-w,back-.1,z),(-w,front+.16,z)]
    base=ring(1.06,-2.48,2.43,.34)
    for w,f,b,z,c in [(1.1,-2.52,2.46,.67,rubber),(1.10,-2.48,2.46,1.13,paint),
                      (1.08,-2.38,2.46,1.27,paint),(1.07,-1.98,2.46,1.37,paint),
                      (1.015,-1.39,2.46,2.22,paint),(.97,-1.32,2.39,2.39,paint),
                      (.86,-1.20,2.28,2.46,paint)]:
        top=ring(w,f,b,z)
        m.join(base,top,c)
        base=top
    m.face(base,paint)
    m.face([(-.94,-2.006,1.36),(.94,-2.006,1.36),(.855,-1.435,2.196),(-.855,-1.435,2.196)],glass)
    m.panel(0,-2.53,.87,1.22,.47,ink)
    for i in range(3):
        m.panel(0,-2.54,.78+i*.105,1.16,.025,"696f73")
    m.panel(0,-2.54,.501,.58,.139,"eee8da")
    m.box(0,-1.02,2.51,1.58,.31,.10,ink)
    m.box(0,-1.02,2.61,1.43,.245,.135,"fc9422" if rescue else "9aa8b4")
    for i in range(5):
        m.box((i-2)*.29,.62,2.477,.055,2.77,.034,"982c1f" if rescue else "b7c2be")
    for s in [-1,1]:
        m.panel(.812*s,-2.499,1.035,.37,.205,"fff3cf")
        m.panel(.982*s,-2.467,1.038,.08,.182,"ff9420")
        m.box(s*1.164,-1.44,1.67,.245,.185,.328,ink)
        m.panel(s*1.173,-1.34,1.679,.176,.236,silver)
        m.face([(s*1.086,-1.805,1.398),(s*1.086,-.605,1.398),
                (s*1.033,-.605,2.142),(s*1.033,-1.28,2.142)],glass)
        for y in [-.52,1.92]:
            m.panel(s*1.107,y,.90,.023,.47,ink,1)
        m.panel(s*1.109,-.74,1.113,.24,.061,ink,1)
        m.panel(s*1.111,.09,.877,4.34,.129,stripe,1)
        # Staggered chevrons, reflective belt and a medical cross.
        for i in range(7):
            m.panel(s*1.114,-.34+i*.392,1.06,.195,.125,stripe,1)
        m.face([(s*1.083,-.41,1.35),(s*1.083,2.25,1.35),
                (s*1.025,2.25,2.16),(s*1.025,-.41,2.16)],"a12c1a" if rescue else ink)
        if rescue:
            for w,h in [(.57,.176),(.176,.57)]:
                m.panel(s*1.095,.12,1.78,w,h,"ebe8ce",1)
        else:
            for j in range(3):
                y=.15+j*.28
                m.face([(s*1.09,y,1.48),(s*1.09,y+.16,1.48),(s*1.05,y+.43,2.03),(s*1.05,y+.27,2.03)],"f7d139")
        m.panel(.444*s,2.479,1.76,.789,.666,glass)
        m.panel(.934*s,2.48,1.04,.121,.72,"d42520")
        m.panel(.929*s,2.49,1.24,.127,.107,"f4b850")
        m.panel(.435*s,2.49,.91,.81,.164,stripe)
        for y in [-1.615,1.567]:
            def wheel(x,r):
                return [(s*x,y+cos(i*pi/7)*r,.46+sin(i*pi/7)*r) for i in range(14)]
            m.join(wheel(.9,.451),wheel(1.167,.451),rubber)
            for x,r,c in [(1.17,.451,"19191b"),(1.18,.283,silver),(1.19,.209,"4a5157"),(1.2,.112,silver)]:
                m.face(wheel(x,r),c)
            for j in range(9):
                a,b=j*pi/9,(j+1)*pi/9
                m.face([(s*1.122,y+r*cos(t),.46+r*sin(t)) for r,t in [(.45,a),(.52,a),(.52,b),(.45,b)]],rubber)
    m.panel(0,2.492,1.401,.023,1.48,ink)
    m.panel(0,2.494,.69,.51,.119,"eec963")
    m.save("rescue" if rescue else "service")


def cabin(winter):
    m=Model()
    wood=["843e30","8e4130","733930"] if winter else ["80442b","905635","794128"]
    trim, slate="e2d4b4","36383d"
    m.box(0,0,.06,5.59,4.26,.65,"645e56")
    for s in [-1,1]:
        for i in range(15):
            z=.46+i*.19
            c=wood[(i*7+i//3)%3]
            m.panel(0,s*2.1,z,5.5,.192,[wood[2],c,c,c])
            m.panel(s*2.75,0,z,4.2,.192,[wood[2],c,c,c],1)
        m.face([(s*2.75,-2.1,3.19),(s*2.75,2.1,3.19),(s*2.75,0,4.72)],wood[2])
        for i in range(15):
            x=(i-7)*.42
            c=(["d4dfe9","edf3fa","dfeaf4"] if winter else ["494746","34373a","414449"])[i%3]
            m.face([(x+dx,s*y,z) for dx,y,z in [(-.21,0,4.94),(.21,0,4.94),(.21,2.6,3.12),(-.21,2.6,3.12)]],c)
        m.box(0,s*2.58,3.05,6.33,.11,.177,trim)
        m.box(0,s*2.65,3.00,6.39,.126,.094,slate)
        for k in [-1,1]:
            m.box(k*2.75,s*2.09,1.763,.163,.161,2.89,trim)
            m.face([(k*3.15,s*y,z) for y,z in [(0,4.94),(2.61,3.12),(2.61,2.95),(0,4.77)]],trim)
        for x in [-1.72,1.72]:
            for w,h,d,c in [(1.22,1.47,2.12,slate),(1.106,1.36,2.14,trim),(.95,1.21,2.155,"f5b25b" if winter else glass),(.046,1.23,2.165,trim),(.99,.06,2.18,trim)]:
                m.panel(x,s*d,1.82,w,h,c)
            m.box(x,s*2.19,1.10,1.32,.23,.085,trim)
        for z in [-.92,.92]:
            m.panel(s*2.77,z,1.83,1.19,1.39,trim,1)
            m.panel(s*2.78,z,1.83,1.02,1.21,glass,1)
            m.panel(s*2.79,z,1.83,.07,1.21,trim,1)
            m.panel(s*2.80,z,1.83,1.06,.05,trim,1)
        m.panel(s*2.78,0,3.66,.63,.63,trim,1)
        m.panel(s*2.79,0,3.66,.50,.50,glass,1)
        m.panel(0,s*2.13,1.42,1.28,2.27,trim)
        m.panel(0,s*2.15,1.42,1.09,2.14,"31433d")
        m.panel(0,s*2.16,1.95,.73,.72,glass)
        m.box(0,s*2.5,.22,1.69,.82,.28,"877568")
        m.box(0,s*2.98,.089,1.94,.4,.165,"786c61")
    m.box(0,0,4.95,6.37,.192,.105,slate)
    m.box(1.7,.58,4.79,.63,.57,1.58,"824336")
    m.box(1.7,.58,5.59,.771,.693,.14,slate)
    m.save("chalet" if winter else "lodge")


for variant in [False,True]:
    van(variant)
    cabin(variant)

bpy.ops.export_scene.gltf(filepath=str(file),export_format="GLB",export_vertex_color="ACTIVE",export_all_vertex_colors=True)
