"""Run in Blender 5 with --background --factory-startup --python scripts/rally2-cars.py.
Run from the repository root after npm ci (the liveries use Node and sharp).
One GLB per selection. Garage-only geometry is batched separately for race culling.
"""

import math
import subprocess
import sys
import tempfile
from collections import defaultdict
from math import cos, pi, sin, sqrt
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
import itertools

out = Path.cwd() / "public/rally-v2/cars"
out.mkdir(parents=True, exist_ok=True)
# length, half width, axle spacing, belt, roof, windscreen, roof front/back, rear screen, base, flank colours
spec = [
    (
        4.56,
        1.01,
        2.66,
        1.07,
        1.61,
        -1.00,
        -0.32,
        0.85,
        1.55,
        "103ec7",
        "c1fc00",
        "042378",
    ),
    (
        4.27,
        1.04,
        2.55,
        1.06,
        1.65,
        -1.02,
        -0.35,
        0.82,
        1.67,
        "f5f5ec",
        "0053ac",
        "29a9dd",
    ),
    (
        4.55,
        1.02,
        2.64,
        1.01,
        1.48,
        -1.06,
        -0.27,
        0.66,
        1.84,
        "f6f5ee",
        "058051",
        "e71c28",
    ),
    (
        4.10,
        1.02,
        2.54,
        1.12,
        1.70,
        -0.93,
        -0.44,
        1.26,
        1.76,
        "fff8ed",
        "0c3276",
        "e71d3b",
    ),
    (
        4.78,
        1.01,
        2.82,
        1.09,
        1.64,
        -1.02,
        -0.39,
        0.9,
        1.63,
        "edf4fa",
        "173c92",
        "4b9ce1",
    ),
    (
        4.08,
        0.96,
        2.51,
        1.07,
        1.68,
        -0.95,
        -0.39,
        1.19,
        1.8,
        "db1828",
        "151822",
        "e9e2cc",
    ),
    (
        3.87,
        0.94,
        2.44,
        1.06,
        1.61,
        -0.94,
        -0.32,
        1.15,
        1.72,
        "f5f3e9",
        "e22e26",
        "195cb7",
    ),
    (
        3.97,
        0.95,
        2.48,
        1.05,
        1.62,
        -0.94,
        -0.31,
        1.05,
        1.66,
        "0c3599",
        "dca83a",
        "f7df74",
    ),
]


def col(h):
    return tuple((int(h[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)


def material(name, h, r=0.36, metal=0.12):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = col(h)
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = col(h)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = r
    return m


def uv(x, y):
    return x / 1536, 1 - y / 1024


def transfer(points, x, y, w, h):
    face(stripe, points, [uv(x, y + h), uv(x + w, y + h), uv(x + w, y), uv(x, y)])


def livery():
    with tempfile.TemporaryDirectory() as folder:
        atlas = Path(folder) / "stage.png"
        subprocess.run(
            [
                "node",
                "scripts/rally2-livery.mjs",
                str(atlas),
                str(i),
                base,
                accent,
                second,
            ],
            check=True,
        )
        img = bpy.data.images.load(str(atlas))
        img.pack()
    m = material("Clay body • livery", "ffffff", 0.245, 0.35)
    n = m.node_tree.nodes.new("ShaderNodeTexImage")
    n.image = img
    m.node_tree.links.new(
        n.outputs[0], m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"]
    )
    return m


def empty(name, parent=None, p=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.parent = parent
    o.location = p
    return o


def face(m, v, uv=None):
    points, faces, coords = batch[(parent, group, m)]
    faces.append(tuple(range(len(points), len(points) + len(v))))
    points.extend(v)
    coords.extend(uv or [(0, 0)] * len(v))


def quad(m, a, b, c, d):
    face(m, [a, b, c, d])


def box(m, p, d, rounding=0, rotation=0):
    # Extruded soft corners, rotation about local X.
    x, y, z = p
    w, l, h = [v * 0.5 for v in d]
    r = min(rounding, w, l)
    loops = []
    for dz in (-h, h):
        ring = []
        for sx, sy, angle in [(1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)]:
            for n in range(3 if r else 1):
                a = math.radians(angle + n * 45)
                dx = sx * (w - r) + cos(a) * r
                dy = sy * (l - r) + sin(a) * r
                ring.append(
                    (
                        x + dx,
                        y + dy * cos(rotation) - dz * sin(rotation),
                        z + dy * sin(rotation) + dz * cos(rotation),
                    )
                )
        loops.append(ring)
    a, b = loops
    face(m, a[::-1])
    face(m, b)
    for j in range(len(a)):
        quad(m, a[j - 1], a[j], b[j], b[j - 1])


def rod(m, a, b, r, n=8):
    a = Vector(a)
    b = Vector(b)
    v = (b - a).normalized()
    u = v.orthogonal().normalized() * r
    w = v.cross(u)
    ring = [u * cos(2 * pi * j / n) + w * sin(2 * pi * j / n) for j in range(n)]
    face(m, [a + d for d in reversed(ring)])
    face(m, [b + d for d in ring])
    for j, d in enumerate(ring):
        quad(m, a + ring[j - 1], a + d, b + d, b + ring[j - 1])


def flush():
    shared = {}
    for (ob, name, m), (verts, faces, uv) in batch.items():
        instance = (name, m) if ob.name.startswith("wheel_") else None
        if instance in shared:
            o = bpy.data.objects.new(name, shared[instance])
            bpy.context.collection.objects.link(o)
            o.parent = ob
            if ob.name.endswith("left"):
                o.scale.x = -1
            continue
        mesh = bpy.data.meshes.new(name)
        if instance:
            shared[instance] = mesh
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(m)
        mesh.update()
        if m == stripe or m.name == 'glazing':
            layer = mesh.uv_layers.new()
            for l in mesh.loops:
                layer.data[l.index].uv = uv[l.vertex_index]
        # Weld panel grids before calculating normals. Keep edges on pressed seams.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.000025)
        bm.normal_update()
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            e.smooth = e.is_manifold and e.calc_face_angle() < 0.86
        bm.to_mesh(mesh)
        bm.free()
        o = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(o)
        o.parent = ob
        if instance and ob.name.endswith("left"):
            o.scale.x = -1
        # Two-sided lamp panels and flush transfers.
        m.use_backface_culling = False


def build(index):
    global parent, group, batch, i, base, accent, second, stripe
    bpy.ops.wm.read_factory_settings(use_empty=True)
    i = index
    L, W, wb, B, H, F, A, C, R, base, accent, second = spec[i]
    E = L / 2
    ax = wb / 2
    W -= 0.082
    H -= 0.093
    B -= 0.046
    A += 0.082
    F -= 0.048
    C += 0.022
    # Small hatches have short decks, upright rear glass and a broader D-pillar.
    if i in (3, 5, 6, 7):
        C = E - [0.44, 0.375, 0.424, 0.512][(3, 5, 6, 7).index(i)]
        R = E - 0.089
    elif i == 1:
        C = 1.139
        R = E - 0.136
    elif i == 2:
        C = 0.772
        R = E - 0.25
    batch = defaultdict(lambda: ([], [], []))
    root = parent = empty("vehicle_" + str(i))
    group = "coachwork"
    paint = material("paint enamel", base, 0.24, 0.35)
    stripe = livery()
    ink = material("trim", "101721", 0.42)
    metal = material("chrome", "d3d8dd", 0.22, 0.79)
    glass = material("glazing", "1b2f46", 0.115, 0.31)
    rubber = material("tyre", "17191b", 0.8)
    red = material("taillamp lens", "de0a13", 0.19)
    light = material("headlamp lens", "fff4d0", 0.15)
    amber = material("indicators", "ff8614")
    white = material("sponsorship", "fffefa")
    blue = material("livery", accent)
    gold = material("alloy", "ffbf38" if i in (0, 7) else "eeeef1", 0.26, 0.45)
    glass.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.68
    glass.surface_render_method = "BLENDED"

    def arch(y):
        return min(abs(y - ax), abs(y + ax))

    def clip(v):
        return max(0, min(v, 1))

    def waist(y):
        return (
            B
            - (0.117 if i != 2 else 0.176) * clip((F - y) / (F + E)) ** 1.75
            + 0.03 * clip(y / E)
        )

    def width(y):
        taper = 0.161 if i in (0, 2, 7) else 0.124
        return (
            W
            - taper * clip((abs(y) - E + 0.34) / 0.34) ** 2
            + 0.068 * clip(1 - (arch(y) / 0.68) ** 2) ** 2
        )

    def ring(y):
        d = arch(y)
        w = width(y)
        b = waist(y)
        bottom = 0.20 if d > 0.435 else 0.365 + sqrt(max(0, 0.435**2 - d * d))
        belt = max(bottom + 0.033, b - 0.124)
        side = [
            (w - 0.065, bottom),
            (w - 0.018, bottom * 0.72 + belt * 0.28),
            (w - 0.002, bottom * 0.29 + belt * 0.71),
            (w, belt),
            (w - 0.006, belt + 0.026),
            (w - 0.022, b - 0.036),
            (w - 0.068, b + 0.01),
        ]
        hood = [
            (w - 0.113, b + 0.027),
            (w - 0.176, b + 0.032),
            (0.69 * w, b + 0.023),
            (0.39 * w, b + 0.047),
            (0, b + 0.055),
        ]
        section = side + hood
        end = clip((abs(y) - E + 0.18) / 0.18)
        # The bonnet skin terminates at a curved shut line above the grille.
        return [
            (
                s * x,
                y
                + math.copysign(end, y)
                * (0.062 - 0.166 * (x / W) ** 2 - 0.063 * (x / W) ** 6),
                z - end * 0.022,
            )
            for s in (-1, 1)
            for x, z in (section if s < 0 else section[-2::-1])
        ]

    ys = sorted(
        set(
            [-E, E, F, R]
            + [j * L / 20 - E for j in range(1, 20)]
            + [s * ax + 0.435 * cos(pi * j / 20) for s in (-1, 1) for j in range(21)]
            + [s * ax + d for s in (-1, 1) for d in (-0.436, 0.436)]
        )
    )
    rings = [ring(y) for y in ys]
    for a, b in itertools.pairwise(rings):
        for j in range(len(a) - 1):
            pts = [a[j], a[j + 1], b[j + 1], b[j]]
            if 6 <= j < 16 and a[0][1] < F:
                face(
                    stripe,
                    pts,
                    [
                        uv(352 + x * 340 / W, 649 + 365 * clip((F - y) / (F + E)))
                        for x, y, z in pts
                    ],
                )
            elif 6 <= j < 16:
                face(paint, pts)
            else:
                face(
                    stripe,
                    pts,
                    [
                        uv(
                            768 + (1 if x > 0 else -1) * y * 754 / E,
                            (320 if x < 0 else 0)
                            + 5
                            + 306 * clip((B + 0.01 - z) / (B - 0.19)),
                        )
                        for x, y, z in pts
                    ],
                )
    for r in [rings[0], rings[-1][::-1]]:
        face(paint, r)
    # Dark dashboard and cabin floor under the reflective glass.
    box(ink, (0, (R + F) * 0.5, B + 0.048), (1.452, R - F - 0.294, 0.046), 0.113)
    box(ink, (0, F + 0.236, B + 0.081), (1.398, 0.286, 0.059), 0.12)
    group = "body"
    box(ink, (0, 0, 0.28), (1.51, L - 0.16, 0.14), 0.08)

    def patch(m, point, n, k):
        for j in range(n):
            for t in range(k):
                quad(
                    m,
                    *[
                        point(x / n, y / k)
                        for x, y in [(j, t), (j + 1, t), (j + 1, t + 1), (j, t + 1)]
                    ],
                )

    def line(m, point, r, n=8):
        # An open swept bead has shared normals and no hidden end caps.
        previous = None
        u = None
        for j in range(n + 1):
            p = Vector(point(j / n))
            tangent = (
                Vector(point(min(1, (j + 1) / n))) - Vector(point(max(0, (j - 1) / n)))
            ).normalized()
            u = (
                tangent.orthogonal().normalized() * r
                if u is None
                else (u - u.dot(tangent) * tangent).normalized() * r
            )
            v = tangent.cross(u)
            ring = [p + u * cos(k * pi / 2) + v * sin(k * pi / 2) for k in range(4)]
            if previous:
                for k in range(4):
                    quad(m, previous[k - 1], previous[k], ring[k], ring[k - 1])
            previous = ring

    # Taper the greenhouse in both axes. Panes and pillars use the same edge curves.
    rw = W - (0.22 if i in (3, 5, 6) else 0.258)

    def roof(x, t):
        return (
            rw * x,
            A + (C - A) * t + 0.07 * x * x * (1 - 2 * t),
            H - 0.064 * x * x - 0.035 * (2 * t - 1) ** 2,
        )

    patch(paint, lambda u, t: roof(2 * u - 1, t), 14, 6)

    def pillar(side, end, t):
        y, k = (F, 0) if end < 0 else (R, 1)
        target = Vector(roof(side, k))
        start = Vector(
            (
                side * min(W - 0.072, width(y - end * 0.098) - 0.048),
                y - end * 0.098,
                waist(y) + 0.006,
            )
        )
        return start.lerp(target, t) + Vector((side * 0.025, end * 0.019, 0.029)) * sin(
            t * pi
        )

    def screen(side, u, t):
        return pillar(side, -1, t).lerp(pillar(side, 1, t), u) + Vector(
            (side * 0.01, 0, 0)
        ) * sin(pi * u)

    for s in (-1, 1):

        def pane(u, t):
            x = 2 * u - 1
            return pillar(-1, s, t).lerp(pillar(1, s, t), u) + Vector(
                (0, s * (0.098 - 0.028 * t), 0.049 + 0.015 * t)
            ) * (1 - x * x)

        if s < 0:
            # Map the curved front glass to a unit square for swept blades.
            # Other panes keep a constant UV outside the sweep.
            for j in range(12):
                for k in range(5):
                    corners = [(j, k), (j+1, k), (j+1, k+1), (j, k+1)]
                    face(glass, [pane(x/12, y/5) for x,y in corners],
                         [(x/12, 1-y/5) for x,y in corners])
        else:
            patch(glass, pane, 12, 5)
        if s > 0:
            # Thin heater wires and high mounted stop strip.
            group = "garage_detail"
            for t in (0.205, 0.345, 0.485, 0.625):
                line(
                    ink,
                    lambda u: pane(0.083 + 0.834 * u, t) + Vector((0, 0.004, 0.004)),
                    0.0018,
                    6,
                )
            group = "taillamp"
            line(
                red,
                lambda u: pane(0.383 + 0.234 * u, 0.804) + Vector((0, 0.012, 0.01)),
                0.013,
                5,
            )
            group = "body"
        for d in (0, 1):
            line(ink, lambda t: pane(t, d), 0.016)
        if s < 0:
            for j in range(10):
                face(
                    stripe,
                    [
                        pane(u, t) + Vector((0, -0.005, 0.009))
                        for u, t in [
                            (j / 10, 0.819),
                            ((j + 1) / 10, 0.819),
                            ((j + 1) / 10, 0.985),
                            (j / 10, 0.985),
                        ]
                    ],
                    [
                        uv(725 + 790 * u, y)
                        for u, y in [
                            (j / 10, 734),
                            ((j + 1) / 10, 734),
                            ((j + 1) / 10, 655),
                            (j / 10, 655),
                        ]
                    ],
                )
        patch(
            glass, lambda u, t: screen(s, 1 - u, t) if s < 0 else screen(s, u, t), 6, 5
        )
        line(paint, lambda t: roof(s, t), 0.027, 6)
        line(ink, lambda t: screen(s, t, 0), 0.019, 6)
        for end in (-1, 1):
            line(paint, lambda t: pillar(s, end, t), 0.041 if end < 0 else 0.055, 5)
        mid = 0.49 if i in (0, 3, 4) else 0.61
        for a, b, m in [
            (0, 0.057, ink),
            (mid - 0.02, mid + 0.022, ink),
            (0.83, 0.87, ink),
            (0.87, 1, paint),
        ]:
            patch(
                m,
                lambda u, t: screen(s, a + (b - a) * u, t) + Vector((s * 0.011, 0, 0)),
                2,
                4,
            )
        # Crew door reveals, dark window frames and roll cage.
        for u in [0.068, mid, 0.84] if i in (0, 3, 4) else [0.068, mid]:
            dist = screen(s, u, 0).y

            def seam(t):
                y = dist + (0.047 if u > 0.6 else -0.011) * t
                z = max(0.245, ring(y)[0][2] + 0.026)
                return (
                    s * (width(y) - 0.012 + 0.015 * sin(pi * t)),
                    y,
                    (1 - t) * waist(y) + t * z,
                )

            line(ink, seam, 0.005, 5)
        for door in [mid, 0.826] if i in (0, 3, 4) else [mid]:
            y = screen(s, door, 0).y - 0.122
            box(
                ink,
                (s * (width(y) + 0.003), y, waist(y) - 0.103),
                (0.021, 0.146, 0.026),
                0.009,
            )
        u1, u2 = (mid + 0.033, 0.806) if s > 0 else (0.806, mid + 0.033)
        transfer(
            [
                screen(s, u, t) + Vector((s * 0.016, 0, 0))
                for u, t in [(u1, 0.182), (u2, 0.182), (u2, 0.613), (u1, 0.613)]
            ],
            1044,
            758,
            222,
            103,
        )
        group = "garage_detail"
        box(ink, (s * 0.36, 0.12, B + 0.137), (0.39, 0.212, 0.386), 0.104, -0.138)
        box(ink, (s * 0.36, 0.13, B + 0.322), (0.23, 0.165, 0.126), 0.079)
        for a in (-0.083, 0.083):
            rod(
                blue, (s * 0.36 + a, -0.019, B), (s * 0.36 + a, -0.027, B + 0.32), 0.017
            )
        rod(metal, (s * 0.65, 0.03, B), (s * 0.56, 0.094, H - 0.135), 0.027)
        rod(metal, (s * 0.56, 0.094, H - 0.135), (-s * 0.66, R - 0.257, B), 0.025)
        rod(
            ink,
            (s * 0.719, F + 0.112, B + 0.066),
            (s * 0.568, A + 0.098, H - 0.132),
            0.021,
        )
        group = "body"

        def mirror(u, t):
            a = 2 * pi * u
            v = pi * (t - 0.5)
            return (
                s * (W + 0.068 + 0.126 * cos(v) * cos(a)),
                F + 0.313 + 0.084 * cos(v) * sin(a),
                B + 0.116 + 0.067 * sin(v),
            )

        patch(ink, mirror, 10, 5)
        rod(
            ink,
            (s * (W - 0.1), F + 0.33, B + 0.09),
            (s * (W + 0.07), F + 0.30, B + 0.115),
            0.028,
        )
        box(metal, (s * (W + 0.076), F + 0.39, B + 0.112), (0.148, 0.009, 0.074), 0.005)
        box(paint, (s * (W - 0.031), 0, 0.225), (0.092, wb - 0.77, 0.088), 0.035)
        for cy in [-ax, ax]:
            box(ink, (s * (W - 0.121), cy + 0.435, 0.238), (0.26, 0.036, 0.356))
            for k in range(20):

                def lip(j, d, inset=0):
                    a = j * pi / 20
                    y = cy + d * cos(a)
                    return (s * (width(y) - 0.056 - inset), y, 0.365 + d * sin(a))

                quad(
                    ink if i in (5, 6, 7) else paint,
                    lip(k, 0.413),
                    lip(k, 0.445, -0.012),
                    lip(k + 1, 0.445, -0.012),
                    lip(k + 1, 0.413),
                )
                quad(
                    ink,
                    lip(k, 0.416),
                    lip(k, 0.416, 0.24),
                    lip(k + 1, 0.416, 0.24),
                    lip(k + 1, 0.416),
                )

    # The bumpers, grille and lamp housings follow the curvature of the nose.
    def radius(x, z, y, r, mat, depth=0.018):
        rod(mat, (x, y, z), (x, y - depth, z), r, 16)

    def bumper(x, z, end=-1, offset=0):
        return (
            x,
            end * (E + 0.105 - 0.175 * (x / W) ** 2 - 0.082 * (x / W) ** 6 + offset),
            z,
        )

    def band(mat, end, profile):
        for (z1, a, r), (z2, b, q) in itertools.pairwise(profile):
            patch(
                mat,
                lambda u, v: bumper(
                    (2 * u - 1) * W * (a + v * (b - a)),
                    z1 + v * (z2 - z1),
                    end,
                    r + v * (q - r),
                ),
                24,
                1,
            )

    def insert(m, pts, end=-1, d=0.006):
        face(m, [bumper(x, z, end, d) for x, z in pts])

    def surround(pts, m, scale, d, end=-1):
        cx = sum(x for x, z in pts) / len(pts)
        cz = sum(z for x, z in pts) / len(pts)
        inner = [(cx + (x - cx) * scale, cz + (z - cz) * scale) for x, z in pts]
        for j in range(len(pts)):
            insert(m, [pts[j - 1], pts[j], inner[j], inner[j - 1]], end, d)
        return inner

    for end in (-1, 1):
        top = waist(E * end) + 0.028
        band(ink, end, [(0.146, 0.94, 0.008), (0.177, 1, 0.019), (0.204, 0.99, 0.016)])
        band(
            paint,
            end,
            [
                (0.184, 0.948, -0.018),
                (0.21, 0.992, 0.015),
                (0.268, 1, 0.023),
                (0.38, 0.994, 0.004),
                (0.5, 0.992, 0.012),
                (0.548, 0.996, 0.018),
                (0.575, 0.987, 0.008),
                (0.589, 0.984, -0.003),
                (0.60, 0.987, 0.003),
                (top - 0.085, 0.969, 0),
                (top - 0.021, 0.942, -0.016),
                (top - 0.006, 0.848, -0.041),
            ],
        )
        band(ink, end, [(0.579, 0.985, 0.002), (0.588, 0.985, 0.002)])
        # Blend the pressed bonnet into the bumper return.
        # Connect the upper bumper edge directly to the exported hood vertices.
        topRing = (rings[-1] if end > 0 else rings[0])[4:19]
        for a, b in itertools.pairwise(topRing):

            def shoulder(pt):
                return bumper(pt[0], top - 0.021, end, -0.014)

            quad(paint, a, b, shoulder(b), shoulder(a))
        for side in (-1, 1):
            # Sweep the curved bumper corners back to the wheel arch.
            def returnPanel(u, v):
                x = W * (0.982 + 0.014 * sin(v * pi) - 0.029 * v**5)
                z = 0.196 + v * (top - 0.247)
                p = Vector(bumper(side * x, z, end))
                q = Vector((side * W, end * (E - 0.366), z))
                return p.lerp(q, u) + Vector((side * 0.012, end * 0.014, 0)) * sin(
                    pi * u
                )

            patch(paint, returnPanel, 5, 6)
            line(ink, lambda u: returnPanel(u, 0.48), 0.004, 4)
        # Broad intakes subdivided across the curved bumper.
        for j in range(12):
            u, v = j / 6 - 1, (j + 1) / 6 - 1
            if end < 0:
                insert(
                    ink,
                    [
                        (u * 0.49, 0.249),
                        (v * 0.49, 0.249),
                        (v * 0.551, 0.502),
                        (u * 0.551, 0.502),
                    ],
                    end,
                    0.031,
                )
            else:
                insert(
                    ink,
                    [
                        (u * 0.64, 0.197),
                        (v * 0.64, 0.197),
                        (v * 0.56, 0.316),
                        (u * 0.56, 0.316),
                    ],
                    end,
                    0.038,
                )
    if i in (3, 5):
        for j in range(14):
            a, b = (j / 7 - 1) * 0.815, ((j + 1) / 7 - 1) * 0.815
            insert(ink, [(a, 0.642), (b, 0.642), (b, 0.891), (a, 0.891)], -1, 0.018)
    else:
        grille = [
            (-0.17, 0.64),
            (0.17, 0.64),
            (0.196, 0.691),
            (0.216, 0.835),
            (0.155, 0.86),
            (-0.155, 0.86),
            (-0.216, 0.835),
            (-0.196, 0.691),
        ]
        if i != 0:
            grille = [(-0.347, 0.661), (0.347, 0.661), (0.41, 0.798), (-0.41, 0.798)]
        insert(ink, surround(grille, paint, 0.9, 0.022), -1, 0.026)
    radius(0, 0.761, -E - 0.131, 0.052, metal)
    radius(0, 0.761, -E - 0.148, 0.043, paint if i == 0 else ink)
    if i == 0:
        for x in (-0.018, 0, 0.018):
            radius(x, 0.761, -E - 0.168, 0.005, metal, 0.003)
    elif i == 3:
        for x in (-0.168, 0.168):
            box(metal, (x, -E - 0.134, 0.772), (0.014, 0.019, 0.211))
        for x in [-0.11, -0.071, -0.033, 0.033, 0.071, 0.11]:
            box(ink, (x, -E - 0.142, 0.777), (0.019, 0.015, 0.203))
    elif i in (5, 6):
        line(
            red if i == 5 else ink,
            lambda u: bumper((u - 0.5) * 1.54, 0.622, -1, 0.039),
            0.013,
            10,
        )

    for s in (-1, 1):
        group = "body"
        if i == 0:
            insert(
                ink,
                [
                    (s * x, z)
                    for x, z in [
                        (0.202, 0.682),
                        (0.423, 0.685),
                        (0.471, 0.831),
                        (0.232, 0.831),
                    ]
                ],
                -1,
                0.029,
            )
        port = [
            (s * x, z)
            for x, z in [
                (0.562, 0.273),
                (0.804, 0.281),
                (0.843, 0.332),
                (0.842, 0.465),
                (0.779, 0.485),
                (0.624, 0.453),
            ]
        ]
        insert(ink, surround(port, paint, 0.89, 0.033), -1, 0.035)
        if i not in (3, 5):
            lamp = [
                (0.437, 0.662),
                (0.714, 0.672),
                (0.808, 0.716),
                (0.847, 0.869),
                (0.795, 0.865),
                (0.486, 0.829),
            ]
            if i == 1:
                lamp = [(0.392, 0.689), (0.794, 0.692), (0.822, 0.833), (0.415, 0.838)]
            if i == 4:
                lamp = [(0.376, 0.681), (0.785, 0.703), (0.817, 0.841), (0.398, 0.797)]
            if i == 6:
                lamp = [(0.407, 0.667), (0.8, 0.67), (0.811, 0.863), (0.419, 0.833)]
            if i == 7:
                lamp = [
                    (0.392, 0.652),
                    (0.77, 0.671),
                    (0.84, 0.802),
                    (0.789, 0.845),
                    (0.411, 0.796),
                ]
            if i == 2:
                lamp = [(0.42, 0.673), (0.748, 0.68), (0.801, 0.751), (0.442, 0.747)]
            lamp = [(s * x, z) for x, z in lamp]
            insert(metal, surround(lamp, ink, 0.865, 0.036), -1, 0.038)
        if i in (1, 4, 6, 7):
            group = "headlamp"
            insert(
                light,
                [
                    (s * 0.441, 0.707),
                    (s * 0.739, 0.724),
                    (s * 0.742, 0.793),
                    (s * 0.45, 0.786),
                ],
                -1,
                0.057,
            )
            group = "garage_detail"
            for j in range(11):
                x = 0.47 + j * 0.024
                insert(
                    metal,
                    [
                        (s * x, 0.704),
                        (s * (x + 0.006), 0.704),
                        (s * (x + 0.006), 0.816),
                        (s * x, 0.816),
                    ],
                    -1,
                    0.061,
                )
        for k, x in enumerate(
            (0.528, 0.728) if i in (3, 5) else (0.561, 0.709) if i in (0, 2) else []
        ):
            z = 0.766 + 0.009 * k
            if i == 2:
                z = 0.706
            y = bumper(x, z, -1, 0.024 if i in (0, 2) else 0.04)[1]
            r = 0.099 if i in (3, 5) else 0.03 if i == 2 else 0.057 + 0.012 * k
            group = "body"
            radius(s * x, z, y, r, ink, 0.021)
            radius(s * x, z, y - 0.015, r * 0.87, metal, 0.012)
            radius(s * x, z, y - 0.027, r * 0.68, ink, 0.006)
            group = "headlamp"
            radius(s * x, z, y - 0.033, r * 0.47, light, 0.006)
        group = "body"
        insert(
            amber,
            [
                (s * 0.785, 0.735),
                (s * 0.823, 0.759),
                (s * 0.837, 0.846),
                (s * 0.799, 0.832),
            ],
            -1,
            0.045,
        )
        group = "body"
        tail = [
            (s * x, z)
            for x, z in [
                (0.398, 0.708),
                (0.787, 0.712),
                (0.876, 0.788),
                (0.85, 0.924),
                (0.421, 0.919),
            ]
        ]
        if i in (3, 5, 6, 7):
            tail = [
                (s * x, z)
                for x, z in [
                    (0.558, 0.653),
                    (0.818, 0.669),
                    (0.845, 0.946),
                    (0.609, 0.946),
                ]
            ]
        inner = surround(tail, ink, 0.929, 0.023, 1)
        group = "taillamp"
        insert(red, inner, 1, 0.026)
        group = "reverse_lamp"
        x = 0.633 if i in (3, 5, 6, 7) else 0.443
        insert(
            white,
            [
                (s * x, 0.742),
                (s * (x + 0.114), 0.744),
                (s * (x + 0.114), 0.787),
                (s * x, 0.787),
            ],
            1,
            0.042,
        )
        group = "garage_detail"
        for z in [0.72, 0.815, 0.878]:
            line(ink, lambda u: bumper(s * (x + 0.186 * u), z, 1, 0.04), 0.005, 3)
        if i == 0:
            for z in [0.35, 0.405]:
                line(
                    ink,
                    lambda u: bumper(s * (0.594 + 0.224 * u), z, -1, 0.044),
                    0.017,
                    4,
                )
        # Bonnet catches and polished pins.
        y = F - 0.772
        rod(
            ink,
            (s * 0.591, y, waist(y) + 0.019),
            (s * 0.591, y, waist(y) + 0.037),
            0.026,
            10,
        )
        rod(
            metal,
            (s * 0.597, y - 0.024, waist(y) + 0.04),
            (s * 0.579, y + 0.024, waist(y) + 0.04),
            0.008,
            6,
        )
        group = "body"
        if i == 2:
            box(
                paint, (s * 0.593, -E + 0.18, 0.904), (0.37, 0.276, 0.028), 0.055, 0.176
            )
        if i in (0, 1, 2, 3):
            for j in range(4):
                y = F - 0.55 + j * 0.078
                box(
                    ink,
                    (s * 0.487, y, waist(y) + 0.046),
                    (0.168, 0.045, 0.013),
                    0.021,
                    0.09,
                )
    group = "body"
    transfer(
        [
            (-0.235, -E - 0.151, 0.205),
            (0.235, -E - 0.151, 0.205),
            (0.235, -E - 0.151, 0.311),
            (-0.235, -E - 0.151, 0.311),
        ],
        726,
        759,
        280,
        65,
    )
    for side in (-1, 1):
        transfer(
            [
                bumper(side * 0.671 + x, z, -1, 0.043)
                for x, z in [
                    (-0.118, 0.517),
                    (0.118, 0.517),
                    (0.118, 0.574),
                    (-0.118, 0.574),
                ]
            ],
            1295,
            770,
            212,
            46,
        )
    box(red, (0.42, -E - 0.122, 0.227), (0.091, 0.049, 0.036))
    box(ink, (0, E + 0.117, 0.737), (0.531, 0.024, 0.132), 0.01)
    transfer(
        [
            (0.239, E + 0.132, 0.684),
            (-0.239, E + 0.132, 0.684),
            (-0.239, E + 0.132, 0.791),
            (0.239, E + 0.132, 0.791),
        ],
        726,
        759,
        280,
        65,
    )
    transfer(
        [
            (0.32, E + 0.129, 0.89),
            (-0.32, E + 0.129, 0.89),
            (-0.32, E + 0.129, 0.976),
            (0.32, E + 0.129, 0.976),
        ],
        728,
        890,
        789,
        112,
    )

    def scoop(z, y, w, l, h):
        def p(u, v):
            x = u * 2 - 1
            return (
                x * w * (1 - 0.28 * v),
                y + v * l,
                z + v * 0.027 + (1 - v * v) * h * (1 - 0.47 * x**6),
            )

        patch(paint, p, 10, 4)
        for t in (0, 1):
            patch(
                paint,
                lambda u, v: (
                    p(t, v)[0],
                    y + v * l,
                    z * (1 - u) + p(t, v)[2] * u - 0.012,
                ),
                1,
                4,
            )
        patch(
            ink,
            lambda u, v: (
                (u * 2 - 1) * w * 0.955,
                y + 0.004,
                z + v * h * (0.86 - 0.46 * (u * 2 - 1) ** 6),
            ),
            10,
            1,
        )

    if i in (0, 1, 2, 3):
        scoop(waist(F - 0.586) + 0.047, F - 0.586, 0.297, 0.383, 0.095)
        scoop(H - 0.023, A + 0.126, 0.216, 0.355, 0.062)
    if i < 5:
        wings = (
            [1.345]
            if i == 0
            else [1.194, 1.674]
            if i == 1
            else [1.184]
            if i == 2
            else [1.606]
            if i == 3
            else [1.245]
        )
        for h in wings:
            wy = E - 0.193 if i != 3 else R - 0.19

            # Cambered wing with a dark trailing lip.
            def foil(u, v):
                x = (2 * u - 1) * 0.846
                return (
                    x,
                    wy + (v - 0.5) * 0.268,
                    h + 0.017 * x * x + 0.025 * sin(pi * v) - 0.03 * v,
                )

            patch(paint, foil, 10, 5)
            line(ink, lambda t: foil(t, 1), 0.012)
            line(paint, lambda t: foil(t, 0), 0.017)
            if i == 0:
                line(paint, lambda t: (1.68 * (t - 0.5), wy + 0.125, B + 0.076), 0.032)
            for side in (-1, 1):
                for a in [0.828, 0.32] if i == 0 else [0.791]:
                    x = side * a
                    pts = [
                        (x, wy - 0.181, B),
                        (x, wy + 0.117, B),
                        (x, wy + 0.135, h - 0.014),
                        (x, wy - 0.128, h + 0.021),
                    ]
                    face(paint if a > 0.5 else ink, pts)
                    for j in range(4):
                        rod(paint if a > 0.5 else ink, pts[j - 1], pts[j], 0.015, 6)
            if i == 1:
                rod(paint, (0, wy - 0.239, B), (0, wy, h), 0.034)
    else:
        box(ink, (0, C, H - 0.033), (rw * 2, 0.16, 0.042), 0.02, -0.14)
    group = "garage_detail"
    rod(ink, (0, C - 0.21, H), (0, C + 0.031, H + 0.4), 0.007)
    rod(metal, (0.58, E - 0.2, 0.253), (0.58, E + 0.114, 0.253), 0.058, 14)
    rod(ink, (0.58, E + 0.114, 0.253), (0.58, E + 0.119, 0.253), 0.047, 14)
    for j in range(9):
        z = 0.266 + j * 0.028
        line(metal, lambda u: bumper((u * 2 - 1) * 0.466, z, -1, 0.035), 0.0035, 5)
    for j in range(19):
        x = (j - 9) * 0.05
        line(ink, lambda u: bumper(x, 0.256 + u * 0.24, -1, 0.04), 0.006, 2)
    for s in (-1, 1):
        for n, y in [("front", -ax), ("rear", ax)]:
            parent = empty(
                "wheel_" + n + "_" + ("left" if s < 0 else "right"),
                root,
                (s * (W - 0.091), y, 0.368),
            )
            group = "wheel"

            def radial(d, r, a):
                return (d, r * cos(a), r * sin(a))

            def lathe(m, profile, count=40):
                for (d, r), (e, t) in itertools.pairwise(profile):
                    for j in range(count):
                        a, b = 2 * pi * j / count, 2 * pi * (j + 1) / count
                        quad(
                            m,
                            radial(d, r, a),
                            radial(d, r, b),
                            radial(e, t, b),
                            radial(e, t, a),
                        )

            lathe(
                rubber,
                [
                    (-0.113, 0.237),
                    (-0.121, 0.306),
                    (-0.116, 0.339),
                    (-0.092, 0.362),
                    (-0.073, 0.368),
                    (0.085, 0.368),
                    (0.112, 0.351),
                    (0.122, 0.326),
                    (0.123, 0.297),
                    (0.117, 0.264),
                    (0.109, 0.249),
                ],
            )
            # Cast lip, dark barrel and brake surface. Only the alloy insert is replaced at race scale.
            lathe(
                gold,
                [
                    (0.113, 0.261),
                    (0.124, 0.258),
                    (0.125, 0.245),
                    (0.118, 0.235),
                    (0.086, 0.235),
                ],
                32,
            )
            rod(ink, (-0.115, 0, 0), (0.075, 0, 0), 0.242, 32)
            # Two unequal tyre markings make the direction of rotation readable.
            for offset, length in [(0, 6), (pi + 0.29, 3)]:
                for k in range(length):
                    a = offset + k * 0.096
                    b = a + 0.076
                    quad(
                        white,
                        radial(0.124, 0.291, a),
                        radial(0.124, 0.318, a),
                        radial(0.124, 0.318, b),
                        radial(0.124, 0.291, b),
                    )
            group = "wheel_insert"
            count = [10, 5, 6, 8, 7, 8, 6, 8][i]
            for j in range(count):
                a = 2 * pi * j / count
                for sign in (-1, 1) if i in (1, 3, 6) else [0]:

                    def spoke(d, r, k):
                        width = 0.013 if sign or i == 0 else 0.024
                        return radial(
                            d, r, a + sign * r * 0.53 + k * width / r + 0.04 * r
                        )

                    rings = [
                        [
                            spoke(d, r, k)
                            for k, d in [
                                (-1, x - 0.028),
                                (1, x - 0.028),
                                (1, x),
                                (-1, x),
                            ]
                        ]
                        for r, x in [
                            (0.049, 0.123),
                            (0.099, 0.141),
                            (0.205, 0.129),
                            (0.242, 0.117),
                        ]
                    ]
                    for left, right in itertools.pairwise(rings):
                        for k in range(4):
                            quad(gold, left[k - 1], left[k], right[k], right[k - 1])
            rod(gold, (0.084, 0, 0), (0.128, 0, 0), 0.068, 16)
            group = "garage_detail"
            rod(metal, (0.077, 0, 0), (0.081, 0, 0), 0.178, 24)
            rod(ink, (0.129, 0, 0), (0.133, 0, 0), 0.027, 12)
            for j in range(5):
                a = 2 * pi * j / 5
                rod(ink, radial(0.127, 0.048, a), radial(0.135, 0.048, a), 0.011, 6)
            for j in range(36):
                a = 2 * pi * j / 36
                for sign in (-1, 1):
                    quad(
                        ink,
                        radial(0.002 * sign, 0.369, a),
                        radial(0.102 * sign, 0.362, a + 0.044),
                        radial(0.102 * sign, 0.362, a + 0.083),
                        radial(0.002 * sign, 0.369, a + 0.048),
                    )
    flush()
    bpy.ops.export_scene.gltf(
        filepath=str(out / f"{i}.glb"),
        export_format="GLB",
        export_cameras=False,
        export_lights=False,
        export_yup=True,
    )


for index in (
    map(int, sys.argv[sys.argv.index("--") + 1 :]) if "--" in sys.argv else range(8)
):
    build(index)
