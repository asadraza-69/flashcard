#!/usr/bin/env python3
"""Build the Fokus extension from the local scan and the Ding 1.9 archive."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import tarfile
import unicodedata
from fokus_examples import build_index, find_example

ROOT = Path(__file__).resolve().parents[1]
BOOK = "fokus-deutsch-c1"
ARTICLES = {"der": "m", "die": "f", "das": "n"}
LEVELS = {"A1", "A2"}
PREPOSITIONS = "an auf aus bei bis durch für gegen gegenüber hinter in mit nach neben ob seit über um unter von vor während wegen zu zwischen".split()
SECTION = re.compile(r"([UST])(\d+)$")


def normalize(text):
    return " ".join(unicodedata.normalize("NFC", text).split())


def headword(text):
    text = re.sub(r"\s*\((?:Akk|Dat|Gen|Nom)\.\)", "", normalize(text))
    return text.replace("’", "'").strip(" ,:")


def key(text):
    return headword(text).lower()


def bare(text, article):
    return text.removeprefix(article + " ") if article else text


def chapter_number(unit):
    if unit == "Anhang":
        return 21
    match = SECTION.fullmatch(unit or "")
    if match:
        return {"U": 0, "S": 12, "T": 16}[match[1]] + int(match[2])
    return None


def dictionary_text(text):
    return normalize(re.sub(r"\{[^}]*\}|\[[^]]*\]|<[^>]*>|\([^)]*\)", "", text)).strip(" ,")


def dictionary_entries(raw, wanted):
    entries = defaultdict(list)
    for line in raw.splitlines():
        if line.startswith("#") or " :: " not in line:
            continue
        left, right = line.split(" :: ", 1)
        german_groups, english_groups = left.split(" | "), right.split(" | ")
        if len(german_groups) != len(english_groups):
            continue
        for i, (german, english) in enumerate(zip(german_groups, english_groups)):
            for position, variant in enumerate(german.split("; ")):
                term = dictionary_text(variant)
                normalized = key(term)
                if normalized not in wanted:
                    continue
                tags = set(re.findall(r"\{([^}]*)\}", variant))
                if tags & {"pl", "prp"}:
                    continue
                clean_english = re.sub(r"\{[^}]*\}|\[[^]]*\]", "", english)
                meanings = [normalize(m) for m in re.split(r";\s*(?![^()]*\))", clean_english)]
                meanings = [m for m in meanings if 2 <= len(m) <= 85 and m[0].isalpha() and not m.endswith((".", "!", "?"))]
                if not meanings:
                    continue
                score = (4 if i == 0 else 0) + (3 if "(" not in variant else 0) + (2 if "[" not in variant else 0)
                score += 1 if position == 0 else 0
                entries[normalized].append((score, tags, meanings))
    return entries


def dictionary_match(term, article, entries):
    genders = {ARTICLES[a] for a in article.split("/") if a in ARTICLES}
    valid = [item for item in entries.get(key(term), []) if not genders or not (item[1] & {"m", "f", "n"}) or genders & item[1]]
    if not valid:
        return "", ""
    verb_tags = {"vr", "vt", "vi", "v"}
    verb = term.startswith(("sich ", "(sich) ")) or any(tags & verb_tags for _, tags, _ in valid)
    if not article and verb:
        infinitives = [(score, tags, [m for m in meanings if m.startswith("to ")])
                       for score, tags, meanings in valid if any(m.startswith("to ") for m in meanings)]
        if infinitives:
            valid = infinitives
    _, tags, meanings = max(valid, key=lambda item: item[0] + (3 if genders & item[1] else 0) + (2 if verb and item[1] & verb_tags else 0))
    kind = ("Noun" if article or tags & {"m", "f", "n"} else
            "Reflexive verb" if "vr" in tags else "Verb" if tags & {"vi", "vt", "v"} else
            "Adjective" if "adj" in tags else "Adverb" if "adv" in tags else "")
    return "; ".join(dict.fromkeys(meanings[:2])), kind


def reviewed_rows():
    rows = {}
    for line in (ROOT / "scripts/fokus-reviewed.txt").read_text().splitlines():
        if not line or line.startswith("#"):
            continue
        german, english, urdu, cefr, plural, auxiliary, preterite, perfect, collocation = line.split("|")
        article, _, rest = german.partition(" ")
        if article not in ARTICLES:
            article, rest = "", german
        rows[key(rest)] = dict(german=german, article=article, english=english, urdu=urdu, cefr=cefr,
                               plural=plural, auxiliary=auxiliary, preterite=preterite, perfect=perfect,
                               collocation=collocation)
    return rows


def source_chapters(row):
    chapters = set()
    for source in row["sourceRefs"]:
        chapter = chapter_number(source.get("unit"))
        if chapter:
            chapters.add(chapter)
    if any(source["source"] == "Vollbuchscan" for source in row["sourceRefs"]):
        chapters.update(filter(None, map(chapter_number, row["bookAttestations"]["units"])))
    return sorted(chapters)


def build(scan, archive, book_examples):
    original = json.loads((ROOT / "data/vocabulary.js").read_text().split("window.BERUF_VOCAB = ", 1)[1].strip().removesuffix(";"))
    old_index = defaultdict(list)
    for word in original["words"]:
        old_index[key(bare(word["german"], word["article"]))].append(word)
    reviewed = reviewed_rows()
    with tarfile.open(archive, "r:gz") as ding:
        glossary = ding.extractfile("ding-1.9/de-en.txt").read().decode()
        license_text = ding.extractfile("ding-1.9/COPYING").read()
    matches = dictionary_entries(glossary, {key(row["german"].split("=",1)[0]) for row in scan["words"]})
    new_words, additional, shared_examples = [], defaultdict(list), {}
    stats = Counter()
    for order, row in enumerate(scan["words"]):
        term = headword(row["german"])
        article = row["article"] or ""
        chapters = source_chapters(row)
        if not chapters:
            stats["unlocated"] += 1
            continue
        manual = reviewed.get(key(term))
        old = next((w for w in old_index.get(key(term), []) if w["article"] == article), None)
        if old and old["cefr"] in LEVELS and not manual:
            stats["knownBeginnerExcluded"] += 1
            continue
        example = find_example(row, term, book_examples)
        if example:
            stats["bookExamples"] += 1
        # Preserve its existing global identity and saved progress.
        if old:
            for chapter in chapters:
                if not any(o["chapter"] == chapter for o in additional[old["id"]]):
                    additional[old["id"]].append(dict(id=row["id"], bookId=BOOK, chapter=chapter, order=order))
            if example:
                shared_examples.setdefault(old["id"], example)
            stats["reusedOccurrences"] += 1
            continue
        english, dictionary_kind = dictionary_match(term.split("=",1)[0], article, matches)
        plural = row["plural"] or ("—" if row["pluralNotation"] in {"Sg.", "hier: Sg."} else "")
        kind = "Noun" if article else row.get("wordType") or dictionary_kind
        preposition = ""
        if row["case"] and term.split() and term.split()[-1].strip(".,") in PREPOSITIONS:
            preposition = term.split()[-1].strip(".,")
        word = dict(id=row["id"], bookId=BOOK, chapter=chapters[0], german=f"{article} {term}" if article else term,
                    english=english, urdu="", wordType=kind or ("Expression" if " " in term else ""),
                    englishSource="Ding 1.9" if english else "",
                    article=article, plural=plural, preposition=preposition, cefr="", collocation="", example="",
                    case=row["case"] or "", auxiliary="", preterite="", participle="", perfect="", hasRecording=False,
                    occurrences=[dict(id=row["id"], bookId=BOOK, chapter=chapter, order=order) for chapter in chapters],
                    sourceRefs=row["sourceRefs"])
        if example:
            word.update(example=example["text"], exampleSource=example)
        forms = row.get("verbFormsFromBookOCR")
        if forms and forms["perfect"].startswith(("hat ", "ist ")):
            word.update(auxiliary="haben" if forms["perfect"].startswith("hat ") else "sein",
                        preterite=forms["preterite"], perfect=forms["perfect"], wordType="Verb")
        if manual:
            manual = dict(manual)
            if article and not manual["article"]:
                manual.update(article=article, german=f"{article} {term}")
            word.update(manual)
            word["englishSource"] = "reviewed"
            if word["auxiliary"]:
                word["wordType"] = "Verb"
            if word["article"]:
                word["wordType"] = "Noun"
            stats["reviewed"] += 1
        if word["perfect"]:
            word["participle"] = word["perfect"].split()[-1]
        if not word["english"]:
            stats["missingEnglish"] += 1
        new_words.append(word)

    counts = Counter(o["chapter"] for w in new_words for o in w["occurrences"])
    counts.update(o["chapter"] for values in additional.values() for o in values)
    chapter_titles = {i: x["title"] for i,x in enumerate(scan["meta"]["chapters"], 1)}
    chapter_titles.update({12+i: f"Station {i}" for i in range(1,5)})
    chapter_titles.update({16+i: f"Prüfungstraining {i}" for i in range(1,5)})
    chapter_titles[21] = "Anhang"
    new_book = dict(id=BOOK, title=scan["meta"]["book"], shortTitle="Fokus Deutsch C1",
                    count=len(new_words)+len(additional), chapters=[dict(number=n,title=chapter_titles[n],count=counts[n]) for n in sorted(counts)])
    extension = dict(book=new_book, words=new_words, occurrences=dict(additional), sharedExamples=shared_examples, stats=dict(stats))
    content = json.dumps(extension, ensure_ascii=False, indent=2)
    (ROOT / "data/fokus-vocabulary.js").write_text(
        "/* Fokus Deutsch C1 local import. Dictionary glosses: Frank Richter, Ding 1.9, GPL-2.0-or-later. */\n"
        + "window.FOKUS_VOCAB = " + content + ";\n", encoding="utf-8")
    (ROOT / "data/DING-COPYING.txt").write_bytes(license_text)
    print(json.dumps({"newCards":len(new_words),"reusedCards":len(additional),"chapters":dict(sorted(counts.items())),**stats},ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scan", type=Path)
    parser.add_argument("ding_archive", type=Path)
    parser.add_argument("--book-text", type=Path, required=True, help="JSON array with one OCR text string per PDF page")
    parser.add_argument("--book-lemmas", type=Path, required=True, help="TSV with PDF page, POS tag, lemma and surface form")
    args = parser.parse_args()
    pages = json.loads(args.book_text.read_text(encoding="utf-8"))
    with args.book_lemmas.open(encoding="utf-8") as readings:
        book_examples = build_index(pages, readings)
    build(json.loads(args.scan.read_text(encoding="utf-8")), args.ding_archive, book_examples)
