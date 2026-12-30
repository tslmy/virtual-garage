"""南风 E520, an invented electric sedan of about 2021: the drawings on its screens, buttons, seats and doors."""

import numpy as np
from motifs import (
    INK,
    SEAM,
    apps,
    bolt,
    car,
    fan,
    groove,
    home,
    note,
    phone,
    pointer,
    windscreen,
)
from surfaces import picture

TEAL, DIM, COPPER = "#39d0be", "#7f95a3", "#d08a5a"


@picture("screen", 744, 444, "#0c1218", fine=1)
def screen(d, w, h):  # a map of a town that doesn't exist, a column of cards, a row of buttons
    x0, y1 = 214, 382
    d.block(x0, 0, w - x0, y1, 0, "#17232d")
    d.shape(
        [
            (x0, 300),
            (330, 250),
            (470, 290),
            (620, 262),
            (w, 300),
            (w, 350),
            (610, 316),
            (470, 340),
            (330, 300),
            (x0, 350),
        ],
        "#1f4a63",
    )
    d.shape([(560, 40), (680, 30), (700, 130), (585, 150)], "#1f3b33")
    for x in range(180, 900, 62):
        d.path([(x, 0), (x + 74, y1)], "#2c3d4a", 4)
    for y in range(24, 380, 56):
        d.path([(x0, y), (w, y - 22)], "#2c3d4a", 4)
    d.path([(x0, 210), (400, 186), (560, 200), (w, 150)], "#4a6274", 11)
    d.path([(430, 0), (418, 190), (480, y1)], "#4a6274", 9)
    d.path([(452, 350), (436, 306), (420, 214), (556, 214), (640, 178), (648, 84)], TEAL, 9)
    d.disc(648, 78, 19, TEAL)
    bolt(d, 648, 78, 12, "#0c1218")
    d.disc(452, 340, 22, "#dfe8ee")
    pointer(d, 452, 338, 14, "#1476d4")
    d.block(x0 + 16, 16, 176, 60, 10, "#0c1218")
    d.path([(x0 + 40, 60), (x0 + 40, 40), (x0 + 60, 40)], TEAL, 5)
    d.shape([(x0 + 58, 30), (x0 + 72, 40), (x0 + 58, 50)], TEAL)
    d.word(x0 + 128, 46, "300 m", 25, INK)
    d.word(46, 26, "10:24", 23, INK)
    d.word(168, 26, "26 °C", 17, DIM)
    d.block(12, 50, 190, 150, 12, "#182129")
    d.block(26, 64, 62, 62, 8, COPPER)
    note(d, 57, 95, 18, "#3a1f10")
    d.word(142, 84, "Track 07", 18, INK)
    d.word(138, 108, "3:41", 14, DIM)
    d.block(26, 144, 162, 4, 2, "#3a4a56")
    d.block(26, 144, 70, 4, 2, TEAL)
    for x, way in ((62, -1), (152, 1)):
        d.shape([(x - 8 * way, 164), (x + 6 * way, 174), (x - 8 * way, 184)], INK)
    for x in (102, 110):
        d.block(x, 163, 5, 22, 1, INK)
    d.block(12, 212, 190, 158, 12, "#182129")
    car(d, 107, 256, 40, "#8fa3b0")
    d.word(107, 306, "468 km", 27, INK)
    d.block(30, 334, 154, 12, 6, "#2b3944")
    d.block(30, 334, 130, 12, 6, TEAL)
    for x, sign in (
        (92, home),
        (164, car),
        (236, note),
        (508, phone),
        (580, windscreen),
        (652, apps),
    ):
        sign(d, x, 413, 15, INK)
    for x in (330, 420):
        d.word(x, 413, "22.0", 25, INK)
    fan(d, 375, 413, 13, TEAL)


@picture("driver", 524, 176, "#080c10", fine=1.2)
def driver(d, w, h):
    d.word(262, 74, "0", 86, "#f4f8fa")
    d.word(262, 128, "km/h", 16, DIM)
    for i, word in enumerate("PRND"):
        d.word(208 + i * 36, 156, word, 21, TEAL if word == "P" else "#4b5a66")
    for s in (-1, 1):  # the lane ahead, with our own car in it
        d.path([(92 + s * 52, 150), (92 + s * 14, 44)], "#3c5566", 3)
    d.block(70, 92, 44, 34, 9, "#9fb2be")
    d.block(76, 98, 32, 12, 4, "#1c2a34")
    for x in (74, 102):
        d.block(x, 116, 8, 4, 1, "#e2352b")
    d.word(430, 52, "468", 42, INK)
    d.word(486, 58, "km", 15, DIM)
    d.block(376, 86, 116, 13, 6, "#26343f")
    d.block(376, 86, 98, 13, 6, TEAL)
    d.word(434, 122, "85 %", 19, DIM)
    d.word(52, 20, "10:24", 16, DIM)
    d.word(476, 20, "26 °C", 16, DIM)


def holes(d, x0, y0, x1, y1, step=7):
    """Leather with small holes."""
    y, x = np.mgrid[y0 + step : y1 - 2 : step, x0 + step : x1 - 2 : step]
    for px, py in zip((x + (y // step % 2) * step / 2).ravel(), y.ravel()):
        d.disc(px, py, 0.95, "#77716a")


def middle(d, w, h, rows, columns=()):
    holes(d, 12, 0, w - 12, h)
    for y in rows:
        groove(d, (0, y * h), (w, y * h))
    for x in columns:
        d.path([(x * w, 0), (x * w, h)], SEAM, 2.5)
    for x in (7, w - 7):
        d.stitches([(x, 0), (x, h)], COPPER, "#8d867d")


picture("middle", 200, 240, fine=1.4)(lambda d, w, h: middle(d, w, h, (0.30, 0.42, 0.54, 0.66)))
picture("bench", 520, 200, fine=1)(lambda d, w, h: middle(d, w, h, (0.33, 0.5, 0.67), (0.34, 0.66)))


@picture("seat", 250, 260, fine=1)
def seat(d, w, h):
    for x in (38, w - 38):
        d.path([(x, 0), (x, h)], SEAM, 2)
        d.stitches(
            [(x + (6 if x > 99 else -6), 0), (x + (6 if x > 99 else -6), h)], COPPER, "#a8a199"
        )


@picture("seat_rear", 200, 150, fine=1)
def seat_rear(d, w, h):  # the shell on the back of a front seat, with a pocket
    d.block(7, 7, w - 14, h - 14, 14, None, "#8d867d", 2)
    d.path([(12, 48), (w - 12, 48)], SEAM, 3)
    d.stitches([(14, 56), (w - 14, 56)], COPPER, "#a8a199")


@picture("door", 300, 70, fine=1.5)
def door(d, w, h):
    for k in range(1, 10):  # sewn slanting, like shallow waves
        d.path([(k * 26, h - 9), (k * 26 + 34, 9)], "#a39d94", 1.6)
        d.path([(k * 26 + 2, h - 9), (k * 26 + 36, 9)], "#ffffff", 1)
    for y in (6, h - 6):
        d.path([(0, y), (w, y)], SEAM, 1.6)
        d.stitches(
            [(4, y + (4 if y < 9 else -4)), (w - 4, y + (4 if y < 9 else -4))], COPPER, "#a8a199"
        )


@picture("dash", 720, 110, fine=1.4)
def dash(d, w, h):  # as the driver sees it, upside down: the windscreen is below
    d.path([(0, 26), (w, 26)], "#555555", 1.6)
    d.stitches([(0, 21), (w, 21)], "#ffb98c", "#777777", 6, 1.2)
    d.block(60, 94, w - 120, 6, 3, "#2c2c2c")


@picture("band", 720, 70, fine=1.4)
def band(d, w, h):  # the soft band below the slit
    d.path([(0, h - 14), (w, h - 14)], SEAM, 1.6)
    d.stitches([(0, h - 20), (w, h - 20)], COPPER, "#a8a199", 6, 1.2)


@picture("charge", 150, 180, "#111316")
def charge(d, w, h):  # where a phone is charged
    d.block(12, 12, w - 24, h - 24, 14, "#17191d", "#33373d", 1.5)
    d.disc(75, 90, 24, None, "#5c646c", 2)
    bolt(d, 75, 90, 14, "#8b949c")


@picture("ways", 220, 60, "#0e1013")
def ways(d, w, h):  # driving forwards, backwards, parking
    for x, word in ((36, "R"), (110, "P"), (184, "D")):
        d.block(x - 30, 8, 60, h - 16, 8, "#1b1e22", "#363b41", 1.5)
        d.word(x, 30, word, 23, TEAL if word == "P" else INK)
