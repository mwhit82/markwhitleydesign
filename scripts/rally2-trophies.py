"""Blender --background --factory-startup --python scripts/rally2-trophies.py -- /tmp/cups [preview|tour|turn]"""

import bpy, sys, os
from mathutils import Vector
from math import pi, sin, cos

args = sys.argv[sys.argv.index("--") + 1 :]
out = args[0]
os.makedirs(out, exist_ok=True)
s = bpy.context.scene
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
s.render.engine = "CYCLES"
s.cycles.samples = 24
s.cycles.max_bounces = 4
s.cycles.use_denoising = True
s.render.film_transparent = True
s.render.resolution_x = s.render.resolution_y = 256
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGBA"
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.world.use_nodes = True
s.world.node_tree.nodes.get("Background").inputs[0].default_value = (
    0.12,
    0.14,
    0.19,
    1,
)
bpy.ops.object.empty_add()
root = bpy.context.object


def mat(name, rgb, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    node = m.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = (*rgb, 1)
    node.inputs["Metallic"].default_value = metal
    node.inputs["Roughness"].default_value = rough
    return m


alloy = mat("Spun alloy", (1, 0.54, 0.08), 0.94, 0.19)
onyx = mat("Obsidian", (0.018, 0.015, 0.03), 0.57, 0.22)
enamel = mat("Iris enamel", (0.14, 0.018, 0.48), 0.36, 0.18)


def attach(o, m):
    o.data.materials.append(m)
    o.parent = root
    return o


def lathe(profile, m):
    n = 96
    verts = [
        (r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), z)
        for r, z in profile
        for i in range(n)
    ]
    faces = [
        (k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + i + n)
        for k in range(0, len(verts) - n, n)
        for i in range(n)
    ]
    mesh = bpy.data.meshes.new("Spun")
    mesh.from_pydata(verts, [], faces)
    for f in mesh.polygons:
        f.use_smooth = True
    o = bpy.data.objects.new("Cup", mesh)
    s.collection.objects.link(o)
    return attach(o, m)


def ring(z, r, d, m):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=r,
        minor_radius=d,
        major_segments=96,
        minor_segments=10,
        location=(0, 0, z),
    )
    attach(bpy.context.object, m)
    bpy.ops.object.shade_smooth()


def wire(points, d, m):
    curve = bpy.data.curves.new("Ribbon", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 14
    curve.bevel_depth = d
    curve.bevel_resolution = 4
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for p, co in zip(spline.bezier_points, points):
        p.co = co
        p.handle_left_type = p.handle_right_type = "AUTO"
    ob = bpy.data.objects.new("Handle", curve)
    s.collection.objects.link(ob)
    attach(ob, m)


lathe(
    [
        (0, 0),
        (0.73, 0),
        (0.77, 0.04),
        (0.77, 0.105),
        (0.71, 0.14),
        (0.65, 0.46),
        (0.62, 0.49),
        (0, 0.49),
    ],
    onyx,
)
for z, r, d, m in [
    (0.09, 0.77, 0.022, alloy),
    (0.17, 0.71, 0.018, enamel),
    (0.46, 0.65, 0.022, alloy),
    (0.51, 0.54, 0.05, alloy),
]:
    ring(z, r, d, m)
lathe(
    [
        (0, 0.5),
        (0.52, 0.5),
        (0.49, 0.57),
        (0.33, 0.64),
        (0.2, 0.77),
        (0.145, 0.95),
        (0.15, 1.08),
        (0.21, 1.22),
        (0.31, 1.29),
        (0.31, 1.36),
        (0, 1.36),
    ],
    alloy,
)
ring(1.26, 0.265, 0.044, onyx)
lathe(
    [
        (0, 1.31),
        (0.29, 1.31),
        (0.49, 1.38),
        (0.63, 1.5),
        (0.72, 1.68),
        (0.78, 1.92),
        (0.81, 2.25),
        (0.88, 2.59),
        (0.98, 2.83),
        (1.03, 2.9),
        (1.03, 2.94),
        (0.99, 2.94),
        (0.91, 2.82),
        (0.81, 2.57),
        (0.74, 2.23),
        (0.68, 1.86),
        (0.53, 1.57),
        (0, 1.45),
    ],
    alloy,
)
ring(2.94, 1.02, 0.043, alloy)
ring(2.82, 0.976, 0.016, onyx)
ring(2.78, 0.96, 0.012, alloy)
for side in [-1, 1]:
    wire(
        [
            (side * 0.89, 0, 2.59),
            (side * 1.46, 0, 2.78),
            (side * 1.42, 0, 2.37),
            (side * 1.15, 0, 1.98),
            (side * 0.66, 0, 1.66),
        ],
        0.072,
        alloy,
    )
    wire(
        [
            (side * 0.87, 0, 2.52),
            (side * 1.31, 0, 2.63),
            (side * 1.12, 0, 2.06),
            (side * 0.7, 0, 1.78),
        ],
        0.027,
        alloy,
    )
for i in range(36):
    a = i * 2 * pi / 36
    wire(
        [
            (r * cos(a + twist), r * sin(a + twist), z)
            for r, z, twist in [
                (0.31, 1.324, 0),
                (0.61, 1.49, 0.13),
                (0.758, 1.82, 0.22),
            ]
        ],
        0.014,
        alloy,
    )
for r, depth, y, m in [
    (0.451, 0.1, -0.808, alloy),
    (0.41, 0.05, -0.869, onyx),
    (0.367, 0.018, -0.902, enamel),
    (0.35, 0.02, -0.913, onyx),
]:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=80,
        radius=r,
        depth=depth,
        location=(0, y, 2.235),
        rotation=(pi / 2, 0, 0),
    )
    attach(bpy.context.object, m)
    bevel = bpy.context.object.modifiers.new("Chamfer", "BEVEL")
    bevel.width = 0.012
    bevel.segments = 3
bpy.ops.object.text_add(location=(0, -0.93, 2.227), rotation=(pi / 2, 0, 0))
label = attach(bpy.context.object, alloy).data
label.align_x = label.align_y = "CENTER"
label.size = 0.68
label.shear = 0.22
label.offset = 0.018
label.extrude = 0.012
label.bevel_depth = 0.007
for x in [-0.2, 0, 0.2]:
    wire([(x - 0.05, -0.707, 0.215), (x + 0.054, -0.67, 0.393)], 0.043, alloy)


def aim(o):
    o.rotation_euler = (
        (Vector((0, 0, 1.48)) - o.location).to_track_quat("-Z", "Y").to_euler()
    )


bpy.ops.object.camera_add(location=(0, -9, 3.4))
s.camera = bpy.context.object
s.camera.data.type = "ORTHO"
s.camera.data.ortho_scale = 3.74
aim(s.camera)
for x, y, z, w, h, p, color in [
    (-4, -3, 4, 1.5, 6, 580, (1, 0.93, 0.8)),
    (3, -2, 2, 0.56, 6, 325, (0.83, 0.9, 1)),
    (1, 1, 6, 4, 2, 700, (1, 1, 1)),
    (-2, 3, 3, 1, 4, 650, (0.65, 0.57, 1)),
    (0, -4, 1, 1, 2, 65, (1, 1, 1)),
]:
    bpy.ops.object.light_add(type="AREA", location=(x, y, z))
    l = bpy.context.object
    aim(l)
    l.data.shape = "RECTANGLE"
    l.data.size = w
    l.data.size_y = h
    l.data.energy = p
    l.data.color = color
# A ringed enamel globe and seven gold meridians for the world tour.
if "tour" in args:
    s.render.resolution_x = s.render.resolution_y = 512
    s.cycles.samples = 48
    s.camera.location.z += 0.42
    s.camera.data.ortho_scale = 4.36
    label.body = "PR"
    label.size = 0.38
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=0.70, location=(0, 0, 3.19))
    attach(bpy.context.object, enamel)
    bpy.ops.object.shade_smooth()
    for j in range(7):
        ring(3.19, 0.702, 0.014, alloy)
        bpy.context.object.rotation_euler = (pi/2, 0, j*pi/7)
    for z in [0, 0.26, 0.48, 0.63]:
        ring(3.19+z, (0.702**2-z**2)**0.5, 0.014, alloy)
    ring(3.19, 0.90, 0.038, alloy)
    bpy.context.object.rotation_euler = (0.33, -0.44, 0)
    root.rotation_euler.z = -0.16
    s.render.filepath = os.path.join(out, "championship.png")
    bpy.ops.render.render(write_still=True)
    sys.exit(0)

for rank, (name, color) in enumerate(
    [
        ("gold", (1, 0.57, 0.075)),
        ("silver", (0.66, 0.77, 0.93)),
        ("bronze", (0.88, 0.28, 0.09)),
    ]
):
    label.body = str(rank + 1)
    alloy.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (
        *color,
        1,
    )
    if "turn" in args:
        s.cycles.samples = 10
        s.render.resolution_x = s.render.resolution_y = 176
        for i in range(96):
            root.rotation_euler.z = 2 * pi * i / 96 - 0.09
            s.render.filepath = os.path.join(out, f"{name}-turn-{i:02d}.png")
            bpy.ops.render.render(write_still=True)
        continue
    for i in [31] if len(args) > 1 else range(32):
        t = i / 31
        root.rotation_euler.z = (
            -1.38 * (1 - t) ** 3 + 0.17 * sin(2 * pi * t) * (1 - t) - 0.09
        )
        root.rotation_euler.x = 0.085 * (1 - t) ** 2
        s.render.filepath = os.path.join(out, f"{name}-{i:02d}.png")
        bpy.ops.render.render(write_still=True)
