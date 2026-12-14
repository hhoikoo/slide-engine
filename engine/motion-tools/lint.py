#!/usr/bin/env python3
"""Flag motion that docs/motion.md rules out. Usage: lint.py FILE...

Reads CSS (a deck's theme.css or a section file's <style>), Manim scene
files (.py) and posters (.png). Prints one line per finding and exits 1
if any. For a Manim scene it also flags:
- run_time above 1.6 s (a continuous sweep that the argument needs may
  say so with a "# lint: long" comment on the line);
- self.add after the first self.play in construct: the object pops in
  (a ValueTracker and the object S.redraw_fade returns are not drawn, so
  they pass);
- a last self.play that fades out everything drawn: the last frame, which is
  the poster and the print still, would be empty. Fading a helper while
  other objects stay on screen passes.
A line that says "# lint: ok" is exempt from the two rules above.
A poster is flagged when almost nothing in it is drawn.
A merged figure (.svg) is checked for one thing only, and the CSS rules below do not
apply to it: a box of a chain whose data-d delay is longer than that of a link
touching it. See svg_findings.
For CSS it flags a rule that overrides the engine's delays: transition-delay
on a stepped part, or --d on parts of every step. See css_findings.
"""
import re
import struct
import sys
import zlib

CSS_RULES = [
    (r"cubic-bezier\([^)]*?,\s*(1\.[0-9]*[1-9]|[2-9][\d.]*)\s*,", "overshoot easing (a y value above 1): no bounce or pop"),
    (r"cubic-bezier\([^,]*,\s*(1\.[0-9]*[1-9]|[2-9][\d.]*)\s*,", "overshoot easing (a y value above 1): no bounce or pop"),
    (r"\binfinite\b", "a loop: only a flow that the current step argues may loop; scope it to that step"),
    (r"@keyframes[^{]*\{[^}]*\bscale\(\s*0?\.[0-5]", "entrance from a small scale: appear by opacity"),
    (r"rotate\(", "rotation: nothing on a slide spins or wobbles"),
    (r"(?<![\w.-])(\d*\.\d+|\d+)s\b", None),  # durations, checked below
]
PY_RULES = [
    (r"\b(Write|DrawBorderThenFill|AddTextLetterByLetter|AddTextWordByWord)\(", "text is faded in (Math.fade_in), never written stroke by stroke"),
    (r"\b(Indicate|Wiggle|Circumscribe|Flash|ApplyWave|Wiggle|FocusOn)\(", "attention effect: emphasise with a colour change"),
    (r"\b(SpinInFromNothing|GrowFromCenter|DrawBorderThenFill)\(", "growth entrance: appear by opacity, draw lines with Math.draw"),
    (r"rate_func\s*=\s*(there_and_back|wiggle|rush_into|rush_from|running_start|double_smooth)", "showy rate function: use EASE_MOVE or EASE_DRAW"),
    (r"background_color\s*=", "background is set by HouseStyle and must stay transparent in the WebM"),
]


RUN_TIME = re.compile(r"run_time\s*=\s*([0-9]*\.?[0-9]+)")


def scene_findings(path, src):
    """Findings that need the structure of a scene: (line, message)."""
    out = []
    lines = src.splitlines()
    for i, ln in enumerate(lines, 1):
        for m in RUN_TIME.finditer(ln):
            if float(m.group(1)) > 1.6 and "lint: long" not in ln:
                out.append((i, f"run_time={m.group(1)}: a single change takes at most 1.6 s (mark a needed sweep with # lint: long)"))
    # per construct: self.add after the first self.play
    for m in re.finditer(r"^( *)def construct\(self\)[^\n]*:\n", src, re.M):
        indent = len(m.group(1))
        start = src.count("\n", 0, m.end())
        end = len(lines)
        for j in range(start, len(lines)):
            if lines[j].strip() and len(lines[j]) - len(lines[j].lstrip()) <= indent:
                end = j
                break
        body_src = "\n".join(lines[start:end])
        # objects that are not drawn: a ValueTracker, and the redrawn object that
        # S.redraw_fade returns, which the skill adds before it plays its animation
        quiet = set(re.findall(r"^\s*(\w+)\s*=\s*(?:\w+\.)?ValueTracker\(", body_src, re.M))
        quiet |= set(re.findall(r"^\s*(\w+)\s*,\s*\w+\s*=\s*[\w.]*redraw_fade\(", body_src, re.M))
        assigned = set(re.findall(r"^\s*(\w+)\s*=", body_src, re.M)) - quiet
        played, last_play, seen_names = False, None, set()
        for j in range(start, end):
            ln = lines[j]
            if re.search(r"self\.play\(", ln):
                played = True
                last_play = j
            elif played and re.search(r"self\.add\(", ln) and "lint: ok" not in ln:
                m = re.search(r"self\.add\((.*)\)", ln)
                args = set(re.findall(r"[A-Za-z_]\w*", m.group(1))) if m else set()
                if not (args and args <= quiet):
                    out.append((j + 1, "self.add after the first self.play: the object pops in; fade it in (mark a deliberate add with # lint: ok)"))
            if re.search(r"self\.(play|add)\(", ln):
                seen_names |= set(re.findall(r"[A-Za-z_]\w*", ln)) & assigned
        if last_play is not None:
            call, depth = [], 0
            for j in range(last_play, end):
                call.append(lines[j])
                depth += lines[j].count("(") - lines[j].count(")")
                if depth <= 0:
                    break
            text = " ".join(call)
            faded = set()
            for fm in re.finditer(r"(?:fade_out|FadeOut)\(", text):
                d, k = 1, fm.end()
                while k < len(text) and d:
                    d += (text[k] == "(") - (text[k] == ")")
                    k += 1
                faded |= set(re.findall(r"[A-Za-z_]\w*", text[fm.end():k]))
            # the last frame is empty only when everything drawn fades out; a
            # helper that fades while the result stays on screen is fine
            everything = "self.mobjects" in text or not (seen_names - faded)
            if re.search(r"fade_out|FadeOut", text) and everything and "lint: ok" not in text:
                out.append((last_play + 1, "the last play fades out: the last frame is the poster and the print still, keep the result on screen (mark a deliberate fade with # lint: ok)"))
    return out


# The forms the house theme computes --d in, each ending in the deck's --d-extra.
_EXTRA = r"var\(--d-extra(?:\s*,\s*0s)?\)"
HOUSE_D = re.compile(
    r"(?<![\w-])--d\s*:\s*calc\(\s*(?:"
    r"var\(--m-after-link\)\s*\*\s*var\(--t(?:\s*,\s*0)?\)(?:\s*\+\s*var\(--m-exit\))?"
    r"|var\(--m-pace\)\s*\*\s*var\(--t(?:\s*,\s*0)?\)\s*\+\s*var\(--m-lead\)\s*\*\s*var\(--c(?:\s*,\s*0)?\)(?:\s*\+\s*var\(--m-exit\))?"
    r"|var\(--m-exit\)"
    r")\s*\+\s*" + _EXTRA + r"\s*\)\s*;?")

STEPPED = re.compile(r"\[data-(?:at|until|tier|wait|hold)\b|\.st\b|\.draw\b")


def css_findings(src):
    """Rules that drop the engine's delays: (line, message).

    The theme sets --d on each stepped part from its tier, and from the part
    it waits for. A deck rule that sets transition-delay on such a part, or
    sets --d without naming a step, replaces that delay for every step, and
    the waits are lost with no sign. A deck adds its own delay with
    --d-extra, which the theme adds to the tier and wait delays; --d on a
    selector with data-step (one step's rule), the back rule that sets
    --d to 0s, and the house theme file's own forms (tier, tier plus exit, or exit,
    each plus --d-extra) in a file that starts with /* @theme ... */ stay allowed.
    """
    out = []
    # only the theme file itself computes --d in the house forms: a deck rule that does is flagged
    is_theme = bool(re.match(r"\s*/\*\s*@theme\b", src))
    # blank the comments, keeping the line breaks, so line numbers stay true
    src = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), src, flags=re.S)
    for m in re.finditer(r"([^{}@]+)\{([^{}]*)\}", src):
        sel, body = m.group(1), m.group(2)
        # a section file puts markdown and a <style> tag before its first rule
        cut = max((x.end() for x in re.finditer(r"<style[^>]*>|<!--.*?-->|^---\s*$", sel, re.M | re.S)), default=0)
        start = m.start(1) + cut
        sel = sel[cut:]
        line = src.count("\n", 0, start + len(sel) - len(sel.lstrip())) + 1
        if re.search(r"(?<![\w-])transition-delay\s*:", body) and STEPPED.search(sel):
            out.append((line, "transition-delay on a stepped part replaces the engine's tier, wait and hold delays: set --d-extra to add a delay"))
        elif re.search(r"(?<![\w-])--d\s*:", body) and not (is_theme and HOUSE_D.search(body)) and not re.search(r"\[data-step\b", sel) and "data-motion-dir" not in sel and (STEPPED.search(sel) or "[data-d" in sel):
            out.append((line, "--d on parts of every step replaces the engine's tier and wait delays: set --d-extra to add a delay, or name the step with [data-step=\"k\"]"))
    return out


def _nums(txt):
    return [float(x) for x in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", txt)]


def _shape_box(tag):
    """Bounding box (x0, y0, x1, y1) of a rect, circle, ellipse or path tag, or None."""
    name = re.match(r"<(\w+)", tag).group(1)
    def attr(n):
        m = re.search(r'\s' + n + r'="(-?[\d.]+)', tag)
        return float(m.group(1)) if m else None
    if name == "rect" and None not in (attr("x"), attr("y"), attr("width"), attr("height")):
        return (attr("x"), attr("y"), attr("x") + attr("width"), attr("y") + attr("height"))
    if name in ("circle", "ellipse") and attr("cx") is not None and attr("cy") is not None:
        rx = attr("rx") if attr("rx") is not None else attr("r") or 0
        ry = attr("ry") if attr("ry") is not None else attr("r") or 0
        return (attr("cx") - rx, attr("cy") - ry, attr("cx") + rx, attr("cy") + ry)
    if name == "path":
        d = re.search(r'\sd="([^"]*)"', tag)
        n = _nums(d.group(1)) if d else []
        if len(n) >= 4:
            xs, ys = n[0::2], n[1::2]
            return (min(xs), min(ys), max(xs), max(ys))
    return None


def _link_ends(tag):
    """First and last point of a link path (M, L, H, V and C taken as written, absolute)."""
    d = re.search(r'\sd="([^"]*)"', tag)
    if not d:
        return []
    x = y = None
    first = None
    for cmd, args in re.findall(r"([MLHVCQSTAmlhvcqsta])([^MLHVCQSTAmlhvcqsta]*)", d.group(1)):
        n = _nums(args)
        if cmd.upper() == "H" and n and y is not None:
            x = n[-1]
        elif cmd.upper() == "V" and n and x is not None:
            y = n[-1]
        elif len(n) >= 2:
            x, y = n[-2], n[-1]
        if first is None and x is not None and y is not None:
            first = (x, y)
    return [first, (x, y)] if first and x is not None else []


def svg_findings(src):
    """A merged figure whose deck delay (--d-extra, from data-d) starts a box of a chain after a link that touches it.

    In a link graph (data-hop) a box is timed to be solid as the head of the link
    into it lands, and the link out of it starts a lead after it has begun to
    fade in. A box with a delay of its own that a link touching it does not carry
    starts after that head lands, or the link leaves it while it is empty. A link
    touches a box when one of its two ends lies within 6 units of a shape of the
    box (read from rect, circle, ellipse and path attributes, so the box's outline
    is approximate for curved paths). A group of text alone (a label that follows
    its link) has no shape and is not a box: a delay on a label is deliberate.
    """
    groups = []
    for m in re.finditer(r"(<g\b[^>]*\bdata-hop=[^>]*>)(.*?)</g>", src, re.S):
        tag, body = m.group(1), m.group(2)
        at = re.search(r'data-at="(\d+)"', tag)
        cls = re.search(r'class="([^"]*)"', tag)
        style = re.search(r'style="([^"]*)"', tag)
        if not (at and cls and style):
            continue
        extra = re.search(r"--d-extra:\s*(-?[\d.]+)s?\b", style.group(1))
        shapes = [b for b in (_shape_box(t) for t in re.findall(r"<(?:rect|circle|ellipse|path)\b[^>]*>", body)) if b]
        ends = [e for t in re.findall(r"<path\b[^>]*>", body) for e in _link_ends(t)]
        groups.append(dict(line=src.count("\n", 0, m.start()) + 1, at=at.group(1), link="link" in cls.group(1).split(),
                           extra=float(extra.group(1)) if extra else 0.0, shapes=shapes, ends=ends))
    out = []
    for g in groups:
        if g["link"] or g["extra"] <= 0 or not g["shapes"]:
            continue
        touching = [l["extra"] for l in groups if l["link"] and l["at"] == g["at"] and any(
            b[0] - 6 <= e[0] <= b[2] + 6 and b[1] - 6 <= e[1] <= b[3] + 6 for e in l["ends"] for b in g["shapes"])]
        if touching and g["extra"] > min(touching) + 1e-9:
            out.append((g["line"], f"data-d of {g['extra']:g}s on a box of a chain starts it after a link that touches it (that link carries {min(touching):g}s): give the link the same data-d, or drop it"))
    return out


def png_opaque_share(path):
    """Share of pixels that are drawn: alpha above 16 for RGBA, not the corner colour otherwise."""
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos, idat, w = 8, b"", 0
    ctype = depth = 0
    while pos < len(data):
        n, t = struct.unpack(">I4s", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + n]
        if t == b"IHDR":
            w, h, depth, ctype, _, _, interlace = struct.unpack(">IIBBBBB", chunk)
            if interlace or depth != 8 or ctype not in (2, 6):
                return None
        elif t == b"IDAT":
            idat += chunk
        pos += 12 + n
    bpp = 4 if ctype == 6 else 3
    raw, stride, prev, drawn, first = zlib.decompress(idat), w * bpp, bytearray(w * bpp), 0, None
    p = 0
    for _ in range(h):
        f, row = raw[p], bytearray(raw[p + 1:p + 1 + stride])
        p += 1 + stride
        for i in range(stride):
            a = row[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            if f == 1: row[i] = (row[i] + a) & 255
            elif f == 2: row[i] = (row[i] + b) & 255
            elif f == 3: row[i] = (row[i] + (a + b) // 2) & 255
            elif f == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                row[i] = (row[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        for x in range(w):
            px = row[x * bpp:(x + 1) * bpp]
            if ctype == 6:
                drawn += px[3] > 16
            else:
                first = first or bytes(px)
                drawn += bytes(px) != first
        prev = row
    return drawn / float(w * h)


def main(paths):
    bad = 0
    for p in paths:
        if p.endswith(".png"):
            try:
                share = png_opaque_share(p)
            except OSError as error:
                print(f"{p}: cannot read the poster ({error.strerror or error})")
                bad += 1
                continue
            if share is not None and share < 0.005:
                print(f"{p}: poster is empty ({share:.2%} of pixels drawn): end the scene on the finished figure")
                bad += 1
            continue
        try:
            src = open(p, encoding="utf-8").read()
        except OSError as error:
            print(f"{p}: cannot read the file ({error.strerror or error})")
            bad += 1
            continue
        if p.endswith(".svg"):
            for line, msg in svg_findings(src):
                print(f"{p}:{line}: {msg}")
                bad += 1
            continue
        rules = PY_RULES if p.endswith(".py") else CSS_RULES
        if p.endswith(".py") and ("house_style" in p or "house_math" in p):
            continue
        seen = set()
        if p.endswith(".py"):
            for line, msg in scene_findings(p, src):
                print(f"{p}:{line}: {msg}")
                bad += 1
        if not p.endswith(".py"):
            for line, msg in css_findings(src):
                print(f"{p}:{line}: {msg}")
                bad += 1
        for pat, msg in rules:
            for m in re.finditer(pat, src):
                line = src.count("\n", 0, m.start()) + 1
                if msg is None:
                    secs = float(m.group(1))
                    if secs > 1.6 and "infinite" not in src.splitlines()[line - 1]:
                        msg2 = f"{secs}s: a single change takes at most 1.6 s"
                        if (line, msg2) not in seen:
                            print(f"{p}:{line}: {msg2}")
                            seen.add((line, msg2)); bad += 1
                    continue
                if (line, msg) in seen:
                    continue
                seen.add((line, msg))
                print(f"{p}:{line}: {msg}")
                bad += 1
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
