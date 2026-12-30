"""What the matt and glossy surfaces of a car look like close up: grains that repeat, and drawn pictures (dials, buttons, seams).

One car uses four small repeating bump pictures and one sheet with all its drawings. Colours and soft shadows
are kept in the corners of the triangles, so that a hundred differently coloured pieces need only a few materials.
"""

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

# name: (size of one repeat in metres, strength of the bumps, roughness)
KINDS = {
    "leather": (0.090, 0.55, 0.62),
    "plastic": (0.050, 0.35, 0.60),
    "cloth": (0.048, 0.80, 0.95),
    "carpet": (0.060, 1.00, 1.00),
    "gloss": (1, 0, 0.18),
    "lit": (1, 0, 0.12),
}
MATT = {}  # colour name: (kind, linear colour)


def linear(rgb):
    rgb = np.asarray(
        [int(rgb[i : i + 2], 16) / 255 for i in (1, 3, 5)] if isinstance(rgb, str) else rgb
    )
    return np.where(rgb < 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)


def surface(name, color, kind):
    """Names a colour on one of the KINDS. 'name:picture' then shows that picture on it, tinted by the colour."""
    MATT[name] = (kind, linear(color))


# ---------- grains ----------
def heights(kind, n=256):
    """A height picture that repeats without a seam."""
    rnd = np.random.default_rng(7)
    y, x = np.mgrid[0:n, 0:n] / n

    def noise(s):
        a = gaussian_filter(rnd.normal(size=(n, n)), s, mode="wrap")
        return a / a.std()

    if kind == "leather":  # small cushions between creases
        cells = cKDTree(rnd.random((1500, 2)), boxsize=1)
        d, _ = cells.query(np.c_[x.ravel(), y.ravel()] % 1, 2)
        return np.minimum((d[:, 1] - d[:, 0]).reshape(n, n) * n / 5, 1) ** 0.6 + 0.05 * noise(1)
    if kind == "plastic":
        return 0.25 * noise(1.6)
    if kind == "cloth":  # threads over and under each other
        t = 32 * np.pi
        over = np.sign(np.sin(t * x) * np.sin(t * y))
        return 0.5 * np.where(
            over > 0, np.abs(np.sin(t * x)), np.abs(np.sin(t * y))
        ) + 0.05 * noise(1)
    return 0.6 * noise(1.3) + 0.4 * noise(3)


def bumps(kind):
    h = heights(kind) * 2.2
    slope = [(np.roll(h, 1, a) - np.roll(h, -1, a)) / 2 for a in (1, 0)]
    n = np.dstack([slope[0], slope[1], np.ones_like(h)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) / 2 + 0.5


# ---------- the sheet of drawings ----------
class Sheet:
    """All drawings and plain colours of a car side by side in one image, the tall ones first."""

    size, edge = (2048, 1024), 2

    def __init__(self):
        self.drawings, self.wanted, self.places = (
            {"": Image.new("RGB", (16, 16), "white")},
            set(),
            {},
        )

    def tinted(self, mat):
        name, _, drawing = mat.partition(":")
        rgb = linear(np.asarray(self.drawings[drawing]) / 255) * MATT[name][1]
        rgb = np.where(rgb < 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
        return Image.fromarray((rgb * 255 + 0.5).astype("u1"))

    def arrange(self):
        self.image, e = Image.new("RGB", self.size), self.edge
        x = y = row = 0
        ready = [
            (mat, self.tinted(mat)) for mat in sorted(self.wanted) if mat.split(":")[0] in MATT
        ]
        for mat, im in sorted(ready, key=lambda r: -r[1].height):
            w, h = im.width + 2 * e, im.height + 2 * e
            if x + w > self.size[0]:
                x, y, row = 0, y + row, 0
            if y + h > self.size[1]:
                raise ValueError(f"no room left on the sheet for {mat}")
            self.image.paste(im.resize((w, h)), (x, y))  # keeps the neighbours from showing
            self.image.paste(im, (x + e, y + e))
            self.places[mat] = x + e, y + e, *im.size
            x, row = x + w, max(row, h)

    def uv(self, mat, uv):
        """From 0..1 inside a drawing to its place on the sheet."""
        self.places or self.arrange()
        x, y, w, h = self.places[mat]
        uv = np.clip(uv, 0.5 / w, 1 - 0.5 / w) if ":" in mat else uv * 0 + 0.5
        return np.c_[x + uv[:, 0] * w, self.size[1] - y - h + uv[:, 1] * h] / self.size


SHEET = Sheet()


class Pen(ImageDraw.ImageDraw):
    """Draws three times too large, in units of the finished picture, so that edges come out soft."""

    BIG = 3

    def _big(self, xy):
        return (np.array(xy, float) * self.BIG).ravel().tolist()

    def path(self, xy, fill, width=1):
        self.line(self._big(xy), fill, max(1, round(width * self.BIG)), joint="curve")

    def shape(self, xy, fill):
        self.polygon(self._big(xy), fill)

    def disc(self, x, y, r, fill=None, outline=None, width=1):
        self.ellipse(
            self._big([x - r, y - r, x + r, y + r]), fill, outline, round(width * self.BIG)
        )

    def bow(self, x, y, r, start, end, fill, width=1):
        self.arc(self._big([x - r, y - r, x + r, y + r]), start, end, fill, round(width * self.BIG))

    def block(self, x, y, w, h, r=0, fill=None, outline=None, width=1):
        self.rounded_rectangle(
            self._big([x, y, x + w, y + h]), r * self.BIG, fill, outline, round(width * self.BIG)
        )

    def word(self, x, y, text, size, fill):
        self.text(
            self._big([x, y]), text, fill, ImageFont.load_default(size * self.BIG), anchor="mm"
        )

    def stitches(self, xy, fill="#fff", shade="#777", step=7, width=1.4):
        """A sewn seam: a groove with dashes of thread beside it."""
        p = np.array(xy, float)
        t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        at = lambda s: np.c_[np.interp(s, t, p[:, 0]), np.interp(s, t, p[:, 1])]
        self.path(p, shade, width * 1.6)
        for s in np.arange(step / 2, t[-1], step):
            self.path(at(np.array([s, s + step * 0.6])), fill, width)


def picture(name, w, h, ground="#fff", fine=2):
    """@picture('dials', 300, 100) puts what the function draws with its pen on the sheet, fine times as large."""

    def draw(function):
        image = Image.new("RGB", (w * Pen.BIG, h * Pen.BIG), ground)
        function(Pen(image), w, h)
        SHEET.drawings[name] = image.resize((round(w * fine), round(h * fine)), Image.LANCZOS)
        return function

    return draw


# ---------- soft shadows ----------
def shade(parts, among, reach=0.30, rays=28, darkest=0.30):
    """Darkens the matt pieces of parts where the pieces of among stand close by."""
    solid = [b for p in among for b in p.bits if b[0].split(":")[0] not in ("glass", "clear")]
    at = np.cumsum([0] + [len(b[1]) for b in solid])
    tree = BVHTree.FromPolygons(
        np.concatenate([b[1] for b in solid]).tolist(),
        np.concatenate([b[2] + a for b, a in zip(solid, at)]).tolist(),
    )
    i = np.arange(rays) + 0.5
    r, turn = np.sqrt(i / rays), i * 2.399963  # evenly spread over the half ball, more straight up
    ball = np.c_[r * np.cos(turn), r * np.sin(turn), np.sqrt(1 - r * r)]
    for part in parts:
        for k, b in enumerate(part.bits):
            if b[0].split(":")[0] not in MATT:
                continue
            n = b[3]
            u = np.cross(n, np.where(np.abs(n[:, :1]) > 0.7, [[0, 1, 0]], [[1, 0, 0]]))
            u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9)
            ways = np.einsum("rk,kvc->vrc", ball, np.stack([u, np.cross(n, u), n]))
            open_ = np.array(
                [
                    np.mean([(tree.ray_cast(o, w, reach)[3] or reach) / reach for w in way])
                    for o, way in zip((b[1] + 0.004 * n).tolist(), ways.tolist())
                ]
            )
            part.bits[k] = (*b[:4], b[4] if len(b) > 4 else None, darkest + (1 - darkest) * open_)


# ---------- Blender's materials ----------
def image(name, pixels, data=False):
    h, w = pixels.shape[:2]
    im = bpy.data.images.new(name, w, h, is_data=data)
    im.pixels.foreach_set(np.dstack([pixels, np.ones((h, w))])[::-1].astype("f").ravel())
    im.pack()
    return im


def finish():
    """Gives the materials of the KINDS that a car uses their pictures. Call it when everything is drawn."""
    sheet = image("sheet", np.asarray(SHEET.image) / 255)
    for kind, (_, strength, rough) in KINDS.items():
        m = bpy.data.materials.get(kind)
        if not m:
            continue
        m.use_nodes = True
        nodes, link = m.node_tree.nodes, m.node_tree.links.new
        b = nodes["Principled BSDF"]
        b.inputs["Roughness"].default_value = rough

        def mapped(picture, uv, nodes=nodes, link=link):
            t, u = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeUVMap")
            t.image, u.uv_map = picture, uv
            link(u.outputs[0], t.inputs[0])
            return t.outputs[0]

        if kind == "lit":
            b.inputs["Base Color"].default_value = (0.004, 0.005, 0.006, 1)
            b.inputs["Emission Strength"].default_value = 1
            link(mapped(sheet, "sheet"), b.inputs["Emission Color"])
            continue
        mix, color = nodes.new("ShaderNodeMix"), nodes.new("ShaderNodeVertexColor")
        mix.data_type, mix.blend_type, color.layer_name = "RGBA", "MULTIPLY", "shade"
        mix.inputs[0].default_value = 1
        link(mapped(sheet, "sheet"), mix.inputs[6])
        link(color.outputs[0], mix.inputs[7])
        link(mix.outputs[2], b.inputs["Base Color"])
        if strength:
            bump = nodes.new("ShaderNodeNormalMap")
            bump.uv_map, bump.inputs[0].default_value = "grain", strength
            link(mapped(image(kind, bumps(kind), True), "grain"), bump.inputs[1])
            link(bump.outputs[0], b.inputs["Normal"])
