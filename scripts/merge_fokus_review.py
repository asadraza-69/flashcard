#!/usr/bin/env python3
"""Merge local reviewed and draft enrichments without changing Fokus card IDs."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

from enrich_fokus import DATA, ROOT, headword, load_js, match_forms, set_example, trustworthy, write_data
from fokus_examples import WORD, word_key

STOP = set("der die das den dem des ein eine einen einem einer im in am an mit sich zum zur von über zu auf sein haben jmd jmdn jdm etw ist".split())
BAD = re.compile(r"[�\[\]<>_{}|]|\.\s*\.|\b(?:ignorieren|lernwort|beispielsatz|kollokation)\b",re.I)
HEADWORD_CORRECTIONS = {
    "fokus-c1-162b4726b541": ("die Human Resources", "die", "—"),
    "fokus-c1-bc06e8f683d4": ("mit Füßen getreten", "", ""),
    "fokus-c1-891fe9303d18": ("die Sortimentsgestaltung", "die", "Sortimentsgestaltungen"),
    "fokus-c1-3ad5d4150af5": ("die Heiz- und Nebenkostenabrechnung", "die", "Heiz- und Nebenkostenabrechnungen"),
    "fokus-c1-29a2150d6c2c": ("die Kündigungsschutzklage", "die", "Kündigungsschutzklagen"),
    "fokus-c1-3e9f76b3bd10": ("verringern", "", ""),
    "fokus-c1-85a25c7e8ae3": ("der Finanzbedarf", "der", "—"),
    "fokus-c1-5212cf504e2f": ("Lehren aus etwas ziehen", "", ""),
    "fokus-c1-1f5716fb5f95": ("unter Druck geraten", "", ""),
    "fokus-c1-a00a497cc56c": ("sich erstrecken auf/über", "", ""),
    "fokus-c1-1222173aa1ca": ("sich über etwas im Klaren sein", "", ""),
    "fokus-c1-6dbbeaca8fa2": ("sich über etwas klar werden", "", ""),
    "fokus-c1-06a3d3404ed6": ("Kritik an etwas üben", "", ""),
    "fokus-c1-4b7f3f621365": ("Vereinbarungen für etwas treffen", "", ""),
    "fokus-c1-7f0bce16e9db": ("Vorbereitungen für etwas treffen", "", ""),
    "fokus-c1-58c328fdf6e8": ("zu seinem Wort stehen", "", ""),
    "fokus-c1-5c52e330c3a1": ("allzu oft", "", ""),
    "fokus-c1-87243b34ea0a": ("sich einer Sache annehmen", "", ""),
    "fokus-c1-9b462697cc25": ("von Grund auf", "", ""),
    "fokus-c1-ad5717b8db10": ("das Cloud Computing", "das", "—"),
    "fokus-c1-9f1f89357de9": ("die Schreibblockade", "die", "Schreibblockaden"),
    "fokus-c1-9301d2186684": ("der Projektnutzen", "der", "—"),
    "fokus-c1-c62b4ef740de": ("die Lebenshaltungskosten", "die", "Lebenshaltungskosten"),
    "fokus-c1-b7b81c64a4d8": ("GmbH: Gesellschaft mit beschränkter Haftung", "", ""),
    "fokus-c1-1571488ac192": ("die Stegreifpräsentation", "die", "Stegreifpräsentationen"),
    "fokus-c1-a06ce095d058": ("das Produktsicherheitsgesetz", "das", "Produktsicherheitsgesetze"),
}
CORRECTED_DUPLICATES = {
    "fokus-c1-8adbf610bbe8": "fokus-c1-ad5717b8db10",
    "fokus-c1-c62b4ef740de": "fokus-c1-b2693a5f5208",
    "fokus-c1-83048aed206e": "fokus-c1-b0ec9a44a2ef",
    "fokus-c1-f52d4d6242fe": "fokus-c1-d3b1a173a070",
    "fokus-c1-3350e55d47ee": "fokus-c1-ed75c1a395f9",
    "fokus-c1-147cb2b30faa": "fokus-c1-9b462697cc25",
    "fokus-c1-fb8c35c5bd96": "fokus-c1-870a0c49f2c7",
    "fokus-c1-a73cf4764f72": "fokus-c1-0ef2313d39cb",
    "fokus-c1-341fd9f82e6a": "fokus-c1-6d5b6a5a0390",
    "fokus-c1-9f418c37a0a0": "fokus-c1-e813d32c2ad1",
}
OCR_NOTES = {
    "fokus-c1-5bdeeae223df",  # (Pl. Fachsprache)
    "fokus-c1-ef154a015319",  # (Pl. selten)
    "fokus-c1-4d007cce8387",  # (Plural selten)
    "fokus-c1-913ccc00bd08",  # (meist im Plural)
}
STATION_CHAPTERS = (13, 14, 15, 16)
EXTRAS_CHAPTER = STATION_CHAPTERS[0]


def significant(text):
    return [word_key(t) for t in WORD.findall(text) if len(t) >= 3 and word_key(t) not in STOP]


def uses_target(word, value):
    target=significant(headword(word))
    sample=set(significant(value))
    if not target or not sample:
        return False
    if len(target)>1:
        matching = sum(any(a==b or (len(a)>=5 and a[:5]==b[:5]) for b in sample) for a in target)
        return matching>=min(2,len(target))
    exact=set()
    for form in match_forms(word,None) | {word["preterite"],word["perfect"]}:
        exact.update(significant(form))
    if sample & exact:
        return True
    # Allow transparent inflections of an adjective or a noun.
    h=target[0]
    return len(h)>=5 and any(h[:max(5,len(h)-3)]==s[:max(5,len(h)-3)] for s in sample)


def good_english(value):
    return 2<=len(value)<=125 and not BAD.search(value) and bool(re.search(r"[a-zA-Z]",value)) and not re.search(r"[äöüß]",value,re.I)


def manual_rows():
    rows={}
    for line in (ROOT/"scripts/fokus-editorial.txt").read_text().splitlines():
        if not line or line.startswith("#"):
            continue
        head,english,collocation,sentence,answer=line.split("|")
        if head in rows:
            raise ValueError(f"Duplicate editorial headword: {head}")
        rows[head]=(english,collocation,sentence,answer)
    return rows


def remaining_rows():
    rows = {}
    unit = None
    for line in (ROOT / "scripts/fokus-final-review.txt").read_text().splitlines():
        if line.startswith("# Unit "):
            unit = int(line.split()[-1])
        elif line and not line.startswith("#"):
            fields = line.split("|")
            if not 2 <= len(fields) <= 4:
                raise ValueError(f"Bad final review field count: {line}")
            head, english, sentence, answer = fields + [""] * (4 - len(fields))
            key = (unit, head)
            if unit is None or key in rows or not (english or sentence):
                raise ValueError(f"Bad or duplicate final review row: {line}")
            answer = answer or (head if sentence else "")
            if sentence and not trustworthy(sentence, answer):
                raise ValueError(f"Invalid final review example: {line}")
            rows[key] = (english, "", sentence, answer)
    return rows


def review_unit(chapter):
    return EXTRAS_CHAPTER if chapter in STATION_CHAPTERS else chapter


def checked_examples():
    rows = {}
    for line in (ROOT / "scripts/fokus-source-examples.txt").read_text().splitlines():
        if not line or line.startswith("#"):
            continue
        card_id, document, page, sentence, answer = line.split("|")
        # A printed author's initial is not an internal sentence boundary.
        check_text = re.sub(r"(?<=\s)([A-Z])\.(?=\s+[A-ZÄÖÜ])", r"\1", sentence)
        if card_id in rows or not trustworthy(check_text, answer):
            raise ValueError(f"Invalid or duplicate example: {card_id}")
        rows[card_id] = dict(text=sentence, answer=answer, source="Übungssatz · redaktionell geprüft")
        if document == "Kursbuch":
            rows[card_id].update(pdfPage=int(page)+2, printedPage=int(page))
            del rows[card_id]["source"]
        elif document:
            rows[card_id].update(pdfPage=int(page), source=f"Fokus Deutsch C1 · {document} · S. {page}")
    return rows


def manual_word(word, review):
    english,collocation,sentence,answer=review
    if english:
        word.update(english=english,englishSource="Redaktionell geprüft")
    if collocation:
        word.update(collocation=collocation, collocationSource="Redaktionell geprüft")
    if sentence and not (word.get("exampleSource") or {}).get("pdfPage"):
        assert trustworthy(sentence,answer), (word["german"], answer, sentence)
        set_example(word,dict(text=sentence,answer=answer,source="Übungssatz · redaktionell geprüft"))


def merge(data, translation, practice, excluded):
    rows=manual_rows()
    remaining=remaining_rows()
    checked=checked_examples()
    shared_examples=data["sharedExamples"]
    for card_id, placements in data["occurrences"].items():
        review=remaining.pop((review_unit(min(p["chapter"] for p in placements)),card_id),None)
        if review:
            english, _, sentence, answer=review
            if english or not sentence:
                raise ValueError(f"Shared review must contain just an example: {card_id}")
            shared_examples[card_id]=dict(text=sentence,answer=answer,source="Übungssatz · redaktionell geprüft")
        if card_id in checked:
            shared_examples[card_id]=checked.pop(card_id)
    added=Counter()
    for w in data["words"]:
        card_id=w["id"]
        if card_id in HEADWORD_CORRECTIONS:
            w["german"],w["article"],w["plural"]=HEADWORD_CORRECTIONS[card_id]
        if card_id in {"fokus-c1-85a25c7e8ae3", "fokus-c1-29a2150d6c2c"}:
            w["wordType"]="Noun"
        if card_id in excluded:
            w.update(example="",exampleSource=None)
        manual=rows.get(headword(w))
        if manual:
            manual_word(w,manual)
            added["manual"]+=1
        review=remaining.pop((review_unit(w["chapter"]),headword(w)),None)
        if review:
            manual_word(w,review)
            added["finalReview"]+=1
        if card_id in checked:
            set_example(w,checked.pop(card_id))
        proposal=practice.get(card_id,{})
        if not w["english"]:
            value=(proposal.get("E") or translation.get(card_id) or "").strip().rstrip(".;")
            if good_english(value):
                w.update(english=value,englishSource="Automatischer Lernentwurf")
                added["draftEnglish"]+=1
        if not w["collocation"]:
            value=proposal.get("K","")
            if 2<=len(WORD.findall(value))<=9 and not BAD.search(value) and uses_target(w,value):
                source={"Belegsatz":"Aus dem Belegsatz","Ding 1.9":"Ding 1.9"}.get(proposal.get("source"),"Automatischer Lernentwurf")
                w.update(collocation=value,collocationSource=source)
                added["draftCollocations" if source=="Automatischer Lernentwurf" else "attestedCollocations"]+=1
        if not w["example"]:
            value,answer=proposal.get("S",""),proposal.get("A","")
            if answer and trustworthy(value,answer) and not BAD.search(value) and uses_target(w,answer):
                source = proposal.get("exampleSource","Übungssatz · automatisch erstellt")
                set_example(w,dict(text=value,answer=answer,source=source))
                added["attestedExamples" if source=="Ding 1.9" else "draftExamples"]+=1
    if checked:
        raise ValueError(f"Examples refer to unknown cards: {sorted(checked)}")
    if remaining:
        raise ValueError(f"Review refers to unknown cards: {sorted(remaining)}")
    data["research"].update(dict(added))
    consolidate_corrected_duplicates(data)
    return data


def consolidate_corrected_duplicates(data):
    rows={word["id"]:word for word in data["words"]}
    aliases=dict(data.get("duplicateAliases", {}))
    removed=set()
    for duplicate, canonical in CORRECTED_DUPLICATES.items():
        if duplicate not in rows or canonical not in rows:
            continue
        src,dest=rows[duplicate],rows[canonical]
        for field in ("example", "english", "collocation"):
            if not dest.get(field) and src.get(field):
                dest[field]=src[field]
                if src.get(field+"Source"):
                    dest[field+"Source"]=src[field+"Source"]
        dest["occurrences"].extend(src["occurrences"])
        dest["sourceRefs"].extend(ref for ref in src["sourceRefs"] if ref not in dest["sourceRefs"])
        aliases[duplicate]=canonical
        removed.add(duplicate)
    data["words"]=[w for w in data["words"] if w["id"] not in removed | OCR_NOTES]
    data["duplicateAliases"]=aliases
    enforce_unique_chapter_placements(data)


def enforce_unique_chapter_placements(data):
    """Keep the first teaching placement, with later references kept as metadata."""
    def first(placements):
        return min(placements, key=lambda o: (o["chapter"], o["order"], o["id"]))

    def retain_first(placements, archive):
        retained = first(placements)
        archive.extend(o for o in placements if o is not retained)
        if retained["chapter"] in STATION_CHAPTERS and retained["chapter"] != EXTRAS_CHAPTER:
            archive.append(retained)
            retained = {**retained, "chapter": EXTRAS_CHAPTER}
        return retained

    for word in data["words"]:
        placements=word["occurrences"]
        archive=word.get("otherOccurrences", [])
        retained=retain_first(placements, archive)
        if archive:
            word["otherOccurrences"]=archive
        word["occurrences"]=[retained]
        word["chapter"]=retained["chapter"]
    archive=data.setdefault("otherOccurrences", {})
    for card_id,placements in data["occurrences"].items():
        previous=archive.get(card_id, [])
        retained=retain_first(placements, previous)
        if previous:
            archive[card_id]=previous
        data["occurrences"][card_id]=[retained]

    counts=Counter(o["chapter"] for w in data["words"] for o in w["occurrences"])
    counts.update(o["chapter"] for records in data["occurrences"].values() for o in records)
    data["book"]["count"]=len(data["words"])+len(data["occurrences"])
    data["book"]["chapterAliases"]={str(n):EXTRAS_CHAPTER for n in STATION_CHAPTERS[1:]}
    chapters=[chapter for chapter in data["book"]["chapters"] if chapter["number"] not in STATION_CHAPTERS]
    if counts[EXTRAS_CHAPTER]:
        chapters.append(dict(number=EXTRAS_CHAPTER, title="Extras", kind="extras", count=counts[EXTRAS_CHAPTER]))
    data["book"]["chapters"]=sorted(chapters, key=lambda chapter: chapter["number"])
    for chapter in data["book"]["chapters"]:
        chapter["count"]=counts[chapter["number"]]
    data["book"]["chapters"]=[chapter for chapter in data["book"]["chapters"] if chapter["count"]]


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--translations", type=Path)
    parser.add_argument("--practice", type=Path, action="append", default=[])
    parser.add_argument("--excluded", type=Path)
    args=parser.parse_args()
    data=load_js(args.baseline,"window.FOKUS_VOCAB = ")
    translation=json.loads(args.translations.read_text()) if args.translations else {}
    practice={}
    for path in args.practice:
        if not path.exists():
            continue
        for line in path.read_text().splitlines():
            item=json.loads(line)
            practice.setdefault(item["id"],{}).update(item)
    excluded=set(args.excluded.read_text().splitlines()) if args.excluded and args.excluded.exists() else set()
    data=merge(data,translation,practice,excluded)
    print(data["research"])
    write_data(data)
