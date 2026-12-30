"""六菱驰野, an invented petrol SUV of about 2014: the drawings on its dials, screen, buttons, seats and doors."""

import numpy as np
from motifs import (
    INK,
    PALE,
    buttons,
    fan,
    flake,
    groove,
    home,
    note,
    phone,
    pointer,
    round_dial,
    seat_sign,
    sewn,
    windscreen,
)
from surfaces import picture

ICE = "#9fd0ea"


@picture("dials", 440, 126, "#070809")
def dials(d, w, h):
    round_dial(d, 99, 63, 57, [str(i) for i in range(9)], 4, 0.81)
    d.word(99, 88, "x1000 r/min", 7.5, PALE)
    round_dial(d, 341, 63, 57, [str(i * 20) for i in range(13)], 2)
    d.word(341, 88, "km/h", 8.5, PALE)
    d.block(181, 20, 78, 86, 4, "#0b1820", "#24333d", 1)  # the small screen between them
    d.word(220, 38, "P", 24, "#f2f7fa")
    d.path([(188, 53), (252, 53)], "#35505f", 1)
    d.word(220, 63, "7.9 L/100km", 9, ICE)
    d.word(220, 77, "42 816 km", 10, "#f2f7fa")
    d.word(220, 92, "26 °C", 9, ICE)


@picture("screen", 336, 188, "#dfe5dc", fine=1.5)
def screen(d, w, h):  # a map of a town that doesn't exist
    d.shape(
        [(0, 150), (90, 128), (170, 150), (250, 140), (336, 168), (336, 188), (0, 188)], "#a9cfe0"
    )
    d.shape([(210, 30), (300, 26), (310, 80), (225, 88)], "#bfd9a8")
    rnd = np.random.default_rng(5)
    for x in np.arange(-20, 360, 34):
        d.path([(x, 0), (x + 40, 188)], "#ffffff", 2.2)
    for y in np.arange(38, 190, 30):
        d.path([(0, y + rnd.uniform(-4, 4)), (336, y - 12)], "#ffffff", 2.2)
    d.path([(0, 118), (120, 100), (210, 108), (336, 84)], "#e8b44a", 7)
    d.path([(196, 0), (188, 90), (214, 188)], "#e8b44a", 6)
    d.path([(176, 188), (164, 104), (198, 104), (190, 40), (300, 22)], "#2f7fe0", 6)
    pointer(d, 170, 146, 13, "#d8322b")
    d.block(0, 0, w, 24, 0, "#1d2b36")
    d.word(30, 12, "10:24", 13, INK)
    d.word(w - 34, 12, "26 °C", 12, INK)
    d.block(8, 32, 84, 58, 5, "#1f6fc4")
    d.path([(34, 78), (34, 54), (54, 54)], "#ffffff", 6)
    d.shape([(52, 44), (68, 54), (52, 64)], "#ffffff")
    d.word(70, 78, "350 m", 12, "#ffffff")


@picture("air", 220, 76, "#081019")
def air(d, w, h):
    for x in (36, w - 36):
        d.word(x, 32, "22°", 27, ICE)
    d.word(110, 20, "AUTO", 13, ICE)
    fan(d, 84, 50, 11, ICE)
    for i in range(6):
        d.block(102 + i * 7, 58 - i * 2.6, 5, 4 + i * 2.6, 1, ICE if i < 3 else "#27414f")
    d.word(36, 60, "A/C", 10, PALE)
    seat_sign(d, w - 36, 58, 8, ICE)


picture("keys_top", 420, 28, "#0d0e0f")(
    lambda d, w, h: buttons(d, w, h, (home, "MAP", "RADIO", note, phone, "SET"))
)
picture("keys_mid", 170, 26, "#0d0e0f")(lambda d, w, h: buttons(d, w, h, ("AUTO", "OFF", "DUAL")))
picture("keys_low", 420, 30, "#0d0e0f")(
    lambda d, w, h: buttons(d, w, h, (windscreen, fan, "A/C", flake, seat_sign))
)


@picture("gate", 40, 150, "#0c0d0e")
def gate(d, w, h):  # the positions of the gear lever
    for i, word in enumerate("PRND"):
        d.word(20, 24 + i * 32, word, 17, "#ff6a4a" if word == "P" else INK)


def ribbed(d, w, h, rows, rim=8):
    """Seat cloth with fine ribs, grooves across and a sewn rim."""
    for y in np.arange(3, h, 5):
        d.path([(0, y), (w, y)], "#dcd8d2", 2)
    for y in rows:
        groove(d, (0, y * h), (w, y * h), "#5d5850")
    for x in (rim, w - rim):
        d.stitches([(x, 0), (x, h)], "#ffffff", "#77716a")


picture("middle", 200, 240, fine=1)(lambda d, w, h: ribbed(d, w, h, (0.25, 0.5, 0.75)))
picture("bench", 480, 200, fine=1)(lambda d, w, h: ribbed(d, w, h, (0.33, 0.66)))
picture("seat", 250, 260, fine=1)(lambda d, w, h: sewn(d, w, h, 38, "#ffffff"))
picture("door", 300, 60, fine=1.5)(lambda d, w, h: ribbed(d, w, h, ()))


@picture("pocket", 200, 150, fine=1)
def pocket(d, w, h):  # the net pocket on the back of a front seat
    d.block(8, 8, w - 16, h - 16, 12, None, "#555555", 2)
    for x in range(-140, w, 9):
        d.path(
            [(max(x, 10), 30 + max(10 - x, 0)), (min(x + 108, w - 10), 138 - max(x + 118 - w, 0))],
            "#8d8d8d",
            1,
        )
        d.path(
            [
                (min(w - x, w - 10), 30 + max(10 - x, 0)),
                (max(w - x - 108, 10), 138 - max(x + 118 - w, 0)),
            ],
            "#8d8d8d",
            1,
        )
    d.block(10, 22, w - 20, 9, 4, "#777777")
