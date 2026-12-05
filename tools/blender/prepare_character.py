"""
Stage 1: turn a dense AI-generated character mesh into a PS2-budget mesh.

  import GLB -> scale to height, feet on the ground -> weld -> decimate
  -> fresh UV unwrap -> bake the original colour texture onto it -> save .blend

Usage: blender -b --python prepare_character.py -- <in.glb> <out.blend> <height_m> <target_tris> <tex_px> <preview_prefix>
"""
import os
import sys

import bpy
import bmesh

sys.path.append(os.path.dirname(__file__))
from common import clear_scene, render_views, script_args, select_only  # noqa: E402

src, out_blend, height, target_tris, tex_px, preview = script_args()
height, target_tris, tex_px = float(height), int(target_tris), int(tex_px)

clear_scene()
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
select_only(*meshes)
if len(meshes) > 1:
    bpy.ops.object.join()
high = bpy.context.view_layer.objects.active
# Bake parent transforms (glTF importer adds a Y-up -> Z-up rotation) into the mesh.
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o.type == "EMPTY":
        bpy.data.objects.remove(o)

# Normalize: given height, feet at z=0, centred on the origin in X/Y.
xs = [v.co.x for v in high.data.vertices]
ys = [v.co.y for v in high.data.vertices]
zs = [v.co.z for v in high.data.vertices]
s = height / (max(zs) - min(zs))
cx, cy, z0 = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs)
for v in high.data.vertices:
    v.co.x = (v.co.x - cx) * s
    v.co.y = (v.co.y - cy) * s
    v.co.z = (v.co.z - z0) * s
high.data.update()
high.name = "High"
print(f"[prepare] source tris={sum(len(p.vertices) - 2 for p in high.data.polygons)}")

# Low-poly copy.
low = high.copy()
low.data = high.data.copy()
low.name = "Character"
bpy.context.scene.collection.objects.link(low)
select_only(low)
bm = bmesh.new()
bm.from_mesh(low.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
bm.to_mesh(low.data)
bm.free()
tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
dec = low.modifiers.new("dec", "DECIMATE")
dec.decimate_type = "COLLAPSE"
dec.ratio = min(1.0, target_tris / tris)
dec.use_symmetry = True
dec.symmetry_axis = "X"
bpy.ops.object.modifier_apply(modifier="dec")
bpy.ops.object.shade_smooth()
low.data.validate(clean_customdata=False)
print(f"[prepare] low tris={sum(len(p.vertices) - 2 for p in low.data.polygons)}")

# Fresh UVs for the low mesh.
while low.data.uv_layers:
    low.data.uv_layers.remove(low.data.uv_layers[0])
low.data.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.006)
bpy.ops.uv.pack_islands(margin=0.004)
bpy.ops.object.mode_set(mode="OBJECT")

# High material: route the colour texture into an emission shader so the bake
# captures the raw albedo (the source material is metallic, which would bake black).
for mat in high.data.materials:
    nt = mat.node_tree
    tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB")
    emit = nt.nodes.new("ShaderNodeEmission")
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

# Low material with the bake target.
img = bpy.data.images.new("character_albedo", tex_px, tex_px)
mat = bpy.data.materials.new("Character")
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Metallic"].default_value = 0
bsdf.inputs["Roughness"].default_value = 0.85
bsdf.inputs["Specular IOR Level"].default_value = 0.2
tex_node = nt.nodes.new("ShaderNodeTexImage")
tex_node.image = img
nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
nt.nodes.active = tex_node
low.data.materials.clear()
low.data.materials.append(mat)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 4
bake = scene.render.bake
bake.use_selected_to_active = True
bake.cage_extrusion = 0.03
bake.max_ray_distance = 0.08
bake.margin = 6
select_only(high, low, active=low)
bpy.ops.object.bake(type="EMIT")
img.filepath_raw = os.path.splitext(out_blend)[0] + "_albedo.png"
img.file_format = "PNG"
img.save()
img.pack()

bpy.data.objects.remove(high)
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
select_only(low)
render_views(preview, height)
print("[prepare] done")
