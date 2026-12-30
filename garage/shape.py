"""The shape of the garage. Metres: x to the right, y up, z towards the viewer. src/room-size.js holds the same sizes.

The parts are those that the page shows or hides one by one: main (the wall behind the cars, and what stands there),
opp (the wall opposite), left (the end wall on the left), over (all that hangs overhead) and rim (the cut edge of the
walls, seen from above).
"""

from itertools import pairwise

import numpy as np
from mesh import Mesh
from scipy.interpolate import CubicSpline

LEFT, RIGHT = -18.3, 6.7
BACK, FRONT = -5.75, 11.75
CEILING = 3.4
LANE = 6.0  # the lane runs from z = 0 to here

PILLAR_STEP = 5.95
PILLARS = [i * PILLAR_STEP for i in range(-3, 2)]
PILLAR_WIDTH = 0.55
PILLAR_ROWS = {"main": BACK + 0.375, "opp": FRONT - 0.375}  # where the middle of a pillar is
BAYS = [pillar + middle for pillar in PILLARS[:-1] for middle in (1.675, 4.275)]

# Lamps come in groups that go on one after the other: 0 over the four bays on the left, 1 to 4 over one bay each.
# Group 5 is the lift lobby (light.py).
TUBES = [(max(0, i - 3), bay, z) for i, bay in enumerate(BAYS) for z in (-1.75, 1.45, 4.45, 8.0)]

LOBBY_Z = 1.55, 4.35
LOBBY_HEIGHT = 2.35
LOBBY_BACK = RIGHT + 2.4


def rgb(code):
    return tuple(bytes.fromhex(code))


WHITE, ORANGE, GREY, LINE = rgb("e6e4dc"), rgb("d4641f"), rgb("666c6e"), rgb("f2f0ea")
SLAB, BEAM, RIM = rgb("d9d7cf"), rgb("d3d1c9"), rgb("c9c7c0")
RED, SILVER, STEEL, TRAY, DUCT = map(rgb, ("a82a20", "a5abad", "7d8486", "8f9698", "b3b8b9"))
BLACK, YELLOW, DARK, CABLE, PLASTIC = map(rgb, ("1c1e20", "e9b112", "34393c", "23262a", "eceeed"))
CREAM, TILE, FRAME = rgb("ead9b8"), rgb("cdbb98"), rgb("4a4038")

# How walls and pillars are painted, from the floor up.
BANDS = [
    (0, 0.12, DARK),
    (0.12, 1.0, GREY),
    (1.0, 1.05, LINE),
    (1.05, 1.9, ORANGE),
    (1.9, 1.95, LINE),
    (1.95, CEILING, WHITE),
]


def around(middle, half):
    return middle - half, middle + half


def add_long_wall(mesh, z, part, flip=False):
    for bottom, top, color in BANDS:
        width, height = (RIGHT - LEFT, 0, 0), (0, top - bottom, 0)
        mesh.flat((LEFT, bottom, z), width, height, color, part, flip=flip)


def add_end_wall(mesh, x, part, z, flip=False, above=0):
    for bottom, top, color in BANDS:
        bottom = max(bottom, above)
        if top > bottom:
            height, width = (0, top - bottom, 0), (0, 0, z[1] - z[0])
            mesh.flat((x, bottom, z[0]), height, width, color, part, flip=flip)


def add_walls(mesh):
    add_long_wall(mesh, BACK, "main")
    add_long_wall(mesh, FRONT, "opp", flip=True)
    add_end_wall(mesh, LEFT, "left", (BACK, FRONT))
    # On the right the wall leaves room for the lift lobby.
    add_end_wall(mesh, RIGHT, "main", (BACK, LOBBY_Z[0]), flip=True)
    add_end_wall(mesh, RIGHT, "main", (LOBBY_Z[1], FRONT), flip=True)
    add_end_wall(mesh, RIGHT, "main", LOBBY_Z, flip=True, above=LOBBY_HEIGHT)


def add_lobby(mesh):
    near, far = LOBBY_Z
    deep, high, wide = (LOBBY_BACK - RIGHT, 0, 0), (0, LOBBY_HEIGHT, 0), (0, 0, far - near)
    mesh.flat((RIGHT, 0, near), deep, high, CREAM, "main")
    mesh.flat((RIGHT, 0, far), deep, high, CREAM, "main", flip=True)
    mesh.flat((LOBBY_BACK, 0, near), high, wide, CREAM, "main", flip=True)
    mesh.flat((RIGHT, LOBBY_HEIGHT, near), deep, wide, WHITE, "main")
    mesh.flat((RIGHT, 0.005, near), wide, deep, TILE, "main")

    # The lift: a steel frame and two doors.
    frame = LOBBY_BACK - 0.05, LOBBY_BACK - 0.01
    doors = LOBBY_BACK - 0.065, LOBBY_BACK - 0.05
    mesh.box(frame, (0, 2.12), (2.35, 3.55), STEEL, "main", 0.4, "+x")
    mesh.box(doors, (0, 2.08), (2.41, 2.945), SILVER, "main", 0.4, "+x")
    mesh.box(doors, (0, 2.08), (2.955, 3.49), SILVER, "main", 0.4, "+x")

    # The glass front has no glass, only its frame.
    front = around(RIGHT, 0.04)
    for z in (near, 2.45, 3.39, far - 0.06):
        mesh.box(front, (0, LOBBY_HEIGHT), (z, z + 0.06), FRAME, "main", 0.4)
    mesh.box(front, (LOBBY_HEIGHT - 0.07, LOBBY_HEIGHT), LOBBY_Z, FRAME, "main", 0.4)
    step = near - 0.1, far + 0.1
    mesh.box((RIGHT - 0.3, RIGHT), (0, 0.12), step, LINE, "main", 0.4)


def add_corner_guards(mesh, x, z, part):
    """Black and yellow, on the two corners of a pillar that a car could hit."""
    half = PILLAR_WIDTH / 2
    out = 1 if part == "main" else -1  # which way the lane is
    face = z + out * half
    for side in (-1, 1):
        edge = x + side * half
        for i in range(8):
            color = YELLOW if i % 2 else BLACK
            bottom = 0.15 + i * 0.12
            height = bottom, bottom + 0.12
            for xs, zs in [
                ((edge, edge + side * 0.018), (face - out * 0.11, face + out * 0.018)),
                ((edge - side * 0.11, edge), (face, face + out * 0.018)),
            ]:
                mesh.box(sorted(xs), height, sorted(zs), color, part, 0.4)


def add_pillars(mesh):
    for x in PILLARS:
        for part, z in PILLAR_ROWS.items():
            for bottom, top, color in BANDS:
                sides = around(x, PILLAR_WIDTH / 2), (bottom, top), around(z, PILLAR_WIDTH / 2)
                mesh.box(*sides, color, part, 0.3, "+y -y")
            add_corner_guards(mesh, x, z, part)


def add_wheel_stops(mesh):
    for bay in BAYS:
        for side in (-0.62, 0.62):
            for z in (BACK + 0.62, FRONT - 0.62):
                for i in range(4):
                    x = bay + side - 0.28 + i * 0.14
                    color = YELLOW if i % 2 else BLACK
                    mesh.box((x, x + 0.14), (0, 0.1), around(z, 0.07), color, "main", 0.4, "-y")


def add_ceiling(mesh):
    long, deep = (LEFT, RIGHT), (BACK, FRONT)
    mesh.flat((LEFT, CEILING, BACK), (RIGHT - LEFT, 0, 0), (0, 0, FRONT - BACK), SLAB, "over")
    for x in PILLARS:
        beam = around(x, 0.2), (CEILING - 0.42, CEILING), deep
        mesh.box(*beam, BEAM, "over", 0.3, "+y +z -z")
    for z in (-0.05, LANE + 0.05):
        beam = long, (CEILING - 0.36, CEILING), around(z, 0.17)
        mesh.box(*beam, BEAM, "over", 0.3, "+y +x -x")
    for x in PILLARS[:-1]:  # a lighter rib between two beams
        rib = around(x + PILLAR_STEP / 2, 0.11), (CEILING - 0.24, CEILING), deep
        mesh.box(*rib, BEAM, "over", 0.35, "+y +z -z")


def add_duct(mesh):
    """The square air duct over the bays, with its joints and grilles."""
    bottom = 2.62
    mesh.box((LEFT, RIGHT), (bottom, bottom + 0.34), (-4.75, -3.85), DUCT, "over", 0.4, "+x -x")
    for x in np.arange(LEFT + 0.6, RIGHT, 1.2):
        joint = around(x, 0.02), (bottom - 0.02, bottom + 0.36), (-4.78, -3.82)
        mesh.box(*joint, SILVER, "over", 0.5)
    for x in np.arange(LEFT + 1.8, RIGHT, 3.6):
        grille = around(x, 0.3), (bottom - 0.03, bottom), (-4.5, -4.1)
        mesh.box(*grille, DARK, "over", 0.4)


def add_cables_and_pipes(mesh):
    long = LEFT, RIGHT
    along = lambda y, z: ((LEFT, y, z), (RIGHT, y, z))
    mesh.box(long, (2.78, 2.8), (2.72, 3.12), TRAY, "over", 0.5, "+x -x")
    mesh.box(long, (2.78, 2.88), (2.72, 2.735), TRAY, "over", 0.5, "+x -x")
    mesh.box(long, (2.78, 2.88), (3.105, 3.12), TRAY, "over", 0.5, "+x -x")
    for i in range(5):
        mesh.pipe(*along(2.82, 2.79 + i * 0.065), 0.022, CABLE, "over", 6, 2)
    for z, radius, color in [
        (0.42, 0.075, RED),
        (0.66, 0.05, RED),
        (5.35, 0.09, SILVER),
        (5.6, 0.055, SILVER),
    ]:
        mesh.pipe(*along(2.8, z), radius, color, "over", 12, 0.8)

    for x in np.arange(LEFT + 1.0, RIGHT, PILLAR_STEP / 2):  # sprinklers
        for start, end in (0.42, -3.6), (0.66, FRONT - 2):
            mesh.pipe((x, 2.86, start), (x, 2.86, end), 0.03, RED, "over", 8, 0.9)
            for z in np.arange(min(start, end) + 0.9, max(start, end), 2.6):
                mesh.pipe((x, 2.86, z), (x, 2.72, z), 0.012, SILVER, "over", 6)
                head = around(x, 0.028), (2.70, 2.72), around(z, 0.028)
                mesh.box(*head, SILVER, "over", 1)
    for x in np.arange(LEFT + 1.5, RIGHT, PILLAR_STEP / 2):  # rods that all of it hangs from
        for z in (0.42, 0.66, 2.74, 3.1, 5.35):
            mesh.pipe((x, 2.8, z), (x, CEILING, z), 0.007, SILVER, "over", 4, 1)
        mesh.box(around(x, 0.02), (2.755, 2.78), (2.68, 3.16), SILVER, "over", 1)


def add_rim(mesh):
    long, thick = (RIGHT - LEFT + 0.4, 0, 0), 0.2
    mesh.flat((LEFT - thick, CEILING, BACK - thick), (0, 0, thick), long, RIM, "rim", 2)
    mesh.flat((RIGHT, CEILING, BACK), (0, 0, FRONT - BACK), (thick, 0, 0), RIM, "rim", 2)


def add_wall_boxes(mesh):
    """On the back wall: the fire hydrant, a charger with its cable over the last bay, and the electric box."""
    mesh.box((6.0, 6.62), (0.25, 1.75), (BACK, BACK + 0.2), RED, "main", 0.35, "-z")
    x = BAYS[-1] + 1.0
    mesh.box(around(x, 0.19), (1.05, 1.6), (BACK, BACK + 0.17), PLASTIC, "main", 0.2, "-z")
    screen = around(x, 0.13), (1.32, 1.52), (BACK + 0.17, BACK + 0.178)
    mesh.box(*screen, BLACK, "main", 0.3)

    # The cable, from the charger down to the floor and up to the plug.
    bends = [
        (x - 0.05, 1.05, BACK + 0.1),
        (x - 0.1, 0.5, BACK + 0.25),
        (x - 0.02, 0.12, BACK + 0.5),
        (x + 0.1, 0.03, BACK + 1.3),
        (x + 0.06, 0.03, BACK + 2.0),
        (x - 0.02, 0.3, BACK + 2.12),
        (x - 0.06, 0.8, BACK + 1.95),
    ]
    cable = CubicSpline(np.linspace(0, 1, len(bends)), bends)(np.linspace(0, 1, 26))
    cable[:, 1] = np.maximum(cable[:, 1], 0.018)
    for start, end in pairwise(cable):
        mesh.pipe(start, end, 0.016, CABLE, "main", 6)

    mesh.box((-9.4, -8.7), (0.9, 1.8), (BACK, BACK + 0.16), STEEL, "main", 0.4, "-z")


def add_lamps(mesh):
    """Only what holds the tubes. The page draws the tubes themselves (src/room.js)."""
    for _, x, z in TUBES:
        mesh.box(around(x, 0.63), (2.735, 2.79), around(z, 0.065), PLASTIC, "over", 0.4)


def build_garage():
    # light.npz holds the light of each point, in this order. After a change in the shape light.py has to run again.
    mesh = Mesh()
    add_walls(mesh)
    add_lobby(mesh)
    add_pillars(mesh)
    add_wheel_stops(mesh)
    add_ceiling(mesh)
    add_duct(mesh)
    add_cables_and_pipes(mesh)
    add_rim(mesh)
    add_wall_boxes(mesh)
    add_lamps(mesh)
    return mesh.finish()
