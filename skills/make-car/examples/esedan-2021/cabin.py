"""南风 E520, an invented electric sedan of about 2021: everything inside: dash, wheel, seats, linings, luggage space."""

from math import pi

import numpy as np
import shapely
from carkit import Part, dots, grid_faces, lathe, number, pad, rounded_rect, slab, spot, step, tube
from outside import UP, badge, door_fl, door_rl, level, liner
from scipy.interpolate import CubicSpline
from shape import REAR, arch_r, belt, quarter, roof, sunroof
from shapely.geometry import box

cabin = Part("cabin")
into_cabin = cabin.join
quarter.cut(arch_r.grow(0.03)).onto(cabin, "grey", depth=0.050, hem=0, back=True)
cabin.both()
roof.cut(sunroof, gap=-0.012).onto(cabin, "cloth", depth=0.035, hem=0.032, hem_way=UP, back=True)
into_cabin(
    level("carpet", box(-0.77, -0.84, 0.77, 1.35), 0.335),
    slab("carpet", box(-0.77, 0, 0.77, 0.62), 0.01)
    .moved(turn=(-0.45, 0, pi))
    .moved((0, -0.72, 0.335)),
    liner("grey", REAR, 0.396, 0.505, 0.10).both(),
)


# ---------- dash: one side view drawn out across the car ----------
def sweep(mat, profile, w=0.775, bow=0.06, n=24):
    c = np.array(profile, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    c = CubicSpline(t, c)(np.linspace(0, t[-1], 24)) if len(c) > 2 else c
    x = np.repeat(np.linspace(-w, w, n), len(c))
    return Part("").add(
        mat,
        np.stack([x, np.tile(c[:, 0], n) - bow * (x / 0.775) ** 2, np.tile(c[:, 1], n)], -1),
        grid_faces(n, len(c)),
    )


into_cabin(
    sweep(
        "dash",
        [
            (-0.98, 0.975),
            (-0.74, 0.998),
            (-0.52, 0.985),
            (-0.415, 0.955),
            (-0.385, 0.915),
            (-0.390, 0.880),
        ],
    ),
    sweep("under", [(-0.390, 0.880), (-0.425, 0.876)]),
    sweep("under", [(-0.425, 0.876), (-0.425, 0.846)]),
    sweep("dash", [(-0.425, 0.846), (-0.383, 0.842)]),
    sweep(
        "seat_mid", [(-0.383, 0.842), (-0.372, 0.79), (-0.392, 0.69), (-0.47, 0.55), (-0.62, 0.47)]
    ),
    sweep("copper", [(-0.3815, 0.842), (-0.3795, 0.834)]),
)


def on_dash(p, x, y, z, lean=-0.14):
    return p.moved(turn=(lean, 0, pi)).moved((x, y - 0.06 * (x / 0.775) ** 2, z))


for x in np.linspace(-0.72, 0.72, 19):
    into_cabin(
        slab("dash", rounded_rect(0.004, 0.030, 0.001), 0.03)
        .moved((x, -0.422 - 0.06 * (x / 0.775) ** 2, 0.861))
        .moved()
    )  # upright vanes in the slit


# ---------- screens ----------
def road(mat, pts, r):
    return slab(
        mat,
        shapely.LineString(pts).buffer(r).intersection(box(-0.085, -0.075, 0.172, 0.094)),
        0.0004,
    )


centre = slab("screen", rounded_rect(0.372, 0.222, 0.012), 0.010).join(
    slab("satin", rounded_rect(0.376, 0.226, 0.013), 0.008).moved((0, 0.003, 0)),
    pad("dash", (0.12, 0.10, 0.10), 5).moved((0, 0.06, -0.02)),
)
centre.join(
    slab("ui_map", box(-0.085, -0.075, 0.172, 0.094), 0.0004).moved((0, -0.0012, 0)),
    *[
        road("ui_road", p, r).moved((0, -0.0018, 0))
        for p, r in (
            ([(-0.1, 0.05), (0.02, 0.03), (0.18, 0.06)], 0.0022),
            ([(-0.03, -0.08), (0.0, 0.02), (-0.02, 0.1)], 0.0022),
            ([(0.10, -0.08), (0.09, 0), (0.13, 0.1)], 0.0030),
            ([(-0.09, -0.03), (0.09, -0.045), (0.18, -0.03)], 0.0016),
        )
    ],
    road(
        "ui_route",
        [(0.0, -0.06), (0.004, 0.0), (0.012, 0.031), (0.092, 0.036), (0.118, 0.080)],
        0.0028,
    ).moved((0, -0.0024, 0)),
    dots("ui_text", 0.055, [(-0.140, 0.075), (-0.140, -0.02)], 0.005).moved((0, -0.0018, 0)),
    dots(
        "ui_road",
        0.070,
        [(-0.133, 0.055), (-0.133, 0.040), (-0.133, -0.04), (-0.133, -0.055)],
        0.0028,
    ).moved((0, -0.0018, 0)),
    dots("ui_route", 0.045, [(-0.145, 0.018)], 0.007).moved((0, -0.0018, 0)),
    dots("ui_text", 0.012, [(x, -0.092) for x in np.linspace(-0.14, 0.14, 7)], 0.005).moved(
        (0, -0.0018, 0)
    ),
)
into_cabin(on_dash(centre, 0, -0.335, 0.905))
driver = slab("screen", rounded_rect(0.262, 0.088, 0.010), 0.010).join(
    slab("satin", rounded_rect(0.266, 0.092, 0.011), 0.008).moved((0, 0.003, 0)),
    number("ui_text", "0", 0, -0.004, 0.032),
    number("ui_text", "468", 0.085, 0.008, 0.016),
    dots("ui_road", 0.03, [(0, -0.010)], 0.0025).moved((0, -0.0012, 0)),
    dots("ui_route", 0.05, [(-0.085, -0.026)], 0.0035).moved((0, -0.0012, 0)),
    dots("ui_road", 0.06, [(0.085, -0.004), (0.085, -0.018)], 0.002).moved((0, -0.0012, 0)),
)
into_cabin(
    on_dash(driver, 0.37, -0.375, 0.985, -0.20),
    pad("dash", (0.30, 0.10, 0.035), 5).moved((0.37, -0.44, 0.955)),
)

# ---------- steering wheel, stalks, pedals ----------
t = np.linspace(0, 2 * pi, 56, endpoint=False)
w = tube(
    "dash",
    np.c_[
        0.183 * np.cos(t), 0 * t, np.maximum(0.183 * np.sin(t), -0.158 - 0.010 * np.abs(np.sin(t)))
    ],
    0.0155,
    12,
    True,
)
w.join(
    pad("dash", (0.150, 0.050, 0.105), 2.8).moved((0, 0.008, 0)),
    badge(0.030).moved((0, -0.0185, 0)),
)
for q, r in (
    ([(0.06, 0.008, 0.006), (0.12, 0.010, 0.008), (0.180, 0, 0.004)], [0.022, 0.015, 0.012]),
    ([(-0.06, 0.008, 0.006), (-0.12, 0.010, 0.008), (-0.180, 0, 0.004)], [0.022, 0.015, 0.012]),
    ([(0, 0.010, -0.03), (0, 0.012, -0.10), (0, 0, -0.165)], [0.024, 0.014, 0.012]),
):
    w.join(tube("dash", q, r, 10))
for x in (-0.105, 0.105):
    w.join(pad("gloss", (0.040, 0.012, 0.028), 4, 8).moved((x, -0.004, 0.008)))
into_cabin(
    w.moved(turn=(-0.40, 0, pi)).moved((0.37, -0.275, 0.810)),
    tube("dash", [(0.37, -0.29, 0.80), (0.37, -0.46, 0.73)], 0.040, 16),
)
for s in (-1, 1):
    into_cabin(
        tube(
            "dash",
            [
                (0.37, -0.345, 0.785),
                (0.37 + s * 0.10, -0.335, 0.805),
                (0.37 + s * 0.165, -0.325, 0.812),
            ],
            [0.012, 0.008, 0.009],
            8,
        )
    )
for x, wide in ((0.30, 0.055), (0.43, 0.075)):
    into_cabin(
        pad("trim", (wide, 0.02, 0.09), 6, 6).moved(turn=(-0.5, 0, 0)).moved((x, -0.56, 0.455))
    )

# ---------- console: a bridge between the seats, open below ----------
into_cabin(
    pad("dash", (0.215, 0.86, 0.075), 6).moved((0, 0.06, 0.590)),
    pad("grey", (0.19, 0.84, 0.10), 6).moved((0, 0.06, 0.40)),
    pad("grey", (0.205, 0.30, 0.055), 4).moved((0, 0.33, 0.645)),
    pad("gloss", (0.15, 0.18, 0.008), 8, 8).moved(turn=(0.10, 0, 0)).moved((0, -0.235, 0.630)),
    tube(
        "copper",
        [(-0.1075, -0.33, 0.600), (-0.1085, 0.06, 0.603), (-0.1075, 0.46, 0.600)],
        0.003,
        6,
    ),
    tube(
        "copper", [(0.1075, -0.33, 0.600), (0.1085, 0.06, 0.603), (0.1075, 0.46, 0.600)], 0.003, 6
    ),
)
for y in (-0.055, 0.055):
    into_cabin(
        lathe("satin", [(0.041, 0), (0.043, 0.004), (0.039, 0.005), (0.037, 0.001)], 28)
        .moved(turn=(0, -pi / 2, 0))
        .moved((0, y, 0.6275)),
        lathe("under", [(0.038, 0.001), (0.0005, 0.001)], 28)
        .moved(turn=(0, -pi / 2, 0))
        .moved((0, y, 0.6275)),
    )


# ---------- seats ----------
def seat(w, x, y, places=(0,), z=0.0):
    bench = len(places) > 1
    m = 0.17 if not bench else 0.60
    s = Part("")
    side_up = lambda v, k, a: (
        v + np.c_[0 * v[:, :2], k * step(a - 0.05, a + 0.035, np.abs(v[:, 0])) * (v[:, 2] > 0)]
    )
    s.join(
        pad("seat", (w, 0.53, 0.165), 4, 15, lambda v: side_up(v, 0.022, m)).moved((0, 0, 0.435)),
        pad("seat_mid", (2 * m - 0.05, 0.42, 0.05), 5, 9).moved((0, -0.01, 0.508)),
    )
    back = pad(
        "seat",
        (w - 0.02, 0.64, 0.125),
        4,
        15,
        lambda v: (
            side_up(v, 0.030, m)
            * np.c_[
                1 - (0 if bench else 0.16) * step(0.10, 0.32, v[:, 1]),
                0 * v[:, 1] + 1,
                0 * v[:, 2] + 1,
            ]
        ),
    ).join(pad("seat_mid", (2 * m - 0.05, 0.48, 0.04), 5, 9).moved((0, -0.03, 0.056)))
    s.join(
        back.moved(turn=(pi / 2, 0, 0))
        .moved((0, 0, 0.32))
        .moved(turn=(-0.30, 0, 0))
        .moved((0, 0.22, 0.47))
    )
    for hx in places:
        s.join(
            pad("seat", (0.260, 0.090, 0.160 if not bench else 0.125), 3, 12)
            .moved(turn=(-0.22, 0, 0))
            .moved((hx, 0.455 if not bench else 0.435, 1.150 if not bench else 1.080)),
            *[
                tube("satin", [(hx + d, 0.425, 1.0), (hx + d, 0.450, 1.12)], 0.006, 8)
                for d in (-0.06, 0.06)
            ],
        )
    return s.moved((x, y, z))


for x in (0.37, -0.37):
    into_cabin(
        seat(0.50, x, 0.14, z=0.02),
        pad("trim", (0.42, 0.44, 0.08), 6, 8).moved((x, 0.14, 0.36)),
        pad("grey", (0.03, 0.26, 0.60), 6, 6).moved((2.09 * x, -0.74, 0.60)),
        pad("grey", (0.11, 1.60, 0.10), 6, 8).moved((2.09 * x, 0.16, 0.320)),
    )
into_cabin(
    seat(1.38, 0, 1.10, (-0.37, 0, 0.37)),
    sweep("carpet", [(1.47, 1.005), (1.95, 1.035)], 0.66, 0, 6),
)
for x in (0.12, -0.12, 0.62, -0.62):
    into_cabin(pad("trim", (0.030, 0.035, 0.045), 5, 6).moved((x, 1.275, 0.545)))  # belt buckles

# ---------- door trims, mirror, visors ----------
for part, y0, y1 in ((door_fl, -0.67, 0.41), (door_rl, 0.50, 1.10)):
    c, l = (y0 + y1) / 2, y1 - y0
    x = 0.792
    front = y0 < 0
    part.join(
        pad("dash", (0.045, l + (0.02 if front else 0.30), 0.030), 4, 8).moved(
            (x + 0.012, c + (0.02 if front else 0.15), belt(c) - 0.012)
        ),
        pad("seat", (0.05, l * 0.88, 0.20), 6).moved((x, c, 0.795)),
        pad("dash", (0.085, l * 0.74, 0.055), 4).moved((x - 0.025, c + 0.03, 0.715)),
        tube("copper", [(x - 0.026, y0 + 0.07, 0.892), (x - 0.026, y1 - 0.07, 0.892)], 0.003, 6),
        pad("gloss", (0.055, 0.14, 0.010), 5, 8).moved((x - 0.040, c - 0.06, 0.743)),
        pad("satin", (0.016, 0.11, 0.020), 4, 8).moved((x - 0.028, c - 0.20, 0.845)),
        pad("grey", (0.06, l * 0.60, 0.13), 5).moved((x + 0.010, c - 0.05, 0.440)),
        lathe("trim", [(0.070, 0), (0.064, 0.008), (0.001, 0.004)], 24)
        .moved(turn=(0, 0, pi))
        .moved((x + 0.010, y0 + 0.16, 0.580)),
    )
into_cabin(
    pad("gloss", (0.235, 0.026, 0.062), 3.5).moved((0, -0.385, 1.290)),
    slab("mirror", rounded_rect(0.222, 0.050, 0.02), 0.001)
    .moved(turn=(-0.10, 0, pi))
    .moved((0, -0.3710, 1.290)),
    tube("dash", [(0, -0.39, 1.31), (0, -0.42, 1.365)], 0.010, 8),
)
for x in (0.34, -0.34):
    into_cabin(
        pad("cloth", (0.38, 0.14, 0.016), 6, 10).moved(turn=(-0.30, 0, 0)).moved((x, -0.085, 1.388))
    )
spot("eye_1", (0.37, 0.24, 1.180))
spot("eye_2", (0.37, 1.12, 1.150))
