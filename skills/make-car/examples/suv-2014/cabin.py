"""六菱驰野, an invented petrol SUV of about 2014: everything inside: dash, wheel, seats, linings, luggage space."""

from math import pi

import drawings  # noqa: F401 (fills the sheet)
import numpy as np
import shapely
from carkit import (
    VIEWS,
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
from shape import REAR, arches, belt, corner, quarter, roof, skin
from shapely.geometry import box
from surfaces import shade

# ---------- the cabin: charcoal, grey seat centres, silver strips, a light roof lining ----------
cabin = Part("cabin")
into_cabin = cabin.join
quarter.cut(arches[1].grow(0.03)).onto(cabin, "lining", depth=0.050, hem=0, back=True)
corner.onto(cabin, "lining", depth=0.050, hem=0, back=True)
cabin.both()
roof.onto(cabin, "cloth", depth=0.040, hem=0, back=True)
into_cabin(
    slab("carpet", box(-0.78, -0.86, 0.78, 1.30), 0.01)
    .moved(turn=(-pi / 2, 0, 0))
    .moved((0, 0, 0.440)),
    slab("carpet", box(-0.78, 0, 0.78, 0.62), 0.01)
    .moved(turn=(-0.45, 0, pi))
    .moved((0, -0.73, 0.44)),
)

# dashboard: one side view drawn out across the car. face(z) is where its rear face is, so that nothing sinks into it or floats
FACE = np.array(
    [
        (-0.700, 0.560),
        (-0.590, 0.660),
        (-0.505, 0.780),
        (-0.470, 0.880),
        (-0.455, 0.980),
        (-0.462, 1.045),
        (-0.490, 1.085),
    ]
)
face = CubicSpline(FACE[:, 1], FACE[:, 0])
bow = lambda x: 0.06 * (np.asarray(x) / 0.735) ** 2


def sweep(mat, line, x0=-0.775, x1=0.775, n=24):
    c = np.array(line, float)
    x = np.linspace(x0, x1, n)
    g = np.stack(
        [
            np.repeat(x, len(c)),
            np.tile(c[:, 0], n) - bow(np.repeat(x, len(c))),
            np.tile(c[:, 1], n),
        ],
        -1,
    )
    uv = np.stack(np.meshgrid(np.linspace(1, 0, n), np.linspace(0, 1, len(c)), indexing="ij"), -1)
    return Part("").add(mat, g, grid_faces(n, len(c)), uv=uv.reshape(-1, 2))


def skirt(mat, z0, z1, out=0.0, x0=-0.775, x1=0.775, n=24):
    z = np.linspace(z0, z1, 14)
    return sweep(mat, np.c_[face(z) + out, z], x0, x1, n)  # a band of the face, raised a little


def mount(p, x, z, out=0.0):
    return (
        p.moved((0, -out, 0))
        .moved(turn=(float(np.arctan(face(z, 1))), 0, pi))
        .moved((x, float(face(z) - bow(x)), z))
    )


into_cabin(
    sweep(
        "dash:dash_top",
        [(-1.00, 1.082), (-0.86, 1.108), (-0.70, 1.118), (-0.56, 1.108), (-0.490, 1.085)],
    ),
    skirt("dash", 0.905, 1.085),
    skirt("silver", 0.884, 0.905, 0.003),
    skirt("lining", 0.560, 0.884),
)


into_cabin(
    cheeks(
        "dash",
        [
            (-1.060, 1.082),
            (-0.920, 1.108),
            (-0.760, 1.118),
            (-0.620, 1.108),
            (-0.550, 1.085),
            (-0.522, 1.045),
            (-0.515, 0.980),
            (-0.530, 0.880),
            (-0.565, 0.780),
            (-0.650, 0.660),
            (-0.760, 0.560),
        ],
        0.773,
    )
)


def raised(mat, w, z0, z1, out):  # a block standing out from the face
    z = np.linspace(z0, z1, 14)
    c = np.r_[[[face(z0) - 0.02, z0]], np.c_[face(z) + out, z], [[face(z1) - 0.02, z1]]]
    p = sweep(mat, c, -w / 2, w / 2, 8)
    for s in (-1, 1):
        e = np.c_[np.full(28, s * w / 2), np.r_[face(z) + out, face(z) - 0.02], np.r_[z, z]]
        p.add(mat, e, grid_faces(2, 14))
    return p


into_cabin(
    raised("silver", 0.345, 0.690, 1.062, 0.014), raised("gloss", 0.325, 0.700, 1.052, 0.018)
)


def vent(w, h, bars=4):
    v = (
        slab(
            "silver",
            rounded_rect(w, h, 0.012).difference(rounded_rect(w - 0.012, h - 0.012, 0.008)),
            0.012,
        )
        .moved((0, -0.012, 0))
        .join(slab("under", rounded_rect(w - 0.012, h - 0.012, 0.008), 0.001).moved((0, -0.002, 0)))
    )
    for k in range(bars):
        v.join(
            slab("dash", box(-w / 2 + 0.007, -0.0025, w / 2 - 0.007, 0.0025), 0.008).moved(
                (0, -0.010, (k - (bars - 1) / 2) * h / (bars + 0.8))
            )
        )
    return v


for x in (-0.128, 0.128):
    into_cabin(mount(vent(0.056, 0.108, 6), x, 0.985, 0.018))
for x in (-0.665, 0.665):
    into_cabin(mount(vent(0.115, 0.085, 5), x, 0.985))
into_cabin(
    mount(slab("dash", rounded_rect(0.186, 0.112, 0.006), 0.004), 0, 0.985, 0.022),
    mount(slab("lit:screen", rounded_rect(0.168, 0.094, 0.003), 0.002), 0, 0.985, 0.0245),
    mount(slab("lit:keys_top", box(-0.140, -0.009, 0.140, 0.009), 0.003), 0, 0.908, 0.0215),
    mount(slab("lit:air", rounded_rect(0.110, 0.038, 0.004), 0.002), 0, 0.848, 0.0205),
    mount(slab("lit:keys_mid", box(-0.056, -0.0085, 0.056, 0.0085), 0.003), 0, 0.812, 0.0215),
    mount(slab("lit:keys_low", box(-0.140, -0.010, 0.140, 0.010), 0.003), 0, 0.762, 0.0215),
)
for x in (-0.112, 0.112):
    into_cabin(
        mount(
            lathe("silver", [(0.029, 0), (0.028, 0.018), (0.024, 0.021)], 28, "Y").join(
                lathe("dash", [(0.024, 0.021), (0.001, 0.021)], 28, "Y")
            ),
            x,
            0.838,
            0.018,
        ),
        mount(slab("white", box(-0.001, 0.010, 0.001, 0.021), 0.001), x, 0.838, 0.041),
    )
into_cabin(
    mount(
        slab(
            "dash",
            rounded_rect(0.40, 0.17, 0.02).difference(rounded_rect(0.394, 0.164, 0.02)),
            0.002,
        ),
        -0.44,
        0.775,
        0.003,
    ),
    mount(slab("dash", rounded_rect(0.08, 0.016, 0.004), 0.008), -0.44, 0.838, 0.008),
)

# two deep dials with a small screen between them, steering wheel, levers
into_cabin(pad("dash", (0.40, 0.25, 0.120), 3.5, 12).moved((0.36, -0.530, 1.115)))
dials = slab("lit:dials", rounded_rect(0.335, 0.096, 0.04), 0.004)
for x in (-0.092, 0.092):
    dials.join(
        lathe("silver", [(0.050, 0.016), (0.047, 0.017), (0.044, 0.0)], 40, "Y").moved((x, 0, 0)),
        slab("red", box(-0.001, -0.006, 0.001, 0.034), 0.0005)
        .moved((0, -0.002, 0))
        .moved(turn=(0, -0.75 * pi, 0))
        .moved((x, 0, 0)),
        lathe("trim", [(0.006, 0), (0.005, 0.005), (0.0005, 0.006)], 16, "Y").moved((x, 0, 0)),
    )
into_cabin(dials.moved(turn=(-0.16, 0, pi)).moved((0.36, -0.400, 1.112)))
ring = np.linspace(0, 2 * pi, 48, endpoint=False)
w = tube("seat", np.c_[0.186 * np.cos(ring), 0 * ring, 0.186 * np.sin(ring)], 0.0165, 12, True)
w.join(
    pad("dash", (0.155, 0.055, 0.125), 2.8).moved((0, 0.008, -0.004)),
    badge(0.022).moved(turn=(0, 0, 0)).moved((0, -0.022, 0.0)),
)
for a in (0.02, pi - 0.02):
    c, side_ = np.cos(a), np.sin(a)
    w.join(
        tube(
            "dash",
            [
                (0.06 * c, 0.010, 0.05 * side_),
                (0.12 * c, 0.010, 0.10 * side_),
                (0.183 * c, 0, 0.183 * side_),
            ],
            [0.026, 0.019, 0.012],
            10,
        ),
        pad("silver", (0.050, 0.012, 0.034), 3.5, 8).moved((0.108 * c, -0.008, 0.0)),
        slab("print:wheel_keys", rounded_rect(0.046, 0.031, 0.008), 0.004).moved(
            (0.108 * c, -0.0165, 0.0)
        ),
    )
for x in (-0.028, 0.028):
    w.join(
        tube(
            "silver",
            [(x, 0.012, -0.05), (x * 1.5, 0.008, -0.12), (x * 2, 0.0, -0.177)],
            [0.010, 0.008, 0.008],
            8,
        )
    )
into_cabin(
    w.moved(turn=(-0.42, 0, pi)).moved((0.36, -0.365, 0.948)),
    tube("dash", [(0.36, -0.38, 0.938), (0.36, -0.53, 0.87)], 0.044, 16),
)
for side_ in (-1, 1):
    into_cabin(
        tube(
            "dash",
            [
                (0.36, -0.425, 0.928),
                (0.36 + side_ * 0.10, -0.415, 0.948),
                (0.36 + side_ * 0.165, -0.405, 0.953),
            ],
            [0.012, 0.008, 0.009],
            8,
        )
    )

# console with an automatic gear lever, cup holders and an armrest
into_cabin(
    pad("lining", (0.250, 1.00, 0.26), 6).moved((0, -0.05, 0.535)),
    pad("gloss", (0.185, 0.36, 0.02), 5).moved((0, -0.215, 0.664)),
    pad("silver", (0.200, 0.375, 0.014), 5).moved((0, -0.215, 0.662)),
)
into_cabin(
    tube("silver", [(0.0, -0.30, 0.665), (0, -0.29, 0.735)], 0.009, 10),
    pad("seat", (0.050, 0.075, 0.060), 2.6).moved((0, -0.290, 0.755)),
    slab("lit:gate", rounded_rect(0.030, 0.115, 0.008), 0.004)
    .moved(turn=(-pi / 2, 0, pi))
    .moved((0.042, -0.285, 0.677)),
)
for y in (-0.155, -0.075):
    into_cabin(
        lathe("silver", [(0.040, 0), (0.036, 0.003)], 28, "Z").moved(
            (0.036 if y < -0.1 else -0.030, y, 0.674)
        ),
        lathe("under", [(0.036, 0.002), (0.001, 0.001)], 28, "Z").moved(
            (0.036 if y < -0.1 else -0.030, y, 0.674)
        ),
    )
into_cabin(pad("seat", (0.20, 0.34, 0.11), 4).moved((0, 0.26, 0.700)))


# seats
def seat(w, x, y, bench=False):
    s = Part("")
    side_up = lambda v, k, a: (
        v + np.c_[0 * v[:, :2], k * step(a - 0.05, a + 0.035, np.abs(v[:, 0])) * (v[:, 2] > 0)]
    )
    m = 0.17 if not bench else 0.62
    middle = "bench" if bench else "middle"
    s.join(
        pad(
            "seat" if bench else "seat:seat",
            (w, 0.53, 0.175),
            4,
            12,
            lambda v: side_up(v, 0.026, m),
        ).moved((0, 0, 0.435)),
        pad(f"seat_mid:{middle}", (2 * m - 0.05, 0.42, 0.05), 5, 9).moved((0, -0.01, 0.512)),
    )
    back = pad(
        "seat" if bench else "seat:seat",
        (w - 0.02, 0.64, 0.135),
        4,
        12,
        lambda v: side_up(v, 0.036, m),
    ).join(pad(f"seat_mid:{middle}", (2 * m - 0.05, 0.48, 0.04), 5, 9).moved((0, -0.03, 0.061)))
    if bench:
        for d in (-0.21, 0.21):
            back.join(tube("seat", [(d, 0.20, 0.083), (d, -0.26, 0.083)], 0.006, 6))
    else:
        back.join(
            pad("seat:pocket", (0.36, 0.30, 0.02), 7)
            .moved(turn=(0, pi, 0))
            .moved((0, -0.05, -0.066))
        )
    s.join(
        back.moved(turn=(pi / 2, 0, 0))
        .moved((0, 0, 0.31))
        .moved(turn=(-0.28, 0, 0))
        .moved((0, 0.22, 0.47))
    )
    for hx in (-0.40, 0, 0.40) if bench else (0,):
        s.join(
            pad("seat", (0.265, 0.095, 0.175 if not bench else 0.13), 3, 12)
            .moved(turn=(-0.22, 0, 0))
            .moved((hx, 0.450 if not bench else 0.435, 1.165 if not bench else 1.105)),
            *[
                tube("chrome", [(hx + d, 0.420, 1.02), (hx + d, 0.445, 1.13)], 0.006, 8)
                for d in (-0.06, 0.06)
            ],
        )
    return s.moved((x, y, 0.145))


for x in (0.37, -0.37):
    into_cabin(
        seat(0.51, x, 0.03),
        pad("trim", (0.43, 0.44, 0.09), 6, 8).moved((x, 0.03, 0.475)),
        pad("lining", (0.03, 0.24, 0.62), 6, 6).moved((2.10 * x, -0.82, 0.68)),
        pad("lining", (0.10, 1.95, 0.10), 6, 8).moved((2.12 * x, 0.10, 0.430)),
    )
into_cabin(seat(1.40, 0, 0.93, True))

# door trims
for part, y0, y1 in ((door_fl, -0.74, 0.20), (door_rl, 0.31, 0.90)):
    c, l = (y0 + y1) / 2, y1 - y0
    x = 0.800
    back = 0.13 if y0 > 0 else 0
    part.join(
        pad("dash", (0.050, l + 0.06 + 2 * back, 0.036), 4, 8).moved(
            (x - 0.026, c + back, belt(c) - 0.012)
        ),
        pad("lining", (0.05, l * 0.90, 0.24), 6).moved((x, c, 0.905)),
        upright("seat_mid:door", l * 0.80, 0.085, 0.030, 8).moved((x - 0.017, c, 0.905)),
        pad("silver", (0.012, l * 0.72, 0.016), 4, 8).moved((x - 0.026, c, 0.965)),
        pad("seat", (0.090, l * 0.72, 0.060), 4).moved((x - 0.025, c + 0.04, 0.815)),
        pad("print:switches", (0.050, 0.16, 0.012), 7, 8).moved((x - 0.045, c - 0.06, 0.846)),
        pad("chrome", (0.02, 0.11, 0.024), 4, 8).moved((x - 0.030, c - 0.20, 0.925)),
        pad("lining", (0.06, l * 0.62, 0.15), 5).moved((x + 0.010, c - 0.04, 0.535)),
        lathe("trim", [(0.078, 0), (0.072, 0.008), (0.066, 0.004)], 24)
        .join(
            slab("dash:speaker", shapely.Point(0, 0).buffer(0.068, 12), 0.01)
            .moved(turn=(0, 0, pi / 2))
            .moved((0.005, 0, 0))
        )
        .moved(turn=(0, 0, pi))
        .moved((x + 0.005, y0 + 0.17, 0.655)),
    )
into_cabin(liner("lining", REAR, 0.402, 0.50, 0.08).both())

# mirror, visors, load floor, under the bonnet
into_cabin(
    pad("dash", (0.255, 0.035, 0.072), 3.5).moved((0, -0.485, 1.425)),
    slab("mirror", rounded_rect(0.235, 0.057, 0.02), 0.001)
    .moved(turn=(-0.10, 0, pi))
    .moved((0, -0.4665, 1.425)),
    tube("dash", [(0, -0.49, 1.44), (0, -0.50, 1.485)], 0.010, 8),
    pad("lining", (0.20, 0.16, 0.035), 4, 10).moved((0, -0.12, 1.553)),
)
for x in (0.35, -0.35):
    into_cabin(
        pad("cloth", (0.40, 0.15, 0.018), 6, 10).moved(turn=(0.34, 0, 0)).moved((x, -0.150, 1.500))
    )
ys = np.linspace(1.27, 2.21, 20)
xs = np.minimum(skin.cast(*VIEWS["side"](ys, 0 * ys + 0.70))[:, 0] - 0.06, 0.76)
into_cabin(
    slab("carpet", np.r_[np.c_[xs, ys], np.c_[-xs, ys][::-1]], 0.01)
    .moved(turn=(-pi / 2, 0, 0))
    .moved((0, 0, 0.700)),
    slab("trim", box(-0.52, 0.60, 0.52, 0.702), 0.02).moved((0, 2.212, 0)),
    pad("trim", (1.04, 0.09, 0.014), 6, 8).moved((0, 2.190, 0.706)),
)
for x in (0.70, -0.70):
    into_cabin(pad("lining", (0.10, 0.74, 0.42), 8, 8).moved((x, 1.70, 0.90)))
under_bonnet = body.join
under_bonnet(
    slab("under", box(-0.74, 0.30, 0.74, 1.05), 0.01).moved((0, -1.055, 0)),
    slab("under", box(-0.70, -2.05, 0.70, -1.05), 0.01)
    .moved(turn=(-pi / 2, 0, 0))
    .moved((0, 0, 0.60)),
    pad("trim", (1.16, 0.10, 0.05), 5).moved((0, -1.99, 0.815)),
    pad("trim", (0.60, 0.42, 0.16), 5).moved((-0.03, -1.50, 0.860)),
    pad("silver", (0.42, 0.06, 0.03), 4, 8).moved((-0.03, -1.56, 0.944)),
    pad("under", (0.24, 0.18, 0.19), 9, 8).moved((0.47, -1.68, 0.79)),
    pad("white", (0.13, 0.11, 0.13), 4, 10).moved((-0.52, -1.22, 0.88)),
    pad("trim", (0.24, 0.26, 0.14), 5, 10).moved((-0.45, -1.70, 0.81)),
    pad("white", (0.10, 0.14, 0.11), 4, 10).moved((0.54, -1.18, 0.88)),
)
for x in (0.665, -0.665):
    under_bonnet(pad("under", (0.10, 0.80, 0.40), 8, 6).moved((x, -1.42, 0.71)))
shade(
    (cabin, door_fl, door_rl),
    (cabin, body, door_fl, door_rl, door_fl.mirrored(""), door_rl.mirrored("")),
)
spot("eye_1", (0.37, 0.13, 1.325))
spot("eye_2", (0.37, 0.95, 1.330))
