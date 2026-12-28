# 한복 입은 인물 GLB 만들기. 얼굴·손만 피부로 남기고, 저고리·바지·신은 몸에 맞춰 새로 만듭니다.
# blender -b --python tools/characters/build.py -- <출력폴더> kim nongae ...
import math, os, random, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base

args = sys.argv[sys.argv.index('--') + 1:]
OUT, NAMES = args[0], args[1:] or list(base.PEOPLE)  # 이름 뒤에 _lo 를 붙이면 군중용 가벼운 모델


def dominant(obj):  # 꼭짓점마다 가장 크게 따라가는 뼈 이름
    bones = {b.name for b in obj.parent.data.bones}; gn = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for v in obj.data.vertices:
        w = [(g.weight, gn[g.group]) for g in v.groups if gn[g.group] in bones]
        out.append(max(w)[1] if w else '')
    return out


def member(obj, group, limit=.5):
    i = obj.vertex_groups[group].index
    return {v.index for v in obj.data.vertices for g in v.groups if g.group == i and g.weight >= limit}


def part(src, name, keep):  # keep 에 든 꼭짓점으로만 된 면을 떼어 새 물체로
    o = src.copy(); o.data = src.data.copy(); o.name = name; bpy.context.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(v.index in keep for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free(); return o


def plain(o, mat):  # 텍스처 없는 옷감 재질
    if o.data.shape_keys: o.shape_key_clear()
    m = bpy.data.materials.get(mat) or bpy.data.materials.new(mat); o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True; p.material_index = 0
    return o


def subdivide(o, n=1):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = n
    with bpy.context.temp_override(object=o, active_object=o):
        while o.modifiers.find('s') > 0: bpy.ops.object.modifier_move_up(modifier='s')
        bpy.ops.object.modifier_apply(modifier='s')


def fold(p, s, stretch=(1, 1, .28)):  # 옷 주름
    q = Vector((p.x * stretch[0], p.y * stretch[1], p.z * stretch[2])) * s
    return noise.noise(q) + .5 * noise.noise(q * 2.1)


def build(full):
    lo = full.endswith('_lo'); name = full.replace('_lo', '')
    base.clear(); body, rig, extra = base.human(name); me = body.data
    bone = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
    tall = bone['head'][0].z; k = tall / 1.45
    dom = dominant(body); inb = member(body, 'body'); tights = member(body, 'helper-tights')

    # ── 표정 ──
    unit = os.path.join(base.TARGETS, 'expression', 'units', 'asian')
    body.shape_key_add(name='Basis'); n = len(me.vertices); rest = np.empty(n * 3); me.vertices.foreach_get('co', rest)
    for key, files in {'blink': ['eye-left-closure', 'eye-right-closure'], 'open': ['mouth-open'], 'smile': ['mouth-corner-puller'], 'frown': ['eyebrows-left-down', 'eyebrows-right-down']}.items():
        total = np.zeros(n * 3)
        for f in files:
            before = {b.name for b in me.shape_keys.key_blocks}
            base.TargetService.load_target(body, os.path.join(unit, f + '.target.gz'), weight=1.0)
            new = [b for b in me.shape_keys.key_blocks if b.name not in before][0]
            co = np.empty(n * 3); new.data.foreach_get('co', co); total += co - rest; body.shape_key_remove(new)
        kb = body.shape_key_add(name=key, from_mix=False); kb.data.foreach_set('co', rest + total)

    female = base.PEOPLE[name]['gender'] < .5
    # ── 피부: 머리·목·손만 ──
    wrist = {s: bone['hand_' + s][0] for s in 'lr'}
    def skin_vert(i):
        d, co = dom[i], me.vertices[i].co
        if d in ('head', 'neck_01'): return True
        if d.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')): return True
        if d.startswith('lowerarm'): return (co - wrist[d[-1]]).length < .07 * k
        return co.z > bone['neck_01'][0].z - .055 * k and abs(co.x) < .085 * k
    skin = part(body, 'skin', {i for i in inb if skin_vert(i)}); [setattr(p, 'use_smooth', True) for p in skin.data.polygons]

    if female:  # 입술 연지
        lip = member(skin, 'lips', .3); ca = skin.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); skin.data.color_attributes.active_color = ca; tint = (.93, .66, .66, 1) if name == 'nongae' else (.95, .74, .72, 1)
        for v in skin.data.vertices: ca.data[v.index].color = tint if v.index in lip else (1, 1, 1, 1)

    # ── 머리카락: 두피를 살짝 부풀림 ──
    scalp = member(body, 'scalp', .4); eye_z = (bone['head'][0].z + max(me.vertices[i].co.z for i in inb)) / 2
    hair = part(body, 'hair', scalp & inb); plain(hair, 'hair')
    if not lo: subdivide(hair)
    bm = bmesh.new(); bm.from_mesh(hair.data); edge = [v.co.copy() for v in bm.verts if v.is_boundary]; bm.free()
    kd = KDTree(len(edge)); [kd.insert(c, i) for i, c in enumerate(edge)]; kd.balance()
    ca = hair.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); hair.data.color_attributes.active_color = ca
    for v, nrm in [(v, v.normal.copy()) for v in hair.data.vertices]:  # 이마 선은 옅게, 안쪽은 풍성하게
        a = min(1, kd.find(v.co)[2] / (.007 * k)); ca.data[v.index].color = (1, 1, 1, a); v.co += nrm * (.001 + .008 * a) * k

    # ── 수염: 가는 털 카드 ──
    beard = None; style = base.BEARD.get(name)
    if style and not lo:
        rnd = random.Random(7); lips = [me.vertices[i].co for i in member(body, 'lips') & inb]; lc = sum(lips, Vector()) / len(lips); V, F, U = [], [], []
        cand = [v for v in me.vertices if v.index in inb and dom[v.index] == 'head' and v.normal.y < .25 and abs(v.co.x) < .055 * k]
        def hairs(pool, count, length, width, down):
            for _ in range(count):
                v = rnd.choice(pool); p = v.co + Vector((rnd.uniform(-.004, .004), 0, rnd.uniform(-.003, .003))) * k; side = 1 if p.x > 0 else -1; L = length * k * rnd.uniform(.6, 1.1); w = width * k; n0 = len(V); d = down(side, p).normalized()
                across = d.cross(v.normal).normalized() * w
                for j in range(4):
                    q = p + v.normal * (.001 + .010 * math.sin(j / 3 * 2)) * k + d * L * j / 3; q.x *= 1 - .22 * j / 3
                    V.extend([q - across * (1 - j * .2), q + across * (1 - j * .2)]); U.extend([(0, 1 - j / 3), (1, 1 - j / 3)])
                    if j: a = n0 + j * 2; F.append((a - 2, a - 1, a + 1, a))
        tache = [v for v in cand if .009 * k < v.co.z - lc.z < .019 * k and abs(v.co.x) < .034 * k]
        chin = [v for v in cand if -.058 * k < v.co.z - lc.z < -.026 * k and abs(v.co.x) < .03 * k]
        hairs(tache, 90, .026, .004, lambda s, p: Vector((s * .8, -.1, -.7)))
        hairs(chin, 170 if style > .05 else 110, style, .0055, lambda s, p: Vector((0, -.12, -1)))
        m = bpy.data.meshes.new('beard'); m.from_pydata(V, [], F); uv = m.uv_layers.new(name='UVMap')
        for l in m.loops: uv.data[l.index].uv = U[l.vertex_index]
        beard = bpy.data.objects.new('beard', m); bpy.context.collection.objects.link(beard); beard.parent = rig; beard.modifiers.new('a', 'ARMATURE').object = rig; beard.vertex_groups.new(name='head').add(range(len(V)), 1, 'REPLACE'); plain(beard, 'beard')

    # ── 저고리와 바지 ──
    def cloth(nm, test, off):
        o = plain(part(body, nm, {i for i in tights if test(dom[i], me.vertices[i].co)}), nm); subdivide(o); o.data.update()
        d2 = dominant(o); nr = [v.normal.copy() for v in o.data.vertices]
        D = np.array([off(d2[v.index], v.co, nr[v.index])[:] for v in o.data.vertices]); E = np.array([e.vertices[:] for e in o.data.edges]); cnt = np.bincount(E.ravel(), minlength=len(D))[:, None]
        for _ in range(10):  # 관절 경계에서 옷이 꺾이지 않게 부풀림 정도를 고르게
            S = np.zeros_like(D); np.add.at(S, E[:, 0], D[E[:, 1]]); np.add.at(S, E[:, 1], D[E[:, 0]]); D = .4 * D + .6 * S / cnt
        P = np.empty(len(D) * 3); o.data.vertices.foreach_get('co', P); o.data.vertices.foreach_set('co', P + D.ravel()); o.data.update(); return planar(o)
    def planar(o):  # 앞면은 텍스처 아래 절반, 뒷면은 위 절반 (깃·솔기를 그려 넣기 위함)
        uv = o.data.uv_layers.active or o.data.uv_layers.new(name='UVMap'); z0 = bone['neck_01'][0].z - .62 * k
        for p in o.data.polygons:
            back = p.normal.y > 0
            for l in p.loop_indices:
                c = o.data.vertices[o.data.loops[l].vertex_index].co
                uv.data[l].uv = (.5 + c.x / (1.3 * k), (max(0, min(1, (c.z - z0) / (.65 * k))) + back) / 2) if o.name.startswith('top') else (.5 + (c.x + c.y * .6) / (1.3 * k), c.z / (1.3 * k))
        return o
    hip = bone['pelvis'][0].z
    def axis(co, b):  # 뼈를 따라 0~1 위치, 뼈에서 바깥으로 향하는 방향
        a, z = bone[b]; d = z - a; t = max(0, min(1, (co - a).dot(d) / d.length_squared)); r = co - (a + d * t); return t, r
    female = base.PEOPLE[name]['gender'] < .5
    def top_off(b, co, nr):
        f = fold(co, 9 / k) * .006
        if b.startswith('lowerarm'): t, r = axis(co, b); return r * (.35 + .55 * t) + nr * (.006 + f) + Vector((0, 0, -.03 * t * k * (r.z < 0)))
        if b.startswith('upperarm'): t, r = axis(co, b); return r * (.12 + .22 * t) + nr * (.008 + f)
        low = max(0, min(1, (hip + .25 * k - co.z) / (.3 * k))); return nr * (.011 + f + .02 * low)
    lowest = hip + (.13 if female else .03) * k
    def smooth_neck(o):  # 목둘레의 각진 가장자리를 매끈하게
        bm = bmesh.new(); bm.from_mesh(o.data); nz = bone['neck_01'][0].z
        rim = [v for v in bm.verts if v.is_boundary and v.co.z > nz - .09 * k and abs(v.co.x) < .13 * k]
        for _ in range(14):
            new = [(v, sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary), Vector()) / 2) for v in rim if sum(e.is_boundary for e in v.link_edges) == 2]
            for v, c in new: v.co = v.co.lerp(c, .6)
        bm.to_mesh(o.data); bm.free(); return o
    top = cloth('top', lambda d, c: d.startswith(('spine', 'clavicle', 'upperarm', 'lowerarm')) and c.z > lowest or (d == 'pelvis' and c.z > lowest) or (d in ('neck_01',) and c.z < bone['neck_01'][0].z + .012 * k), top_off); smooth_neck(top)
    def leg_off(b, co, nr):
        f = fold(co, 8 / k) * .009
        if b.startswith('calf'): t, r = axis(co, b); return r * .55 * math.sin(math.pi * min(1, .25 + t * .72)) + nr * (.004 + f * (1 - t))
        if b.startswith('thigh'): t, r = axis(co, b); return r * (.12 + .16 * t) + nr * (.008 + f)
        return nr * .008
    pants = cloth('bottom', lambda d, c: d.startswith(('thigh', 'calf', 'pelvis')) or (d.startswith('spine') and c.z < hip + .17 * k) or (d.startswith('foot') and c.z > .05 * k), leg_off)
    shoe = plain(part(body, 'shoe', {i for i in tights if dom[i].startswith(('foot', 'ball')) or (dom[i].startswith('calf') and me.vertices[i].co.z < .1 * k)}), 'shoe')
    for v, nrm in [(v, v.normal.copy()) for v in shoe.data.vertices]: v.co += nrm * (.009 if v.co.z < .075 * k else .001)

    # ── 고름: 저고리 앞면을 따라 늘어지는 띠 ──
    bm = bmesh.new(); bm.from_mesh(top.data); tree = BVHTree.FromBMesh(bm); bm.free(); neck = bone['neck_01'][0]
    def strip(pts, width, lift):
        P = [Vector((x * k, 0, neck.z + z * k)) for x, z in pts]; V, F, n, last = [], [], 18, None
        for i in range(n + 1):
            t = i / n; p = P[0] * (1 - t) ** 2 + P[1] * 2 * t * (1 - t) + P[2] * t * t; hit = tree.ray_cast(Vector((p.x, -1, p.z)), Vector((0, 1, 0)))[0]
            y = (hit.y - lift * k) if hit else last; y = y if last is None else min(y, last + .004); last = y
            for s in (-1, 1): V.append((p.x + s * width * k / 2, y - .003 * math.sin(t * 9) * k, p.z))
            if i: a = i * 2; F.append((a - 2, a - 1, a + 1, a))
        m = bpy.data.meshes.new('ribbon'); m.from_pydata(V, [], F); o = bpy.data.objects.new('ribbon', m); bpy.context.collection.objects.link(o)
        o.parent = rig; o.modifiers.new('a', 'ARMATURE').object = rig; o.vertex_groups.new(name='spine_02').add(range(len(V)), 1, 'REPLACE'); return plain(o, 'ribbon')
    L = -.5 if female else -.34
    ribbon = [strip([(-.035, -.165), (-.03, -.28), (-.06, L)], .034, .012), strip([(-.035, -.165), (.0, -.26), (-.005, L + .07)], .032, .017), strip([(-.035, -.15), (-.0, -.165), (.035, -.185)], .03, .02)]

    # ── 내보내기 ──
    for e in extra.values():
        for p in e.data.polygons: p.use_smooth = True
    extra['Eyes'].name = 'eyes'; extra['Eyebrows'].name = 'brows'; extra['Eyelashes'].name = 'lashes'
    # 눈썹·속눈썹도 표정을 따라가게
    tree = KDTree(len(inb)); [tree.insert(me.vertices[i].co, i) for i in inb]; tree.balance()
    if not lo:
        for e in (extra['Eyebrows'], extra['Eyelashes']):
            near = [tree.find(v.co)[1] for v in e.data.vertices]; e.shape_key_add(name='Basis')
            for kb in me.shape_keys.key_blocks[1:]:
                nk = e.shape_key_add(name=kb.name, from_mix=False)
                for v, i in zip(e.data.vertices, near): nk.data[v.index].co = v.co + kb.data[i].co - me.vertices[i].co
    keep = [skin, hair, top, pants, shoe, *ribbon, *extra.values()] + ([beard] if beard else [])
    bpy.ops.object.select_all(action='DESELECT')
    for o in ribbon: o.select_set(True)
    bpy.context.view_layer.objects.active = ribbon[0]; bpy.ops.object.join(); keep = [o for o in keep if o not in ribbon[1:]]
    def thin(o, ratio):
        if o.data.shape_keys: o.shape_key_clear()
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bpy.context.view_layer.objects.active = o
        with bpy.context.temp_override(object=o, active_object=o):
            while o.modifiers.find('d') > 0: bpy.ops.object.modifier_move_up(modifier='d')
            bpy.ops.object.modifier_apply(modifier='d')
    for o, r in [(top, .2 if lo else .55), (pants, .16 if lo else .4), (shoe, .3 if lo else .6)]: thin(o, r)
    if lo: thin(skin, .3); keep.remove(extra['Eyelashes']); bpy.data.objects.remove(extra.pop('Eyelashes'))
    bpy.data.objects.remove(body)
    for img in bpy.data.images:
        lim = 512 if lo or 'diffuse' not in img.name and 'skin' not in img.name else (2048 if name in ('kim', 'nongae', 'lord') else 1024)
        if img.size[0] > lim: img.scale(lim, round(lim * img.size[1] / img.size[0]))
    for o in keep:
        for m in list(o.modifiers):
            if m.type != 'ARMATURE': o.modifiers.remove(m)
    bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True)
    for o in keep: o.hide_set(False); o.select_set(True)
    print('TRIS', full, sum(len(p.vertices) - 2 for o in keep for p in o.data.polygons), {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in keep}, [i.name for i in bpy.data.images])
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, full + '.glb'), use_selection=True, export_format='GLB', export_image_format='WEBP', export_image_quality=82,
                              export_animations=False, export_morph=not lo, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=False, export_morph_normal=False, export_skins=True, export_tangents=False, export_apply=False, export_yup=True)


os.makedirs(OUT, exist_ok=True)
for nm in NAMES: build(nm)
