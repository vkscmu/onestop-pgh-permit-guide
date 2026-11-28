"""Validate and render only fictional export fixtures, never resident documents."""
from pathlib import Path
import json
import re
import unicodedata
import pymupdf

root = Path("generated-artifacts/reference-check")
def normalized(text):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", str(text)))

for pdf in root.glob("*.pdf"):
    packet = json.loads(pdf.with_suffix(".json").read_text())
    doc = pymupdf.open(pdf)
    # Repeated headers/footers can interrupt a long value across a page break.
    text = normalized("\n".join(page.get_text(clip=pymupdf.Rect(0, 66, page.rect.width, page.rect.height - 38)) for page in doc))
    count = 0
    for section in packet["sections"]:
        assert normalized(section["title"]) in text, section["title"]
        for field in section["fields"]:
            assert normalized(field["label"]) in text, field["label"]
            value = field["value"]
            if value is True:
                expected = "Checked (practice only; not verified)"
            elif value is False:
                expected = "Unchecked"
            elif value is None or value == "":
                expected = "Not provided"
            elif isinstance(value, list):
                expected = "\n".join(value) if value else "None selected"
            else:
                expected = str(value)
            assert normalized(expected) in text, f'{pdf.name}: value for {field["key"]}'
            count += 1
    for page in doc:
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                for span in line["spans"]:
                    x0, y0, x1, y1 = span["bbox"]
                    assert 0 <= x0 < x1 <= page.rect.width + 0.5, (pdf.name, span["bbox"])
                    assert 0 <= y0 < y1 <= page.rect.height, (pdf.name, span["bbox"])
    print(f"{pdf.stem}: {doc.page_count} pages, {count} field labels and values verified; text within page bounds")
    if pdf.stem == "fence":
        # Page 1 establishes warnings; later pages contain the actual field layout.
        doc[min(2, doc.page_count - 1)].get_pixmap(matrix=pymupdf.Matrix(1.4, 1.4)).save(str(root / "fence-fields.png"))
