"""Membangun 7 aset GLB Lingkar Waktu secara prosedural (spec §6, §13).

Jalankan: npm run assets            (atau tambah `-- --preview` untuk render cek cepat)
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import common as C  # noqa: E402

PALETTES = C.load_json('src/core/data/palettes.json')
D2R = math.pi / 180


# =================================================================== pulau
def build_terrain(out):
    C.reset()
    rng = random.Random(7)
    srng = random.Random(4242)  # warna saja: tidak menggeser bentuk acak
    ground = C.material('Ground', PALETTES['chapters']['tunas']['ground'])
    rock_up = C.material('RockUpper', '#6E6259')
    rock_low = C.material('RockLower', C.darken('#6E6259', 0.4))
    soil = [C.material('Soil1', '#7A5A3C'), C.material('Soil2', '#5A4030'), C.material('Soil3', '#3E2C21')]
    rock = C.material('Rock', '#8A8378')
    bark = C.material('Bark', PALETTES['ui']['bark'])

    S, K = 48, 10
    angles = [-180 + s * 360 / S for s in range(S)]
    radii = [C.ISLAND_R * k / K for k in range(K + 1)]
    wedge_face = [C.in_wedge(angles[s] + 360 / S / 2) for s in range(S)]

    # --- permukaan atas
    bm = bmesh.new()
    center = bm.verts.new((0, 0, C.top_z(0, 0)))
    ring = [[None] * S for _ in range(K + 1)]
    for k in range(1, K + 1):
        for s in range(S):
            a = angles[s] * D2R
            x, y = radii[k] * math.cos(a), radii[k] * math.sin(a)
            ring[k][s] = bm.verts.new((x, y, C.top_z(x, y)))
    for s in range(S):
        if wedge_face[s]:
            continue
        s2 = (s + 1) % S
        bm.faces.new((center, ring[1][s], ring[1][s2]))
        for k in range(1, K):
            bm.faces.new((ring[k][s], ring[k + 1][s], ring[k + 1][s2], ring[k][s2]))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    terrain, _ = C.make_object('Terrain', bm, [ground])

    def ground_patch(_p, c, _n):
        # bercak lembut (dua gelombang) + sedikit acak per face, tepi pulau sedikit lebih gelap
        wave = math.sin(1.9 * c.x + 0.4) * math.cos(1.6 * c.y - 1.1) + 0.6 * math.sin(3.1 * c.y + 2.0 * c.x)
        rim = max(0.0, math.hypot(c.x, c.y) / C.ISLAND_R - 0.75) * 0.35
        return 0.88 + 0.07 * wave + 0.06 * srng.random() - rim
    C.shade_faces(terrain, ground_patch)

    # --- sisi bawah (kerucut batu terbalik)
    bm = bmesh.new()
    apex = bm.verts.new((0, 0, C.APEX_Z))
    uring = [[None] * S for _ in range(K + 1)]
    boundary = {s for s in range(S) if C.in_wedge(angles[s] + 1) != C.in_wedge(angles[s] - 1)}
    for k in range(1, K + 1):
        for s in range(S):
            a = angles[s] * D2R
            r, z = radii[k], C.under_z(radii[k])
            if k < K and s not in boundary:
                r *= 1 + rng.uniform(-0.05, 0.05)
                z += rng.uniform(-0.15, 0.15)
            if k == K:
                z = C.top_z(r * math.cos(a), r * math.sin(a))
            uring[k][s] = bm.verts.new((r * math.cos(a), r * math.sin(a), z))
    for s in range(S):
        if wedge_face[s]:
            continue
        s2 = (s + 1) % S
        f = bm.faces.new((apex, uring[1][s2], uring[1][s]))
        f.material_index = 1
        for k in range(1, K):
            f = bm.faces.new((uring[k][s], uring[k][s2], uring[k + 1][s2], uring[k + 1][s]))
            f.material_index = 0 if k >= K // 2 else 1
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    for f in bm.faces:  # pastikan normal menghadap ke luar/bawah
        c = f.calc_center_median()
        if f.normal.dot(Vector((c.x, c.y, 0)).normalized() + Vector((0, 0, -1))) < 0:
            f.normal_flip()
    underside, _ = C.make_object('Underside', bm, [rock_up, rock_low])

    # --- bidang potong (cutaway) dengan 3 lapisan tanah
    bm = bmesh.new()
    bands = [(-0.5, 10.0), (-1.2, -0.5), (-10.0, -1.2)]
    for edge_deg, sign in ((C.WEDGE[0], 1), (C.WEDGE[1], -1)):
        a = edge_deg * D2R
        ux, uy = math.cos(a), math.sin(a)
        notch_dir = Vector((-uy, ux, 0)) * sign  # arah menuju ruang potongan
        for b, (lo, hi) in enumerate(bands):
            def col(r):
                x, y = r * ux, r * uy
                top = min(C.top_z(x, y), hi)
                bot = max(C.under_z(r) if r > 0 else C.APEX_Z, lo)
                return (Vector((x, y, top)), Vector((x, y, bot))) if top > bot + 1e-4 else None
            for k in range(K):
                c0, c1 = col(radii[k]), col(radii[k + 1])
                if c0 and c1:
                    verts = [bm.verts.new(c0[0]), bm.verts.new(c0[1]), bm.verts.new(c1[1]), bm.verts.new(c1[0])]
                elif c0 or c1:
                    c = c0 or c1
                    other = radii[k + 1] if c0 else radii[k]
                    x, y = other * ux, other * uy
                    z = min(C.top_z(x, y), hi) if c0 else max(C.under_z(other), lo)
                    verts = [bm.verts.new(c[0]), bm.verts.new(c[1]), bm.verts.new((x, y, z))]
                else:
                    continue
                f = bm.faces.new(verts)
                f.material_index = b
                f.normal_update()
                if f.normal.dot(notch_dir) < 0:
                    f.normal_flip()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    cutaway, _ = C.make_object('Cutaway', bm, soil)

    # --- batu di tepi permukaan
    bm = bmesh.new()
    placed = 0
    while placed < 6:
        deg = rng.uniform(-180, 180)
        if C.in_wedge(deg) or C.in_wedge(deg + 15) or C.in_wedge(deg - 15):
            continue
        r = rng.uniform(3.0, 3.7)
        x, y = r * math.cos(deg * D2R), r * math.sin(deg * D2R)
        rad = rng.uniform(0.15, 0.35)
        C.add_ico(bm, (x, y, C.top_z(x, y) + rad * 0.25), rad, 1, (1, 1, 0.6), 0.04, rng)
        placed += 1
    rocks, _ = C.make_object('Rocks', bm, [rock])

    # --- akar menjuntai di bawah pulau
    roots = []
    for i in range(8):
        while True:
            deg = rng.uniform(-180, 180)
            if not C.in_wedge(deg):
                break
        r = rng.uniform(0.8, 3.0)
        x, y = r * math.cos(deg * D2R), r * math.sin(deg * D2R)
        tilt = Vector((rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), -1)).normalized()
        bm = bmesh.new()
        C.add_cone(bm, 0.05, 0.005, rng.uniform(0.5, 1.5), 5)
        world = Matrix.Translation((x, y, C.under_z(r) + 0.05)) @ C.look_rotation(tilt)
        ob, _ = C.make_object(f'HangingRoot_{i:02d}', bm, [bark], world=world)
        roots.append(ob)

    C.export_glb(os.path.join(out, 'terrain.glb'), [terrain, underside, cutaway, rocks, *roots])


# =================================================================== lingkungan
def build_environment(out):
    C.reset()
    rng = random.Random(13)
    srng = random.Random(4242)  # warna saja: tidak menggeser bentuk acak
    objs = []
    grass_m = C.material('Grass', '#FFFFFF')
    stem_m = C.material('Stem', '#6E9B4A')
    petal_m = C.material('Petal', '#FFFFFF')
    center_m = C.material('FlowerCenter', '#F2D38A')
    rock_m = C.material('Rock', '#8A8378')
    bush_m = C.material('Bush', '#FFFFFF')
    cloud_m = C.material('Cloud', '#FFFFFF', roughness=1.0)
    far_m = C.material('FarIsland', '#9AA3A0')
    bark_m = C.material('Bark', PALETTES['ui']['bark'])
    worm_m = C.material('Worm', '#C98A7A')

    # GrassTuft: 3–5 bilah pipih, pangkal di z=0
    bm = bmesh.new()
    for b in range(rng.randint(3, 5)):
        a = rng.uniform(0, 2 * math.pi)
        h, w, bend = rng.uniform(0.15, 0.3), 0.018, rng.uniform(0.02, 0.06)
        off = Vector((rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), 0))
        rot = Matrix.Rotation(a, 3, 'Z')
        pts = [(-w, 0, 0), (w, 0, 0), (w * 0.6, bend * 0.4, h * 0.5), (-w * 0.6, bend * 0.4, h * 0.5), (0, bend, h)]
        v = [bm.verts.new(rot @ Vector(p) + off) for p in pts]
        bm.faces.new((v[0], v[1], v[2], v[3]))
        bm.faces.new((v[3], v[2], v[4]))
    ob, _ = C.make_object('GrassTuft', bm, [grass_m])
    C.shade_corners(ob, lambda co: 0.5 + 0.5 * min(1.0, co.z / 0.22))  # pangkal gelap, ujung terang
    objs.append(ob)

    # Flower: batang + 5 kelopak + pusat (3 material)
    bm = bmesh.new()
    C.add_cone(bm, 0.008, 0.006, 0.18, 4, mat_index=0)
    for p in range(5):
        a = p * 2 * math.pi / 5
        C.add_ico(bm, (0.03 * math.cos(a), 0.03 * math.sin(a), 0.18), 0.03, 0, (1, 0.5, 0.2),
                  rotation=Matrix.Rotation(a, 4, 'Z'), mat_index=1)
    C.add_ico(bm, (0, 0, 0.185), 0.015, 0, mat_index=2)
    ob, _ = C.make_object('Flower', bm, [stem_m, petal_m, center_m])
    objs.append(ob)

    # Pebble
    bm = bmesh.new()
    C.add_ico(bm, (0, 0, 0.02), 0.05, 0, (1, 0.8, 0.5))
    ob, _ = C.make_object('Pebble', bm, [rock_m])
    objs.append(ob)

    # Bush_00…05 di tepi pulau, jauh dari cutaway
    for i, deg in enumerate([70, 100, 130, 10, 170, 195]):
        r = 3.3
        x, y = r * math.cos(deg * D2R), r * math.sin(deg * D2R)
        bm = bmesh.new()
        for _ in range(rng.randint(2, 3)):
            rad = rng.uniform(0.3, 0.45)
            C.add_ico(bm, (rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), rad * 0.7), rad, 1, (1, 1, 0.85), 0.05, rng)
        ob, _ = C.make_object(f'Bush_{i:02d}', bm, [bush_m], world=Matrix.Translation((x, y, C.top_z(x, y))))
        C.shade_faces(ob, C.foliage_shade(srng, under=0.6, spread=0.18))
        objs.append(ob)

    # FloatRock_00…04 mengorbit di bawah tepi pulau
    for i in range(5):
        deg = i * 72 + rng.uniform(-15, 15)
        r = rng.uniform(5.5, 7.0)
        pos = (r * math.cos(deg * D2R), r * math.sin(deg * D2R), rng.uniform(-3, -1))
        bm = bmesh.new()
        C.add_ico(bm, (0, 0, 0), rng.uniform(0.2, 0.5), 1, (1, 1, 0.8), 0.08, rng)
        ob, _ = C.make_object(f'FloatRock_{i:02d}', bm, [rock_m], world=Matrix.Translation(pos))
        objs.append(ob)

    # Cloud_00…05, tidak di depan kamera intro (Blender -Y)
    for i, deg in enumerate([-10, 30, 75, 120, 165, 215]):
        r = rng.uniform(8, 14)
        pos = (r * math.cos(deg * D2R), r * math.sin(deg * D2R), rng.uniform(2, 7))
        bm = bmesh.new()
        for b in range(rng.randint(4, 5)):
            rad = rng.uniform(0.5, 1.0)
            C.add_ico(bm, (rng.uniform(-1.2, 1.2), rng.uniform(-0.4, 0.4), rng.uniform(-0.1, 0.2)), rad, 1, (1, 1, 0.6))
        ob, _ = C.make_object(f'Cloud_{i:02d}', bm, [cloud_m], world=Matrix.Translation(pos))
        objs.append(ob)

    # FarIsland_00…02 jauh di belakang (Blender +Y)
    for i, deg in enumerate([60, 110, 160]):
        r = rng.uniform(25, 35)
        s = rng.uniform(1.5, 3.0)
        bm = bmesh.new()
        C.add_cone(bm, 0.05, 1.2, 2.0, 7, Matrix.Translation((0, 0, -2.0)))
        C.add_cone(bm, 1.2, 1.1, 0.15, 7)
        C.add_cone(bm, 0.07, 0.05, 0.5, 4, Matrix.Translation((0, 0, 0.15)))
        C.add_cone(bm, 0.45, 0.0, 1.0, 6, Matrix.Translation((0, 0, 0.55)))
        world = Matrix.Translation((r * math.cos(deg * D2R), r * math.sin(deg * D2R), rng.uniform(-2, 3))) @ \
            Matrix.Diagonal((s, s, s, 1))
        ob, _ = C.make_object(f'FarIsland_{i:02d}', bm, [far_m], world=world)
        objs.append(ob)

    # Detail bawah tanah: menempel di bidang potong (sebagian terbenam)
    def on_cut(edge_deg, r, z):
        a = edge_deg * D2R
        return Vector((r * math.cos(a), r * math.sin(a), z))

    for i in range(4):
        edge = C.WEDGE[i % 2]
        p = on_cut(edge, rng.uniform(0.5, 1.6), rng.uniform(-1.0, -0.3))
        a = edge * D2R
        direction = Vector((math.cos(a), math.sin(a), rng.uniform(-0.6, -0.1)))
        bm = bmesh.new()
        C.add_cone(bm, 0.03, 0.008, rng.uniform(0.45, 0.7), 5, C.look_rotation(direction))
        ob, _ = C.make_object(f'OldRoot_{i:02d}', bm, [bark_m], world=Matrix.Translation(p))
        objs.append(ob)
    for i in range(6):
        p = on_cut(C.WEDGE[i % 2], rng.uniform(0.3, 2.0), rng.uniform(-1.6, -0.2))
        bm = bmesh.new()
        C.add_ico(bm, (0, 0, 0), rng.uniform(0.05, 0.12), 0, (1, 1, 0.7), 0.02, rng)
        ob, _ = C.make_object(f'BuriedStone_{i:02d}', bm, [rock_m], world=Matrix.Translation(p))
        objs.append(ob)
    bm = bmesh.new()
    for j in range(6):
        C.add_ico(bm, (j * 0.028 - 0.07, 0, 0.012 * math.sin(j * 1.3)), 0.02, 1, (1.2, 1, 1))
    worm_world = Matrix.Translation(on_cut(C.WEDGE[1], 0.35, -0.75)) @ Matrix.Rotation(C.WEDGE[1] * D2R, 4, 'Z')
    ob, _ = C.make_object('Worm', bm, [worm_m], world=worm_world)
    objs.append(ob)

    C.export_glb(os.path.join(out, 'environment.glb'), objs)


# =================================================================== biji & tunas
def build_seed(out):
    C.reset()
    seed_m = C.material('Seed', '#C8A26B', emission='#F2D38A', strength=0.6)
    objs = []
    for name, nx in (('Seed_R', 1), ('Seed_L', -1)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=0.06,
                                  matrix=Matrix.Diagonal((0.6, 0.6, 1.0, 1.0)))
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(-nx, 0, 0), clear_inner=False, clear_outer=True)
        cut_edges = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if cut_edges:
            bmesh.ops.holes_fill(bm, edges=cut_edges, sides=0)
        ob, _ = C.make_object(name, bm, [seed_m])
        objs.append(ob)
    C.export_glb(os.path.join(out, 'seed.glb'), objs)


def build_sprout(out):
    C.reset()
    green = C.material('Sprout', '#9BC25A')
    root_m = C.material('SproutRoot', '#E8DCC0')
    # batang melengkung: cincin bersusun
    bm = bmesh.new()
    sections, segs, height = 7, 5, 0.35
    rings = []
    for i in range(sections):
        t = i / (sections - 1)
        cx, cz = 0.05 * math.sin(t * math.pi * 0.8), height * t
        r = 0.014 * (1 - 0.4 * t)
        rings.append([bm.verts.new((cx + r * math.cos(a), r * math.sin(a), cz))
                      for a in (j * 2 * math.pi / segs for j in range(segs))])
    for i in range(sections - 1):
        for j in range(segs):
            j2 = (j + 1) % segs
            bm.faces.new((rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j]))
    bm.faces.new(rings[-1])
    stem, stem_world = C.make_object('Sprout_Stem', bm, [green])
    top = Vector((0.05 * math.sin(math.pi * 0.8), 0, height))
    leaves = []
    for k, side in enumerate((1, -1)):
        bm = bmesh.new()
        C.add_ico(bm, (0.07 * side, 0, 0), 0.06, 1, (1.6, 0.7, 0.15))
        world = Matrix.Translation(top) @ Matrix.Rotation(side * 25 * D2R, 4, 'Y')
        ob, _ = C.make_object(f'Sprout_Leaf_{k}', bm, [green], parent=stem, parent_world=stem_world, world=world)
        leaves.append(ob)
    bm = bmesh.new()
    for k in range(3):
        a = k * 2 * math.pi / 3
        C.add_cone(bm, 0.008, 0.002, 0.18, 4, C.look_rotation((0.5 * math.cos(a), 0.5 * math.sin(a), -1)))
    root, _ = C.make_object('Sprout_Root', bm, [root_m], parent=stem, parent_world=stem_world)
    C.export_glb(os.path.join(out, 'sprout.glb'), [stem, *leaves, root])


# =================================================================== pohon
def build_tree(out):
    C.reset()
    rng = random.Random(7)
    srng = random.Random(4242)  # warna saja: tidak menggeser bentuk acak
    bark = C.material('Bark', PALETTES['ui']['bark'])
    leaf_m = C.material('Leaves', '#FFFFFF')
    blossom_m = C.material('Blossom', '#F2B8C6')
    objs = []

    # Batang kokoh dan sedikit lebih pendek; kanopi lebar dan seimbang.
    # Batang utama berhenti di titik cabang (HJ), lalu bercabang dua membentuk "V" ke dalam kanopi
    # (Branch_1_05/06, lihat di bawah), alih-alih satu tiang lurus yang menyembul. Ujung batang
    # diberi kerucut pendek agar tetap runcing saat kedua cabang itu masih kecil.
    H, R0, R1 = 5.2, 0.5, 0.14  # profil taper acuan untuk tebal cabang tingkat 1
    HJ, RJ = 3.9, 0.27
    bm = bmesh.new()
    C.add_cone(bm, R0, RJ, HJ, 8)
    C.add_cone(bm, RJ, 0.06, 0.6, 8, Matrix.Translation((0, 0, HJ - 0.02)))
    trunk, trunk_world = C.make_object('Trunk', bm, [bark])
    C.shade_faces(trunk, lambda p, c, n: 0.82 + 0.18 * srng.random() - 0.1 * max(0.0, 1 - c.z / 1.2))
    objs.append(trunk)

    bm = bmesh.new()
    for k in range(6):
        a = k * 2 * math.pi / 6 + rng.uniform(-0.2, 0.2)
        C.add_cone(bm, 0.2, 0.03, rng.uniform(0.8, 1.2), 5,
                   Matrix.Translation((0, 0, 0.15)) @ C.look_rotation((math.cos(a), math.sin(a), -0.22)))
    roots, _ = C.make_object('Roots', bm, [bark], parent=trunk, parent_world=trunk_world)
    objs.append(roots)

    counter = {1: 0, 2: 0, 3: 0}

    def branch(level, parent, parent_world, base, direction, length, r0):
        name = f'Branch_{level}_{counter[level]:02d}'
        counter[level] += 1
        bm = bmesh.new()
        C.add_cone(bm, r0, r0 * 0.6, length, 6)
        world = Matrix.Translation(base) @ C.look_rotation(direction)
        ob, w = C.make_object(name, bm, [bark], parent=parent, parent_world=parent_world, world=world)
        C.shade_faces(ob, lambda p, c, n: 0.84 + 0.16 * srng.random())
        objs.append(ob)
        return ob, w

    def child_direction(parent_dir, phase_deg, spread_deg, up=0.35):
        """Anak cabang disebar merata mengelilingi induknya (fase tetap), bukan arah acak."""
        axis = parent_dir.orthogonal().normalized()
        axis.rotate(Matrix.Rotation(phase_deg * D2R, 3, parent_dir))
        d = parent_dir.copy()
        d.rotate(Matrix.Rotation(spread_deg * D2R, 3, axis))
        return (d + Vector((0, 0, up))).normalized()

    tips = []
    l2_counts = [3, 2, 3, 2, 2]
    for k in range(5):
        # spiral: tiap cabang berikutnya berselang 144° sehingga kiri-kanan bergantian dan seimbang
        h = 2.2 + k * 0.4 + rng.uniform(-0.08, 0.08)
        az = (k * 144 + rng.uniform(-6, 6)) * D2R
        pitch = rng.uniform(48, 60) * D2R
        d1 = Vector((math.sin(pitch) * math.cos(az), math.sin(pitch) * math.sin(az), math.cos(pitch)))
        r_trunk = R0 + (R1 - R0) * h / H
        L1, r1 = 1.9 * rng.uniform(0.95, 1.05), max(0.08, 0.75 * r_trunk)
        b1, w1 = branch(1, trunk, trunk_world, Vector((0, 0, h)), d1, L1, r1)
        n2 = l2_counts[k]
        for j in range(n2):
            t = 0.5 + 0.5 * (j + 1) / n2
            d2 = child_direction(d1, j * 360 / n2 + rng.uniform(-20, 20), rng.uniform(30, 40))
            L2, r2 = L1 * 0.65, r1 * 0.62
            b2, w2 = branch(2, b1, w1, w1 @ Vector((0, 0, t * L1)), d2, L2, r2)
            for m, t3 in enumerate((0.6, 1.0)):
                d3 = child_direction(d2, m * 180 + rng.uniform(-25, 25), rng.uniform(30, 40), up=0.45)
                L3, r3 = L2 * 0.6, r2 * 0.6
                b3, w3 = branch(3, b2, w2, w2 @ Vector((0, 0, t3 * L2)), d3, L3, r3)
                tips.append((b3, w3, w3 @ Vector((0, 0, L3))))

    # Dua cabang puncak (percabangan batang utama). Diberi nama Branch_1_xx agar tumbuh, berayun,
    # dan melapuk persis seperti cabang utama lain; masing-masing punya ranting dan gugus daun.
    # PRNG tersendiri + gugus daunnya ditambahkan paling akhir, jadi bentuk gugus lama tidak bergeser.
    frng = random.Random(99)
    for az, lean, length in ((8, 24, 1.75), (196, 28, 1.6)):
        d1 = Vector((math.sin(lean * D2R) * math.cos(az * D2R), math.sin(lean * D2R) * math.sin(az * D2R), math.cos(lean * D2R)))
        r1 = 0.23
        b1, w1 = branch(1, trunk, trunk_world, Vector((0, 0, HJ - 0.15)), d1, length, r1)
        tips.append((b1, w1, w1 @ Vector((0, 0, length))))
        d2 = child_direction(d1, frng.uniform(60, 120) + (0 if az < 90 else 180), frng.uniform(38, 46), up=0.25)
        L2, r2 = length * 0.6, r1 * 0.6
        b2, w2 = branch(2, b1, w1, w1 @ Vector((0, 0, 0.55 * length)), d2, L2, r2)
        for m, t3 in enumerate((0.65, 1.0)):
            d3 = child_direction(d2, m * 180 + frng.uniform(-25, 25), frng.uniform(30, 40), up=0.45)
            L3, r3 = L2 * 0.6, r2 * 0.6
            b3, w3 = branch(3, b2, w2, w2 @ Vector((0, 0, t3 * L2)), d3, L3, r3)
            tips.append((b3, w3, w3 @ Vector((0, 0, L3))))

    cx = sum(t[2].x for t in tips) / len(tips)
    cy = sum(t[2].y for t in tips) / len(tips)
    print(f'[lingkar] canopy centre offset ({cx:.2f}, {cy:.2f}), top z {max(t[2].z for t in tips):.2f}')

    blossom_i = 0
    for i, (b3, w3, tip) in enumerate(tips):
        # Gugus daun: satu gumpalan utama + 2–3 gumpalan kecil yang menonjol tak beraturan.
        radius = rng.uniform(0.78, 1.0)
        bm = bmesh.new()
        C.add_ico(bm, (0, 0, 0), radius, 2, (1, 1, 0.78), 0.12, rng)
        for _ in range(rng.randint(2, 3)):
            d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0.2, 0.6))).normalized()
            r = radius * rng.uniform(0.45, 0.62)
            C.add_ico(bm, tuple(d * radius * 0.72), r, 1, (1, 1, rng.uniform(0.75, 0.95)), r * 0.16, rng)
        leaves, lw = C.make_object(f'Leaves_{i:02d}', bm, [leaf_m], parent=b3, parent_world=w3,
                                   world=Matrix.Translation(tip))
        C.shade_faces(leaves, C.foliage_shade(srng, under=0.62, spread=0.2))
        objs.append(leaves)
        for _ in range(3 if i < 12 else 2):
            d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), abs(rng.gauss(0, 1)) + 0.2)).normalized()
            bm = bmesh.new()
            C.add_ico(bm, (0, 0, 0), 0.06, 0)
            ob, _ = C.make_object(f'Blossom_{blossom_i:02d}', bm, [blossom_m], parent=leaves, parent_world=lw,
                                  world=Matrix.Translation(tip + d * radius * 0.9))
            objs.append(ob)
            blossom_i += 1

    C.export_glb(os.path.join(out, 'tree.glb'), objs)


# =================================================================== batang tumbang
def build_log(out):
    C.reset()
    rng = random.Random(17)
    bark = C.material('Bark', PALETTES['ui']['bark'])
    hole_m = C.material('LogHole', '#2A1D15')
    stump_top = C.material('StumpTop', '#C9A57A')
    moss_m = C.material('Moss', '#6F8F3A')
    cap_m = C.material('MushroomCap', '#D96C4A')
    mstem_m = C.material('MushroomStem', '#F4E9D8')
    objs = []

    R, LEN = 0.3, 4.8
    base = Vector((-0.45, 0, 0.3))
    d = Vector((-1, 0, -0.06)).normalized()
    bm = bmesh.new()
    C.add_cone(bm, R, R * 0.92, LEN, 10, Matrix.Translation(base) @ C.look_rotation(d))
    hole_center = base + d * 1.6 + Vector((0, -R * 0.97, 0))
    C.add_cone(bm, 0.12, 0.1, 0.05, 10, Matrix.Translation(hole_center) @ C.look_rotation((0, -1, 0)), mat_index=1)
    log, _ = C.make_object('Log', bm, [bark, hole_m])
    objs.append(log)

    bm = bmesh.new()
    verts = C.add_cone(bm, 0.36, 0.34, 0.45, 10, Matrix.Translation((0, 0, -0.05)))
    for v in verts:
        if v.co.z > 0.3:
            v.co.z += rng.uniform(-0.08, 0.08)
    for f in C.faces_of(verts):
        f.normal_update()
        if f.normal.z > 0.7:
            f.material_index = 1
    stump, _ = C.make_object('Stump', bm, [bark, stump_top])
    objs.append(stump)

    def on_log(s, side=0.0):
        p = base + d * s
        return p + Vector((0, math.sin(side) * R, math.cos(side) * R))

    for i in range(10):
        pos = on_log(rng.uniform(0.3, 4.4), rng.uniform(-0.6, 0.6))
        bm = bmesh.new()
        rad = rng.uniform(0.12, 0.2)
        C.add_ico(bm, (0, 0, 0), rad, 1, (1, 1, 0.35), 0.02, rng)
        ob, _ = C.make_object(f'Moss_{i:02d}', bm, [moss_m], world=Matrix.Translation(pos))
        objs.append(ob)

    spots = [on_log(s, rng.uniform(-0.4, 0.4)) for s in (1.0, 2.2, 3.1, 3.9)]
    for x, y in ((-1.2, -0.55), (-2.0, 0.5), (-2.9, -0.5)):
        spots.append(Vector((x, y, C.top_z(x, y))))
    for i, pos in enumerate(spots):
        bm = bmesh.new()
        h = rng.uniform(0.06, 0.1)
        C.add_cone(bm, 0.025, 0.02, h, 6, mat_index=1)
        cap = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=4, radius=0.06,
                                        matrix=Matrix.Translation((0, 0, h)) @ Matrix.Diagonal((1, 1, 0.6, 1)))
        C.set_material(cap['verts'], 0)
        ob, _ = C.make_object(f'Mushroom_{i:02d}', bm, [cap_m, mstem_m], world=Matrix.Translation(pos))
        objs.append(ob)

    C.export_glb(os.path.join(out, 'log.glb'), objs)


# =================================================================== makhluk
def build_critters(out):
    C.reset()
    body_m = C.material('BirdBody', '#3F4E63')
    beak_m = C.material('BirdBeak', '#E0A040')
    beetle_m = C.material('BeetleShell', '#2E3B2F', roughness=0.4)
    snail_body = C.material('SnailBody', '#C9B79C')
    snail_shell = C.material('SnailShell', '#B5844F')

    bm = bmesh.new()
    C.add_ico(bm, (0, 0, 0.08), 0.12, 1, (1, 0.6, 0.6))
    C.add_ico(bm, (0.1, 0, 0.13), 0.045, 1)
    C.add_cone(bm, 0.012, 0.0, 0.04, 4, Matrix.Translation((0.14, 0, 0.13)) @ C.look_rotation((1, 0, 0)), mat_index=1)
    C.add_ico(bm, (-0.13, 0, 0.1), 0.06, 0, (1, 0.6, 0.15))
    for side in (1, -1):
        C.add_ico(bm, (-0.01, 0.06 * side, 0.1), 0.07, 0, (1, 0.35, 0.12))
    bird, _ = C.make_object('Bird', bm, [body_m, beak_m])

    bm = bmesh.new()
    C.add_ico(bm, (0, 0, 0.025), 0.05, 1, (1, 0.7, 0.5))
    C.add_ico(bm, (0.05, 0, 0.022), 0.015, 0)
    beetle, _ = C.make_object('Beetle', bm, [beetle_m])

    bm = bmesh.new()
    C.add_ico(bm, (0, 0, 0.015), 0.07, 1, (1, 0.28, 0.21), mat_index=0)
    C.add_ico(bm, (-0.01, 0, 0.045), 0.035, 1, mat_index=1)
    snail, _ = C.make_object('Snail', bm, [snail_body, snail_shell])

    C.export_glb(os.path.join(out, 'critters.glb'), [bird, beetle, snail])


# =================================================================== preview
def render_preview(out):
    C.reset()
    for name in ('terrain', 'environment', 'tree'):
        bpy.ops.import_scene.gltf(filepath=os.path.join(out, f'{name}.glb'))
    scene = bpy.context.scene
    world = bpy.data.worlds.new('Sky')
    scene.world = world
    if bpy.app.version < (5, 0, 0):
        world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = C.hex_rgba('#BFE0E8')
        bg.inputs['Strength'].default_value = 0.8
    for ob in scene.objects:  # warnai ulang material putih (daun, rumput, semak) seperti di Three.js
        for slot in getattr(ob, 'material_slots', []):
            m = slot.material
            if m and m.name.startswith(('Leaves', 'Bush')):
                m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = C.hex_rgba('#6E9B4A')
    sun_data = bpy.data.lights.new('Sun', 'SUN')
    sun_data.energy = 3.0
    sun = bpy.data.objects.new('Sun', sun_data)
    sun.rotation_euler = (50 * D2R, 0, 30 * D2R)
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new('Cam')
    cam_data.lens_unit = 'FOV'
    cam_data.angle = 35 * D2R
    cam = bpy.data.objects.new('Cam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (13, -21, 5)
    direction = Vector((0, 0, 2.6)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'BLENDER_WORKBENCH'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.filepath = os.path.join(out, '_preview.png')
    bpy.ops.render.render(write_still=True)
    print(f'[lingkar] preview {scene.render.filepath} ({scene.render.engine})')


def main():
    out, flags = C.parse_args()
    build_terrain(out)
    build_environment(out)
    build_seed(out)
    build_sprout(out)
    build_tree(out)
    build_log(out)
    build_critters(out)
    if '--preview' in flags:
        render_preview(out)


main()
