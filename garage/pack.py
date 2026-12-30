# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy"]
# ///
"""Puts the shape of the garage and its light into one file, for pack.mjs to make small:   npm run garage"""

import base64
import json
import sys
from pathlib import Path

import numpy as np
from shape import TUBES, build_garage

NUMBER_TYPES = {"int8": 5120, "uint8": 5121, "int16": 5122, "uint32": 5125}


class Gltf:
    def __init__(self):
        self.data = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": []}]}
        for name in ("nodes", "meshes", "accessors", "bufferViews", "buffers"):
            self.data[name] = []

    def append(self, name, item):
        self.data[name].append(item)
        return len(self.data[name]) - 1

    def add_numbers(self, numbers, **more):
        content = base64.b64encode(numbers.tobytes()).decode()
        uri = f"data:application/octet-stream;base64,{content}"
        buffer = self.append("buffers", {"byteLength": numbers.nbytes, "uri": uri})
        view = self.append("bufferViews", {"buffer": buffer, "byteLength": numbers.nbytes})
        accessor = {
            "bufferView": view,
            "componentType": NUMBER_TYPES[numbers.dtype.name],
            "count": len(numbers),
            "type": f"VEC{numbers.shape[1]}" if numbers.ndim > 1 else "SCALAR",
        }
        return self.append("accessors", accessor | more)

    def add_node(self, name, primitive, **more):
        mesh = self.append("meshes", {"primitives": [primitive]})
        node = self.append("nodes", {"name": name, "mesh": mesh} | more)
        self.data["scenes"][0]["nodes"].append(node)


def main():
    light = np.load(Path(__file__).with_name("light.npz"))
    points, normals, colors, triangles, _, part_of = build_garage()
    if len(points) != len(light["room"]):
        sys.exit("车库的形状变了，光也要重算：uv run garage/light.py")

    gltf = Gltf()

    def add_light(values):
        groups = values[:, :4].copy(), values[:, 4:].copy()
        names = "_LITA", "_LITB"
        return {n: gltf.add_numbers(g, normalized=True) for n, g in zip(names, groups)}

    millimetres = np.round(points * 1000).astype("i2")
    range_ = {"min": millimetres.min(0).tolist(), "max": millimetres.max(0).tolist()}
    normals = np.round(normals * 127).astype("i1")
    attributes = {
        "POSITION": gltf.add_numbers(millimetres, **range_),
        "NORMAL": gltf.add_numbers(normals, normalized=True),
        "_TINT": gltf.add_numbers(colors.astype("u1"), normalized=True),
        **add_light(light["room"]),
    }
    for part in ("main", "opp", "left", "over", "rim"):
        indices = gltf.add_numbers(triangles[part_of == part].astype("u4").ravel())
        primitive = {"attributes": attributes, "indices": indices}
        gltf.add_node(part, primitive, scale=[0.001] * 3)

    # No shape for the floor, only its light, and what the page has to know about the lamps.
    extras = {
        "size": light["floor_size"].tolist(),
        "tubes": [[group, round(x, 3), z] for group, x, z in TUBES],
    }
    points_only = {"attributes": add_light(light["floor"]), "mode": 0}
    gltf.add_node("floor", points_only, extras=extras)
    Path(sys.argv[1]).write_text(json.dumps(gltf.data))


main()
