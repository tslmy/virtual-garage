"""南风 E520, an invented electric sedan of about 2021: the shape of the body and the outline of every panel cut from it."""

from math import pi

import numpy as np
import shapely
from carkit import VIEWS, Panel, Skin, around, curve, flat, over, smax, smin, step, tilted
from scipy.interpolate import CubicSpline
from shapely.geometry import Polygon, box

FRONT, REAR, TRACK, TYRE, SILL = (
    -1.40,
    1.40,
    0.790,
    0.334,
    0.200,
)  # axles (y), half track, tyre radius (215/55 R17), lowest edge
belt = lambda y: 0.982 + 0.030 * (y + 0.6)  # the lower edge of the windows

# ---------- the shape ----------
section = curve(
    (0.10, -0.120),
    (0.20, -0.062),
    (0.32, -0.024),
    (0.46, -0.008),
    (0.62, 0),
    (0.78, -0.001),
    (0.90, -0.012),
    (0.98, -0.036),
    (1.10, -0.080),
)  # how far the side leans in
deck = curve(
    (-2.6, 0.60),
    (-2.3, 0.730),
    (-2.0, 0.835),
    (-1.5, 0.948),
    (-1.0, 1.012),
    (-0.3, 1.012),
    (0.5, 1.008),
    (1.2, 1.045),
    (1.8, 1.108),
    (2.2, 1.128),
    (2.6, 1.118),
)
nose = curve(
    (0.10, 2.05),
    (0.18, 2.15),
    (0.28, 2.215),
    (0.40, 2.248),
    (0.52, 2.260),
    (0.62, 2.255),
    (0.71, 2.230),
    (0.80, 2.170),
    (0.90, 2.06),
)
tail = curve(
    (0.10, 2.26),
    (0.20, 2.38),
    (0.32, 2.452),
    (0.46, 2.484),
    (0.58, 2.486),
    (0.68, 2.462),
    (0.76, 2.440),
    (0.86, 2.442),
    (0.97, 2.468),
    (1.08, 2.490),
    (1.2, 2.485),
)
bump = lambda t: np.exp(-t * t)


def side(y, z):
    w = (
        0.908
        + section(z)
        - 0.062 * np.maximum((-y - 0.55) / 1.45, 0) ** 2.4
        - 0.066 * np.maximum((y - 1.0) / 1.25, 0) ** 2.4
    )
    crease = z - (0.862 + 0.034 * (y + 1.4))
    w = w + 0.012 * np.exp(-np.sqrt(crease**2 + 0.005**2) / 0.045) * step(-2.0, -1.4, y) * (
        1 - step(2.0, 2.35, y)
    )
    w = w - 0.017 * bump((z - 0.475 - 0.045 * y) / 0.085) * step(-1.0, -0.6, y) * (
        1 - step(0.75, 1.1, y)
    )  # a hollow along the doors
    w = w + 0.014 * bump((y - 1.45) / 0.42) * step(0.55, 0.85, z)  # broad hips
    for axle in (FRONT, REAR):
        w = w + 0.012 * bump((np.hypot(y - axle, z - TYRE) - 0.385) / 0.055) * step(0.15, 0.35, z)
    return w


def lower(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = (
        deck(y)
        - (0.054 - 0.012 * step(1.4, 2.0, y)) * (x / 0.84) ** 2.6
        + 0.010 * step(0, 0.06, x - 0.50 + 0.10 * step(-1.0, -2.1, y)) * step(-0.7, -1.1, y)
    )
    top = top + 0.012 * step(2.28, 2.44, y)  # the lip of the boot
    plate = 0.020 * step(0.330, 0.280, x) * step(0.690, 0.725, z) * step(0.875, 0.845, z)
    f = smax(x - side(y, z), z - top, 0.075)
    f = smax(f, -y - nose(z) + 0.105 * (x / 0.65) ** 2.3, 0.20 - 0.10 * step(0.50, 0.75, z))
    return smax(
        smax(f, y - tail(z) + 0.085 * (x / 0.65) ** 2.5 + plate, 0.17 - 0.10 * step(0.70, 0.95, z)),
        0.17 - z,
        0.05,
    )


def house(p):  # the part with the windows
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    up = z - 0.98
    u2 = (x / 0.63) ** 2
    wall = 0.842 - 0.29 * up - 0.43 * up * up - 0.034 * ((y - 0.2) / 1.2) ** 2
    front, back = y - 0.090 * u2 + 1.01, 2.13 - y - 0.070 * u2
    roof = smin(
        smin(
            1.000 + 0.525 * front - 0.045 * front**2, 1.085 + 0.425 * back - 0.030 * back**2, 0.10
        ),
        1.500 - 0.085 * (y - 0.32) ** 2 - 0.035 * u2,
        0.16,
    )
    return smax(
        smax(smax(x - wall, z - roof, 0.11), 0.80 - z, 0.02), y - 2.25, 0.05
    )  # it ends inside the boot


skin = Skin(lambda p: smin(lower(p), house(p), 0.020 + 0.10 * step(1.7, 2.1, p[:, 1])))

# ---------- maps, and ways to draw on them ----------
FLANK, TOP, NOSE, TAIL, BONNET, BOOT = (
    tilted(28),
    flat(),
    around(-1.45, -1),
    around(1.45, 1),
    over(-1.45, 0.30, -1),
    over(1.85, 0.50, 1),
)
mirror = lambda pts: [(-x, y) for x, y in pts[::-1]]


def panel(chart, *lines, round=0):
    return Panel.drawn(skin, chart, *lines, round=round)


def across(chart, *lines, round=0):
    return panel(
        chart, *lines, *[(v, mirror(p)) for v, p in lines[::-1]], round=round
    )  # drawn from the middle out, then mirrored


def flat_on(chart, *segs, round=0.012):  # drawn straight on the map
    pts = np.concatenate(
        [
            CubicSpline(np.linspace(0, 1, len(s)), np.array(s))(np.linspace(0, 1, 24))
            if len(s) > 2
            else np.array(s)
            for s in segs
        ]
    )
    return Panel(
        skin, chart, Polygon(pts).buffer(0).buffer(-round).buffer(2 * round).buffer(-round)
    )


def flat_across(chart, *segs, round=0.012):
    return flat_on(chart, *segs, *[mirror(s) for s in segs[::-1]], round=round)


def arch(axle, r=0.372):
    a = np.linspace(-0.33, pi + 0.33, 40)
    return panel(FLANK, ("side", [(axle + r * np.cos(t), TYRE + r * np.sin(t)) for t in a]))


def strip(*corners, round=0):
    return panel(
        FLANK, *[("side", [a, b]) for a, b in zip(corners, corners[1:] + corners[:1])], round=round
    )


def half(p):
    return Panel(skin, p.chart, p.shape.intersection(box(-0.05, -9, 9, 9)))


def other(p):
    return Panel(skin, p.chart, shapely.affinity.scale(p.shape, -1, 1, origin=(0, 0)))


def twin(p, chart=None):
    s = p.on(chart or p.chart)
    return Panel(skin, chart or p.chart, shapely.affinity.scale(s, -1, 1, origin=(0, 0)).union(s))


# ---------- glass, roof, lids ----------
screen = across(
    TOP,
    ("top", [(0, -0.985), (0.42, -0.940), (0.735, -0.850)]),
    ("top", [(0.735, -0.850), (0.660, -0.47), (0.580, -0.100)]),
    ("top", [(0.580, -0.100), (0.3, -0.142), (0, -0.155)]),
    round=0.03,
)
roof = across(
    TOP,
    ("top", [(0, -0.128), (0.3, -0.115), (0.588, -0.072)]),
    ("top", [(0.588, -0.072), (0.602, 0.50), (0.560, 1.160)]),
    ("top", [(0.560, 1.160), (0.28, 1.208), (0, 1.222)]),
)
sunroof = across(
    TOP,
    ("top", [(0, -0.035), (0.3, -0.025), (0.440, 0.005)]),
    ("top", [(0.440, 0.005), (0.445, 0.930)]),
    ("top", [(0.445, 0.930), (0, 0.945)]),
    round=0.05,
)
glass_r = across(
    TOP,
    ("top", [(0, 1.248), (0.28, 1.234), (0.548, 1.186)]),
    ("top", [(0.548, 1.186), (0.605, 1.50), (0.660, 1.840)]),
    ("top", [(0.660, 1.840), (0.36, 1.925), (0, 1.945)]),
    round=0.05,
)
cowl = across(
    TOP,
    ("top", [(0, -1.095), (0.42, -1.055), (0.785, -0.945)]),
    ("top", [(0.785, -0.945), (0.742, -0.842)]),
    ("top", [(0.742, -0.842), (0.42, -0.930), (0, -0.975)]),
)
tip = skin.cast(*VIEWS["top"](np.array([0.660]), np.array([-1.97])))[0]
bonnet = across(
    BONNET,
    ("top", [(0, -1.090), (0.42, -1.050), (0.780, -0.940)]),
    ("top", [(0.780, -0.940), (0.765, -1.40), tip[:2]]),
    ("front", [tip[[0, 2]], (0.50, 0.792), (0.28, 0.770), (0, 0.764)]),
    round=0.02,
)
boot = across(
    BOOT,
    ("top", [(0, 1.965), (0.38, 1.944), (0.680, 1.872)]),
    ("top", [(0.680, 1.872), (0.705, 2.08), (0.705, 2.36)]),
    ("rear", [(0.705, 1.020), (0.690, 0.90), (0.630, 0.690)]),
    ("rear", [(0.630, 0.690), (0, 0.675)]),
    round=0.025,
)

# ---------- doors and their windows ----------
door_f = panel(
    FLANK,
    ("side", [(-0.735, 0.295), (-0.772, 0.55), (-0.775, 0.82), (-0.752, 0.985)]),
    ("side", [(-0.752, 0.985), (-0.50, 1.150), (-0.05, 1.348)]),
    ("side", [(-0.05, 1.348), (0.20, 1.398), (0.445, 1.412)]),
    ("side", [(0.445, 1.412), (0.468, 0.93), (0.438, 0.295)]),
    round=0.02,
)
door_r = panel(
    FLANK,
    ("side", [(0.438, 0.295), (0.468, 0.93), (0.445, 1.412)]),
    ("side", [(0.445, 1.412), (0.85, 1.396), (1.17, 1.325)]),
    ("side", [(1.17, 1.325), (1.42, 1.215), (1.600, 1.090)]),
    ("side", [(1.600, 1.090), (1.560, 0.92), (1.315, 0.765)]),
    ("side", [(1.315, 0.765), (1.060, 0.605), (0.965, 0.295)]),
    round=0.02,
).cut(door_f, gap=0.0032)
win_f = panel(
    FLANK,
    ("side", [(-0.625, belt(-0.625)), (0.390, belt(0.39))]),
    ("side", [(0.390, belt(0.39)), (0.370, 1.358)]),
    ("side", [(0.370, 1.358), (0.12, 1.342), (-0.08, 1.292)]),
    ("side", [(-0.08, 1.292), (-0.42, 1.128), (-0.625, belt(-0.625))]),
    round=0.012,
)
win_r = panel(
    FLANK,
    ("side", [(0.525, belt(0.525)), (1.10, belt(1.10))]),
    ("side", [(1.10, belt(1.10)), (1.32, 1.052), (1.500, 1.108)]),
    ("side", [(1.500, 1.108), (1.36, 1.186), (1.13, 1.283)]),
    ("side", [(1.13, 1.283), (0.85, 1.342), (0.502, 1.358)]),
    ("side", [(0.502, 1.358), (0.525, belt(0.525))]),
    round=0.012,
)
post = strip(
    (0.375, 1.0), (0.535, 1.0), (0.515, 1.366), (0.355, 1.366)
)  # black, between the windows

# ---------- nose: closed, with thin separate lamps ----------
lamp_f = flat_on(
    NOSE,
    [(0.470, 0.694), (0.72, 0.690), (0.95, 0.728), (1.075, 0.776)],
    [(1.075, 0.776), (1.055, 0.806)],
    [(1.055, 0.806), (0.80, 0.768), (0.455, 0.742)],
    [(0.455, 0.742), (0.470, 0.694)],
    round=0.010,
).cut(bonnet, gap=0.004)
intake = flat_across(
    NOSE,
    [(0, 0.372), (0.30, 0.368), (0.46, 0.350)],
    [(0.46, 0.350), (0.56, 0.250)],
    [(0.56, 0.250), (0, 0.238)],
)
slot_f = flat_on(
    NOSE,
    [(0.800, 0.560), (0.850, 0.572)],
    [(0.850, 0.572), (0.915, 0.330)],
    [(0.915, 0.330), (0.730, 0.290)],
    [(0.730, 0.290), (0.720, 0.325)],
    [(0.720, 0.325), (0.840, 0.372)],
    [(0.840, 0.372), (0.800, 0.560)],
    round=0.006,
)
bumper_f = flat_across(
    NOSE,
    [(0, SILL), (1.42, SILL)],
    [(1.42, SILL), (1.42, 0.600)],
    [(1.42, 0.600), (1.16, 0.640), (1.045, 0.785)],
    [(1.045, 0.785), (1.0, 0.92)],
    [(1.0, 0.92), (0, 0.92)],
    round=0,
)

# ---------- tail: one light bar from side to side, a thin line that widens into a slanted blade ----------
light_bar = flat_across(
    TAIL,
    [(0, 0.938), (0.55, 0.942), (1.095, 0.962)],
    [(1.095, 0.962), (1.020, 0.845)],
    [(1.020, 0.845), (0.60, 0.884), (0, 0.902)],
    round=0.008,
)
lamp_r, lamp_boot = half(light_bar).cut(half(boot), gap=0.004), light_bar.keep(boot, 0.004)
bumper_r = flat_across(
    TAIL,
    [(0, SILL), (1.6, SILL)],
    [(1.6, SILL), (1.6, 0.640)],
    [(1.6, 0.640), (1.2, 0.665), (0.9, 0.690)],
    [(0.9, 0.690), (0, 0.700)],
    round=0,
)
valance = flat_across(
    TAIL, [(0, SILL), (0.80, SILL)], [(0.80, SILL), (0.70, 0.315)], [(0.70, 0.315), (0, 0.325)]
)

# ---------- what is left over ----------
arch_f, arch_r = arch(FRONT), arch(REAR)
region = lambda y0, y1: panel(
    FLANK, ("side", [(y0, SILL), (y1, SILL)]), ("top", [(0.35, y1), (0.35, y0)])
)
door_line = panel(
    FLANK,
    ("side", [(-0.735, SILL), (-0.735, 0.295)]),
    ("side", [(-0.735, 0.295), (-0.772, 0.55), (-0.775, 0.82), (-0.752, 0.985)]),
    ("side", [(-0.752, 0.985), (-0.79, 1.03)]),
    ("side", [(-0.2, 1.03), (-0.2, SILL)]),
)
fender = region(-2.08, -0.45).cut(
    door_line, half(bonnet), half(cowl), half(screen), arch_f, half(bumper_f), lamp_f
)
fender.shape = fender.shape.intersection(box(-3, -1, -0.80, 2).union(box(-3, -1, 0, 0.52)))
charge = strip(
    (-1.085, 0.795), (-0.905, 0.795), (-0.905, 0.925), (-1.085, 0.925), round=0.022
)  # the charging flap, left front wing
quarter = region(-1.05, 2.35).cut(
    door_f,
    door_r,
    half(roof),
    half(screen),
    half(glass_r),
    half(boot),
    half(cowl),
    half(bonnet),
    arch_r,
    arch_f,
    half(bumper_r),
    half(bumper_f),
    lamp_r,
    fender,
)
corner = Panel(skin, TAIL, box(0.45, 0.60, 1.2, 1.10)).cut(
    half(boot), lamp_r, half(bumper_r), quarter
)
sill = strip((-1.04, SILL), (1.04, SILL), (1.02, 0.262), (-1.02, 0.262))
