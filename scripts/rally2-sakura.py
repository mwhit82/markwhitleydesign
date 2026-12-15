"""Blender --background --factory-startup --python scripts/rally2-sakura.py"""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("April sky")
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes.get("Background")
sky.inputs[0].default_value = (.73, .8, 1, 1)
sky.inputs[1].default_value = .83
bpy.ops.object.light_add(type="SUN")
sun = bpy.context.object
sun.rotation_euler = Vector((-.65, .21, -.94)).to_track_quat("-Z", "Y").to_euler()
sun.data.energy = 3.8
sun.data.angle = .19
bpy.ops.object.camera_add()
camera = bpy.context.object
scene.camera = camera
camera.data.type = "ORTHO"
camera.data.ortho_scale = 44
look = Vector((28, -28, 36))
rotation = (-look).to_track_quat("-Z", "Y")
camera.rotation_euler = rotation.to_euler()
camera.location = Vector((0, 0, 4)) + look
verts, faces, colors = [], [], []
rng = random.Random(418)
r = rng.uniform
tau = math.tau


def branch(a, b, start, end):
    index = len(verts)
    q = (b - a).to_track_quat("Z", "Y")
    for point, width in [(a, start), (b, end)]:
        for i in range(7):
            t = tau * i / 7
            verts.append(point + q @ Vector((math.cos(t)*width, math.sin(t)*width, 0)))
    for i in range(7):
        x, y = index + i, index + (i + 1) % 7
        faces.append((x, y, y+7, x+7))
        colors.append(i % 2)


def flowers(point, size):
    # Small cupped sprays, with pale open flowers above denser rose buds.
    for _ in range(85):
        a, z = r(0, tau), r(-1, 1)
        reach = size * math.sqrt(1-z*z) * r(.18, 1)
        p = point + Vector((math.cos(a)*reach, math.sin(a)*reach, z*size*.65))
        q = Vector((r(-1, 1), r(-1, 1), r(.1, 1))).to_track_quat("Z", "Y")
        radius = r(.058, .158)
        index = len(verts)
        verts.append(p)
        color = rng.choice([2, 3, 3, 4, 5] if z < 0 else [3, 4, 4, 5, 6])
        for j in range(5):
            t = j*tau/5
            verts.append(p + q @ Vector((radius*math.cos(t), radius*math.sin(t), r(.01,.08))))
            faces.append((index, index+j+1, index+(j+1)%5+1))
            colors.append(color)


for tile in range(16):
    root = rotation @ Vector(((tile % 4 - 1.5)*11, (tile // 4 - 1.5)*11, 0))
    fork = root + Vector((r(-.32,.32), r(-.32,.32), r(1.25,2)))
    branch(root, fork, .27, .18)
    spread = r(.87,1.09)
    for arm in range(10):
        t = arm * 2.4 + tile
        direction = Vector((math.cos(t), math.sin(t), 0))
        up = Vector((0,0,1))
        elbow = fork + direction*r(.42,1.04) + up*r(.74,1.55)
        end = elbow + direction*spread*(1.83-arm*.159) + up*(.75+arm*.24)
        branch(fork, elbow, .135, .087)
        branch(elbow, end, .092, .052)
        for twig in range(7):
            t = twig*2.4 + arm
            tip = end + Vector((math.cos(t)*r(.4,1), math.sin(t)*r(.4,1), r(.08,1.04)))
            branch(end, tip, .039, .012)
            flowers(tip, r(.61,.95))

mesh = bpy.data.meshes.new("Yamazakura")
mesh.from_pydata(verts, [], faces)
for rgb in [(.063,.032,.028), (.14,.08,.064), (.59,.08,.19), (.86,.18,.34),
            (1,.36,.54), (1,.59,.7), (1,.8,.84)]:
    mat = bpy.data.materials.new("Sakura")
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*rgb, 1)
    mesh.materials.append(mat)
mesh.polygons.foreach_set("material_index", colors)
scene.collection.objects.link(bpy.data.objects.new("Sakura grove", mesh))
scene.render.engine = "CYCLES"
scene.cycles.samples = 6
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 93
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = .35
scene.render.filepath = str(Path.cwd() / "public/rally-v2/sakura.webp")
bpy.ops.render.render(write_still=True)
