#!/usr/bin/env python3
"""Generate static multilingual glosses with a local M2M100 CTranslate2 model.

The model directory must contain sentencepiece.bpe.model and the converted
model. Only generated text goes in the app; no inference runs in the browser.
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import unicodedata

from enrich_fokus import ROOT, DATA, load_js

TARGETS = {"ur": "ur", "hi": "hi", "uk": "uk", "ru": "ru", "fa": "fa",
           "pt-BR": "pt", "zh-Hans": "zh", "de": "de"}
SCRIPT_RANGES = {
    "ur": r"[\u0600-\u06ff]", "fa": r"[\u0600-\u06ff]",
    "hi": r"[\u0900-\u097f]", "uk": r"[\u0400-\u04ff]",
    "ru": r"[\u0400-\u04ff]", "zh-Hans": r"[\u3400-\u9fff]",
}
BRAZIL_WORDS = {
    "ficheiro": "arquivo", "utilizador": "usuário", "utilizadora": "usuária",
    "equipa": "equipe", "telemóvel": "celular", "ecrã": "tela", "autocarro": "ônibus",
    "comboio": "trem", "camião": "caminhão",
    "dadores": "doadores", "arrendamento": "aluguel", "arrendatário": "inquilino",
    "contabilístico": "contábil", "contacto": "contato", "facto": "fato",
    "camiões": "caminhões", "receção": "recepção",
}


def gloss_key(text):
    return " ".join(text.strip().split()).rstrip(".")


def normalize(text):
    return " ".join(re.findall(r"[^\W\d_]+", text.casefold()))


def usable(value, source, locale):
    if not value or len(value) > max(160, len(source) * 3) or normalize(value) == normalize(source):
        return False
    letters = [c for c in value if c.isalpha()]
    if not letters or "�" in value or "<unk>" in value:
        return False
    limit = SCRIPT_RANGES.get(locale)
    if limit and sum(bool(re.fullmatch(limit, c)) for c in letters) < len(letters) * 0.6:
        return False
    if locale == "uk" and re.search(r"[ыэёъ]", value, flags=re.I):
        return False
    if locale == "ru" and re.search(r"[іїєґ]", value, flags=re.I):
        return False
    if re.search(r"(.{5,}?)\1\1", value):
        return False
    return True


def clean(value, locale, simplified):
    value = unicodedata.normalize("NFC", value).strip(" .")
    if locale == "zh-Hans":
        value = simplified.convert(value)
    elif locale == "pt-BR":
        for word, replacement in BRAZIL_WORDS.items():
            value = re.sub(rf"\b{word}(s?)\b",
                           lambda m: (replacement.capitalize() if m[0][0].isupper() else replacement) + m[1],
                           value, flags=re.I)
    pieces = list(dict.fromkeys(part.strip() for part in re.split(r"\s*[;；]\s*", value) if part.strip()))
    return ("；" if locale == "zh-Hans" else "; ").join(pieces)


def load_words():
    legacy = load_js(ROOT / "data/vocabulary.js", "window.BERUF_VOCAB = ")
    focus = load_js(DATA, "window.FOKUS_VOCAB = ")
    return legacy["words"] + focus["words"]


def write_json(path, data):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(path)


def apply_overrides(result, words):
    seen = set()
    word_map = {word["id"]: word for word in words}
    for row in (ROOT / "scripts/card-meaning-overrides.txt").read_text().splitlines():
        if not row or row.startswith("#"):
            continue
        card_id, *values = row.split("|")
        if card_id not in word_map or card_id in seen or len(values) != len(TARGETS):
            raise ValueError(f"Bad override for {card_id}")
        seen.add(card_id)
        for locale, value in zip(TARGETS, values):
            if value and not (locale == "ur" and word_map[card_id].get("urdu", "").strip()):
                result[locale][card_id] = value.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("cache_dir", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "data/card-meanings.js")
    parser.add_argument("--device", choices=("cpu", "mps"), default="cpu")
    parser.add_argument("--threads", type=int, default=8, help="CPU threads for model inference")
    parser.add_argument("--locales", nargs="+", choices=TARGETS)
    parser.add_argument("--cache-only", action="store_true", help="translate selected locales without writing app data")
    args = parser.parse_args()

    import ctranslate2
    from opencc import OpenCC
    import sentencepiece

    args.cache_dir.mkdir(parents=True, exist_ok=True)
    words = load_words()
    sp = sentencepiece.SentencePieceProcessor(model_file=str(args.model / "sentencepiece.bpe.model"))
    translator = None
    simplified = OpenCC("t2s")
    result = {}

    for locale, model_language in TARGETS.items():
        if args.locales and locale not in args.locales:
            continue
        sources = defaultdict(list)
        for word in words:
            if locale == "ur" and word.get("urdu", "").strip():
                continue
            if word.get("english", "").strip():
                sources[gloss_key(word["english"])].append(word)
        cache = args.cache_dir / (locale + ".json")
        generated = json.loads(cache.read_text()) if cache.exists() else {}
        pending = sorted(sources.keys() - generated.keys(), key=lambda key: (len(key), key))
        prefix = ["__" + model_language + "__"]
        if pending and translator is None:
            translator = ctranslate2.Translator(
                str(args.model), device=args.device,
                compute_type="int8" if args.device == "cpu" else "default",
                intra_threads=max(1, args.threads) if args.device == "cpu" else 1,
            )
        for start in range(0, len(pending), 256):
            batch = pending[start:start + 256]
            encoded = [["__en__", *sp.encode(key, out_type=str), "</s>"] for key in batch]
            predictions = translator.translate_batch(
                encoded, target_prefix=[prefix] * len(batch), beam_size=1,
                max_batch_size=64, max_decoding_length=48,
            )
            for key, prediction in zip(batch, predictions):
                tokens = prediction.hypotheses[0]
                value = clean(sp.decode(tokens[1:] if tokens[:1] == prefix else tokens), locale, simplified)
                generated[key] = value if usable(value, key, locale) else ""
            write_json(cache, generated)
            print(f"{locale}: {len(generated)}/{len(sources)} English glosses", flush=True)

        entries = {}
        for key, cards in sources.items():
            value = clean(generated.get(key, ""), locale, simplified)
            if not usable(value, key, locale):
                continue
            for word in cards:
                if locale == "de":
                    german = word["german"]
                    article = word.get("article", "")
                    head = german.removeprefix(article + " ") if article else german
                    if all(normalize(part) in {normalize(german), normalize(head)} for part in value.split(";")):
                        continue
                entries[word["id"]] = value
        result[locale] = dict(sorted(entries.items()))
        print(f"{locale}: bundled {len(entries)} cards", flush=True)

    if args.cache_only:
        return
    if set(result) != set(TARGETS):
        parser.error("Use --cache-only when generating only a subset of languages")
    apply_overrides(result, words)
    lines = [f"  {json.dumps(locale)}: {json.dumps(dict(sorted(entries.items())), ensure_ascii=False, separators=(',', ':'))}"
             for locale, entries in result.items()]
    payload = "{\n" + ",\n".join(lines) + "\n}"
    temporary = args.output.with_suffix(".tmp")
    temporary.write_text(f"window.BERUF_CARD_MEANINGS = {payload};\n", encoding="utf-8")
    temporary.replace(args.output)


if __name__ == "__main__":
    main()
