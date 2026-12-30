"""丰原雅瑞, an invented petrol sedan of about 2007: everything inside: dash, wheel, seats, linings, luggage space."""

from math import pi

import drawings  # noqa: F401 (fills the sheet)
import numpy as np
import shapely
from carkit import (
    Part,
    cheeks,
    grid_faces,
    lathe,
    pad,
    rounded_rect,
    slab,
    spot,
    step,
    tube,
    upright,
)
from outside import badge, body, door_fl, door_rl, liner
from scipy.interpolate import CubicSpline
from shape import FLANK, REAR, arch_r, belt, panel, quarter, roof
from shapely.geometry import box
from surfaces import shade

# ---------- the cabin: beige below, dark dashboard, a strip of wood ----------
cabin = Part("cabin")
into_cabin = cabin.join
quarter.cut(arch_r.grow(0.03)).onto(cabin, "beige", depth=0.050, hem=0, back=True)
pillar = panel(
    FLANK,
    ("side", [(0.315, 0.24), (0.475, 0.24)]),
    ("side", [(0.475, 0.24), (0.480, 0.90), (0.455, 1.385)]),
    ("side", [(0.455, 1.385), (0.325, 1.385)]),
    ("side", [(0.325, 1.385), (0.345, 0.90), (0.315, 0.24)]),
)
pillar.onto(cabin, "paint", depth=0.058, hem=0.022, hem_mat="beige")
pillar.onto(cabin, "beige", depth=0.080, hem=0, back=True)  # the post between the doors
cabin.both()
roof.grow(0.022).onto(cabin, "cloth", depth=0.052, hem=0, back=True)
into_cabin(
    slab("carpet", box(-0.73, -0.78, 0.73, 1.25), 0.01)
    .moved(turn=(-pi / 2, 0, 0))
    .moved((0, 0, 0.310)),
    slab("carpet", box(-0.73, 0, 0.73, 0.62), 0.01)
    .moved(turn=(-0.45, 0, pi))
    .moved((0, -0.66, 0.31)),
)


# dashboard: one side view drawn out across the car
def sweep(mat, profile, w=0.735, bow=0.06, n=24, x0=None):
    c = np.array(profile, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    c = CubicSpline(t, c)(np.linspace(0, t[-1], 24)) if len(c) > 2 else c
    x = np.linspace(-w if x0 is None else x0, w, n)
    g = np.stack(
        [
            np.repeat(x, len(c)),
            np.tile(c[:, 0], n) - bow * (np.repeat(x, len(c)) / 0.735) ** 2,
            np.tile(c[:, 1], n),
        ],
        -1,
    )
    uv = np.stack(np.meshgrid(np.linspace(1, 0, n), np.linspace(0, 1, len(c)), indexing="ij"), -1)
    return Part("").add(mat, g, grid_faces(n, len(c)), uv=uv.reshape(-1, 2))


into_cabin(
    sweep(
        "dash:dash_top",
        [
            (-0.88, 0.960),
            (-0.66, 0.985),
            (-0.47, 0.972),
            (-0.395, 0.940),
            (-0.375, 0.895),
            (-0.388, 0.855),
        ],
    ),
    sweep("beige", [(-0.388, 0.855), (-0.395, 0.76), (-0.420, 0.64), (-0.50, 0.52), (-0.62, 0.45)]),
)


into_cabin(
    cheeks(
        "dash",
        [
            (-0.940, 0.960),
            (-0.720, 0.985),
            (-0.530, 0.972),
            (-0.455, 0.940),
            (-0.435, 0.895),
            (-0.448, 0.855),
            (-0.455, 0.760),
            (-0.480, 0.640),
            (-0.560, 0.520),
            (-0.680, 0.450),
        ],
        0.733,
    )
)


def onto_dash(p, x, z):
    return p.moved(turn=(-0.10, 0, pi - 0.222 * x)).moved(
        (x, -0.384 - 0.06 * (x / 0.735) ** 2 + 0.10 * (z - 0.82) * (z < 0.82), z)
    )


def vent(x, z, w=0.11, h=0.062):
    v = slab(
        "silver", rounded_rect(w, h).difference(rounded_rect(w - 0.012, h - 0.012)), 0.010
    ).join(slab("under", rounded_rect(w - 0.012, h - 0.012), 0.001).moved((0, 0.008, 0)))
    for k in range(4):
        v.join(
            slab("dash", box(-w / 2 + 0.007, -0.002, w / 2 - 0.007, 0.002), 0.008).moved(
                (0, 0, (k - 1.5) * h * 0.19)
            )
        )
    return onto_dash(v.moved((0, -0.018, 0)), x, z)


into_cabin(
    vent(-0.062, 0.868), vent(0.062, 0.868), vent(0.640, 0.868, 0.10), vent(-0.640, 0.868, 0.10)
)
console = slab("silver", rounded_rect(0.262, 0.325, 0.02), 0.03).join(
    slab("lit:radio", rounded_rect(0.240, 0.102), 0.003).moved((0, -0.002, 0.027)),
    slab("print:climate", rounded_rect(0.240, 0.096), 0.002).moved((0, -0.001, -0.084)),
)
for x in (-0.099, 0.099):
    knob = lathe("silver", [(0.014, 0), (0.013, 0.016), (0.0005, 0.017)], 20, "Y")
    console.join(knob.moved((x, -0.002, 0.052)))
for x in (-0.072, 0, 0.072):
    console.join(
        lathe("dash", [(0.021, 0), (0.019, 0.014), (0.0005, 0.015)], 24, "Y").moved(
            (x, -0.001, -0.0855)
        ),
        slab("white", box(-0.001, 0.007, 0.001, 0.018), 0.001).moved((x, -0.0165, -0.0855)),
    )
into_cabin(onto_dash(console.moved((0, -0.010, 0)), 0, 0.745))
for x, w in ((-0.43, 0.56), (0.60, 0.16)):
    into_cabin(
        onto_dash(slab("print:wood", rounded_rect(w, 0.040), 0.006).moved((0, -0.008, 0)), x, 0.826)
        if w < 0.2
        else sweep("print:wood", [(-0.379, 0.806), (-0.376, 0.846)], -0.150, 0.06, 12, -0.70).moved(
            (0, 0.010, 0)
        )
    )
into_cabin(
    onto_dash(
        slab(
            "dash",
            rounded_rect(0.36, 0.17, 0.02).difference(rounded_rect(0.354, 0.164, 0.02)),
            0.002,
        ).moved((0, -0.012, 0)),
        -0.40,
        0.695,
    ),
    onto_dash(
        slab("dash", rounded_rect(0.07, 0.014, 0.004), 0.006).moved((0, -0.012, 0)), -0.40, 0.755
    ),
)

# dials under a hood, steering wheel, levers
into_cabin(pad("dash", (0.38, 0.24, 0.115), 3.5, 12).moved((0.36, -0.455, 0.968)))
dials = slab("lit:dials", rounded_rect(0.315, 0.094, 0.04), 0.004)
for x in (-0.078, 0.078):
    ring = shapely.Point(0, 0).buffer(0.0455, 24).difference(shapely.Point(0, 0).buffer(0.0435, 24))
    dials.join(
        slab("silver", ring, 0.004).moved((x, -0.004, 0)),
        slab("red", box(-0.001, -0.006, 0.001, 0.034), 0.0005)
        .moved((0, -0.003, 0))
        .moved(turn=(0, -0.75 * pi, 0))
        .moved((x, 0, 0)),
        lathe("trim", [(0.006, 0), (0.005, 0.005), (0.0005, 0.006)], 16, "Y").moved((x, 0, 0)),
    )
into_cabin(dials.moved(turn=(-0.16, 0, pi)).moved((0.36, -0.330, 0.962)))
ring = np.linspace(0, 2 * pi, 48, endpoint=False)
w = tube("dash", np.c_[0.186 * np.cos(ring), 0 * ring, 0.186 * np.sin(ring)], 0.0155, 12, True)
w.join(
    pad("beige:hub", (0.165, 0.135, 0.055), 3).moved(turn=(pi / 2, 0, 0)).moved((0, 0.008, -0.004)),
    badge(0.050).moved((0, -0.0195, 0.004)),
)
for a in (0.10, pi - 0.10, -1.15, pi + 1.15):
    c, side_ = np.cos(a), np.sin(a)
    w.join(
        tube(
            "beige",
            [
                (0.07 * c, 0.010, 0.06 * side_),
                (0.13 * c, 0.012, 0.13 * side_),
                (0.183 * c, 0, 0.183 * side_),
            ],
            [0.020, 0.014, 0.011],
            10,
        )
    )
into_cabin(
    w.moved(turn=(-0.42, 0, pi)).moved((0.36, -0.295, 0.795)),
    tube("dash", [(0.36, -0.31, 0.785), (0.36, -0.46, 0.72)], 0.042, 16),
)
for side_ in (-1, 1):
    into_cabin(
        tube(
            "dash",
            [
                (0.36, -0.355, 0.775),
                (0.36 + side_ * 0.10, -0.345, 0.795),
                (0.36 + side_ * 0.165, -0.335, 0.800),
            ],
            [0.012, 0.008, 0.009],
            8,
        )
    )
into_cabin(
    pad("beige", (0.235, 0.95, 0.20), 6).moved((0, 0.02, 0.385)),
    pad("dash", (0.17, 0.30, 0.02), 4).moved((0, -0.14, 0.488)),
    pad("dash", (0.09, 0.11, 0.07), 2.6).moved((0, -0.16, 0.505)),
    tube("silver", [(0, -0.16, 0.52), (0, -0.145, 0.60)], 0.007, 8),
    pad("print:knob", (0.046, 0.050, 0.065), 2.6).moved((0, -0.142, 0.625)),
)
into_cabin(
    tube("dash", [(0.045, 0.16, 0.50), (0.045, 0.02, 0.555)], [0.016, 0.013], 10),
    pad("beige", (0.19, 0.30, 0.10), 4).moved((0, 0.36, 0.515)),
)


# seats
def seat(w, x, y, bench=False):
    s = Part("")
    side_up = lambda v, k, a: (
        v + np.c_[0 * v[:, :2], k * step(a - 0.05, a + 0.035, np.abs(v[:, 0])) * (v[:, 2] > 0)]
    )
    m = 0.17 if not bench else 0.60
    kind = "bench" if bench else "seat"
    s.join(
        pad(f"seat:{kind}_base", (w, 0.53, 0.175), 5, 19, lambda v: side_up(v, 0.022, m)).moved(
            (0, 0, 0.435)
        ),
    )
    back = pad(f"seat:{kind}_back", (w - 0.02, 0.62, 0.14), 5, 19, lambda v: side_up(v, 0.030, m))
    s.join(
        back.moved(turn=(pi / 2 + 0.0, 0, 0))
        .moved((0, 0, 0.31))
        .moved(turn=(-0.30, 0, 0))
        .moved((0, 0.22, 0.47))
    )
    if not bench:
        s.join(
            pad("seat:pocket", (0.36, 0.30, 0.03), 7)
            .moved(turn=(pi / 2, 0, pi))
            .moved((0, 0.095, 0.27))
            .moved(turn=(-0.30, 0, 0))
            .moved((0, 0.22, 0.47))
        )
    for hx in (-0.36, 0.36) if bench else (0,):
        s.join(
            pad("seat", (0.255, 0.095, 0.165 if not bench else 0.13), 3, 12)
            .moved(turn=(-0.22, 0, 0))
            .moved((hx, 0.455 if not bench else 0.435, 1.150 if not bench else 1.085)),
            *[
                tube("chrome", [(hx + d, 0.425, 1.0), (hx + d, 0.450, 1.12)], 0.006, 8)
                for d in (-0.06, 0.06)
            ],
        )
    return s.moved((x, y, 0))


for x in (0.36, -0.36):
    into_cabin(
        seat(0.50, x, 0.10),
        pad("trim", (0.42, 0.44, 0.08), 6, 8).moved((x, 0.10, 0.335)),
        pad("beige", (0.03, 0.26, 0.60), 6, 6).moved((2.04 * x, -0.68, 0.58)),
        pad("beige", (0.11, 1.50, 0.10), 6, 8).moved((2.04 * x, 0.13, 0.300)),
    )
into_cabin(seat(1.34, 0, 1.00, True), sweep("carpet", [(1.36, 0.985), (1.72, 1.010)], 0.66, 0, 6))


# door trims
for part, y0, y1 in ((door_fl, -0.60, 0.36), (door_rl, 0.45, 1.02)):
    c, l = (y0 + y1) / 2, y1 - y0
    x = 0.752
    part.join(
        pad("beige", (0.045, l + (0.02 if y0 < 0 else 0.30), 0.030), 4, 8).moved(
            (x + 0.012, c + (0.02 if y0 < 0 else 0.15), belt(c) - 0.012)
        )
    )
    part.join(
        upright("seat:door", l * 0.86, 0.20, 0.05).moved((x, c, 0.765)),
        pad("beige", (0.085, l * 0.74, 0.055), 4).moved((x - 0.025, c + 0.03, 0.690)),
        pad("print:switches", (0.055, 0.16, 0.012), 7, 8).moved((x - 0.040, c - 0.06, 0.718)),
        pad("chrome", (0.02, 0.10, 0.022), 4, 8).moved((x - 0.030, c - 0.20, 0.815)),
        pad("dash", (0.035, 0.09, 0.05), 4, 8).moved((x - 0.010, c - 0.20, 0.815)),
        pad("beige", (0.06, l * 0.60, 0.13), 5).moved((x + 0.010, c - 0.05, 0.420)),
        slab("dash:speaker", shapely.Point(0, 0).buffer(0.066, 12), 0.02)
        .moved(turn=(0, 0, -pi / 2))
        .moved((x - 0.006, y0 + 0.16, 0.560)),
    )

into_cabin(liner("beige", REAR, 0.366, 0.485, 0.10).both())

# mirror, visors, boot, engine bay
into_cabin(
    pad("dash", (0.245, 0.035, 0.070), 3.5).moved((0, -0.395, 1.262)),
    slab("mirror", rounded_rect(0.225, 0.055, 0.02), 0.001)
    .moved(turn=(-0.10, 0, pi))
    .moved((0, -0.3765, 1.262)),
    tube("dash", [(0, -0.40, 1.28), (0, -0.42, 1.345)], 0.010, 8),
)
for x in (0.33, -0.33):
    into_cabin(
        pad("beige", (0.38, 0.15, 0.018), 6, 10).moved(turn=(0.42, 0, 0)).moved((x, -0.110, 1.336))
    )
body.join(
    slab("carpet", box(-0.58, 1.36, 0.58, 2.20), 0.01)
    .moved(turn=(-pi / 2, 0, 0))
    .moved((0, 0, 0.47)),
    slab("carpet", box(-0.62, 0.47, 0.62, 0.985), 0.01).moved((0, 1.42, 0)),
    slab("carpet", box(-0.56, 0.47, 0.56, 0.64), 0.01).moved((0, 2.20, 0)),
)
for x in (0.60, -0.60):
    body.join(pad("carpet", (0.03, 0.74, 0.46), 9, 6).moved((x * 0.97, 1.76, 0.70)))
under_bonnet = body.join
under_bonnet(
    slab("under", box(-0.70, 0.30, 0.70, 0.955), 0.01).moved((0, -0.945, 0)),
    slab("under", box(-0.66, -1.98, 0.66, -0.94), 0.01)
    .moved(turn=(-pi / 2, 0, 0))
    .moved((0, 0, 0.52)),
    pad("trim", (1.10, 0.10, 0.05), 5).moved((0, -1.93, 0.695)),
    pad("trim", (0.56, 0.40, 0.16), 5).moved((-0.03, -1.43, 0.745)),
    pad("silver", (0.40, 0.06, 0.03), 4, 8).moved((-0.03, -1.50, 0.830)),
    pad("under", (0.23, 0.17, 0.18), 9, 8).moved((0.46, -1.62, 0.69)),
    pad("white", (0.13, 0.11, 0.13), 4, 10).moved((-0.50, -1.12, 0.78)),
    pad("trim", (0.24, 0.26, 0.13), 5, 10).moved((-0.44, -1.64, 0.71)),
    pad("white", (0.10, 0.14, 0.11), 4, 10).moved((0.52, -1.08, 0.78)),
)
for x in (0.62, -0.62):
    under_bonnet(pad("under", (0.10, 0.74, 0.36), 8, 6).moved((x, -1.34, 0.62)))
shade(
    (cabin, door_fl, door_rl),
    (cabin, body, door_fl, door_rl, door_fl.mirrored(""), door_rl.mirrored("")),
)
spot("eye_1", (0.36, 0.20, 1.165))
spot("eye_2", (0.36, 1.02, 1.150))
