"""The simple built-in shapes of Dot World, made of boxes, tubes and balls. A Meshy model with the same name replaces one.
Each is about 1 wide, stands on the ground and faces the viewer (-y). Magenta becomes the nation's colour."""
import bmesh, bpy, math

NAMES = ["hq", "refinery", "barracks", "tower", "factory", "silo", "airfield", "antiair", "tank", "truck", "soldier", "ship", "heli", "plane", "rocket", "bigone"]
MOVERS = ["tank", "truck", "soldier", "ship", "heli", "plane"]      # these face right (+x); everything else faces the viewer
OWN = "#ff00ff"
WALL, WALL2, DARK, GLASS, GOLD, RED, WHITE, OLIVE, WOOD, STEEL = "#e6dcc6", "#bfb49c", "#4d4954", "#fffaf0", "#ffc933", "#f2542d", "#fffdf6", "#7f8f52", "#9a744d", "#9aa3a8"


def _mat(color):
    m = bpy.data.materials.get(color)
    if m is None:
        m = bpy.data.materials.new(color)
        m.use_nodes = True
        c = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c] + [1]
    return m


def _add(bm, color, x, y, z, rot=(0, 0, 0)):
    me = bpy.data.meshes.new("part")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("part", me)
    o.location, o.rotation_euler = (x, y, z), rot
    me.materials.append(_mat(color))
    bpy.context.scene.collection.objects.link(o)
    return o


def box(color, x, y, z, w, d, h, turn=0):
    """A box standing on height z, w wide, d deep, h high."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    return _add(bm, color, x, y, z + h / 2, (0, 0, math.radians(turn)))


def tube(color, x, y, z, r, h, r2=None, lie=None):
    """A tube or cone standing on height z. lie="x" or "y" lays it down, centred on (x, y, z)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r, radius2=r if r2 is None else r2, depth=h)
    rot = (0, math.pi / 2, 0) if lie == "x" else (math.pi / 2, 0, 0) if lie == "y" else (0, 0, 0)
    return _add(bm, color, x, y, z if lie else z + h / 2, rot)


def ball(color, x, y, z, r, flat=1.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r)
    bmesh.ops.scale(bm, vec=(1, 1, flat), verts=bm.verts)
    return _add(bm, color, x, y, z)


def hq():
    box(WALL2, 0, 0, 0, 1.0, 0.8, 0.07)                 # the yard
    box(WALL, -0.1, 0.05, 0.07, 0.72, 0.6, 0.3)         # the hall
    box(OWN, -0.1, 0.05, 0.37, 0.76, 0.64, 0.07)        # its roof, in the nation's colour
    box(WALL, -0.2, 0.1, 0.44, 0.38, 0.38, 0.24)        # the tower on top
    box(OWN, -0.2, 0.1, 0.68, 0.42, 0.42, 0.06)
    box(DARK, -0.1, -0.26, 0.07, 0.2, 0.04, 0.2)        # the gate
    for x in (-0.36, 0.14):
        box(GLASS, x, -0.26, 0.2, 0.12, 0.03, 0.09)
    box(GLASS, -0.2, -0.1, 0.52, 0.26, 0.03, 0.08)
    tube(DARK, 0.36, 0.2, 0.07, 0.035, 0.55)            # the radar mast
    ball(WHITE, 0.36, 0.17, 0.68, 0.17, 0.45).rotation_euler = (math.radians(-35), 0, 0)
    tube(DARK, -0.2, 0.1, 0.74, 0.02, 0.36)             # the flag
    box(OWN, -0.09, 0.1, 0.94, 0.2, 0.03, 0.13)


def refinery():
    box(WALL2, 0, 0, 0, 1.0, 0.7, 0.06)
    tube(STEEL, -0.26, 0.05, 0.06, 0.24, 0.5)           # the tank
    tube(OWN, -0.26, 0.05, 0.3, 0.25, 0.1)
    tube(STEEL, -0.26, 0.05, 0.56, 0.24, 0.1, 0.08)
    box(WALL, 0.24, 0.08, 0.06, 0.42, 0.44, 0.3)        # the works
    box(OWN, 0.24, 0.08, 0.36, 0.46, 0.48, 0.06)
    tube(DARK, 0.36, 0.14, 0.42, 0.06, 0.42)            # the chimney
    tube(RED, 0.36, 0.14, 0.78, 0.065, 0.07)
    tube(DARK, 0.0, 0.0, 0.2, 0.04, 0.3, lie="x")       # the pipe between them
    box(GOLD, 0.24, -0.24, 0.06, 0.3, 0.16, 0.12)       # gold, ready to go
    box(DARK, 0.24, -0.15, 0.06, 0.16, 0.03, 0.18)


def barracks():
    box(WALL2, 0, 0, 0, 1.0, 0.72, 0.05)
    tube(OLIVE, 0, 0.04, 0.05, 0.3, 0.8, lie="x")       # the round hut, half in the ground
    box(WALL, -0.41, 0.04, 0.05, 0.03, 0.56, 0.26)
    box(WALL, 0.41, 0.04, 0.05, 0.03, 0.56, 0.26)
    box(DARK, 0, -0.27, 0.05, 0.16, 0.05, 0.2)
    box(OWN, 0, 0.04, 0.33, 0.84, 0.12, 0.04)           # the stripe on the roof
    for x in (-0.36, -0.24, 0.24, 0.36):                # sandbags
        ball(WOOD, x, -0.3, 0.1, 0.07, 0.7)
    tube(DARK, 0.42, -0.26, 0.05, 0.02, 0.6)
    box(OWN, 0.52, -0.26, 0.5, 0.18, 0.03, 0.13)


def tower():
    box(WALL2, 0, 0, 0, 0.62, 0.62, 0.08)
    box(WALL, 0, 0, 0.08, 0.4, 0.4, 0.55)               # the shaft
    box(OWN, 0, 0, 0.36, 0.43, 0.43, 0.09)
    box(WALL2, 0, 0, 0.63, 0.54, 0.54, 0.1)             # the platform
    for x in (-0.21, 0.21):
        for y in (-0.21, 0.21):
            box(WALL, x, y, 0.73, 0.12, 0.12, 0.1)
    ball(DARK, 0, 0, 0.8, 0.14)                         # the gun
    tube(DARK, 0.0, -0.2, 0.82, 0.045, 0.36, lie="y")
    box(DARK, 0, -0.21, 0.14, 0.12, 0.03, 0.2)


def factory():
    box(WALL2, 0, 0, 0, 1.0, 0.8, 0.06)
    box(WALL, 0, 0.06, 0.06, 0.86, 0.6, 0.32)
    for i in range(3):                                  # the saw roof
        x = -0.29 + i * 0.29
        box(STEEL, x, 0.06, 0.38, 0.27, 0.6, 0.06)
        box(OWN, x - 0.08, 0.06, 0.44, 0.1, 0.6, 0.1)
    box(DARK, -0.12, -0.25, 0.06, 0.42, 0.04, 0.24)     # the big door
    box(GOLD, -0.12, -0.26, 0.3, 0.42, 0.03, 0.04)
    box(GLASS, 0.28, -0.25, 0.2, 0.14, 0.03, 0.1)
    tube(DARK, 0.34, 0.26, 0.38, 0.07, 0.4)
    tube(RED, 0.34, 0.26, 0.78, 0.075, 0.06)
    box(DARK, 0.32, -0.34, 0.06, 0.2, 0.1, 0.03)        # a track link in the yard, so it reads as tanks
    box(DARK, 0.32, -0.34, 0.09, 0.14, 0.08, 0.05)


def silo():
    tube(WALL2, 0, 0, 0, 0.5, 0.1)                      # the pad
    tube(DARK, 0, 0, 0.1, 0.3, 0.04)
    tube(WHITE, 0, 0, 0.14, 0.11, 0.56)                 # the rocket
    tube(RED, 0, 0, 0.7, 0.11, 0.22, 0.01)
    tube(OWN, 0, 0, 0.36, 0.115, 0.1)
    for a in range(4):
        box(OWN, 0.14 * math.cos(a * math.pi / 2), 0.14 * math.sin(a * math.pi / 2), 0.14, 0.05 if a % 2 else 0.12, 0.12 if a % 2 else 0.05, 0.16)
    box(STEEL, 0.28, 0.12, 0.1, 0.08, 0.08, 0.7)        # the gantry
    box(STEEL, 0.17, 0.12, 0.62, 0.2, 0.06, 0.05)
    box(GOLD, -0.34, -0.2, 0.1, 0.14, 0.14, 0.1)


def tank():
    for y in (-0.24, 0.24):
        box(DARK, 0, y, 0, 0.9, 0.16, 0.2)              # the tracks
    box(OLIVE, 0, 0, 0.1, 0.8, 0.36, 0.2)               # the hull
    box(OWN, -0.05, 0, 0.3, 0.42, 0.34, 0.17)           # the turret
    tube(DARK, 0.4, 0, 0.39, 0.045, 0.5, lie="x")       # the gun
    ball(DARK, -0.05, 0, 0.48, 0.07)


def truck():
    for x in (-0.3, 0.3):
        for y in (-0.2, 0.2):
            tube(DARK, x, y, 0.11, 0.11, 0.1, lie="y")
    box(STEEL, 0, 0, 0.12, 0.9, 0.36, 0.08)
    box(OWN, 0.3, 0, 0.2, 0.26, 0.36, 0.26)             # the cab
    box(GLASS, 0.42, 0, 0.32, 0.04, 0.28, 0.1)
    box(WOOD, -0.14, 0, 0.2, 0.56, 0.38, 0.16)          # the load
    box(GOLD, -0.14, 0, 0.36, 0.48, 0.3, 0.1)


def soldier():
    for x in (-0.1, 0.1):
        box(DARK, x, 0, 0, 0.14, 0.16, 0.3)
    box(OWN, 0, 0, 0.3, 0.38, 0.22, 0.34)
    ball("#f3c9a0", 0, 0, 0.8, 0.17)
    ball(OLIVE, 0, 0, 0.88, 0.19, 0.6)                  # the helmet
    tube(DARK, 0.24, -0.06, 0.6, 0.03, 0.5)             # the rifle


def ship():
    box(WOOD, 0, 0, 0, 0.9, 0.34, 0.16)
    box(WOOD, 0.5, 0, 0.04, 0.16, 0.2, 0.12)
    box(WALL, -0.12, 0, 0.16, 0.4, 0.26, 0.16)
    box(OWN, -0.12, 0, 0.32, 0.44, 0.3, 0.05)
    tube(DARK, -0.2, 0, 0.37, 0.06, 0.2)
    tube(DARK, 0.22, 0, 0.16, 0.02, 0.42)
    box(OWN, 0.31, 0, 0.44, 0.16, 0.03, 0.12)


def airfield():
    box(WALL2, 0, 0, 0, 1.1, 0.8, 0.05)
    box(DARK, 0, -0.2, 0.05, 1.04, 0.26, 0.02)          # the runway
    for x in (-0.36, -0.12, 0.12, 0.36):
        box(WHITE, x, -0.2, 0.07, 0.12, 0.04, 0.012)
    tube(STEEL, -0.2, 0.18, 0.05, 0.22, 0.56, lie="x")  # the hangar, half in the ground
    box(OWN, -0.2, 0.18, 0.27, 0.6, 0.12, 0.04)
    box(DARK, -0.2, 0.0, 0.05, 0.26, 0.04, 0.16)
    box(WALL, 0.36, 0.22, 0.05, 0.16, 0.16, 0.5)        # the control tower
    box(GLASS, 0.36, 0.22, 0.55, 0.24, 0.24, 0.1)
    box(OWN, 0.36, 0.22, 0.65, 0.26, 0.26, 0.05)
    tube(DARK, 0.5, -0.02, 0.05, 0.015, 0.3)            # the wind sock
    box(RED, 0.57, -0.02, 0.3, 0.14, 0.03, 0.06)


def antiair():
    tube(WALL2, 0, 0, 0, 0.34, 0.08)
    for a in range(6):                                  # sandbags around it
        ball(WOOD, 0.3 * math.cos(a * math.pi / 3), 0.3 * math.sin(a * math.pi / 3), 0.12, 0.08, 0.7)
    tube(OWN, 0, 0, 0.08, 0.16, 0.2)
    box(DARK, 0, 0, 0.28, 0.2, 0.2, 0.12)
    for x in (-0.06, 0.06):                             # two barrels, pointing up and forward
        tube(DARK, x, -0.16, 0.52, 0.03, 0.5).rotation_euler = (math.radians(35), 0, 0)


def heli():
    ball(OWN, 0.08, 0, 0.42, 0.2, 0.85)                 # the body
    ball(GLASS, 0.22, 0, 0.44, 0.13, 0.8)
    tube(OLIVE, -0.3, 0, 0.44, 0.05, 0.5, lie="x")      # the tail
    box(OWN, -0.54, 0, 0.42, 0.06, 0.03, 0.2)
    tube(DARK, 0.08, 0, 0.58, 0.03, 0.1)
    box(DARK, 0.08, 0, 0.68, 1.0, 0.07, 0.025)          # the rotor
    box(DARK, 0.08, 0, 0.68, 0.07, 1.0, 0.025)
    for y in (-0.15, 0.15):                             # the skids
        box(DARK, 0.08, y, 0.2, 0.44, 0.035, 0.035)


def plane():
    tube(STEEL, 0, 0, 0.4, 0.085, 0.86, lie="x")        # the body
    tube(STEEL, 0.52, 0, 0.4, 0.085, 0.2, 0.01, lie="x")
    ball(GLASS, 0.18, 0, 0.47, 0.08, 0.7)
    box(OWN, -0.02, 0, 0.36, 0.3, 1.0, 0.045)           # the wings
    box(OWN, -0.38, 0, 0.4, 0.14, 0.4, 0.04)
    box(OWN, -0.38, 0, 0.42, 0.16, 0.04, 0.2)
    for y in (-0.3, 0.3):
        tube(DARK, 0.0, y, 0.31, 0.04, 0.2, lie="x")


def rocket():
    tube(WHITE, 0, 0, 0.1, 0.13, 0.6)
    tube(RED, 0, 0, 0.7, 0.13, 0.28, 0.01)
    tube(OWN, 0, 0, 0.34, 0.135, 0.12)
    for a in range(4):
        box(OWN, 0.16 * math.cos(a * math.pi / 2), 0.16 * math.sin(a * math.pi / 2), 0.02, 0.06 if a % 2 else 0.14, 0.14 if a % 2 else 0.06, 0.2)
    tube(DARK, 0, 0, 0, 0.09, 0.1)


def bigone():
    tube(DARK, 0, 0, 0.1, 0.2, 0.5)
    ball(DARK, 0, 0, 0.6, 0.2, 1.3)
    tube(GOLD, 0, 0, 0.28, 0.205, 0.1)
    tube(OWN, 0, 0, 0.44, 0.205, 0.08)
    for a in range(4):
        box(RED, 0.22 * math.cos(a * math.pi / 2), 0.22 * math.sin(a * math.pi / 2), 0.0, 0.07 if a % 2 else 0.2, 0.2 if a % 2 else 0.07, 0.24)
    tube(DARK, 0, 0, 0, 0.12, 0.1)
