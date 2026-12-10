#!/usr/bin/env python3
"""Compare two versions of merge_steps.py on real step series.

usage: regress.py BASE_MERGE_STEPS.py NEW_MERGE_STEPS.py < sets

Each line of stdin is one series: "name file1.svg file2.svg ...". Both scripts
merge every series into a scratch folder (nothing is written next to the
sources). The report gives, for each series that differs, the counts of held,
moved, waiting and grouped parts before and after, and every part that was
static (outside any group) and now sits in a group, which means it is faded in
and out where it used to stay put. Exit 1 when any static part became grouped,
unless the series name is in the ALLOW environment variable (comma separated),
so a change that is meant to do it has to say so.
"""
import os
import re
import subprocess
import sys
import tempfile

DRAWN = ("<rect", "<text", "<path", "<line", "<circle", "<polygon", "<ellipse")


def parse(path):
    static, grouped, cur = set(), {}, None
    for ln in open(path, encoding="utf-8"):
        ln = ln.rstrip("\n")
        if ln.startswith('<g class="st'):
            cur = ln
            continue
        if ln == "</g>" and cur:
            cur = None
            continue
        s = re.sub(r'\sstyle="--j:\d+"', "", ln.strip())
        if cur is None:
            if s.startswith(DRAWN):
                static.add(s)
        else:
            grouped.setdefault(s, []).append(re.search(r'data-at="\d+"(?: data-until="\d+")?', cur).group(0))
    return static, grouped


def counts(path):
    text = open(path, encoding="utf-8").read()
    return {
        "hold": text.count('data-hold="1"'),
        "move": len(re.findall(r'data-move="\d+"', text)),
        "wait": text.count('data-wait="1"'),
        "groups": text.count('<g class="st'),
    }


def merge(script, out, files):
    r = subprocess.run([sys.executable, script, out, *files], capture_output=True, text=True)
    return r.returncode, r.stderr.count("merge_steps:")


def main(base, new):
    allow = {x for x in os.environ.get("ALLOW", "").split(",") if x}
    bad = changed = total = 0
    with tempfile.TemporaryDirectory() as d:
        for line in sys.stdin:
            parts = line.split()
            if len(parts) < 3:
                continue
            name, files = parts[0], parts[1:]
            total += 1
            a, b = os.path.join(d, name + ".base.svg"), os.path.join(d, name + ".new.svg")
            rc_a, _ = merge(base, a, files)
            rc_b, warn_b = merge(new, b, files)
            if rc_b != 0:
                print(f"{name}: the new script fails (exit {rc_b})")
                bad += 1
                continue
            if rc_a != 0:
                continue
            ca, cb = counts(a), counts(b)
            sa, ga = parse(a)
            sb, gb = parse(b)
            lost = [s for s in sa - sb if s in gb]
            diff = ca != cb or lost
            if not diff:
                continue
            changed += 1
            print(f"{name}: " + ", ".join(f"{k} {ca[k]}->{cb[k]}" for k in ca if ca[k] != cb[k]) + f", warnings {warn_b}")
            for s in lost:
                print(f"  static -> grouped {gb[s]}: {s[:110]}")
            if lost and name not in allow:
                bad += 1
    print(f"{total} series, {changed} differ, {bad} unexplained")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
