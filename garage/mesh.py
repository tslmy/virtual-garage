"""Collects flat pieces, boxes and pipes into one list of points, cut small enough to carry their light at the corners."""

import numpy as np


class Mesh:
    def __init__(self):
        self.points = []
        self.normals = []
        self.colors = []
        self.triangles = []
        self.probes = []  # where the light of each point is measured: a little in from the edges
        self.parts = []  # for each piece: the part of the garage it belongs to, and how many triangles it has
        self.count = 0

    def _add(self, points, normals, color, triangles, probes, part):
        self.points.append(points)
        self.normals.append(normals)
        self.colors.append(np.tile(color, (len(points), 1)))
        self.triangles.append(triangles + self.count)
        self.probes.append(probes)
        self.parts.append((part, len(triangles)))
        self.count += len(points)

    def flat(self, corner, u, v, color, part, step=0.3, flip=False):
        """A flat piece from a corner along two edges, in squares of about one step. It faces the way of u x v."""
        corner, u, v = (np.array(vector, float) for vector in (corner, u, v))
        lengths = np.linalg.norm(u), np.linalg.norm(v)
        columns, rows = (max(1, int(np.ceil(length / step))) for length in lengths)
        normal = np.cross(u, v) / np.linalg.norm(np.cross(u, v)) * (-1 if flip else 1)

        shares = np.linspace(0, 1, columns + 1), np.linspace(0, 1, rows + 1)
        a, b = np.meshgrid(*shares, indexing="ij")
        place = lambda a, b: (corner + a[..., None] * u + b[..., None] * v).reshape(-1, 3)
        points = place(a, b)
        edge_a = min(0.035 / lengths[0], 0.3 / columns)
        edge_b = min(0.035 / lengths[1], 0.3 / rows)
        probes = place(np.clip(a, edge_a, 1 - edge_a), np.clip(b, edge_b, 1 - edge_b))

        i, j = np.meshgrid(np.arange(columns), np.arange(rows), indexing="ij")
        first = (i * (rows + 1) + j).ravel()
        next_column = first + rows + 1
        halves = [first, next_column, next_column + 1], [first, next_column + 1, first + 1]
        triangles = np.stack([np.stack(half, 1) for half in halves], 1).reshape(-1, 3)
        if flip:
            triangles = triangles[:, [0, 2, 1]]
        self._add(points, np.tile(normal, (len(points), 1)), color, triangles, probes, part)

    def box(self, x, y, z, color, part, step=0.35, without=""):
        """A box between two values of x, y and z. without: sides that nobody sees, such as '-y +x'."""
        (x0, x1), (y0, y1), (z0, z1) = x, y, z
        along_x, along_y, along_z = (x1 - x0, 0, 0), (0, y1 - y0, 0), (0, 0, z1 - z0)
        sides = {
            "+x": ((x1, y0, z0), along_y, along_z),
            "-x": ((x0, y0, z0), along_z, along_y),
            "+y": ((x0, y1, z0), along_z, along_x),
            "-y": ((x0, y0, z0), along_x, along_z),
            "+z": ((x0, y0, z1), along_x, along_y),
            "-z": ((x0, y0, z0), along_y, along_x),
        }
        for side, (corner, u, v) in sides.items():
            if side not in without.split():
                self.flat(corner, u, v, color, part, step)

    def pipe(self, start, end, radius, color, part, sides=10, step=0.9):
        start, end = np.array(start, float), np.array(end, float)
        length = np.linalg.norm(end - start)
        way = (end - start) / length
        across = np.cross(way, (0, 1, 0) if abs(way[1]) < 0.9 else (1, 0, 0))
        across /= np.linalg.norm(across)
        angles = np.linspace(0, 2 * np.pi, sides, endpoint=False)[:, None]
        ring = np.cos(angles) * across + np.sin(angles) * np.cross(way, across)

        pieces = max(1, int(np.ceil(length / step)))
        middles = start + np.linspace(0, length, pieces + 1)[:, None] * way
        points = (middles[:, None] + radius * ring[None]).reshape(-1, 3)

        i, j = (index.ravel() for index in np.mgrid[:pieces, :sides])
        here, beside = i * sides + j, i * sides + (j + 1) % sides
        halves = [here, beside, beside + sides], [here, beside + sides, here + sides]
        triangles = np.stack([np.stack(half, 1) for half in halves], 1).reshape(-1, 3)
        normals = np.tile(ring, (pieces + 1, 1))
        self._add(points, normals, color, triangles, points, part)

    def finish(self):
        """Everything joined: points, normals, colours, triangles, probes, and the part of each triangle."""
        lists = self.points, self.normals, self.colors, self.triangles, self.probes
        part_of = np.repeat([name for name, _ in self.parts], [count for _, count in self.parts])
        return *(np.concatenate(values) for values in lists), part_of
