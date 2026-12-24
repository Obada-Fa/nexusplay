"""Builds the mansion from src/lib/ghost/house.json and renders its layers.
Run: blender -b --factory-startup --python art/ghost/house.py -- [--quick]
Any furniture kind with a file in art/ghost/models/<kind>.glb uses that model instead of the simple built-in one."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

QUICK = "--quick" in sys.argv
scene = reset(); random.seed(4)
W, H, WALL, GRID = HOUSE["w"], HOUSE["h"], HOUSE["wall"], HOUSE["grid"]
wood, dark, light = mat("wood", "#6b3f22", 0.5, "#4a2916", "noise", 1.5), mat("dark", "#3a2115", 0.45, "#24130b", "noise", 2), mat("light", "#a8784a", 0.55, "#86592f", "noise", 1.5)
brass, iron, white, black = mat("brass", "#c79a45", 0.35), mat("iron", "#3b3f46", 0.45), mat("white", "#d9d4c6", 0.4), mat("black", "#17161a", 0.35)
FLOORS = {"parquet": mat("parquet", "#8a5a30", 0.4, "#6e4322", "parquet"), "boards": mat("boards", "#77502f", 0.5, "#5c3a20", "planks"),
          "checker": mat("checker", "#c9c2ae", 0.3, "#2f3338", "checker"), "marble": mat("marble", "#b9b2ab", 0.25, "#4c4650", "marble"), "tiles": mat("tiles", "#9fb9b6", 0.25, "#8aa8a6", "tiles")}
PAPERS = {"green": ("#2f5540", "#27473a", "damask"), "red": ("#7a2c30", "#672328", "damask"), "cream": ("#b7a983", "#a3946c", "stripes"), "brown": ("#6b5136", "#5a432b", "stripes"),
          "purple": ("#533a68", "#452f58", "damask"), "teal": ("#3d7378", "#326167", "tiles"), "blue": ("#38517a", "#2d4367", "stripes"), "pink": ("#a86a80", "#955a70", "stripes")}
PAPERS = {k: mat("paper_" + k, a, 0.8, b, kind) for k, (a, b, kind) in PAPERS.items()}
cap, skirt = mat("cap", "#1c1820", 0.8), mat("skirt", "#3d2718", 0.5, "#2c1a0f", "noise", 2)


def room(x, y): return next((r for r in HOUSE["rooms"] if r["x"] <= x < r["x"] + r["w"] and r["y"] <= y < r["y"] + r["h"]), None)


def quad(m, pts, name="q"):
    me = bpy.data.meshes.new(name); me.from_pydata([(x, -y, z) for x, y, z in pts], [], [tuple(range(len(pts)))]); me.materials.append(m)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o


# Floors, rugs and doorways
for r in HOUSE["rooms"]: quad(FLOORS[r["floor"]], [(r["x"], r["y"] + r["h"], 0), (r["x"] + r["w"], r["y"] + r["h"], 0), (r["x"] + r["w"], r["y"], 0), (r["x"], r["y"], 0)])
quad(mat("garden", "#1d2a1c", 0.9, "#141d14", "noise"), [(-12, 32, -0.05), (44, 32, -0.05), (44, -12, -0.05), (-12, -12, -0.05)])
def rug(x, y, w, h, a, b):
    ra, rb = mat("rug" + a, a, 0.95, None), mat("rug" + b, b, 0.95, a, "damask", 0.6)
    box(ra, x + w / 2, y + h / 2, 0, w, h, 0.02, 0.005); box(brass, x + w / 2, y + h / 2, 0.004, w - 0.24, h - 0.24, 0.02, 0.004); box(rb, x + w / 2, y + h / 2, 0.008, w - 0.34, h - 0.34, 0.02, 0.004)
rug(6.1, 2.6, 3.4, 3, "#5a1f24", "#7d3036"); rug(12, 2.3, 8, 3.5, "#2b3a55", "#3c5075"); rug(8.6, 8.9, 14.8, 1.5, "#5c1620", "#7c2330"); rug(3.6, 14.4, 4.2, 3, "#3c3560", "#544b80"); rug(12.4, 14.4, 7, 2.9, "#4d2114", "#7a3b22"); rug(24.6, 14.6, 4.4, 2.9, "#2f5a5a", "#4c8080")

# Walls: every tile face takes the wallpaper of the room it looks into
wall = lambda x, y: x < 0 or y < 0 or x >= W or y >= H or GRID[y][x] == "#"
for y in range(H):
    for x in range(W):
        if GRID[y][x] == "+": quad(skirt, [(x, y + 1, 0.004), (x + 1, y + 1, 0.004), (x + 1, y, 0.004), (x, y, 0.004)]); continue
        if GRID[y][x] != "#": continue
        quad(cap, [(x, y + 1, WALL), (x + 1, y + 1, WALL), (x + 1, y, WALL), (x, y, WALL)])
        for dx, dy, a, b in ((0, 1, (x, y + 1), (x + 1, y + 1)), (0, -1, (x + 1, y), (x, y)), (1, 0, (x + 1, y + 1), (x + 1, y)), (-1, 0, (x, y), (x, y + 1))):
            nx, ny = x + dx, y + dy
            if 0 <= nx < W and 0 <= ny < H and wall(nx, ny): continue
            rm = room(nx, ny); m = PAPERS[rm["wallpaper"]] if rm else skirt
            quad(m, [(*a, 0), (*b, 0), (*b, WALL), (*a, WALL)])
            if rm:
                cx, cy = (a[0] + b[0]) / 2 + dx * 0.02, (a[1] + b[1]) / 2 + dy * 0.02
                box(skirt, cx, cy, 0, 1 if dy else 0.05, 1 if dx else 0.05, 0.34, 0.008); box(skirt, cx + dx * 0.01, cy + dy * 0.01, 0.34, 1 if dy else 0.08, 1 if dx else 0.08, 0.05, 0.01)
                box(brass, cx, cy, WALL - 0.05, 1 if dy else 0.05, 1 if dx else 0.05, 0.04, 0.008)
# Doorposts
for y in range(H):
    for x in range(W):
        if GRID[y][x] != "+": continue
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if wall(x + dx, y + dy): box(light, x + 0.5 + dx * 0.46, y + 0.5 + dy * 0.46, 0, 0.09 if dx else 1.08, 0.09 if dy else 1.08, WALL + 0.06, 0.02)

# Windows, with a moon spot behind each one
def window(x, y, side):
    vert = side in "WE"; ox, oy = {"N": (0, -1), "S": (0, 1), "W": (-1, 0), "E": (1, 0)}[side]
    for i in (-0.62, 0, 0.62): box(white, x + (0 if vert else i) - ox * 0.03, y + (i if vert else 0) - oy * 0.03, 0.42, 0.07, 0.07, 0.66, 0.01)
    for z in (0.4, 0.74, 1.05): box(white, x - ox * 0.03, y - oy * 0.03, z, 0.07 if vert else 1.3, 1.3 if vert else 0.07, 0.06, 0.01)
    box(mat("glass", "#6f8fd0", 0.1, emit=0.9), x - ox * 0.005, y - oy * 0.005, 0.44, 0.02 if vert else 1.24, 1.24 if vert else 0.02, 0.62, 0)
    # The light itself starts just inside, shaped like the panes, so it needs no hole in the wall.
    for i in (-0.31, 0.31):
        for z in (0.58, 0.9):
            l = bpy.data.lights.new("moon", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = 0.5, 0.26; l.energy = 13; l.color = (0.3, 0.52, 1); l.spread = math.radians(24)
            o = bpy.data.objects.new("moon", l); scene.collection.objects.link(o)
            o.location = (x + (0 if vert else i) - ox * 0.1, -(y + (i if vert else 0) - oy * 0.1), z)
            o.rotation_euler = Vector((-ox + (0.35 if not vert else 0), oy + (0.25 if vert else 0), -0.36)).to_track_quat("-Z", "Y").to_euler()
            o.visible_camera = False
for x in (5.5, 11.8, 17.5, 27.5): window(x, 1, "N")
for y in (3, 9.9, 17.9): window(1, y, "W")
for y in (4.6, 10.4, 15.6): window(31, y, "E")


def books(x, y, z, w, d):
    cs = ["#7d2f2f", "#2f4a7d", "#3b6b45", "#8a6a2a", "#5a3a6b", "#a05a35", "#cfc4a4", "#2b2b33"]; p = x - w / 2
    while p < x + w / 2 - 0.05:
        t, h = random.uniform(0.04, 0.09), random.uniform(0.2, 0.29); c = random.choice(cs)
        if random.random() < 0.92: box(mat("book" + c, c, 0.7), p + t / 2, y, z, t * 0.92, d, h, 0.006)
        p += t


# Furniture: f(x centre, y centre, w, d)
def bookcase(x, y, w, d):
    h = 1.45; back = d < 1.01 and y < 2
    box(dark, x, y - 0.05, 0, w - 0.06, d - 0.2, 0.12); box(dark, x, y - d / 2 + 0.1, 0, w - 0.06, 0.08, h); box(dark, x, y - 0.05, h, w, d - 0.12, 0.08)
    for i in range(int(w) + 1): box(dark, x - w / 2 + 0.06 + i * (w - 0.12) / int(w), y - 0.05, 0, 0.07, d - 0.2, h, 0.01)
    for k in range(4):
        z = 0.12 + k * 0.335; box(dark, x, y - 0.05, z - 0.03, w - 0.08, d - 0.22, 0.04, 0.008)
        for i in range(int(w)): books(x - w / 2 + 0.5 + i * 1.0, y + 0.08, z, 0.84, d * 0.5)
    for _ in range(int(w)): box(mat("book#7d2f2f", "#7d2f2f"), x + random.uniform(-w / 2 + 0.3, w / 2 - 0.3), y + random.uniform(-0.1, 0.1), h + 0.08, 0.3, 0.2, 0.07, 0.01, random.random())
def table(x, y, w, d, h=0.72, m=None, top=0.07):
    m = m or wood; box(m, x, y, h - top, w, d, top, 0.025)
    for sx in (-1, 1):
        for sy in (-1, 1): cyl(m, x + sx * (w / 2 - 0.12), y + sy * (d / 2 - 0.12), 0, 0.045, h - top, 0.065)
def chair(x, y, rot, m=None, seat="#7a2c30"):
    c, s = math.cos(rot), math.sin(rot); P = lambda a, b: (x + a * c - b * s, y + a * s + b * c); m = m or wood
    box(mat("seat" + seat, seat, 0.9), *P(0, 0), 0.36, 0.36, 0.36, 0.08, 0.03, rot); box(m, *P(0, -0.17), 0.36, 0.36, 0.05, 0.5, 0.02, rot)
    for a in (-0.14, 0.14):
        for b in (-0.14, 0.14): cyl(m, *P(a, b), 0, 0.025, 0.37)
def plate(x, y, z): cyl(white, x, y, z, 0.12, 0.02, 0.14); cyl(brass, x + 0.2, y - 0.1, z, 0.03, 0.13, 0.05)
def dining_table(x, y, w, d):
    table(x, y, w - 0.3, d - 0.7, 0.74, dark); box(mat("runner", "#8d8675", 0.95), x, y, 0.741, w - 0.9, 0.42, 0.01, 0.003)
    for i in range(5): px = x - w / 2 + 0.85 + i * (w - 1.7) / 4; chair(px, y - 0.72, 0); chair(px, y + 0.72, math.pi); plate(px, y - 0.4, 0.74); plate(px, y + 0.4, 0.74)
def sideboard(x, y, w, d):
    box(wood, x, y - 0.1, 0.1, w - 0.1, d - 0.35, 0.68, 0.03); box(dark, x, y - 0.1, 0.78, w, d - 0.25, 0.06, 0.02)
    for i in range(3): box(light, x - w / 3 + i * w / 3, y + 0.23, 0.18, w / 3 - 0.16, 0.03, 0.5, 0.02); ball(brass, x - w / 3 + i * w / 3 + 0.3, y + 0.27, 0.45, 0.03)
    cyl(brass, x + 0.9, y, 0.84, 0.1, 0.16, 0.05); ball(mat("fruit", "#a8452e"), x + 0.9, y, 1.04, 0.09)
def clock(x, y, w, d):
    box(dark, x, y - 0.12, 0, 0.62, 0.5, 0.35); box(wood, x, y - 0.12, 0.35, 0.46, 0.4, 0.85); box(dark, x, y - 0.12, 1.2, 0.62, 0.5, 0.5, 0.05); cyl(white, x, y + 0.14, 1.45, 0.19, 0.03, axis="y"); cyl(brass, x, y + 0.09, 0.7, 0.1, 0.02, axis="y")
    box(black, x, y + 0.165, 1.45, 0.02, 0.01, 0.15, 0); box(black, x + 0.05, y + 0.165, 1.44, 0.11, 0.01, 0.02, 0)
def globe(x, y, w, d): cyl(wood, x, y, 0, 0.24, 0.06); cyl(wood, x, y, 0.06, 0.04, 0.4); ball(mat("sea", "#2f6d8a", 0.4, "#b59a5a", "noise", 1.2), x, y, 0.72, 0.29); cyl(brass, x, y, 0.72, 0.34, 0.03, axis="x")
def armchair(x, y, w, d, c="#7b2f36"):
    m = mat("arm" + c, c, 0.9, None); box(m, x, y, 0.12, 0.8, 0.72, 0.3, 0.09); box(m, x, y - 0.28, 0.3, 0.8, 0.24, 0.6, 0.1)
    for s in (-1, 1): box(m, x + s * 0.33, y + 0.03, 0.2, 0.18, 0.7, 0.4, 0.08)
def sofa(x, y, w, d):
    m, c = mat("sofa", "#2f5d50", 0.9), mat("cush", "#c79a45", 0.9); w -= 0.3; box(m, x, y, 0.1, w, 0.8, 0.32, 0.08); box(m, x, y - 0.3, 0.3, w, 0.24, 0.52, 0.1)
    for i in range(3): box(m, x - w / 3 + 0.05 + i * (w / 3 - 0.05), y + 0.05, 0.38, w / 3 - 0.14, 0.58, 0.14, 0.06)
    for s in (-1, 1): box(m, x + s * (w / 2 - 0.1), y, 0.15, 0.22, 0.82, 0.46, 0.09); box(c, x + s * (w / 2 - 0.45), y - 0.1, 0.5, 0.36, 0.14, 0.32, 0.06, s * 0.2)
def counter(x, y, w, d):
    box(mat("cab", "#6f8a86", 0.5), x, y - 0.08, 0.06, w - 0.02, d - 0.24, 0.7, 0.02); box(mat("top", "#c8bfae", 0.3, "#b0a692", "noise"), x, y - 0.06, 0.76, w, d - 0.16, 0.07, 0.02)
    for i in range(int(w)): box(mat("cabd", "#7f9b96", 0.5), x - w / 2 + 0.5 + i, y + 0.31, 0.14, 0.82, 0.03, 0.54, 0.02); ball(brass, x - w / 2 + 0.78 + i, y + 0.35, 0.55, 0.03)
    for i in range(int(w)): cyl(mat("jar" + str(i % 3), ["#a8452e", "#d9d4c6", "#c79a45"][i % 3], 0.4), x - w / 2 + 0.4 + i, y - 0.15, 0.83, 0.09, 0.2, 0.08)
def stove(x, y, w, d):
    box(iron, x, y - 0.06, 0.05, w - 0.1, d - 0.2, 0.75, 0.03); box(black, x, y - 0.06, 0.8, w, d - 0.14, 0.05, 0.01)
    for s in (-1, 1): box(black, x + s * 0.44, y + 0.35, 0.2, 0.74, 0.03, 0.4, 0.02); cyl(brass, x + s * 0.44, y + 0.4, 0.66, 0.018, 0.6, axis="x"); cyl(iron, x + s * 0.44, y - 0.05, 0.85, 0.2, 0.02)
    cyl(mat("pot", "#a8562e", 0.35), x - 0.44, y - 0.05, 0.87, 0.19, 0.24, 0.2); cyl(iron, x + 0.7, y - 0.3, 0.85, 0.1, 0.8)
def fridge(x, y, w, d): m = mat("fr", "#c5d1c4", 0.3); box(m, x, y - 0.06, 0.05, 0.86, 0.76, 1.45, 0.08); box(iron, x, y + 0.325, 1.0, 0.8, 0.012, 0.02, 0); box(brass, x + 0.3, y + 0.36, 0.6, 0.04, 0.05, 0.3, 0.01)
def kitchen_table(x, y, w, d):
    table(x, y, w - 0.2, d - 0.1, 0.72, light); cyl(white, x - 0.8, y, 0.72, 0.2, 0.09, 0.24); ball(mat("bread", "#b27a3c"), x - 0.8, y, 0.83, 0.15, 1.2, 0.8, 0.7); box(wood, x + 0.5, y, 0.72, 0.5, 0.3, 0.04); ball(mat("fruit", "#a8452e"), x + 0.4, y, 0.8, 0.07); ball(mat("lime", "#6f8f3a"), x + 0.58, y + 0.05, 0.8, 0.07)
def desk(x, y, w, d):
    box(dark, x, y, 0.7, w - 0.1, d - 0.1, 0.07, 0.02)
    for s in (-1, 1): box(wood, x + s * 0.65, y, 0, 0.48, d - 0.2, 0.7, 0.02); [box(light, x + s * 0.65, y + 0.41, 0.08 + k * 0.21, 0.4, 0.02, 0.17, 0.01) for k in range(3)]
    box(mat("paper", "#cfc4a4", 0.9), x + 0.2, y, 0.77, 0.4, 0.3, 0.01, 0.001, 0.2); box(mat("book#2f4a7d", "#2f4a7d"), x + 0.65, y - 0.1, 0.77, 0.3, 0.24, 0.1, 0.01, 0.3)
def armor(x, y, w, d):
    s = mat("steel", "#8d97a5", 0.25); box(dark, x, y, 0, 0.7, 0.6, 0.12); [cyl(s, x + k * 0.11, y, 0.12, 0.075, 0.5, 0.09) for k in (-1, 1)]; cyl(s, x, y, 0.6, 0.17, 0.42, 0.25, 0.05); [ball(s, x + k * 0.28, y, 0.98, 0.12) for k in (-1, 1)]; [cyl(s, x + k * 0.31, y + 0.03, 0.55, 0.05, 0.4, 0.07) for k in (-1, 1)]
    ball(s, x, y, 1.2, 0.15, 1, 1, 1.15); box(black, x, y + 0.13, 1.2, 0.2, 0.05, 0.03, 0.005); ball(mat("plume", "#a3262e"), x, y - 0.03, 1.42, 0.08, 0.6, 1.6, 1.2); cyl(wood, x + 0.36, y + 0.1, 0.12, 0.02, 1.35); cyl(s, x + 0.36, y + 0.1, 1.47, 0.05, 0.22, 0)
def round_table(x, y, w, d): cyl(dark, x, y, 0, 0.3, 0.06, 0.2); cyl(dark, x, y, 0.06, 0.07, 0.62); cyl(wood, x, y, 0.68, 0.48, 0.06); cyl(mat("vase", "#33598c", 0.3), x + 0.2, y - 0.15, 0.74, 0.07, 0.22, 0.12); [ball(mat("rose", "#b03a4a"), x + 0.2 + math.cos(a) * 0.1, y - 0.15 + math.sin(a) * 0.08, 1.06 + 0.04 * (a % 2), 0.07) for a in (0, 1.3, 2.5, 3.8, 5)]
def sink(x, y, w, d): cyl(white, x, y - 0.1, 0, 0.1, 0.6, 0.14); box(white, x, y - 0.1, 0.6, 0.72, 0.56, 0.18, 0.07); box(mat("water", "#5b8791", 0.1), x, y - 0.06, 0.76, 0.5, 0.36, 0.025, 0.01); cyl(brass, x, y - 0.32, 0.78, 0.025, 0.18)
def bathtub(x, y, w, d):
    box(white, x, y, 0.12, w - 0.2, d - 0.16, 0.5, 0.2); box(mat("water", "#5b8791", 0.1), x, y, 0.6, w - 0.5, d - 0.42, 0.03, 0.01); [ball(brass, x + a * 0.7, y + b * 0.28, 0.07, 0.08) for a in (-1, 1) for b in (-1, 1)]; cyl(brass, x + 0.8, y, 0.6, 0.03, 0.26); [ball(mat("foam", "#d8e4e6", 0.9), x - 0.3 + random.uniform(-0.35, 0.35), y + random.uniform(-0.2, 0.2), 0.64, random.uniform(0.06, 0.12)) for _ in range(9)]
def toilet(x, y, w, d): cyl(white, x, y + 0.08, 0, 0.16, 0.36, 0.22); cyl(wood, x, y + 0.08, 0.36, 0.25, 0.05); box(white, x, y - 0.28, 0.2, 0.52, 0.22, 0.55, 0.04)
def wardrobe(x, y, w, d):
    box(wood, x, y - 0.06, 0.06, w - 0.16, d - 0.24, 1.42, 0.03); box(dark, x, y - 0.06, 1.48, w - 0.04, d - 0.14, 0.09, 0.03)
    for s in (-1, 1): box(light, x + s * 0.44, y + 0.33, 0.14, 0.82, 0.03, 1.26, 0.02); box(wood, x + s * 0.44, y + 0.35, 0.24, 0.6, 0.02, 1.05, 0.02); ball(brass, x + s * 0.1, y + 0.38, 0.8, 0.035)
def bed(x, y, w, d):
    box(dark, x - w / 2 + 0.08, y, 0, 0.12, d - 0.1, 1.05, 0.05); box(dark, x + w / 2 - 0.1, y, 0, 0.1, d - 0.1, 0.55, 0.04); box(wood, x, y, 0.12, w - 0.2, d - 0.16, 0.2, 0.03); box(mat("sheet", "#c9c4ba", 0.95), x, y, 0.3, w - 0.3, d - 0.22, 0.2, 0.08); box(mat("quilt", "#6a3350", 0.95, "#573f7a", "checker", 1.2), x + 0.42, y, 0.34, w - 1.05, d - 0.12, 0.22, 0.09)
    for s in (-1, 1): box(mat("sheet", "#c9c4ba"), x - w / 2 + 0.5, y + s * 0.42, 0.46, 0.42, 0.62, 0.16, 0.08); [cyl(dark, x + k * (w / 2 - 0.1), y + s * (d / 2 - 0.08), 0, 0.05, 1.3 if k < 0 else 0.7) for k in (-1, 1)]
def chest(x, y, w, d): box(wood, x, y, 0.02, 0.8, 0.56, 0.36, 0.03); cyl(wood, x, y, 0.38, 0.28, 0.8, axis="x"); [box(brass, x + s * 0.28, y, 0.02, 0.07, 0.6, 0.4, 0.01) for s in (-1, 1)]; box(brass, x, y + 0.29, 0.28, 0.13, 0.04, 0.16, 0.01)
def dresser(x, y, w, d): box(light, x, y, 0.06, w - 0.14, d - 0.24, 0.68, 0.03); box(wood, x, y, 0.74, w - 0.04, d - 0.14, 0.06, 0.02); box(brass, x + 0.35, y - 0.2, 0.8, 0.5, 0.06, 0.55, 0.04); box(mat("mirror", "#8fa6bd", 0.1), x + 0.35, y - 0.165, 0.85, 0.4, 0.02, 0.45, 0.01)
def fireplace(x, y, w, d):
    st = mat("stone", "#7d766f", 0.9, "#5d5751", "tiles", 1); box(st, x, y - 0.3, 0, w, 0.4, 1.3, 0.02); [box(st, x + s * 0.76, y, 0, 0.42, 0.7, 1.0, 0.03) for s in (-1, 1)]; box(dark, x, y, 1.0, w + 0.1, 0.8, 0.11, 0.03); box(black, x, y - 0.08, 0.02, 1.12, 0.1, 0.86, 0)
    [cyl(dark, x + k * 0.13, y + 0.12 - abs(k) * 0.1, 0.1 + (0.1 if k == 0 else 0), 0.065, 0.75, axis="x") for k in (-1, 0, 1)]; box(brass, x - 0.6, y, 1.11, 0.2, 0.16, 0.24, 0.03)
def piano(x, y, w, d):
    b = mat("lacq", "#141218", 0.12); box(b, x, y - 0.12, 0.5, w - 0.2, d - 0.55, 0.26, 0.12); [cyl(b, x + s * 0.75, y + k, 0, 0.05, 0.5, 0.08) for s, k in ((-1, 0.45), (1, 0.45), (0, -0.7))]; box(b, x, y + 0.72, 0.46, w - 0.2, 0.32, 0.16, 0.03); box(white, x, y + 0.74, 0.62, w - 0.4, 0.22, 0.025, 0.004)
    [box(black, x - 0.72 + i * 0.11, y + 0.69, 0.645, 0.05, 0.12, 0.025, 0.003) for i in range(14) if i % 7 not in (2, 6)]; box(b, x + 0.02, y - 0.3, 0.8, w - 0.35, d - 0.9, 0.04, 0.02).rotation_euler = (0, -0.12, 0)
def plant(x, y, w, d):
    cyl(mat("terra", "#9a5231", 0.8), x, y, 0, 0.2, 0.34, 0.27); g = mat("leaf", "#3c6b38", 0.7, "#2c5230", "noise")
    for i in range(16): a = i * 2.4; o = ball(g, x + math.cos(a) * 0.2, y + math.sin(a) * 0.2, 0.62 + 0.03 * (i % 7), 0.2, 1, 0.35, 0.1); o.rotation_euler = (0, -0.7, -a)
def crib(x, y, w, d):
    m = mat("crib", "#d5cbb8", 0.6); [box(m, x + s * 0.78, y, 0, 0.06, 0.74, 0.82, 0.02) for s in (-1, 1)]; [box(m, x, y + s * 0.36, z, 1.56, 0.05, 0.05, 0.01) for s in (-1, 1) for z in (0.25, 0.74)]; [box(m, x - 0.66 + i * 0.147, y + s * 0.36, 0.25, 0.035, 0.03, 0.5, 0.008) for i in range(10) for s in (-1, 1)]; box(mat("babyb", "#8fb3c9", 0.95), x, y, 0.28, 1.46, 0.64, 0.14, 0.05); ball(mat("teddy", "#a87444", 0.95), x - 0.4, y, 0.5, 0.13); ball(mat("teddy", "#a87444"), x - 0.4, y + 0.02, 0.68, 0.1)
def toy_box(x, y, w, d): box(mat("toy", "#b04a3a", 0.6), x, y, 0, 0.76, 0.6, 0.42, 0.03); ball(mat("tball", "#d9b13b", 0.4), x - 0.12, y, 0.5, 0.16); box(mat("tcube", "#3f7fae", 0.5), x + 0.18, y + 0.03, 0.4, 0.2, 0.2, 0.2, 0.02, 0.5)
def rocking_horse(x, y, w, d):
    m = mat("horse", "#cdb48c", 0.6); [box(mat("toy", "#b04a3a"), x, y + s * 0.17, 0.03, 0.9, 0.05, 0.07, 0.03) for s in (-1, 1)]; [cyl(m, x + a * 0.2, y + b * 0.13, 0.08, 0.035, 0.36, 0.05) for a in (-1, 1) for b in (-1, 1)]; ball(m, x, y, 0.52, 0.17, 1.7, 0.95, 0.95); cyl(m, x - 0.28, y, 0.55, 0.11, 0.34, 0.08); ball(m, x - 0.36, y, 0.93, 0.11, 1.5, 0.8, 0.9); box(mat("mane", "#5a3a26"), x - 0.22, y, 0.62, 0.07, 0.06, 0.4, 0.02); box(mat("toy", "#b04a3a"), x + 0.02, y, 0.64, 0.24, 0.34, 0.07, 0.03)
def dollhouse(x, y, w, d):
    a = mat("dh", "#c9a8a0", 0.7); box(a, x, y, 0, 1.3, 0.62, 0.66, 0.02)
    me = bpy.data.meshes.new("roof"); v = [(-0.75, -0.4, 0.66), (0.75, -0.4, 0.66), (0.75, 0.4, 0.66), (-0.75, 0.4, 0.66), (-0.75, 0, 1.08), (0.75, 0, 1.08)]; me.from_pydata([(x + p[0], -y + p[1], p[2]) for p in v], [], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]); me.materials.append(mat("roof", "#7a3b45", 0.8)); scene.collection.objects.link(bpy.data.objects.new("roof", me))
    [box(mat("dwin", "#e0c069", 0.5), x - 0.42 + i * 0.42, y + 0.315, z, 0.2, 0.02, 0.18, 0.01) for i in range(3) for z in (0.1, 0.4)]


TALL = {"bookcase": 1.55, "clock": 1.75, "armor": 1.7, "wardrobe": 1.6, "fridge": 1.5, "fireplace": 1.35}
for f in HOUSE["furniture"]:
    x, y, k = f["x"] + f["w"] / 2, f["y"] + f["h"] / 2, f["kind"]
    p = model(k)
    if p: place_model(p, x, y, f["w"] * 0.96, f["h"] * 0.96, TALL.get(k))
    else: globals()[k](x, y, f["w"], f["h"])
wax = mat("wax", "#d8cba6", 0.6)
for x, y, z in HOUSE["candles"]:
    b = max(0, z - 0.1) if z > 0.2 else 0
    cyl(brass, x, y, b, 0.09, 0.03); cyl(wax, x, y, b + 0.03, 0.035, 0.2)
# Pictures on the back walls
for x, y, w, c in ((8, 1, 0, 0), (12.6, 8, 0.7, "#31445e"), (18.4, 8, 0.7, "#5e3a31"), (13.4, 13, 0.7, "#3d5a41"), (18.2, 13, 0.7, "#6b5a2a"), (30.2, 13, 0.6, "#7d9fb5"), (2.2, 13, 0.6, "#4a3a5e")):
    if w: box(brass, x, y + 0.05, 0.48, w, 0.05, 0.52, 0.02); box(mat("pic" + c, c, 0.8, "#1d1a1a", "noise", 0.8), x, y + 0.08, 0.53, w - 0.12, 0.02, 0.42, 0.005)

# Moonlight only: a lid the camera can't see keeps the night sky out
w = scene.world; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.09, 0.13, 0.28, 1); bg.inputs[1].default_value = 0.35
cam = HOUSE["camera"]; res = (1024, 576) if QUICK else (2048, 1152)
camera(scene, cam["cx"], cam["cy"], cam["viewW"], *res)
L = render_layers(scene, "house", 48 if QUICK else 160)
n = L["normal"]; n = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
ao = np.clip(L["ao"], 0, 1); ao = 0.35 + 0.65 * ao
save("house-color", srgb(L["color"] * ao))
save("house-moon", srgb(L["rgba"][:, :, :3]))
height = np.clip(L["position"][:, :, 2:3], 0, 2) / 2
save("house-data", np.concatenate([n[:, :, 0:1] * 0.5 + 0.5, -n[:, :, 1:2] * 0.5 + 0.5, height], axis=2))
print("GHOST done", res, "max height", float(L["position"][:, :, 2].max()))
if "--blend" in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "house.blend"))
