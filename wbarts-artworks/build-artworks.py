#!/usr/bin/env python3
"""Build the standalone artwork index from a local public WBArts catalog snapshot."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urljoin

ORIGIN = "https://sva.hypd.asia/"
SAMPLE = {
    "data/textures/100011200.png": ("ac", "aceec82dbf5dc9e2e3b4c67b73a083b68df96866a563db477c6493a0829809bd"),
    "data/textures/100011201.png": ("a2", "a25ba942c70a20fbd72d5507e9da037d6e355380e074a3f14de52348c94b4f65"),
    "data/textures/100011204.png": ("09", "091bc89f3e4d049bbf6337ed18c883852be3d309d173963e92b448178e5d9b12"),
}
KEYS = {"base": 0, "evo": 1, "skin1": 2, "skin1e": 3, "skin2": 4, "skin2e": 5}

def build(source):
    raw = source.read_bytes()
    data = json.loads(raw)
    if isinstance(data, dict):
        source_meta = {k: data[k] for k in ("source", "resolved", "sha256") if k in data}
        records = data["data"]
    else:
        source_meta = {"source": urljoin(ORIGIN, "data/cards_core.json"),
                       "sha256": hashlib.sha256(raw).hexdigest()}
        records = data
    if not isinstance(records, list) or not records:
        raise ValueError("Expected a nonempty catalog array")
    cards, counts, paths = {}, Counter(), set()
    bad_names = []
    for card in records:
        card_id = str(card["card_id"])
        if card_id in cards or not re.fullmatch(r"[0-9]{8,12}", card_id):
            raise ValueError(f"Invalid or repeated card id: {card_id}")
        arts = {}
        for key, path in card.get("textures", {}).items():
            if not isinstance(path, str) or not re.fullmatch(r"data/textures/[0-9]+\.png", path):
                raise ValueError(f"Unexpected catalog texture path for {card_id}/{key}: {path!r}")
            arts[key] = {"source_path": path, "url": urljoin(ORIGIN, path), "resolution_px": None}
            if path in SAMPLE:
                prefix, digest = SAMPLE[path]
                arts[key]["resolution_px"] = [848, 1024]
                arts[key]["sample_verified_unframed"] = True
                arts[key]["sample_resolved_url"] = urljoin(ORIGIN, f"catalog/objects/{prefix}/{digest}.png")
            counts[key] += 1
            paths.add(path)
            if key not in KEYS or path != f"data/textures/{card_id}{KEYS[key]}.png":
                bad_names.append([card_id, key, path])
        row = {"base_card_id": card.get("base_card_id"), "card_set_id": card.get("card_set_id"),
               "name_chs": card.get("name_chs"), "textures": arts}
        if card.get("skin_names"):
            row["skin_names"] = {
                variant: {k: v for k, v in names.items() if k not in ("cv", "engcv")}
                for variant, names in card["skin_names"].items()
            }
        cards[card_id] = row
    return dict(schema_version=1, catalog=source_meta, media="WBArts unframed card texture",
                filename_pattern="data/textures/{card_id}{variant_digit}.png",
                variant_digits=KEYS, format="png",
                resolution_note="Null means not individually checked. Three browser samples measured 848x1024; the catalog has no size field.",
                sample_validation_date="2026-12-14",
                cross_origin_probe={
                    "source_path": "data/textures/100011204.png",
                    "request": "HEAD; Origin: https://sv-hm-vs-ai.yume-hatsuyuki.moe",
                    "redirect": {"status": 302, "access_control_allow_origin": "*",
                                 "cache_control": "private, max-age=60, must-revalidate"},
                    "object": {"status": 200, "content_type": "image/png",
                               "access_control_allow_origin": "*",
                               "cross_origin_resource_policy": "cross-origin",
                               "cache_control": "public, max-age=31536000, immutable"}
                },
                stats=dict(catalog_cards=len(cards), cards_with_textures=sum(bool(r["textures"]) for r in cards.values()),
                           unique_source_paths=len(paths), variant_entries=dict(counts),
                           name_rule_exceptions=bad_names, visually_verified_samples=len(paths & set(SAMPLE))),
                cards=cards)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("catalog", type=Path, help="Local cards_core.json or voice extractor catalog snapshot")
    p.add_argument("--output", type=Path, default=Path("artworks.json"))
    args = p.parse_args()
    result = build(args.catalog)
    cards = result.pop("cards")
    header = json.dumps(result, ensure_ascii=False, indent=2)[:-2]
    # One card per line keeps both repository diffs and file size manageable.
    with args.output.open("w", encoding="utf-8") as fp:
        fp.write(header + ',\n  "cards": {\n')
        for i, (key, value) in enumerate(cards.items()):
            if i:
                fp.write(",\n")
            fp.write(f'    "{key}": '+json.dumps(value, ensure_ascii=False, separators=(",", ":")))
        fp.write("\n  }\n}\n")
    print(json.dumps(result["stats"], ensure_ascii=False))

if __name__ == "__main__":
    main()
