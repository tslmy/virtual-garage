"""六菱驰野, an invented petrol SUV of about 2014: the shape of the body and the outline of every panel cut from it."""

from math import pi

import numpy as np
import shapely
from carkit import VIEWS, Panel, Skin, around, curve, flat, over, smax, smin, step, tilted
from scipy.interpolate import CubicSpline
from shapely.geometry import Polygon, box

FRONT, REAR, TRACK, TYRE = (
    -1.32,
    1.34,
    0.785,
    0.351,
)  # axles (y), half track, tyre radius (225/55 R18)

# ---------- the shape ----------
section = curve(
    (0.18, -0.075),
    (0.28, -0.040),
    (0.40, -0.018),
    (0.58, -0.004),
    (0.76, 0),
    (0.92, -0.004),
    (1.02, -0.020),
    (1.10, -0.048),
    (1.22, -0.10),
)
deck = curve(
    (-2.4, 0.74),
    (-2.15, 0.875),
    (-1.9, 0.968),
    (-1.5, 1.042),
    (-1.1, 1.090),
    (-0.5, 1.10),
    (0.6, 1.10),
    (1.6, 1.10),
    (2.4, 1.08),
)
nose = curve(
    (0.18, 1.99),
    (0.26, 2.09),
    (0.36, 2.155),
    (0.50, 2.200),
    (0.62, 2.212),
    (0.74, 2.205),
    (0.84, 2.172),
    (0.93, 2.10),
    (1.04, 1.96),
)
tail = curve(
    (0.18, 2.15),
    (0.28, 2.255),
    (0.40, 2.320),
    (0.52, 2.345),
    (0.60, 2.338),
    (0.65, 2.312),
    (0.75, 2.300),
    (0.88, 2.306),
    (1.00, 2.292),
    (1.10, 2.255),
    (1.25, 2.18),
)
belt = lambda y: 1.085 + 0.035 * (y + 0.6)  # the lower edge of the windows


def side(y, z):
    w = (
        0.893
        + section(z)
        - 0.060 * np.maximum((-y - 0.6) / 1.4, 0) ** 2.4
        - 0.055 * np.maximum((y - 0.9) / 1.2, 0) ** 2.4
    )
    c = z - (0.900 + 0.030 * (y + 1.3))
    w = w + 0.013 * np.exp(-np.sqrt(c * c + 0.006**2) / 0.06) * step(
        -1.95, -1.4, y
    )  # the shoulder line
    c = z - (0.590 + 0.070 * (y + 0.8))
    w = w - 0.010 * np.exp(-((c / 0.075) ** 2)) * step(-0.95, -0.4, y) * (
        1 - step(0.6, 1.1, y)
    )  # a hollow along the doors
    for axle in (FRONT, REAR):
        w = w + 0.016 * np.exp(-(((np.hypot(y - axle, z - TYRE) - 0.405) / 0.075) ** 2)) * step(
            0.15, 0.35, z
        )
    return w


def lower(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = (
        deck(y)
        - 0.045 * (x / 0.8) ** 2.6
        + 0.014 * step(0, 0.05, 0.56 - 0.10 * step(-1.0, -2.0, y) - x) * step(-0.6, -1.0, y)
    )  # two folds along the bonnet
    recess = 0.024 * step(0.335, 0.275, x) * step(0.675, 0.715, z) * step(0.905, 0.860, z)
    f = smax(x - side(y, z), z - top, 0.085)
    f = smax(f, -y - nose(z) + 0.090 * (x / 0.6) ** 2.4, 0.20 - 0.09 * step(0.62, 0.9, z))
    return smax(
        smax(f, y - tail(z) + 0.070 * (x / 0.6) ** 2.5 + recess, 0.19 - 0.08 * step(0.7, 1.0, z)),
        0.20 - z,
        0.05,
    )


def house(p):  # the part with the windows
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    up = z - 1.08
    u2 = (x / 0.6) ** 2
    wall = 0.842 - 0.20 * up - 0.30 * up * up - 0.030 * ((y - 0.2) / 1.1) ** 2
    front = y - 0.090 * u2 + 1.03
    roof = smin(
        1.095 + 0.64 * front - 0.07 * front**2, 1.655 - 0.030 * (y - 0.45) ** 2 - 0.032 * u2, 0.15
    )
    back = 2.250 - 0.50 * up - 0.25 * up * up - 0.060 * u2
    return smax(smax(smax(x - wall, z - roof, 0.10), y - back, 0.10), 0.92 - z, 0.02)


skin = Skin(lambda p: smin(lower(p), house(p), 0.03))

# ---------- outlines ----------
SILL, CLAD = 0.235, 0.400  # the black band round the bottom runs between these heights
FLANK, TOP, NOSE, TAIL, BONNET = (
    tilted(24),
    flat(),
    around(-1.35, -1),
    around(1.30, 1),
    over(-1.35, 0.40, -1),
)
panel = lambda chart, *lines, round=0: Panel.drawn(skin, chart, *lines, round=round)


def arch(axle, r=0.380):
    a = np.linspace(-0.31, pi + 0.31, 40)
    return panel(FLANK, ("side", [(axle + r * np.cos(t), TYRE + r * np.sin(t)) for t in a]))


mirror = lambda pts: [(-x, y) for x, y in pts[::-1]]


def across(
    chart, *lines, round=0
):  # drawn for one side, from the middle out and back to the middle
    return panel(chart, *lines, *[(v, mirror(p)) for v, p in lines[::-1]], round=round)


screen = across(
    TOP,
    ("top", [(0, -0.995), (0.42, -0.948), (0.735, -0.850)]),
    ("top", [(0.735, -0.850), (0.680, -0.53), (0.605, -0.225)]),
    ("top", [(0.605, -0.225), (0.33, -0.268), (0, -0.283)]),
    round=0.03,
)
roof = across(
    TOP,
    ("top", [(0, -0.255), (0.33, -0.240), (0.610, -0.198)]),
    ("top", [(0.610, -0.198), (0.622, 0.75), (0.565, 1.885)]),
    ("top", [(0.565, 1.885), (0.3, 1.915), (0, 1.925)]),
)
sunroof = across(
    TOP,
    ("top", [(0, -0.10), (0.30, -0.09), (0.440, -0.065)]),
    ("top", [(0.440, -0.065), (0.445, 0.45), (0.435, 0.98)]),
    ("top", [(0.435, 0.98), (0.2, 1.0), (0, 1.0)]),
    round=0.04,
)
cowl = across(
    TOP,
    ("top", [(0, -1.115), (0.42, -1.075), (0.775, -0.955)]),
    ("top", [(0.775, -0.955), (0.745, -0.840)]),
    ("top", [(0.745, -0.840), (0.42, -0.938), (0, -0.985)]),
)
tip = skin.cast(*VIEWS["top"](np.array([0.660]), np.array([-1.90])))[0]
bonnet = across(
    BONNET,
    ("top", [(0, -1.110), (0.42, -1.070), (0.770, -0.950)]),
    ("top", [(0.770, -0.950), (0.758, -1.40), tip[:2]]),
    ("front", [tip[[0, 2]], (0.52, 0.905), (0.30, 0.872), (0, 0.860)]),
    round=0.02,
)
hatch_line = across(
    TAIL,
    ("rear", [(0, 0.610), (0.30, 0.612), (0.590, 0.640)]),
    ("rear", [(0.590, 0.640), (0.640, 0.80), (0.665, 0.95), (0.668, 1.10)]),
    ("rear", [(0.668, 1.10), (0.630, 1.33), (0.560, 1.525)]),
    ("top", [(0.560, 1.900), (0.3, 1.930), (0, 1.940)]),
    round=0.03,
)
glass_r = across(
    TAIL,
    ("rear", [(0, 1.165), (0.30, 1.168), (0.595, 1.190)]),
    ("rear", [(0.595, 1.190), (0.565, 1.34), (0.510, 1.478)]),
    ("rear", [(0.510, 1.478), (0.3, 1.508), (0, 1.516)]),
    round=0.035,
)

door_f = panel(
    FLANK,
    ("side", [(-0.800, CLAD), (-0.835, 0.70), (-0.825, 0.92), (-0.810, 1.075)]),
    ("side", [(-0.810, 1.075), (-0.52, 1.275), (-0.12, 1.482)]),
    ("side", [(-0.12, 1.482), (0.06, 1.525), (0.25, 1.545)]),
    ("side", [(0.25, 1.545), (0.27, 1.0), (0.245, CLAD)]),
    round=0.02,
)
door_r = panel(
    FLANK,
    ("side", [(0.245, CLAD), (0.27, 1.0), (0.25, 1.545)]),
    ("side", [(0.25, 1.545), (0.75, 1.555), (1.185, 1.530)]),
    ("side", [(1.185, 1.530), (1.235, 1.30), (1.245, 1.10)]),
    ("side", [(1.245, 1.10), (1.200, 0.92), (1.06, 0.748)]),
    ("side", [(1.06, 0.748), (0.905, 0.585), (0.850, CLAD)]),
    round=0.02,
)
win_f = panel(
    FLANK,
    ("side", [(-0.690, belt(-0.69)), (0.205, belt(0.205))]),
    ("side", [(0.205, belt(0.205)), (0.190, 1.494)]),
    ("side", [(0.190, 1.494), (0.0, 1.468), (-0.14, 1.422)]),
    ("side", [(-0.14, 1.422), (-0.42, 1.272), (-0.690, belt(-0.69))]),
    round=0.012,
)
win_r = panel(
    FLANK,
    ("side", [(0.340, belt(0.34)), (1.175, belt(1.175))]),
    ("side", [(1.175, belt(1.175)), (1.165, 1.32), (1.130, 1.482)]),
    ("side", [(1.130, 1.482), (0.75, 1.505), (0.325, 1.498)]),
    ("side", [(0.325, 1.498), (0.340, belt(0.34))]),
    round=0.012,
)
win_q = panel(
    FLANK,
    ("side", [(1.310, belt(1.31) + 0.004), (1.50, 1.188), (1.690, 1.262)]),
    ("side", [(1.690, 1.262), (1.660, 1.355), (1.585, 1.428)]),
    ("side", [(1.585, 1.428), (1.43, 1.458), (1.262, 1.474)]),
    ("side", [(1.262, 1.478), (1.300, 1.32), (1.310, belt(1.31) + 0.004)]),
    round=0.02,
)


def flat_on(chart, *segs, round=0.012):  # an outline given on the flat map itself
    s = [
        CubicSpline(np.linspace(0, 1, len(s)), np.array(s))(np.linspace(0, 1, 24))
        if len(s) > 2
        else np.array(s)
        for s in segs
    ]
    return Panel(
        skin,
        chart,
        Polygon(np.concatenate(s)).buffer(0).buffer(-round).buffer(2 * round).buffer(-round),
    )


def wide(chart, *segs, round=0.012):
    return flat_on(
        chart, *segs, *[mirror(s) for s in segs[::-1]], round=round
    )  # half given, from the bottom middle to the top middle


half = lambda p: Panel(skin, p.chart, p.shape.intersection(box(-0.05, -9, 9, 9)))


def twin(p, chart=None):
    s = p.on(chart or p.chart)
    return Panel(
        skin, chart or p.chart, shapely.affinity.scale(s, -1, 1, origin=(0, 0)).union(s)
    )  # both sides, on a map with the middle at 0


band = lambda p, z0, z1: Panel(
    skin, p.chart, p.shape.intersection(box(-9, z0, 9, z1))
)  # NOSE and TAIL: between two heights

lamp_f = flat_on(
    NOSE,
    [(0.440, 0.772), (0.62, 0.770), (0.85, 0.806), (1.00, 0.862)],
    [(1.00, 0.862), (1.050, 0.905), (1.045, 0.940)],
    [(1.045, 0.940), (0.85, 0.955), (0.62, 0.935), (0.405, 0.868)],
    [(0.405, 0.868), (0.440, 0.772)],
).cut(bonnet, gap=0.004)
grille = wide(
    NOSE,
    [(0, 0.688), (0.2, 0.690), (0.325, 0.700)],
    [(0.325, 0.700), (0.400, 0.775)],
    [(0.400, 0.775), (0.375, 0.848)],
    [(0.375, 0.848), (0.2, 0.845), (0, 0.842)],
    round=0.012,
)
intake = wide(
    NOSE, [(0, 0.372), (0.36, 0.378)], [(0.36, 0.378), (0.410, 0.505)], [(0.410, 0.505), (0, 0.512)]
)
fog = flat_on(
    NOSE,
    [(0.505, 0.448), (0.80, 0.468)],
    [(0.80, 0.468), (0.815, 0.560), (0.780, 0.600)],
    [(0.780, 0.600), (0.60, 0.575), (0.485, 0.535)],
    [(0.485, 0.535), (0.505, 0.448)],
    round=0.018,
)
bumper_f = wide(
    NOSE,
    [(0, SILL), (1.45, SILL)],
    [(1.45, SILL), (1.45, 0.700)],
    [(1.45, 0.700), (1.15, 0.728), (0.99, 0.845)],
    [(0.99, 0.845), (0.93, 0.97)],
    [(0.93, 0.97), (0, 0.97)],
    round=0,
)
skid_f = wide(
    NOSE,
    [(0, SILL + 0.02), (0.30, SILL + 0.02)],
    [(0.30, SILL + 0.02), (0.35, 0.352)],
    [(0.35, 0.352), (0, 0.352)],
)
lamp_r = flat_on(
    TAIL,
    [(0.330, 0.950), (0.48, 0.915), (0.62, 0.868), (0.80, 0.862)],
    [(0.80, 0.862), (0.930, 0.960), (0.925, 1.030)],
    [(0.925, 1.030), (0.72, 1.062), (0.50, 1.050), (0.335, 1.028)],
    [(0.335, 1.028), (0.330, 0.950)],
)
lamp_out, lamp_in = lamp_r.cut(half(hatch_line), gap=0.004), lamp_r.keep(hatch_line, 0.004)
bumper_r = wide(
    TAIL,
    [(0, SILL), (1.6, SILL)],
    [(1.6, SILL), (1.6, 0.690)],
    [(1.6, 0.690), (1.0, 0.700), (0.60, 0.685)],
    [(0.60, 0.685), (0, 0.685)],
    round=0,
).cut(hatch_line)
skid_r = wide(
    TAIL,
    [(0, SILL + 0.02), (0.34, SILL + 0.02)],
    [(0.34, SILL + 0.02), (0.40, 0.365)],
    [(0.40, 0.365), (0, 0.365)],
)
arches = [arch(a) for a in (FRONT, REAR)]
flares = [arch(a, 0.437).cut(h, gap=0) for a, h in zip((FRONT, REAR), arches)]
discs = [arch(a, 0.437) for a in (FRONT, REAR)]

region = lambda y0, y1, z0: panel(
    FLANK, ("side", [(y0, z0), (y1, z0)]), ("top", [(0.35, y1), (0.35, y0)])
)
sill = panel(
    FLANK,
    ("side", [(-0.95, SILL), (0.97, SILL)]),
    ("side", [(0.97, SILL), (0.97, CLAD - 0.002)]),
    ("side", [(0.97, CLAD - 0.002), (-0.95, CLAD - 0.002)]),
).cut(*discs)
flank = region(-0.95, 2.02, CLAD)
door_line = panel(
    FLANK,
    (
        "side",
        [(-0.800, CLAD - 0.1), (-0.800, CLAD), (-0.835, 0.70), (-0.825, 0.92), (-0.810, 1.075)],
    ),
    ("side", [(-0.810, 1.075), (-0.84, 1.13)]),
    ("side", [(-0.84, 1.13), (-0.2, 1.13), (-0.2, CLAD - 0.1)]),
)
fender = region(-1.98, -0.5, SILL).cut(
    door_line, half(bonnet), half(cowl), half(screen), discs[0], half(bumper_f), lamp_f
)
fender.shape = fender.shape.intersection(box(-3, -1, -0.86, 2).union(box(-3, -1, 0, 0.60)))
quarter = flank.cut(
    door_f,
    door_r,
    half(roof),
    half(screen),
    half(hatch_line),
    half(cowl),
    half(bonnet),
    *discs,
    half(bumper_r),
    half(bumper_f),
    lamp_out,
    fender,
    win_q,
)
corner = Panel(skin, TAIL, box(0.45, 0.55, 1.2, 1.55)).cut(
    half(hatch_line), lamp_out, half(bumper_r), quarter, half(roof), win_q, discs[1], gap=0.0016
)
