#!/usr/bin/env python3
"""Merge a build series (fNNa.svg, fNNb.svg, ...) into one stepped SVG.

Each step file of the diagram skill is the whole figure at that step, one
element per line. This script keeps the last step's file and marks every
element with the step it first appears in:

  data-at="k"      hidden until step k (step 0 is the first file)
  data-until="k"   shown from data-at until step k, then hidden (elements
                   a later step dropped or redrew)
  style="--i:n"    order inside its step, left to right then top to bottom,
                   so CSS can stagger in reading order

Consecutive new lines of one step are wrapped in one <g class="st"> so a
box and its label arrive together. Connectors (stroked, unfilled paths and
lines without a dash pattern) get "draw" added to their class and
pathLength="1" so CSS can draw them in the direction they point.

Usage: merge_steps.py OUT.svg a.svg b.svg [c.svg ...]
"""
import re
import sys

ELEM = re.compile(r"^\s*<(rect|text|path|line|circle|ellipse|polygon|polyline|g|image|use)\b")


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


def key(ln):
    return re.sub(r"\s+", " ", ln.strip())


def pos(ln):
    def num(a):
        m = re.search(rf'\b{a}="(-?[\d.]+)"', ln)
        return float(m.group(1)) if m else None
    x = num("x") if num("x") is not None else num("x1") if num("x1") is not None else num("cx")
    y = num("y") if num("y") is not None else num("y1") if num("y1") is not None else num("cy")
    if x is None:
        m = re.search(r'\b(?:d|points)="M?\s*(-?[\d.]+)[ ,](-?[\d.]+)', ln)
        if m:
            x, y = float(m.group(1)), float(m.group(2))
    return (y or 0) // 40, x or 0  # rows of 40 units, then x


def is_link(ln):
    """Any stroked, unfilled path or line, dashed or not: it orders like a link."""
    s = ln.strip()
    if not (s.startswith("<path") or s.startswith("<line") or s.startswith("<polyline")):
        return False
    fill = re.search(r'fill="([^"]*)"', s)
    return (fill is None and not s.startswith("<path")) or (fill and fill.group(1) == "none")


def is_connector(ln):
    """A link that can draw itself: solid only, since the draw uses the dash pattern."""
    s = ln.strip()
    if not is_link(ln) or "stroke-dasharray" in s:
        return False
    fill = re.search(r'fill="([^"]*)"', s)
    return (fill is None and not s.startswith("<path")) or (fill and fill.group(1) == "none")


def add_attrs(ln, attrs):
    return re.sub(r"^(\s*<\w+)", lambda m: m.group(1) + attrs, ln, count=1)


def add_class(ln, cls):
    """Add cls to the element's class list, or give it one."""
    if re.search(r'\sclass="', ln):
        return re.sub(r'(\sclass=")([^"]*)"', lambda m: f'{m.group(1)}{(m.group(2) + " " + cls).strip()}"', ln, count=1)
    return add_attrs(ln, f' class="{cls}"')


def main(out, files):
    steps = [body(lines_of(f)) for f in files]
    head, last, tail = steps[-1]
    keysets = [set(key(l) for l in items) for _, items, _ in steps]

    # first step from which an element is present in every later step
    def first_at(k):
        at = len(steps) - 1
        while at > 0 and k in keysets[at - 1]:
            at -= 1
        return at

    # elements dropped before the last step: visible on [first seen, until)
    ghosts = []  # (anchor index in last, line, at, until)
    for s, (_, items, _) in enumerate(steps[:-1]):
        for idx, ln in enumerate(items):
            k = key(ln)
            if k in keysets[-1]:
                continue
            seen = min(j for j in range(len(steps)) if k in keysets[j])
            if seen != s:
                continue
            until = next(j for j in range(s + 1, len(steps)) if k not in keysets[j])
            # anchor: next line after it that survives to the end
            anchor = len(last)
            for nxt in items[idx + 1:]:
                if key(nxt) in keysets[-1]:
                    anchor = [key(l) for l in last].index(key(nxt))
                    break
            ghosts.append((anchor, ln, s, until))

    rows = []  # (line, at, until)
    for i, ln in enumerate(last):
        for g in [g for g in ghosts if g[0] == i]:
            rows.append((g[1], g[2], g[3]))
        rows.append((ln, first_at(key(ln)), None))
    for g in [g for g in ghosts if g[0] == len(last)]:
        rows.append((g[1], g[2], g[3]))

    # reading-order index per step
    order = {}
    for at in range(len(steps)):
        mine = sorted([r for r in rows if r[1] == at and ELEM.match(r[0])], key=lambda r: pos(r[0]))
        for n, r in enumerate(mine):
            order[id(r)] = n

    # groups: runs of lines with the same (at, until); a connector is always
    # a group of its own so it can draw before the thing it points at
    groups, i = [], 0
    while i < len(rows):
        ln, at, until = rows[i]
        if at == 0 and until is None:
            groups.append(("static", [rows[i]]))
            i += 1
            continue
        j = i
        while j < len(rows) and rows[j][1] == at and rows[j][2] == until:
            j += 1
        run = []
        for r in rows[i:j]:
            if is_link(r[0]):
                if run:
                    groups.append(("obj", run))
                groups.append(("link", [r]))
                run = []
            else:
                run.append(r)
        if run:
            groups.append(("obj", run))
        i = j

    # per step: group ordinal in reading order; objects wait for links
    gi, has_link = {}, {}
    for at in range(len(steps)):
        mine = [g for g in groups if g[0] != "static" and g[1][0][1] == at]
        has_link[at] = any(g[0] == "link" for g in mine)
        for n, g in enumerate(sorted(mine, key=lambda g: min(order.get(id(r), 0) for r in g[1]))):
            gi[id(g)] = n

    def boxes(at):
        out = []
        for g in groups:
            if g[0] != "obj" or g[1][0][1] != at:
                continue
            for r in g[1]:
                m = re.search(r'<rect[^>]*\bx="([\d.]+)"[^>]*\by="([\d.]+)"[^>]*\bwidth="([\d.]+)"[^>]*\bheight="([\d.]+)"', r[0])
                if m:
                    out.append(tuple(map(float, m.groups())))
        return out

    def starts_in_new(ln, at):
        m = re.search(r'\bd="M\s*(-?[\d.]+)[ ,](-?[\d.]+)', ln) or re.search(r'\bx1="(-?[\d.]+)"[^>]*\by1="(-?[\d.]+)"', ln)
        if not m:
            return False
        x, y = map(float, m.groups())
        return any(bx - 2 <= x <= bx + bw + 2 and by - 2 <= y <= by + bh + 2 for bx, by, bw, bh in boxes(at))

    out_lines = list(head)
    for g in groups:
        kind, run = g
        if kind == "static":
            out_lines.append(run[0][0])
            continue
        at, until = run[0][1], run[0][2]
        attrs = f' class="st {kind}" data-at="{at}"' + (f' data-until="{until}"' if until is not None else "")
        # tier 0: links from parts already shown; 1: parts those links point at;
        # 2: links that leave a part added in this step. CSS turns the tier
        # into a delay, so a deck can override it per step without !important.
        tier = 0
        if kind == "obj" and has_link[at]:
            tier = 1
        elif kind == "link" and starts_in_new(run[0][0], at):
            tier = 2
        out_lines.append(f'<g{attrs} data-tier="{tier}" style="--i:{gi[id(g)]}">')
        for r in run:
            l = r[0]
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
    print(f"{out}: {len(steps)} steps, {sum(1 for r in rows if r[1] > 0)} new elements, {len(ghosts)} replaced")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
