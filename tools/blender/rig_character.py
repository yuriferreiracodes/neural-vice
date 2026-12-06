"""
Stage 2: rig and animate a prepared T-pose character, export a game-ready GLB.

Joint positions are measured from the mesh itself (slices through limbs and
torso), so any roughly human T-pose character works. Animations are authored
procedurally: idle, walk and run loops in the GTA-era style.

Usage: blender -b --python rig_character.py -- <in.blend> <out.glb> <preview_prefix>
           [--idle relaxed|crossed] [--portrait <out.png>]

  --idle crossed   the idle loop stands with folded arms (a stern NPC)
  --portrait       also renders a square head-and-shoulders PNG for the dialogue UI
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.append(os.path.dirname(__file__))
from common import render_views, script_args, select_only  # noqa: E402

args = script_args()
src, out_glb, preview = args[:3]
opts = dict(zip(args[3::2], args[4::2]))
IDLE_STYLE = opts.get("--idle", "relaxed")
PORTRAIT = opts.get("--portrait")
assert IDLE_STYLE in ("relaxed", "crossed"), IDLE_STYLE
bpy.ops.wm.open_mainfile(filepath=src)
body = bpy.data.objects["Character"]
body.data.validate(clean_customdata=False)
V = [body.matrix_world @ v.co for v in body.data.vertices]
E = [(V[e.vertices[0]], V[e.vertices[1]]) for e in body.data.edges]
H = max(v.z for v in V)
k = H / 1.8  # proportions below are for a 1.8 m human
AXIS = {"x": 0, "y": 1, "z": 2}


def section(axis, value, keep=lambda p: True):
    """Points where mesh edges cross the plane axis=value (a true cross-section)."""
    i = AXIS[axis]
    pts = []
    for a, b in E:
        lo, hi = (a, b) if a[i] <= b[i] else (b, a)
        if lo[i] <= value <= hi[i] and hi[i] > lo[i]:
            t = (value - lo[i]) / (hi[i] - lo[i])
            p = lo.lerp(hi, t)
            if keep(p):
                pts.append(p)
    return pts


def center(pts):
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return (lo + hi) / 2


# ---- landmarks ------------------------------------------------------------
reach = max(abs(v.x) for v in V)

# Crotch: highest horizontal section where nothing crosses the centre line.
crotch = 0.46 * H
z = 0.58 * H
while z > 0.3 * H:
    if not section("z", z, lambda p: abs(p.x) < 0.01 * k):
        crotch = z
        break
    z -= 0.004

joints = {}
for side, sx in (("L", 1), ("R", -1)):
    def leg(zc):
        return center(section("z", zc, lambda p: sx * p.x > 0.005))

    hip_z = crotch + 0.07 * k
    ankle_z = 0.08 * k
    thigh = leg(crotch - 0.05 * k)
    ankle = leg(ankle_z + 0.04 * k)
    knee_z = ankle_z + 0.52 * (hip_z - ankle_z)
    knee = leg(knee_z)
    foot = [v for v in V if sx * v.x > 0.01 and v.z < 0.06 * k]
    toe_y = min(v.y for v in foot)
    joints[f"hip{side}"] = Vector((thigh.x * 0.9, thigh.y, hip_z))
    joints[f"knee{side}"] = Vector((knee.x, knee.y - 0.01 * k, knee_z))
    joints[f"ankle{side}"] = Vector((ankle.x, ankle.y + 0.015 * k, ankle_z))
    joints[f"toe{side}"] = Vector((ankle.x, toe_y + 0.03 * k, 0.025 * k))

    def arm(xc):
        return center(section("x", sx * xc, lambda p: p.z > 0.65 * H))

    shoulder_x = 0.175 * k
    wrist_x = reach - 0.19 * k
    sh = arm(0.27 * k)
    wr = arm(wrist_x)
    el_x = shoulder_x + 0.53 * (wrist_x - shoulder_x)
    el = arm(el_x)
    joints[f"shoulder{side}"] = Vector((sx * shoulder_x, sh.y, sh.z))
    joints[f"elbow{side}"] = Vector((sx * el_x, el.y + 0.01 * k, el.z))
    joints[f"wrist{side}"] = Vector((sx * wrist_x, wr.y, wr.z))
    joints[f"hand{side}"] = Vector((sx * (reach - 0.02 * k), wr.y, wr.z))
    joints[f"clav{side}"] = Vector((sx * 0.03 * k, sh.y, sh.z + 0.01 * k))

shoulder_z = (joints["shoulderL"].z + joints["shoulderR"].z) / 2


def torso(zc):
    c = center(section("z", zc, lambda p: abs(p.x) < 0.12 * k))
    return Vector((0, c.y, zc))


joints["pelvis"] = torso(crotch + 0.06 * k)
joints["spine"] = torso(crotch + 0.2 * k)
joints["chest"] = torso(crotch + 0.36 * k)
joints["neck"] = torso(shoulder_z + 0.04 * k)
joints["head"] = torso(shoulder_z + 0.13 * k)
joints["top"] = Vector((0, joints["head"].y, H))
for name, p in joints.items():
    print(f"[rig] {name:10s} {p.x:+.3f} {p.y:+.3f} {p.z:+.3f}")

# ---- armature -------------------------------------------------------------
arm_data = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Rig", arm_data)
bpy.context.scene.collection.objects.link(rig)
select_only(rig)
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones


def bone(name, head, tail, parent=None, connect=False):
    b = eb.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = eb[parent]
        b.use_connect = connect
    return b


bone("Hips", joints["pelvis"], joints["spine"])
bone("Spine", joints["spine"], joints["chest"], "Hips", True)
bone("Chest", joints["chest"], joints["neck"], "Spine", True)
bone("Neck", joints["neck"], joints["head"], "Chest", True)
bone("Head", joints["head"], joints["top"], "Neck", True)
for s in ("L", "R"):
    bone(f"Shoulder.{s}", joints[f"clav{s}"], joints[f"shoulder{s}"], "Chest")
    bone(f"UpperArm.{s}", joints[f"shoulder{s}"], joints[f"elbow{s}"], f"Shoulder.{s}", True)
    bone(f"LowerArm.{s}", joints[f"elbow{s}"], joints[f"wrist{s}"], f"UpperArm.{s}", True)
    bone(f"Hand.{s}", joints[f"wrist{s}"], joints[f"hand{s}"], f"LowerArm.{s}", True)
    bone(f"UpperLeg.{s}", joints[f"hip{s}"], joints[f"knee{s}"], "Hips")
    bone(f"LowerLeg.{s}", joints[f"knee{s}"], joints[f"ankle{s}"], f"UpperLeg.{s}", True)
    bone(f"Foot.{s}", joints[f"ankle{s}"], joints[f"toe{s}"], f"LowerLeg.{s}", True)
for b in eb:
    b.roll = 0
bpy.ops.object.mode_set(mode="OBJECT")

# ---- skinning -------------------------------------------------------------
select_only(body, rig, active=rig)
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
unweighted = sum(1 for v in body.data.vertices if not any(g.weight > 0.01 for g in v.groups))
print(f"[rig] vertices without weights: {unweighted}/{len(body.data.vertices)}")
if unweighted:
    # Bone heat failed somewhere: give those vertices to the nearest bone.
    rest = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in arm_data.bones}

    def seg_dist(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        return (a + ab * t - p).length

    for v in body.data.vertices:
        if any(g.weight > 0.01 for g in v.groups):
            continue
        p = body.matrix_world @ v.co
        name = min(rest, key=lambda n: seg_dist(p, *rest[n]))
        body.vertex_groups[name].add([v.index], 1.0, "REPLACE")

# glTF skins carry at most 4 influences per vertex.
select_only(body)
bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

# ---- animation ------------------------------------------------------------
FPS = 30
scene = bpy.context.scene
scene.render.fps = FPS
pb = rig.pose.bones
rest_q = {b.name: b.matrix_local.to_quaternion() for b in arm_data.bones}
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def aa(axis, angle):
    return Quaternion(axis, angle)


def set_rot(name, q_arm):
    """Rotation given in armature-space axes, relative to the parent."""
    r = rest_q[name]
    pb[name].rotation_quaternion = r.inverted() @ q_arm @ r


def set_loc(name, d_arm):
    pb[name].location = rest_q[name].inverted() @ d_arm


def arms(lower, swing_l, swing_r, elbow_l, elbow_r, shrug=0.0):
    # Lower from T-pose (about Y), then swing forward/back (about X; negative = forward).
    set_rot("Shoulder.L", aa(Y, 0.12 + shrug))
    set_rot("Shoulder.R", aa(Y, -0.12 - shrug))
    set_rot("UpperArm.L", aa(X, swing_l) @ aa(Y, lower) @ aa(X, -0.0))
    set_rot("UpperArm.R", aa(X, swing_r) @ aa(Y, -lower))
    set_rot("LowerArm.L", aa(Z, -elbow_l))
    set_rot("LowerArm.R", aa(Z, elbow_r))
    set_rot("Hand.L", aa(Y, 0.15))
    set_rot("Hand.R", aa(Y, -0.15))


def legs(thigh_l, thigh_r, knee_l, knee_r, foot_l, foot_r):
    set_rot("UpperLeg.L", aa(X, thigh_l))
    set_rot("UpperLeg.R", aa(X, thigh_r))
    set_rot("LowerLeg.L", aa(X, knee_l))
    set_rot("LowerLeg.R", aa(X, knee_r))
    set_rot("Foot.L", aa(X, foot_l))
    set_rot("Foot.R", aa(X, foot_r))


def key_all(frame):
    for b in pb:
        b.keyframe_insert("rotation_quaternion", frame=frame)
        if b.name == "Hips":
            b.keyframe_insert("location", frame=frame)


def reset_pose():
    for b in pb:
        b.rotation_mode = "QUATERNION"
        b.rotation_quaternion = Quaternion()
        b.location = Vector()


def locomotion_pose(ph, thigh_amp, knee_base, knee_amp, arm_swing, elbow, lean, bob, twist):
    """ph in [0,1): 0 = left foot planted in front."""
    c, s = math.cos(2 * math.pi * ph), math.sin(2 * math.pi * ph)
    tl, tr = -thigh_amp * c, thigh_amp * c
    # Knee flexes during the leg's swing phase (left swings for ph in 0.5..1).
    kl = knee_base + knee_amp * max(0.0, -s) + 0.12 * max(0.0, math.sin(4 * math.pi * ph)) * (s > 0)
    kr = knee_base + knee_amp * max(0.0, s) + 0.12 * max(0.0, math.sin(4 * math.pi * ph)) * (s < 0)
    legs(tl, tr, kl, kr, -(tl + kl) * 0.75, -(tr + kr) * 0.75)
    arms(1.3, arm_swing * c, -arm_swing * c, elbow + 0.25 * elbow * max(0.0, -c), elbow + 0.25 * elbow * max(0.0, c))
    set_loc("Hips", Vector((0, 0, -bob * (0.5 + 0.5 * math.cos(4 * math.pi * ph)))))
    # Yaw (about Z; the character faces -Y, so a negative angle brings the left side forward).
    # The pelvis turns with the forward leg, the shoulders turn the other way with the arm
    # swing (half as much), and the neck cancels the sum so the head keeps looking ahead.
    pelvis = -twist * c
    set_rot("Hips", aa(Z, pelvis))
    set_rot("Spine", aa(X, lean) @ aa(Z, -0.75 * pelvis))  # torso so far: +0.25
    set_rot("Chest", aa(Z, -0.75 * pelvis))  # shoulders: -0.5 of the pelvis
    set_rot("Neck", aa(X, -lean * 0.6) @ aa(Z, 0.5 * pelvis))  # head: 0


def idle_pose(ph):
    breath = math.sin(2 * math.pi * ph)
    sway = math.sin(2 * math.pi * ph + 0.6)
    legs(0.0, 0.0, 0.04, 0.04, -0.04, -0.04)
    set_rot("UpperLeg.L", aa(Y, -0.04))
    set_rot("UpperLeg.R", aa(Y, 0.04))
    arms(1.33, 0.04 * breath, 0.04 * breath, 0.18, 0.18, 0.015 * breath)
    set_loc("Hips", Vector((0.008 * sway, 0, -0.004 + 0.003 * breath)))
    set_rot("Hips", aa(Y, 0.015 * sway))
    set_rot("Spine", aa(Y, -0.015 * sway))
    set_rot("Chest", aa(X, -0.02 * breath))
    set_rot("Neck", aa(Z, 0.04 * math.sin(2 * math.pi * ph * 0.5)))


# Rest directions of the arm bones and their elbow hinge (positive angle = bend forward).
ARM_REST = {
    s: {
        "upper": (arm_data.bones[f"UpperArm.{s}"].tail_local - arm_data.bones[f"UpperArm.{s}"].head_local).normalized(),
        "hinge": -Z if s == "L" else Z,
    }
    for s in ("L", "R")
}


def frame_rotation(a0, b0, a1, b1):
    """Rotation taking the orthonormal frame built from (a0, b0) onto the one from (a1, b1)."""

    def basis(a, b):
        a = a.normalized()
        c = a.cross(b).normalized()
        b = c.cross(a)
        return Matrix((a, b, c)).transposed()

    return (basis(a1, b1) @ basis(a0, b0).transposed()).to_quaternion()


def aim_arm(s, upper_dir, fore_dir, shoulder_q):
    """Point the upper arm along upper_dir and the forearm along fore_dir (armature space),
    bending only at the elbow hinge, like a real elbow."""
    rest = ARM_REST[s]
    d1, d2 = upper_dir.normalized(), fore_dir.normalized()
    hinge = d1.cross(d2).normalized()
    g_upper = frame_rotation(rest["upper"], rest["hinge"], d1, hinge)
    set_rot(f"Shoulder.{s}", shoulder_q)
    set_rot(f"UpperArm.{s}", shoulder_q.inverted() @ g_upper)
    set_rot(f"LowerArm.{s}", Quaternion(rest["hinge"], d1.angle(d2)))


def crossed_idle_pose(ph):
    """Arms folded across the chest, weight on one leg, slow breathing and a wary head turn."""
    breath = math.sin(2 * math.pi * ph)
    sway = math.sin(2 * math.pi * ph + 0.6)
    look = math.sin(2 * math.pi * ph) * 0.5 + math.sin(4 * math.pi * ph + 1.0) * 0.5
    # Feet a little apart, a stern stance.
    legs(0.0, 0.0, 0.03, 0.05, -0.03, -0.05)
    set_rot("UpperLeg.L", aa(Y, -0.045))
    set_rot("UpperLeg.R", aa(Y, 0.045))
    lift = 0.012 * breath
    # Left forearm rides on top (further forward and higher), the right one tucks under it.
    aim_arm("L", Vector((0.22, -0.62, -1)), Vector((-1, -0.52, 0.16 + lift)), aa(Y, 0.1))
    aim_arm("R", Vector((-0.22, -0.54, -1)), Vector((1, -0.4, 0.06 + lift)), aa(Y, -0.1))
    set_rot("Hand.L", aa(Z, -0.25))
    set_rot("Hand.R", aa(Z, 0.35))
    set_loc("Hips", Vector((0.01 + 0.006 * sway, 0, -0.004 + 0.002 * breath)))
    set_rot("Hips", aa(Y, 0.02 + 0.01 * sway))
    set_rot("Spine", aa(Y, -0.02 - 0.01 * sway) @ aa(X, 0.03))
    set_rot("Chest", aa(X, -0.03 - 0.02 * breath))
    set_rot("Neck", aa(Z, 0.12 * look) @ aa(X, -0.05))


def make_action(name, seconds, pose_fn):
    reset_pose()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = act
    n = round(seconds * FPS)
    for f in range(n + 1):
        reset_pose()
        pose_fn((f % n) / n)
        key_all(f)
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, act)
    rig.animation_data.action = None
    return act


# Speeds the clips are authored for (m/s at timeScale 1), mirrored in rig.ts.
make_action("idle", 4.0 if IDLE_STYLE == "crossed" else 3.0, crossed_idle_pose if IDLE_STYLE == "crossed" else idle_pose)
make_action("walk", 1.0, lambda ph: locomotion_pose(ph, 0.42, 0.08, 0.72, 0.38, 0.3, 0.04, 0.025, 0.035))
make_action("run", 0.66, lambda ph: locomotion_pose(ph, 0.72, 0.25, 1.35, 0.7, 1.35, 0.2, 0.05, 0.1))

# ---- export ---------------------------------------------------------------
select_only(body, rig, active=rig)
img = next(n.image for n in body.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
img.file_format = "JPEG"
bpy.ops.export_scene.gltf(
    filepath=out_glb,
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_force_sampling=True,
    export_frame_step=1,
    export_image_format="JPEG",
    export_jpeg_quality=88,
    export_skins=True,
    export_morph=False,
    export_cameras=False,
    export_lights=False,
)
print(f"[rig] exported {out_glb} ({os.path.getsize(out_glb) // 1024} KiB)")

# ---- previews: rest, walk contact/passing, run --------------------------------
for act_name, frames in (("walk", (0, 7)), ("run", (0, 5)), ("idle", (0, 30))):
    rig.animation_data.action = bpy.data.actions[act_name]
    for f in frames:
        scene.frame_set(f)
        # "back" is what the game camera sees most of the time.
        views = (("front", 0), ("side", 90), ("three4", 35), ("back", 180))
        render_views(f"{preview}_{act_name}{f}", H, views=views, size=(300, 400))


# ---- portrait for the dialogue UI -------------------------------------------
def render_portrait(path):
    rig.animation_data.action = bpy.data.actions["idle"]
    scene.frame_set(0)
    head = rig.matrix_world @ rig.pose.bones["Head"].head
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.render.resolution_x = scene.render.resolution_y = 256
    scene.render.film_transparent = True
    sun = bpy.data.objects.new("key", bpy.data.lights.new("key", "SUN"))
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(55), 0, math.radians(-35))
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new("portrait")
    cam_data.lens = 85
    cam = bpy.data.objects.new("portrait", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    a = math.radians(18)  # slight three-quarter view
    target = head + Vector((0, 0, 0.02 * k))
    cam.location = target + Vector((math.sin(a), -math.cos(a), 0.06)) * 1.7 * k
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"[rig] portrait {path}")


if PORTRAIT:
    render_portrait(PORTRAIT)
