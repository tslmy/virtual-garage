# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "pillow", "scipy", "shapely"]
# ///
"""永安小满, an invented electric city car of about 2026: puts the parts together and saves the car.

uv run skills/make-car/examples/ecity-2026/build.py car.glb
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # the folder of carkit.py

from cabin import cabin
from carkit import save
from outside import body, doors, hatch, hood, wheel
from shape import FRONT, REAR, TRACK, TYRE

# ---------- hang everything on its hinges ----------
body.build()
cabin.build()
for name, hinge in (("door_fl", (0.80, -0.745, 0.6)), ("door_rl", (0.83, 0.370, 0.6))):
    doors[name].build(hinge)
    doors[name].mirrored(name[:-1] + "r").build((-hinge[0], *hinge[1:]))
hood.build((0, -1.075, 0.985))
hatch.build((0, 1.392, 1.485))
for name, y in (("f", FRONT), ("r", REAR)):
    w = wheel()
    w.name = f"wheel_{name}l"
    w.moved((TRACK, y, TYRE)).build((TRACK, y, TYRE))
    w.mirrored(f"wheel_{name}r").build((-TRACK, y, TYRE))
save(sys.argv[1])
