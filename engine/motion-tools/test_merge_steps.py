#!/usr/bin/env python3
"""Checks for merge_steps.py. Run: python3 engine/motion-tools/test_merge_steps.py

- A series whose connectors already carry a class and a pathLength: the
  output parses as XML (a repeated attribute does not) and "draw" joins the
  existing class list.
- Tiers follow the depth of the connector graph of one step.
- A replacement waits for what it replaces; a same-shape replacement is a
  repaint that holds the old one underneath.
- An element that leaves and returns is emitted once per stay.
- Text that leaves one place and arrives at another gets a warning, a
  data-move hook and a keyframe stub.
"""
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
NS = "{http://www.w3.org/2000/svg}"

HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" width="600" height="200">'
A = [
    HEAD,
    '<rect x="20" y="50" width="120" height="80" fill="#3b6e8f"/>',
    "</svg>",
]
B = A[:-1] + [
    '<path class="flow" d="M140 90 L300 90" fill="none" stroke="#ddd"/>',
    '<line class="flow thin" pathLength="1" x1="140" y1="110" x2="300" y2="110" stroke="#ddd"/>',
    '<path d="M140 70 L300 70" fill="none" stroke="#ddd"/>',
    '<path pathLength="100" d="M140 150 L300 150" fill="none" stroke="#ddd"/>',
    '<rect x="300" y="50" width="120" height="80" fill="#3b6e8f"/>',
    "</svg>",
]


def merge(series):
    """Merge a list of step bodies (lists of element lines); return (root, stdout, stderr)."""
    with tempfile.TemporaryDirectory() as d:
        paths = []
        for i, body in enumerate(series):
            p = os.path.join(d, f"s{i}.svg")
            open(p, "w", encoding="utf-8").write("\n".join([HEAD] + body + ["</svg>"]) + "\n")
            paths.append(p)
        out = os.path.join(d, "out.svg")
        r = subprocess.run([sys.executable, os.path.join(HERE, "merge_steps.py"), out, *paths], capture_output=True, text=True, check=True)
        return ET.fromstring(open(out, encoding="utf-8").read()), r.stdout, r.stderr


def groups(root):
    return [g for g in root.iter(NS + "g") if g.get("data-at") is not None]


def group_with(root, tag, **attrs):
    """The merged group that holds an element of this tag with these attributes."""
    for g in groups(root):
        for e in g:
            if e.tag == NS + tag and all(e.get(k) == v for k, v in attrs.items()):
                return g
    return None


def tm(g):
    """(tier, lead count) of a merged group; a part with no lead form has lead count None."""
    m = re.search(r"--c:(-?\d+)", g.get("style") or "")
    return int(g.get("data-tier")), (int(m.group(1)) if m else None)


def rect(x, y, fill="#3b6e8f"):
    return f'<rect x="{x}" y="{y}" width="120" height="60" fill="{fill}"/>'


def arrow(x1, y1, x2, y2):
    return f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="#ddd"/>'


def label(x, y, t):
    return f'<text x="{x}" y="{y}" font-size="20" text-anchor="middle" fill="#fff">{t}</text>'


def main():
    failed = 0

    def check(name, ok, detail=""):
        nonlocal failed
        print(f"{'ok  ' if ok else 'FAIL'} {name}{': ' + detail if detail else ''}")
        failed += not ok

    with tempfile.TemporaryDirectory() as d:
        paths = []
        for name, lines in (("a.svg", A), ("b.svg", B)):
            p = os.path.join(d, name)
            open(p, "w", encoding="utf-8").write("\n".join(lines) + "\n")
            paths.append(p)
        out = os.path.join(d, "out.svg")
        subprocess.run([sys.executable, os.path.join(HERE, "merge_steps.py"), out, *paths], check=True, capture_output=True)
        text = open(out, encoding="utf-8").read()
        try:
            root = ET.fromstring(text)
        except ET.ParseError as e:
            check("output parses as XML", False, str(e))
            return 1
        check("output parses as XML", True)
        links = [e for e in root.iter() if e.tag in (NS + "path", NS + "line")]
        classes = sorted(e.get("class") for e in links)
        check("draw joins existing classes", classes == ["draw", "draw", "flow draw", "flow thin draw"], str(classes))
        check("one pathLength each, overwritten to 1", all(e.get("pathLength") == "1" for e in links) and len(links) == 4)
        check("no repeated class attribute", all(l.count(' class="') <= 1 for l in text.splitlines()))

    # Tiers: a new part starts fading while the link into it draws, so it is solid when the head
    # lands; a link out of a new part starts as that part fades in. Times are (paces, leads).
    # A shown, A to B, B to C, C to D
    root, _, _ = merge([
        [rect(20, 20)],
        [rect(20, 20), arrow(140, 50, 200, 50), rect(200, 20), arrow(320, 50, 380, 50), rect(380, 20),
         arrow(500, 50, 560, 50), rect(560, 20)],
    ])
    t = lambda **k: tm(group_with(root, **k))
    check("a link from a shown part starts at once", t(tag="path", d="M140 50 L200 50") == (0, 0), str(t(tag="path", d="M140 50 L200 50")))
    check("its target fades in during the draw", t(tag="rect", x="200") == (1, -1), str(t(tag="rect", x="200")))
    check("the next link leaves that box as it fades in", t(tag="path", d="M320 50 L380 50") == (1, 0), str(t(tag="path", d="M320 50 L380 50")))
    check("boxes of a chain arrive one after another", [t(tag="rect", x=x)[0] for x in ("200", "380", "560")] == [1, 2, 3], str([t(tag="rect", x=x) for x in ("200", "380", "560")]))
    check("--t and --c carry the time", "--t:3" in group_with(root, "rect", x="560").get("style") and "--c:-1" in group_with(root, "rect", x="560").get("style"), group_with(root, "rect", x="560").get("style"))
    check("a chain part uses the pace form", all(g.get("data-hop") == "1" for g in groups(root)))
    # a link between parts that were already there still draws first, with no lead
    root, _, _ = merge([[rect(20, 20), rect(200, 20)], [rect(20, 20), rect(200, 20), arrow(140, 50, 200, 50)]])
    check("a link between shown parts starts at once", tm(group_with(root, "path", d="M140 50 L200 50")) == (0, 0))
    # a new source arrives, its link starts as it fades in and lands on a shown part
    root, _, _ = merge([[rect(380, 20)], [rect(20, 20), rect(380, 20), arrow(140, 50, 380, 50)]])
    check("a new source starts first, its link a lead later", tm(group_with(root, "rect", x="20")) == (0, 0) and tm(group_with(root, "path", d="M140 50 L380 50")) == (0, 1))

    # a part that no link touches keeps its old tier: one tier after a step that has links
    root, _, _ = merge([[rect(20, 20)], [rect(20, 20), rect(20, 120), arrow(140, 50, 200, 50), rect(200, 20)]])
    g = group_with(root, "rect", y="120")
    check("an unattached part waits one tier, in the old form", tm(g) == (1, None) and g.get("data-hop") is None, str(g.attrib))
    root, _, _ = merge([[rect(20, 20), rect(200, 20)], [rect(20, 20), rect(200, 20), rect(20, 120), arrow(140, 50, 200, 50)]])
    check("an unattached part behind a link between shown parts waits one tier", tm(group_with(root, "rect", y="120"))[0] == 1)
    # a label beside a link comes with that link; a caption far from it does not
    root, _, _ = merge([[rect(20, 20)], [label(240, 300, "cap"), rect(20, 20), label(240, 40, "go"), arrow(140, 50, 340, 50), rect(340, 20)]])
    check("a link label lands with its link", tm(group_with(root, "text", y="40")) == (1, -1), str(tm(group_with(root, "text", y="40"))))
    check("a caption far from the links keeps its old tier", tm(group_with(root, "text", y="300")) == (1, None))

    # a replacement in the same place waits; the old one leaves
    root, _, _ = merge([[rect(20, 20), label(80, 200, "one")], [rect(20, 20), label(80, 200, "two")]])
    new = group_with(root, "text")
    old = [g for g in groups(root) if g.get("data-until") == "1"][0]
    check("a replacement in the same place waits", new.get("data-at") == "1" and new.get("data-wait") is not None, str(new.attrib))
    check("the replaced part does not wait", old.get("data-wait") is None and old.get("data-hold") is None, str(old.attrib))
    check("a part in another place does not wait", all(g.get("data-wait") is None for g in groups(root) if g is not new))

    # a chain of three replacements: the middle one waits for the first and is itself covered by the third,
    # so it carries data-wait and data-yield (on a step back it returns after the third has left)
    root, _, _ = merge([[label(80, 200, "one")], [label(80, 200, "two")], [label(80, 200, "three")]])
    mid = [g for g in groups(root) if g.get("data-at") == "1"][0]
    check("a middle replacement both waits and yields", mid.get("data-wait") is not None and mid.get("data-yield") is not None, str(mid.attrib))
    ends = [g for g in groups(root) if g.get("data-at") in ("0", "2")]
    check("the first yields and the last does not", [g.get("data-yield") is not None for g in sorted(ends, key=lambda g: g.get("data-at"))] == [True, False], str([g.attrib for g in ends]))

    # a replacement that covers only the label of an object (the label runs past the box edge): the box
    # returns with its label on a step back, in one group
    root, _, _ = merge([['<rect data-key="k" x="20" y="20" width="120" height="60" fill="#3b6e8f"/>', '<text x="130" y="50" font-size="20" fill="#fff">one</text>'], ['<text x="142" y="50" font-size="20" fill="#fff">two</text>']])
    olds = [g for g in groups(root) if g.get("data-until") == "1"]
    check("a covered label and its box yield together", len(olds) == 1 and olds[0].get("data-yield") is not None, str([g.attrib for g in olds]))

    # same shape, new paint: the old one holds underneath, nothing waits
    root, _, _ = merge([[rect(20, 20, "#555555")], [rect(20, 20, "#0b62b0")]])
    gs = groups(root)
    old = [g for g in gs if g.get("data-until") == "1"][0]
    new = [g for g in gs if g.get("data-at") == "1"][0]
    check("a repaint holds the old shape", old.get("data-hold") is not None, str(old.attrib))
    check("a repaint does not wait", new.get("data-wait") is None, str(new.attrib))
    order = [g.get("data-until") is not None for g in root.iter(NS + "g") if g.get("data-at") is not None]
    check("the old shape sits under the new one", order == [True, False], str(order))

    # leaves and returns: one stay per presence
    root, _, _ = merge([[rect(20, 20), rect(300, 20)], [rect(20, 20), rect(300, 20)], [rect(20, 20)], [rect(20, 20), rect(300, 20)]])
    stays = sorted((g.get("data-at"), g.get("data-until")) for g in groups(root) if any(e.get("x") == "300" for e in g))
    check("an element that leaves and returns keeps both stays", stays == [("0", "2"), ("3", None)], str(stays))

    # a move: same text, another place
    root, out, err = merge([[rect(20, 20)], [rect(20, 20), label(60, 100, "35")], [rect(20, 20), label(260, 100, "35")]])
    check("a move warns", "move?" in err and '"35"' in err, err)
    moved = [g for g in groups(root) if g.get("data-move")]
    check("both stays carry data-move", len(moved) == 2, str([g.attrib for g in moved]))
    check("the stub has keyframes with the offset", "@keyframes move-1" in out and "translate(-200px" in out, out)
    root, out, err = merge([[rect(20, 20), label(60, 100, "35")], [rect(20, 20), label(60, 100, "35"), label(160, 100, "36")]])
    check("no move, no warning", "move?" not in err and out.strip().startswith("/*") is False)

    # same text at the same place with a new fill, weight or delay hint is a repaint, not a move
    def styled(fill, weight, d):
        return f'<text data-d="{d}" x="60" y="110" font-size="22" font-weight="{weight}" text-anchor="start" fill="{fill}">S1</text>'
    root, out, err = merge([[rect(20, 20), styled("#141110", 400, 0)], [rect(20, 20), styled("#0b62b0", 700, 1.4)]])
    old = [g for g in groups(root) if g.get("data-until") == "1" and g.find(NS + "text") is not None]
    new = [g for g in groups(root) if g.get("data-at") == "1"]
    check("a text repaint holds the old text", len(old) == 1 and old[0].get("data-hold") is not None, str([g.attrib for g in groups(root)]))
    check("a text repaint does not wait", all(g.get("data-wait") is None for g in new), str([g.attrib for g in new]))
    check("a text repaint is not a move", "move?" not in err and not any(g.get("data-move") for g in groups(root)), err)
    # the same text at the same place under a changed shape is no move either: there is nothing to travel
    root, out, err = merge([[rect(20, 20), label(60, 100, "35")], [rect(20, 20), '<text x="60" y="100" font-size="30" text-anchor="middle" fill="#fff">35</text>']])
    check("same text at the same place is no move", "move?" not in err and not any(g.get("data-move") for g in groups(root)), err)

    # objects: a box with its text is one thing. A, B, C, D in slots 0 to 3; then A and B go
    # and C, D are drawn again in slots 0 and 1.
    def card(x, name, num, extra=""):
        return [f'<rect x="{x}" y="100" width="150" height="60" fill="#f5f4f2" stroke="#141110"{extra}/>',
                f'<text x="{x + 75}" y="125" font-size="20" text-anchor="middle" fill="#141110">{name}</text>',
                f'<text x="{x + 75}" y="150" font-size="18" text-anchor="middle" fill="#66615e">{num}</text>']
    before = card(0, "A", "100") + card(160, "B", "150") + card(320, "C", "300") + card(480, "D", "250")
    after = card(0, "C", "300") + card(160, "D", "250")
    root, out, err = merge([before, after])
    gs = groups(root)
    texts_of = lambda g: sorted("".join(e.itertext()) for e in g if e.tag == NS + "text")
    new_groups = [g for g in gs if g.get("data-at") == "1"]
    check("each box and its text stay one group", all(len([e for e in g if e.tag == NS + "rect"]) == len(texts_of(g)) // 2 for g in new_groups) and all(texts_of(g) in (["250", "D"], ["300", "C"]) for g in new_groups), str([texts_of(g) for g in new_groups]))
    check("a new box is not a repaint of a different old box", not any(g.get("data-hold") for g in gs), str([g.attrib for g in gs if g.get("data-hold")]))
    moved = [g for g in gs if g.get("data-move")]
    check("a labelled box that reaches another slot is a move of the whole object", sorted(texts_of(g) for g in moved) == [["250", "D"], ["250", "D"], ["300", "C"], ["300", "C"]] and all(any(e.tag == NS + "rect" for e in g) for g in moved), str([(g.attrib, texts_of(g)) for g in moved]))
    check("the stub carries the slot offset", "translate(320px, 0px)" in out and "translate(320px" in out, out)
    # an explicit key pairs a box whose text changes: same key, same place, new text is a repaint
    keyed = lambda t: card(0, t, "1", ' data-key="k1"')
    root, out, err = merge([keyed("A"), keyed("B")])
    check("a data-key pairs objects whose text differs", "move?" not in err, err)

    # a deck delay (data-d) on the part that repaints: it is --d-extra on that part, and the held copy leaves after it
    late = '<rect data-d="2" x="20" y="20" width="120" height="60" fill="#0b62b0"/>'
    root, out, err = merge([[rect(20, 20, "#555555")], [late]])
    gs = groups(root)
    old = [g for g in gs if g.get("data-hold")][0]
    new = [g for g in gs if g.get("data-at") == "1"][0]
    check("a part with data-d carries --d-extra", "--d-extra:2s" in new.get("style"), new.get("style"))
    check("the held copy waits for that delay too", "--to-extra:2s" in old.get("style"), old.get("style"))

    # a text placed with transform="translate()" has a place: moving it is a move, not a silent crossfade
    t1 = '<text transform="translate(60 100)" font-size="20" text-anchor="middle" fill="#fff">35</text>'
    t2 = '<text transform="translate(260 100)" font-size="20" text-anchor="middle" fill="#fff">35</text>'
    root, out, err = merge([[rect(20, 20), t1], [rect(20, 20), t2]])
    check("a move by transform is a move", "move?" in err and "translate(-200px, 0px)" in out, err + out)

    # a panel that gains a text stays one static element
    panel = '<rect x="20" y="20" width="500" height="300" fill="#f5f4f2"/>'
    ptext = lambda x, t: f'<text x="{x}" y="60" font-size="20">{t}</text>'
    root, out, err = merge([[panel, ptext(40, "one"), ptext(140, "two")], [panel, ptext(40, "one"), ptext(140, "two"), ptext(240, "three")]])
    check("a box that gains a text stays static", group_with(root, "rect", x="20") is None, str([g.attrib for g in groups(root)]))
    root, out, err = merge([[panel, ptext(40, "one"), ptext(140, "two")], [panel, ptext(140, "two")]])
    check("a box that loses its first text stays static", group_with(root, "rect", x="20") is None, str([g.attrib for g in groups(root)]))
    # a canvas-sized background never becomes an object
    bg = '<rect x="0" y="0" width="600" height="200" fill="#ffffff"/>'
    root, out, err = merge([[bg, ptext(40, "one"), ptext(140, "two")], [bg, ptext(40, "uno"), ptext(140, "two")]])
    check("a background stays static", group_with(root, "rect", width="600") is None, str([g.attrib for g in groups(root)]))
    # a held copy with its own data-d keeps it
    root, out, err = merge([['<rect data-d="1.3" x="20" y="20" width="120" height="60" fill="#555555"/>'], [late]])
    old = [g for g in groups(root) if g.get("data-hold")][0]
    check("a held copy carries its own --d-extra and the other's --to-extra", "--d-extra:1.3s" in old.get("style") and "--to-extra:2s" in old.get("style"), old.get("style"))

    # a part that moved at an earlier step can still be repainted later
    lab = lambda x, fill: f'<text x="{x}" y="100" font-size="20" text-anchor="middle" fill="{fill}">11</text>'
    root, out, err = merge([[rect(20, 20)], [rect(20, 20), lab(60, "#555555")], [rect(20, 20), lab(260, "#555555")], [rect(20, 20), lab(260, "#0b62b0")]])
    holds = [g for g in groups(root) if g.get("data-hold")]
    check("a part that moved earlier is repainted later", len(holds) == 1 and holds[0].get("data-until") == "3", str([g.attrib for g in groups(root)]))
    # a recoloured arrow is a repaint, not a redraw
    arr = lambda c: f'<path d="M140 50 L300 50" fill="none" stroke="{c}" marker-end="url(#h{c[1:]})"/>'
    root, out, err = merge([[rect(20, 20), arr("#555555")], [rect(20, 20), arr("#0b62b0")]])
    check("a recoloured arrow is repainted", any(g.get("data-hold") for g in groups(root)), str([g.attrib for g in groups(root)]))
    # the same text that also arrives at its old place is not a move
    big = '<text x="60" y="100" font-size="30" text-anchor="middle" fill="#fff">miss</text>'
    small = '<text x="60" y="100" font-size="20" text-anchor="middle" fill="#fff">miss</text>'
    far = '<text x="260" y="100" font-size="20" text-anchor="middle" fill="#fff">miss</text>'
    root, out, err = merge([[rect(20, 20), small], [rect(20, 20), big, far]])
    check("a text that stays and appears elsewhere is no move", "move?" not in err, err)

    # a part that differs only in a deck's bookkeeping attributes has not changed
    rr = lambda r, d: f'<text data-r="{r}" data-d="{d}" x="60" y="100" font-size="20" fill="#9e1f26">miss</text>'
    root, out, err = merge([[rect(20, 20), rr(2, 1)], [rect(20, 20), rr(3, 1.7)]])
    check("a changed data-r or data-d does not replace a part", all(g.get("data-until") is None and g.get("data-wait") is None for g in groups(root)) and not any(g.get("data-hold") for g in groups(root)), str([g.attrib for g in groups(root)]))

    # a replay: a connector with a new data-replay (or data-r) draws again over the held old copy,
    # which leaves after the draw has finished; a text or box with a new replay value is unchanged
    msg = lambda r, attr="data-replay": f'<path {attr}="{r}" d="M140 50 L300 50" fill="none" stroke="#555555"/>'
    for attr in ("data-replay", "data-r"):
        root, out, err = merge([[rect(20, 20), msg(1, attr)], [rect(20, 20), msg(2, attr)]])
        gs = groups(root)
        old = [g for g in gs if g.get("data-hold")]
        new = [g for g in gs if g.get("data-at") == "1"]
        check(f"a changed {attr} on a connector draws again over the held old copy", len(old) == 1 and len(new) == 1 and "draw" in new[0][0].get("class", ""), str([g.attrib for g in gs]))
        check(f"the held connector leaves after the draw ({attr})", old and "--to-dur:var(--m-draw" in old[0].get("style"), str([g.get("style") for g in old]))
        root, out, err = merge([[rect(20, 20), msg(1, attr)], [rect(20, 20), msg(1, attr)]])
        check(f"an unchanged {attr} stays static", not groups(root) or all(g.get("data-until") is None for g in groups(root)), str([g.attrib for g in groups(root)]))
    # only a resend in the same colour is a ghost: a plain repaint, or a repaint that also resends, is not
    gh = lambda root: [g for g in groups(root) if g.get("data-ghost")]
    root, _, _ = merge([[rect(20, 20), msg(1)], [rect(20, 20), msg(2)]])
    check("a resend in the same colour marks its old copy data-ghost", len(gh(root)) == 1 and gh(root)[0].get("data-hold") == "1", str([g.attrib for g in groups(root)]))
    plain = lambda c: f'<path d="M140 50 L300 50" fill="none" stroke="{c}"/>'
    root, _, _ = merge([[rect(20, 20), plain("#9e1f26")], [rect(20, 20), plain("#0b62b0")]])
    check("a plain colour repaint of a connector has no ghost", not gh(root) and any(g.get("data-hold") for g in groups(root)), str([g.attrib for g in groups(root)]))
    root, _, _ = merge([[rect(20, 20), '<path data-replay="1" d="M140 50 L300 50" fill="none" stroke="#9e1f26"/>'], [rect(20, 20), '<path data-replay="2" d="M140 50 L300 50" fill="none" stroke="#0b62b0"/>']])
    check("a resend in another colour has no ghost", not gh(root), str([g.attrib for g in groups(root)]))
    tx = lambda r: f'<text data-replay="{r}" x="60" y="100" font-size="20" fill="#9e1f26">miss</text>'
    root, out, err = merge([[rect(20, 20), tx(1)], [rect(20, 20), tx(2)]])
    check("a changed data-replay on a text is ignored", not groups(root), str([g.attrib for g in groups(root)]))

    # a chained move: a part that arrived by a move moves again, and both moves keep a hook
    job = lambda x: f'<text x="{x}" y="100" font-size="20" text-anchor="middle" fill="#fff">job</text>'
    root, out, err = merge([[rect(20, 20), job(60)], [rect(20, 20), job(260)], [rect(20, 20), job(460)]])
    hooks = {g.get("data-at"): (g.get("data-move") or "").split() for g in groups(root) if g.get("data-until") != "1" or True}
    arrived = [(g.get("data-at"), (g.get("data-move") or "").split()) for g in groups(root) if g.get("data-until") is None or g.get("data-at") != "0"]
    check("the part that moved twice carries both numbers", ("1", ["1", "2"]) in arrived and ("2", ["2"]) in arrived, str(arrived))
    check("each move has a keyframe stub for its own step", all(f"@keyframes move-{i}" in out for i in (1, 2)) and '[data-move~="1"][data-at="1"]' in out and '[data-move~="2"][data-at="2"]' in out, out)
    # a dashed link has no draw: a replay value does not make it another part
    dash = lambda r: f'<path data-replay="{r}" d="M140 50 L300 50" fill="none" stroke="#555" stroke-dasharray="4 4"/>'
    root, out, err = merge([[rect(20, 20), dash(1)], [rect(20, 20), dash(2)]])
    check("a replay on a dashed link is ignored", not groups(root), str([g.attrib for g in groups(root)]))

    # outline shapes drawn with fill="none" are no connectors: they fade in with their part
    body = '<path d="M20,60 V140 A60,10 0 0 0 140,140 V60 A60,10 0 0 0 20,60 Z" fill="#fff" stroke="#111"/>'
    rim = '<path d="M20,60 A60,10 0 0 0 140,60" fill="none" stroke="#111"/>'
    shackle = '<path d="M290,50 V46 A6,6 0 0 1 302,46 V50" fill="none" stroke="#111"/>'
    lock = '<path d="M286,50 H306 V66 H286 Z" fill="#111"/>'
    barrier = '<rect x="60" y="150" width="24" height="24" fill="#ccc"/>'
    bar = '<path d="M60,162 H84" fill="none" stroke="#a00" stroke-width="4"/>'
    outline = '<path d="M400,20 H480 V80 H400 Z" fill="none" stroke="#111"/>'
    panel = '<rect x="10" y="10" width="200" height="170" fill="none" stroke="#111"/>'
    root, _, _ = merge([[panel], [panel, body, rim, lock, shackle, barrier, bar, outline]])
    drawn = [e.get("d") for e in root.iter(NS + "path") if "draw" in (e.get("class") or "").split()]
    check("an outline path with fill none does not draw", drawn == [], str(drawn))
    check("the rim fades in with the cylinder, in no link group", all(g.get("class") != "st link" for g in groups(root)))
    # the same two parts joined by an arrow are still joined: a connector without a head, and a marked one
    two = [rect(20, 20), rect(200, 20)]
    plain = '<path d="M140 50 L200 50" fill="none" stroke="#ddd"/>'
    marked = '<path d="M140 80 L200 80" fill="none" stroke="#ddd" marker-end="url(#a)"/>'
    root, _, _ = merge([two, two + [plain, marked]])
    drawn = [e.get("d") for e in root.iter(NS + "path") if "draw" in (e.get("class") or "").split()]
    check("connectors between two boxes still draw", sorted(drawn) == ["M140 50 L200 50", "M140 80 L200 80"], str(drawn))
    # links that sit inside an unfilled panel, frame or circle are still links: only a line whose two
    # ends lie on the edge of one filled shape is an outline
    frame = '<rect x="4" y="4" width="320" height="190" fill="none" stroke="#999" stroke-dasharray="4 4"/>'
    ring = '<circle cx="164" cy="100" r="90" fill="none" stroke="#999"/>'
    left, right = rect(20, 20), rect(148, 20)  # 8 units apart
    cases = {
        "a plain link across an 8 unit gap in a panel": ('<path d="M140 50 L148 50" fill="none" stroke="#ddd"/>', [left, right]),
        "a curved plain link in a panel": ('<path d="M80 80 C80 130 208 130 208 80" fill="none" stroke="#ddd"/>', [left, right]),
        "a bracket under a row in a panel": ('<path d="M80 80 V96 H208 V80" fill="none" stroke="#ddd"/>', [left, right]),
        "an axis line in a plot frame": ('<path d="M30 170 H300" fill="none" stroke="#ddd"/>', []),
        "a segment inside an unfilled circle": ('<path d="M164 100 L254 100" fill="none" stroke="#ddd"/>', []),
    }
    for name, (ln, boxes) in cases.items():
        for box in (frame, ring):
            root, _, _ = merge([[box] + boxes, [box] + boxes + [ln]])
            d = ln.split('d="')[1].split('"')[0]
            drawn = [e.get("d") for e in root.iter(NS + "path") if "draw" in (e.get("class") or "").split()]
            check(f"{name} draws ({'frame' if box is frame else 'circle'})", drawn == [d], str(drawn))
    # a marked arrow written on one line with its label is a connector, as it is on two lines
    one = '<path d="M140 50 L148 50" fill="none" stroke="#ddd" marker-end="url(#a)"/><text x="144" y="40" font-size="14" fill="#fff">go</text>'
    root, _, _ = merge([[left, right], [left, right, one]])
    drawn = [e.get("d") for e in root.iter(NS + "path") if "draw" in (e.get("class") or "").split()]
    check("a marked arrow on one line with its label draws", drawn == ["M140 50 L148 50"], str(drawn))
    # a shackle and its lock body on one line is one part
    icon = '<path d="M290,50 V46 A6,6 0 0 1 302,46 V50" fill="none" stroke="#111"/><path d="M286,50 H306 V66 H286 Z" fill="#111"/>'
    root, _, _ = merge([[], [icon]])
    drawn = [e.get("d") for e in root.iter(NS + "path") if "draw" in (e.get("class") or "").split()]
    check("a shackle on one line with its lock body does not draw", drawn == [], str(drawn))
    # the author's word wins either way, and fill="transparent" keeps working
    off = '<path data-connector="false" d="M140 50 L200 50" fill="none" stroke="#ddd"/>'
    on = '<path data-connector="true" d="M20,60 A60,10 0 0 0 140,60" fill="none" stroke="#111"/>'
    old = '<path d="M140 80 L200 80" fill="transparent" stroke="#ddd"/>'
    root, _, _ = merge([[panel, body], [panel, body, on, off, old]])
    drawn = sorted(e.get("d") for e in root.iter(NS + "path") if "draw" in (e.get("class") or "").split())
    check("data-connector=true draws a shape, false stops a link, transparent stays a part", drawn == ["M20,60 A60,10 0 0 0 140,60"], str(drawn))
    check("data-connector=false is no link in the tiers", all(g.get("class") != "st link" or g.find(NS + "path").get("data-connector") == "true" for g in groups(root)))

    # two new boxes drawn one after the other (one group) and a link between them: the boxes
    # arrive first, the link draws after, and a part no link touches follows the link
    root, _, _ = merge([[], [rect(20, 20), rect(200, 20), arrow(140, 50, 200, 50), label(80, 150, "cap")]])
    check("peers in one group arrive together, the link follows a lead later", tm(group_with(root, "rect", x="20")) == (0, 0) and tm(group_with(root, "path", d="M140 50 L200 50")) == (0, 1))
    check("a caption far from the link keeps its old tier", tm(group_with(root, "text")) == (1, None))

    # a step whose first part is new starts at tier 0, not behind a link that is not there
    root, _, _ = merge([[rect(20, 20)], [rect(20, 20), rect(20, 120), arrow(140, 150, 200, 150), rect(200, 120)]])
    got = sorted(tm(g) for g in groups(root))
    check("two new boxes and their link: the source first, the link a lead later", got == [(0, 0), (0, 1), (1, 0)], str(got))

    # a repainted box that a link points at: the old copy leaves after the new copy's tier
    root, _, _ = merge([[rect(20, 20), rect(300, 20, "#555555")], [rect(20, 20), arrow(140, 50, 300, 50), rect(300, 20, "#c97b2a")]])
    gs = groups(root)
    old = [g for g in gs if g.get("data-hold")][0]
    new = [g for g in gs if g.get("data-at") == "1" and g.get("data-hold") is None and g.find(NS + "rect") is not None][0]
    check("the repainted box changes after its link has landed", tm(new) == (1, 2), str(new.attrib))
    check("the old copy leaves at the time of the new one", "--to:0" in old.get("style") and "var(--m-pace) * 1 + var(--m-lead) * 2" in old.get("style"), old.get("style"))
    check("a held copy without a link has exit tier 0", "--to:0" in group_with(merge([[rect(20, 20, "#555555")], [rect(20, 20, "#0b62b0")]])[0], "rect", fill="#555555").get("style"))

    # values and a far caption fall into one group; the hull of that group is not the group.
    # A link that starts in the gap between them, at a shown part, is not a link that
    # leaves the group: both links start at once and both values wait one tier.
    circ = lambda cx, cy: f'<circle cx="{cx}" cy="{cy}" r="32" fill="#fff" stroke="#141110"/>'
    val = lambda x, y, t: f'<text x="{x}" y="{y}" font-size="18" text-anchor="middle" fill="#141110">{t}</text>'
    cap = '<text x="20" y="32" font-size="18" text-anchor="start" fill="#66615e">forward pass: values</text>'
    base = [circ(110, 215), circ(370, 90), circ(370, 340)]
    root, _, _ = merge([base, base + [arrow(138.8, 201.1, 338.5, 105.2), arrow(138.8, 228.9, 338.5, 324.8), val(370, 46, "0.5"), val(370, 296, "0.3"), cap]])
    up = group_with(root, "path", d="M138.8 201.1 L338.5 105.2").get("data-tier")
    down = group_with(root, "path", d="M138.8 228.9 L338.5 324.8").get("data-tier")
    vals = group_with(root, "text", y="46").get("data-tier")
    check("a link that starts in the hull of a spread group still starts at once", (up, down) == ("0", "0"), f"links {up}, {down}")
    check("the values wait for the links, not behind them", vals == "1", f"values {vals}")
    # a link that does start at a part of the group (a box with its label) still waits for it
    root, _, _ = merge([[], [rect(20, 20), label(80, 55, "a"), arrow(140, 50, 200, 50)]])
    check("a link that leaves a new box still follows it", tm(group_with(root, "path", d="M140 50 L200 50")) == (0, 1))

    # a request and its reply, and a cycle, end within the budget: no back edge lifts a part
    def span(tms):
        return max(k * 0.4 + c * 0.15 for k, c in tms)
    root, _, _ = merge([[], [rect(20, 20), arrow(140, 40, 300, 40), rect(300, 20), arrow(300, 60, 140, 60)]])
    tt = [tm(g) for g in groups(root)]
    check("arrows both ways between two new boxes", span(tt) <= 0.4 + 0.15 and max(k for k, _ in tt) <= 1, str(tt))
    tri = [rect(20, 20), arrow(140, 50, 300, 50), rect(300, 20), arrow(340, 80, 240, 200), rect(160, 200), arrow(160, 230, 60, 80)]
    root, _, _ = merge([[], tri])
    tt = [tm(g) for g in groups(root)]
    check("a three-box cycle ends within two paces", span(tt) <= 0.8 and max(k for k, _ in tt) <= 2, str(sorted(tt)))

    # the same input merges to the same bytes under any hash seed: two boxes with texts that
    # both move in one step are numbered in row order, not in set order
    def box_with(x, y, name, val):
        return [rect(x, y), label(x + 60, y + 25, name), label(x + 60, y + 50, val)]
    series = [
        [*box_with(20, 20, "C", "300"), *box_with(20, 120, "D", "250"), *box_with(20, 220, "E", "100")],
        [*box_with(300, 20, "C", "300"), *box_with(300, 120, "D", "250"), *box_with(300, 220, "E", "100")],
    ]
    with tempfile.TemporaryDirectory() as d:
        paths = []
        for i, body in enumerate(series):
            p = os.path.join(d, f"s{i}.svg")
            open(p, "w", encoding="utf-8").write("\n".join([HEAD] + body + ["</svg>"]) + "\n")
            paths.append(p)
        outs = []
        for seed in ("0", "1", "2", "3", "4", "5"):
            o = os.path.join(d, "o.svg")
            r = subprocess.run([sys.executable, os.path.join(HERE, "merge_steps.py"), o, *paths], capture_output=True, text=True, env={**os.environ, "PYTHONHASHSEED": seed})
            outs.append((open(o, "rb").read(), r.stdout, r.stderr))
        moves = outs[0][0].count(b"data-move=")
        check("the hash seed test input has moves", moves >= 6, str(moves))
        check("merged bytes, stub and warnings are the same under six hash seeds", all(o == outs[0] for o in outs))

    # a label inside an inner box that no link touches stays on the old timing, though the frame around it is linked
    frame = '<rect x="300" y="20" width="300" height="200" fill="none" stroke="#999"/>'
    inner = '<rect data-key="inner" x="400" y="80" width="100" height="60" fill="#3b6e8f"/>'
    root, _, _ = merge([[rect(20, 20)], [rect(20, 20), arrow(140, 50, 300, 50), frame, inner, rect(20, 400), label(450, 115, "in")]])
    check("a label inside an unlinked inner box does not follow the frame around it", tm(group_with(root, "text", y="115")) == tm(group_with(root, "rect", x="400")), str((tm(group_with(root, "text", y="115")), tm(group_with(root, "rect", x="400")))))

    # A chain too long for the step budget gets a shorter pace and lead on every part of the step;
    # a chain that fits keeps the house timing and carries no override.
    def chain(n):
        body = []
        for i in range(n + 1):
            body.append(rect(20 + i * 180, 20))
            if i < n:
                body.append(arrow(140 + i * 180, 50, 20 + (i + 1) * 180, 50))
        return [[], body]
    pace = lambda root: sorted({re.search(r"--m-pace:([\d.]+)s", g.get("style")).group(1) for g in groups(root) if "--m-pace" in g.get("style")})
    root, _, _ = merge(chain(2))
    check("a chain of two links keeps the house timing", not pace(root) and "--m-pace" not in ET.tostring(root, encoding="unicode"))
    root, _, err = merge(chain(9))
    p9 = pace(root)
    check("a chain of nine links gets one shorter pace on every part", len(p9) == 1 and 0.045 < float(p9[0]) < 0.2 and all("--m-pace" in g.get("style") for g in groups(root)), str(p9))
    ends = []
    for g in groups(root):
        st = g.get("style")
        k, c = int(re.search(r"--t:(-?\d+)", st).group(1)), int(re.search(r"--c:(-?\d+)", st).group(1))
        pc, ld = float(re.search(r"--m-pace:([\d.]+)s", st).group(1)), float(re.search(r"--m-lead:([\d.]+)s", st).group(1))
        ends.append(k * pc + c * ld + (0.7 if g.get("class") == "st link" else 0.45))
    check("the step then ends within 1.6 s", max(ends) <= 1.6, f"{max(ends):.3f}")
    boxes = [float(re.search(r"--t:(\d+)", group_with(root, "rect", x=str(20 + i * 180)).get("style")).group(1)) for i in range(10)]
    check("its boxes keep their order", boxes == sorted(set(boxes)) and len(boxes) == 10, str(boxes))
    root, _, err = merge(chain(40))
    check("a chain too long to read warns", "less than 45 ms" in err, err.strip()[:120])

    # A box that waits for an old part to leave: CSS adds the exit wait unscaled, so the step's factor
    # may not go below EXIT / PACE, or later boxes and the link out of the waiting box start first.
    ell = '<ellipse cx="560" cy="50" rx="60" ry="30" fill="#3b6e8f"/>'
    root, _, err = merge([[ell], chain(9)[1]])  # box 5 (x 920) sits where the ellipse was
    pv = lambda g, n: int(re.search(rf"--{n}:(-?\d+)", g.get("style")).group(1))

    def start(g):
        st = g.get("style")
        pc, ld = float(re.search(r"--m-pace:([\d.]+)s", st).group(1)), float(re.search(r"--m-lead:([\d.]+)s", st).group(1))
        return pv(g, "t") * pc + pv(g, "c") * ld + (0.27 if g.get("data-wait") is not None else 0)
    hop = [g for g in groups(root) if g.get("data-hop") and g.get("data-at") == "1"]
    wb = [g for g in hop if g.get("data-wait") is not None]
    check("a chain box over an old part waits", len(wb) == 1, str([g.attrib for g in hop][:3]))
    fac = {round(float(re.search(r"--m-pace:([\d.]+)s", g.get("style")).group(1)) / 0.4, 3) for g in hop}
    check("a step with a waiting chain box keeps its factor at 0.675 or more", len(fac) == 1 and min(fac) >= 0.675 - 1e-3, str(fac))
    after = [g for g in hop if g.get("class") == "st obj" and pv(g, "t") > pv(wb[0], "t")]  # the boxes after it
    check("later boxes start no earlier than the waiting box", all(start(g) >= start(wb[0]) - 1e-6 for g in after), str(sorted(round(start(g), 3) for g in after)) + f" wait {start(wb[0]):.3f}")
    late = max(start(g) + (0.7 if g.get("class") == "st link" else 0.45) for g in hop)
    check("the step ends within 1.6 s or warns that it cannot", late <= 1.6 or "cannot be compressed" in err, f"{late:.3f} {err.strip()[:100]}")

    # A link that touches no part (an open bracket 22 units under the first and the last box) is placed
    # at the latest time already placed in its step, not at the step's start.
    br = '<path d="M45 122 L45 140 L%d 140 L%d 122" fill="none" stroke="#ddd"/>' % (20 + 3 * 180 + 60, 20 + 3 * 180 + 60)
    root, _, _ = merge([[], chain(3)[1] + [br]])
    bg = group_with(root, "path", d=br[9:br.index('" fill')])
    last = group_with(root, "rect", x=str(20 + 3 * 180))
    check("an unattached link is placed with the last part of its step, not at the start", tm(bg) >= tm(last) and tm(bg)[0] > 0, str((tm(bg), tm(last))))

    print(f"{failed} failed" if failed else "all passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
