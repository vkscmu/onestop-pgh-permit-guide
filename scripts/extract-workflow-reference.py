"""Build a small, value-free reference inventory from the PDF's embedded JSON files.

First extract attachments with pdfdetach into generated-artifacts/workflow-reference.
No captured names, addresses, draft numbers, dates or entered examples are exported.
"""
import json
import re
from pathlib import Path

source = Path("generated-artifacts/workflow-reference")
target = Path("lib/permit-workflows/src/source-inventories.json")
result = {}
for file in sorted(source.glob("*-field-inventory.json")):
    if file.name.startswith("building-development-"):
        continue  # Already implemented; different, older inventory schema.
    raw = json.loads(file.read_text())
    if not isinstance(raw.get("pages"), list):
        continue  # The earlier Building & Development capture has a different schema.
    seen_fields, seen_options = set(), set()
    pages = []
    for page in raw["pages"]:
        fields, options = [], []
        for value in page.get("fields", []):
            # Strip data before retaining a control's observed label.
            value = re.split(r",?\s*Value:", value)[0]
            value = re.sub(r"\s*Secondary Actions:.*", "", value)
            value = " ".join(value.split()).strip()
            if (len(value) > 180 or re.search(r"\d{4}|Checkbox|Row selection|Select Row|https?://", value)
                    or not re.search(r"[A-Za-z]", value)
                    or "text field (settable)" in value and value.endswith(("required.", "work.", "drawings."))):
                continue
            if value not in seen_fields:
                seen_fields.add(value)
                fields.append(value)
        for option in page.get("optionLists", []):
            label = " ".join(option["label"].split())
            if any(text in label for text in ("Display Address", "Primary Address", "meeting dates")):
                continue  # Parcel-specific data and stale booking slots are not reusable options.
            values = [" ".join(v.split()) for v in option["options"] if v != "(No selection)"]
            key = json.dumps([label, values])
            if key not in seen_options:
                seen_options.add(key)
                options.append({"label": label, "options": values})
        if fields or options:
            pages.append({"capture": page["capture"], "fields": fields, "optionLists": options})
    result[file.name.removesuffix("-field-inventory.json")] = {
        "entryPoint": raw["entryPoint"], "captured": raw["captured"],
        "coverage": raw["coverage"], "pages": pages,
    }
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
print(f"Extracted {len(result)} value-free workflow inventories ({target.stat().st_size} bytes)")
