"""Blender 5. Open the local art/rally-v2/spring.blend before running this script."""
import bpy, sys, random, math
from mathutils import Vector
from pathlib import Path
s=bpy.context.scene
rng=random.Random(230)
u=rng.uniform
for o in list(s.objects):
 if o.name=='Puddles' or (not o.parent and o.type=='EMPTY'):
  for child in o.children_recursive:child.hide_render=True
  o.hide_render=True
bpy.ops.import_scene.gltf(filepath=str(Path.cwd()/'public/rally-v2/cars/0.glb'))
car=bpy.data.objects['vehicle_0'];car.rotation_mode='XYZ';car.rotation_euler.z=.08
for w in car.children:
 if 'wheel_front' in w.name:w.rotation_mode='XYZ';w.rotation_euler.z=-.31
for m in car.children_recursive:
 if m.type!='MESH':continue
 b=m.data.materials[0].node_tree.nodes.get('Principled BSDF')
 if m.name.startswith('headlamp'):
  b.inputs['Emission Color'].default_value=(1,.84,.52,1);b.inputs['Emission Strength'].default_value=2
 if 'body' in m.data.materials[0].name or 'paint' in m.data.materials[0].name:b.inputs['Coat Weight'].default_value=.47
# Backlit dust rising behind the rear tyres.
cloud=bpy.data.materials.new('Dust');cloud.use_nodes=True
t=cloud.node_tree;n=t.nodes.new;link=t.links.new
t.nodes.remove(t.nodes.get('Principled BSDF'))
v=n('ShaderNodeVolumePrincipled');v.inputs['Color'].default_value=(.93,.59,.32,1)
g=n('ShaderNodeTexCoord');noise=n('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=4
link(g.outputs['Generated'],noise.inputs[0])
dist=n('ShaderNodeVectorMath');dist.operation='DISTANCE';dist.inputs[1].default_value=(.5,.5,.5)
link(g.outputs['Generated'],dist.inputs[0])
sub=n('ShaderNodeMath');sub.operation='SUBTRACT';sub.use_clamp=True
link(noise.outputs[0],sub.inputs[0]);link(dist.outputs['Value'],sub.inputs[1])
mul=n('ShaderNodeMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=2.4
link(sub.outputs[0],mul.inputs[0]);link(mul.outputs[0],v.inputs['Density']);link(v.outputs[0],t.nodes.get('Material Output').inputs['Volume'])
rock=bpy.data.materials.new('grit');rock.diffuse_color=(.107,.058,.026,1)
for sign in (-1,1):
 for j in range(7):
  r=.45+j*.286
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=r,location=(sign*(1+j*.23)-.5,1.63+j*.77,.2+r*.37));bpy.context.object.data.materials.append(cloud)
 for j in range(49):
  d=u(.05,4);a=sign*(.95+u(.1,.62)*d)
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=u(.009,.048),location=(a-.52,1.26+d,u(.03,.68)*math.sqrt(d)))
  o=bpy.context.object;o.scale=(.9,1.51,.62);o.data.materials.append(rock)
cam=s.camera;cam.data.type='PERSP';cam.data.lens=40
target=Vector((.03,.52,.89));cam.location=target+Vector((-6.05,-6.35,5.25));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
for l in s.objects:
 if l.type=='LIGHT':l.data.energy=5;l.rotation_euler=(.52,.58,-.6)
s.render.resolution_x=int(sys.argv[-1]);s.render.resolution_y=s.render.resolution_x*5//8;s.render.resolution_percentage=100
s.cycles.samples=12 if s.render.resolution_x>800 else 4
s.cycles.use_denoising=True;s.render.filepath='/tmp/stage-cover.png'
bpy.ops.render.render(write_still=True)
