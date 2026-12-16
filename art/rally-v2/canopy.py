"""Bake view-specific high-poly crowns for the orthographic racing camera."""
import bpy
import math, random
import numpy as np
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
keys=['beech','maple','frost','fir']
with bpy.data.libraries.load(str(Path.cwd()/'art/rally-v2/spring.blend')) as (src,dst):
    dst.objects=[key+'_film' for key in keys]
scene.world=bpy.data.worlds.new('Daylight')
scene.world.use_nodes=True
sky=scene.world.node_tree.nodes.get("Background")
sky.inputs[0].default_value=(.69,.81,1,1)
sky.inputs[1].default_value=.95
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object
sun.rotation_euler=Vector((-.65,.21,-.94)).to_track_quat('-Z','Y').to_euler()
sun.data.angle=.12;sun.data.energy=3.6;sun.data.color=(1,.86,.72)
bpy.ops.object.camera_add()
cam=bpy.context.object;scene.camera=cam
cam.data.type='ORTHO';cam.data.ortho_scale=11
centre=Vector((0,0,4))
cam.location=centre+Vector((28,-28,36))
cam.rotation_euler=(centre-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
scene.render.resolution_percentage=100;scene.render.resolution_x=scene.render.resolution_y=256
scene.render.film_transparent=True;scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.45
for key,obj in zip(keys,dst.objects):
    scene.collection.objects.link(obj)
    obj.hide_render=False
    # Sculpt a different taper, crown lean, height and branch spread per tile.
    vertices=obj.data.vertices
    source=np.empty(len(vertices)*3,dtype=np.float32)
    vertices.foreach_get('co',source)
    x,y,z=source.reshape((-1,3)).T
    r=random.Random(321+keys.index(key))
    for i in range(16):
        phase=r.random()*math.tau
        radial=1+np.sin(z*1.62+phase)*.12+np.cos(np.arctan2(y,x)*3+phase)*.095
        h=np.maximum(z/8,0)
        variant=np.column_stack((
            x*radial*r.uniform(.74,1.14)+h*h*r.uniform(-.78,.78),
            y*radial*r.uniform(.8,1.12)+h*h*r.uniform(-.72,.72),
            z*r.uniform(.83,1.05)+h*.25*np.cos(x*2+phase)))
        vertices.foreach_set('co',variant.astype(np.float32).ravel())
        obj.data.update()
        obj.rotation_euler.z=i*2.399963
        scene.render.filepath='/private/tmp/rally-canopy-'+key+str(i)+'.png'
        bpy.ops.render.render(write_still=True)
    obj.hide_render=True
