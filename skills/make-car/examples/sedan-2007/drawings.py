"""丰原雅瑞, an invented petrol sedan of about 2007: the drawings on its dials, buttons, seats and doors."""

import numpy as np
from motifs import INK, PALE, groove, round_dial, sewn
from surfaces import picture


@picture("dials", 440, 130, "#08090a")
def dials(d, w, h):
    round_dial(d, 111, 65, 60, [str(i) for i in range(9)], 4, 0.81)
    d.word(111, 92, "x1000 r/min", 8, PALE)
    round_dial(d, 329, 65, 60, [str(i * 20) for i in range(12)], 2)
    d.word(329, 92, "km/h", 9, PALE)
    d.block(196, 78, 48, 24, 3, "#c9803a")  # the amber mileage window
    d.word(220, 85, "86 203", 10, "#241205")
    d.word(220, 96, "km", 7, "#241205")
    for y, ends in ((28, "EF"), (56, "CH")):  # fuel and heat
        d.bow(220, y + 12, 20, 205, 335, INK, 1.5)
        d.word(203, y + 12, ends[0], 9, INK)
        d.word(237, y + 12, ends[1], 9, INK)
        d.path([(220, y + 12), (226, y - 4)], "#e2352b", 1.5)
    d.shape([(14, 112), (22, 106), (22, 118)], "#2f8f4e")  # the two arrows of the indicators
    d.shape([(426, 112), (418, 106), (418, 118)], "#2f8f4e")


@picture("radio", 300, 128, "#232425")
def radio(d, w, h):
    d.block(4, 4, w - 8, h - 8, 10, "#2b2c2d", "#111213", 1.5)
    d.block(62, 14, 176, 34, 4, "#c77a2c", "#0c0c0c", 2)  # the amber display
    d.word(126, 31, "FM 97.4", 18, "#2a1303")
    d.word(212, 25, "ST", 9, "#2a1303")
    d.word(212, 38, "21:06", 10, "#2a1303")
    d.block(70, 56, 160, 7, 3, "#070707")  # the slot for discs
    for i in range(6):
        d.block(38 + i * 38, 74, 34, 17, 4, "#4a4c4e", "#17181a")
        d.word(55 + i * 38, 82, str(i + 1), 11, INK)
    for i, word in enumerate(("AM", "FM", "CD", "<<", ">>", "SCAN")):
        d.block(38 + i * 38, 97, 34, 17, 4, "#4a4c4e", "#17181a")
        d.word(55 + i * 38, 105, word, 9, INK)


@picture("climate", 300, 120, "#8f9193")
def climate(d, w, h):
    for x in (60, 150, 240):
        d.disc(x, 62, 42, "#7d7f81", "#5c5e60", 1.5)
    for i in range(12):  # cold to warm
        a = np.radians(150 + i * 21.8)
        d.disc(60 + 36 * np.cos(a), 62 + 36 * np.sin(a), 2.6, "#2f62b5" if i < 6 else "#c03a2b")
    for i, word in enumerate("01234"):
        a = np.radians(150 + i * 60)
        d.word(150 + 36 * np.cos(a), 62 + 36 * np.sin(a), word, 12, "#1c1d1e")
    for i in range(5):  # where the air goes: a seat and an arrow, the windscreen for the last
        a = np.radians(150 + i * 60)
        x, y = 240 + 35 * np.cos(a), 62 + 35 * np.sin(a)
        if i < 4:
            d.path([(x - 4, y - 5), (x - 2, y + 3), (x + 5, y + 3)], "#1c1d1e", 1.6)
            d.shape(
                [(x + 6, y - 5 + i * 3), (x + 1, y - 8 + i * 3), (x + 1, y - 2 + i * 3)], "#1c1d1e"
            )
        else:
            d.bow(x, y + 5, 8, 200, 340, "#1c1d1e", 1.6)
            d.path([(x, y + 6), (x, y - 1)], "#1c1d1e", 1.6)


@picture("wood", 480, 44, "#5b3018")
def wood(d, w, h):
    rnd = np.random.default_rng(3)
    x = np.linspace(0, w, 60)
    for i in range(70):
        y = rnd.uniform(-6, h + 6) + 3 * np.sin(x / w * 7 + rnd.uniform(0, 1)) + 2 * np.sin(x / 31)
        tone = rnd.choice(["#3a1b0b", "#4b2411", "#6e3d1f", "#7d4a28"])
        d.path(np.c_[x, y], tone, rnd.uniform(0.5, 1.8))


def weave(d, x0, y0, x1, y1):
    """Seat cloth with small lozenges in it."""
    d.block(x0, y0, x1 - x0, y1 - y0, 0, "#ece6da")
    for k, y in enumerate(np.arange(y0 + 2, y1, 4.5)):
        for x in np.arange(x0 + 2 + k % 2 * 3.5, x1 - 1, 7):
            d.shape([(x, y - 1.5), (x + 1.9, y), (x, y + 1.5), (x - 1.9, y)], "#cfc4ae")


def cloth(d, w, h, side, rows):
    """A seat: the woven middle, sewn seams along the bolsters, grooves across."""
    weave(d, side, 0, w - side, h)
    sewn(d, w, h, side)
    for y in rows:
        groove(d, (side, y * h), (w - side, y * h))


picture("seat_base", 250, 260, fine=1)(lambda d, w, h: cloth(d, w, h, 46, (0.30, 0.56, 0.82)))
picture("seat_back", 250, 300, fine=1)(lambda d, w, h: cloth(d, w, h, 46, (0.22, 0.44, 0.66)))


def bench(d, w, h):
    cloth(d, w, h, 34, (0.36, 0.68))
    for x in (0.36, 0.64):
        d.path([(x * w, 0), (x * w, h)], "#6f6654", 2)


picture("bench_base", 500, 190, fine=1)(bench)
picture("bench_back", 500, 220, fine=1)(bench)


@picture("pocket", 200, 150, fine=1)
def pocket(d, w, h):  # the pocket on the back of a front seat
    d.block(8, 8, w - 16, h - 16, 12, "#f3eee4", "#8a7f69", 1.5)
    d.block(16, 22, w - 32, 12, 6, "#d9d0bf", "#8a7f69", 1)
    d.stitches([(16, h - 16), (w - 16, h - 16)], "#fffaf0", "#c9bfa9")


@picture("door", 300, 90, fine=1.5)
def door(d, w, h):
    weave(d, 6, 6, w - 6, h - 6)
    d.block(3, 3, w - 6, h - 6, 14, None, "#8f856f", 2)
    for y in (10, h - 10):
        d.stitches([(16, y), (w - 16, y)], "#fffaf0", "#c9bfa9")


@picture("hub", 160, 130, fine=1)
def hub(d, w, h):
    d.block(14, 12, w - 28, h - 24, 26, None, "#7d7668", 1.6)
    for x in (34, w - 34):  # where to press for the horn
        d.path(
            [
                (x - 6, 62),
                (x - 1, 62),
                (x + 5, 57),
                (x + 5, 71),
                (x - 1, 66),
                (x - 6, 66),
                (x - 6, 62),
            ],
            "#6a6457",
            1.4,
        )


@picture("knob", 64, 64, "#1d1e20")
def knob(d, w, h):  # five gears and reverse
    for x in (18, 32, 46):
        d.path([(x, 20), (x, 44)], INK, 1.6)
        d.word(x, 13, {18: "1", 32: "3", 46: "5"}[x], 10, INK)
        d.word(x, 52, {18: "2", 32: "4", 46: "R"}[x], 10, INK)
    d.path([(18, 32), (46, 32)], INK, 1.6)
