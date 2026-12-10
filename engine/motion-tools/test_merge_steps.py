#!/usr/bin/env python3
"""Checks for merge_steps.py. Run: python3 engine/motion-tools/test_merge_steps.py

Merges a small series whose connectors already carry a class and a
pathLength, and checks that the output parses as XML (a repeated attribute
does not) and that "draw" joins the existing class list.
"""
import os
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

    print(f"{failed} failed" if failed else "all passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
