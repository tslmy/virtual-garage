"""南风 E520, an invented electric sedan of about 2021: materials, panels, lamps, doors and wheels."""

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
from shape import (
    BONNET,
    FRONT,
    NOSE,
    REAR,
    TAIL,
    TRACK,
    TYRE,
    arch_f,
    arch_r,
    belt,
    bonnet,
    boot,
    bump,
    bumper_f,
    bumper_r,
    charge,
    corner,
    cowl,
    door_f,
    door_r,
    fender,
    glass_r,
    intake,
    lamp_boot,
    lamp_f,
    lamp_r,
    light_bar,
    other,
    post,
    quarter,
    roof,
    screen,
    sill,
    skin,
    slot_f,
    strip,
    sunroof,
    twin,
    valance,
    win_f,
    win_r,
)
from shapely.geometry import Polygon, box

bpy.ops.wm.read_factory_settings(use_empty=True)

DOWN, INWARDS, UP = (0, 0, -1), (-1, 0, 0), (0, 0, 1)
for args in [
    ("paint", "#162f5a", 0.45, 0.30, 1, 1),
    ("trim", "#15171a", 0, 0.5),
    ("gloss", "#0c0d10", 0, 0.12, 1, 1),
    ("rubber", "#101112", 0, 0.8),
    ("under", "#0b0b0c", 0, 0.95),
    ("satin", "#a9adb2", 0.9, 0.3),
    ("alloy", "#9ea3a9", 0.8, 0.3),
    ("glass", "#0b1016", 0, 0.04, 0.38),
    ("clear", "#e8eef0", 0, 0.03, 0.14),
    ("red_glass", "#8e0a10", 0, 0.05, 0.55),
    ("amber", "#d9690c", 0, 0.2),
    ("bowl", "#c9ccce", 1, 0.16),
    ("plate", "#b4e0bb", 0, 0.4),
    ("white", "#eceded", 0, 0.5),
    ("mirror", "#cfd4d6", 1, 0.03),
    ("grey", "#a5a29d", 0, 0.8),
    ("seat", "#c6c2ba", 0, 0.8),
    ("seat_mid", "#aeaaa3", 0, 0.9),
    ("cloth", "#d3d1cc", 0, 0.95),
    ("carpet", "#34353a", 0, 1),
    ("dash", "#26282c", 0, 0.7),
    ("copper", "#a87552", 0.7, 0.35),
    ("screen", "#090d12", 0, 0.12),
]:
    material(*args)
material("ui_map", "#1b2a35", 0, 0.4, glow=(0.03, 0.06, 0.09), shine=1.0)
material("ui_road", "#51697a", 0, 0.4, glow=(0.12, 0.20, 0.26), shine=1.0)
material("ui_route", "#39c0b0", 0, 0.4, glow=(0.08, 0.60, 0.52), shine=1.0)
material("ui_text", "#dfe8ee", 0, 0.4, glow=(0.6, 0.66, 0.7), shine=1.0)
material("lamp_head", "#f4f2ea", 0, 0.2, glow=(0.95, 0.97, 1))
material("lamp_tail", "#a80f14", 0, 0.3, glow=(1, 0.05, 0.04))
material("lamp_reverse", "#e9ebec", 0, 0.3, glow=(1, 1, 1))
material("lamp_brake", "#c21218", 0, 0.3, glow=(1, 0.05, 0.04))


# ---------- small helpers ----------
def on_skin(chart, a, b, sink=0.0):  # a point on the skin, or a little under it
    p = skin.cast(*chart.back(np.array([a]), np.array([b])))
    return (p - sink * skin.normal(p))[0]


def line(view, *pts, lift=0.002):  # a line that follows the skin
    t = np.linspace(0, len(pts) - 1, 60)
    q = np.array([np.interp(t, range(len(pts)), c) for c in zip(*pts)])
    p = skin.cast(*VIEWS[view](*q))
    return p + lift * skin.normal(p)


def patch(chart, a0, b0, a1, b1, round=0.004):
    return Panel(skin, chart, box(a0, b0, a1, b1).buffer(-round).buffer(round))


def shifted(p, a, b):
    return Panel(skin, p.chart, shapely.affinity.translate(p.shape, a, b))


def badge(size=0.05):
    """The made-up maker's mark: three gusts of wind, one under the other, on a dark tile. Faces -Y."""
    b = slab("gloss", rounded_rect(size * 1.5, size, size * 0.22), 0.004)
    for k, (x0, x1) in enumerate(((-0.36, 0.52), (-0.54, 0.40), (-0.30, 0.54))):
        t = np.linspace(x0, x1, 24)
        wave = np.c_[t, 0.26 * (1 - k) + 0.055 * np.sin(5.2 * t + 0.9 * k)] * size
        b.join(
            slab("satin", shapely.LineString(wave).buffer(size * 0.055), 0.0015).moved(
                (0, -0.0015, 0)
            )
        )
    return b


def plate(y, z, way, lean=0.0):  # a blank green plate, as electric cars have
    r = rounded_rect(0.48, 0.14, 0.012)
    p = slab("plate", r, 0.004).join(
        slab("trim", r.buffer(-0.006).difference(r.buffer(-0.009)), 0.001).moved((0, -0.0008, 0)),
        slab("trim", r.buffer(0.006), 0.02).moved((0, 0.002, 0)),
    )
    for x in (-0.15, 0.15):
        p.join(
            lathe("satin", [(0.006, 0), (0.004, 0.003), (0.0005, 0.004)], 10, "Y").moved(
                (x, 0, 0.053)
            )
        )
    return p.moved(turn=(lean, 0, 0 if way < 0 else pi)).moved((0, y, z))


# ---------- painted panels and glass ----------
body, k = Part("body"), 0
for p in (fender.cut(charge), quarter, corner):
    p.onto(body, "paint", hem=0.044, hem_mat="rubber")
pillar = strip((0.400, 0.300), (0.530, 0.300), (0.505, 1.392), (0.405, 1.392))
pillar.onto(body, "dash", depth=0.058, hem=0.03)
pillar.onto(body, "grey", depth=0.088, hem=0, back=True)  # the post between the doors
sill.onto(body, "trim", depth=-0.004, hem=0.012)
body.both()
other(fender).keep(other(charge.grow(0.004))).onto(
    body, "paint", hem=0
)  # the flap is on the left only
charge.onto(body, "paint", hem=0.012)
charge.grow(0.003).onto(body, "rubber", depth=0.012, hem=0)
roof.cut(sunroof).onto(body, "paint", hem=0.014, hem_mat="rubber")
roof.cut(sunroof).onto(body, "rubber", grid=0.06, depth=0.012, hem=0, back=True)
cowl.onto(body, "trim", depth=0.004)
for p in (screen, glass_r, sunroof):
    p.onto(body, "glass", depth=0.003, hem=0.040, hem_mat="rubber")
    p.ring(0.030).onto(body, "rubber", depth=0.0025, hem=0)
bumper_f.cut(bonnet, twin(lamp_f), twin(slot_f), intake, twin(arch_f, NOSE)).onto(
    body, "paint", hem=0.030
)
bumper_r.cut(boot, twin(light_bar), twin(arch_r, TAIL), valance).onto(body, "paint", hem=0.030)
valance.onto(body, "trim", depth=0.004)
intake.onto(body, "trim", depth=0.045, hem=0.04)
intake.ring(0.006).onto(body, "gloss", depth=-0.001, hem=0.01)
for z in (0.275, 0.305, 0.335):
    a, _, b, _ = intake.shape.intersection(box(-9, z - 0.002, 9, z + 0.002)).bounds
    t = np.linspace(a, b, 50)
    p = skin.cast(*NOSE.back(t, 0 * t + z))
    body.join(tube("gloss", p - 0.014 * skin.normal(p), 0.006, 8))
body.join(
    plate(-2.268, 0.490, -1, 0.04),
    badge().moved(turn=(-0.28, 0, 0)).moved(on_skin(NOSE, 0, 0.705, -0.004)),
)
y0 = 1.12
z0 = skin.cast(*VIEWS["top"](np.array([0.0]), np.array([y0])))[0, 2]
body.join(
    pad(
        "paint",
        (0.030, 0.15, 0.085),
        2.6,
        10,
        lambda v: v + np.c_[0 * v[:, 0], 0.75 * v[:, 2], 0 * v[:, 0]],
    ).moved((0, y0, z0 + 0.006))
)  # roof fin
for x, y in ((0.66, -0.965), (-0.02, -0.995)):
    for x1, dy, up, r in ((0.60, 0.03, 0.010, 0.006), (0.24, 0.01, 0.018, 0.007)):
        body.join(
            tube(
                "trim",
                skin.cast(*VIEWS["top"](np.linspace(x, x - x1, 20), np.linspace(y, y + dy, 20)))
                + [0, 0, up],
                r,
                6,
            )
        )

# ---------- lamps ----------
lamps = Part("")
inner = lamp_f.grow(-0.004)
drl = Panel(skin, NOSE, inner.shape.difference(shifted(inner, 0.004, -0.011).shape))
lamp_f.onto(lamps, "clear", depth=0.001, hem=0.006, hem_mat="rubber")
lamp_f.onto(lamps, "gloss", depth=0.045, hem=-0.040, rim=0.0001)
lamp_f.ring(0.004).onto(lamps, "rubber", depth=0.002, hem=0)
drl.onto(lamps, "lamp_head", depth=0.012, hem=0.012, rim=0.0005)
for a, z in ((0.545, 0.708), (0.655, 0.710), (0.765, 0.720)):
    patch(NOSE, a - 0.036, z - 0.010, a + 0.036, z + 0.010).onto(
        lamps, "lamp_head", depth=0.026, hem=0.018, hem_mat="bowl"
    )
patch(NOSE, 0.86, 0.728, 0.99, 0.738, 0.002).keep(inner).onto(lamps, "amber", depth=0.022, hem=0.01)
slot_f.onto(lamps, "trim", depth=0.030, hem=0.03)
slot_f.ring(0.004).onto(lamps, "gloss", depth=-0.001, hem=0.01)
lamp_r.onto(lamps, "red_glass", depth=0.001, hem=0.03, hem_mat="rubber")
lamp_r.onto(lamps, "lamp_tail", grid=0.012, depth=0.022, hem=0)
patch(TAIL, 0.80, 0.880, 1.00, 0.925).keep(lamp_r, 0.008).onto(
    lamps, "lamp_brake", depth=0.012, hem=0.01
)
for a, b, m in ((0.56, 0.66, "lamp_reverse"), (0.665, 0.765, "amber"), (0.77, 0.90, "lamp_tail")):
    patch(TAIL, a, 0.418, b, 0.440).onto(lamps, m, depth=-0.003, hem=0.008)
body.join(lamps.both())
body.join(
    slab("lamp_brake", rounded_rect(0.24, 0.012, 0.004), 0.01)
    .moved(turn=(0, 0, pi))
    .moved((0, 1.335, 1.375))
)  # high brake lamp, behind the rear window

# ---------- doors ----------
door_fl, door_rl = Part("door_fl"), Part("door_rl")
for part, door, win, h in ((door_fl, door_f, win_f, 0.285), (door_rl, door_r, win_r, 1.275)):
    door.cut(win, gap=0).onto(part, "paint", hem=0.05, hem_way=INWARDS)
    door.cut(win, gap=0.004).onto(part, "grey", depth=0.055, hem=0, back=True)
    win.grow(-0.0025).onto(part, "glass", depth=0.007, hem=0.046, hem_mat="rubber", hem_way=INWARDS)
    win.ring(0.011).onto(part, "gloss", depth=0.004, hem=0.004)
    post.keep(door, 0.0006).cut(win, gap=-0.002).onto(part, "gloss", depth=-0.0008, hem=0)
    handle = strip(
        (h - 0.105, 0.884), (h + 0.105, 0.890), (h + 0.105, 0.916), (h - 0.105, 0.910), round=0.008
    )
    handle.grow(0.004).onto(part, "rubber", depth=-0.0004, hem=0)
    handle.onto(part, "paint", depth=-0.003, hem=0.004)  # flush handles
door_fl.join(
    tube(
        "satin",
        line("side", (-0.742, belt(-0.742) - 0.010), (0.444, belt(0.444) - 0.010)),
        0.005,
        8,
    )
)
door_rl.join(
    tube(
        "satin",
        line(
            "side",
            (0.454, belt(0.454) - 0.010),
            (1.10, belt(1.10) - 0.010),
            (1.21, 1.028),
            (1.32, 1.041),
            (1.41, 1.062),
            (1.50, 1.094),
        ),
        0.005,
        8,
    )
)
door_fl.join(
    pad(
        "paint",
        (0.200, 0.105, 0.125),
        3.2,
        12,
        lambda v: (
            v
            + np.c_[0 * v[:, 0], 0.30 * np.abs(v[:, 0] + 0.05) * (v[:, 0] > -0.05), 0.10 * v[:, 0]]
        ),
    ).moved((0.965, -0.585, 1.075)),
    pad("gloss", (0.13, 0.055, 0.040), 4).moved(turn=(0, -0.35, 0)).moved((0.880, -0.580, 1.010)),
    slab("mirror", rounded_rect(0.165, 0.096, 0.03), 0.004)
    .moved(turn=(0, 0, pi))
    .moved((0.965, -0.524, 1.075)),
)


# ---------- wheels and what stands still behind them ----------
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
                (0.222, 0.088),
                (0.232, 0.100),
                (0.258, 0.1060),
                (0.288, 0.1070),
                (0.314, 0.1035),
                (0.327, 0.094),
                (TYRE, 0.080),
                *groove(0.052),
                *groove(0.018),
            ]
        ),
        64,
        part=w,
    )
    lathe(
        "alloy",
        [
            (0.226, 0.091),
            (0.2300, 0.0955),
            (0.2265, 0.0985),
            (0.219, 0.094),
            (0.214, 0.078),
            (0.200, 0.062),
            (0.196, -0.055),
            (0.221, -0.090),
        ],
        64,
        part=w,
    )
    turn = lambda q, a: [(r * np.cos(t + a), r * np.sin(t + a)) for r, t in q]
    five = [2 * pi * i / 5 + pi / 2 for i in range(5)]
    wide = (
        [(0.088, -0.33), (0.198, -0.42)]
        + [(0.198, t) for t in np.linspace(-0.42, 0.42, 10)[1:-1]]
        + [(0.198, 0.42), (0.088, 0.33)]
    )  # five broad openings
    disc = shapely.Point(0, 0).buffer(0.214, 24)
    holes = [Polygon(turn(wide, a)).buffer(-0.012).buffer(0.012) for a in five]
    bulge = lambda r: 0.011 * step(0.11, 0.20, r) - 0.012 * bump(r / 0.070)

    def dished(plate, x):
        for i, (m, v, f, n) in enumerate(plate.bits):
            v = v - np.c_[0 * v[:, 0], bulge(np.hypot(v[:, 0], v[:, 2])), 0 * v[:, 0]]
            plate.bits[i] = (m, v, f, n)
        out = Part("")
        [out.add(m, v, f, None if n[0, 1] < -0.9 else n) for m, v, f, n in plate.bits]
        return out.moved(turn=(0, 0, pi / 2)).moved((x, 0, 0))

    w.join(
        dished(
            slab(
                "alloy", disc.difference(shapely.union_all(holes)).segmentize(0.012), 0.028, 0.016
            ),
            0.076,
        )
    )
    inserts = (
        shapely.Point(0, 0)
        .buffer(0.206, 24)
        .difference(shapely.Point(0, 0).buffer(0.148, 24))
        .intersection(shapely.union_all(holes).buffer(0.004))
    )  # dark plates close the outer half, for less drag
    w.join(dished(slab("gloss", inserts.segmentize(0.014), 0.010, 0.016), 0.073))
    lines = shapely.union_all(
        [
            Polygon(
                turn(
                    [
                        (0.095, pi / 5 - 0.025),
                        (0.194, pi / 5 - 0.020),
                        (0.194, pi / 5 + 0.020),
                        (0.095, pi / 5 + 0.025),
                    ],
                    a,
                )
            )
            for a in five
        ]
    )
    w.join(
        dished(slab("gloss", lines.segmentize(0.010), 0.002, 0.02), 0.0768)
    )  # a dark line down each spoke
    lathe(
        "gloss",
        [(0.032, 0.058), (0.032, 0.071), (0.030, 0.0735), (0.026, 0.0740), (0.001, 0.0742)],
        28,
        part=w,
    )
    for a in five:
        w.join(
            lathe(
                "trim", [(0.009, 0.060), (0.009, 0.0735), (0.006, 0.075), (0.0005, 0.075)], 8
            ).moved((0, 0.056 * np.cos(a + 0.63), 0.056 * np.sin(a + 0.63)))
        )
    return w


def liner(mat, axle, r, x0, grow=0.0):  # the half drum over a wheel, and its inner wall
    a = np.linspace(-0.30, pi + 0.30, 30)
    g, h = np.meshgrid(a, np.linspace(x0, 0.885 - grow, 5), indexing="ij")
    v = np.stack([h, axle + r * np.cos(g), TYRE + r * np.sin(g)], -1).reshape(-1, 3)
    rim = np.r_[v[::5], [[x0, axle, TYRE]]]
    i = np.arange(29)
    return Part("").add(mat, v, grid_faces(30, 5)).add(mat, rim, np.c_[i, i + 1, 0 * i + 30])


k = len(body.bits)
for a in (FRONT, REAR):
    body.join(
        liner("under", a, 0.380, 0.52, -0.012),
        lathe(
            "satin", [(0.145, 0.02), (0.145, 0.03), (0.07, 0.03), (0.07, 0.045), (0.001, 0.045)], 32
        ).moved((TRACK - 0.025, a, TYRE)),
        pad("trim", (0.05, 0.07, 0.14), 5).moved((TRACK, a + 0.12, TYRE + 0.03)),
    )
body.both(k)
ys = np.linspace(-2.05, 2.28, 40)
xs = skin.cast(*VIEWS["side"](ys, 0 * ys + 0.220))[:, 0] - 0.02
floor = Polygon(np.r_[np.c_[xs, ys], np.c_[-xs, ys][::-1]])
for a in (FRONT, REAR):
    floor = floor.difference(
        shapely.union_all(
            [box(0.52, a - 0.39, 1.1, a + 0.39), box(-1.1, a - 0.39, -0.52, a + 0.39)]
        )
    )


def level(mat, shape, z):
    return (
        slab(mat, shape, 0.01).moved(turn=(-pi / 2, 0, 0)).moved((0, 0, z))
    )  # a flat plate seen from above


body.join(level("under", floor, 0.205))

# ---------- bonnet with a small boot under it, and the rear boot ----------
hood, hatch = Part("hood"), Part("hatch")
bonnet.onto(hood, "paint", grid=0.024, hem=0.02)
bonnet.grow(-0.03).onto(hood, "trim", depth=0.022, hem=0, back=True)
tub = Panel(
    skin,
    BONNET,
    Polygon(
        [
            BONNET.there(skin.cast(*VIEWS["top"](np.array([x]), np.array([y]))))[0]
            for x, y in ((-0.40, -1.36), (0.40, -1.36), (0.36, -1.96), (-0.36, -1.96))
        ]
    )
    .buffer(-0.05)
    .buffer(0.05),
)
Panel(skin, BONNET, bonnet.shape.buffer(-0.004).difference(tub.shape)).onto(
    body, "trim", depth=0.050, hem=0.33, hem_mat="carpet", hem_way=DOWN
)
body.join(level("carpet", box(-0.46, -2.04, 0.46, -1.28), 0.47))
boot.onto(hatch, "paint", grid=0.024, hem=0.02)
boot.grow(-0.03).onto(hatch, "trim", depth=0.022, hem=0, back=True)
hatch.bits = [b for b in hatch.bits]
lamp_boot.onto(hatch, "red_glass", depth=-0.0012, hem=0.004, hem_mat="rubber")
Panel(skin, TAIL, lamp_boot.shape.buffer(-0.004)).onto(
    hatch, "lamp_tail", grid=0.02, depth=-0.0006, hem=0
)
hatch.join(
    plate(2.452, 0.785, 1), badge().moved(turn=(0.12, 0, pi)).moved(on_skin(TAIL, 0, 1.012, -0.004))
)
boot.grow(-0.003).ring(0.050).onto(body, "trim", depth=0.026, hem=0)
body.join(
    level("carpet", box(-0.62, 1.55, 0.62, 2.38), 0.50),
    slab("carpet", box(-0.70, 0.50, 0.70, 1.04), 0.01).moved((0, 1.60, 0)),
    slab("trim", box(-0.50, 0.50, 0.50, 0.69), 0.01).moved((0, 2.375, 0)),
)
for x in (0.60, -0.60):
    body.join(
        pad("carpet", (0.14, 0.46, 0.54), 9, 6).moved((x * 0.94, 1.81, 0.50)),
        pad("carpet", (0.03, 0.74, 0.46), 9, 6).moved((x, 1.93, 0.74)),
    )
