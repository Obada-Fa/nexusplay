"""Renders the hunters, the ghost and the battery as one sprite atlas (colour + light data).
Run: blender -b --factory-startup --python art/ghost/cast.py
Atlas: 4 x 3 sheets (hunter 0-7, ghost, props). A sheet has 8 frames across (idle, walk 1-6, scared; for the ghost
float 0-5, grab, burnt) and 8 headings down (45 degrees apart, first one to the right, then toward the viewer).
models/hunter<0-7>.glb and models/ghost.glb replace the simple figures; an animated GLB may carry actions whose names
contain idle, walk, scared (hunters) or float, grab, hurt (ghost)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

CW, CH, UNIT = 96, 120, 1.9            # cell in pixels, and how many floor tiles wide it is
TILT = math.radians(40)                # flatter than the house camera, so faces and hats are easy to read
SX, SY = 4, 3
scene = reset(); random.seed(2)
TEAM = "#ff00ff"                       # recoloured per player in the game
team, team2 = mat("team", "#ff00ff", 0.8), mat("team2", "#b000b0", 0.8)
shoe, trouser, eye, white = mat("shoe", "#2a2024", 0.6), mat("trouser", "#3a4256", 0.85), mat("eye", "#15121a", 0.2), mat("white", "#f1ede2", 0.5)
torch, lens = mat("torch", "#c9a227", 0.35), mat("lens", "#fff6d0", 0.2)
SKINS = ["#f0c29a", "#8a5636", "#e3a878", "#f5d0b0", "#6e4329", "#d99b6c", "#a86f48", "#f2c6a4"]
HAIRS = ["#3b2418", "#1d1512", "#a8512a", "#d9b04a", "#17130f", "#5a3a20", "#2b1a12", "#8a3a22"]


def limb(m, a, b, r, r2=None):
    """A rounded stick between two points (x forward, y to the right hand side, z up)."""
    a, b = Vector(a), Vector(b); d = b - a
    o = cyl(m, 0, 0, 0, r, d.length, r2, verts=16); o.location = ((a + b) / 2).to_tuple(); o.location.y *= -1
    o.rotation_euler = Vector((d.x, -d.y, d.z)).to_track_quat("Z", "Y").to_euler()
    return [o, ball(m, b.x, b.y, b.z, r if r2 is None else r2), ball(m, a.x, a.y, a.z, r)]


def hunter(look, frame):
    skin, hair = mat(f"skin{look}", SKINS[look], 0.6), mat(f"hair{look}", HAIRS[look], 0.8)
    walk = 1 <= frame <= 6; ph = (frame - 1) / 6 * math.tau if walk else 0; sw = math.sin(ph) if walk else 0; bob = abs(math.cos(ph)) * 0.05 if walk else 0
    scared = frame == 7
    for s in (-1, 1):
        k = sw * s * 0.2; lift = max(0, math.cos(ph) * s) * 0.1 if walk else 0
        limb(trouser, (0, s * 0.13, 0.42 + bob), (k, s * 0.14, 0.14 + lift), 0.095, 0.08); ball(shoe, k + 0.05, s * 0.14, 0.08 + lift, 0.1, 1.45, 0.95, 0.75)
    z = bob - (0.05 if scared else 0)
    cyl(team, 0, 0, 0.36 + z, 0.29, 0.46, 0.2); ball(team, 0, 0, 0.8 + z, 0.21, 1, 1.1, 0.7); cyl(team2, 0, 0, 0.36 + z, 0.3, 0.06, 0.295); ball(team2, 0.05, 0, 0.88 + z, 0.17, 1.1, 1.15, 0.45)
    for i in range(3): ball(torch, 0.24 - i * 0.02, 0, 0.46 + i * 0.12 + z, 0.025)
    # Arms: the right one points the flashlight forward
    if scared:
        for s in (-1, 1): limb(team, (0, s * 0.22, 0.76 + z), (0.12, s * 0.42, 1.12 + z), 0.075, 0.065); ball(skin, 0.13, s * 0.44, 1.2 + z, 0.08)
    else:
        limb(team, (0, 0.22, 0.75 + z), (0.3, 0.27, 0.66 + z), 0.075, 0.065); ball(skin, 0.36, 0.27, 0.66 + z, 0.075)
        cyl(torch, 0.44, 0.27, 0.68 + z, 0.05, 0.26, axis="x"); cyl(torch, 0.58, 0.27, 0.68 + z, 0.05, 0.1, 0.085, axis="x"); cyl(lens, 0.635, 0.27, 0.68 + z, 0.075, 0.015, axis="x")
        limb(team, (0, -0.22, 0.75 + z), (-sw * 0.2 + 0.05, -0.34, 0.5 + z), 0.075, 0.065); ball(skin, -sw * 0.2 + 0.07, -0.35, 0.44 + z, 0.075)
    h = 1.2 + z; ball(skin, 0, 0, h, 0.34, 1, 1.02, 0.95); ball(skin, 0.33, 0, h - 0.05, 0.05)
    for s in (-1, 1):
        r = 0.075 if scared else 0.055
        ball(white, 0.285, s * 0.12, h + 0.03, r * 1.25, 0.6, 1, 1.25); ball(eye, 0.325, s * 0.12, h + 0.03, r * (0.5 if scared else 0.85), 0.6, 1, 1.25); ball(skin, 0, s * 0.335, h - 0.02, 0.07, 0.8, 0.5, 1)
    if scared: ball(eye, 0.31, 0, h - 0.16, 0.06, 0.5, 1, 1.2)
    else: ball(mat("mouth", "#8a3a34"), 0.315, 0, h - 0.15, 0.045, 0.4, 1.3, 0.4)
    t = h + 0.12
    if look != 6: ball(hair, -0.05, 0, h + 0.05, 0.35, 0.98, 1.04, 0.98)
    if look == 0: m, b = mat("felt", "#8a6a45", 0.9), mat("band", "#2f2620"); cyl(m, 0, 0, t + 0.08, 0.5, 0.035, 0.47); cyl(m, 0, 0, t + 0.1, 0.32, 0.27, 0.25); cyl(b, 0, 0, t + 0.11, 0.325, 0.07, 0.315)
    elif look == 1:
        for s in (-1, 1): ball(hair, -0.05, s * 0.42, h + 0.05, 0.14); ball(hair, -0.05, s * 0.5, h - 0.12, 0.12); ball(team, -0.05, s * 0.34, h + 0.12, 0.07)
        ball(hair, 0.12, 0, h + 0.2, 0.24, 1, 1.15, 0.6)
    elif look == 2: cyl(team, 0, 0, t - 0.02, 0.36, 0.12, 0.36); ball(team2, 0, 0, t + 0.09, 0.345, 1, 1, 0.85); ball(white, 0, 0, t + 0.43, 0.1)
    elif look == 3: ball(team, 0, 0, t + 0.02, 0.36, 1, 1, 0.75); ball(team2, 0.3, 0, t + 0.04, 0.26, 1.1, 0.95, 0.12)
    elif look == 4: ball(hair, -0.05, 0, t + 0.3, 0.17); cyl(team, 0, 0, t + 0.0, 0.352, 0.07, 0.345)
    elif look == 5: m = mat("witch", "#33283f", 0.9); cyl(m, 0, 0, t + 0.06, 0.52, 0.03, 0.5); cyl(m, 0, 0, t + 0.08, 0.31, 0.55, 0.02); cyl(team, 0, 0, t + 0.09, 0.315, 0.08, 0.285)
    elif look == 6:
        for i in range(34): a, b = i * 2.399, math.acos(1 - 1.15 * (i + 0.5) / 34); ball(hair, -0.05 + 0.36 * math.sin(b) * math.cos(a), 0.37 * math.sin(b) * math.sin(a), h + 0.08 + 0.36 * math.cos(b), 0.12)
        cyl(team, 0, 0, t - 0.02, 0.362, 0.07, 0.355)
    elif look == 7: m = mat("pith", "#d3c29a", 0.8); ball(m, 0, 0, t + 0.04, 0.37, 1, 1, 0.75); cyl(m, 0, 0, t + 0.01, 0.5, 0.05, 0.36); cyl(team, 0, 0, t + 0.06, 0.375, 0.06, 0.365)


def ghost(_, frame):
    grab, hurt = frame == 6, frame == 7; ph = frame / 6 * math.tau if frame < 6 else 0
    sheet = mat("sheet", "#dfe9f2", 0.7)
    bm = bmesh.new(); rings, seg = 22, 64; vs = []
    for i in range(rings + 1):
        k = i / rings; z = 1.62 * k + 0.1
        r = 0.4 * math.sqrt(max(0, 1 - max(0, (k - 0.62) / 0.38) ** 2)) * (1 + 0.42 * (1 - min(1, k / 0.62)) ** 1.6)
        row = []
        for j in range(seg):
            a = j / seg * math.tau; w = (1 - k) ** 2
            rr = r * (1 + 0.16 * w * math.sin(a * 7 + ph)); lean = (0.5 if grab else 0) * k ** 1.5 - 0.42 * w - (0.3 if grab else 0) * w
            row.append(bm.verts.new((math.cos(a) * rr + lean, math.sin(a) * rr, z + 0.13 * w * math.sin(a * 5 - ph * 1.0))))
        vs.append(row)
    for i in range(rings):
        for j in range(seg): bm.faces.new((vs[i][j], vs[i][(j + 1) % seg], vs[i + 1][(j + 1) % seg], vs[i + 1][j]))
    _add_smooth(sheet, bm)
    fx = 0.36 + (0.3 if grab else 0); z = 1.24
    for s in (-1, 1):
        if hurt:
            for k in (-1, 1): o = box(eye, fx + 0.02, s * 0.16, z - 0.03, 0.05, 0.22, 0.05, 0.02); o.rotation_euler = (k * 0.8, 0, 0)
        else: ball(eye, fx - 0.02, s * 0.15, z, 0.105, 0.55, 0.9, 1.45 if not grab else 1.1); ball(white, fx + 0.035, s * 0.15 + 0.03, z + 0.06, 0.025)
        if grab: limb(sheet, (0.2, s * 0.32, 0.95), (0.85, s * 0.26, 1.05), 0.12, 0.08)
        else: limb(sheet, (0.1, s * 0.36, 0.95), (0.3, s * (0.56 + 0.04 * math.sin(ph)), 0.86 + 0.06 * math.sin(ph) + (0.35 if hurt else 0)), 0.11, 0.075)
    ball(eye, fx + (0.05 if grab else 0.03), 0, z - 0.27, 0.11 if grab else 0.055, 0.5, 1, 1.7 if grab else 1.1)


def _add_smooth(m, bm):
    from common import _add
    return _add(m, bm, 0, 0, 0, 0, (0, 0, 0), True)


def battery(_, frame):
    cyl(mat("cell", "#2f3a33", 0.35), 0, 0, 0.3, 0.17, 0.4); cyl(mat("copper", "#e08a2f", 0.3), 0, 0, 0.6, 0.172, 0.16); cyl(mat("tip", "#d8d8d8", 0.3), 0, 0, 0.76, 0.07, 0.06)
    for w, h in ((0.14, 0.04), (0.04, 0.14)): box(mat("plus", "#f7e27a", 0.5), 0.165, 0, 0.45 - h / 2 + 0.02, 0.03, w, h, 0.005)


def glb_frames(path, frames):
    """Bakes a model's poses into still copies, one collection per frame. Meshy faces +Y toward the viewer after import."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]
    arm = next((o for o in new if o.type == "ARMATURE"), None); acts = [a for a in bpy.data.actions if a.frame_range[1] - a.frame_range[0] > 1]; out = []
    meshes = [o for o in new if o.type == "MESH" and not o.name.startswith("Icosphere")]
    for f, (names, k) in enumerate(frames):
        act = next((a for n in names for a in acts if n in a.name.lower()), acts[0] if acts and names[0] in ("walk", "float") else None)
        if arm and act:
            arm.animation_data_create(); arm.animation_data.action = act
            if act.slots: arm.animation_data.action_slot = act.slots[0]
            r = act.frame_range; scene.frame_set(int(r[0] + (r[1] - r[0]) * k))
        elif arm and arm.animation_data: arm.animation_data.action = None; scene.frame_set(1)
        dg = bpy.context.evaluated_depsgraph_get(); objs = []
        for m in meshes:
            me = bpy.data.meshes.new_from_object(m.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(m.matrix_world); objs.append(bpy.data.objects.new("pose", me))
        out.append(objs)
    pts = [v.co for o in out[0] for v in o.data.vertices]; h = max(p.z for p in pts) - min(p.z for p in pts); s = 1.72 / h; lo = min(p.z for p in pts); mx = sum(p.x for p in pts) / len(pts); my = sum(p.y for p in pts) / len(pts)
    from mathutils import Matrix
    fit = Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Scale(s, 4) @ Matrix.Translation((-mx, -my, -lo))
    for objs in out:
        for o in objs: o.data.transform(fit)
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
    return out


right, up = Vector((1, 0, 0)), Vector((0, math.sin(TILT), math.cos(TILT)))
cell_w, cell_h = UNIT, UNIT * CH / CW
COLS, ROWS = SX * 8, SY * 8
HF = [(("idle",), 0)] + [(("walk", "run"), i / 6) for i in range(6)] + [(("scared", "hurt", "hit", "fear"), 0.4)]
GF = [(("float", "idle", "walk"), i / 6) for i in range(6)] + [(("grab", "attack"), 0.5), (("hurt", "hit"), 0.4)]
sheets = [(hunter, i, model(f"hunter{i}"), HF) for i in range(8)] + [(ghost, 0, model("ghost"), GF), (battery, 0, model("battery"), None)]
for si, (build, look, path, frames) in enumerate(sheets):
    baked = glb_frames(path, frames) if path and frames else None
    for f in range(8):
        col = bpy.data.collections.new(f"s{si}f{f}")
        if baked: made = baked[f]
        elif path:
            before = set(bpy.data.objects); place_model(path, 0, 0, 0.6, 0.6, 0.8); made = [o for o in bpy.data.objects if o not in before]
        else:
            before = set(scene.collection.objects); build(look, f); made = [o for o in scene.collection.objects if o not in before]
        for o in made:
            col.objects.link(o)
            if o.name in scene.collection.objects: scene.collection.objects.unlink(o)
        for d in range(8):
            e = bpy.data.objects.new("i", None); e.instance_type = "COLLECTION"; e.instance_collection = col
            cx, cy = (si % SX) * 8 + f, (si // SX) * 8 + d
            # Feet sit 82 % down the cell
            e.location = right * ((cx + 0.5 - COLS / 2) * cell_w) + up * ((ROWS / 2 - cy - 0.82) * cell_h)
            if build is ghost: e.scale = (0.84, 0.84, 0.84)
            e.rotation_euler = (0, 0, -(d * math.pi / 4) if build is not battery else -math.pi / 2 - f * math.pi / 4); scene.collection.objects.link(e)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = "ORTHO"; cam.data.sensor_fit = "HORIZONTAL"; cam.data.ortho_scale = COLS * cell_w; cam.data.clip_end = 300
cam.location = (0, -100 * math.cos(TILT), 100 * math.sin(TILT)); cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
scene.render.resolution_x, scene.render.resolution_y = COLS * CW, ROWS * CH
w = scene.world; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
L = render_layers(scene, "cast", 20, True)
a = np.clip(L["rgba"][:, :, 3:4], 0, 1); n = L["normal"] / np.maximum(np.linalg.norm(L["normal"], axis=2, keepdims=True), 1e-6)
c = L["color"] / np.maximum(a, 1e-3) if L["color"].max() <= 1.01 else L["color"]
c = np.clip(c, 0, 1); lo = np.minimum(c[:, :, 0:1], c[:, :, 2:3]); hi = c.max(axis=2, keepdims=True)
m = np.clip(((lo - c[:, :, 1:2]) / np.maximum(hi, 1e-3) - 0.45) * 2.5, 0, 1) * (hi > 0.12)
c = c * (1 - m) + lo * m; ao = 0.45 + 0.55 * np.clip(L["ao"] / np.maximum(a, 1e-3), 0, 1)
save("cast-color", np.concatenate([srgb(c * ao), a], axis=2))
save("cast-data", np.concatenate([n[:, :, 0:1] * 0.5 + 0.5, -n[:, :, 1:2] * 0.5 + 0.5, m], axis=2) * (a > 0.01))
print("GHOST cast", scene.render.resolution_x, scene.render.resolution_y, "team pixels", int((m > 0.5).sum()))
