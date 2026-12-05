#!/usr/bin/env python3
"""Verify offline meanings and report coverage of each selectable locale."""

import argparse
from pathlib import Path
import re

from build_card_meanings import ROOT, SCRIPT_RANGES, TARGETS, load_js, load_words


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "data/card-meanings.js")
    args = parser.parse_args()
    words = load_words()
    by_id = {word["id"]: word for word in words}
    meanings = load_js(args.data, "window.BERUF_CARD_MEANINGS = ")
    if set(meanings) != set(TARGETS):
        raise ValueError(f"Unexpected locale set: {sorted(meanings)}")
    if len(by_id) != len(words) or any(not word.get("english", "").strip() for word in words):
        raise ValueError("Duplicate card ID or missing English fallback")
    for locale, entries in meanings.items():
        if not entries or not entries.keys() <= by_id.keys():
            raise ValueError(f"Missing locale data or unknown card ID for {locale}")
        for card_id, value in entries.items():
            if not isinstance(value, str) or not value.strip() or "�" in value or "<unk>" in value:
                raise ValueError(f"Malformed meaning for {locale}/{card_id}")
            if locale in SCRIPT_RANGES and not re.search(SCRIPT_RANGES[locale], value):
                raise ValueError(f"Wrong script for {locale}/{card_id}")
            if locale == "ur" and by_id[card_id].get("urdu", "").strip():
                raise ValueError(f"Generated Urdu overlaps existing Urdu for {card_id}")
        enabled = len(entries) + sum(
            word["id"] not in entries and locale == "ur" and bool(word.get("urdu", "").strip()) for word in words
        )
        print(f"{locale:7} {enabled:4}/{len(words)} localized · {len(words)-enabled:4} English fallbacks")


if __name__ == "__main__":
    main()
