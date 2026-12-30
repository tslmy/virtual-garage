"""丰原雅瑞, an invented petrol sedan of about 2007: the shape of the body and the outline of every panel cut from it."""

from math import pi

import numpy as np
from carkit import VIEWS, Panel, Skin, around, curve, flat, over, smax, smin, step, tilted
from scipy.interpolate import CubicSpline
from shapely.geometry import Polygon, box

FRONT, REAR, TRACK, TYRE = (
    -1.30,
    1.34,
    0.745,
    0.3075,
)  # axles (y), half track, tyre radius (195/60 R15)

# ---------- the shape ----------
section = curve(
    (0.10, -0.115),
    (0.18, -0.070),
    (0.30, -0.026),
    (0.45, -0.008),
    (0.62, 0),
    (0.78, -0.003),
    (0.90, -0.018),
    (0.98, -0.040),
    (1.10, -0.080),
)
deck = curve(
    (-2.4, 0.66),
    (-2.1, 0.790),
    (-1.8, 0.868),
    (-1.3, 0.958),
    (-0.9, 1.002),
    (-0.3, 1.0),
    (0.5, 0.995),
    (1.2, 1.03),
    (1.7, 1.083),
    (2.1, 1.093),
    (2.5, 1.075),
)
nose = curve(
    (0.10, 1.96),
    (0.18, 2.05),
    (0.28, 2.11),
    (0.40, 2.145),
    (0.50, 2.155),
    (0.58, 2.147),
    (0.68, 2.108),
    (0.78, 2.045),
    (0.90, 1.94),
)
tail = curve(
    (0.10, 2.16),
    (0.20, 2.27),
    (0.32, 2.335),
    (0.46, 2.362),
    (0.55, 2.360),
    (0.62, 2.340),
    (0.665, 2.300),
    (0.72, 2.288),
    (0.85, 2.298),
    (0.97, 2.322),
    (1.05, 2.33),
    (1.2, 2.32),
)
belt = lambda y: 0.957 + 0.022 * (y + 0.6)  # the lower edge of the windows


def side(y, z):
    w = (
        0.868
        + section(z)
        - 0.055 * np.maximum((-y - 0.5) / 1.4, 0) ** 2.4
        - 0.060 * np.maximum((y - 0.9) / 1.2, 0) ** 2.4
    )
    c = z - (0.792 + 0.026 * (y + 1.3))
    w = w + 0.011 * np.exp(-np.sqrt(c * c + 0.006**2) / 0.05) * step(-1.95, -1.5, y) * (
        1 - step(2.0, 2.3, y)
    )
    for axle in (FRONT, REAR):
        w = w + 0.013 * np.exp(-(((np.hypot(y - axle, z - TYRE) - 0.355) / 0.055) ** 2)) * step(
            0.15, 0.35, z
        )
    return w


def lower(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = (
        deck(y)
        - (0.052 - 0.012 * step(1.2, 1.8, y)) * (x / 0.8) ** 2.6
        + 0.009 * step(0, 0.05, 0.60 - 0.11 * step(-0.9, -2.0, y) - x) * step(-0.6, -1.0, y)
    )
    top = top - 0.007 * np.exp(-(((y - 2.02) / 0.10) ** 2))  # the boot lid's edge kicks up a little
    recess = 0.022 * step(0.325, 0.265, x) * step(0.640, 0.685, z) * step(0.865, 0.820, z)
    f = smax(x - side(y, z), z - top, 0.085)
    f = smax(f, -y - nose(z) + 0.085 * (x / 0.6) ** 2.4, 0.20 - 0.08 * step(0.55, 0.8, z))
    return smax(
        smax(f, y - tail(z) + 0.080 * (x / 0.6) ** 2.5 + recess, 0.19 - 0.08 * step(0.75, 1.0, z)),
        0.17 - z,
        0.05,
    )


def house(p):  # the part with the windows
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    up = z - 0.95
    u2 = (x / 0.6) ** 2
    wall = 0.803 - 0.27 * up - 0.44 * up * up - 0.030 * ((y - 0.2) / 1.1) ** 2
    front, back = y - 0.090 * u2 + 0.90, 1.79 - y - 0.075 * u2
    roof = smin(
        smin(0.985 + 0.60 * front - 0.06 * front**2, 1.045 + 0.72 * back - 0.07 * back**2, 0.10),
        1.466 - 0.055 * (y - 0.30) ** 2 - 0.035 * u2,
        0.12,
    )
    return smax(smax(x - wall, z - roof, 0.11), 0.80 - z, 0.02)


skin = Skin(lambda p: smin(lower(p), house(p), 0.022 + 0.13 * step(1.30, 1.75, p[:, 1])))

# ---------- outlines ----------
SILL = 0.195
FLANK, TOP, NOSE, TAIL = tilted(28), flat(), around(-1.35, -1), around(1.45, 1)
BONNET, BOOT = over(-1.35, 0.30, -1), over(1.75, 0.45, 1)
panel = lambda chart, *lines, round=0: Panel.drawn(skin, chart, *lines, round=round)


def arch(axle, r=0.343):
    a = np.linspace(-0.325, pi + 0.325, 40)
    return panel(FLANK, ("side", [(axle + r * np.cos(t), TYRE + r * np.sin(t)) for t in a]))


mirror = lambda pts: [(-x, y) for x, y in pts[::-1]]


def across(
    chart, *lines, round=0
):  # drawn for one side, from the middle out and back to the middle
    return panel(chart, *lines, *[(v, mirror(p)) for v, p in lines[::-1]], round=round)


screen = across(
    TOP,
    ("top", [(0, -0.868), (0.40, -0.825), (0.690, -0.742)]),
    ("top", [(0.690, -0.742), (0.625, -0.44), (0.545, -0.155)]),
    ("top", [(0.545, -0.155), (0.3, -0.193), (0, -0.207)]),
    round=0.03,
)
glass_r = across(
    TOP,
    ("top", [(0, 1.312), (0.28, 1.299), (0.515, 1.257)]),
    ("top", [(0.515, 1.257), (0.585, 1.45), (0.635, 1.622)]),
    ("top", [(0.635, 1.622), (0.36, 1.682), (0, 1.703)]),
    round=0.04,
)
roof = across(
    TOP,
    ("top", [(0, -0.180), (0.3, -0.166), (0.552, -0.128)]),
    ("top", [(0.552, -0.128), (0.562, 0.50), (0.528, 1.232)]),
    ("top", [(0.528, 1.232), (0.28, 1.273), (0, 1.287)]),
)
cowl = across(
    TOP,
    ("top", [(0, -0.99), (0.42, -0.955), (0.74, -0.845)]),
    ("top", [(0.74, -0.845), (0.700, -0.735)]),
    ("top", [(0.700, -0.735), (0.40, -0.815), (0, -0.858)]),
)
tip = skin.cast(*VIEWS["top"](np.array([0.632]), np.array([-1.86])))[0]
bonnet = across(
    BONNET,
    ("top", [(0, -0.985), (0.42, -0.950), (0.735, -0.840)]),
    ("top", [(0.735, -0.840), (0.722, -1.30), tip[:2]]),
    ("front", [tip[[0, 2]], (0.50, 0.772), (0.30, 0.738), (0, 0.725)]),
    round=0.02,
)
boot = across(
    BOOT,
    ("top", [(0, 1.721), (0.38, 1.700), (0.640, 1.652)]),
    ("top", [(0.640, 1.652), (0.668, 1.85), (0.672, 2.17)]),
    ("rear", [(0.672, 1.00), (0.640, 0.90), (0.600, 0.655)]),
    ("rear", [(0.600, 0.655), (0, 0.640)]),
    round=0.025,
)

door_f = panel(
    FLANK,
    ("side", [(-0.655, 0.285), (-0.690, 0.55), (-0.690, 0.80), (-0.672, 0.955)]),
    ("side", [(-0.672, 0.955), (-0.44, 1.135), (-0.05, 1.322)]),
    ("side", [(-0.05, 1.322), (0.18, 1.365), (0.395, 1.378)]),
    ("side", [(0.395, 1.378), (0.415, 0.90), (0.385, 0.285)]),
    round=0.02,
)
door_r = panel(
    FLANK,
    ("side", [(0.385, 0.285), (0.415, 0.90), (0.395, 1.378)]),
    ("side", [(0.395, 1.378), (0.78, 1.374), (1.125, 1.338)]),
    ("side", [(1.125, 1.338), (1.31, 1.190), (1.415, 1.010)]),
    ("side", [(1.415, 1.010), (1.400, 0.86), (1.20, 0.70)]),
    ("side", [(1.20, 0.70), (0.985, 0.55), (0.905, 0.285)]),
    round=0.02,
)
win_f = panel(
    FLANK,
    ("side", [(-0.560, belt(-0.56)), (0.340, belt(0.34))]),
    ("side", [(0.340, belt(0.34)), (0.322, 1.322)]),
    ("side", [(0.322, 1.322), (0.10, 1.308), (-0.06, 1.268)]),
    ("side", [(-0.06, 1.268), (-0.36, 1.115), (-0.560, belt(-0.56))]),
    round=0.012,
)
win_r = panel(
    FLANK,
    ("side", [(0.470, belt(0.47)), (1.330, belt(1.33))]),
    ("side", [(1.330, belt(1.33)), (1.255, 1.130), (1.110, 1.282)]),
    ("side", [(1.110, 1.282), (0.78, 1.318), (0.452, 1.322)]),
    ("side", [(0.452, 1.322), (0.470, belt(0.47))]),
    round=0.012,
)
bar = panel(
    FLANK,
    ("side", [(1.005, 0.93), (1.040, 0.93)]),
    ("side", [(1.040, 0.93), (1.005, 1.33)]),
    ("side", [(1.005, 1.33), (0.970, 1.33)]),
    ("side", [(0.970, 1.33), (1.005, 0.93)]),
)

half = lambda p: Panel(
    skin, p.chart, p.shape.intersection(box(-0.05, -9, 9, 9))
)  # the left half of a piece that spans the car
flat_on = lambda chart, *segs, round=0.012: Panel(
    skin,
    chart,
    Polygon(
        np.concatenate(
            [
                CubicSpline(np.linspace(0, 1, len(s)), np.array(s))(np.linspace(0, 1, 24))
                if len(s) > 2
                else np.array(s)
                for s in segs
            ]
        )
    )
    .buffer(0)
    .buffer(-round)
    .buffer(2 * round)
    .buffer(-round),
)
lamp_f = flat_on(
    NOSE,
    [(0.445, 0.622), (0.62, 0.610), (0.80, 0.640), (0.94, 0.700)],
    [(0.94, 0.700), (0.985, 0.745), (0.990, 0.782)],
    [(0.990, 0.782), (0.80, 0.812), (0.60, 0.800), (0.415, 0.760)],
    [(0.415, 0.760), (0.445, 0.622)],
).cut(bonnet, gap=0.004)
grille = flat_on(
    NOSE,
    [(-0.385, 0.700), (0, 0.706), (0.385, 0.700)],
    [(0.385, 0.700), (0.355, 0.625)],
    [(0.355, 0.625), (0, 0.616), (-0.355, 0.625)],
    [(-0.355, 0.625), (-0.385, 0.700)],
)
intake = flat_on(
    NOSE,
    [(-0.36, 0.355), (0, 0.360), (0.36, 0.355)],
    [(0.36, 0.355), (0.44, 0.245)],
    [(0.44, 0.245), (0, 0.235), (-0.44, 0.245)],
    [(-0.44, 0.245), (-0.36, 0.355)],
)
fog = flat_on(
    NOSE,
    [(0.53, 0.345), (0.72, 0.360)],
    [(0.72, 0.360), (0.735, 0.285), (0.70, 0.262)],
    [(0.70, 0.262), (0.55, 0.258)],
    [(0.55, 0.258), (0.53, 0.345)],
    round=0.02,
)
bumper_f = flat_on(
    NOSE,
    [(-1.42, SILL), (1.42, SILL)],
    [(1.42, SILL), (1.42, 0.585)],
    [(1.42, 0.585), (1.10, 0.600), (0.94, 0.690)],
    [(0.94, 0.690), (0.90, 0.86)],
    [(0.90, 0.86), (-0.90, 0.86)],
    [(-0.90, 0.86), (-0.94, 0.690)],
    [(-0.94, 0.690), (-1.10, 0.600), (-1.42, 0.585)],
    [(-1.42, 0.585), (-1.42, SILL)],
    round=0,
)
lamp_r = flat_on(
    TAIL,
    [(0.560, 0.672), (0.86, 0.668), (1.06, 0.690)],
    [(1.06, 0.690), (1.145, 0.79), (1.125, 0.905)],
    [(1.125, 0.905), (0.92, 0.962), (0.600, 0.972)],
    [(0.600, 0.972), (0.560, 0.672)],
).cut(half(boot), gap=0.005)
bumper_r = flat_on(
    TAIL,
    [(-1.6, SILL), (1.6, SILL)],
    [(1.6, SILL), (1.6, 0.615)],
    [(1.6, 0.615), (1.2, 0.640), (0.9, 0.645)],
    [(0.9, 0.645), (0, 0.650), (-0.9, 0.645)],
    [(-0.9, 0.645), (-1.2, 0.640), (-1.6, 0.615)],
    [(-1.6, 0.615), (-1.6, SILL)],
    round=0,
)
arch_f, arch_r = arch(FRONT), arch(REAR)

region = lambda y0, y1: panel(
    FLANK, ("side", [(y0, SILL), (y1, SILL)]), ("top", [(0.35, y1), (0.35, y0)])
)
flank = region(-0.95, 2.2)
door_line = panel(
    FLANK,
    ("side", [(-0.655, SILL), (-0.655, 0.285)]),
    ("side", [(-0.655, 0.285), (-0.690, 0.55), (-0.690, 0.80), (-0.672, 0.955)]),
    ("side", [(-0.672, 0.955), (-0.71, 1.0)]),
    ("side", [(-0.2, 1.0), (-0.2, SILL)]),
)
fender = region(-1.98, -0.4).cut(
    door_line, half(bonnet), half(cowl), half(screen), arch_f, half(bumper_f), lamp_f
)
fender.shape = fender.shape.intersection(box(-3, -1, -0.735, 2).union(box(-3, -1, 0, 0.505)))
quarter = flank.cut(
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
corner = Panel(skin, TAIL, box(0.45, 0.60, 1.2, 1.06)).cut(
    half(boot), lamp_r, half(bumper_r), quarter
)
