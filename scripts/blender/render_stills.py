"""Render 10 gambar statis (fallback tanpa WebGL) dari GLB yang sama dengan situs.

Dijalankan oleh scripts/stills.mjs, yang menulis SceneState + kamera tiap bab ke JSON
(LINGKAR_STILLS_JSON) memakai kode JS situs, sehingga pose di gambar = pose di 3D.
Partikel, burung, dan kupu-kupu tidak dirender.

Konversi koordinat: Three (x, y, z) -> Blender (x, -z, y).
"""
import colorsys
import json
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

SNOW = '#F7F9FB'
STORM_CLOUD = '#59606E'
W, H = 1600, 1000
VIEW_SHIFT = -0.14  # sama dengan setViewOffset desktop di stage.js


# ------------------------------------------------------------------ util
def b(v):
    """Three -> Blender."""
    return Vector((v[0], -v[2], v[1]))


def lerp_hex(a, b_, t):
    t = min(1.0, max(0.0, t))
    pa = [int(a.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)]
    pb = [int(b_.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)]
    return '#' + ''.join(f'{round(x + (y - x) * t):02x}' for x, y in zip(pa, pb))


def shift_lightness(hex_color, dl):
    r, g, bb = (int(hex_color.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4))
    h, l, s = colorsys.rgb_to_hls(r, g, bb)
    r, g, bb = colorsys.hls_to_rgb(h, min(1, max(0, l + dl)), s)
    return '#' + ''.join(f'{round(x * 255):02x}' for x in (r, g, bb))


def hash01(i):
    x = math.sin(i * 127.1 + 311.7) * 43758.5453
    return x - math.floor(x)


def back_out(t):
    if t <= 0:
        return 0.0
    if t >= 1:
        return 1.0
    s = 1.70158
    u = t - 1
    return 1 + (s + 1) * u ** 3 + s * u ** 2


def clamp01(v):
    return min(1.0, max(0.0, v))


def island_y(x, z):
    return -0.3 * min(1.0, (x * x + z * z) / 16)


def set_color(mat, hex_color):
    """Warna palet × vertex color (bila importer sudah menyambungkan COLOR_0 ke Base Color)."""
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    if not bsdf:
        return
    inp = bsdf.inputs['Base Color']
    rgba = C.hex_rgba(hex_color)
    if not inp.is_linked:
        inp.default_value = rgba
        return
    mix = nt.nodes.get('LW_Tint')
    if mix is None:
        src = inp.links[0].from_socket
        mix = nt.nodes.new('ShaderNodeMix')
        mix.name = 'LW_Tint'
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(src, mix.inputs[6])
        nt.links.new(mix.outputs[2], inp)
    mix.inputs[7].default_value = rgba


def own_material(ob, name):
    """Salinan material bernama `name` khusus untuk objek ini."""
    for slot in ob.material_slots:
        if slot.material and slot.material.name.split('.')[0] == name:
            m = slot.material.copy()
            slot.link = 'OBJECT'
            slot.material = m
            return m
    return None


def import_glb(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, f'{name}.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(f'{name}_root', None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    return root, {o.name.split('.')[0]: o for o in new}


def hide(ob, hidden=True):
    ob.hide_render = hidden
    for c in ob.children_recursive:
        c.hide_render = hidden


def instance(template, points, y_offset, coll, name):
    for i, p in enumerate(points):
        o = bpy.data.objects.new(f'{name}_{i:03d}', template.data)
        o.location = b((p['x'], island_y(p['x'], p['z']) + y_offset, p['z']))
        o.rotation_euler = (0, 0, p['rotY'])
        o.scale = (p['scale'],) * 3
        coll.objects.link(o)


# ------------------------------------------------------------------ scene
def setup_world(scene):
    world = bpy.data.worlds.new('Sky')
    scene.world = world
    if bpy.app.version < (5, 0, 0):
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    coord = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    bg = nt.nodes.new('ShaderNodeBackground')
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(coord.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs[0], out.inputs['Surface'])
    # Generated di world = arah sinar; Z -0.05 → bawah, 0.75 → atas (sama dengan shader kubah)
    ramp.color_ramp.elements[0].position = 0.475
    ramp.color_ramp.elements[1].position = 0.875
    return ramp, bg


def setup_render(scene):
    for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    try:
        scene.view_settings.view_transform = 'Standard'
    except TypeError:
        pass
    ee = getattr(scene, 'eevee', None)
    if ee is not None:
        for attr, val in (('taa_render_samples', 32), ('use_shadows', True), ('use_raytracing', False)):
            if hasattr(ee, attr):
                setattr(ee, attr, val)


def main():
    global MODELS
    argv = sys.argv[sys.argv.index('--') + 1:]
    MODELS = argv[argv.index('--out') + 1]
    work = argv[argv.index('--stills') + 1]
    only = [a for a in argv if not a.startswith('--') and a not in (MODELS, work)]
    with open(os.environ['LINGKAR_STILLS_JSON'], encoding='utf-8') as f:
        data = json.load(f)

    C.reset()
    scene = bpy.context.scene
    setup_render(scene)
    ramp, bg = setup_world(scene)

    _, terrain = import_glb('terrain')
    _, env = import_glb('environment')
    tree_root, tree = import_glb('tree')
    seed_root, seed = import_glb('seed')
    sprout_root, sprout = import_glb('sprout')
    log_root, log = import_glb('log')
    new_seed_root, new_seed = import_glb('seed')

    seed_root.location = b((0, -0.5, 0))

    # --- rumput, bunga, kerikil (posisi dari scatterLayout() di JS)
    layout = data['layout']
    inst = bpy.data.collections.new('Scatter')
    scene.collection.children.link(inst)
    instance(env['GrassTuft'], layout['grass'], -0.02, inst, 'Grass')
    flowers = bpy.data.collections.new('Flowers')
    scene.collection.children.link(flowers)
    instance(env['Flower'], layout['flowers'], -0.01, flowers, 'Flower')
    instance(env['Pebble'], layout['pebbles'], 0, inst, 'Pebble')
    for k in ('GrassTuft', 'Flower', 'Pebble'):
        hide(env[k])
    for k, o in env.items():
        if k.startswith('FarIsland_'):
            o.location = o.location * 1.3

    # --- material yang diwarnai ulang per bab
    ground_mat = own_material(terrain['Terrain'], 'Ground')
    grass_mat = bpy.data.materials.get('Grass')
    petal_mat = bpy.data.materials.get('Petal')
    bush_mat = bpy.data.materials.get('Bush')
    cloud_mat = bpy.data.materials.get('Cloud')
    leaves = sorted((o for k, o in tree.items() if k.startswith('Leaves_')), key=lambda o: o.name)
    leaf_mats = [own_material(o, 'Leaves') for o in leaves]
    branches = [(o, int(k.split('_')[1])) for k, o in tree.items() if k.startswith('Branch_')]
    blossoms = [o for k, o in tree.items() if k.startswith('Blossom')]
    trunk = tree['Trunk']
    underground = [o for k, o in env.items() if k.startswith(('OldRoot_', 'BuriedStone_', 'Worm'))]
    moss = sorted((o for k, o in log.items() if k.startswith('Moss_')), key=lambda o: o.name)
    mushrooms = sorted((o for k, o in log.items() if k.startswith('Mushroom_')), key=lambda o: o.name)

    # --- lampu & kamera
    sun_data = bpy.data.lights.new('Sun', 'SUN')
    sun_data.angle = math.radians(3)
    sun = bpy.data.objects.new('Sun', sun_data)
    scene.collection.objects.link(sun)
    glow_data = bpy.data.lights.new('SeedGlow', 'POINT')
    glow_data.shadow_soft_size = 0.2
    glow = bpy.data.objects.new('SeedGlow', glow_data)
    glow.location = b((0, -0.45, 0.35))
    scene.collection.objects.link(glow)
    cam_data = bpy.data.cameras.new('Cam')
    cam_data.sensor_fit = 'VERTICAL'
    cam_data.shift_x = VIEW_SHIFT
    cam_data.clip_end = 300
    cam = bpy.data.objects.new('Cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    for ch in data['chapters']:
        cid, s, cm = ch['id'], ch['state'], ch['camera']
        if only and cid not in only:
            continue
        pal, atm = s['palette'], s['atmosphere']
        idx = s['chapter']['index']
        local = s['chapter']['local']

        # langit & cahaya
        ramp.color_ramp.elements[0].color = C.hex_rgba(pal['skyBottom'])
        ramp.color_ramp.elements[1].color = C.hex_rgba(pal['skyTop'])
        bg.inputs['Strength'].default_value = 0.55 + atm['hemiIntensity'] * 0.8
        e, a = math.radians(atm['sunElev']), math.radians(atm['sunAzim'])
        to_sun = b((math.cos(e) * math.sin(a), math.sin(e), math.cos(e) * math.cos(a)))
        sun.rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()
        sun_data.color = C.hex_rgba(atm['sunColor'])[:3]
        sun_data.energy = 0.8 + atm['sunIntensity'] * 2.6
        glow_data.energy = s['undergroundDetail'] * 60
        glow_data.color = C.hex_rgba(pal['accent'])[:3]

        # kamera
        cam.location = b(cm['position'])
        direction = b(cm['target']) - cam.location
        cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        cam_data.angle = math.radians(cm['fov'])

        # pulau & lingkungan
        snow = s['snowCover']
        set_color(ground_mat, lerp_hex(pal['ground'], SNOW, snow))
        if grass_mat:
            set_color(grass_mat, lerp_hex(lerp_hex(pal['ground'], '#1F2A24', 0.12), SNOW, snow))
        if petal_mat:
            set_color(petal_mat, lerp_hex(pal['accent'], '#ffffff', 0.3))
        if bush_mat:
            set_color(bush_mat, lerp_hex(shift_lightness(pal['foliage'], -0.05), SNOW, snow * 0.7))
        if cloud_mat:
            set_color(cloud_mat, lerp_hex(lerp_hex(pal['skyBottom'], '#ffffff', 0.1), STORM_CLOUD, s['sunMoonMix']))
        fs = s['flowerScale']
        for o in flowers.objects:
            o.hide_render = fs < 0.001
        for o in underground:
            o.hide_render = s['undergroundDetail'] <= 0.01

        # pohon (rumus sama dengan treeController.js)
        g = s['growth']
        tree_root.rotation_euler = (0, -s['fallAngle'], 0)
        hide(tree_root, not (s['treeVisible'] and g > 0))
        trunk.scale = (0.05 + 0.95 * g,) * 3
        for o, level in branches:
            o.scale = (back_out(clamp01((g - level * 0.25) / 0.25)),) * 3
        autumn = cid == 'gugur'
        for i, (o, m) in enumerate(zip(leaves, leaf_mats)):
            o.scale = (s['leafScale'],) * 3
            o.hide_render = o.hide_render or s['leafScale'] <= 0
            if m:
                accent = autumn and i % 3 == 0
                base = pal['accent'] if accent else s['leafColor']
                set_color(m, base if accent else shift_lightness(base, (hash01(i) - 0.5) * 0.16))
        for o in blossoms:
            o.hide_render = o.hide_render or not s['blossomVisible']

        # biji & tunas
        tunas = cid == 'tunas'
        hide(seed_root, not (cid in ('intro', 'biji') or (tunas and local < 0.6)))
        split = clamp01(local / 0.3) * 0.03 if tunas else 0
        seed['Seed_L'].location.x = -split
        seed['Seed_R'].location.x = split
        sp = local if tunas else (1 if idx > 2 else 0)
        sprout_root.scale = (max(sp, 1e-4),) * 3
        hide(sprout_root, not (sp > 0 and g <= 0.15))

        # habitat
        hide(log_root, not s['habitatVisible'])
        for group in (moss, mushrooms):
            n = len(group)
            for i, o in enumerate(group):
                o.scale = (back_out(clamp01((s['habitatGrowth'] - (i / n) * 0.5) / 0.5)),) * 3
        drop = s['newSeedDrop']
        hide(new_seed_root, not (s['habitatVisible'] and drop > 0))
        new_seed_root.location = b((-2.5, 0.9 + (0.05 - 0.9) * drop * drop, 0))

        scene.render.filepath = os.path.join(work, f'{cid}.png')
        bpy.ops.render.render(write_still=True)
        print(f'[lingkar] still {cid}')


main()
