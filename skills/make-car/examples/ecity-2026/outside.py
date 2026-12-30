"""永安小满, an invented electric city car of about 2026: materials, panels, lamps, doors and wheels."""

from math import pi

import bpy
import numpy as np
import shapely
from carkit import (
    VIEWS,
    Panel,
    Part,
    grid_faces,
    lathe,
    material,
    pad,
    rounded_rect,
    slab,
    step,
    tube,
)
from mathutils import Vector
from shape import (
    FLANK,
    FRONT,
    NOSE,
    REAR,
    TAIL,
    TRACK,
    TYRE,
    WING_F,
    WING_R,
    arch_f,
    arch_r,
    bonnet,
    both,
    bumper_f,
    bumper_r,
    chin,
    cowl,
    diffuser,
    discs,
    door_f,
    door_r,
    frame,
    gate,
    glass_r,
    half,
    intake,
    lamp_f,
    lamp_r,
    panel,
    roof,
    screen,
    skin,
    skirt,
    win_f,
    win_r,
    wing_f,
    wing_r,
)
from shapely.geometry import Polygon, box

bpy.ops.wm.read_factory_settings(use_empty=True)

# name, colour, metal, roughness, alpha, clear coat
for args in [
    ("paint", "#f1cb5a", 0, 0.38, 1, 1),
    ("roof", "#f4f1e8", 0, 0.35, 1, 1),
    ("trim", "#1b1c1e", 0, 0.55),
    ("rubber", "#101112", 0, 0.8),
    ("under", "#0b0b0c", 0, 0.95),
    ("chrome", "#d8dadb", 1, 0.14),
    ("alloy", "#c9cbcc", 0.75, 0.3),
    ("dark_alloy", "#2c2e31", 0.5, 0.4),
    ("glass", "#0f1615", 0, 0.04, 0.36),
    ("clear", "#e8eef0", 0, 0.03, 0.14),
    ("red_glass", "#8e0a10", 0, 0.05, 0.55),
    ("amber", "#d9690c", 0, 0.2),
    ("housing", "#26282b", 0.4, 0.3),
    ("plate", "#8fcfa6", 0, 0.4),
    ("white", "#eceded", 0, 0.5),
    ("mirror", "#cfd4d6", 1, 0.03),
    ("cream", "#ddd8cc", 0, 0.8),
    ("seat", "#d6d1c5", 0, 0.9),
    ("sage", "#9ba892", 0, 0.95),
    ("wheat", "#d9b85c", 0, 0.7),
    ("cloth", "#eceae3", 0, 0.95),
    ("carpet", "#77766f", 0, 1),
    ("dash", "#66675f", 0, 0.8),
    ("screen", "#07090b", 0, 0.12),
]:
    material(*args)
for name, color, glow in (
    ("ui_day", "#b9cfd2", (0.34, 0.42, 0.44)),
    ("ui_leaf", "#5f8f74", (0.10, 0.30, 0.18)),
    ("ui_dim", "#4a5a5c", (0.07, 0.10, 0.10)),
    ("ui_text", "#eef3f2", (0.62, 0.66, 0.66)),
):
    material(name, color, 0, 0.4, glow=glow, shine=1.0)
for name, colour, rough, glow in [
    ("lamp_head", "#f6f5f0", 0.2, (1, 0.97, 0.92)),
    ("lamp_tail", "#a80f14", 0.3, (1, 0.05, 0.04)),
    ("lamp_brake", "#c21218", 0.3, (1, 0.05, 0.04)),
    ("lamp_reverse", "#e9ebec", 0.3, (1, 1, 1)),
]:
    material(name, colour, 0, rough, glow=glow)

# ---------- helpers ----------
INWARDS = (-1, 0, 0)


def flat_at(chart, a, b):
    return chart.back(np.atleast_1d(a) + 0.0, np.atleast_1d(b) + 0.0)


def on_skin(chart, a, b, sink=0.0):
    p = skin.cast(*flat_at(chart, a, b))
    return (p - sink * skin.normal(p))[0]  # a point on the skin, or a little under it


def facing_out(part, chart, a, b, sink=0.0):  # sets a part made to face -Y on the skin there
    n = Vector(-skin.normal(on_skin(chart, a, b)[None])[0])
    return part.moved(turn=n.to_track_quat("Y", "Z").to_euler()).moved(on_skin(chart, a, b, sink))


def disc(r, n=48):
    return shapely.Point(0, 0).buffer(r, n // 4)


def badge(r, mat="chrome"):  # our own sign: a roof over a grain
    a = np.linspace(0.12 * pi, 0.88 * pi, 24)
    arch = shapely.LineString(np.c_[r * 0.84 * np.cos(a), r * 0.84 * np.sin(a) - r * 0.30]).buffer(
        r * 0.15
    )
    return slab(
        mat,
        arch.union(
            shapely.affinity.scale(disc(r * 0.25), 1.25, 1)
            .buffer(0)
            .intersection(box(-1, -1, 1, 1))
        ),
        r * 0.16,
    )


def light_ring(mat, chart, a, b, r, sink, thick=0.006):
    t = np.linspace(0, 2 * pi, 40, endpoint=False)
    p = skin.cast(*chart.back(a + r * np.cos(t), b + r * np.sin(t)))
    return tube(mat, p - sink * skin.normal(p), thick, 8, True)


# ---------- the body ----------
body = Part("body")
seam = shapely.union_all([frame.shape.buffer(0.003).intersection(wing_r.on(FLANK).buffer(0.003))])
frame.onto(body, "paint", hem=0.044, seam=seam)
wing_r.onto(
    body,
    "paint",
    hem=0.044,
    seam=wing_r.shape.buffer(0.003).intersection(frame.on(WING_R).buffer(0.003)),
)
wing_f.onto(body, "paint", hem=0.040)
skirt.cut(arch_f, arch_r, half(bumper_f), half(bumper_r)).onto(body, "trim", hem=0.03)
body.both()
roof.onto(body, "roof", hem=0.012)
cowl.onto(body, "trim")
screen.onto(body, "glass", depth=0.004, hem=0.046, hem_mat="trim")
screen.ring(0.032).onto(body, "rubber", depth=0.0035, hem=0)
bumper_f.cut(
    bonnet, both(lamp_f), intake, chin, both(Panel(skin, NOSE, arch_f.on(NOSE))), gap=0.0022
).onto(body, "paint", hem=0.030)
chin.cut(both(Panel(skin, NOSE, arch_f.on(NOSE)))).onto(body, "trim")
bumper_r.cut(gate, both(lamp_r), diffuser, both(Panel(skin, TAIL, arch_r.on(TAIL)))).onto(
    body, "paint", hem=0.030
)
diffuser.cut(both(Panel(skin, TAIL, arch_r.on(TAIL)))).onto(body, "trim")

# ---------- lamps: a grain with a ring of light in its big end ----------
lamps = Part("")
(fa, fb), (ra, rb) = (0.545, 0.722), (0.712, 0.905)
lamp_f.onto(lamps, "clear", depth=0.001, hem=0.005, hem_mat="rubber")
lamp_f.onto(lamps, "housing", depth=0.042, hem=-0.040, rim=0.0001)
lamp_f.ring(0.005).onto(lamps, "rubber", depth=0.002, hem=0)
lamps.join(
    light_ring("lamp_head", NOSE, fa, fb, 0.068, 0.014),
    light_ring("amber", NOSE, 0.706, 0.736, 0.034, 0.012, 0.005),
)
lens = lathe(
    "lamp_head", [(0.034, 0.010), (0.030, -0.004), (0.018, -0.012), (0.0005, -0.015)], 24, "Y"
)
lens.join(lathe("chrome", [(0.041, 0.012), (0.041, -0.004), (0.035, -0.004)], 24, "Y"))
lamps.join(facing_out(lens, NOSE, fa, fb, 0.026))
lamp_r.onto(lamps, "red_glass", depth=0.001, hem=0.03, hem_mat="housing")
lamp_r.onto(lamps, "housing", depth=0.030, hem=0)
lamps.join(
    light_ring("lamp_tail", TAIL, ra, rb, 0.048, 0.012),
    light_ring("lamp_tail", TAIL, 0.720, 0.765, 0.033, 0.012, 0.005),
    facing_out(
        lathe("lamp_brake", [(0.026, 0.01), (0.020, -0.004), (0.0005, -0.008)], 24, "Y"),
        TAIL,
        ra,
        rb,
        0.018,
    ),
    facing_out(
        lathe("lamp_reverse", [(0.017, 0.01), (0.012, -0.004), (0.0005, -0.006)], 20, "Y"),
        TAIL,
        0.720,
        0.765,
        0.018,
    ),
)
for s in (1,):
    Panel(skin, TAIL, shapely.LineString([(0.62, 0.395), (0.76, 0.395)]).buffer(0.013)).onto(
        lamps, "lamp_tail", depth=-0.002, hem=0.006
    )
body.join(lamps.both())

# ---------- nose, tail, small things ----------
intake.onto(body, "under", depth=0.045, hem=0.04, hem_mat="trim")
for z in (0.313, 0.335, 0.357):
    t = np.linspace(-0.37, 0.37, 40)
    p = skin.cast(*NOSE.back(t, 0 * t + z))
    body.join(tube("trim", p - 0.010 * skin.normal(p), 0.005, 8))
body.join(facing_out(badge(0.036), NOSE, 0, 0.775, -0.004))


def plate(lean=0):  # blank, in the light green that electric cars carry
    r = rounded_rect(0.44, 0.13, 0.012)
    p = slab("plate", r, 0.004).join(
        slab("white", r.buffer(-0.005).difference(r.buffer(-0.008)), 0.001).moved((0, -0.0008, 0)),
        slab("trim", r.buffer(0.007), 0.02).moved((0, 0.002, 0)),
    )
    return p.join(
        *[
            lathe("chrome", [(0.006, 0), (0.004, 0.003), (0.0005, 0.004)], 10, "Y").moved(
                (x, 0, 0.048)
            )
            for x in (-0.14, 0.14)
        ]
    ).moved(turn=(lean, 0, 0))


body.join(plate(0.03).moved((0, -1.950, 0.480)))
for x, y in ((0.58, -0.955), (-0.02, -1.015)):  # wipers
    arm = lambda n, reach, y0, y1, up, x=x: (
        skin.cast(*VIEWS["top"](np.linspace(x, x - reach, n), np.linspace(y0, y1, n))) + [0, 0, up]
    )
    body.join(
        tube("trim", arm(20, 0.54, y, y + 0.030, 0.012), 0.006, 6),
        tube("trim", arm(8, 0.22, y - 0.03, y + 0.02, 0.020), 0.007, 6),
    )
flap = discs(WING_F, (0.905, 0.605, 0.070), melt=0.001)
flap.ring(0.0016, 0.0016).onto(body, "under", depth=-0.0004, hem=0)  # the charging flap, front left

# ---------- doors ----------
doors = {}
for name, door, win, handle in (
    ("door_fl", door_f, win_f, (0.235, 0.895)),
    ("door_rl", door_r, win_r, (1.055, 0.915)),
):
    part = doors[name] = Part(name)
    door.cut(win, gap=0).onto(part, "paint", hem=0.05, hem_way=INWARDS)
    door.cut(win, gap=0.004).onto(part, "cream", depth=0.055, hem=0, back=True)
    win.grow(-0.0025).onto(part, "glass", depth=0.006, hem=0.053, hem_mat="rubber", hem_way=INWARDS)
    win.ring(0.013).onto(part, "rubber", depth=0.003, hem=0.004)
    y, z = handle
    pill = lambda w, h, y=y, z=z: panel(
        FLANK,
        ("side", [(y - w, z - h), (y + w, z - h)]),
        ("side", [(y + w, z - h), (y + w, z + h)]),
        ("side", [(y + w, z + h), (y - w, z + h)]),
        ("side", [(y - w, z + h), (y - w, z - h)]),
        round=h * 0.95,
    )
    pill(0.098, 0.021).onto(part, "trim", depth=-0.0006, hem=0)
    pill(0.092, 0.0155).onto(part, "paint", depth=-0.007, hem=0.008)
post = panel(
    FLANK,
    ("side", [(0.305, 0.992), (0.449, 0.995)]),
    ("side", [(0.449, 0.995), (0.425, 1.418)]),
    ("side", [(0.425, 1.418), (0.281, 1.418)]),
    ("side", [(0.281, 1.418), (0.305, 0.992)]),
)
for name, door, win in (("door_fl", door_f, win_f), ("door_rl", door_r, win_r)):
    post.keep(door, 0.004).cut(win, gap=-0.002).onto(doors[name], "trim", depth=-0.0008, hem=0)
cap = lambda v: (
    v + np.c_[0 * v[:, 0], 0.30 * np.abs(v[:, 0] + 0.05) * (v[:, 0] > -0.05), 0 * v[:, 0]]
)
doors["door_fl"].join(
    pad("roof", (0.185, 0.105, 0.140), 2.8, 12, cap).moved((0.915, -0.610, 1.075)),
    pad("trim", (0.13, 0.05, 0.035), 3).moved((0.835, -0.612, 1.010)),
    slab("mirror", rounded_rect(0.150, 0.100, 0.04), 0.004)
    .moved(turn=(0, 0, pi))
    .moved((0.912, -0.549, 1.075)),
)

# ---------- wheels, and what stands still behind them ----------
RIM = 0.206


def wheel():  # five grain-shaped windows in a smooth face, as electric cars like it
    w = Part("")
    s = lambda pts: pts + [(r, -x) for r, x in pts[::-1]]
    groove = lambda x: [
        (TYRE, x + 0.005),
        (TYRE - 0.007, x + 0.004),
        (TYRE - 0.007, x - 0.004),
        (TYRE, x - 0.005),
    ]
    lathe(
        "rubber",
        s(
            [
                (0.198, 0.078),
                (0.211, 0.089),
                (0.236, 0.0940),
                (0.262, 0.0945),
                (0.286, 0.0915),
                (0.299, 0.083),
                (TYRE, 0.070),
                *groove(0.043),
                *groove(0.015),
            ]
        ),
        56,
        part=w,
    )
    lathe(
        "alloy",
        [
            (0.203, 0.080),
            (0.2085, 0.0850),
            (0.205, 0.0880),
            (0.198, 0.084),
            (0.194, 0.070),
            (0.180, 0.056),
            (0.176, -0.05),
            (0.198, -0.080),
        ],
        56,
        part=w,
    )
    grain = (
        shapely.union_all(
            [shapely.Point(0.142, 0).buffer(0.036, 16), shapely.Point(0.088, 0).buffer(0.017, 16)]
        )
        .buffer(0.09, 16)
        .buffer(-0.09, 16)
    )
    slit = shapely.LineString([(0.105, 0), (0.172, 0)]).buffer(0.006)
    turned = lambda g, k: shapely.affinity.rotate(g, 72 * k, origin=(0, 0))
    face = disc(0.192, 96).difference(
        shapely.union_all(
            [turned(grain, k) for k in range(5)] + [turned(slit, k + 0.5) for k in range(5)]
        )
    )
    dish = lambda r: (
        0.012 * np.cos(np.minimum(r / 0.19, 1) * pi / 2)
        - 0.010 * step(0.03, 0.09, r)
        + 0.012 * step(0.10, 0.19, r)
    )
    for part, mat, shape, sink in (
        (w, "alloy", face, 0.0),
        (w, "dark_alloy", disc(0.19, 48), 0.030),
    ):
        plate_ = Part("")
        for m, v, f, n in slab(mat, shape.segmentize(0.012), 0.026, 0.014).bits:
            v = v - np.c_[0 * v[:, 0], dish(np.hypot(v[:, 0], v[:, 2])), 0 * v[:, 0]]
            plate_.add(m, v, f, None if n[0, 1] < -0.9 else n)
        part.join(plate_.moved(turn=(0, 0, pi / 2)).moved((0.066 - sink, 0, 0)))
    lathe(
        "dark_alloy", [(0.030, 0.066), (0.030, 0.080), (0.026, 0.083), (0.001, 0.084)], 28, part=w
    )
    w.join(badge(0.019).moved(turn=(0, 0, pi / 2)).moved((0.0855, 0, 0)))
    return w


def liner(mat, axle, r, x0, grow=0.0):  # the half drum over a wheel, and its inner wall
    a = np.linspace(-0.36, pi + 0.36, 30)
    g, h = np.meshgrid(a, np.linspace(x0, 0.825 - grow, 5), indexing="ij")
    v = np.stack([h, axle + r * np.cos(g), TYRE + r * np.sin(g)], -1).reshape(-1, 3)
    rim = np.r_[v[::5], [[x0, axle, TYRE]]]
    k = np.arange(29)
    return Part("").add(mat, v, grid_faces(30, 5)).add(mat, rim, np.c_[k, k + 1, 0 * k + 30])


k = len(body.bits)
for a in (FRONT, REAR):
    body.join(
        liner("under", a, 0.349, 0.50, 0.012),
        lathe(
            "alloy", [(0.125, 0.02), (0.125, 0.03), (0.06, 0.03), (0.06, 0.040), (0.001, 0.040)], 32
        ).moved((TRACK - 0.03, a, TYRE)),
        pad("trim", (0.05, 0.07, 0.14), 5).moved((TRACK - 0.01, a + 0.10, TYRE + 0.03)),
    )
body.both(k)
ys = np.linspace(-1.75, 1.75, 40)
xs = skin.cast(*VIEWS["side"](ys, 0 * ys + 0.205))[:, 0] - 0.02
floor = Polygon(np.r_[np.c_[xs, ys], np.c_[-xs, ys][::-1]])
for a in (FRONT, REAR):
    floor = floor.difference(
        shapely.union_all([box(0.50, a - 0.36, 1, a + 0.36), box(-1, a - 0.36, -0.50, a + 0.36)])
    )
lying = lambda mat, shape, z, up=1: (
    slab(mat, shape, 0.01).moved(turn=(-pi / 2, 0, 0)).moved((0, 0, z))
)
body.join(lying("under", floor, 0.195))

# ---------- bonnet and tailgate ----------
hood = Part("hood")
bonnet.onto(hood, "paint", grid=0.024, hem=0.02)
bonnet.grow(-0.02).onto(hood, "under", depth=0.018, hem=0, back=True)
hatch = Part("hatch")
gate.cut(glass_r, gap=0).onto(hatch, "paint", grid=0.024, hem=0.030)
gate.cut(glass_r, gap=0.004).grow(-0.006).onto(hatch, "cream", depth=0.036, hem=0, back=True)
glass_r.grow(-0.0025).onto(hatch, "glass", depth=0.004, hem=0.034, hem_mat="rubber")
glass_r.ring(0.035).onto(hatch, "rubber", depth=0.0035, hem=0)
hatch.join(
    plate(-0.02).moved(turn=(0, 0, pi)).moved((0, on_skin(TAIL, 0, 0.74)[1] + 0.008, 0.740)),
    facing_out(badge(0.036), TAIL, 0, 0.935, -0.004),
    pad("trim", (0.40, 0.035, 0.018), 4).moved((0, on_skin(TAIL, 0, 0.86)[1] - 0.006, 0.855)),
)
lip = (
    pad(
        "roof",
        (0.90, 0.20, 0.030),
        3,
        16,
        lambda v: v + np.c_[0 * v[:, 0], -0.34 * v[:, 0] ** 2, -0.20 * v[:, 0] ** 2],
    )
    .moved(turn=(-0.14, 0, 0))
    .moved((0, 1.495, 1.484))
)
hatch.join(lip, pad("lamp_brake", (0.26, 0.012, 0.011), 4, 8).moved((0, 1.594, 1.467)))
