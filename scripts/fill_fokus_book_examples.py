#!/usr/bin/env python3
"""Backfill missing Fokus sentences from the book and its companion PDFs."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

from enrich_fokus import DATA, ROOT, book_match, headword, load_js, match_forms, set_example, write_data
from fokus_examples import build_index

REJECTED_OCR = {
    "fokus-c1-98c97182b438",  # "vertraglich" was read as "erträglich".
    "fokus-c1-471e079ff31e",  # Merged speaker label.
    "fokus-c1-5b2cdee755db",  # Sentence fragment.
    "fokus-c1-1523c3842183",  # Answer is part of a hyphenated compound.
    "fokus-c1-4463cd7e370a",  # Merged speaker label.
    "fokus-c1-1c4a2d00255f",  # OCR typo "Gegiensatz".
    "fokus-c1-d32a23b6c8e3",  # Different sense of "Fertigung".
}


def variants(word):
    head = headword(word)
    options = match_forms(word, None)
    # Expand only clear optional words and gender notation. Keep the rest of
    # the expression intact so a generic token cannot become the cloze answer.
    if "/" in head and re.fullmatch(r"[\w-]+/in", head):
        options.update((head.removesuffix("/in"), head.replace("/in", "in")))
    if re.fullmatch(r"\([\w-]+\) [\w-]+", head):
        optional, noun = head.split(" ", 1)
        if optional.lower() != "(sich)":
            options.update((noun, f"{optional.strip('()')} {noun}"))
    if word["article"] and word["plural"] and word["plural"] != "—":
        options.update(form.strip() for form in word["plural"].split("/") if form.strip())
    return options


def fill(data, sources):
    counts = Counter()
    legacy = load_js(ROOT / "data/vocabulary.js", "window.BERUF_VOCAB = ")
    shared = data["sharedExamples"]
    words = [(w, False) for w in data["words"]]
    words.extend((w, True) for w in legacy["words"] if w["id"] in data["occurrences"])
    for word, is_shared in words:
        existing = shared.get(word["id"]) if is_shared else word["example"]
        if existing or word["id"] in REJECTED_OCR:
            continue
        forms = variants(word)
        for label, index in sources:
            example = book_match(word, forms, index, label)
            if not example:
                continue
            if is_shared:
                shared[word["id"]] = example
            else:
                set_example(word, example)
            counts[label or "Kursbuch"] += 1
            break
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extracted_pages", type=Path, help="directory with Kursbuch.json and optional companion PDFs as page arrays")
    parser.add_argument("--baseline", type=Path, default=DATA)
    args = parser.parse_args()
    sources = []
    for name in ("Kursbuch", "Hörtexte", "Lösungen Übungsbuch"):
        path = args.extracted_pages / f"{name}.json"
        if not path.exists():
            continue
        pages = json.loads(path.read_text())
        is_book = name == "Kursbuch"
        window = (12, 325) if is_book else (2, len(pages))
        sources.append((None if is_book else name, build_index(pages, [], page_range=window)))
    if not sources or sources[0][0] is not None:
        parser.error("Kursbuch.json is required")
    data = load_js(args.baseline, "window.FOKUS_VOCAB = ")
    counts = fill(data, sources)
    coverage = data.setdefault("exampleBackfill", {})
    for name, added in counts.items():
        coverage[name] = coverage.get(name, 0) + added
    print(dict(counts))
    write_data(data)
