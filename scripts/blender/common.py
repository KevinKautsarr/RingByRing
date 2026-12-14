"""Utilitas bersama untuk script aset Blender Lingkar Waktu.

Koordinat Blender: Z ke atas. Exporter glTF (export_yup) mengubah (x, y, z) -> (x, z, -y),
jadi sisi +Z di Three.js = sisi -Y di Blender.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
Z = Vector((0, 0, 1))

ISLAND_R = 4.0
RIM_Z = -0.3
APEX_Z = -3.0
# Cutaway 90 derajat menghadap kamera (Three +Z = Blender -Y): sudut -135..-45 derajat.
WEDGE = (-135.0, -45.0)


# ---------------------------------------------------------------- argumen & data
def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = os.path.join(ROOT, 'public', 'models')
    flags = set()
    i = 0
    while i < len(argv):
        if argv[i] == '--out':
            out = argv[i + 1]
            i += 2
        else:
            flags.add(argv[i])
            i += 1
    os.makedirs(out, exist_ok=True)
    return out, flags


def load_json(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        return json.load(f)


# ---------------------------------------------------------------- scene & material
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_color):
    h = hex_color.lstrip('#')
    return tuple(_srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def material(name, hex_color, roughness=0.9, emission=None, strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except (AttributeError, TypeError):
        pass
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_rgba(hex_color)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = 0.0
    if emission:
        bsdf.inputs['Emission Color'].default_value = hex_rgba(emission)
        bsdf.inputs['Emission Strength'].default_value = strength
    m.diffuse_color = hex_rgba(hex_color)
    return m


def darken(hex_color, amount):
    h = hex_color.lstrip('#')
    rgb = [int(h[i:i + 2], 16) * (1 - amount) for i in (0, 2, 4)]
    return '#' + ''.join(f'{int(round(c)):02x}' for c in rgb)


# ---------------------------------------------------------------- objek
def make_object(name, bm, mats, parent=None, parent_world=None, world=None):
    """Mesh dari bmesh (koordinat lokal), dengan transformasi dunia `world`."""
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = False
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    world = world if world is not None else Matrix.Identity(4)
    if parent is not None:
        ob.parent = parent
        ob.matrix_basis = parent_world.inverted() @ world
    else:
        ob.matrix_basis = world
    return ob, world


def shade_faces(ob, fn):
    """Warna per-face (abu-abu, dikalikan ke warna material di Three.js) untuk variasi alami.

    `fn(poly, center, normal)` -> kecerahan 0–1. Koordinat lokal mesh.
    """
    me = ob.data
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for poly in me.polygons:
        v = max(0.0, min(1.0, fn(poly, poly.center, poly.normal)))
        for li in poly.loop_indices:
            attr.data[li].color = (v, v, v, 1.0)
    me.color_attributes.active_color = attr
    return attr


def shade_corners(ob, fn):
    """Seperti shade_faces, tetapi per sudut: `fn(co)` -> kecerahan dari posisi vertex."""
    me = ob.data
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for loop in me.loops:
        v = max(0.0, min(1.0, fn(me.vertices[loop.vertex_index].co)))
        attr.data[loop.index].color = (v, v, v, 1.0)
    me.color_attributes.active_color = attr
    return attr


def foliage_shade(rng, under=0.72, spread=0.16):
    """Daun/semak: acak per face, sisi bawah lebih gelap (kesan bayangan di dalam kanopi)."""
    def fn(_poly, _c, n):
        up = 0.5 + 0.5 * n.z  # 0 = menghadap bawah, 1 = menghadap atas
        return (under + (1 - under) * up) * (1 - spread + rng.random() * spread)
    return fn


def faces_of(verts):
    return {f for v in verts for f in v.link_faces}


def set_material(geom_verts, index):
    for f in faces_of(geom_verts):
        f.material_index = index


def add_cone(bm, r1, r2, length, segments, matrix=None, mat_index=0):
    """Kerucut terpotong sepanjang +Z lokal, pangkal di z=0."""
    m = (matrix or Matrix.Identity(4)) @ Matrix.Translation((0, 0, length / 2))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments,
                                radius1=r1, radius2=r2, depth=length, matrix=m)
    set_material(res['verts'], mat_index)
    return res['verts']


def add_ico(bm, center, radius, subdiv=1, scale=(1, 1, 1), jitter=0.0, rng=None, mat_index=0, rotation=None):
    m = Matrix.Translation(center)
    if rotation is not None:
        m = m @ rotation
    m = m @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius, matrix=m)
    verts = res['verts']
    if jitter and rng:
        c = Vector(center)
        for v in verts:
            d = (v.co - c)
            if d.length > 1e-6:
                v.co += d.normalized() * rng.uniform(-jitter, jitter)
    set_material(verts, mat_index)
    return verts


def look_rotation(direction):
    """Matriks rotasi yang memetakan +Z ke `direction`."""
    return Z.rotation_difference(Vector(direction).normalized()).to_matrix().to_4x4()


# ---------------------------------------------------------------- bentuk pulau
def island_noise(x, y):
    r = math.hypot(x, y)
    envelope = 4 * (r / ISLAND_R) * (1 - r / ISLAND_R)  # 0 di pusat dan di tepi
    return 0.035 * envelope * (math.sin(1.7 * x + 0.3) * math.cos(1.3 * y - 0.7) + 0.5 * math.sin(2.9 * y + 1.1))


def top_z(x, y):
    """Ketinggian permukaan atas pulau (Blender z). Pangkal pohon di (0,0,0)."""
    r = min(math.hypot(x, y), ISLAND_R)
    return RIM_Z * (r / ISLAND_R) ** 2 + island_noise(x, y)


def under_z(r):
    """Profil sisi bawah (kerucut batu terbalik): -3 di pusat, -0.3 di tepi."""
    return APEX_Z + (RIM_Z - APEX_Z) * (min(r, ISLAND_R) / ISLAND_R) ** 0.7


def in_wedge(angle_deg):
    a = ((angle_deg + 180) % 360) - 180
    return WEDGE[0] < a < WEDGE[1]


# ---------------------------------------------------------------- ekspor
def export_glb(path, objects):
    for ob in bpy.context.scene.objects:
        ob.select_set(False)
    for ob in objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f'[lingkar] wrote {path}')
