#!/usr/bin/env python3
"""Merge a build series (fNNa.svg, fNNb.svg, ...) into one stepped SVG.

Each step file of the diagram skill is the whole figure at that step, one
element per line. This script keeps the last step's file and marks every
element with the step it appears in:

  data-at="k"      hidden until step k (step 0 is the first file)
  data-until="k"   shown from data-at until step k, then hidden (elements
                   a later step dropped or redrew). An element that leaves
                   and comes back is emitted once per stay.
  style="--i:n"    order inside its step, left to right then top to bottom,
                   so CSS can stagger in reading order
  style="--t:n"    tier: how many connector or object arrivals come before
                   it in the same step (graph depth, see below)
  data-tier="n"    the same number, for selectors and tests
  data-wait="1"    a replacement: it appears only after the element it
                   replaces has faded out (--m-exit later)
  data-yield="1"   a part that a replacement covers (the part data-wait
                   marks): going back a step, it returns only after the
                   replacement has left, so the two never show together
  data-hold="1"    an element that a same-shape element repaints: it stays
                   until the new one has faded in on top, so the change
                   reads as a colour transition, not a dip
  style="--to:n"   on a held element: the tier of the element that repaints
                   it, so it leaves after that one has arrived
  style="--to-dur:var(--m-draw)"  on a held connector that a new connector draws over:
                   it leaves when the new copy has finished drawing
  data-ghost="1"   on a held connector whose new copy differs in data-replay alone
                   (a resend in the same colour): the old copy dims while the new
                   one draws, so the viewer sees it. A colour repaint has none
  style="--d-extra:Ns"  on a part whose line has data-d="N": the deck's own delay,
                   added to its tier delay; a held element gets --to-extra with
                   the delay of the part that repaints it
  data-move="n"    (several numbers, space separated, when it moves again later)
                   the group holds a text that leaves one place and arrives
                   at another: a move, which only CSS keyframes can show

Consecutive new lines of one step are wrapped in one <g class="st"> so a
box and its label arrive together. Connectors (stroked, unfilled paths and
lines without a dash pattern) get "draw" added to their class and
pathLength="1" so CSS can draw them in the direction they point. An outline
with the same paint is no connector: a closed path, or a line without an
arrowhead whose two ends lie on the edge of one filled shape and that stays
close to it (a rim, a shackle, a bar). Unfilled panels and frames are no such
shape. data-connector="true" or "false" on the line overrides this either way.

Order follows the graph of one step. A part is placed at k paces and c leads
(--t and --c, with data-hop; the theme turns them into a delay). A new part
starts fading in while the link into it draws, so it is solid when the head
lands; a link that leaves a new part starts a lead after that part has begun to
fade in; a link between shown parts is at 0. A link to a part that is already
placed (a reply, the last link of a cycle) lifts nothing, so cycles end. A free
text beside a link comes with that link. A part no link touches keeps the old
tier: one tier after the start of a step that has links. A repainted part is
already on screen, so it follows the link into it.

An object is a box with the texts inside it (two or more texts, or a box with
data-key="name"). It is told from another by that name, not by its place: a new
box is never the repaint of a different old box that sat in the same slot, the
box and its texts stay one group, and a box that arrives with the same name in
another place is a move of the whole object.

A move cannot come from a diff, so the script warns on stderr when a text
leaves one place and the same text arrives at another, and prints a CSS
stub with the keyframes for the move.

Usage: merge_steps.py OUT.svg a.svg b.svg [c.svg ...]
"""
import math
import re
import sys

ELEM = re.compile(r"^\s*<(rect|text|path|line|circle|ellipse|polygon|polyline|g|image|use)\b")
# Attributes that change how a part looks, not where it is: a part that differs
# only in these is a repaint. data-d is a deck's own delay hint.
PAINT_ATTRS = ("fill", "stroke", "stroke-width", "opacity", "fill-opacity", "stroke-opacity",
               "stroke-dasharray", "class", "style", "filter", "font-weight", "data-d", "data-r", "data-replay",
               "marker-end", "marker-start")
NUM = r"-?\d*\.?\d+(?:[eE][-+]?\d+)?"


def lines_of(path):
    return open(path, encoding="utf-8").read().splitlines()


def body(lines):
    """Split into head (svg open + defs), drawable lines, tail."""
    head, items, tail, in_defs = [], [], [], False
    for ln in lines:
        s = ln.strip()
        if s.startswith("<svg") or s.startswith("<?xml"):
            head.append(ln)
        elif s.startswith("<defs") or in_defs:
            head.append(ln)
            in_defs = not s.endswith("</defs>") and not (s.startswith("<defs") and "</defs>" in s)
            if s == "</defs>":
                in_defs = False
        elif s == "</svg>":
            tail.append(ln)
        elif s:
            items.append(ln)
    return head, items, tail


# A deck's delay hint does not make a part another part. A replay marker (data-replay,
# or its older name data-r) says "the same message again": on a connector that draws (solid) it makes a new
# copy that draws again; on any other part, a dashed link included, it is ignored.
BOOKKEEPING = ("data-d",)
REPLAY = ("data-replay", "data-r")


def replay_only(a, b):
    """True when two lines differ in their replay marker alone: the same message sent again."""
    def bare(ln):
        s = re.sub(r"\s+", " ", ln.strip())
        for at in BOOKKEEPING + REPLAY:
            s = re.sub(rf'\s{at}="[^"]*"', "", s)
        return s
    rv = lambda ln: tuple(attr(ln, at) for at in REPLAY)
    return bare(a) == bare(b) and rv(a) != rv(b)


def key(ln):
    s = re.sub(r"\s+", " ", ln.strip())
    for a in BOOKKEEPING + (() if is_connector(ln) else REPLAY):
        s = re.sub(rf'\s{a}="[^"]*"', "", s)
    return s


def attr(ln, name):
    m = re.search(rf'\s{name}="([^"]*)"', ln)
    return m.group(1) if m else None


def num(ln, name):
    m = re.search(rf'\s{name}="({NUM})"', ln)
    return float(m.group(1)) if m else None


def pos(ln):
    x = num(ln, "x") if num(ln, "x") is not None else num(ln, "x1") if num(ln, "x1") is not None else num(ln, "cx")
    y = num(ln, "y") if num(ln, "y") is not None else num(ln, "y1") if num(ln, "y1") is not None else num(ln, "cy")
    if x is None:
        m = re.search(rf'\b(?:d|points)="M?\s*({NUM})[ ,]({NUM})', ln)
        if m:
            x, y = float(m.group(1)), float(m.group(2))
    return (y or 0) // 40, x or 0  # rows of 40 units, then x


TRUE_WORDS, FALSE_WORDS = ("true", "1", "yes"), ("false", "0", "no")
SHAPES = set()  # stripped lines that look like links but are outline shapes (see classify_shapes)


def connector_attr(ln):
    """The author's word on data-connector: True, False, or None when the line has none."""
    v = (attr(ln, "data-connector") or "").strip().lower()
    return True if v in TRUE_WORDS else False if v in FALSE_WORDS else None


def stroked_unfilled(ln):
    """A path, line or polyline that is stroked and not filled, before any shape test."""
    s = ln.strip()
    if not (s.startswith("<path") or s.startswith("<line") or s.startswith("<polyline")):
        return False
    fill = re.search(r'fill="([^"]*)"', s)
    return (fill is None and not s.startswith("<path")) or bool(fill and fill.group(1) == "none")


def is_link(ln):
    """Any stroked, unfilled path or line, dashed or not: it orders like a link.

    data-connector="true" makes any stroked path a link, data-connector="false" makes
    none; without it, a line that classify_shapes found to be an outline shape is none."""
    s = ln.strip()
    if not (s.startswith("<path") or s.startswith("<line") or s.startswith("<polyline")):
        return False
    over = connector_attr(s)
    if over is not None:
        return over
    return stroked_unfilled(s) and s not in SHAPES


def is_connector(ln):
    """A link that can draw itself: solid only, since the draw uses the dash pattern."""
    return is_link(ln) and "stroke-dasharray" not in ln


def add_attrs(ln, attrs):
    return re.sub(r"^(\s*<\w+)", lambda m: m.group(1) + attrs, ln, count=1)


def add_class(ln, cls):
    """Add cls to the element's class list, or give it one."""
    if re.search(r'\sclass="', ln):
        return re.sub(r'(\sclass=")([^"]*)"', lambda m: f'{m.group(1)}{(m.group(2) + " " + cls).strip()}"', ln, count=1)
    return add_attrs(ln, f' class="{cls}"')


# ------------------------------------------------------------------ geometry

ARITY = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7, "Z": 0}


def path_points(d):
    """Absolute points of a path: (all points, start, end). Control points count as points."""
    toks = re.findall(rf"[MmLlHhVvCcSsQqTtAaZz]|{NUM}", d)
    pts, cx, cy, sx, sy, i, cmd = [], 0.0, 0.0, None, None, 0, None
    while i < len(toks):
        if re.match(r"[A-Za-z]", toks[i]):
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                cx, cy = sx if sx is not None else cx, sy if sy is not None else cy
                continue
        if cmd is None:
            break
        up, rel = cmd.upper(), cmd.islower()
        n = ARITY[up]
        args = [float(t) for t in toks[i:i + n]]
        if len(args) < n:
            break
        i += n
        ox, oy = (cx, cy) if rel else (0.0, 0.0)
        if up == "H":
            cx = args[0] + (cx if rel else 0.0)
            pts.append((cx, cy))
        elif up == "V":
            cy = args[0] + (cy if rel else 0.0)
            pts.append((cx, cy))
        elif up == "A":
            cx, cy = args[5] + ox, args[6] + oy
            pts.append((cx, cy))
        else:
            for j in range(0, n - 2, 2):
                pts.append((args[j] + ox, args[j + 1] + oy))
            cx, cy = args[n - 2] + ox, args[n - 1] + oy
            pts.append((cx, cy))
        if sx is None:
            sx, sy = cx, cy
        if up == "M":
            sx, sy = cx, cy
            cmd = "l" if rel else "L"  # extra pairs after M are lineto
    if not pts:
        return [], None, None
    return pts, pts[0], pts[-1]


def bbox(ln):
    """(x0, y0, x1, y1) of a drawn element, or None when it has no extent."""
    s = ln.strip()
    tag = re.match(r"<(\w+)", s)
    tag = tag.group(1) if tag else ""
    if tag in ("rect", "image"):
        x, y, w, h = (num(s, a) or 0.0 for a in ("x", "y", "width", "height"))
        return (x, y, x + w, y + h) if w and h else None
    if tag == "circle":
        cx, cy, r = (num(s, a) or 0.0 for a in ("cx", "cy", "r"))
        return (cx - r, cy - r, cx + r, cy + r) if r else None
    if tag == "ellipse":
        cx, cy, rx, ry = (num(s, a) or 0.0 for a in ("cx", "cy", "rx", "ry"))
        return (cx - rx, cy - ry, cx + rx, cy + ry) if rx and ry else None
    if tag == "line":
        xs = [num(s, "x1") or 0.0, num(s, "x2") or 0.0]
        ys = [num(s, "y1") or 0.0, num(s, "y2") or 0.0]
        return (min(xs), min(ys), max(xs), max(ys))
    if tag in ("polygon", "polyline"):
        v = [float(t) for t in re.findall(NUM, attr(s, "points") or "")]
        if len(v) < 4:
            return None
        xs, ys = v[0::2], v[1::2]
        return (min(xs), min(ys), max(xs), max(ys))
    if tag == "path":
        pts, _, _ = path_points(attr(s, "d") or "")
        if not pts:
            return None
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        return (min(xs), min(ys), max(xs), max(ys))
    if tag == "text":
        x, y = num(s, "x") or 0.0, num(s, "y") or 0.0
        fs = num(s, "font-size") or 16.0
        text = re.sub(r"<[^>]*>", "", s)
        w = max(1, len(text.strip())) * fs * 0.55
        anchor = attr(s, "text-anchor") or "start"
        x0 = x - w / 2 if anchor == "middle" else x - w if anchor == "end" else x
        return (x0, y - fs * 0.9, x0 + w, y + fs * 0.25)
    return None


def inside(pt, box, pad):
    return box is not None and pt is not None and box[0] - pad <= pt[0] <= box[2] + pad and box[1] - pad <= pt[1] <= box[3] + pad


def overlap_ratio(a, b):
    """Intersection area over the smaller area; 0 when either has no area."""
    if not a or not b:
        return 0.0
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0.0
    small = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
    return (w * h) / small if small > 0 else 0.0


def ends(ln):
    """Start and end point of a link."""
    s = ln.strip()
    if s.startswith("<line"):
        a = (num(s, "x1") or 0.0, num(s, "y1") or 0.0)
        b = (num(s, "x2") or 0.0, num(s, "y2") or 0.0)
        return a, b
    if s.startswith("<polyline"):
        v = [float(t) for t in re.findall(NUM, attr(s, "points") or "")]
        return ((v[0], v[1]), (v[-2], v[-1])) if len(v) >= 4 else (None, None)
    _, a, b = path_points(attr(s, "d") or "")
    return a, b


SHAPE_TAGS = ("rect", "circle", "ellipse", "polygon", "path", "image")


def edge_dist(pt, s):
    """How far pt is from the outline of shape s (a rect, circle or ellipse is exact; any other shape uses its box)."""
    b = bbox(s)
    if pt is None or b is None:
        return 1e9
    tag = re.match(r"<(\w+)", s.strip()).group(1)
    if tag in ("circle", "ellipse"):
        cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
        rx, ry = (b[2] - b[0]) / 2, (b[3] - b[1]) / 2
        # distance to the rim along the ray from the centre, close enough for a 4 unit test
        d = math.hypot((pt[0] - cx) / rx, (pt[1] - cy) / ry)
        return abs(d - 1) * min(rx, ry)
    dx = min(abs(pt[0] - b[0]), abs(pt[0] - b[2]))
    dy = min(abs(pt[1] - b[1]), abs(pt[1] - b[3]))
    ins = b[0] <= pt[0] <= b[2] and b[1] <= pt[1] <= b[3]
    if ins:
        return min(dx, dy)
    ox = max(b[0] - pt[0], 0, pt[0] - b[2])
    oy = max(b[1] - pt[1], 0, pt[1] - b[3])
    return math.hypot(ox, oy)


def classify_shapes(items, canvas_area=None):
    """Find the stroked, unfilled lines of one step that outline a shape, not join two parts.

    A connector joins two parts, so it is none of:
    - a line with an arrowhead (a marker): always a connector;
    - a closed path (it has a Z): an outline;
    - a line without an arrowhead whose two ends both lie on the edge (within 4 units) of
      the same smallest shape and that stays within 5 units of it: a rim, a shackle, a bar
      across a barrier. The shapes are the step's filled elements, every element of a
      source line counted, not texts, not other links, not an unfilled panel or frame and
      not a background as big as the canvas.
    data-connector="true" or "false" on the line overrides both tests."""
    boxes = []
    for ln in items:
        for m in re.finditer(r"<(?:" + "|".join(SHAPE_TAGS) + r")\b[^>]*>", ln):
            s = m.group(0)
            fill = attr(s, "fill")
            if fill in ("none", "transparent") or is_link(s) or stroked_unfilled(s):
                continue
            b = bbox(s)
            if b:
                area = (b[2] - b[0]) * (b[3] - b[1])
                if not (canvas_area and area >= 0.4 * canvas_area):
                    boxes.append((area, b, s))

    def home(pt):
        got = [g for g in boxes if edge_dist(pt, g[2]) <= 4]
        return min(got, key=lambda g: g[0])[1] if got else None

    def leaves(path_box, box):
        """The path reaches out of the box by more than a rim or a bar does: a loop back to a part."""
        return path_box[0] < box[0] - 5 or path_box[1] < box[1] - 5 or path_box[2] > box[2] + 5 or path_box[3] > box[3] + 5

    for ln in items:
        s = ln.strip()
        if not stroked_unfilled(s) or connector_attr(s) is not None:
            continue
        # an arrowhead makes it a connector, however the line is written
        if "marker-end=" in s or "marker-start=" in s:
            continue
        d = attr(s, "d") or ""
        if s.startswith("<path") and re.search(r"[zZ]", d):
            SHAPES.add(s)
            continue
        a, b = ends(s)
        ha = home(a) if a is not None else None
        pb = bbox(s)
        if ha is not None and b is not None and ha == home(b) and pb and not leaves(pb, ha):
            SHAPES.add(s)


def shape_key(ln):
    """The line without its paint: two lines with one key differ only in colour or weight."""
    s = key(ln)
    for a in PAINT_ATTRS:
        s = re.sub(rf'\s{a}="[^"]*"', "", s)
    return s


def shift(ln):
    """The translate of a transform attribute, so a part placed with transform has a place."""
    m = re.search(rf'\stransform="[^"]*?translate\(\s*({NUM})(?:[ ,]+({NUM}))?\s*\)', ln)
    return (float(m.group(1)), float(m.group(2) or 0.0)) if m else (0.0, 0.0)


def dval(row):
    """The deck's own delay of a part (its data-d, in seconds), or None."""
    v = num(row.line, "data-d") if row is not None else None
    return v


def text_of(ln):
    if not ln.strip().startswith("<text"):
        return None
    t = re.sub(r"<[^>]*>", "", ln).strip()
    return t or None


def objects_of(items, canvas_area=None):
    """Objects of one step: a box with the texts inside it.

    Returns {line key: (index, identity)}. The identity of an object is the
    data-key of its box when it has one, else the first text inside it when it
    holds two or more (a name and a value), so an object is told from another by
    what it says, not by where it sits, while a value that changes under the same
    name leaves it the same object. A text belongs to the smallest box that holds
    its anchor point. A background, a panel as big as the canvas or one that holds
    other boxes is no object. A box with one text and no data-key is no object: its text
    swaps in place, and a text that changes place is a move of that text.
    """
    boxes = []
    for i, ln in enumerate(items):
        if ln.strip().startswith("<rect"):
            b = bbox(ln)
            if b:
                boxes.append((i, b, (b[2] - b[0]) * (b[3] - b[1])))
    # a background or a panel is not an object: it is as big as the canvas, or holds other boxes
    def panel(bx):
        if canvas_area and bx[2] >= 0.4 * canvas_area:
            return True
        return any(o is not bx and bx[1][0] <= o[1][0] and bx[1][1] <= o[1][1] and o[1][2] <= bx[1][2] and o[1][3] <= bx[1][3] for o in boxes)
    boxes = [bx for bx in boxes if not panel(bx)]
    inside_of = {}
    for i, ln in enumerate(items):
        if not ln.strip().startswith("<text"):
            continue
        x, y = num(ln, "x"), num(ln, "y")
        if x is None or y is None:
            continue
        cands = [b for b in boxes if b[1][0] <= x <= b[1][2] and b[1][1] <= y <= b[1][3]]
        if cands:
            inside_of.setdefault(min(cands, key=lambda b: b[2])[0], []).append(i)
    info = {}
    for bi, tis in inside_of.items():
        if len(tis) > 6:  # a panel or background, not a labelled box
            continue
        box = items[bi]
        ident = attr(box, "data-key") or (text_of(items[tis[0]]) if len(tis) > 1 else None)
        if not ident:
            continue
        for i in [bi] + tis:
            info[key(items[i])] = (bi, ident)
    return info


class Row:
    __slots__ = ("line", "at", "until", "hold", "wait", "yld", "move", "rep", "pair", "obj", "okey")

    def __init__(self, line, at, until=None):
        self.line, self.at, self.until = line, at, until
        self.hold = self.wait = self.yld = self.rep = False
        self.move = []  # move numbers: a part that arrived by a move can move again
        self.pair = None  # on a held old part: the new part that repaints it
        self.obj = self.okey = None  # the object (box and its text) it belongs to, and that object's identity


def main(out, files):
    steps = [body(lines_of(f)) for f in files]
    n = len(steps)
    head, last, tail = steps[-1]
    def canvas_area(head):
        m = re.search(rf'viewBox="\s*{NUM}[ ,]+{NUM}[ ,]+({NUM})[ ,]+({NUM})', " ".join(head))
        return float(m.group(1)) * float(m.group(2)) if m else None

    SHAPES.clear()
    for h, items, _ in steps:
        classify_shapes(items, canvas_area(h))

    objinfo = [objects_of(items, canvas_area(h)) for h, items, _ in steps]
    keysets = [set(key(l) for l in items) for _, items, _ in steps]
    last_keys = [key(l) for l in last]

    def name_at(s, k):
        got = objinfo[s].get(k)
        return got[1] if got else None

    # stays of an element: maximal runs of steps it is present in; the run
    # that reaches the last step is the element itself, earlier runs are ghosts.
    # A line that stays in place stays the same element, unless both steps name
    # the object it belongs to and the names differ: then it is another thing.
    def runs_of(k):
        out_runs, start = [], None
        for s in range(n):
            here = k in keysets[s]
            if start is not None and here:
                a, b = name_at(s - 1, k), name_at(s, k)
                if a and b and a != b:
                    out_runs.append((start, s))
                    start = s
            if here and start is None:
                start = s
            if not here and start is not None:
                out_runs.append((start, s))
                start = None
        if start is not None:
            out_runs.append((start, None))
        return out_runs

    ghosts = []  # (anchor index in last, line, at, until)
    seen_runs = set()
    for s, (_, items, _) in enumerate(steps):
        for idx, ln in enumerate(items):
            k = key(ln)
            for a, b in runs_of(k):
                if a != s or b is None or (k, a) in seen_runs:
                    continue
                seen_runs.add((k, a))
                if k in last_keys:
                    anchor = last_keys.index(k)
                else:
                    anchor = len(last)  # next line after it that survives to the end
                    for nxt in items[idx + 1:]:
                        if key(nxt) in last_keys:
                            anchor = last_keys.index(key(nxt))
                            break
                ghosts.append((anchor, ln, a, b))

    rows = []
    for i, ln in enumerate(last):
        for g in [g for g in ghosts if g[0] == i]:
            rows.append(Row(g[1], g[2], g[3]))
        k = key(ln)
        final_start = [a for a, b in runs_of(k) if b is None][0]
        rows.append(Row(ln, final_start, None))
    for g in [g for g in ghosts if g[0] == len(last)]:
        rows.append(Row(g[1], g[2], g[3]))

    for r in rows:
        got = objinfo[r.at].get(key(r.line))
        if got:
            r.obj, r.okey = (r.at, got[0]), got[1]

    # replacements: what leaves at step k and what arrives at step k
    warnings, stubs = [], []
    moved = 0
    for k in range(1, n):
        moved_now = set()  # rows moved in this step: a part that moved in an earlier step may still repaint
        leaving = [r for r in rows if r.until == k]
        arriving = [r for r in rows if r.at == k]
        # an object that leaves one place and arrives at another: a move of the whole
        # object, so the box travels with its text
        # in row order: a set would number the moves by hash order, which changes per run
        for okey in dict.fromkeys(r.okey for r in leaving if r.okey):
            olds_o = [r for r in leaving if r.okey == okey and id(r) not in moved_now]
            news_o = [r for r in arriving if r.okey == okey and id(r) not in moved_now]
            if not olds_o or not news_o:
                continue
            ob = next((bbox(r.line) for r in olds_o if r.line.strip().startswith("<rect")), None)
            nb = next((bbox(r.line) for r in news_o if r.line.strip().startswith("<rect")), None)
            if not ob or not nb:
                continue
            ro = next(r for r in olds_o if r.line.strip().startswith("<rect"))
            rn = next(r for r in news_o if r.line.strip().startswith("<rect"))
            ob = (ob[0] + shift(ro.line)[0], ob[1] + shift(ro.line)[1]) + ob[2:]
            nb = (nb[0] + shift(rn.line)[0], nb[1] + shift(rn.line)[1]) + nb[2:]
            if abs(ob[0] - nb[0]) < 2 and abs(ob[1] - nb[1]) < 2:
                continue
            moved += 1
            for r in olds_o + news_o:
                r.move.append(str(moved))
                moved_now.add(id(r))
            label = " ".join(t for t in (text_of(r.line) for r in news_o) if t)
            warnings.append(f'merge_steps: move? "{label}" (a box and its text) leaves at step {k} and arrives elsewhere in the same step; '
                            f"it crossfades. Write the move by hand (docs/motion.md); a stub follows on stdout.")
            stubs.append((moved, label, k, ob[0] - nb[0], ob[1] - nb[1]))
        # same shape, new paint: a colour transition, not a dip. Only the same object
        # repaints: a box that says something else is a different thing in the same place.
        for old in leaving:
            for new in arriving:
                if new is old or new.hold or old.hold or id(old) in moved_now or id(new) in moved_now or old.okey != new.okey:
                    continue
                if shape_key(old.line) == shape_key(new.line) and key(old.line) != key(new.line):
                    old.hold = True
                    # keep the old one right under the new one
                    rows.remove(old)
                    rows.insert(rows.index(new), old)
                    new.rep = True
                    old.pair = new
                    break
        # a different thing in the same place waits for the old one to go
        olds = [r for r in leaving if not r.hold]
        for new in arriving:
            if new.rep or id(new) in moved_now or is_link(new.line):
                continue
            nb = bbox(new.line)
            under = [o for o in olds if not is_link(o.line) and overlap_ratio(nb, bbox(o.line)) > 0.3]
            if under:
                new.wait = True
                for o in under:
                    o.yld = True  # on a step back it returns once the replacement has left
                    # the rest of that object (a box and its label) returns with it
                    for r in rows:
                        if o.okey and not r.hold and r.okey == o.okey and r.until == o.until and r.at == o.at:
                            r.yld = True
        # the same text leaves one place and arrives at another: a move
        for old in leaving:
            t = text_of(old.line)
            if not t or old.hold or id(old) in moved_now:
                continue
            # the same text arrives at the old place too: it stays and another copy appears
            if any(text_of(n2.line) == t and shift(n2.line) == shift(old.line) and (num(n2.line, "x"), num(n2.line, "y")) == (num(old.line, "x"), num(old.line, "y")) for n2 in arriving):
                continue
            for new in arriving:
                if new.at == k and text_of(new.line) == t and shape_key(new.line) != shape_key(old.line) and id(new) not in moved_now:
                    # the anchor point travels, not the estimated box: a font-size change moves the box edge only
                    (ox, oy), (nx, ny) = shift(old.line), shift(new.line)
                    dx = (num(old.line, "x") or 0.0) + ox - (num(new.line, "x") or 0.0) - nx
                    dy = (num(old.line, "y") or 0.0) + oy - (num(new.line, "y") or 0.0) - ny
                    if abs(dx) < 2 and abs(dy) < 2:
                        continue  # same text at the same place: nothing travels
                    moved += 1
                    old.move.append(str(moved))
                    new.move.append(str(moved))
                    moved_now.update((id(old), id(new)))
                    new.wait = False
                    warnings.append(f'merge_steps: move? "{t}" leaves at step {k} and arrives elsewhere in the same step; '
                                    f"it crossfades. Write the move by hand (docs/motion.md); a stub follows on stdout.")
                    stubs.append((moved, t, k, dx, dy))
                    break

    # reading-order index per step
    order = {}
    for at in range(n):
        mine = sorted([r for r in rows if r.at == at and ELEM.match(r.line)], key=lambda r: pos(r.line))
        for j, r in enumerate(mine):
            order[id(r)] = j

    # groups: runs of lines with the same (at, until, hold, wait, repaint); a connector is
    # always a group of its own so it can draw before the thing it points at
    groups, i = [], 0
    while i < len(rows):
        r0 = rows[i]
        if r0.at == 0 and r0.until is None:
            groups.append(("static", [r0]))
            i += 1
            continue
        j = i
        while j < len(rows) and rows[j].at == r0.at and rows[j].until == r0.until and rows[j].hold == r0.hold and rows[j].wait == r0.wait and rows[j].yld == r0.yld and rows[j].rep == r0.rep and rows[j].pair is r0.pair and rows[j].obj == r0.obj and rows[j].move == r0.move and dval(rows[j]) == dval(r0):
            j += 1
        run = []
        for r in rows[i:j]:
            if is_link(r.line):
                if run:
                    groups.append(("obj", run))
                groups.append(("link", [r]))
                run = []
            else:
                run.append(r)
        if run:
            groups.append(("obj", run))
        i = j

    gi = {}
    for at in range(n):
        mine = [g for g in groups if g[0] != "static" and g[1][0].at == at]
        for j, g in enumerate(sorted(mine, key=lambda g: min(order.get(id(r), 0) for r in g[1]))):
            gi[id(g)] = j

    # Tiers: the order of one step's parts in its connector graph. A time is (k, c): k paces plus
    # c leads (pace and lead are theme tokens, see docs/motion.md), so the theme turns it into
    # seconds. The numbers PACE and LEAD here only rank two times against each other.
    tier, lead = {}, {}  # lead: groups that use the pace form
    PACE, LEAD = 0.4, 0.15

    def val(t):
        return t[0] * PACE + t[1] * LEAD

    def later(a, b):
        return a if val(a) >= val(b) else b

    def gap(a, b):
        """Distance between two boxes (0 when they touch or overlap)."""
        return (max(a[0] - b[2], 0, b[0] - a[2]) ** 2 + max(a[1] - b[3], 0, b[1] - a[3]) ** 2) ** 0.5

    for at in range(n):
        mine = [g for g in groups if g[0] != "static" and g[1][0].at == at]
        has_link = any(g[0] == "link" for g in mine)
        # the boxes of a group's elements, not their hull: a group of spread
        # elements (values and a far caption) has a hull that holds parts it is not
        box = {id(g): [b for b in (bbox(r.line) for r in g[1]) if b] for g in mine if g[0] == "obj"}
        edge = {id(g): ends(g[1][0].line) for g in mine if g[0] == "link"}
        into, outof = [], []  # (link, obj): link ends in obj; (obj, link): link starts in obj
        for lg in [g for g in mine if g[0] == "link"]:
            a, b = edge[id(lg)]
            for og in [g for g in mine if g[0] == "obj"]:
                ina, inb = any(inside(a, bx, 4) for bx in box[id(og)]), any(inside(b, bx, 6) for bx in box[id(og)])
                # a link inside one box of the group is part of that part; a link between two
                # boxes of a group (new peers drawn together) still joins them
                if ina and inb and any(inside(a, bx, 4) and inside(b, bx, 6) for bx in box[id(og)]):
                    continue
                if inb:
                    into.append((lg, og))
                if ina:
                    outof.append((og, lg))
        attached = {id(og) for _, og in into} | {id(og) for og, _ in outof}
        rep = lambda og: og[1][0].rep
        # A free text beside a link (its label) comes with that link, as a part the link lands on
        link_label = {}
        for g in mine:
            if g[0] != "obj" or id(g) in attached or rep(g) or not any(text_of(r.line) for r in g[1]):
                continue
            near = [(gap(bx, bbox(lg[1][0].line)), gi[id(lg)], id(lg)) for lg in mine if lg[0] == "link" for bx in box[id(g)] if bbox(lg[1][0].line)]
            near = [d for d in near if d[0] <= 24]
            if near:
                link_label[id(g)] = min(near)[2]
        # Places in time. A part with no link waits one tier of the old kind. The rest go in the
        # pace form, placed from the parts and links they follow; a link back to a part that is
        # already placed (a reply, the last link of a cycle) places nothing, so a cycle ends.
        for g in mine:
            tier[id(g)] = (0, 0) if g[0] == "link" or g[1][0].rep or id(g) in attached or id(g) in link_label or not has_link else (1, 0)
        placed = {}
        ins = {id(lg): [og for l2, og in into if l2 is lg] for lg in [g for g in mine if g[0] == "link"]}
        outs = {id(lg): [og for og, l2 in outof if l2 is lg] for lg in [g for g in mine if g[0] == "link"]}
        gof = {id(g): g for g in mine}
        links = sorted([g for g in mine if g[0] == "link"], key=lambda g: gi[id(g)])
        objs = [g for g in sorted(mine, key=lambda g: gi[id(g)]) if g[0] == "obj" and (id(g) in attached or id(g) in link_label)]
        incoming = {id(og): [lg for lg in links if og in ins[id(lg)]] for og in objs}
        label_of = {id(og): next((lg for lg in links if id(lg) == link_label[id(og)]), None) for og in objs if id(og) in link_label}

        def place_link(lg):
            t = (0, 0)
            # a link into a part that is already placed, other than the one it leaves, closes a loop
            back = bool(ins[id(lg)]) and all(id(og) in placed and og not in outs[id(lg)] for og in ins[id(lg)])
            for og in outs[id(lg)]:
                if id(og) not in placed:
                    continue
                k, c = placed[id(og)]
                # leaves a repainted part after it has changed; leaves a new part as it fades in
                t = later(t, (k + 1, c + 1) if rep(og) else (k, c if back else c + 1))
            for og in ins[id(lg)]:
                if id(og) in placed and not rep(og) and og not in outs[id(lg)]:
                    k, c = placed[id(og)]
                    t = later(t, (max(k - 1, 0), c))  # its head must land on a part that is there
            placed[id(lg)] = t

        def place_obj(og):
            ls = [lg for lg in incoming[id(og)] if id(lg) in placed]
            if id(og) in label_of:
                ls.append(label_of[id(og)]) if id(label_of[id(og)]) in placed else None
            if not ls:
                return False
            if rep(og):
                # already on screen: it changes colour once the last link into it has landed
                t = (0, 0)
                for lg in ls:
                    k, c = placed[id(lg)]
                    t = later(t, (k + 1, c + 2))
            else:
                # a new part starts fading as the first link into it draws, solid when the head lands
                t = min(((placed[id(lg)][0] + 1, placed[id(lg)][1] - 1) for lg in ls), key=val)
            placed[id(og)] = t
            return True

        # a part no link points at, or only a link from a part that is already there: the start
        for og in objs:
            if not incoming[id(og)] and id(og) not in label_of:
                placed[id(og)] = (0, 0)
        unattached = lambda lg: not ins[id(lg)] and not outs[id(lg)]
        todo_l = list(links)
        todo_o = [og for og in objs if id(og) not in placed]
        while todo_l or todo_o:
            moved_any = False
            for lg in list(todo_l):
                if unattached(lg):
                    # a link that touches no part of its step (an open bracket under two boxes) draws
                    # after what is placed so far, with its label following it
                    if any(not unattached(x) for x in todo_l) or any(id(og) not in label_of or not unattached(label_of[id(og)]) for og in todo_o):
                        continue
                    placed[id(lg)] = max(placed.values(), key=val, default=(0, 0))
                    todo_l.remove(lg)
                    moved_any = True
                    continue
                if all(id(og) in placed or id(og) not in {id(x) for x in objs} for og in outs[id(lg)]):
                    place_link(lg)
                    todo_l.remove(lg)
                    moved_any = True
            for og in list(todo_o):
                if place_obj(og):
                    todo_o.remove(og)
                    moved_any = True
            if moved_any:
                continue
            # nothing can start: a part whose every link comes from a part not yet placed (a cycle).
            # The first of them in reading order starts the cycle at time 0.
            starter = next((og for og in todo_o if not rep(og)), None)
            if starter is None:
                starter = todo_o[0] if todo_o else None
            if starter is not None:
                placed[id(starter)] = (0, 0)
                todo_o.remove(starter)
            else:
                lg = todo_l.pop(0)
                place_link(lg)
        # A free text drawn inside a placed part (a label of a box that is its own group) arrives
        # with that part: same pace and lead, so it is not faint while the box beside it is solid.
        for g in mine:
            if g[0] != "obj" or id(g) in placed or rep(g) or not any(text_of(r.line) for r in g[1]):
                continue
            hosts = []
            for h in mine:
                if h[0] != "obj" or h is g:
                    continue
                for hb in box[id(h)]:
                    if all(hb[0] <= (b[0] + b[2]) / 2 <= hb[2] and hb[1] <= (b[1] + b[3]) / 2 <= hb[3] for b in box[id(g)]):
                        hosts.append(((hb[2] - hb[0]) * (hb[3] - hb[1]), gi[id(h)], id(h)))
            # the smallest box around the label, linked or not; its timing is copied only when it is placed
            if hosts and min(hosts)[2] in placed:
                placed[id(g)] = placed[min(hosts)[2]]
        for g in mine:
            if id(g) in placed:
                tier[id(g)] = placed[id(g)]
                lead[id(g)] = True

    # A long chain overruns the step time budget at the house pace and lead. Per step, shorten
    # both by one factor so that no part with a link graph time ends later than BUDGET. A step
    # that fits keeps the house values and carries no factor. A part with a deck delay (data-d)
    # is left out of the sum: that wait is the deck's own.
    BUDGET, DRAW, FADE, EXIT = 1.55, 0.7, 0.45, 0.27  # 1.55: a margin under the 1.6 s limit of docs/motion.md
    squeeze = {}  # step -> factor below 1
    # The exit wait of a waiting box is not scaled (CSS adds --m-exit as it is), so below
    # EXIT / PACE the box would start after the boxes and the link that follow it. A step with
    # a waiting chain box therefore never goes under that factor.
    FLOOR = EXIT / PACE
    for at in range(n):
        f = 1.0
        waiting = False
        for g in groups:
            if g[0] == "static" or g[1][0].at != at or id(g) not in lead or dval(g[1][0]):
                continue
            k, c = tier[id(g)]
            base = k * PACE + c * LEAD
            waiting = waiting or bool(g[1][0].wait)
            avail = BUDGET - (DRAW if is_connector(g[1][0].line) else FADE) - (EXIT if g[1][0].wait else 0)
            if base > 0 and avail > 0:
                f = min(f, avail / base)
        if waiting and f < FLOOR:
            f = FLOOR
            late = max((EXIT if g[1][0].wait else 0) + (DRAW if is_connector(g[1][0].line) else FADE) + (tier[id(g)][0] * PACE + tier[id(g)][1] * LEAD) * f
                       for g in groups if g[0] != "static" and g[1][0].at == at and id(g) in lead and not dval(g[1][0]))
            if late > BUDGET:
                warnings.append(f"merge_steps: step {at}: a chain with a box that waits for a part to leave cannot be compressed below {FLOOR:.3f} and then ends at {late:.2f} s; split the step")
        if f < 1:
            squeeze[at] = f
            if f * PACE < 0.045:
                warnings.append(f"merge_steps: step {at}: a chain this long ends within 1.6 s only with less than 45 ms between its boxes; split the step")

    # a held old part leaves when the part that repaints it has faded in, so
    # it follows that part's tier, not its own
    exit_of = {}
    for g in groups:
        pair = g[1][0].pair
        if g[0] != "static" and pair is not None:
            exit_of[id(g)] = next(h for h in groups if h[0] != "static" and any(r is pair for r in h[1]))

    out_lines = list(head)
    for g in groups:
        kind, run = g
        if kind == "static":
            out_lines.append(run[0].line)
            continue
        r0 = run[0]
        attrs = f' class="st {kind}" data-at="{r0.at}"' + (f' data-until="{r0.until}"' if r0.until is not None else "")
        wait = r0.wait
        move = " ".join(next((r.move for r in run if r.move), []))
        extra = (' data-hold="1"' if r0.hold else "") + (' data-wait="1"' if wait else "") + (' data-yield="1"' if r0.yld else "") + (f' data-move="{move}"' if move else "")
        # CSS turns --t into a delay (tier times --m-after-link), so a deck
        # can override it per step without !important.
        to, to_extra = "", []
        if id(g) in exit_of:
            h = exit_of[id(g)]
            hk, hc = tier[id(h)]
            if id(h) in lead:
                # the new part is timed in paces and leads, which have no tier number
                hf = squeeze.get(h[1][0].at)
                if hf:
                    to_extra = [f"{hk * PACE * hf + hc * LEAD * hf:.4f}s"]
                else:
                    to_extra = [f"var(--m-pace) * {hk} + var(--m-lead) * {hc}"]
                to = ";--to:0"
            else:
                to = f";--to:{hk}"
        # the deck's delay (data-d) of a part is --d-extra, added to its tier delay; a held
        # copy leaves after the part that repaints it has arrived, deck delay included
        if r0.hold and r0.pair is not None and is_connector(r0.pair.line):
            # the new copy draws over this one: it leaves when the draw has finished
            to += ";--to-dur:var(--m-draw,.7s)"
            # a resend is the same colour as the copy it draws over: only then does
            # the old copy dim, so the viewer sees it; a plain repaint shows its colour change
            if replay_only(r0.line, r0.pair.line):
                extra += ' data-ghost="1"'
        if r0.hold and r0.pair is not None and dval(r0.pair) is not None:
            to_extra.append(f"{dval(r0.pair):g}s")
        if to_extra:
            to += f";--to-extra:{to_extra[0] if len(to_extra) == 1 and 'var(' not in to_extra[0] else 'calc(' + ' + '.join(to_extra) + ')'}"
        if dval(r0) is not None:
            to += f";--d-extra:{dval(r0):g}s"
        tk, tc = tier[id(g)]
        if id(g) in lead:
            extra += ' data-hop="1"'
            to = f";--c:{tc}" + to
            if r0.at in squeeze:
                # the theme's delay is pace times --t plus lead times --c: shorten both for this part
                f = squeeze[r0.at]
                to += f";--m-pace:{PACE * f:.4f}s;--m-lead:{LEAD * f:.4f}s"
        out_lines.append(f'<g{attrs} data-tier="{tk}"{extra} style="--i:{gi[id(g)]};--t:{tk}{to}">')
        for r in run:
            l = r.line
            if is_connector(l):
                # The draw CSS assumes a path length of 1.
                if "pathLength=" in l:
                    l = re.sub(r'\spathLength="[^"]*"', ' pathLength="1"', l, count=1)
                else:
                    l = add_attrs(l, ' pathLength="1"')
                l = add_class(l, "draw")
            l = add_attrs(l, f' style="--j:{order.get(id(r), 0)}"') if 'style="' not in l else l
            out_lines.append("  " + l.strip())
        out_lines.append("</g>")
    out_lines += tail
    open(out, "w", encoding="utf-8").write("\n".join(out_lines) + "\n")
    holds = sum(1 for r in rows if r.hold)
    waits = sum(1 for r in rows if r.wait)
    print(f"{out}: {n} steps, {sum(1 for r in rows if r.at > 0)} new elements, "
          f"{sum(1 for r in rows if r.until is not None)} replaced ({holds} repainted in place, {waits} waiting), {moved} moves")
    for w in warnings:
        print(w, file=sys.stderr)
    for num_, t, k, dx, dy in stubs:
        print(f'/* move {num_}: "{t}" at step {k}; the offset is from the old place to the new one */')
        print(f'section[data-step="{k}"]:not([data-motion-dir="back"]) [data-move~="{num_}"] {{ transition-duration: 0s; transition-delay: 0s; }}')
        print(f'section[data-step="{k}"]:not([data-motion-dir="back"]) [data-move~="{num_}"][data-at="{k}"] {{ animation: move-{num_} var(--m-move) var(--ease-move) .7s both; }}')
        print(f"@keyframes move-{num_} {{ from {{ transform: translate({dx:g}px, {dy:g}px); }} to {{ transform: none; }} }}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
