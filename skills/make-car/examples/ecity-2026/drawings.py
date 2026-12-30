"""永安小满, an invented electric city car of about 2026: the drawings on its screens, buttons, seats and doors."""

import numpy as np
from motifs import INK, apps, bolt, car, fan, groove, home, note, phone, seat_sign, windscreen
from surfaces import picture

LEAF, PAPER, SOFT, DARK = "#5f9a78", "#e9efe6", "#8aa092", "#24332b"


def grain(d, x, y, s, c):
    """An ear of grain, three pairs and a tip."""
    d.path([(x, y + s * 1.5), (x, y - s * 0.4)], c, s * 0.16)
    for k in range(3):
        for side in (-1, 1):
            u, v = x + side * s * 0.34, y + s * (0.55 - 0.5 * k)
            d.shape(
                [
                    (x, v + s * 0.32),
                    (u + side * s * 0.12, v + s * 0.02),
                    (u, v - s * 0.34),
                    (x + side * s * 0.06, v - s * 0.02),
                ],
                c,
            )
    d.shape(
        [
            (x, y - s * 1.35),
            (x + s * 0.17, y - s * 0.95),
            (x, y - s * 0.6),
            (x - s * 0.17, y - s * 0.95),
        ],
        c,
    )


@picture("screen", 620, 376, "#e4ebe2", fine=1.2)
def screen(d, w, h):
    d.block(16, 16, 372, 292, 20, "#cfe3e6")  # a picture of a field in the morning
    d.disc(300, 92, 34, "#ffe9a8")
    x = np.linspace(16, 388, 60)
    for y0, high, c in ((206, 22, "#a9c9a0"), (236, 16, "#86b083"), (268, 9, "#d8c26a")):
        d.shape(
            [
                *np.c_[x, y0 - high * np.sin(x / 58 + y0)],
                (388, 290),
                (370, 308),
                (34, 308),
                (16, 290),
            ],
            c,
        )
    for k in range(9):
        grain(d, 40 + k * 41, 268 + 6 * (k % 2), 15, "#b3912f")
    d.word(92, 62, "10:24", 47, DARK)
    d.word(78, 104, "26 °C", 22, "#4c6157")
    d.block(404, 16, 200, 140, 20, LEAF)
    d.word(486, 66, "305", 53, "#ffffff")
    d.word(566, 76, "km", 20, "#dff0e5")
    d.block(424, 114, 160, 15, 7, "#467a5d")
    d.block(424, 114, 122, 15, 7, "#ffffff")
    d.block(404, 168, 200, 140, 20, "#ffffff")
    d.block(420, 184, 58, 58, 10, "#e3b95a")
    note(d, 449, 213, 16, "#ffffff")
    d.word(540, 200, "Track 03", 18, DARK)
    d.word(528, 226, "2:58", 15, SOFT)
    d.block(420, 262, 168, 5, 2, "#dfe6dd")
    d.block(420, 262, 60, 5, 2, LEAF)
    d.shape([(496, 278), (512, 287), (496, 296)], DARK)
    for i, sign in enumerate((home, car, fan, seat_sign, windscreen, phone, apps)):
        sign(d, 50 + i * 87, 342, 15, DARK)


@picture("driver", 454, 148, "#0a0f0d", fine=1.2)
def driver(d, w, h):
    d.word(128, 62, "0", 78, "#f4f8f5")
    d.word(128, 116, "km/h", 15, SOFT)
    for i, word in enumerate("PRND"):
        d.word(216, 26 + i * 32, word, 19, "#8fe0b1" if word == "P" else "#4a5a51")
    d.word(326, 50, "305", 42, INK)
    d.word(386, 58, "km", 15, SOFT)
    d.block(270, 84, 136, 13, 6, "#26332c")
    d.block(270, 84, 104, 13, 6, "#7cc79a")
    bolt(d, 424, 90, 10, "#7cc79a")
    d.word(338, 120, "76 %", 17, SOFT)


def quilt(d, w, h, step=22, rim=10, flecks=True):
    """Thick cloth sewn in narrow channels, flecked like oatmeal."""
    rnd = np.random.default_rng(2)
    count = int(w * h / 16) * flecks
    for x, y in zip(rnd.uniform(0, w, count), rnd.uniform(0, h, count)):
        d.path(
            [(x, y), (x + rnd.uniform(-1.2, 1.2), y + 0.8)],
            rnd.choice(["#dfe1da", "#ffffff", "#e6e2d6"]),
            1,
        )
    for y in np.arange(step, h - 6, step):
        groove(d, (rim, y), (w - rim, y), "#7f8a78")
    for x in (rim, w - rim):
        d.path([(x, 0), (x, h)], "#7f8a78", 2)


picture("middle", 200, 240, fine=1.4)(quilt)
picture("bench", 500, 200, fine=1)(quilt)


@picture("door", 300, 70, fine=3)
def door(d, w, h):
    quilt(d, w, h, 100, 4, flecks=False)  # so close to the eye they would look like stains
    for k in range(9):
        for j in range(2):
            grain(d, 26 + k * 32 + j * 15, 20 + j * 28, 7, "#d3d9ca")


@picture("seat", 250, 260, fine=1)
def seat(d, w, h):
    for x in (40, w - 40):
        d.path([(x, 0), (x, h)], "#9c9689", 2)
        out = 6 if x > 99 else -6
        d.stitches([(x + out, 0), (x + out, h)], "#ffe39a", "#c4bdae")


@picture("seat_rear", 200, 150, fine=1)
def seat_rear(d, w, h):  # a pocket and two loops on the back of a front seat
    d.block(10, 30, w - 20, h - 42, 14, None, "#9c9689", 2)
    d.block(10, 30, w - 20, 12, 5, "#c9d1c0")
    for x in (56, 144):
        d.path([(x, 8), (x, 30)], "#b89a45", 7)


@picture("shelf", 720, 24, fine=1.8)
def shelf(d, w, h):  # split bamboo
    rnd = np.random.default_rng(4)
    for y in np.arange(0, h, 1.6):
        d.path(
            [(0, y), (w, y + rnd.uniform(-1, 1))],
            rnd.choice(["#e6d3a6", "#fff6dd", "#d3bb85", "#f3e2b8"]),
            1.2,
        )
    for x in np.arange(30, w, 90):
        d.path([(x, 0), (x, h)], "#a58a55", 1.4)


@picture("dash", 720, 120, fine=1)
def dash(d, w, h):  # as the driver sees it, upside down: the windscreen is below
    d.path([(0, 30), (w, 30)], "#8a8a80", 1.6)
    d.stitches([(0, 25), (w, 25)], "#ffe39a", "#8f8f86", 7, 1.3)
    d.block(60, 104, w - 120, 6, 3, "#3c3c38")


@picture("tray", 150, 190, "#2a2c2b", fine=1)
def tray(d, w, h):  # a rubber mat for the phone
    for y in range(20, h - 14, 9):
        d.path([(18, y), (w - 18, y)], "#191b1a", 2.4)
    d.disc(75, 95, 26, "#2a2c2b", "#69736b", 2)
    bolt(d, 75, 95, 15, "#8fb59c")
