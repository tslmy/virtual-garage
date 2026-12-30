"""永安小满, an invented electric city car of about 2026: everything inside: dash, wheel, seats, linings, luggage space."""

from math import pi

import numpy as np
import shapely
from carkit import Part, dots, grid_faces, lathe, number, pad, rounded_rect, slab, spot, step, tube
from outside import badge, body, doors, liner, lying
from scipy.interpolate import CubicSpline
from shape import (
    FLANK,
    REAR,
    arch_r,
    belt,
    door_f,
    door_r,
    frame,
    gate,
    panel,
    roof,
    screen,
    wing_r,
)
from shapely.geometry import Polygon, box

# ---------- the cabin: pale, plain, a floating screen, one slim air slot from door to door ----------
cabin = Part("cabin")
into_cabin = cabin.join
HEAD = 1.215  # HEAD: eye height in front
FLOOR = 0.315
frame.cut(arch_r.grow(0.03)).onto(cabin, "cream", depth=0.048, hem=0, back=True)
wing_r.cut(arch_r.grow(0.03)).onto(cabin, "cream", depth=0.048, hem=0, back=True)
for door in (door_f, door_r):
    door.ring(0.009, 0.011).onto(
        cabin, "trim", depth=0.0575, hem=0, back=True
    )  # rubber seals over the gaps
pillar = panel(
    FLANK,
    ("side", [(0.286, 0.24), (0.440, 0.24)]),
    ("side", [(0.440, 0.24), (0.440, 0.95), (0.415, 1.475)]),
    ("side", [(0.415, 1.475), (0.280, 1.475)]),
    ("side", [(0.280, 1.475), (0.306, 0.95), (0.286, 0.24)]),
)
pillar.onto(cabin, "paint", depth=0.058, hem=0.022, hem_mat="cream")
pillar.onto(cabin, "cream", depth=0.080, hem=0, back=True)  # the post between the doors
into_cabin(
    pad("cream", (0.03, 0.16, 0.62), 6, 6).moved((0.752, -0.790, 0.60))
)  # the side of the footwell
cabin.both()
gate.ring(0.009, 0.011).onto(cabin, "trim", depth=0.041, hem=0, back=True)
roof.grow(0.022).onto(cabin, "cloth", depth=0.045, hem=0, back=True)
screen.grow(0.075).ring(0.080).onto(
    cabin, "cream", depth=0.050, hem=0, back=True
)  # the inside of the windscreen's frame
into_cabin(
    lying("carpet", box(-0.74, -0.80, 0.74, 1.10), FLOOR),
    slab("carpet", box(-0.72, 0, 0.72, 0.66), 0.01)
    .moved(turn=(-0.42, 0, pi))
    .moved((0, -0.72, FLOOR)),
)


def sweep(mat, profile, w=0.72, bow=0.075, n=24, x0=None):  # one side view drawn out across the car
    c = np.array(profile, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    c = CubicSpline(t, c)(np.linspace(0, t[-1], 24)) if len(c) > 2 else c
    x = np.linspace(-w if x0 is None else x0, w, n)
    X = np.repeat(x, len(c))
    y, z = np.tile(c[:, 0], n), np.tile(c[:, 1], n)
    ahead = 1 - step(
        -0.90, -0.62, y
    )  # the far end follows the windscreen, the near end curves round the seats
    return Part("").add(
        mat,
        np.stack(
            [X * (1 - 0.11 * ahead), y + (0.14 * ahead - bow * (1 - ahead)) * (X / 0.72) ** 2, z],
            -1,
        ),
        grid_faces(n, len(c)),
    )


to_driver = lambda p, x, y, z, lean=0.0: p.moved(turn=(-lean, 0, pi)).moved(
    (x, y, z)
)  # turns a part made to face -Y towards the seats

# dashboard: soft top, dark air slot, a wheat-coloured shelf, pale lower half
into_cabin(
    sweep(
        "dash",
        [
            (-0.955, 0.978),
            (-0.80, 1.000),
            (-0.60, 0.988),
            (-0.515, 0.960),
            (-0.495, 0.925),
            (-0.510, 0.900),
        ],
    ),
    sweep("under", [(-0.510, 0.900), (-0.535, 0.885), (-0.535, 0.872), (-0.512, 0.860)]),
    sweep("wheat", [(-0.512, 0.860), (-0.500, 0.855), (-0.500, 0.835), (-0.515, 0.815)]),
    sweep("cream", [(-0.515, 0.815), (-0.530, 0.74), (-0.560, 0.64), (-0.66, 0.52), (-0.76, 0.44)]),
)
into_cabin(
    sweep("trim", [(-0.512, 0.884), (-0.512, 0.876)], n=24).moved((0, 0, 0)),
    *[
        pad("trim", (0.006, 0.020, 0.034), 4, 5).moved((x, -0.520 - 0.075 * (x / 0.72) ** 2, 0.880))
        for x in np.linspace(-0.66, 0.66, 23)
    ],
)


def display(w, h, *lit):  # a thin glass plate; what is lit on it is only shapes and digits
    d = pad("trim", (w, 0.014, h), 9, 14).join(
        slab("screen", rounded_rect(w - 0.008, h - 0.008, 0.012), 0.001).moved((0, -0.0085, 0))
    )
    return d.join(*[p.moved((0, -0.0092, 0)) for p in lit])


tile = lambda mat, x, z, w, h: slab(mat, rounded_rect(w, h, min(0.008, h * 0.45)), 0.0004).moved(
    (x, 0, z)
)
sun = lambda x, z: slab("ui_text", shapely.Point(0, 0).buffer(0.011), 0.0004).moved((x, -0.0008, z))
hill = Polygon(
    [
        (-0.10, -0.069),
        *[(x, -0.030 + 0.018 * np.sin(x * 34)) for x in np.linspace(-0.10, 0.10, 30)],
        (0.10, -0.069),
    ]
).intersection(rounded_rect(0.200, 0.138, 0.008))
into_cabin(
    to_driver(
        display(
            0.318,
            0.196,
            tile("ui_day", -0.045, 0.014, 0.200, 0.138),
            slab("ui_leaf", hill, 0.0004).moved((-0.045, -0.0006, 0.014)),
            sun(0.010, 0.050),
            number("screen", "24", -0.105, 0.036, 0.030),
            tile("ui_leaf", 0.108, 0.052, 0.074, 0.062),
            number("ui_text", "305", 0.108, 0.046, 0.018),
            tile("ui_dim", 0.108, -0.021, 0.074, 0.062),
            dots("ui_text", 0.040, [(0.108, -0.012)], 0.003),
            dots("ui_day", 0.050, [(0.108, -0.026)], 0.003),
            dots("ui_dim", 0.030, [(x, -0.078) for x in np.linspace(-0.12, 0.12, 6)], 0.006),
        ),
        0,
        -0.470,
        1.030,
        0.16,
    ),
    pad("trim", (0.09, 0.10, 0.05), 4, 8).moved((0, -0.530, 0.965)),
)
into_cabin(
    to_driver(
        display(
            0.235,
            0.082,
            number("ui_text", "0", -0.055, -0.006, 0.036),
            number("ui_text", "305", 0.045, 0.004, 0.020),
            dots("ui_dim", 0.060, [(0.045, -0.020)], 0.003),
            dots("ui_leaf", 0.044, [(0.037, -0.020)], 0.003).moved((0, -0.0006, 0)),
        ),
        0.36,
        -0.555,
        1.020,
        0.16,
    ),
    pad("trim", (0.06, 0.06, 0.04), 4, 8).moved((0.36, -0.585, 0.975)),
)

# steering wheel, two stalks
t = np.linspace(0, 2 * pi, 48, endpoint=False)
rim = np.c_[0.182 * np.cos(t), 0 * t, 0.176 * np.maximum(np.sin(t), -0.90)]
wheel_in = tube("dash", rim, 0.0155, 12, True).join(
    pad("cream", (0.170, 0.050, 0.115), 3).moved((0, 0.008, -0.004)),
    badge(0.022).moved((0, -0.0185, 0.004)),
)
for s in (1, -1):
    wheel_in.join(
        tube(
            "cream",
            [(s * 0.06, 0.010, 0), (s * 0.12, 0.012, 0.004), (s * 0.178, 0, 0.010)],
            [0.022, 0.016, 0.012],
            10,
        ),
        pad("trim", (0.040, 0.014, 0.026), 4, 8).moved((s * 0.108, -0.004, 0.002)),
    )
into_cabin(
    wheel_in.moved(turn=(-0.40, 0, pi)).moved((0.36, -0.375, 0.845)),
    tube("dash", [(0.36, -0.395, 0.835), (0.36, -0.56, 0.77)], 0.040, 16),
)
for s in (-1, 1):
    into_cabin(
        tube(
            "trim",
            [
                (0.36, -0.435, 0.825),
                (0.36 + s * 0.10, -0.425, 0.845),
                (0.36 + s * 0.165, -0.415, 0.850),
            ],
            [0.012, 0.008, 0.010],
            8,
        )
    )

for x, w in ((0.30, 0.055), (0.42, 0.085)):
    into_cabin(
        pad("trim", (w, 0.02, 0.075), 4, 8).moved(turn=(0.5, 0, 0)).moved((x, -0.800, 0.455)),
        tube("trim", [(x, -0.80, 0.47), (x, -0.86, 0.62)], 0.008, 6),
    )  # two pedals

# low console on a flat floor: phone tray, two cups, an armrest
into_cabin(
    pad("cream", (0.215, 0.62, 0.19), 5, 12).moved((0, -0.06, 0.400)),
    pad("trim", (0.150, 0.19, 0.012), 6, 8).moved((0, -0.235, 0.496)),
    pad("sage", (0.200, 0.29, 0.075), 3.6, 12).moved((0, 0.165, 0.525)),
)
for x in (-0.045, 0.045):
    into_cabin(
        lathe(
            "trim",
            [(0.040, 0.100), (0.040, 0.102), (0.036, 0.102), (0.034, 0.06), (0.001, 0.06)],
            24,
            "Z",
        ).moved((x, -0.075, 0.400))
    )


# seats
def seat(w, x, y, bench=False):
    s = Part("")
    m = 0.165 if not bench else 0.55
    tops = (-0.33, 0.33) if bench else (0,)
    raise_sides = lambda v, k: (
        v + np.c_[0 * v[:, :2], k * step(m - 0.05, m + 0.04, np.abs(v[:, 0])) * (v[:, 2] > 0)]
    )
    s.join(
        pad("seat", (w, 0.52, 0.165), 3.6, 15, lambda v: raise_sides(v, 0.022)).moved(
            (0, 0, 0.480)
        ),
        pad("sage", (2 * m - 0.05, 0.41, 0.05), 5, 9).moved((0, -0.01, 0.553)),
    )
    back = pad("seat", (w - 0.02, 0.62, 0.125), 3.4, 15, lambda v: raise_sides(v, 0.028)).join(
        pad("sage", (2 * m - 0.05, 0.46, 0.04), 5, 9).moved((0, -0.03, 0.055))
    )
    for hx in tops:
        back.join(
            pad("seat", (0.265, 0.155 if not bench else 0.12, 0.095), 2.8, 12).moved(
                (hx, 0.395 if not bench else 0.345, 0.010)
            ),
            *[
                tube("chrome", [(hx + d, 0.28, 0), (hx + d, 0.36, 0.004)], 0.006, 8)
                for d in (-0.055, 0.055)
            ],
        )
    back.join(
        slab("wheat", box(-m * 0.6, -0.004, m * 0.6, 0.004), 0.002)
        .moved(turn=(pi / 2, 0, 0))
        .moved((0, 0.215, 0.0765))
    )
    s.join(
        back.moved(turn=(pi / 2, 0, 0))
        .moved((0, 0, 0.31))
        .moved(turn=(-0.27, 0, 0))
        .moved((0, 0.215, 0.515))
    )
    return s.moved((x, y, 0))


for x in (0.36, -0.36):
    into_cabin(
        seat(0.50, x, 0.03),
        pad("trim", (0.40, 0.42, 0.11), 6, 8).moved((x, 0.03, 0.360)),
        pad("cream", (0.11, 1.62, 0.11), 6, 8).moved((2.08 * x, 0.06, 0.300)),
    )
into_cabin(
    seat(1.28, 0, 0.86, True),
    pad("carpet", (1.24, 0.46, 0.14), 6, 8).moved((0, 0.88, 0.36)),
    sweep("carpet", [(1.300, 0.985), (1.715, 1.000)], 0.56, 0, 6),
)

# door linings: armrest, pocket, speaker, handle
for name, y0, y1 in (("door_fl", -0.68, 0.33), ("door_rl", 0.43, 0.96)):
    mid, l, x = (y0 + y1) / 2, y1 - y0, 0.755
    front = y0 < 0
    part = doors[name]
    part.join(
        pad("dash", (0.045, l + (0.0 if front else 0.16), 0.030), 4, 8).moved(
            (x + 0.006, mid + (0.0 if front else 0.06), belt(mid) - 0.012)
        ),
        pad("sage", (0.05, l * 0.84, 0.19), 5).moved((x, mid, 0.790)),
        pad("cream", (0.085, l * 0.74, 0.055), 4).moved((x - 0.025, mid + 0.03, 0.705)),
        pad("trim", (0.055, 0.15, 0.012), 5, 8).moved((x - 0.040, mid - 0.06, 0.733)),
        pad("wheat", (0.02, 0.10, 0.020), 4, 8).moved((x - 0.030, mid - 0.18, 0.838)),
        pad("cream", (0.06, l * 0.60, 0.13), 5).moved((x + 0.010, mid - 0.02, 0.430)),
        lathe("trim", [(0.062, 0), (0.056, 0.008), (0.001, 0.004)], 24)
        .moved(turn=(0, 0, pi))
        .moved((x + 0.006, y0 + 0.17, 0.585)),
    )
into_cabin(liner("cream", REAR, 0.366, 0.485, 0.09).both())

# mirror, sun visors
into_cabin(
    pad("trim", (0.225, 0.035, 0.066), 3.5).moved((0, -0.470, 1.330)),
    slab("mirror", rounded_rect(0.205, 0.050, 0.02), 0.001)
    .moved(turn=(-0.10, 0, pi))
    .moved((0, -0.4515, 1.330)),
    tube("trim", [(0, -0.475, 1.34), (0, -0.50, 1.415)], 0.010, 8),
)
for x in (0.33, -0.33):
    into_cabin(
        pad("cloth", (0.36, 0.14, 0.018), 6, 10).moved(turn=(0.50, 0, 0)).moved((x, -0.235, 1.432))
    )


# luggage behind the seats and a small tub under the bonnet
def tub(mat, shape, z0, z1):
    r = shape.exterior
    a = np.array(r.coords)
    k = len(a)
    i = np.arange(k - 1)
    return lying(mat, shape, z0).add(
        mat,
        np.r_[np.c_[a, 0 * a[:, :1] + z0], np.c_[a, 0 * a[:, :1] + z1]],
        np.r_[np.c_[i, i + 1, i + k], np.c_[i + 1, i + k + 1, i + k]],
    )


body.join(
    tub("carpet", box(-0.50, 1.24, 0.50, 1.80), 0.560, 0.60),
    slab("carpet", box(-0.56, 0.56, 0.56, 0.98), 0.01).moved((0, 1.235, 0)),
)
for x in (0.53, -0.53):
    body.join(pad("carpet", (0.03, 0.56, 0.44), 9, 6).moved((x, 1.50, 0.76)))
well = box(-0.36, -1.62, 0.36, -1.18).buffer(-0.06).buffer(0.06)
body.join(
    tub("carpet", well, 0.56, 0.850),
    lying(
        "trim", box(-0.60, -1.72, 0.60, -1.06).buffer(-0.12).buffer(0.12).difference(well), 0.850
    ),
)
spot("eye_1", (0.36, 0.125, HEAD))
spot("eye_2", (0.36, 0.90, 1.200))
