"""Blender --background --factory-startup --python scripts/rally2-spruce.py"""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Forest sky")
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


def spray(p, axis, across, span, tone):
    # Folded needle fans pick up skylight on their ridge. Separate tips
    # break up the silhouette without adding geometry in the game.
    i = len(verts)
    verts.append(p)
    for j in range(8):
        side = j/3.5 - 1
        verts.append(p + span * (axis * r(.58, 1.18) + across * side +
                                 up * (r(-.32, .22) - .3 * abs(side))))
        if j:
            faces.append((i, i+j, i+j+1))
            colors.append(tone)


up = Vector((0, 0, 1))
for tile in range(16):
    root = rotation @ Vector(((tile % 4 - 1.5)*11, (tile // 4 - 1.5)*11, 0))
    height = r(6.9, 8.8)
    trunk = Vector((r(-.072,.072), r(-.072,.072), 1))
    branch(root, root + trunk*height, .15, .025)
    width = r(1.36, 2.46)
    skirt = r(.08, .21) if tile % 3 else r(.29, .39)
    layers = rng.randint(12, 17)
    for layer in range(layers):
        t = layer/layers
        h = height*(skirt+(1-skirt)*t)
        arms = rng.randint(6, 9)
        for arm in range(arms):
            a = (arm+r(-.24,.24))*tau/arms + 2.4*layer
            axis = Vector((math.cos(a), math.sin(a), 0))
            across = Vector((-axis.y, axis.x, 0))
            origin = root + trunk*h
            length = width * (1-.88*t) * r(.61, 1.19)
            tip = origin + axis*length + up*length*(.55*t-r(.12,.38))
            branch(origin, tip, .04, .009)
            for k in range(6):
                f = .16 + .16*k
                p = origin.lerp(tip, f) + up*(f*f-f)*.35
                for sign in [-1,1]:
                    twig = axis*.6 + across*(sign*r(.52,.86)) + up*(.65*t-.22)
                    span = (.16+.28*(1-t))*(1-.32*f)
                    tone = min(6, int(2 + 1.3*t + 1.35*f + r(-.5,1.35)))
                    spray(p, twig, axis, span, max(2,tone))
                    spray(p+twig*span*.56, twig-up*.5, across, span*.67, max(2,tone-1))
    for i in range(18):
        axis = Vector((math.cos(i), math.sin(i), .9))
        spray(root + trunk*(height-.5+i*.03), axis, axis.cross(up), .19, 5)

mesh = bpy.data.meshes.new("Spruce")
mesh.from_pydata(verts, [], faces)
for rgb in [(.059,.032,.022),(.14,.086,.052),(.013,.047,.042),(.023,.091,.071),
            (.045,.164,.105),(.092,.23,.125),(.2,.32,.125)]:
    mat = bpy.data.materials.new("Spruce")
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*rgb, 1)
    mesh.materials.append(mat)
mesh.polygons.foreach_set("material_index", colors)
scene.collection.objects.link(bpy.data.objects.new("Spruce grove", mesh))
scene.render.engine = "CYCLES"
scene.render.threads_mode = "FIXED"
scene.render.threads = 2
scene.cycles.samples = 8
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 85
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = .35
scene.render.filepath = str(Path.cwd() / "public/rally-v2/spruce.webp")
bpy.ops.render.render(write_still=True)
