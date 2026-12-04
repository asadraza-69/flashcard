#!/usr/bin/env python3
"""Check the app-visible Fokus deck and count open editorial work by unit."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import re

from enrich_fokus import DATA, ROOT, load_js


def audit(path):
    deck = load_js(path, "window.FOKUS_VOCAB = ")
    legacy = load_js(ROOT / "data/vocabulary.js", "window.BERUF_VOCAB = ")
    shared = {w["id"]: w for w in legacy["words"]}
    examples = deck["sharedExamples"]
    words = list(deck["words"])
    for card_id, placements in deck["occurrences"].items():
        example = examples.get(card_id)
        words.append({**shared[card_id], "occurrences": placements,
                      "example": example["text"] if example else "", "exampleSource": example})
    seen = set()
    report = defaultdict(Counter)
    for word in words:
        card_id = word["id"]
        if card_id in seen or len(word["occurrences"]) != 1:
            raise ValueError(f"{card_id}: duplicate card or incorrect chapter placement")
        seen.add(card_id)
        chapter = word["occurrences"][0]["chapter"]
        if not word["english"].strip():
            raise ValueError(f"{card_id}: empty English meaning")
        if word["example"]:
            source = word.get("exampleSource") or {}
            answer = source.get("answer", "")
            if not answer or source.get("text") != word["example"] or not re.search(
                    rf"(?<!\w){re.escape(answer)}(?!\w)", word["example"]):
                raise ValueError(f"{card_id}: invalid example or cloze answer")
        report[chapter].update({
            "cards": 1,
            "missing_examples": not word["example"],
            "draft_english": word.get("englishSource") == "Automatischer Lernentwurf",
        })
    expected = {unit["number"]: unit["count"] for unit in deck["book"]["chapters"]}
    if expected != {chapter: counts["cards"] for chapter, counts in report.items()}:
        raise ValueError("Chapter metadata disagrees with visible card counts")
    if len(seen) != deck["book"]["count"]:
        raise ValueError("Book metadata disagrees with visible card count")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DATA)
    parser.add_argument("--complete-through", type=int, default=0,
                        help="fail if any unit up through this number has missing examples or draft English")
    args = parser.parse_args()
    report = audit(args.data)
    print(f"{'Unit':>5} {'Cards':>7} {'Missing examples':>17} {'English drafts':>15}")
    columns = ("cards", "missing_examples", "draft_english")
    for chapter, counts in sorted(report.items()):
        print(f"{chapter:>5} {counts[columns[0]]:>7} {counts[columns[1]]:>17} {counts[columns[2]]:>15}")
    totals = [sum(counts[key] for counts in report.values()) for key in columns]
    print(f"{'Total':>5} {totals[0]:>7} {totals[1]:>17} {totals[2]:>15}")
    if any(chapter <= args.complete_through and (counts["missing_examples"] or counts["draft_english"])
           for chapter, counts in report.items()):
        raise SystemExit("Open editorial items in the requested units")
