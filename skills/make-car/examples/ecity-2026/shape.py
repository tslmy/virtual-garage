"""永安小满, an invented electric city car of about 2026: the shape of the body and the outline of every panel cut from it."""

from math import pi

import numpy as np
import shapely
from carkit import Panel, Skin, around, curve, flat, over, polys, smax, smin, step, tilted
from shapely.geometry import box

FRONT, REAR, TRACK, TYRE = (
    -1.225,
    1.275,
    0.745,
    0.306,
)  # axles (y), half track, tyre radius (185/55 R16)

# ---------- the skin: a soft lower body and a round cabin that share one tail ----------
section = curve(
    (0.10, -0.100),
    (0.18, -0.062),
    (0.30, -0.024),
    (0.45, -0.006),
    (0.62, 0),
    (0.78, -0.006),
    (0.90, -0.026),
    (1.00, -0.052),
    (1.12, -0.095),
    (1.6, -0.32),
)
deck = curve(
    (-2.2, 0.60),
    (-1.95, 0.800),
    (-1.75, 0.902),
    (-1.45, 0.972),
    (-1.1, 1.012),
    (-0.7, 1.025),
    (0.3, 1.03),
    (1.2, 1.045),
    (2.2, 1.05),
)
nose = curve(
    (0.10, 1.74),
    (0.18, 1.815),
    (0.28, 1.878),
    (0.42, 1.918),
    (0.56, 1.930),
    (0.68, 1.920),
    (0.78, 1.892),
    (0.88, 1.83),
    (1.0, 1.70),
)
tail = curve(
    (0.10, 1.74),
    (0.18, 1.82),
    (0.30, 1.888),
    (0.45, 1.924),
    (0.60, 1.930),
    (0.75, 1.918),
    (0.90, 1.888),
    (1.05, 1.838),
    (1.20, 1.768),
    (1.35, 1.682),
    (1.50, 1.585),
    (1.7, 1.44),
)
belt = lambda y: 0.985 + 0.018 * (y + 0.6)  # the lower edge of the windows
blunt = lambda x: 0.118 * (np.abs(x) / 0.6) ** 2.3  # how far the corners draw back, seen from above


def side(y, z):
    w = (
        0.858
        + section(z)
        - 0.060 * np.maximum((-y - 0.45) / 1.4, 0) ** 2.2
        - 0.070 * np.maximum((y - 0.6) / 1.3, 0) ** 2.2
    )
    for axle in (FRONT, REAR):
        w = w + 0.016 * np.exp(-(((np.hypot(y - axle, z - TYRE) - 0.345) / 0.075) ** 2)) * step(
            0.15, 0.35, z
        )  # soft lips round the wheels
    return w - 0.012 * np.exp(-(((z - 0.50) / 0.085) ** 2)) * step(-0.95, -0.5, y) * (
        1 - step(0.55, 1.0, y)
    )  # a shallow hollow along the doors


def lower(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = deck(y) - 0.075 * (x / 0.8) ** 2.6
    f = smax(x - side(y, z), z - top, 0.14)
    f = smax(f, -y - nose(z) + blunt(x), 0.26 - 0.10 * step(0.55, 0.8, z))
    plate = (
        0.016 * step(0.320, 0.265, x) * step(0.625, 0.660, z) * step(0.850, 0.815, z)
    )  # a flat hollow for the rear number plate
    return smax(smax(f, y - tail(z) + blunt(x) + plate, 0.24), 0.17 - z, 0.05)


def house(p):  # the part with the windows
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    up = z - 0.97
    wall = (
        0.800
        - 0.20 * up
        - 0.34 * up * up
        - 0.050 * np.maximum((-y + 0.1) / 1.1, 0) ** 2
        - 0.085 * np.maximum((y - 0.4) / 1.2, 0) ** 2
    )
    ahead = y - 0.105 * (x / 0.6) ** 2 + 1.035  # metres behind the foot of the windscreen
    roof = smin(
        0.985 + 0.84 * ahead - 0.13 * ahead**2,
        1.560 - 0.050 * (y - 0.12) ** 2 - 0.040 * (x / 0.6) ** 2,
        0.16,
    )
    return smax(smax(smax(x - wall, z - roof, 0.15), y - tail(z) + blunt(x), 0.17), 0.80 - z, 0.02)


skin = Skin(lambda p: smin(lower(p), house(p), 0.03 + 0.07 * step(1.2, 1.6, p[:, 1])))

# ---------- outlines ----------
SILL, SEAM = 0.185, 1.300  # SEAM: where the side becomes the rear wing; same skin, no gap
FLANK, TOP, NOSE, TAIL, WING_F, WING_R, LID = (
    tilted(28),
    flat(),
    around(-1.0, -1),
    around(1.0, 1),
    around(-0.42, -1, rise=0.22),
    around(0.32, 1, rise=0.30),
    over(0.95, 0.85, 1),
)
BONNET = over(-1.1, 0.35, -1)
panel = lambda chart, *lines, round=0: Panel.drawn(skin, chart, *lines, round=round)
mirror = lambda pts: [(-x, y) for x, y in pts[::-1]]


def across(
    chart, *lines, round=0
):  # drawn for one side, from the middle out and back to the middle
    return panel(chart, *lines, *[(v, mirror(p)) for v, p in lines[::-1]], round=round)


def arch(axle, r=0.342):
    a = np.linspace(-0.36, pi + 0.36, 40)
    return panel(FLANK, ("side", [(axle + r * np.cos(t), TYRE + r * np.sin(t)) for t in a]))


def both(p):
    return Panel(
        skin, p.chart, shapely.affinity.scale(p.shape, -1, 1, origin=(0, 0)).union(p.shape)
    )


def half(p):
    return Panel(
        skin, p.chart, p.shape.intersection(box(-0.05, -9, 9, 9))
    )  # the left half of a piece that spans the car


def discs(chart, *xyr, melt=0.05):
    return Panel(
        skin,
        chart,
        shapely.union_all([shapely.Point(x, y).buffer(r, 32) for x, y, r in xyr])
        .buffer(melt, 32)
        .buffer(-melt, 32),
    )  # discs that melt into one bean


# glass and roof, from above
screen = across(
    TOP,
    ("top", [(0, -0.985), (0.38, -0.935), (0.665, -0.840)]),
    ("top", [(0.665, -0.840), (0.620, -0.56), (0.545, -0.265)]),
    ("top", [(0.545, -0.265), (0.3, -0.305), (0, -0.320)]),
    round=0.05,
)
roof = across(
    TOP,
    ("top", [(0, -0.290), (0.3, -0.275), (0.550, -0.232)]),
    ("top", [(0.550, -0.232), (0.575, 0.45), (0.520, 1.300)]),
    ("top", [(0.520, 1.300), (0.28, 1.375), (0, 1.392)]),
    round=0.03,
)
cowl = across(
    TOP,
    ("top", [(0, -1.100), (0.40, -1.055), (0.715, -0.940)]),
    ("top", [(0.715, -0.940), (0.680, -0.825)]),
    ("top", [(0.680, -0.825), (0.38, -0.920), (0, -0.972)]),
)
bonnet = across(
    BONNET,
    ("top", [(0, -1.095), (0.40, -1.050), (0.710, -0.935)]),
    ("top", [(0.710, -0.935), (0.700, -1.25), (0.610, -1.62)]),
    ("top", [(0.610, -1.62), (0.52, -1.735), (0.30, -1.810), (0, -1.835)]),
    round=0.05,
)

# the tailgate and its window, from behind
gate = across(
    LID,
    ("top", [(0, 1.398), (0.28, 1.381), (0.500, 1.315)]),
    ("rear", [(0.500, 1.448), (0.585, 1.22), (0.625, 0.98), (0.612, 0.80), (0.560, 0.640)]),
    ("rear", [(0.560, 0.640), (0.30, 0.612), (0, 0.608)]),
    round=0.04,
)
glass_r = across(
    LID,
    ("rear", [(0, 1.415), (0.25, 1.408), (0.440, 1.385)]),
    ("rear", [(0.440, 1.385), (0.515, 1.20), (0.540, 1.055)]),
    ("rear", [(0.540, 1.055), (0.30, 1.022), (0, 1.015)]),
    round=0.07,
)

# doors and side windows, from the side
door_f = panel(
    FLANK,
    ("side", [(-0.735, 0.300), (-0.775, 0.55), (-0.780, 0.80), (-0.755, 0.985)]),
    ("side", [(-0.755, 0.985), (-0.50, 1.205), (-0.17, 1.405)]),
    ("side", [(-0.17, 1.405), (0.05, 1.448), (0.355, 1.466)]),
    ("side", [(0.355, 1.466), (0.385, 0.95), (0.360, 0.300)]),
    round=0.03,
)
door_r = panel(
    FLANK,
    ("side", [(0.360, 0.300), (0.385, 0.95), (0.355, 1.466)]),
    ("side", [(0.355, 1.466), (0.70, 1.458), (0.98, 1.415)]),
    ("side", [(0.98, 1.415), (1.175, 1.300), (1.255, 1.080), (1.200, 0.86)]),
    ("side", [(1.200, 0.86), (1.03, 0.690), (0.915, 0.50), (0.865, 0.300)]),
    round=0.03,
)
win_f = panel(
    FLANK,
    ("side", [(-0.640, belt(-0.64)), (0.312, belt(0.31))]),
    ("side", [(0.312, belt(0.31)), (0.288, 1.408)]),
    ("side", [(0.288, 1.408), (0.05, 1.392), (-0.13, 1.352)]),
    ("side", [(-0.13, 1.352), (-0.42, 1.175), (-0.640, belt(-0.64))]),
    round=0.022,
)
win_r = panel(
    FLANK,
    ("side", [(0.442, belt(0.44)), (1.060, belt(1.06))]),
    ("side", [(1.060, belt(1.06)), (1.165, 1.060), (1.105, 1.250), (0.930, 1.358)]),
    ("side", [(0.930, 1.358), (0.70, 1.400), (0.418, 1.408)]),
    ("side", [(0.418, 1.408), (0.442, belt(0.44))]),
    round=0.022,
)
arch_f, arch_r = arch(FRONT), arch(REAR)

# lamps: two discs that melt into a grain, lying down in front and standing up behind
lamp_f = discs(NOSE, (0.545, 0.722, 0.086), (0.706, 0.736, 0.052), melt=0.12)
lamp_r = discs(TAIL, (0.712, 0.905, 0.064), (0.720, 0.765, 0.047), melt=0.12)
intake = Panel(skin, NOSE, shapely.LineString([(-0.36, 0.335), (0.36, 0.335)]).buffer(0.052, 24))
bumper_f = Panel(skin, NOSE, box(-0.97, SILL, 0.97, 0.98))
bumper_r = Panel(skin, TAIL, box(-1.07, SILL, 1.07, 0.640))
chin, diffuser = (
    Panel(skin, NOSE, box(-0.97, SILL, 0.97, 0.238)),
    Panel(skin, TAIL, box(-1.07, SILL, 1.07, 0.300)),
)  # dark lower edges

# what is left of the side, in three pieces: front wing, frame round the doors, rear wing
region = lambda chart, y0, y1: panel(
    chart, ("side", [(y0, SILL), (y1, SILL)]), ("top", [(0.30, y1), (0.30, y0)])
)
door_line = panel(
    FLANK,
    ("side", [(-0.735, SILL), (-0.735, 0.300)]),
    ("side", [(-0.735, 0.300), (-0.775, 0.55), (-0.780, 0.80), (-0.755, 0.985)]),
    ("side", [(-0.755, 0.985), (-0.86, 1.02)]),
    ("side", [(0, 1.30), (0, SILL)]),
)
skirt = panel(FLANK, ("side", [(-1.0, 0.272), (1.1, 0.272)]), ("side", [(1.1, SILL), (-1.0, SILL)]))
neighbours = [half(p) for p in (bonnet, cowl, screen, roof, gate, bumper_f, bumper_r)] + [
    arch_f,
    arch_r,
    door_f,
    door_r,
    lamp_f,
    lamp_r,
]
wing_f = region(WING_F, -1.50, -0.60).cut(
    skirt, door_line, half(bonnet), half(cowl), half(screen), arch_f, lamp_f, half(bumper_f)
)
frame = region(FLANK, -0.95, SEAM).cut(*neighbours, skirt).cut(wing_f)
wing_r = (
    Panel(skin, WING_R, box(0.20, -0.35, 1.35, 1.10))
    .cut(
        half(roof), half(gate), Panel(skin, TAIL, box(0, SILL, 1.30, 0.640)), arch_r, lamp_r, door_r
    )
    .cut(frame, gap=0)
)
wing_r.shape = max(polys(wing_r.shape), key=lambda g: g.bounds[3])  # the piece above the bumper
