"""Turns 3D models into clouds of coloured dots for Dot World.

  blender -b --factory-startup --python art/dots/dotify.py            every model
  blender -b --factory-startup --python art/dots/dotify.py -- tower   only these

Every name in builtin.py has a simple built-in shape. A file art/dots/models/<name>.glb (from Meshy) replaces it.
Out comes art/dots/out/<name>.json, in three sizes: s for far away, m for the globe close up, l for the phone's menu.
Bright magenta (#FF00FF) in a model becomes the nation's own colour in the game.
"""
import bpy, colorsys, json, math, os, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import builtin  # noqa: E402

# Both can point somewhere else, to try models without touching the real ones.
MODELS = os.environ.get("DOTS_MODELS") or os.path.join(HERE, "models")
OUT = os.environ.get("DOTS_OUT") or os.path.join(HERE, "out")
# How many dots fit along the longest side of a model.
SIZES = {"s": 7, "m": 11, "l": 17}
COLORS = 9                       # at most this many colours per model, the nation's colour not counted
LIGHT = Vector((-0.45, -0.55, 0.7)).normalized()   # from the front left, above
os.makedirs(OUT, exist_ok=True)


def to_srgb(v):
    return v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


_pixels = {}


def paint(mat):
    """What colours a material: ("flat", r, g, b) or ("image", pixels). Colours are sRGB, 0 to 1."""
    if mat is None or not mat.use_nodes:
        c = mat.diffuse_color if mat else (0.6, 0.6, 0.6, 1)
        return ("flat", *[to_srgb(v) for v in c[:3]])
    shader = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if shader is None:
        return ("flat", 0.6, 0.6, 0.6)
    base = shader.inputs["Base Color"]
    node = base.links[0].from_node if base.links else None
    seen = 0
    while node is not None and node.type != "TEX_IMAGE" and seen < 6:   # Meshy sometimes puts a mix or a factor in between
        nxt = next((i.links[0].from_node for i in node.inputs if i.links), None)
        node, seen = nxt, seen + 1
    if node is not None and node.type == "TEX_IMAGE" and node.image:
        img = node.image
        if img.name not in _pixels:
            a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
            img.pixels.foreach_get(a)
            a = a.reshape(img.size[1], img.size[0], 4)[:, :, :3]
            if img.colorspace_settings.name not in ("sRGB", "Filmic sRGB"):      # linear pictures
                a = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
            _pixels[img.name] = a
        return ("image", _pixels[img.name])
    return ("flat", *[to_srgb(v) for v in base.default_value[:3]])


def load(name):
    """Puts the model for this name into an empty scene and says where it came from."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = os.path.join(MODELS, name + ".glb")
    if os.path.exists(path):
        bpy.ops.import_scene.gltf(filepath=path)
        turns = os.path.join(MODELS, "turn.json")     # {"tank": 90} turns a model that came in facing the wrong way
        turn = json.load(open(turns, encoding="utf8")).get(name, 0) if os.path.exists(turns) else 0
        # Meshy models face the viewer. In the game, things that move drive to the right, so they get a quarter turn.
        return "glb", math.radians(turn + (90 if name in builtin.MOVERS else 0))
    getattr(builtin, name)()
    return "builtin", 0


def triangles(turn):
    """Every triangle of the scene: corners, and how to find its colour."""
    deps = bpy.context.evaluated_depsgraph_get()
    verts, faces, looks = [], [], []
    c, s = math.cos(turn), math.sin(turn)
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        base, M = len(verts), o.matrix_world
        for v in me.vertices:
            p = M @ v.co
            verts.append(Vector((p.x * c - p.y * s, p.x * s + p.y * c, p.z)))
        uv = me.uv_layers.active
        how = [paint(m) for m in me.materials] or [("flat", 0.6, 0.6, 0.6)]
        for t in me.loop_triangles:
            faces.append([base + i for i in t.vertices])
            k = how[min(t.material_index, len(how) - 1)]
            looks.append((k, [uv.data[l].uv.copy() for l in t.loops]) if k[0] == "image" and uv else (k, None))
        ev.to_mesh_clear()
    return verts, faces, looks


def colour(look, corners, at):
    k, uvs = look
    if k[0] == "flat" or uvs is None:
        return k[1:4] if k[0] == "flat" else (0.6, 0.6, 0.6)
    w = poly_3d_calc(corners, at)
    u = sum(uvs[i].x * w[i] for i in range(3)) % 1
    v = sum(uvs[i].y * w[i] for i in range(3)) % 1
    px = k[1]
    return tuple(float(x) for x in px[min(px.shape[0] - 1, int(v * px.shape[0])), min(px.shape[1] - 1, int(u * px.shape[1]))])


def is_marker(c):
    h, s, v = colorsys.rgb_to_hsv(*c)
    return 0.76 <= h <= 0.93 and s > 0.5 and v > 0.45


def few(colors, most):
    """Brings many colours down to a few: the ones that are furthest apart first, then every dot to its nearest."""
    a = np.array(colors, dtype=np.float32)
    if len(a) == 0:
        return [], []
    same = np.unique((a * 15).round().astype(int), axis=0, return_inverse=True)[1].ravel()
    picks = [int(np.where(same == np.bincount(same).argmax())[0][0])]      # start with the colour there is most of
    far = np.linalg.norm(a - a[picks[0]], axis=1)
    while len(picks) < most and far.max() > 0.09:
        picks.append(int(far.argmax()))
        far = np.minimum(far, np.linalg.norm(a - a[picks[-1]], axis=1))
    centers = a[picks].copy()
    for _ in range(6):
        near = np.linalg.norm(a[:, None] - centers[None], axis=2).argmin(axis=1)
        for i in range(len(centers)):
            if (near == i).any():
                centers[i] = a[near == i].mean(axis=0)
    near = np.linalg.norm(a[:, None] - centers[None], axis=2).argmin(axis=1)
    return ["#%02x%02x%02x" % tuple(int(round(min(1, max(0, v)) * 255)) for v in c) for c in centers], near.tolist()


def dots(verts, faces, looks, n):
    """The dots of one size: a grid of n along the longest side, a dot wherever the surface passes."""
    lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    step = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / n
    tree = BVHTree.FromPolygons(verts, faces)
    count = [max(1, math.ceil((hi[i] - lo[i]) / step - 0.25)) for i in range(3)]
    start = [(lo[i] + hi[i]) / 2 - count[i] * step / 2 + step / 2 for i in range(2)] + [lo.z + step / 2]
    found = []
    for k in range(count[2]):
        for j in range(count[1]):
            for i in range(count[0]):
                p = Vector((start[0] + i * step, start[1] + j * step, start[2] + k * step))
                at, normal, face, far = tree.find_nearest(p, step * 0.56)
                if at is None:
                    continue
                if normal.dot(p - at) < -step * 0.05 and far > step * 0.3:
                    continue                                    # well inside: nobody sees it
                if normal.z < -0.6 and k == 0:
                    continue                                    # the underside stands on the ground
                c = colour(looks[face], [verts[v] for v in faces[face]], at)
                light = normal.dot(LIGHT)
                shade = 0 if light > 0.45 else 1 if light > -0.05 else 2
                found.append((i - (count[0] - 1) / 2, j - (count[1] - 1) / 2, k, c, shade))
    return found, count


def make(name):
    source, turn = load(name)
    verts, faces, looks = triangles(turn)
    if not faces:
        print("  nothing to see in", name)
        return
    out = {"name": name, "from": source, "sizes": {}}
    every = {s: dots(verts, faces, looks, n) for s, n in SIZES.items()}
    plain = [d[3] for found, _ in every.values() for d in found if not is_marker(d[3])]
    palette, index = few(plain, COLORS)
    out["palette"] = palette
    at = 0
    for s, (found, count) in every.items():
        flat = []
        # From the ground up, so a building can grow dot by dot in this order.
        for x, y, z, c, shade in found:
            if is_marker(c):
                i = -1
            else:
                i, at = index[at], at + 1
            flat += [round(x * 2), round(y * 2), z, i, shade]   # halves, so odd and even counts both stay whole numbers
        out["sizes"][s] = {"n": SIZES[s], "box": count, "dots": flat}
    json.dump(out, open(os.path.join(OUT, name + ".json"), "w", encoding="utf8"), separators=(",", ":"))
    print(f"  {name:10} {source:8} " + "  ".join(f"{s}: {len(v['dots']) // 5:4} dots" for s, v in out["sizes"].items()) + f"  {len(palette)} colours")


names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else builtin.NAMES
for name in names:
    if name not in builtin.NAMES:
        print("  no such model:", name, "- the names are:", " ".join(builtin.NAMES))
        continue
    make(name)
