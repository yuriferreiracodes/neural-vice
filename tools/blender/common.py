"""Shared helpers for the headless asset pipeline (Blender 3.4+)."""
import math
import sys

import bpy
from mathutils import Vector


def script_args():
    """Arguments after `--` on the blender command line."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def select_only(*objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def render_views(path_prefix, target_height, views=(("front", 0), ("side", 90), ("back", 180)), size=(360, 480)):
    """Quick Cycles CPU previews around the origin (character faces -Y)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.device = "CPU"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("w") if not scene.world else scene.world
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.45, 0.5, 0.6, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.2
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = target_height * 1.15
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for name, deg in views:
        a = math.radians(deg)
        cam.location = Vector((math.sin(a) * 6, -math.cos(a) * 6, target_height / 2))
        cam.rotation_euler = (math.radians(90), 0, a)
        scene.render.filepath = f"{path_prefix}_{name}.png"
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
