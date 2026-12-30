"""Drawings that several cars share: dials, buttons, seams, loudspeakers. Importing this puts them within reach; only those used are saved."""

import numpy as np
from surfaces import picture

INK, PALE, SEAM, THREAD = "#e9ecea", "#9aa09c", "#6f6a62", "#ffffff"


def round_dial(d, x, y, r, words, small=4, red_from=None):
    """A round dial from half past seven to half past four."""
    turn = lambda k: np.radians(135 + 270 * k)
    at = lambda k, q: (x + q * np.cos(turn(k)), y + q * np.sin(turn(k)))
    n = (len(words) - 1) * small
    for i in range(n + 1):
        color = "#e2352b" if red_from is not None and i / n >= red_from else INK
        big = i % small == 0
        ends = [at(i / n, r * (0.82 if big else 0.90)), at(i / n, r * 0.97)]
        d.path(ends, color, 2 if big else 1)
    size = r * (0.19 if len(words) < 10 else 0.145)
    for i, word in enumerate(words):
        d.word(*at(i / (len(words) - 1), r * 0.66), word, size, INK)


# ---------- signs on buttons and screens, about 2 s wide ----------
def fan(d, x, y, s, c):
    for a in np.radians((90, 210, 330)):
        d.disc(x + s * 0.5 * np.cos(a), y - s * 0.5 * np.sin(a), s * 0.42, c)
    d.disc(x, y, s * 0.2, "#000")


def note(d, x, y, s, c):
    d.path(
        [
            (x - s * 0.4, y + s * 0.6),
            (x - s * 0.4, y - s * 0.8),
            (x + s * 0.6, y - s),
            (x + s * 0.6, y + s * 0.4),
        ],
        c,
        s * 0.2,
    )
    d.disc(x - s * 0.62, y + s * 0.65, s * 0.3, c)
    d.disc(x + s * 0.38, y + s * 0.45, s * 0.3, c)


def phone(d, x, y, s, c):
    d.bow(x + s * 0.6, y - s * 0.6, s * 1.5, 100, 170, c, s * 0.38)
    for u, v in ((-0.62, -0.62), (0.62, 0.62)):
        d.disc(x + u * s, y + v * s, s * 0.34, c)


def home(d, x, y, s, c):
    d.shape([(x - s, y), (x, y - s), (x + s, y)], c)
    d.block(x - s * 0.65, y, s * 1.3, s * 0.85, 0, c)


def car(d, x, y, s, c):
    d.shape(
        [
            (x - s * 0.6, y - s * 0.1),
            (x - s * 0.35, y - s * 0.65),
            (x + s * 0.35, y - s * 0.65),
            (x + s * 0.6, y - s * 0.1),
        ],
        c,
    )
    d.block(x - s, y - s * 0.1, s * 2, s * 0.55, s * 0.15, c)
    for k in (-0.55, 0.55):
        d.disc(x + k * s, y + s * 0.5, s * 0.25, c)


def apps(d, x, y, s, c):
    for i in (-0.55, 0.55):
        for j in (-0.55, 0.55):
            d.block(x + s * (i - 0.4), y + s * (j - 0.4), s * 0.8, s * 0.8, s * 0.15, c)


def pointer(d, x, y, s, c):
    d.shape(
        [(x, y - s), (x + s * 0.7, y + s * 0.8), (x, y + s * 0.4), (x - s * 0.7, y + s * 0.8)], c
    )


def bolt(d, x, y, s, c):
    d.shape(
        [
            (x + s * 0.3, y - s),
            (x - s * 0.6, y + s * 0.2),
            (x, y + s * 0.2),
            (x - s * 0.3, y + s),
            (x + s * 0.6, y - s * 0.2),
            (x, y - s * 0.2),
        ],
        c,
    )


def flake(d, x, y, s, c):
    for a in np.radians((0, 60, 120)):
        d.path(
            [(x - s * np.cos(a), y - s * np.sin(a)), (x + s * np.cos(a), y + s * np.sin(a))],
            c,
            s * 0.16,
        )


def windscreen(d, x, y, s, c):
    d.bow(x, y + s * 0.7, s * 1.2, 215, 325, c, s * 0.18)
    for k in (-0.5, 0, 0.5):
        d.path([(x + k * s, y + s * 0.9), (x + k * s, y - s * 0.1)], c, s * 0.16)


def seat_sign(d, x, y, s, c):
    d.disc(x - s * 0.55, y - s * 0.85, s * 0.25, c)
    d.path(
        [(x - s * 0.5, y - s * 0.45), (x - s * 0.25, y + s * 0.5), (x + s * 0.5, y + s * 0.4)],
        c,
        s * 0.38,
    )
    d.path([(x + s * 0.25, y - s * 0.1), (x + s, y - s * 0.1)], c, s * 0.16)
    d.shape(
        [(x + s * 0.3, y - s * 0.4), (x + s * 0.3, y + s * 0.2), (x - s * 0.05, y - s * 0.1)], c
    )


def buttons(d, w, h, signs, ground="#1c1d1f", edge="#3a3c3e"):
    """A row of equal buttons. A sign is a word or one of the functions above."""
    step = w / len(signs)
    for i, sign in enumerate(signs):
        d.block(i * step + 1.5, 1.5, step - 3, h - 3, h * 0.15, ground, edge)
        x = (i + 0.5) * step
        if callable(sign):
            sign(d, x, h / 2, h * 0.24, INK)
        else:
            d.word(x, h / 2, sign, h * 0.42, INK)


# ---------- seams ----------
def groove(d, a, b, color=SEAM):
    d.path([a, b], color, 2)
    d.path([(a[0], a[1] + 2), (b[0], b[1] + 2)], "#ffffff", 1)


def sewn(d, w, h, side, thread=THREAD):
    """Seams from front to back beside the middle of a seat, each with a line of stitches."""
    for x, out in ((side, -5), (w - side, 5)):
        d.path([(x, 0), (x, h)], SEAM, 2)
        d.stitches([(x + out, 0), (x + out, h)], thread, "#b5b0a8")


@picture("speaker", 90, 90)
def speaker(d, w, h):
    y, x = np.mgrid[5:87:5, 5:87:5]
    for px, py in zip((x + (y // 5 % 2) * 2.5).ravel(), y.ravel()):
        if np.hypot(px - 45, py - 45) < 40:
            d.disc(px, py, 1.6, "#3c3c3c")


@picture("switches", 40, 130, "#2a2b2c")
def switches(d, w, h):
    for i in range(4):
        d.block(5, 5 + i * 31, 30, 26, 4, "#3a3c3e", "#0d0e0f", 1.5)
        d.path([(14, 21 + i * 31), (20, 14 + i * 31), (26, 21 + i * 31)], INK, 1.8)


@picture("dash_top", 500, 150, fine=1)
def dash_top(d, w, h):  # as the driver sees it, upside down: the windscreen is below
    d.block(320, 26, 130, 62, 8, None, "#8c8c8c", 1.6)  # the lid of the airbag
    d.block(40, 128, 420, 7, 3, "#2c2c2c")  # warm air for the windscreen
    for x in range(44, 458, 6):
        d.path([(x, 128), (x, 135)], "#777", 1)


@picture("wheel_keys", 100, 68, "#1b1c1e")
def wheel_keys(d, w, h):
    d.disc(50, 34, 26, "#26282a", "#4a4d50", 1.5)
    for i in range(4):
        u, v = np.sin(i * np.pi / 2), -np.cos(i * np.pi / 2)
        tip = [(50 + a * u - b * v, 34 + a * v + b * u) for a, b in ((17, -5), (23, 0), (17, 5))]
        d.path(tip, INK, 2)
    d.word(50, 34, "OK", 12, INK)
    d.path([(8, 34), (14, 34)], INK, 1.3)  # a minus, which the font does not have
    d.word(89, 34, "+", 14, INK)
