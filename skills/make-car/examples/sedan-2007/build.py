# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "pillow", "scipy", "shapely"]
# ///
"""丰原雅瑞, an invented petrol sedan of about 2007: puts the parts together and saves the car.

uv run skills/make-car/examples/sedan-2007/build.py car.glb
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # the folder of carkit.py

from cabin import cabin
from carkit import Part, number_plate, save, tube
from outside import NUMBER, badge_on, body, door_fl, door_rl, line, wheel
from shape import FRONT, REAR, TRACK, TYRE, bonnet, boot

hood = Part("hood")
bonnet.onto(hood, "paint", grid=0.024, hem=0.02)
badge_on(hood, "front", 0.772, 0.070)
hatch = Part("hatch")
boot.onto(hatch, "paint", grid=0.024, hem=0.02)
hatch.join(tube("chrome", line("rear", (-0.27, 0.853), (0.27, 0.853), lift=0.002), 0.009, 10))
hatch.join(number_plate(NUMBER, 2.300, 0.752))
badge_on(hatch, "rear", 0.945, 0.072)
body.build()
cabin.build()
for p, on_skin in ((door_fl, (0.83, -0.66, 0.6)), (door_rl, (0.83, 0.40, 0.6))):
    p.build(on_skin)
    p.mirrored(p.name[:-1] + "r").build((-on_skin[0], *on_skin[1:]))
hood.build((0, -0.93, 0.95))
hatch.build((0, 1.66, 1.04))
for name, y in (("f", FRONT), ("r", REAR)):
    w = wheel()
    w.name = "wheel_" + name + "l"
    w.moved((TRACK, y, TYRE)).build((TRACK, y, TYRE))
    w.mirrored("wheel_" + name + "r").build((-TRACK, y, TYRE))
save(sys.argv[1])
