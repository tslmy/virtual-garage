# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "pillow", "scipy", "shapely"]
# ///
"""南风 E520, an invented electric sedan of about 2021: puts the parts together and saves the car.

uv run skills/make-car/examples/esedan-2021/build.py car.glb
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # the folder of carkit.py

from cabin import cabin
from carkit import save
from outside import body, door_fl, door_rl, hatch, hood, wheel
from shape import FRONT, REAR, TRACK, TYRE

body.build()
cabin.build()
for p, hinge in ((door_fl, (0.870, -0.740, 0.6)), (door_rl, (0.870, 0.453, 0.6))):
    p.build(hinge)
    p.mirrored(p.name[:-1] + "r").build((-hinge[0], *hinge[1:]))
hood.build((0, -1.035, 0.965))
hatch.build((0, 1.935, 1.070))
for name, y in (("f", FRONT), ("r", REAR)):
    w = wheel()
    w.name = "wheel_" + name + "l"
    w.moved((TRACK, y, TYRE)).build((TRACK, y, TYRE))
    w.mirrored("wheel_" + name + "r").build((-TRACK, y, TYRE))
save(sys.argv[1])
