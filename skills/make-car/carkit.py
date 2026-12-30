"""Builds a car out of formulas. No drawing by hand, no photos, no outside models.

1. The body is a formula f(points): below 0 inside the car, above 0 outside (a Skin).
2. A panel is an outline, drawn in a side, top, front or rear view and dropped onto the skin.
   Neighbours are cut from each other, so every shut line is an even gap.
3. Parts (seats, wheels, dash) are small solids: pad, tube, lathe, slab.

Axes as in Blender: nose at -Y, roof at +Z, the car's left at +X. Metres.
"""

from math import pi
from pathlib import Path

import bpy
import numpy as np
import shapely
import shapely.affinity
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
from scipy.interpolate import CubicSpline
from shapely.geometry import Polygon, box
from surfaces import KINDS, MATT, SHEET, finish, linear, picture


# ---------- formulas ----------
def smax(a, b, k):
    """The larger of two, with a soft corner k wide."""
    return np.maximum(a, b) + np.maximum(k - np.abs(a - b), 0) ** 3 / (6 * k * k)


def smin(a, b, k):
    return -smax(-a, -b, k)


def step(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def curve(*pts):
    return CubicSpline(*zip(*pts), bc_type="natural")


# ---------- the skin, and the views it is drawn from ----------
VIEWS = {  # a flat point (a, b) -> where the ray starts, which way it goes
    "side": lambda a, b: ((0 * a, a, b), (1, 0, 0)),
    "top": lambda a, b: ((a, b, 0 * a + 0.4), (0, 0, 1)),
    "front": lambda a, b: ((a, 0 * a - 1.2, b), (0, -1, 0)),
    "rear": lambda a, b: ((a, 0 * a + 0.9, b), (0, 1, 0)),
}


class Skin:
    def __init__(self, f):
        self.f = f

    def cast(self, start, way, reach=2.2, n=110):
        """Where rays from inside leave the car for the last time."""
        o, d = (np.stack(np.broadcast_arrays(*v), -1).astype(float) for v in (start, way))
        o, d = np.broadcast_arrays(o, d)
        at = lambda t: self.f(o + d * t[:, None])
        ts = np.linspace(0, reach, n)
        inside = np.stack([at(np.full(len(o), t)) < 0 for t in ts])
        last = n - 1 - np.argmax(inside[::-1], 0)
        lo = ts[last]
        hi = lo + ts[1]
        for _ in range(26):
            mid = (lo + hi) / 2
            i = at(mid) < 0
            lo, hi = np.where(i, mid, lo), np.where(i, hi, mid)
        return o + d * lo[:, None]

    def normal(self, p, e=2e-3):
        g = np.stack([self.f(p + e * u) - self.f(p - e * u) for u in np.eye(3)], -1)
        return g / np.linalg.norm(g, axis=1, keepdims=True)

    def draw(self, *lines):
        """Lines given as (view, [points]) run into each other and close to one outline on the skin."""
        out = []
        for view, pts in lines:
            pts = np.array(pts, float)
            t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
            n = max(2, int(t[-1] / 0.012))
            q = (
                CubicSpline(t, pts)
                if len(pts) > 2
                else lambda s, a=pts[0], b=pts[-1], end=t[-1]: a + (b - a) * s[:, None] / end
            )(np.linspace(0, t[-1], n))
            out.append(self.cast(*VIEWS[view](*q.T)))
        return np.concatenate(out)


class Chart:
    """A flat map of part of the skin. Panels are cut and filled on the map, then dropped back."""

    def __init__(self, there, back):
        self.there, self.back = there, back  # 3D -> flat, flat -> ray


def tilted(deg):  # from the side, looking up at it by so many degrees
    c, s = np.cos(deg * pi / 180), np.sin(deg * pi / 180)
    return Chart(
        lambda p: np.c_[p[:, 1], c * p[:, 2] - s * p[:, 0]],
        lambda a, b: ((-s * b, a, c * b), (c, 0 * a, s)),
    )


def flat():
    return Chart(lambda p: p[:, :2], VIEWS["top"])


def around(
    y0, way, r=0.9, rise=0.0
):  # wraps round the nose (way -1) or the tail (way 1); rise looks up at it, for a side that leans in
    return Chart(
        lambda p: np.c_[
            r * np.arctan2(p[:, 0], way * (p[:, 1] - y0)),
            p[:, 2] - rise * np.hypot(p[:, 0], p[:, 1] - y0),
        ],
        lambda a, b: ((0 * a, 0 * a + y0, b), (np.sin(a / r), way * np.cos(a / r), 0 * a + rise)),
    )


def over(y0, z0, way, r=0.9):  # rolls over the edge of the bonnet or the boot
    return Chart(
        lambda p: np.c_[p[:, 0], r * np.arctan2(way * (p[:, 1] - y0), p[:, 2] - z0)],
        lambda a, b: ((a, 0 * a + y0, 0 * a + z0), (0, way * np.sin(b / r), np.cos(b / r))),
    )


# ---------- meshes ----------
class Part:
    """Collects triangles by material and becomes one named object."""

    def __init__(self, name):
        self.name, self.bits = name, []

    def add(self, mat, v, f, n=None, uv=None):
        """uv says where each point lies in the picture of 'material:picture', from 0 to 1."""
        v, f = np.asarray(v, float), np.asarray(f, int)
        if n is None:  # smooth, by the size of the faces round a point
            fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
            n = np.zeros_like(v)
            for i in range(3):
                np.add.at(n, f[:, i], fn)
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        f = facing(v, f, n)
        SHEET.wanted.add(mat)
        self.bits.append((mat, v, f, n, uv, None))
        return self

    def mirrored(self, name):
        p = Part(name)
        m = np.array([-1, 1, 1])
        p.bits = [(k, v * m, f[:, ::-1], n * m, *more) for k, v, f, n, *more in self.bits]
        return p

    def both(self, start=0):  # adds the other side to the same part
        self.bits += self.mirrored("").bits[start:]
        return self

    def moved(self, by=(0, 0, 0), turn=(0, 0, 0)):
        r = np.eye(3)
        for a, axis in zip(turn, "XYZ"):
            r = np.array(Matrix.Rotation(a, 3, axis)) @ r
        self.bits = [(k, v @ r.T + by, f, n @ r.T, *more) for k, v, f, n, *more in self.bits]
        return self

    def join(self, *others):
        for o in others:
            self.bits += o.bits
        return self

    def build(self, origin=(0, 0, 0)):
        bits = [dressed(*b) for b in self.bits]
        mats = sorted({b[0] for b in bits})
        for m in mats:
            bpy.data.materials.get(m) or bpy.data.materials.new(m)
        at = np.cumsum([0] + [len(b[1]) for b in bits])
        v, normal, sheet, grain, light = (
            np.concatenate([b[i] for b in bits]) for i in (1, 3, 4, 5, 6)
        )
        f = np.concatenate([b[2] + a for b, a in zip(bits, at)])
        me = bpy.data.meshes.new(self.name)
        me.from_pydata((v - origin).tolist(), [], f.tolist())
        for m in mats:
            me.materials.append(bpy.data.materials[m])
        me.polygons.foreach_set(
            "material_index", np.concatenate([np.full(len(b[2]), mats.index(b[0])) for b in bits])
        )
        me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        for name, uv in (("sheet", sheet), ("grain", grain)):
            me.uv_layers.new(name=name).uv.foreach_set("vector", uv[f.ravel()].astype("f").ravel())
        me.color_attributes.new("shade", "FLOAT_COLOR", "POINT").data.foreach_set(
            "color", np.c_[light, light, light, np.ones(len(v))].astype("f").ravel()
        )
        me.normals_split_custom_set_from_vertices(normal.tolist())
        me.validate(clean_customdata=False)
        o = bpy.data.objects.new(self.name, me)
        o.location = origin
        bpy.context.scene.collection.objects.link(o)
        return o


def dressed(mat, v, f, n, uv=None, light=None):
    """One piece with its real material, its place on the sheet, its grain and its soft shadows."""
    name = mat.split(":")[0]
    light = np.ones(len(v)) if light is None else light
    if name not in MATT:
        return name, v, f, n, v[:, :2] * 0, v[:, :2] * 0, light
    kind = MATT[name][0]
    sheet = SHEET.uv(mat, v[:, :2] * 0 if uv is None else uv)
    side = np.abs(n[f].sum(1)).argmax(1)  # the grain is laid on from the side, the front or above
    pairs, back = np.unique(np.c_[f.ravel(), np.repeat(side, 3)], axis=0, return_inverse=True)
    i, side = pairs.T
    grain = np.choose(side[:, None], [v[i][:, [1, 2]], v[i][:, [0, 2]], v[i][:, [0, 1]]])
    grain = np.round(grain / KINDS[kind][0] * 128) / 128  # round numbers pack smaller
    return kind, v[i], back.reshape(-1, 3), n[i], sheet[i], grain, light[i]


def fill(poly, grid, rim=0):
    """Triangles over a flat outline: exact edges, an even grid inside, a thin row along the rim."""
    rings = [
        np.array(r.coords)[:-1]
        for g in (poly, poly.buffer(-rim) if rim else Polygon())
        for q in getattr(g, "geoms", [g])
        if not q.is_empty
        for r in (q.exterior, *q.interiors)
    ]
    x0, y0, x1, y1 = poly.bounds
    gx, gy = np.meshgrid(np.arange(x0, x1, grid), np.arange(y0, y1, grid * 0.87))
    gx[1::2] += grid / 2
    g = np.c_[gx.ravel(), gy.ravel()]
    g = g[shapely.contains_xy(poly.buffer(-max(rim, 0) - grid * 0.45), *g.T)]
    edges, n = [], 0
    for r in rings:
        edges += [(n + i, n + (i + 1) % len(r)) for i in range(len(r))]
        n += len(r)
    v, _, f, *_ = delaunay_2d_cdt(
        [Vector(p) for p in np.concatenate([*rings, g])], edges, [], 0, 1e-6
    )
    v = np.array([tuple(p) for p in v])
    f = np.array([t for t in f if len(t) == 3])
    c = v[f].mean(1)
    d = v[f] - v[f[:, 1]][:, None]
    area = np.abs(
        d[:, 0, 0] * d[:, 2, 1] - d[:, 0, 1] * d[:, 2, 0]
    )  # three points in a row make a flat triangle that would stand up as a flap on a curved skin
    return v, f[shapely.contains_xy(poly, *c.T) & (area > 1e-9)]


def facing(v, f, n):  # turns triangles so that they face the way of n
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    back = (fn * n[f].sum(1)).sum(1) < 0
    return np.where(back[:, None], f[:, ::-1], f)


def polys(shape, least=2e-4):
    return [
        p for p in getattr(shape, "geoms", [shape]) if p.geom_type == "Polygon" and p.area > least
    ]


class Panel:
    """A piece of skin with an outline."""

    GAP = 0.0022

    def __init__(self, skin, chart, shape):
        self.skin, self.chart, self.shape = skin, chart, shape

    @classmethod
    def drawn(cls, skin, chart, *lines, round=0.0):
        p = Polygon(chart.there(skin.draw(*lines))).buffer(0)
        return cls(skin, chart, p.buffer(-round).buffer(2 * round).buffer(-round) if round else p)

    def on(self, chart):  # the same outline on another map
        if chart is self.chart:
            return self.shape
        lift = lambda r: chart.there(self.skin.cast(*self.chart.back(*np.array(r.coords).T)))
        return shapely.union_all(
            [
                Polygon(lift(p.exterior), [lift(i) for i in p.interiors]).buffer(0)
                for p in polys(self.shape.segmentize(0.012))
            ]
        )

    def cut(self, *others, gap=None):
        gap = self.GAP if gap is None else gap
        return Panel(
            self.skin,
            self.chart,
            self.shape.difference(shapely.union_all([o.on(self.chart).buffer(gap) for o in others]))
            .buffer(-0.004)
            .buffer(0.004),
        )

    def keep(self, other, gap=0):
        return Panel(
            self.skin, self.chart, self.shape.intersection(other.on(self.chart).buffer(-gap))
        )

    def grow(self, by):
        return Panel(self.skin, self.chart, self.shape.buffer(by))

    def ring(self, inner, outer=0):
        return Panel(
            self.skin, self.chart, self.shape.buffer(outer).difference(self.shape.buffer(-inner))
        )

    def onto(
        self,
        part,
        mat,
        grid=0.035,
        depth=0.0,
        hem=0.014,
        hem_mat=None,
        hem_way=None,
        rim=0.0025,
        back=False,
        seam=None,
    ):
        """Adds the panel to a part. depth sinks it into the car, hem folds its edge inwards, back turns it to face the cabin.
        seam (a flat shape) is where it runs on into the next panel, with no gap to see."""
        for poly in polys(self.shape):
            poly = poly.simplify(0.0003).segmentize(0.02)
            v, f = fill(poly, grid, rim if hem else 0)
            p = self.skin.cast(*self.chart.back(*v.T))
            n = self.skin.normal(p)
            edge = np.array(shapely.distance(shapely.points(v), poly.boundary) < 1e-5)
            if seam is not None:
                edge &= ~shapely.dwithin(shapely.points(v), seam, 0.003)
            q = (
                p
                - n
                * ((depth(p) if callable(depth) else depth) + edge * (rim * 0.6 if hem else 0))[
                    :, None
                ]
            )
            s = -1 if back else 1
            x0, y0, x1, y1 = self.shape.bounds
            part.add(mat, q, f, s * n, (v - (x0, y0)) / (x1 - x0, y1 - y0))
            if not hem:
                continue
            for r in (poly.exterior, *poly.interiors):
                a = np.array(r.coords)
                p = self.skin.cast(*self.chart.back(*a.T))
                n = self.skin.normal(p)
                q = p - n * (
                    depth
                    + rim
                    * 0.6
                    * (
                        1
                        if seam is None
                        else ~shapely.dwithin(shapely.points(a), seam, 0.003)[:, None]
                    )
                )
                way = -n if hem_way is None else np.broadcast_to(hem_way, n.shape)
                t = np.gradient(q, axis=0)
                out = np.cross(t, way)
                k = len(q)
                i = np.arange(k - 1)
                f = np.r_[np.c_[i, i + 1, i + k], np.c_[i + 1, i + k + 1, i + k]]
                part.add(hem_mat or mat, np.r_[q, q + way * hem], f, np.r_[out, out])
        return self


# ---------- small solids ----------
def grid_faces(a, b, wrap=False):
    i, j = np.meshgrid(np.arange(a - 1), np.arange(b if wrap else b - 1), indexing="ij")
    i, j = i.ravel(), j.ravel()
    k = (j + 1) % b
    return np.r_[
        np.c_[i * b + j, i * b + k, (i + 1) * b + j],
        np.c_[i * b + k, (i + 1) * b + k, (i + 1) * b + j],
    ]


def lathe(mat, profile, n=48, axis="X", part=None):
    """Turns (radius, along) points round an axis."""
    pr = np.array(profile, float)
    a = np.linspace(0, 2 * pi, n, endpoint=False)
    v = np.stack(
        [np.broadcast_to(pr[:, 1:], (len(pr), n)), pr[:, :1] * np.cos(a), pr[:, :1] * np.sin(a)], -1
    ).reshape(-1, 3)
    if axis != "X":
        v = v[:, [1, 0, 2]] * [1, -1, 1] if axis == "Y" else v[:, [1, 2, 0]]
    return (part or Part("")).add(mat, v, grid_faces(len(pr), n, True))


def tube(mat, pts, r, n=10, closed=False):
    """A round bar along a line. r: one radius, or one for each point."""
    p = np.array(pts, float)
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    u = np.cross(t, [0.13, 0.21, 0.97])
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(t, u)
    a = np.linspace(0, 2 * pi, n, endpoint=False)
    ring = (u[:, None] * np.cos(a)[:, None] + w[:, None] * np.sin(a)[:, None]) * np.broadcast_to(
        r, len(p)
    )[:, None, None]
    v = (p[:, None] + ring).reshape(-1, 3)
    f = grid_faces(len(p), n, True)
    if closed:
        k = (len(p) - 1) * n
        j = np.arange(n)
        f = np.r_[f, np.c_[k + j, k + (j + 1) % n, j], np.c_[k + (j + 1) % n, (j + 1) % n, j]]
    return Part("").add(mat, v, f)


def pad(mat, size, power=5, n=9, shape=None):
    """A stuffed box: a cube pulled towards a ball (power 2 is a ball, 9 nearly a box). shape(v) bends it further.
    A picture goes on its upper side (+Z)."""
    if ":" in mat:
        whole = pad("", size, power, n, shape)
        _, v, f, normal, *_ = whole.bits[0]
        uv = np.stack(np.meshgrid(*[np.linspace(0, 1, n)] * 2, indexing="ij"), -1).reshape(-1, 2)
        top, k = slice(n * n, 2 * n * n), len(f) // 6  # the second of the six sides looks up
        return (
            Part("")
            .add(mat, v, np.r_[f[:k], f[2 * k :]], normal)
            .add(mat, v[top], f[k : 2 * k] - n * n, normal[top], uv)
        )
    s = np.linspace(-1, 1, n)
    vs, fs = [], []
    for ax in range(3):
        for sg in (-1, 1):
            a, b = np.meshgrid(s, s, indexing="ij")
            c = np.stack([a, b, a * 0 + sg], -1).reshape(-1, 3)[:, np.roll([0, 1, 2], ax)]
            fs.append(facing(c, grid_faces(n, n), c) + len(vs) * n * n)
            vs.append(c)
    v = np.concatenate(vs)
    v = v / (np.abs(v) ** power).sum(1, keepdims=True) ** (1 / power)
    nn = np.sign(v) * np.abs(v) ** (power - 1) / np.array(size)
    v = v * np.array(size) / 2
    if shape is None:
        return Part("").add(mat, v, np.concatenate(fs), nn)
    e = 1e-3
    tw = shape(v.copy())  # bent: take the normal from two bent neighbours
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    u = np.cross(nn, [0.3, 0.5, 0.81])
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(nn, u)
    return Part("").add(
        mat, tw, np.concatenate(fs), np.cross(shape(v + e * u) - tw, shape(v + e * w) - tw)
    )


def upright(mat, length, height, thick, power=6):
    """A pad on the left door, its picture towards the seats."""
    return pad(mat, (length, height, thick), power).moved(turn=(pi / 2, 0, -pi / 2))


def slab(mat, outline, thick, grid=1.0):
    """A flat plate in X-Z with an outline (or shapely shape), its face towards -Y. A picture fills the face."""
    part = Part("")
    outline = outline if hasattr(outline, "geom_type") else Polygon(outline)
    x0, y0, x1, y1 = outline.bounds
    for p in polys(outline, 1e-7):
        v, f = fill(p, grid)
        v3 = np.c_[v[:, 0], 0 * v[:, 0], v[:, 1]]
        n = np.tile([0.0, -1, 0], (len(v), 1))
        part.add(mat, v3, f, n, (v - (x0, y0)) / (x1 - x0, y1 - y0))
        for r in (p.exterior, *p.interiors):
            a = np.array(r.coords)
            k = len(a)
            q = np.c_[a[:, 0], 0 * a[:, 0], a[:, 1]]
            t = np.gradient(q, axis=0)
            out = np.cross([0, 1, 0], t)
            i = np.arange(k - 1)
            part.add(
                mat,
                np.r_[q, q + [0, thick, 0]],
                np.r_[np.c_[i, i + 1, i + k], np.c_[i + 1, i + k + 1, i + k]],
                np.r_[out, out],
            )
    return part


def cheeks(mat, side_view, x):
    """Two flat pieces, drawn from the side as (y, z), that close the ends of a dashboard."""
    return slab(mat, side_view, 0.002).moved((0, 0, 0), (0, 0, pi / 2)).moved((x, 0, 0)).both()


rounded_rect = lambda w, h, r=0.008: (
    box(-w / 2, -h / 2, w / 2, h / 2).buffer(-r).buffer(r)
)  # a rectangle with round corners


# ---------- number plates ----------
# Noto Sans CJK, which comes with Blender
FONTS = Path(bpy.utils.system_resource("DATAFILES", path="fonts"))
PLATE_FONT = ImageFont.truetype(str(FONTS / "Noto Sans CJK Regular.woff2"), 400)


def letter(char, w, h, fatter):
    """One character as a mask, squeezed to h high and at most w wide, its lines a little fatter."""
    im = Image.new("L", (600, 600))
    ImageDraw.Draw(im).text((300, 300), char, 255, PLATE_FONT, anchor="mm")
    im = im.crop(im.getbbox())
    zero = PLATE_FONT.getbbox("0")
    thin = min(w, round(w * im.width / (zero[2] - zero[0]))) - fatter, h - fatter
    out = Image.new("L", (w, h))
    out.paste(im.resize(thin), ((w - thin[0]) // 2, fatter // 2))
    return out.filter(ImageFilter.MaxFilter(fatter + 1))


def number_plate(number, y, z, lean=0):
    """A number plate at (0, y, z) that faces away from the car, in the sizes of the standard GA 36-2018.

    "江C36172" is blue. One character more, as in "江CD27350", makes it the green one of electric cars.
    """
    green = len(number) == 8
    w, wide, gap, middle, edge, line = (
        (480, 43, 9, 49, 2, 4) if green else (440, 45, 12, 34, 1.5, 3)
    )
    ink = "#141516" if green else "#f4f5f5"

    @picture(number, w, 140, "#15409a", fine=1.5)
    def draw(pen, w, h):
        if green:  # from nearly white at the top to green
            fade = ImageOps.colorize(Image.linear_gradient("L"), "#f0f8f2", "#62c48e")
            pen._image.paste(fade.resize(pen._image.size))
        pen.block(edge, edge, w - 2 * edge, h - 2 * edge, 10 - edge, None, ink, line)
        x = 15.5
        for i, char in enumerate(number):
            cell = wide if i else 45
            pen.bitmap(
                pen._big([x, 25]), letter(char, cell * pen.BIG, 90 * pen.BIG, 4 * pen.BIG), ink
            )
            x += cell + (middle if i == 1 else gap)
        if not green:
            pen.disc(134.5, 70, 5, ink)
        for i in range(4):  # screws
            pen.disc(w / 2 + (112.5, -112.5)[i % 2], (12.5, 127.5)[i // 2], 6, "#c4c7c9", "#7d8083")

    outline = rounded_rect(w / 1000, 0.14, 0.010)
    return (
        slab("print:" + number, outline, 0.004)
        .join(slab("trim", outline.buffer(0.007), 0.02).moved((0, 0.002, 0)))
        .moved((0, y, z), (lean, 0, pi if y > 0 else 0))
    )


# ---------- materials, saving ----------
def material(name, color, metal=0.0, rough=0.5, alpha=1.0, coat=0.0, glow=None, shine=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"].inputs
    b["Base Color"].default_value = (*linear(color), 1)
    b["Metallic"].default_value = metal
    b["Roughness"].default_value = rough
    b["Alpha"].default_value = alpha
    b["Coat Weight"].default_value = coat
    b["Coat Roughness"].default_value = 0.04
    if glow:
        b["Emission Color"].default_value = (*glow, 1)
        b["Emission Strength"].default_value = shine
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


def spot(name, at):
    o = bpy.data.objects.new(name, None)
    o.location = at
    bpy.context.scene.collection.objects.link(o)


def save(path):
    finish()
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_animations=False,
        export_image_format="WEBP",
        export_image_quality=82,
    )
    tri = {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"}
    print(sum(tri.values()), "triangles", tri)
