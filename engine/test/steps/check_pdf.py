"""Checks the PDF of the test deck: the interactive slide prints its poster.

Usage, from the repo root, after make pdf DIR=engine/test/steps:
  uv run --with pymupdf python engine/test/steps/check_pdf.py
"""
import pathlib
import sys

import pymupdf

pdf = pathlib.Path(__file__).parent / "output" / "slides.pdf"
doc = pymupdf.open(pdf)
failed = 0


def check(name, ok, detail=""):
    global failed
    print(("ok   " if ok else "FAIL ") + name + (": " + detail if detail else ""))
    if not ok:
        failed += 1


check("the PDF has one page per slide", doc.page_count == 15, str(doc.page_count))
page = doc[10]
images = page.get_images(full=True)
text = page.get_text()
check("the interactive slide prints its poster as an image", len(images) >= 1, str(len(images)))
check("the interactive slide prints no controls", "Align" not in text.splitlines() and "Ticks" not in text.splitlines(), repr(text))
check("the interactive slide keeps its text", "Interactive dial" in text)
counter = doc[11].get_text()
check("a component without a poster prints as it is", "Count" in counter, repr(counter))
print("failed" if failed else "all passed")
sys.exit(1 if failed else 0)
