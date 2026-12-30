"""六菱驰野, an invented petrol SUV of about 2014: materials, panels, lamps, doors and wheels."""

from math import pi

import bpy
import numpy as np
import shapely
from carkit import VIEWS, Panel, Part, grid_faces, lathe, material, pad, slab, step, tube
from shape import (
    CLAD,
    FLANK,
    FRONT,
    NOSE,
    REAR,
    TAIL,
    TRACK,
    TYRE,
    band,
    belt,
    bonnet,
    bumper_f,
    bumper_r,
    corner,
    cowl,
    discs,
    door_f,
    door_r,
    fender,
    flares,
    fog,
    grille,
    hatch_line,
    intake,
    lamp_f,
    lamp_in,
    lamp_out,
    quarter,
    roof,
    screen,
    sill,
    skid_f,
    skid_r,
    skin,
    sunroof,
    twin,
    win_f,
    win_q,
    win_r,
)
from shapely.geometry import Polygon, box
from surfaces import surface

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- materials ----------
for args in [
    ("paint", "#eceeee", 0, 0.28, 1, 1),
    ("chrome", "#d8dadb", 1, 0.12),
    ("satin", "#b9bcbe", 0.9, 0.3),
    ("iron", "#5d5f61", 0.8, 0.5),
    ("alloy", "#c2c5c8", 0.8, 0.28),
    ("glass", "#0d1613", 0, 0.04, 0.34),
    ("dark_glass", "#07090a", 0, 0.05, 0.62),
    ("clear", "#e8eef0", 0, 0.03, 0.16),
    ("red_glass", "#8e0a10", 0, 0.05, 0.62),
    ("bowl", "#c9ccce", 1, 0.16),
    ("bezel", "#2b2c2e", 0.6, 0.3),
    ("mirror", "#cfd4d6", 1, 0.03),
    ("silver", "#a9acae", 0.7, 0.38),
]:
    material(*args)
for args in [
    ("trim", "#17181a", "plastic"),
    ("clad", "#222325", "plastic"),
    ("rubber", "#101112", "plastic"),
    ("under", "#0b0b0c", "plastic"),
    ("amber", "#d9690c", "gloss"),
    ("plate", "#123a93", "gloss"),
    ("white", "#eceded", "gloss"),
    ("red", "#b3141a", "gloss"),
    ("dash", "#37373a", "leather"),
    ("lining", "#6d6b6a", "plastic"),
    ("seat", "#3d3b3d", "leather"),
    ("seat_mid", "#8a847c", "cloth"),
    ("cloth", "#cfccc6", "cloth"),
    ("carpet", "#454344", "carpet"),
    ("gloss", "#0c0d0e", "gloss"),
    ("print", "#ffffff", "gloss"),  # shows a drawing in its own colours
    ("lit", "#ffffff", "lit"),  # and this one glows
]:
    surface(*args)
material("lamp_head", "#f4f2ea", 0, 0.2, glow=(1, 0.96, 0.9))
material("lamp_tail", "#a80f14", 0, 0.3, glow=(1, 0.05, 0.04))
material("lamp_reverse", "#e9ebec", 0, 0.3, glow=(1, 1, 1))
material("lamp_brake", "#c21218", 0, 0.3, glow=(1, 0.05, 0.04))

# ---------- the outside ----------
body, INWARDS = Part("body"), (-1, 0, 0)
for p in (fender, quarter, corner):
    p.onto(body, "paint", hem=0.042)
for p in (*flares, sill):
    p.onto(body, "clad", depth=-0.007, hem=0.05)
win_q.grow(-0.0025).onto(body, "dark_glass", depth=0.006, hem=0.05, hem_mat="rubber")
win_q.ring(0.011).onto(body, "rubber", depth=0.004, hem=0.004)
win_q.ring(0.010, 0.02).onto(body, "lining", depth=0.053, hem=0, back=True)
body.both()
roof.cut(sunroof, gap=0.004).onto(body, "paint", hem=0.026, hem_mat="trim")
sunroof.onto(body, "gloss", depth=0.003, hem=0.03)
cowl.onto(body, "trim", depth=0.004, hem=0.014)
screen.onto(body, "glass", depth=0.004, hem=0.046, hem_mat="dash")
screen.ring(0.030).onto(body, "rubber", depth=0.0035, hem=0)
screen.ring(0.034, 0.034).onto(body, "lining", depth=0.047, hem=0, back=True)
roof.ring(0.03, 0.022).onto(body, "lining", depth=0.052, hem=0, back=True)
front = bumper_f.cut(bonnet, twin(lamp_f), *[twin(d, NOSE) for d in discs[:1]])
rear = bumper_r.cut(hatch_line, twin(lamp_out), twin(discs[1], TAIL))
band(front, CLAD + 0.035, 2).cut(grille, intake, twin(fog)).onto(body, "paint", hem=0.030)
band(front, 0, CLAD + 0.045).cut(intake, twin(fog), skid_f).onto(
    body, "clad", depth=0.003, hem=0.030
)
skid_f.onto(body, "satin", depth=-0.006, hem=0.02)
band(rear, CLAD + 0.085, 2).onto(body, "paint", hem=0.030)
band(rear, 0, CLAD + 0.095).cut(skid_r).onto(body, "clad", depth=0.003, hem=0.030)
skid_r.onto(body, "satin", depth=-0.006, hem=0.02)


def on_skin(chart, a, b, sink=0.0):
    p = skin.cast(*chart.back(np.array([a]), np.array([b])))
    return (p - sink * skin.normal(p))[0]  # a point on the skin, or a little under it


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
    turn = (0, 0, yaw if way < 0 else pi - yaw)
    for m, pr in (
        ("bowl", bowl[:3]),
        (mat, bowl[2:] + [(0.012, -deep * 0.5), (0.001, -deep * 0.42)]),
        ("chrome", [(r * 1.07, 0.003), (r, 0)]),
    ):
        part.join(lathe(m, pr, 28, "Y").moved(turn=turn).moved(c))


lamps, tailgate_lamps = Part(""), Part("")
lamp_f.onto(lamps, "clear", depth=0.001, hem=0.006, hem_mat="rubber")
lamp_f.onto(lamps, "bezel", depth=0.055, hem=-0.050, rim=0.0001)
lamp_f.ring(0.006).onto(lamps, "rubber", depth=0.003, hem=0)
round_lamp(lamps, "lamp_head", on_skin(NOSE, 0.735, 0.868, 0.024), 0.047, 0.05, yaw=0.35)
lathe(
    "clear", [(0.034, 0.0), (0.028, 0.016), (0.015, 0.024), (0.001, 0.027)], 24, "Y", p := Part("")
)
lamps.join(p.moved(turn=(0, 0, 0.35)).moved(on_skin(NOSE, 0.735, 0.868, 0.034)))
round_lamp(lamps, "lamp_head", on_skin(NOSE, 0.555, 0.835, 0.022), 0.038, 0.045, yaw=0.15)
round_lamp(lamps, "amber", on_skin(NOSE, 0.90, 0.892, 0.020), 0.028, 0.03, yaw=0.7)
q = np.linspace(0, 1, 40)
p = skin.cast(
    *NOSE.back(0.60 + 0.42 * q, np.interp(q, [0, 0.30, 0.65, 1], [0.914, 0.932, 0.938, 0.924]))
)
lamps.join(tube("lamp_head", p - 0.016 * skin.normal(p), 0.0055, 8))  # the row of small lights
fog.onto(lamps, "trim", depth=0.026, hem=0.03)
round_lamp(lamps, "lamp_head", on_skin(NOSE, 0.665, 0.508, 0.008), 0.040, 0.03, yaw=0.3)
lathe("clear", [(0.040, 0), (0.022, 0.006), (0.001, 0.008)], 20, "Y", p := Part(""))
lamps.join(p.moved(turn=(0, 0, 0.3)).moved(on_skin(NOSE, 0.665, 0.508, 0.006)))
for piece, part in ((lamp_out, lamps), (lamp_in, tailgate_lamps)):
    piece.onto(part, "red_glass", depth=0.001, hem=0.03, hem_mat="lamp_tail")
    piece.onto(
        part, "lamp_tail", grid=0.018, depth=lambda p: 0.028 + 0.004 * np.sin(p[:, 2] * 420), hem=0
    )
round_lamp(lamps, "lamp_brake", on_skin(TAIL, 0.735, 0.985, 0.008), 0.046, 0.016, 1, 0.75)
round_lamp(lamps, "amber", on_skin(TAIL, 0.735, 0.895, 0.008), 0.022, 0.016, 1, 0.75)
round_lamp(tailgate_lamps, "lamp_reverse", on_skin(TAIL, 0.50, 0.985, 0.006), 0.034, 0.018, 1, 0.45)
for z in (0.452,):
    Panel(skin, TAIL, box(0.60, z - 0.016, 0.82, z + 0.016)).onto(
        lamps, "lamp_tail", depth=-0.008, hem=0.008
    )
body.join(lamps.both())


def badge(r):  # ours: six strips that make a sun over the horizon
    b = lathe("chrome", [(r, 0.0), (r, 0.006), (r * 0.92, 0.008), (r * 0.88, 0.003)], 40, "Y").join(
        slab("trim", shapely.Point(0, 0).buffer(r * 0.9), 0.004).moved((0, -0.002, 0))
    )
    sun = shapely.Point(0, 0).buffer(r * 0.70)
    for k in range(6):
        z = r * (0.62 - 0.235 * k)
        b.join(
            slab(
                "chrome",
                sun.intersection(
                    box(-1, z - r * (0.095 - 0.010 * k), 1, z + r * (0.095 - 0.010 * k))
                ),
                0.003,
            ).moved((0, -0.005, 0))
        )
    return b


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


# grille, intake, roof
grille.onto(body, "gloss", depth=0.026, hem=0.03)
sweep_ = Panel(skin, NOSE, grille.ring(0.013).shape.difference(box(-9, 0.790, 9, 2)))
sweep_.onto(body, "chrome", depth=-0.002, hem=0.014)
intake.onto(body, "trim", depth=0.028, hem=0.04)


def slat(shape, z, r, mat, sink):
    a, _, b, _ = shape.intersection(box(-9, z - 0.002, 9, z + 0.002)).bounds
    t = np.linspace(a + 0.012, b - 0.012, 24)
    p = skin.cast(*NOSE.back(t, 0 * t + z))
    body.join(tube(mat, p - sink * skin.normal(p), r, 8))


for z in np.arange(0.710, 0.84, 0.0165):
    slat(grille.shape, z, 0.0028, "trim", 0.012)
for t in np.arange(-0.38, 0.39, 0.0165):  # upright wires of the mesh
    _, a, _, b = grille.shape.intersection(box(t - 0.001, 0, t + 0.001, 2)).bounds
    q = np.linspace(a, b, 4)
    p = skin.cast(*NOSE.back(0 * q + t, q))
    body.join(tube("trim", p - 0.014 * skin.normal(p), 0.0024, 5))
for z in (0.402, 0.432, 0.462, 0.490):
    slat(intake.shape, z, 0.006, "under", 0.012)
body.join(badge(0.052).moved((0, -2.212, 0.768)))
plate(body, -2.226, 0.592, -1, 0.05)
rail = np.c_[np.full(40, 0.578), np.linspace(-0.12, 1.80, 40)]
top = skin.cast(*VIEWS["top"](*rail.T))
q = np.linspace(0, 1, 40)
lift = 0.040 * step(0, 0.06, q) * (1 - step(0.94, 1, q))
k = len(body.bits)
body.join(tube("satin", top + np.c_[0 * q, 0 * q, lift + 0.004], 0.0125, 10))
for i in (1, 20, 38):
    body.join(pad("satin", (0.030, 0.11, 0.05), 4, 8).moved(top[i] + [0, 0, 0.012]))
body.both(k)
fin = lambda v: (
    v * [1, 1, 1] * np.c_[1 - 0.5 * step(0, 0.04, v[:, 2]), 1 + 0 * v[:, 0], 1 + 0 * v[:, 0]]
    + np.c_[0 * v[:, 0], 0.06 * step(-0.03, 0.035, v[:, 2]) * (v[:, 1] < 0), 0 * v[:, 0]]
)
body.join(pad("paint", (0.055, 0.17, 0.085), 2.6, 12, fin).moved((0, 1.74, 1.640)))
for x, y0 in ((0.64, -0.975), (-0.02, -1.015)):  # wipers
    a = skin.cast(*VIEWS["top"](np.linspace(x, x - 0.60, 20), np.linspace(y0, y0 + 0.035, 20)))
    b = skin.cast(*VIEWS["top"](np.linspace(x, x - 0.24, 8), np.linspace(y0 - 0.03, y0 + 0.02, 8)))
    body.join(tube("trim", a + [0, 0, 0.012], 0.006, 6), tube("trim", b + [0, 0, 0.020], 0.007, 6))
for s in (1, -1):
    body.join(
        tube("chrome", [(s * 0.56, 2.12, 0.275), (s * 0.56, 2.315, 0.268)], [0.036, 0.036], 18),
        tube("under", [(s * 0.56, 2.312, 0.268), (s * 0.56, 2.316, 0.268)], [0.031, 0.031], 18),
    )

# doors
door_fl, door_rl = Part("door_fl"), Part("door_rl")
post = strip((0.175, 1.10), (0.375, 1.10), (0.360, 1.515), (0.160, 1.515))
hollow = strip((-1.2, CLAD - 0.01), (1.3, CLAD - 0.01), (1.3, CLAD + 0.060), (-1.2, CLAD + 0.060))
for part, door, win, h, name in (
    (door_fl, door_f, win_f, (0.105, 0.975), "f"),
    (door_rl, door_r, win_r, (1.075, 1.005), "r"),
):
    door.cut(win, hollow, gap=0).onto(part, "paint", hem=0.05, hem_way=INWARDS)
    hollow.keep(door).onto(part, "clad", depth=-0.006, hem=0.05, hem_way=INWARDS)
    door.cut(win, gap=0.004).onto(part, "lining", depth=0.055, hem=0, back=True)
    win.grow(-0.0025).onto(
        part,
        "glass" if name == "f" else "dark_glass",
        depth=0.007,
        hem=0.046,
        hem_mat="rubber",
        hem_way=INWARDS,
    )
    win.ring(0.011).onto(part, "rubber", depth=0.004, hem=0.004)
    win.ring(0.010, 0.02).onto(part, "lining", depth=0.056, hem=0, back=True)
    post.keep(door, 0.004).cut(win, gap=-0.002).onto(part, "gloss", depth=-0.0008, hem=0)
    a, b = (-0.780, 0.245) if name == "f" else (0.262, 1.228)
    part.join(
        tube(
            "chrome",
            line("side", (a, belt(a) - 0.015), (b, belt(b) - 0.015), lift=0.004),
            0.0065,
            8,
        )
    )
    p = skin.cast(*VIEWS["side"](*np.array([h]).T))[0]
    part.join(
        pad("trim", (0.012, 0.17, 0.052), 3).moved(p - [0.003, 0, 0]),
        pad("paint", (0.020, 0.215, 0.028), 4).moved(p + [0.028, 0, 0.004]),
        pad("chrome", (0.006, 0.19, 0.010), 4, 6).moved(p + [0.037, 0, 0.004]),
        *[
            pad("paint", (0.036, 0.022, 0.026), 4).moved(p + [0.012, y, 0.004])
            for y in (0.092, -0.092)
        ],
    )
q = line(
    "side",
    (1.25, belt(1.25) - 0.013),
    (1.31, belt(1.31) - 0.012),
    (1.50, 1.172),
    (1.66, 1.236),
    lift=0.004,
)
body.join(tube("chrome", q, 0.006, 8)).both(len(body.bits) - 1)
door_fl.join(
    pad(
        "paint",
        (0.185, 0.110, 0.135),
        3.2,
        12,
        lambda v: (
            v + np.c_[0 * v[:, 0], 0.25 * np.abs(v[:, 0] + 0.05) * (v[:, 0] > -0.05), 0 * v[:, 0]]
        ),
    ).moved((0.960, -0.640, 1.165)),
    pad("clad", (0.180, 0.106, 0.05), 4).moved((0.958, -0.640, 1.115)),
    pad("trim", (0.13, 0.055, 0.055), 4).moved((0.875, -0.645, 1.108)),
    pad("amber", (0.10, 0.012, 0.012), 4, 8).moved((0.985, -0.692, 1.165)),
    slab("mirror", box(-0.084, -0.058, 0.084, 0.058).buffer(-0.03).buffer(0.03), 0.004)
    .moved(turn=(0, 0, pi))
    .moved((0.965, -0.5755, 1.168)),
)


# wheels and what stands still behind them
def wheel():
    w = Part("")
    s = lambda pts: pts + [(r, -x) for r, x in pts[::-1]]
    T, R = TYRE, 0.2320
    groove = lambda x: [
        (T, x + 0.006),
        (T - 0.008, x + 0.005),
        (T - 0.008, x - 0.005),
        (T, x - 0.006),
    ]
    lathe(
        "rubber",
        s(
            [
                (R - 0.004, 0.092),
                (R + 0.008, 0.103),
                (0.268, 0.1115),
                (0.296, 0.1125),
                (0.328, 0.108),
                (0.343, 0.098),
                (T, 0.084),
                *groove(0.052),
                *groove(0.018),
            ]
        ),
        56,
        part=w,
    )
    lathe(
        "alloy",
        [
            (R, 0.095),
            (R + 0.005, 0.0995),
            (R + 0.001, 0.1025),
            (R - 0.007, 0.098),
            (R - 0.011, 0.084),
        ],
        48,
        part=w,
    )
    lathe(
        "trim", [(R - 0.011, 0.084), (R - 0.025, 0.066), (R - 0.03, -0.06), (R, -0.094)], 56, part=w
    )
    disc = Polygon(
        [(0.2215 * np.cos(a), 0.2215 * np.sin(a)) for a in np.linspace(0, 2 * pi, 97)[:-1]]
    )
    holes = []
    fork = 0.215  # five spokes, each split in two
    ray = lambda a, r: (r * np.cos(a), r * np.sin(a))
    for i in range(5):
        a = 2 * pi * i / 5 + pi / 2
        w0, w1 = (
            lambda r: fork * (0.42 + 0.58 * (r - 0.06) / 0.14) + 0.0105 / r,
            lambda r: fork * (0.42 + 0.58 * (r - 0.06) / 0.14) - 0.0105 / r,
        )
        rs = np.linspace(0.072, 0.206, 7)
        g = 2 * pi / 5
        holes.append(
            Polygon(
                [ray(a + w0(r), r) for r in rs]
                + [ray(t, 0.206) for t in np.linspace(a + w0(0.206), a + g - w0(0.206), 8)[1:-1]]
                + [ray(a + g - w0(r), r) for r in rs[::-1]]
            )
            .buffer(-0.010)
            .buffer(0.010)
        )
        rs = np.linspace(0.095, 0.206, 6)
        holes.append(
            Polygon([ray(a - w1(r), r) for r in rs] + [ray(a + w1(r), r) for r in rs[::-1]])
            .buffer(-0.005)
            .buffer(0.005)
        )
    face = slab("alloy", disc.difference(shapely.union_all(holes)).segmentize(0.012), 0.030, 0.014)
    top = Part("")
    for m, v, f, n, *_ in face.bits:
        r = np.hypot(v[:, 0], v[:, 2])
        v = (
            v
            - np.c_[
                0 * r,
                0.012 * np.cos(r / 0.222 * pi / 2)
                - 0.018 * step(0.03, 0.10, r)
                + 0.018 * step(0.12, 0.215, r),
                0 * r,
            ]
        )
        hollow_ = n[0, 1] > -0.9
        top.add("trim" if hollow_ else m, v, f, n if hollow_ else None)
    w.join(top.moved(turn=(0, 0, pi / 2)).moved((0.080, 0, 0)))
    lathe("trim", [(0.030, 0.082), (0.030, 0.092), (0.025, 0.096), (0.001, 0.098)], 28, part=w)
    for i in range(5):
        a = 2 * pi * (i + 0.5) / 5
        w.join(
            lathe(
                "trim", [(0.010, 0.070), (0.010, 0.082), (0.006, 0.084), (0.0005, 0.084)], 8
            ).moved((0, 0.056 * np.cos(a), 0.056 * np.sin(a)))
        )
    return w


def liner(mat, axle, r, x0, grow=0.0):  # the half drum over a wheel, and its inner wall
    a = np.linspace(-0.30, pi + 0.30, 30)
    g, h = np.meshgrid(a, np.linspace(x0, 0.872 - grow, 5), indexing="ij")
    f = grid_faces(30, 5)
    v = np.stack([h, axle + r * np.cos(g), TYRE + r * np.sin(g)], -1).reshape(-1, 3)
    rim = np.r_[v[::5], [[x0, axle, TYRE]]]
    k = np.arange(29)
    return Part("").add(mat, v, f).add(mat, rim, np.c_[k, k + 1, 0 * k + 30])


k = len(body.bits)
for a in (FRONT, REAR):
    body.join(
        liner("under", a, 0.387, 0.52, -0.004),
        lathe(
            "iron", [(0.150, 0.0), (0.150, 0.012), (0.08, 0.012), (0.08, 0.03), (0.001, 0.03)], 32
        ).moved((TRACK, a, TYRE)),
        pad("trim", (0.05, 0.08, 0.16), 5).moved((TRACK - 0.005, a + 0.115, TYRE + 0.035)),
    )
body.both(k)
ys = np.linspace(-2.0, 2.15, 40)
xs = skin.cast(*VIEWS["side"](ys, 0 * ys + 0.26))[:, 0] - 0.02
floor = Polygon(np.r_[np.c_[xs, ys], np.c_[-xs, ys][::-1]])
for a in (FRONT, REAR):
    floor = floor.difference(
        shapely.union_all([box(0.52, a - 0.40, 1, a + 0.40), box(-1, a - 0.40, -0.52, a + 0.40)])
    )
body.join(slab("under", floor, 0.01).moved(turn=(-pi / 2, 0, 0)).moved((0, 0, 0.245)))
