#!/usr/bin/env python3
"""Checks for lint.py. Run: python3 engine/motion-tools/test_lint.py"""
import os
import struct
import subprocess
import sys
import tempfile
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "..", "test", "lint")
LINT = os.path.join(HERE, "lint.py")
failed = 0


def check(name, ok, detail=""):
    global failed
    print(f"{'ok  ' if ok else 'FAIL'} {name}{': ' + detail if detail and not ok else ''}")
    failed += not ok


def lint(*paths):
    r = subprocess.run([sys.executable, LINT, *paths], capture_output=True, text=True)
    return r.returncode, r.stdout


def png(path, w, h, drawn):
    """RGBA PNG, transparent except a block of `drawn` rows of opaque pixels."""
    rows = b""
    for y in range(h):
        px = b"\xff\xff\xff\xff" * w if y < drawn else b"\x00\x00\x00\x00" * w
        rows += b"\x00" + px
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                           + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


rc, out = lint(os.path.join(FIX, "pop.py"))
check("a long run_time is flagged", "run_time=3.0" in out, out)
check("a run_time marked # lint: long passes", "run_time=2.4" not in out, out)
check("self.add after the first play is flagged", "self.add after the first self.play" in out, out)
check("a scene that ends fading out is flagged", "the last play fades out" in out, out)
check("a clean scene passes", lint(os.path.join(FIX, "ok.py"))[0] == 0)
check("self.add before the first play is allowed", "ok.py" not in out)

rc, out = lint(os.path.join(FIX, "fine.py"))
check("a ValueTracker and the redraw_fade object may be added after a play", rc == 0, out)
check("fading a helper while the result stays is not flagged", "fades out" not in out, out)
rc, out = lint(os.path.join(FIX, "marked.py"))
check("# lint: ok exempts a self.add and a closing fade", rc == 0, out)

rc, out = lint(os.path.join(FIX, "delay.css"))
lines = sorted(int(l.split(":")[1]) for l in out.splitlines() if l)
check("a --d on parts of every step is flagged", 2 in lines and "--d-extra" in out, out)
check("transition-delay on a stepped part is flagged", 3 in lines, out)
check("--d under a step selector, the back rule, --d-extra and an unstepped delay pass; house forms in a deck file are flagged", lines == [2, 3, 8, 9, 10, 11], out)
rc, out = lint(os.path.join(FIX, "delay-theme.css"))
tl = sorted(int(l.split(":")[1]) for l in out.splitlines() if l)
check("only the theme file may compute --d in the house forms", tl == [5], out)
theme = os.path.join(HERE, "..", "..", "themes", "minimal", "theme.css")
rc, out = lint(theme)
check("the house theme's own delay rules are not flagged", "--d-extra" not in out and "transition-delay" not in out, out)

rc, out = lint(os.path.join(FIX, "chain-late.svg"))
check("a box of a chain whose data-d starts it after the head of its link is flagged", rc == 1 and "chain-late.svg:8" in out and "starts it after a link" in out, out)
rc, out = lint(os.path.join(FIX, "chain-label.svg"))
check("a label (text alone) with a data-d is not a box and passes", rc == 0, out)
rc, out = lint(os.path.join(FIX, "chain-parallel.svg"))
check("the link that touches the box counts, not a link of another chain", rc == 1 and "chain-parallel.svg:17" in out and out.count("\n") == 1, out)
rc, out = lint(os.path.join(FIX, "chain-first.svg"))
check("the first box of a chain with a data-d its outgoing link lacks is flagged", rc == 1 and "chain-first.svg:2" in out, out)
check("a chain on its pace passes", lint(os.path.join(FIX, "chain-on-pace.svg"))[0] == 0)
check("a box and its link carrying the same data-d pass", lint(os.path.join(FIX, "chain-shifted.svg"))[0] == 0)
rc, out = lint(os.path.join(FIX, "chain-repaint.svg"))
check("a box that repaints a held part already on screen is not flagged", rc == 0, out)

rc, out = lint(os.path.join(FIX, "chain-pill.svg"))
check("a pill-shaped box (H and A commands) is not measured as a box reaching the origin", rc == 0, out)
rc, out = lint(os.path.join(FIX, "chain-line.svg"))
check("a <line> link into a delayed box is flagged", rc == 1 and "chain-line.svg:8" in out, out)
rc, out = lint(os.path.join(FIX, "chain-relative.svg"))
check("a link written with relative commands ends where it lands", rc == 1 and "chain-relative.svg:8" in out, out)

rc, out = lint("/nonexistent/poster.png")
check("a missing poster is a finding, not a crash", rc == 1 and "Traceback" not in out and "cannot read" in out, out)

d = tempfile.mkdtemp()
png(os.path.join(d, "empty.png"), 40, 20, 0)
png(os.path.join(d, "full.png"), 40, 20, 10)
rc, out = lint(os.path.join(d, "empty.png"))
check("an empty poster is flagged", rc == 1 and "poster is empty" in out, out)
check("a drawn poster passes", lint(os.path.join(d, "full.png"))[0] == 0)

print(f"{failed} failed" if failed else "all passed")
sys.exit(1 if failed else 0)
