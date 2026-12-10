#!/usr/bin/env python3
"""Flag motion that docs/motion.md rules out. Usage: lint.py FILE...

Reads CSS (a deck's theme.css or a section file's <style>) and Manim
scene files (.py). Prints one line per finding and exits 1 if any.
"""
import re
import sys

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


def main(paths):
    bad = 0
    for p in paths:
        src = open(p, encoding="utf-8").read()
        rules = PY_RULES if p.endswith(".py") else CSS_RULES
        if p.endswith(".py") and ("house_style" in p or "house_math" in p):
            continue
        seen = set()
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
