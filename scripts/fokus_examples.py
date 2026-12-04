"""Find example sentences and preserve the original PDF page index."""

from collections import defaultdict
import re
import unicodedata


WORD = re.compile(r"[^\W\d_]+(?:-[^\W\d_]+)*", re.UNICODE)
END = re.compile(r'(?<=[.!?])["“»]?\s*(?=\s+[A-ZÄÖÜ„"]|$)')
BAD = re.compile(r"[�\d_\[\]{}|•►/…]|\.\s*\.|\b(?:Abb|Aufg|bzw|etw|jmd|z\.\s*B|d\.\s*h)\.|\s[A-Z]{1,2}\s|\b(?:gilc|diirfen|Gams|Außerung)\b")
EXERCISE = re.compile(r"^(?:(?:Lesen|Hören|Sehen|Markieren|Ordnen|Notieren|Kreuzen|Ergänzen|Formulieren|Vergleichen|Schreiben|Besprechen|Sprechen|Arbeiten|Erklären|Diskutieren|Fassen|Bilden|Wählen|Berichten|Recherchieren|Unterstreichen|Appellieren|Sagen) Sie\b|(?:Redemittel|Redewiedergabe|Passiv-Nebensatz|Grammatik|Nominalisierungen dienen)\b)")
ABBREVIATION = re.compile(r"(?<!\w)(?:[A-Za-zÄÖÜäöü]|bzw|usw|ca|Nr|Dr|Abk|S|Abs)\.$")
START = re.compile(r'^[„"»]?[A-ZÄÖÜ]')
FINITE = re.compile(r"\b(?:ist|sind|war|waren|hat|haben|hatte|wird|werden|wurde|wurden|kann|können|muss|müssen|soll|sollen|gibt|gab|geht|geht's|bleibt|bleiben|steht|stehen)\b", re.I)
TRAILING_ARTICLE = re.compile(r"\b(?:der|die|das|den|dem|des|ein|eine|einer|einem|mit|in|an|im|und|oder|für|von|zu)\s*[.!?][“»\"]?$", re.I)


def word_key(text):
    return unicodedata.normalize("NFC", text).lower()


def sentences(page):
    page = re.sub(r"\u00ad\s*", "", page)
    lines = [line.strip() for line in page.splitlines()]
    buffer = ""
    for line in lines:
        if not line or len(line) < 3 or line.startswith(("•", "►")) or re.match(r"^\d+(?:\s|$)", line):
            buffer = ""
            continue
        if buffer.endswith("-") and line[:1].islower():
            buffer = buffer[:-1] + line
        else:
            buffer = f"{buffer} {line}".strip()
        cursor = 0
        for boundary in END.finditer(buffer):
            stop = boundary.end()
            candidate = " ".join(buffer[cursor:stop].strip().split())
            if ABBREVIATION.search(candidate):
                continue
            cursor = stop
            if suitable(candidate):
                yield candidate
        buffer = buffer[cursor:].lstrip() if cursor else buffer
        if len(buffer) > 400:
            buffer = ""


def suitable(candidate):
    words = WORD.findall(candidate)
    return (
        7 <= len(words) <= 23
        and 38 <= len(candidate) <= 165
        and START.match(candidate) is not None
        and candidate.endswith(".")
        and not BAD.search(candidate)
        and not EXERCISE.match(candidate)
        and not TRAILING_ARTICLE.search(candidate)
        and candidate.count("(") == candidate.count(")")
        and not any(len(w) == 1 and w.lower() not in ("a", "o") for w in words)
    )


def build_index(pages, lemma_lines, page_range=(12, 325)):
    """Keep distinct source sentences indexed by exact headword and contextual word forms."""
    readings = defaultdict(lambda: defaultdict(set))
    for line in lemma_lines:
        fields = line.rstrip("\n").split("\t")
        if len(fields) == 4:
            page, kind, lemma, inflected = fields
            if kind in {"Noun", "Verb", "Adjective", "Adverb"} and WORD.fullmatch(inflected):
                readings[int(page)][word_key(inflected)].add(word_key(lemma))
    result = defaultdict(list)
    for page, page_text in enumerate(pages, 1):
        if not page_range[0] <= page <= page_range[1]:
            continue
        for source in dict.fromkeys(sentences(page_text)):
            tokens = list(WORD.finditer(source))
            confidence = (5 if FINITE.search(source) else 0) + (2 if source.endswith(".") else 0)
            for idx, token in enumerate(tokens):
                for end in range(idx, min(idx+6, len(tokens))):
                    surface = source[token.start():tokens[end].end()]
                    if not all(c.isalpha() or c in " -" for c in surface):
                        break
                    result[word_key(surface)].append((page, source, surface, confidence+4))
                token_key = word_key(token[0])
                for lemma in readings[page].get(token_key, ()):
                    if lemma != token_key and len(lemma) >= 5:
                        result[lemma].append((page, source, token[0], confidence))
    return result


def find_example(row, term, index):
    if not index:
        return None
    preferred_pages = set(row.get("bookAttestations", {}).get("pdfPages", []))
    preferred_ranges = []
    for ref in row["sourceRefs"]:
        if ref["source"] == "Vollbuchscan":
            preferred_pages.update(ref.get("pdfPages", []))
        if ref.get("printedPageRange"):
            first, last = ref["printedPageRange"]
            preferred_ranges.append((first+2,last+2))
    # Exclude vocabulary-box fragments and keep meaningful whole expressions
    # intact rather than matching only one arbitrary word from an idiom.
    term = re.sub(r"\s*,\s*", " ", term.strip())
    keys = [word_key(term)]
    if row.get("plural"):
        keys.append(word_key(row["plural"]))
    candidates = [x for term_key in keys for x in index.get(term_key, ())
                  if not row.get("article") or x[2][0].isupper()]
    if not candidates:
        return None
    def rank(candidate):
        page, sentence, _, quality = candidate
        return (quality + 3*(page in preferred_pages) + 6*any(a<=page<=b for a,b in preferred_ranges)
                - abs(len(sentence)-85)/40)
    page, sentence, answer, _ = max(candidates,key=rank)
    return dict(text=sentence, answer=answer, pdfPage=page, printedPage=page-2)
