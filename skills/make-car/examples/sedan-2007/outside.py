"""丰原雅瑞, an invented petrol sedan of about 2007: materials, panels, lamps, doors and wheels."""

from math import pi

import bpy
import numpy as np
import shapely
from carkit import VIEWS, Panel, Part, grid_faces, lathe, material, pad, slab, step, tube
from shape import (
    FLANK,
    FRONT,
    NOSE,
    REAR,
    SILL,
    TAIL,
    TRACK,
    TYRE,
    arch_f,
    arch_r,
    bar,
    belt,
    bonnet,
    boot,
    bumper_f,
    bumper_r,
    corner,
    cowl,
    door_f,
    door_r,
    fender,
    flat_on,
    fog,
    glass_r,
    grille,
    intake,
    lamp_f,
    lamp_r,
    quarter,
    roof,
    screen,
    skin,
    win_f,
    win_r,
)
from shapely.geometry import Polygon, box
from surfaces import surface

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- materials ----------
for args in [
    ("paint", "#b9bcbe", 0.55, 0.34, 1, 1),
    ("chrome", "#d8dadb", 1, 0.12),
    ("alloy", "#b4b7ba", 0.8, 0.32),
    ("glass", "#0d1613", 0, 0.04, 0.34),
    ("clear", "#e8eef0", 0, 0.03, 0.16),
    ("red_glass", "#8e0a10", 0, 0.05, 0.62),
    ("amber", "#d9690c", 0, 0.2),
    ("bowl", "#c9ccce", 1, 0.16),
    ("bezel", "#77797b", 0.9, 0.25),
    ("plate", "#123a93", 0, 0.4),
    ("mirror", "#cfd4d6", 1, 0.03),
    ("silver", "#9ea1a3", 0.6, 0.4),
    ("enamel", "#0c3524", 0, 0.15),
]:
    material(*args)
material("lamp_head", "#f4f2ea", 0, 0.2, glow=(1, 0.93, 0.8))
material("lamp_tail", "#a80f14", 0, 0.3, glow=(1, 0.05, 0.04))
material("lamp_reverse", "#e9ebec", 0, 0.3, glow=(1, 1, 1))
material("lamp_brake", "#c21218", 0, 0.3, glow=(1, 0.05, 0.04))

for args in [
    ("trim", "#17181a", "plastic"),
    ("rubber", "#101112", "plastic"),
    ("under", "#0b0b0c", "plastic"),
    ("white", "#eceded", "gloss"),
    ("red", "#d0161e", "gloss"),
    ("beige", "#c3b08f", "leather"),
    ("dash", "#3b3835", "leather"),
    ("seat", "#b9a582", "cloth"),
    ("seat_mid", "#b09b76", "cloth"),
    ("cloth", "#e8e1d3", "cloth"),
    ("carpet", "#6f6350", "carpet"),
    ("print", "#ffffff", "gloss"),  # shows a drawing in its own colours
    ("lit", "#ffffff", "lit"),  # and this one glows
]:
    surface(*args)

# ---------- the outside ----------
body, INWARDS = Part("body"), (-1, 0, 0)
for p in (fender, quarter, corner):
    p.onto(body, "paint", hem=0.045)
body.both()
for p, m in ((roof, "paint"), (cowl, "trim"), (screen, "glass"), (glass_r, "glass")):
    p.onto(
        body,
        m,
        depth=0 if m == "paint" else 0.004,
        hem={"trim": 0.014, "paint": 0.030}.get(m, 0.054),
        hem_mat="beige" if m == "glass" else m,
    )
for p in (screen, glass_r):
    p.ring(0.030).onto(body, "rubber", depth=0.0035, hem=0)


def twin(p, chart=None):
    s = p.on(chart or p.chart)
    return Panel(
        skin, chart or p.chart, shapely.affinity.scale(s, -1, 1, origin=(0, 0)).union(s)
    )  # both sides, on a map with the middle at 0


valance = flat_on(
    TAIL,
    [(-0.62, SILL), (0.62, SILL)],
    [(0.62, SILL), (0.56, 0.275)],
    [(0.56, 0.275), (-0.56, 0.275)],
    [(-0.56, 0.275), (-0.62, SILL)],
)
bumper_f.cut(bonnet, twin(lamp_f), twin(fog), grille, intake, twin(arch_f, NOSE)).onto(
    body, "paint", hem=0.030
)
bumper_r.cut(boot, twin(lamp_r), twin(arch_r, TAIL), valance).onto(body, "paint", hem=0.030)
valance.onto(body, "trim", depth=0.004)
for chart, a, b, z in (
    (NOSE, 0.52, 1.13, 0.492),
    (TAIL, 0.46, 1.12, 0.520),
):  # the rub strips of the doors go on round the bumpers
    for s in (1, -1):
        Panel(
            skin, chart, shapely.affinity.scale(box(a, z, b, z + 0.044), s, 1, origin=(0, 0))
        ).onto(body, "paint", depth=-0.009, hem=0.010)
for s in (1, -1):
    Panel(
        skin, TAIL, shapely.affinity.scale(box(0.70, 0.335, 0.86, 0.365), s, 1, origin=(0, 0))
    ).onto(body, "lamp_tail", depth=-0.006, hem=0.008)


def on_skin(chart, a, b, sink=0.0):  # a point on the skin, or a little under it
    p = skin.cast(*chart.back(np.array([a]), np.array([b])))
    return (p - sink * skin.normal(p))[0]


def line(view, *pts, lift=0.002):  # a line that follows the skin
    t = np.linspace(0, len(pts) - 1, 60)
    q = np.array([np.interp(t, range(len(pts)), c) for c in zip(*pts)])
    p = skin.cast(*VIEWS[view](*q))
    return p + lift * skin.normal(p)


strip = lambda *corners: Panel(
    skin,
    FLANK,
    Polygon(
        FLANK.there(
            skin.draw(*[("side", [a, b]) for a, b in zip(corners, corners[1:] + corners[:1])])
        )
    ).buffer(0),
)


# lamps
def round_lamp(part, mat, c, r, deep, way=-1, yaw=0.0):  # a bulb in a bright bowl
    bowl = [
        (r, 0),
        (r * 0.96, -deep * 0.25),
        (r * 0.75, -deep * 0.62),
        (r * 0.45, -deep * 0.88),
        (0.012, -deep),
    ]
    part.join(
        lathe("bowl", bowl[:3], 28, "Y").moved(turn=(0, 0, yaw if way < 0 else pi - yaw)).moved(c),
        lathe(mat, bowl[2:] + [(0.012, -deep * 0.5), (0.001, -deep * 0.42)], 28, "Y")
        .moved(turn=(0, 0, yaw if way < 0 else pi - yaw))
        .moved(c),
        lathe("chrome", [(r * 1.07, 0.003), (r, 0)], 28, "Y")
        .moved(turn=(0, 0, yaw if way < 0 else pi - yaw))
        .moved(c),
    )


lamps = Part("")
lamp_f.onto(lamps, "clear", depth=0.001, hem=0.006, hem_mat="rubber")
lamp_f.onto(lamps, "bezel", depth=0.050, hem=-0.045, rim=0.0001)
lamp_f.ring(0.006).onto(lamps, "rubber", depth=0.003, hem=0)
for t, z, r in ((0.575, 0.692, 0.050), (0.725, 0.706, 0.054)):
    round_lamp(lamps, "lamp_head", on_skin(NOSE, t, z, 0.022), r, 0.055)
round_lamp(lamps, "amber", on_skin(NOSE, 0.875, 0.733, 0.020), 0.030, 0.03, yaw=0.6)
fog.onto(lamps, "trim", depth=0.030, hem=0.03)
round_lamp(lamps, "lamp_head", on_skin(NOSE, 0.635, 0.305, 0.008), 0.036, 0.03)
lathe("clear", [(0.036, 0), (0.02, 0.006), (0.001, 0.008)], 20, "Y", p := Part(""))
lamps.join(p.moved(on_skin(NOSE, 0.635, 0.305, 0.006)))
upper, below = (
    Panel(skin, TAIL, lamp_r.shape.intersection(box(0, 0.765, 2, 2))),
    Panel(skin, TAIL, lamp_r.shape.intersection(box(0, 0, 2, 0.762))),
)
upper.onto(lamps, "red_glass", depth=0.001, hem=0.03, hem_mat="lamp_tail")
upper.onto(
    lamps, "lamp_tail", grid=0.012, depth=lambda p: 0.026 + 0.004 * np.sin(p[:, 2] * 420), hem=0
)
below.onto(lamps, "clear", depth=0.001, hem=0.03, hem_mat="bowl")
below.onto(lamps, "bowl", depth=0.03, hem=0)
round_lamp(lamps, "lamp_brake", on_skin(TAIL, 0.80, 0.862, 0.008), 0.050, 0.016, 1, 0.62)
round_lamp(lamps, "lamp_reverse", on_skin(TAIL, 0.72, 0.718, 0.010), 0.030, 0.02, 1, 0.5)
round_lamp(lamps, "amber", on_skin(TAIL, 0.94, 0.722, 0.010), 0.030, 0.02, 1, 0.8)
body.join(lamps.both())

# grille, intake, plates, trim
grille.onto(body, "trim", depth=0.035, hem=0.03)
grille.ring(0.009).onto(body, "chrome", depth=-0.002, hem=0.012)
intake.onto(body, "trim", depth=0.045, hem=0.04)


def slat(shape, z, r, mat, sink):
    a, _, b, _ = shape.intersection(box(-9, z - 0.002, 9, z + 0.002)).bounds
    t = np.linspace(a, b, 50)
    p = skin.cast(*NOSE.back(t, 0 * t + z))
    body.join(tube(mat, p - sink * skin.normal(p), r, 8))


for z in (0.640, 0.661, 0.682):
    slat(grille.shape, z, 0.0055, "chrome", 0.006)
for z in (0.270, 0.298, 0.326):
    slat(intake.shape, z, 0.006, "under", 0.012)


def plate(part, y, z, way, lean=0):
    r = box(-0.22, -0.07, 0.22, 0.07).buffer(-0.012).buffer(0.012)
    p = slab("plate", r, 0.004).join(
        slab("white", r.buffer(-0.006).difference(r.buffer(-0.009)), 0.001).moved((0, -0.0008, 0)),
        slab("trim", r.buffer(0.008), 0.02).moved((0, 0.002, 0)),
    )
    for x in (-0.14, 0.14):
        p.join(
            lathe("chrome", [(0.006, 0), (0.004, 0.003), (0.0005, 0.004)], 10, "Y").moved(
                (x, 0, 0.053)
            )
        )
    part.join(p.moved(turn=(lean, 0, 0 if way < 0 else pi)).moved((0, y, z)))


plate(body, -2.172, 0.478, -1, 0.06)
body.join(
    tube("chrome", [(-0.52, 2.15, 0.215), (-0.52, 2.285, 0.205)], 0.024, 16),
    tube("trim", [(0, 1.13, 1.42), (0, 1.28, 1.56)], 0.003, 6),
    pad("trim", (0.04, 0.07, 0.02)).moved((0, 1.12, 1.426)),
)
for x, y0 in ((0.60, -0.86), (-0.02, -0.90)):
    body.join(
        tube(
            "trim",
            skin.cast(*VIEWS["top"](np.linspace(x, x - 0.56, 20), np.linspace(y0, y0 + 0.035, 20)))
            + [0, 0, 0.012],
            0.006,
            6,
        ),
        tube(
            "trim",
            skin.cast(
                *VIEWS["top"](np.linspace(x, x - 0.22, 8), np.linspace(y0 - 0.03, y0 + 0.02, 8))
            )
            + [0, 0, 0.020],
            0.007,
            6,
        ),
    )
k = len(body.bits)
body.join(
    pad("amber", (0.012, 0.055, 0.022), 4, 8).moved(
        on_skin(
            FLANK, *FLANK.there(skin.cast(*VIEWS["side"](np.array([-0.80]), np.array([0.735]))))[0]
        )
    )
).both(k)

# doors
door_fl, door_rl = Part("door_fl"), Part("door_rl")
post = strip((0.325, 0.985), (0.465, 0.985), (0.450, 1.330), (0.310, 1.330))
for part, door, win, h, name in (
    (door_fl, door_f, win_f, (0.265, 0.872), "f"),
    (door_rl, door_r, win_r, (1.225, 0.905), "r"),
):
    door.cut(win, gap=0).onto(part, "paint", hem=0.05, hem_way=INWARDS)
    door.cut(win, gap=0.004).onto(part, "beige", depth=0.055, hem=0, back=True)
    win.grow(-0.0025).onto(part, "glass", depth=0.007, hem=0.052, hem_mat="rubber", hem_way=INWARDS)
    win.ring(0.011).onto(part, "rubber", depth=0.004, hem=0.004)
    post.keep(door, 0.004).cut(win, gap=-0.002).onto(part, "trim", depth=-0.0008, hem=0)
    a, b = (-0.668, 0.400) if name == "f" else (0.408, 1.372)
    part.join(tube("chrome", line("side", (a, belt(a) - 0.010), (b, belt(b) - 0.010)), 0.0055, 8))
    strip((-1.1, 0.492), (1.3, 0.505), (1.3, 0.552), (-1.1, 0.539)).keep(door, 0.010).onto(
        part, "paint", depth=-0.009, hem=0.010
    )
    p = skin.cast(*VIEWS["side"](*np.array([h]).T))[0]
    part.join(
        pad("trim", (0.012, 0.17, 0.052), 3).moved(p - [0.003, 0, 0]),
        pad("paint", (0.020, 0.205, 0.026), 4).moved(p + [0.026, 0, 0.004]),
        pad("paint", (0.034, 0.022, 0.024), 4).moved(p + [0.010, 0.088, 0.004]),
        pad("paint", (0.034, 0.022, 0.024), 4).moved(p + [0.010, -0.088, 0.004]),
    )
bar.keep(win_r).onto(door_rl, "trim", depth=0.002, hem=0.01)
door_fl.join(
    pad(
        "paint",
        (0.190, 0.100, 0.135),
        3.4,
        12,
        lambda v: (
            v + np.c_[0 * v[:, 0], 0.25 * np.abs(v[:, 0] + 0.05) * (v[:, 0] > -0.05), 0 * v[:, 0]]
        ),
    ).moved((0.905, -0.560, 1.035)),
    pad("trim", (0.10, 0.05, 0.05), 4).moved((0.835, -0.565, 0.985)),
    slab("mirror", box(-0.080, -0.052, 0.080, 0.052).buffer(-0.03).buffer(0.03), 0.004)
    .moved(turn=(0, 0, pi - 0.0))
    .moved((0.905, -0.503, 1.035)),
)


# wheels and what stands still behind them
def wheel():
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
                (0.196, 0.080),
                (0.207, 0.092),
                (0.235, 0.0970),
                (0.262, 0.0975),
                (0.288, 0.0945),
                (0.301, 0.086),
                (TYRE, 0.072),
                *groove(0.045),
                *groove(0.016),
            ]
        ),
        56,
        part=w,
    )
    lathe(
        "alloy",
        [
            (0.200, 0.083),
            (0.2045, 0.0875),
            (0.201, 0.0905),
            (0.194, 0.086),
            (0.190, 0.072),
            (0.176, 0.058),
            (0.172, -0.05),
            (0.196, -0.082),
        ],
        56,
        part=w,
    )
    disc = Polygon(
        [(0.187 * np.cos(a), 0.187 * np.sin(a)) for a in np.linspace(0, 2 * pi, 97)[:-1]]
    )
    N = 10
    holes = []
    for i in range(N):
        a = 2 * pi * (i + 0.5) / N
        h = lambda r: pi / N - 0.0155 / r * (1 + 0.25 * (r > 0.15))
        rs = np.linspace(0.082, 0.171, 6)
        q = (
            [(r * np.cos(a - h(r)), r * np.sin(a - h(r))) for r in rs]
            + [
                (0.171 * np.cos(a + t), 0.171 * np.sin(a + t))
                for t in np.linspace(-h(0.171), h(0.171), 6)[1:-1]
            ]
            + [(r * np.cos(a + h(r)), r * np.sin(a + h(r))) for r in rs[::-1]]
        )
        holes.append(Polygon(q).buffer(-0.009).buffer(0.009))
    face = slab("alloy", disc.difference(shapely.union_all(holes)).segmentize(0.012), 0.028, 0.014)
    m, v, f, *_ = face.bits[0]
    r = np.hypot(v[:, 0], v[:, 2])
    bulge = lambda r, g: (
        0.010 * np.cos(r / 0.19 * pi / 2)
        - 0.016 * step(0.03, 0.10, r)
        + 0.016 * step(0.12, 0.19, r)
        + 0.005 * np.abs(np.cos(g)) ** 3 * step(0.07, 0.09, r) * (1 - step(0.165, 0.18, r))
    )
    for k, (m, v, f, n, *_) in enumerate(face.bits):
        r = np.hypot(v[:, 0], v[:, 2])
        v = v - np.c_[0 * r, bulge(r, np.arctan2(v[:, 2], v[:, 0]) * N / 2), 0 * r]
        face.bits[k] = (m, v, f, n)
    top = Part("")
    for m, v, f, n, *_ in face.bits:
        top.add(m, v, f, None if n[0, 1] < -0.9 else n)
    w.join(top.moved(turn=(0, 0, pi / 2)).moved((0.068, 0, 0)))
    lathe("chrome", [(0.029, 0.070), (0.029, 0.080), (0.024, 0.084), (0.001, 0.086)], 28, part=w)
    for i in range(5):
        a = 2 * pi * i / 5
        w.join(
            lathe(
                "trim", [(0.010, 0.060), (0.010, 0.070), (0.006, 0.072), (0.0005, 0.072)], 8
            ).moved((0, 0.050 * np.cos(a), 0.050 * np.sin(a)))
        )
    return w


def liner(mat, axle, r, x0, grow=0.0):  # the half drum over a wheel, and its inner wall
    a = np.linspace(-0.30, pi + 0.30, 30)
    g, h = np.meshgrid(a, np.linspace(x0, 0.845 - grow, 5), indexing="ij")
    f = grid_faces(30, 5)
    v = np.stack([h, axle + r * np.cos(g), TYRE + r * np.sin(g)], -1).reshape(-1, 3)
    rim = np.r_[v[::5], [[x0, axle, TYRE]]]
    k = np.arange(29)
    return Part("").add(mat, v, f).add(mat, rim, np.c_[k, k + 1, 0 * k + 30])


k = len(body.bits)
for a in (FRONT, REAR):
    body.join(
        liner("under", a, 0.350, 0.50, -0.012),
        lathe(
            "alloy", [(0.125, 0.02), (0.125, 0.03), (0.06, 0.03), (0.06, 0.045), (0.001, 0.045)], 32
        ).moved((TRACK - 0.02, a, TYRE)),
        pad("trim", (0.05, 0.07, 0.14), 5).moved((TRACK, a + 0.10, TYRE + 0.03)),
    )
body.both(k)
ys = np.linspace(-1.95, 2.15, 40)
xs = skin.cast(*VIEWS["side"](ys, 0 * ys + 0.215))[:, 0] - 0.02
floor = Polygon(np.r_[np.c_[xs, ys], np.c_[-xs, ys][::-1]])
for a in (FRONT, REAR):
    floor = floor.difference(
        shapely.union_all([box(0.50, a - 0.36, 1, a + 0.36), box(-1, a - 0.36, -0.50, a + 0.36)])
    )
body.join(slab("under", floor, 0.01).moved(turn=(-pi / 2, 0, 0)).moved((0, 0, 0.205)))


def badge(d):  # the sign of the made-up brand: an ear of grain on green, no letters
    b = lathe("enamel", [(d * 0.46, 0), (d * 0.30, 0.001), (0.0005, 0.0015)], 40, "Y").join(
        lathe(
            "chrome",
            [(d * 0.50, -0.012), (d * 0.50, 0.001), (d * 0.48, 0.0025), (d * 0.455, 0.0005)],
            40,
            "Y",
        ),
        tube("chrome", [(0, -0.001, -d * 0.38), (0, -0.001, d * 0.1)], d * 0.018, 8),
    )
    for x, z, a in [(0, 0.24, 0)] + [
        (s * 0.105, z, s * 0.55) for s in (1, -1) for z in (0.10, -0.06, -0.22)
    ]:
        b.join(
            pad("chrome", (d * 0.115, 0.005, d * 0.25), 2, 8)
            .moved(turn=(0, a, 0))
            .moved((d * x, -0.0015, d * z))
        )
    return b


def badge_on(part, view, z, d):
    p = skin.cast(*VIEWS[view](np.array([0.0]), np.array([z])))
    n = skin.normal(p)[0]
    part.join(
        badge(d)
        .moved(turn=(-np.arctan2(n[2], abs(n[1])), 0, 0 if n[1] < 0 else pi))
        .moved(p[0] + 0.001 * n)
    )
