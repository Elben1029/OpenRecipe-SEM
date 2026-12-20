r"""Figure 2.1: layered module graph of OpenRecipe v1.0.0, drawn from Dependency-cruiser edges.

Usage (from the repository root, after `npm ci`):

    npx depcruise src --no-config --ts-config tsconfig.json --ts-pre-compilation-deps \
      --include-only "^src" -T json > deps.json
    jq -r '.modules[] | .source as $s | .dependencies[] | select(.resolved|startswith("src"))
      | "\($s)\t\(.resolved)\t\(.dependencyTypes|join(","))"' deps.json > edges.tsv
    pip install cairocffi
    python3 docs/sem/task-2-reverse-engineering/scripts/draw_module_graph.py edges.tsv out.png
"""
import collections, math, sys
import cairocffi as cairo

# ---------------------------------------------------------------- data
def grp(f):
    p = f.split("/")
    if p[1] == "app":
        return "entry"
    if p[1] == "features":
        return p[2]
    return {"components": "components", "lib": "lib", "db": "db"}[p[1]]

FEATS = ["admin", "discovery", "cookbook", "recipes", "media", "profiles"]
m = collections.Counter()
for line in open(sys.argv[1]):
    s, t, _ = line.rstrip("\n").split("\t")
    if t.endswith(".css"):
        continue
    a, b = grp(s), grp(t)
    if a != b:
        m[(a, b)] += 1
layer = lambda x: "features" if x in FEATS else x
agg = collections.Counter()
intra = []
for (a, b), n in m.items():
    A, B = layer(a), layer(b)
    if A == B == "features":
        intra.append((a, b, n))
    elif A != B:
        agg[(A, B)] += n

# ---------------------------------------------------------------- canvas
W, H, S = 1600, 1170, 2
surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W * S, H * S)
c = cairo.Context(surf)
c.scale(S, S)
c.set_source_rgb(1, 1, 1)
c.paint()

INK = (0.12, 0.16, 0.20)
QUIET = (0.36, 0.40, 0.45)
EDGE = (0.50, 0.55, 0.60)
LINE = (0.62, 0.66, 0.70)
RED = (0.75, 0.22, 0.17)
FILL = {
    "entry": (0.89, 0.95, 0.99),
    "features": (0.97, 0.97, 0.98),
    "feat": (1.0, 0.97, 0.88),
    "components": (0.91, 0.96, 0.91),
    "lib": (0.91, 0.96, 0.91),
    "db": (0.93, 0.91, 0.97),
}
FONT = "Inter"

def rrect(x, y, w, h, r, fill, stroke=LINE, lw=1.4, dash=None):
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    c.close_path()
    c.set_source_rgb(*fill)
    c.fill_preserve()
    c.set_source_rgb(*stroke)
    c.set_line_width(lw)
    c.set_dash(dash or [])
    c.stroke()
    c.set_dash([])

def text(s, x, y, size, color=INK, bold=False, anchor="middle"):
    c.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(size)
    xb, _, w_, _, _, _ = c.text_extents(s)
    dx = {"middle": -w_ / 2 - xb, "start": 0, "end": -w_ - xb}[anchor]
    c.move_to(x + dx, y)
    c.set_source_rgb(*color)
    c.show_text(s)
    return w_

def box(x, y, w, h, title, sub, fill, size=17):
    rrect(x, y, w, h, 10, fill)
    text(title, x + w / 2, y + h / 2 - 3, size, bold=True)
    text(sub, x + w / 2, y + h / 2 + 18, 12.5, QUIET)

def arrowhead(x, y, ang, color, size):
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    c.move_to(0, 0)
    c.line_to(-size, -size * 0.55)
    c.line_to(-size, size * 0.55)
    c.close_path()
    c.set_source_rgb(*color)
    c.fill()
    c.restore()

def width_for(n):
    return 1.4 + 5.2 * math.sqrt(n / 79)

def poly(points, n, color=EDGE, dash=None, lw=None):
    lw = lw or width_for(n)
    head = 7 + lw * 1.6
    # shorten final segment so the line ends under the arrowhead
    (x1, y1), (x2, y2) = points[-2], points[-1]
    ang = math.atan2(y2 - y1, x2 - x1)
    ex, ey = x2 - math.cos(ang) * head * 0.8, y2 - math.sin(ang) * head * 0.8
    pts = points[:-1] + [(ex, ey)]
    c.set_source_rgb(*color)
    c.set_line_width(lw)
    c.set_dash(dash or [])
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.move_to(*pts[0])
    for p in pts[1:]:
        c.line_to(*p)
    c.stroke()
    c.set_dash([])
    arrowhead(x2, y2, ang, color, head)

def pill(label, x, y, color=QUIET, border=LINE):
    c.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    c.set_font_size(13)
    w = c.text_extents(label)[2] + 16
    rrect(x - w / 2, y - 12, w, 24, 12, (1, 1, 1), border, 1.1)
    text(label, x, y + 4.5, 13, color, bold=True)

# ---------------------------------------------------------------- layout
X0, X1 = 260, 1340          # band left/right edges
MID = (X0 + X1) / 2
title_y = 46
text("OpenRecipe v1.0.0: imports between modules (Dependency-cruiser 18.9.1)", 60, title_y, 21, bold=True, anchor="start")
text("Arrow labels give the number of file-to-file imports. Red dashed arrows point back up a layer.", 60, title_y + 26, 14, QUIET, anchor="start")

# band 1: entry points
B1y, B1h = 110, 92
rrect(X0, B1y, X1 - X0, B1h, 14, (1, 1, 1), LINE, 1.2, [5, 4])
text("Entry points", X0 + 16, B1y + 24, 13, QUIET, bold=True, anchor="start")
box(X0 + 150, B1y + 14, 330, 64, "Pages", "src/app · 28 files", FILL["entry"])
box(X1 - 480, B1y + 14, 330, 64, "API routes", "src/app/api · 6 files", FILL["entry"])

# band 2: features container
B2y, B2h = 290, 330
rrect(X0, B2y, X1 - X0, B2h, 14, FILL["features"], LINE, 1.4)
text("Feature modules", X0 + 18, B2y + 30, 16, bold=True, anchor="start")
text("src/features · 24 files", X0 + 168, B2y + 30, 13, QUIET, anchor="start")
fw, fh = 200, 62
cols = [X0 + 150, MID - fw / 2, X1 - 150 - fw]
rowA, rowB = B2y + 70, B2y + 210
files = {"admin": 4, "discovery": 2, "cookbook": 4, "recipes": 5, "media": 3, "profiles": 6}
pos = {}
for i, f in enumerate(["admin", "discovery", "cookbook"]):
    pos[f] = (cols[i], rowA)
for i, f in enumerate(["recipes", "media", "profiles"]):
    pos[f] = (cols[i], rowB)

# intra-feature arrows (all single imports)
def cx(f): return pos[f][0] + fw / 2
def cy(f): return pos[f][1] + fh / 2
poly([(cx("admin"), rowA + fh), (cx("admin"), rowB)], 1)                       # admin -> recipes
poly([(cx("cookbook"), rowA + fh), (cx("cookbook"), rowB)], 1)                 # cookbook -> profiles
poly([(cols[0] + fw, cy("recipes")), (cols[1], cy("media"))], 1)              # recipes -> media
poly([(cols[1] + fw, cy("media")), (cols[2], cy("profiles"))], 1)            # media -> profiles
poly([(cols[0] + fw, rowA + fh - 6), (cols[2] - 4, rowB + 6)], 1)            # admin -> profiles
by = rowB + fh + 26                                                            # recipes -> profiles (under)
poly([(cx("recipes") + 40, rowB + fh), (cx("recipes") + 40, by), (cx("profiles") - 40, by), (cx("profiles") - 40, rowB + fh)], 1)
for f in FEATS:
    x, y = pos[f]
    box(x, y, fw, fh, f, f"{files[f]} files", FILL["feat"], 16)
text("Arrows inside the box are single imports.", X1 - 18, B2y + B2h - 14, 12, QUIET, anchor="end")

# bands 3-5
B3y, B4y, B5y, Bh = 710, 860, 1010, 76
box(X0 + 200, B3y, X1 - X0 - 400, Bh, "Shared components", "src/components · 17 files", FILL["components"])
box(X0 + 200, B4y, X1 - X0 - 400, Bh, "Library", "src/lib · 11 files", FILL["lib"])
box(X0 + 200, B5y, X1 - X0 - 400, Bh, "Data layer", "src/db · 9 files  →  Cloudflare D1", FILL["db"])
iL, iR = X0 + 200, X1 - 200   # inner box edges for bands 3-5

# adjacent-layer arrows (centre)
def down(y0, y1, n, x=MID, color=EDGE, dash=None, label=None, lw=None):
    poly([(x, y0), (x, y1)], n, color, dash, lw)
    pill(label or str(n), x + 34 if not dash else x - 30, (y0 + y1) / 2, color if dash else QUIET, color if dash else LINE)

down(B1y + B1h, B2y, agg[("entry", "features")])
down(B2y + B2h, B3y, agg[("features", "components")])
down(B3y + Bh, B4y, agg[("components", "lib")])
down(B4y + Bh, B5y, agg[("lib", "db")], x=MID + 30)
# feedback db -> lib (up)
poly([(MID - 30, B5y), (MID - 30, B4y + Bh)], 1, RED, [7, 5], 2.0)
pill("1", MID - 62, (B4y + Bh + B5y) / 2, RED, RED)

# right lanes: entry -> components / lib / db
lanes_r = [(("entry", "components"), X1 + 50, B1y + 66, B3y + Bh / 2),
           (("entry", "lib"), X1 + 110, B1y + 46, B4y + Bh / 2),
           (("entry", "db"), X1 + 170, B1y + 26, B5y + Bh / 2)]
for key, lx, ys, ye in lanes_r:
    n = agg[key]
    poly([(X1, ys), (lx, ys), (lx, ye), (iR, ye)], n)
    pill(str(n), lx, (ys + ye) / 2 + (0 if key[1] != "components" else -40))

# left lanes: features -> lib / db, lib -> features (feedback)
lanes_l = [(("features", "db"), X0 - 170, B2y + 110, B5y + Bh / 2, False),
           (("features", "lib"), X0 - 110, B2y + 170, B4y + Bh / 2 - 12, False)]
for key, lx, ys, ye, _ in lanes_l:
    n = agg[key]
    poly([(X0, ys), (lx, ys), (lx, ye), (iL, ye)], n)
    pill(str(n), lx, (ys + ye) / 2)
# feedback lib -> features (profiles) on the innermost left lane
lx = X0 - 50
poly([(iL, B4y + Bh / 2 + 14), (lx, B4y + Bh / 2 + 14), (lx, B2y + 260), (X0, B2y + 260)], 1, RED, [7, 5], 2.0)
pill("1", lx, (B4y + B2y + 260) / 2 + 40, RED, RED)

# legend
ly = H - 40
c.set_source_rgb(*EDGE); c.set_line_width(3); c.move_to(60, ly); c.line_to(110, ly); c.stroke()
text("import direction (down the layers)", 122, ly + 5, 13, QUIET, anchor="start")
c.set_source_rgb(*RED); c.set_line_width(2); c.set_dash([7, 5]); c.move_to(470, ly); c.line_to(520, ly); c.stroke(); c.set_dash([])
text("import back up a layer: lib/permissions.ts → profiles, db/index.ts → lib", 532, ly + 5, 13, QUIET, anchor="start")

surf.write_to_png(sys.argv[2])
print("ok")
