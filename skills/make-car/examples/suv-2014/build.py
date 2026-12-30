# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "pillow", "scipy", "shapely"]
# ///
"""六菱驰野, an invented petrol SUV of about 2014: puts the parts together and saves the car.

uv run skills/make-car/examples/suv-2014/build.py car.glb
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # the folder of carkit.py

from math import pi

import numpy as np
from cabin import cabin
from carkit import VIEWS, Part, grid_faces, lathe, number_plate, pad, save, tube
from outside import NUMBER, badge, body, door_fl, door_rl, line, tailgate_lamps, wheel
from shape import FRONT, REAR, TRACK, TYRE, bonnet, glass_r, hatch_line, lamp_in, skin, twin

hood = Part("hood")
bonnet.onto(hood, "paint", grid=0.024, hem=0.02)
hatch = Part("hatch")
hatch_line.cut(glass_r, gap=0).cut(twin(lamp_in), gap=0.003).onto(
    hatch, "paint", grid=0.024, hem=0.026
)
hatch_line.cut(glass_r, gap=0.012).grow(-0.004).onto(hatch, "lining", depth=0.050, hem=0, back=True)
glass_r.grow(-0.002).onto(hatch, "dark_glass", depth=0.003, hem=0.046, hem_mat="rubber")
glass_r.ring(0.026).onto(hatch, "rubber", depth=0.0025, hem=0)
glass_r.ring(0.024, 0.02).onto(hatch, "lining", depth=0.051, hem=0, back=True)
hatch_line.ring(0.014, 0.034).onto(body, "lining", depth=0.056, hem=0, back=True)
hatch.join(tailgate_lamps.both())
lip = lambda x: np.stack(
    [
        np.r_[
            [
                p[1:]
                for p in skin.cast(
                    *VIEWS["top"](np.full(2, x), np.array([1.955, 1.965]) - 0.06 * (x / 0.56) ** 2)
                )
            ]
            + np.array([0, 0.004]),
            [
                [2.075 - 0.06 * (x / 0.56) ** 2, 1.552 - 0.030 * (x / 0.56) ** 2],
                [2.080 - 0.06 * (x / 0.56) ** 2, 1.538 - 0.030 * (x / 0.56) ** 2],
                [1.96 - 0.06 * (x / 0.56) ** 2, 1.505 - 0.03 * (x / 0.56) ** 2],
            ],
        ]
    ]
)[0]
xs = np.linspace(-0.555, 0.555, 40)
g = np.array([np.c_[np.full(5, x), lip(x)] for x in xs])
for a, b in ((0, 3), (2, 4), (3, 5)):
    hatch.add("paint", g[:, a:b].reshape(-1, 3), grid_faces(40, b - a))
for e in (0, -1):
    hatch.add("paint", g[e], [[0, 1, 4], [1, 2, 4], [2, 3, 4]])
hatch.join(
    pad("lamp_brake", (0.26, 0.012, 0.010), 5, 8).moved((0, 2.080, 1.545)),
    tube("chrome", line("rear", (-0.325, 0.945), (0.325, 0.945), lift=0.004), 0.009, 10),
    badge(0.044)
    .moved(turn=(-0.10, 0, pi))
    .moved((0, skin.cast(*VIEWS["rear"](np.array([0.0]), np.array([1.035])))[0][1] + 0.006, 1.035)),
)
w0 = skin.cast(*VIEWS["rear"](np.linspace(0, 0.30, 12), 1.185 + 0.012 * np.linspace(0, 1, 12)))
hatch.join(
    tube("trim", w0 + [0, 0.012, 0], 0.006, 6),
    lathe("trim", [(0.024, 0), (0.022, 0.02), (0.0005, 0.022)], 16, "Y")
    .moved(turn=(0, 0, pi))
    .moved(w0[0]),
)
hatch.join(number_plate(NUMBER, 2.292, 0.782))
body.build()
cabin.build()
for p, at_ in ((door_fl, (0.86, -0.805, 0.7)), (door_rl, (0.86, 0.255, 0.7))):
    p.build(at_)
    p.mirrored(p.name[:-1] + "r").build((-at_[0], *at_[1:]))
hood.build((0, -1.06, 1.06))
hatch.build((0, 1.90, 1.56))
for name, y in (("f", FRONT), ("r", REAR)):
    w = wheel()
    w.name = "wheel_" + name + "l"
    w.moved((TRACK, y, TYRE)).build((TRACK, y, TYRE))
    w.mirrored("wheel_" + name + "r").build((-TRACK, y, TYRE))
save(sys.argv[1])
