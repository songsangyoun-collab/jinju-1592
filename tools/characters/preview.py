# 만든 GLB 를 앞·옆·얼굴로 렌더링해 확인합니다. blender -b --python preview.py -- 결과.png a.glb b.glb ...
import sys, bpy
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; out, files = a[0], a[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene; n = len(files)
COL = {'top': (.82, .76, .62, 1), 'bottom': (.7, .66, .56, 1), 'hair': (.012, .01, .009, 1), 'collar': (.45, .04, .08, 1), 'ribbon': (.45, .04, .08, 1), 'beard': (.012, .01, .009, 1), 'shoe': (.08, .06, .05, 1)}
for i, f in enumerate(files):
    for col, (rot, dx) in enumerate([(0, 0), (.9, .95)]):
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f); new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.parent is None: o.location.x += i * 1.95 + dx; o.rotation_mode = 'XYZ'; o.rotation_euler.z += rot
for m in bpy.data.materials:
    if m.name.split('.')[1:2] == ['body'] and m.use_nodes:  # 피부는 불투명
        i = m.node_tree.nodes['Principled BSDF'].inputs['Alpha']; [m.node_tree.links.remove(l) for l in list(i.links)]; i.default_value = 1
    k = m.name.split('.')[0]
    if k in COL and m.use_nodes: m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = COL[k]; m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .85
cx = (n * 1.95 - 1) / 2
for p, e in [((cx - 3, -4, 3.5), 350), ((cx + 4, -3, 2), 150)]:
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = 2; o = bpy.data.objects.new('l', l); o.location = p; s.collection.objects.link(o); o.rotation_euler = (Vector((cx, 0, 1)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.6, .7, .8, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = .7
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.rotation_euler = (1.5708, 0, 0)
s.render.engine = 'BLENDER_EEVEE_NEXT'; s.eevee.taa_render_samples = 16
cam.location = (cx, -6, .88); cam.data.ortho_scale = max(n * 1.95, 1.9); s.render.resolution_x = 1500; s.render.resolution_y = int(1500 * 1.9 / cam.data.ortho_scale); s.render.filepath = out; bpy.ops.render.render(write_still=True)
