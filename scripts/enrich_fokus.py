#!/usr/bin/env python3
"""Enrich Fokus cards from local Wiktionary, Tatoeba, and textbook extracts."""
import argparse
import bz2
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import tarfile
from urllib.parse import quote

from fokus_examples import build_index, word_key, WORD

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/fokus-vocabulary.js"
ARTICLES = {"masculine": "der", "feminine": "die", "neuter": "das"}
POS = {"noun": "Noun", "verb": "Verb", "adj": "Adjective", "adv": "Adverb", "prep": "Preposition", "phrase": "Expression", "proverb": "Expression", "conj": "Conjunction"}
EXCLUDED_SENSES = {"archaic", "obsolete", "dated", "rare", "dialectal", "form-of", "alternative"}
BAD_TAGS = re.compile(r"change|unnatural|vulgar|sexual|incorrect|archaic|offensive|racis|obsolete", re.I)
GERMAN_SENTENCE = re.compile(r'^[A-ZÄÖÜ][^\n\r]*[.!?]$')
SENTENCE_NOISE = re.compile(r'[�\[\]<>_{}\d]|\.{2,}|…|[.!?]\s+[A-ZÄÖÜ]|\b(?:Tom|Mary|Maria|John|Hitler)\b|\b(?:weil sich nicht|Es ist Szenen)\b')
RELATION = re.compile(r"^(?:\(?sich\)?|jdn?\.|jdm\.|jmdn?\.|jmdm\.|etw\.)\s+", re.I)


def load_js(path, prefix):
    return json.loads(path.read_text().split(prefix, 1)[1].strip().removesuffix(";"))


def headword(word):
    return word["german"].removeprefix(word["article"] + " ") if word["article"] else word["german"]


def lookup_forms(word):
    head = headword(word)
    alternatives = [head]
    if "/in" in head:
        alternatives.extend((head.replace("/in", ""), head.replace("/in", "in")))
    reduced = RELATION.sub("", head)
    if reduced != head:
        alternatives.append(reduced)
    plain = re.split(r"\s*[:=]\s*|\s*\(", reduced)[0]
    alternatives.append(plain)
    governed = re.fullmatch(r"([\w-]+)\s*,?\s+(?:auf|an|mit|zu|von|über|bei|für|gegen|in|um|aus|nach|vor|unter|durch)", plain)
    if governed and RELATION.match(head):
        alternatives.append(governed[1])
    return list(dict.fromkeys(t.strip(" ,.:") for t in alternatives if t.strip(" ,.:")))


def forms(entry, include, exclude=()):
    return list(dict.fromkeys(f["form"] for f in entry.get("forms", [])
                             if set(include) <= set(f["tags"]) and not set(exclude) & set(f["tags"])
                             and re.fullmatch(r"[\wäöüÄÖÜß -]+", f["form"])))


def senses(entry, reflexive):
    rows = [s for s in entry["senses"] if s.get("glosses") and not s.get("form_of")
            and not EXCLUDED_SENSES.intersection(s.get("tags", []))]
    if reflexive:
        return [s for s in rows if "reflexive" in s.get("tags", [])]
    return rows


def choose_entry(word, wiktionary):
    for candidate in lookup_forms(word):
        hits = [e for e in wiktionary[word_key(candidate)] if e["word"] == candidate or not candidate[:1].isupper()]
        if word["article"]:
            hits = [e for e in hits if e["pos"] == "noun" and (not gender(e) or gender(e) in word["article"].split("/"))]
        elif "verb" in word["wordType"].lower():
            hits = [e for e in hits if e["pos"] == "verb"]
        elif word["wordType"] in {"Adjective", "Adverb"}:
            hits = [e for e in hits if POS.get(e["pos"]) == word["wordType"]]
        reflexive = bool(re.match(r"^\(?sich\)? ", headword(word)))
        hits = [(e, senses(e, reflexive and not e["word"].startswith("sich "))) for e in hits]
        hits = [(e, s) for e, s in hits if s]
        if hits:
            return hits[0]
    return None, []


def gender(entry):
    tags = {tag for template in entry.get("head_templates", [])
            for value in [template.get("args", {}).get("1", "")] for tag in value.split(",")}
    direct = {"m": "der", "f": "die", "n": "das"}
    if len(tags) == 1 and next(iter(tags)) in direct:
        return direct[next(iter(tags))]
    values = {ARTICLES[tag] for tag in entry.get("tags", []) if tag in ARTICLES}
    return next(iter(values)) if len(values) == 1 else ""


def gloss(rows):
    for sense in rows:
        text = sense["glosses"][-1].strip().rstrip(".")
        if 2 <= len(text) <= 135 and not text.lower().startswith(("alternative", "plural of", "past participle", "present participle", "inflection of", "misspelling", "see also")):
            return text
    return ""


def match_forms(word, entry):
    head = headword(word)
    parts = [head, word.get("plural"), word.get("participle")]
    if entry and (entry["word"] == head or not re.search(r"\s", head)):
        if entry["pos"] == "noun":
            parts += forms(entry, ["plural", "nominative"])
        if entry["pos"] == "verb":
            parts += forms(entry, ["past", "participle"]) + forms(entry, ["third-person","singular","indicative","present"])
            parts += forms(entry, ["infinitive", "with-zu"])
        if entry["pos"] == "adj":
            parts += forms(entry, ["strong","nominative","singular"])
    return {p for p in parts if p and p != "—" and re.fullmatch(r"[^\W\d_]+(?:[ -][^\W\d_]+){0,5}",p)}


def trustworthy(text, answer):
    return (len(text) <= 150 and len(WORD.findall(text)) >= 4 and GERMAN_SENTENCE.match(text)
            and not SENTENCE_NOISE.search(text) and text.count("(") == text.count(")")
            and bool(re.search(rf"(?<!\w){re.escape(answer)}(?!\w)",text)))


def book_match(word, variants, index, companion_source=None):
    pages = [ref.get("printedPageRange") for ref in word.get("sourceRefs", []) if ref.get("printedPageRange")]
    best = None
    for variant in variants:
        for pdf, text, answer, quality in index.get(word_key(variant), []):
            if word["article"] and not answer[0].isupper():
                continue
            if not trustworthy(text, answer):
                continue
            score = quality + 7 * any(low <= pdf-2 <= high for low, high in pages) - abs(84-len(text))/40
            candidate = (score, -pdf, text, answer)
            if best is None or candidate > best:
                best = candidate
    if best:
        _, minus_pdf, text, answer = best
        if companion_source:
            return dict(text=text, answer=answer, pdfPage=-minus_pdf,
                        source=f"Fokus Deutsch C1 · {companion_source} · S. {-minus_pdf}")
        return {"text":text,"answer":answer,"pdfPage":-minus_pdf,"printedPage":-minus_pdf-2}
    return None


def archive_lines(path):
    with tarfile.open(path,"r:bz2") as archive:
        with archive.extractfile(archive.getmembers()[0]) as data:
            for line in data:
                yield line.decode("utf-8").rstrip("\r\n").split("\t")


def tatoeba_matches(directory, term_index):
    native = {row[2] for row in archive_lines(directory / "user_languages.tar.bz2")
              if len(row) >= 3 and row[:2] == ["deu","5"]}
    tags = defaultdict(set)
    for row in archive_lines(directory / "tags.tar.bz2"):
        if len(row)>=2 and (BAD_TAGS.search(row[1]) or row[1].casefold() in {"ok","@ok"}):
            tags[row[0]].add("reject" if BAD_TAGS.search(row[1]) else "ok")
    results = {}
    with bz2.open(directory / "deu.bz2", "rt", encoding="utf-8") as corpus:
        for row in corpus:
            parts = row.rstrip("\n").split("\t")
            if len(parts) != 6:
                continue
            sentence_id, _, text, author, *_ = parts
            if author not in native or "reject" in tags.get(sentence_id, ()) or not trustworthy(text, WORD.search(text)[0] if WORD.search(text) else ""):
                continue
            tokens = list(WORD.finditer(text))
            for i, match in enumerate(tokens):
                for j in range(i,min(i+5,len(tokens))):
                    answer=text[match.start():tokens[j].end()]
                    candidates = term_index.get(word_key(answer))
                    if not candidates:
                        continue
                    for card_id, noun, canonical in candidates:
                        if noun and not answer[:1].isupper():
                            continue
                        score = 4*(word_key(answer)==canonical) + 2*(text.endswith(".")) - abs(65-len(text))/30
                        score += 5 * ("ok" in tags.get(sentence_id, ()))
                        candidate=(score, -int(sentence_id), text, answer, author)
                        if card_id not in results or candidate > results[card_id]:
                            results[card_id] = candidate
    return {card_id:dict(text=value[2],answer=value[3],source="Tatoeba",author=value[4],
                         url=f"https://tatoeba.org/en/sentences/show/{-value[1]}")
            for card_id,value in results.items()}


def set_example(word, example):
    word.update(example=example["text"], exampleSource=example)


def apply_grammar(word, entry, name):
    if entry["pos"] not in POS:
        return
    if not word["wordType"] or word["wordType"] == "Expression":
        word["wordType"] = POS[entry["pos"]]
    if entry["pos"] == "noun" and "/" not in name:
        article = gender(entry)
        if not word["article"] and article:
            word.update(article=article, german=f"{article} {word['german']}")
        plural = forms(entry, ["plural","nominative"], ["rare","archaic"])
        if not word["plural"] and plural:
            word["plural"] = " / ".join(plural[:2])
    if entry["pos"] != "verb" or word["perfect"]:
        return
    auxiliaries = forms(entry, ["auxiliary"])
    past = forms(entry, ["past"], ["participle","subjunctive","rare"])
    participles = forms(entry, ["participle","past"], ["rare"])
    if len(auxiliaries)!=1 or not past or not participles or auxiliaries[0] not in {"haben","sein"}:
        return
    # Exact verbal lemmas and reflexive uses share the conjugation, but
    # a reduced idiom or a governed complement would need its own form.
    reflexive = bool(re.fullmatch(r"\(?sich\)? \S+",name))
    if name != entry["word"] and not reflexive:
        return
    if reflexive:
        first, *rest = past[0].split()
        past[0] = " ".join((first,"sich",*rest))
    aux = auxiliaries[0]
    word.update(auxiliary=aux,preterite=past[0],participle=participles[0],
                perfect=("hat" if aux=="haben" else "ist") + (" sich " if reflexive else " ") + participles[0])


def enrich(directory, book_text, book_lemmas, baseline):
    data = load_js(baseline, "window.FOKUS_VOCAB = ")
    existing = load_js(ROOT/"data/vocabulary.js", "window.BERUF_VOCAB = ")
    shared = [w for w in existing["words"] if w["id"] in data["occurrences"]]
    wiktionary = defaultdict(list)
    for e in json.loads((directory / "wiktionary.json").read_text()):
        wiktionary[word_key(e["word"])].append(e)
    with book_lemmas.open() as lemmas:
        book = build_index(json.loads(book_text.read_text()), lemmas)
    companion_path = directory / "companion.json"
    companions = {}
    if companion_path.exists():
        for name, pages in json.loads(companion_path.read_text()).items():
            companions[name] = build_index(pages, [], page_range=(2,len(pages)))
    term_index = defaultdict(list)
    added = Counter()
    for word in data["words"] + shared:
        shared_card = word["id"] in data["occurrences"]
        original_head = headword(word)
        entry, rows = choose_entry(word,wiktionary)
        if entry and not shared_card:
            past, plural = word["preterite"], word["plural"]
            apply_grammar(word, entry, original_head)
            if past != word["preterite"]:
                added["verbs"] += 1
            if plural != word["plural"]:
                added["plurals"] += 1
            dictionary_gloss = gloss(rows)
            if not word["english"] and dictionary_gloss:
                # For governed expressions only use an actual match or a
                # trustworthy reflexive entry with the same core meaning.
                if original_head == entry["word"] or re.fullmatch(r"\(?sich\)? \S+",original_head) or "/in" in original_head:
                    word.update(english=dictionary_gloss,englishSource="Wiktionary")
                    added["english"] += 1
            if past != word["preterite"] or plural != word["plural"] or word["englishSource"]=="Wiktionary":
                word["dictionarySource"]="https://en.wiktionary.org/wiki/"+quote(entry["word"])+"#German"
        variants = match_forms(word,entry)
        previous = data["sharedExamples"].get(word["id"]) if shared_card else word.get("exampleSource")
        if previous:
            continue
        example = book_match(word,variants,book)
        if not example:
            for name,index in companions.items():
                example=book_match(word, variants, index, name)
                if example:
                    added["companionExamples"] += 1
                    break
        if example:
            if shared_card:
                data["sharedExamples"][word["id"]]=example
            else:
                set_example(word, example)
            if "printedPage" in example:
                added["bookExamples"] += 1
            continue
        for v in variants:
            term_index[word_key(v)].append((word["id"],bool(word["article"]),word_key(original_head)))

    researched = tatoeba_matches(directory,term_index)
    for word in data["words"]+shared:
        if example:=researched.get(word["id"]):
            if word["id"] in data["occurrences"]:
                data["sharedExamples"][word["id"]]=example
            else:
                set_example(word, example)
    added["tatoebaExamples"]=len(researched)
    data["research"]=dict(added)
    return data


def write_data(data):
    DATA.write_text("/* Fokus Deutsch C1 import and researched additions. See README for attribution. */\n"
                    + "window.FOKUS_VOCAB = " + json.dumps(data,ensure_ascii=False,indent=2) + ";\n")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    parser.add_argument("book_text",type=Path)
    parser.add_argument("book_lemmas",type=Path)
    parser.add_argument("--baseline",type=Path,default=DATA)
    args=parser.parse_args()
    result=enrich(args.directory,args.book_text,args.book_lemmas,args.baseline)
    print(result["research"])
    write_data(result)
