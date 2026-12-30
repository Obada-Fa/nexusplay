"""Shared by the Ghost House Blender scripts: materials, simple shapes, Meshy imports and the layered render."""
import bmesh, bpy, json, math, os
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
# Both can point somewhere else, to try models without touching the real ones.
OUT = os.environ.get("GHOST_OUT") or os.path.join(HERE, "out")
MODELS = os.environ.get("GHOST_MODELS") or os.path.join(HERE, "models")
HOUSE = json.load(open(os.path.join(ROOT, "src", "lib", "ghost", "house.json"), encoding="utf8"))
ELEV = math.radians(HOUSE["camera"]["elevation"])
os.makedirs(OUT, exist_ok=True)


def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1,)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"
    p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    s.cycles.device = "GPU"
    s.view_settings.view_transform = "Standard"
    s.world = bpy.data.worlds.new("w")
    return s


_mats = {}


def mat(name, color, rough=0.7, color2=None, kind=None, scale=1.0, emit=0):
    """A plain or procedural material. kind: noise, planks, parquet, checker, tiles, stripes, damask, marble."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    a, c = rgb(color), rgb(color2 or color)
    b.inputs["Base Color"].default_value = a
    if emit:
        b.inputs["Emission Color"].default_value = a
        b.inputs["Emission Strength"].default_value = emit
    if kind:
        geo = n.new("ShaderNodeNewGeometry")
        mp = n.new("ShaderNodeMapping")
        l.new(geo.outputs["Position"], mp.inputs["Vector"])
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs[6].default_value, mix.inputs[7].default_value = a, c
        fac = None
        if kind == "noise":
            t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 4 * scale; t.inputs["Detail"].default_value = 6
            l.new(mp.outputs[0], t.inputs["Vector"]); fac = t.outputs[0]
        elif kind in ("planks", "parquet", "tiles"):
            t = n.new("ShaderNodeTexBrick")
            w, h, mortar = {"planks": (2.6, 0.26, 0.012), "parquet": (0.9, 0.2, 0.01), "tiles": (0.5, 0.5, 0.02)}[kind]
            t.inputs["Scale"].default_value = 1; t.inputs["Brick Width"].default_value = w; t.inputs["Row Height"].default_value = h
            t.inputs["Mortar Size"].default_value = mortar; t.inputs["Bias"].default_value = 0
            if kind == "tiles": t.offset = 0
            t.inputs["Color1"].default_value, t.inputs["Color2"].default_value = a, c
            t.inputs["Mortar"].default_value = tuple(v * 0.25 for v in a[:3]) + (1,)
            if kind == "parquet": mp.inputs["Rotation"].default_value = (0, 0, math.pi / 4)
            l.new(mp.outputs[0], t.inputs["Vector"])
            g = n.new("ShaderNodeTexNoise"); g.inputs["Scale"].default_value = 3; g.inputs["Detail"].default_value = 8
            st = n.new("ShaderNodeMapping"); st.inputs["Scale"].default_value = (0.5, 7, 1)
            l.new(mp.outputs[0], st.inputs["Vector"]); l.new(st.outputs[0], g.inputs["Vector"])
            hsv = n.new("ShaderNodeHueSaturation"); mr = n.new("ShaderNodeMapRange")
            mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.3, 0.7
            mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.65, 1.25
            l.new(g.outputs[0], mr.inputs["Value"]); l.new(mr.outputs[0], hsv.inputs["Value"])
            l.new(t.outputs["Color"], hsv.inputs["Color"]); l.new(hsv.outputs[0], b.inputs["Base Color"])
        elif kind == "checker":
            t = n.new("ShaderNodeTexChecker"); t.inputs["Scale"].default_value = 2 * scale
            t.inputs["Color1"].default_value, t.inputs["Color2"].default_value = a, c
            mp.inputs["Location"].default_value = (0.001, 0.001, 0.13)
            l.new(mp.outputs[0], t.inputs["Vector"]); l.new(t.outputs[0], b.inputs["Base Color"])
        elif kind == "stripes":
            sep = n.new("ShaderNodeSeparateXYZ"); add = n.new("ShaderNodeMath"); w = n.new("ShaderNodeMath"); g = n.new("ShaderNodeMath")
            w.operation = "PINGPONG"; w.inputs[1].default_value = 0.11 * scale; g.operation = "GREATER_THAN"; g.inputs[1].default_value = 0.055 * scale
            l.new(mp.outputs[0], sep.inputs[0]); l.new(sep.outputs[0], add.inputs[0]); l.new(sep.outputs[1], add.inputs[1])
            l.new(add.outputs[0], w.inputs[0]); l.new(w.outputs[0], g.inputs[0]); fac = g.outputs[0]
        elif kind == "damask":
            t = n.new("ShaderNodeTexVoronoi"); t.inputs["Scale"].default_value = 5 * scale; t.inputs["Randomness"].default_value = 0
            r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.36, 0.42
            l.new(mp.outputs[0], t.inputs["Vector"]); l.new(t.outputs["Distance"], r.inputs[0]); fac = r.outputs[0]
        elif kind == "marble":
            t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 1.4; t.inputs["Detail"].default_value = 10; t.inputs["Distortion"].default_value = 2.5
            r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.45, 0.56
            ck = n.new("ShaderNodeTexChecker"); ck.inputs["Scale"].default_value = 1
            mp.inputs["Location"].default_value = (0.001, 0.001, 0.13)
            l.new(mp.outputs[0], t.inputs["Vector"]); l.new(mp.outputs[0], ck.inputs["Vector"]); l.new(t.outputs[0], r.inputs[0])
            ck.inputs["Color1"].default_value, ck.inputs["Color2"].default_value = a, c
            mu = n.new("ShaderNodeMix"); mu.data_type = "RGBA"; mu.blend_type = "MULTIPLY"; mu.inputs[0].default_value = 0.35
            l.new(ck.outputs[0], mu.inputs[6]); l.new(r.outputs[0], mu.inputs[7]); l.new(mu.outputs[2], b.inputs["Base Color"])
        if fac:
            l.new(fac, mix.inputs[0]); l.new(mix.outputs[2], b.inputs["Base Color"])
    _mats[name] = m
    return m


def _add(m, bm, x, y, z, bevel=0, rot=(0, 0, 0), smooth=False):
    """Turns a bmesh into an object without bpy.ops, which gets very slow with thousands of objects."""
    if bevel:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
        bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=2, profile=0.6, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new("m"); bm.to_mesh(me); bm.free(); me.materials.append(m)
    if smooth:
        me.polygons.foreach_set("use_smooth", [len(p.vertices) < 5 for p in me.polygons])
    o = bpy.data.objects.new("o", me); o.location = (x, -y, z); o.rotation_euler = rot
    bpy.context.scene.collection.objects.link(o)
    return o


def box(m, x, y, z, w, d, h, bevel=0.03, rot=0):
    """A box from its centre x/y, bottom z and size, in game axes (y grows to the viewer)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    return _add(m, bm, x, y, z + h / 2, min(bevel, w * 0.4, d * 0.4, h * 0.4), (0, 0, -rot))


def cyl(m, x, y, z, r, h, r2=None, bevel=0.015, axis="z", verts=32):
    rot = {"z": (0, 0, 0), "x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0)}[axis]
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else max(r2, 0.001), depth=h)
    return _add(m, bm, x, y, z + (h / 2 if axis == "z" else 0), 0, rot, True)


def ball(m, x, y, z, r, sx=1, sy=1, sz=1):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=r)
    o = _add(m, bm, x, y, z, 0, (0, 0, 0), True); o.scale = (sx, sy, sz)
    return o


def model(kind):
    """The Meshy model for this name, if somebody put models/<kind>.glb there."""
    p = os.path.join(MODELS, kind + ".glb")
    return p if os.path.exists(p) else None


def place_model(path, x, y, w, d, height=None, turn=0):
    """Imports a GLB, stands it on the floor and fits it into its tiles."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("root", None); bpy.context.collection.objects.link(root)
    for o in new:
        if o.parent is None: o.parent = root
    turns = os.path.join(MODELS, "turn.json")   # {"armchair": 90} turns a model that came in facing the wrong way
    if os.path.exists(turns): turn += math.radians(json.load(open(turns, encoding="utf8")).get(os.path.basename(path)[:-4], 0))
    root.rotation_euler = (0, 0, turn); bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == "MESH" for c in o.bound_box]
    lo, hi = Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)])
    s = min(w / (hi.x - lo.x), d / (hi.y - lo.y)); s = min(s, height / (hi.z - lo.z)) if height else s
    root.scale = (s, s, s); mid = (lo + hi) / 2
    root.location = (x - mid.x * s, -y - mid.y * s, -lo.z * s)
    return root


def camera(scene, cx, cy, view_w, res_x, res_y):
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = "ORTHO"; cam.data.ortho_scale = view_w; cam.data.sensor_fit = "HORIZONTAL"; cam.data.clip_end = 200
    cam.location = (cx, -cy - 60 * math.cos(ELEV), 60 * math.sin(ELEV)); cam.rotation_euler = (math.pi / 2 - ELEV, 0, 0)
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = res_x, res_y, 100
    return cam


def render_layers(scene, name, samples=64, transparent=False):
    """Renders once and returns the layers as arrays: rgba, color, normal, position, ao (top row first)."""
    import OpenImageIO as oiio
    vl = bpy.context.view_layer
    for p in ("diffuse_color", "normal", "position", "ambient_occlusion", "combined"): setattr(vl, "use_pass_" + p, True)
    scene.cycles.samples = samples; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 5; scene.render.film_transparent = transparent
    im = scene.render.image_settings
    try: im.media_type = "MULTI_LAYER_IMAGE"
    except Exception: pass
    im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "32"
    path = os.path.join(OUT, name + ".exr"); scene.render.filepath = path; bpy.ops.render.render(write_still=True)
    f = oiio.ImageInput.open(path); parts = {}   # one part per layer: "ViewLayer.Normal"
    while True:
        spec = f.spec(); key = spec.channelnames[0].split(".")[-2]
        parts[key] = np.array(f.read_image(f.current_subimage(), 0, 0, spec.nchannels, oiio.FLOAT)).reshape(spec.height, spec.width, spec.nchannels)
        if not f.seek_subimage(f.current_subimage() + 1, 0): break
    f.close()
    return {"rgba": parts["Combined"], "normal": parts["Normal"], "position": parts["Position"], "color": parts["Diffuse Color"], "ao": parts["Ambient Occlusion"]}


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def save(name, a):
    """Writes an array (0..1) as an 8-bit PNG."""
    import OpenImageIO as oiio
    a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8); h, w, c = a.shape
    f = oiio.ImageOutput.create(os.path.join(OUT, name + ".png")); spec = oiio.ImageSpec(w, h, c, oiio.UINT8)
    if c == 4: spec.attribute("oiio:UnassociatedAlpha", 1)
    f.open(os.path.join(OUT, name + ".png"), spec); f.write_image(np.ascontiguousarray(a)); f.close()
