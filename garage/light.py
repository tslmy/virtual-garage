# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "scipy"]
# ///
"""Works out the light in the garage with Blender, about ten minutes:   uv run garage/light.py

For each point of the walls, and for a grid over the floor, it asks how much light each of the six groups of lamps
throws there, bounces included. The page adds the six up, so it can switch the groups one at a time.
"""

import sys
from pathlib import Path

import bpy
import numpy as np
from scipy.spatial import cKDTree
from shape import (
    BACK,
    CEILING,
    FRONT,
    LANE,
    LEFT,
    PILLAR_ROWS,
    PILLAR_WIDTH,
    PILLARS,
    RIGHT,
    TUBES,
    around,
    build_garage,
    rgb,
)

SAMPLES = int(sys.argv[1]) if len(sys.argv) > 1 else 300  # fewer are faster, and grainy
GROUPS = 6
MOST_LIGHT = 1.4  # what 255 stands for in the file, also in src/room.js
LANE_COLOR, BAY_COLOR = rgb("4a5054"), rgb("567a6c")
scene = None


def to_blender(points):
    """In Blender z is up."""
    x, y, z = np.moveaxis(np.asarray(points, float), -1, 0)
    return np.stack([x, -z, y], -1)


# ---------- where the light is measured ----------


def choose_spots(points, normals):
    """All points of the garage, then the grid over the floor. Returns the places and which way they face."""
    xs = np.linspace(LEFT + 0.03, RIGHT - 0.03, 170)
    zs = np.linspace(BACK + 0.03, FRONT - 0.03, 120)
    x, z = np.meshgrid(xs, zs)
    floor = np.stack([x, np.zeros_like(x), z], -1).reshape(-1, 3)
    up = np.tile([0.0, 1, 0], (len(floor), 1))
    return np.concatenate([points, floor]), np.concatenate([normals, up]), x.shape


def find_buried(places):
    """Spots inside a pillar, a beam or the air duct, where it is dark."""
    solids = [
        ((LEFT, RIGHT), (CEILING - 0.36, CEILING + 0.1), around(z, 0.17))
        for z in (-0.05, LANE + 0.05)
    ]
    solids.append(((LEFT, RIGHT), (2.62, 2.96), (-4.75, -3.85)))
    half = PILLAR_WIDTH / 2
    for x in PILLARS:
        solids += [(around(x, half), (0, CEILING), around(z, half)) for z in PILLAR_ROWS.values()]
        solids.append((around(x, 0.2), (CEILING - 0.42, CEILING + 0.1), (BACK, FRONT)))
    buried = np.zeros(len(places), bool)
    for solid in solids:
        low, high = np.array(solid).T
        buried |= ((places > low) & (places < high)).all(1)
    return buried


# ---------- the scene ----------


def add_mesh(name, points, triangles, material, colors=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(to_blender(points).tolist(), [], np.asarray(triangles).tolist())
    if colors is not None:
        values = np.c_[(np.asarray(colors) / 255) ** 2.2, np.ones(len(points))]
        color = data.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
        color.data.foreach_set("color", values.astype("f").ravel())
    data.materials.append(material)
    thing = bpy.data.objects.new(name, data)
    scene.collection.objects.link(thing)
    return thing


def create_material(name, painted):
    """A dull surface, either in the colours of its points or light grey."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    surface = nodes.new("ShaderNodeBsdfDiffuse")
    links.new(surface.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
    if painted:
        paint = nodes.new("ShaderNodeVertexColor")
        paint.layer_name = "paint"
        links.new(paint.outputs[0], surface.inputs[0])
    else:
        surface.inputs[0].default_value = 0.8, 0.8, 0.8, 1
    return material


def add_floor(material):
    for near, far, color in [
        (BACK, 0, BAY_COLOR),
        (0, LANE, LANE_COLOR),
        (LANE, FRONT, BAY_COLOR),
    ]:
        corners = [(LEFT, 0, near), (LEFT, 0, far), (RIGHT, 0, far), (RIGHT, 0, near)]
        add_mesh("floor", corners, [(0, 1, 2), (0, 2, 3)], material, [color] * 4)


def add_probes(places, normals):
    """A tiny triangle at each spot catches the light there. The rest of the scene doesn't see it."""
    helper = np.where(np.abs(normals[:, 1:2]) < 0.9, [[0.0, 1, 0]], [[1.0, 0, 0]])
    side = np.cross(normals, helper)
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    other = np.cross(normals, side)
    size = 0.006
    corners = [
        places + size * side,
        places + size * (-0.5 * side + 0.87 * other),
        places + size * (-0.5 * side - 0.87 * other),
    ]
    points = np.stack(corners, 1).reshape(-1, 3)
    triangles = np.arange(len(points)).reshape(-1, 3)
    probes = add_mesh("probes", points, triangles, create_material("probe", painted=False))
    # One kind of ray, which nothing here uses, stays on: Blender leaves out what no ray can see.
    for ray in ("camera", "diffuse", "glossy", "shadow", "volume_scatter"):
        setattr(probes, f"visible_{ray}", False)
    return probes


def add_lamp(group, place, size, watts, facing_up=False):
    data = bpy.data.lights.new("lamp", "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y = size
    data.energy = watts
    lamp = bpy.data.objects.new("lamp", data)
    lamp.location = to_blender(place)
    lamp.rotation_euler.x = np.pi if facing_up else 0
    scene.collection.objects.link(lamp)
    return group, lamp


def add_lamps():
    lamps = []
    for group, x, z in TUBES:
        lamps.append(add_lamp(group, (x, 2.70, z), (1.2, 0.09), 34))
        lamps.append(add_lamp(group, (x, 2.80, z), (1.2, 0.16), 7, facing_up=True))
    lamps.append(add_lamp(5, (RIGHT + 1.2, 2.33, 2.95), (1.6, 1.8), 46))  # the lift lobby
    lamps.append(add_lamp(5, (-9.0, 2.5, -5.0), (0.3, 0.2), 1.5))  # over the electric box
    return lamps


# ---------- measuring ----------


def prepare_blender():
    global scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 6
    scene.cycles.caustics_reflective = False
    bake = scene.render.bake
    bake.use_pass_direct = bake.use_pass_indirect = True
    bake.use_pass_color = False
    bake.target = "VERTEX_COLORS"


def measure(probes, lamps):
    """The light at each probe, one row for each group of lamps."""
    layer = probes.data.color_attributes.new("light", "FLOAT_COLOR", "CORNER")
    probes.data.color_attributes.active_color = layer
    bpy.context.view_layer.objects.active = probes
    probes.select_set(True)
    rows = []
    for group in range(GROUPS):
        for its_group, lamp in lamps:
            lamp.hide_render = its_group != group
        bpy.ops.object.bake(type="DIFFUSE")
        layer = probes.data.color_attributes["light"]
        values = np.empty(len(layer.data) * 4, "f")
        layer.data.foreach_get("color", values)
        rows.append(values.reshape(-1, 3, 4)[..., :3].mean((1, 2)))
        print(f"group {group}: up to {rows[-1].max():.2f}", flush=True)
    return np.array(rows)


def main():
    points, normals, colors, triangles, spots, _ = build_garage()
    places, facing, floor_size = choose_spots(spots, normals)
    places += facing * 0.004  # just off the surface
    prepare_blender()
    painted = create_material("painted", painted=True)
    add_mesh("garage", points, triangles, painted, colors)
    add_floor(painted)
    light = measure(add_probes(places, facing), add_lamps())

    # A buried spot takes the light of the nearest free one that faces the same way.
    buried = find_buried(places)
    likeness = np.c_[places, facing * 3]
    _, nearest = cKDTree(likeness[~buried]).query(likeness[buried])
    light[:, buried] = light[:, ~buried][:, nearest]

    # Square roots keep the dark steps fine.
    stored = np.round(255 * np.sqrt(np.clip(light / MOST_LIGHT, 0, 1))).astype("u1").T
    room, floor = np.split(stored, [len(points)])
    file = Path(__file__).with_name("light.npz")
    np.savez_compressed(file, room=room, floor=floor, floor_size=floor_size[::-1])


main()
