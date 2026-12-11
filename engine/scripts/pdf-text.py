"""Print the text, metadata and link targets of a PDF, for check-paths.js."""
import sys

import pymupdf

doc = pymupdf.open(sys.argv[1])
print(doc.metadata)
for page in doc:
    print(page.get_text())
    for link in page.get_links():
        print(link.get("uri") or "")
