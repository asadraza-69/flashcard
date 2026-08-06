#!/usr/bin/env python3
"""Generate the bundled German pronunciation MP3 files for every card."""

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    sys.exit("Missing dependency. Install it with: python3 -m pip install edge-tts")


ROOT = Path(__file__).resolve().parents[1]
VOCABULARY_FILE = ROOT / "data" / "vocabulary.js"
DEFAULT_VOICE = "de-DE-ConradNeural"
DEFAULT_RATE = "-8%"


def load_words():
    source = VOCABULARY_FILE.read_text(encoding="utf-8").strip()
    prefix = "window.BERUF_VOCAB = "
    start = source.find(prefix)
    if start < 0 or not source.endswith(";"):
        raise ValueError(f"Unexpected data format in {VOCABULARY_FILE}")
    dataset = json.loads(source[start + len(prefix):-1])
    words = dataset.get("words", [])
    if not words:
        raise ValueError("No vocabulary words found")
    return words


def prepare_speech_text(text):
    text = re.sub(r"\s*/\s*", ", oder ", str(text))
    text = text.replace("…", ".")
    return re.sub(r"\s+", " ", text).strip()


async def generate_one(word, output_dir, voice, rate, semaphore, force):
    output_file = output_dir / f"{word['id']}.mp3"
    if not force and output_file.exists() and output_file.stat().st_size > 512:
        return "skipped", word["id"]

    async with semaphore:
        temporary_file = output_file.with_suffix(".mp3.part")
        for attempt in range(1, 4):
            try:
                temporary_file.unlink(missing_ok=True)
                communicator = edge_tts.Communicate(
                    prepare_speech_text(word["german"]),
                    voice=voice,
                    rate=rate,
                )
                await communicator.save(str(temporary_file))
                if temporary_file.stat().st_size <= 512:
                    raise RuntimeError("generated audio is unexpectedly small")
                temporary_file.replace(output_file)
                return "generated", word["id"]
            except Exception as error:  # Network errors are retried before failing the build.
                temporary_file.unlink(missing_ok=True)
                if attempt == 3:
                    return "failed", f"{word['id']}: {error}"
                await asyncio.sleep(attempt * 1.5)


async def generate_all(args):
    words = load_words()
    output_dir = ROOT / "assets" / "audio" / args.voice
    output_dir.mkdir(parents=True, exist_ok=True)
    semaphore = asyncio.Semaphore(args.jobs)
    tasks = [
        generate_one(word, output_dir, args.voice, args.rate, semaphore, args.force)
        for word in words
    ]
    counts = {"generated": 0, "skipped": 0, "failed": 0}
    failures = []
    for index, task in enumerate(asyncio.as_completed(tasks), start=1):
        status, detail = await task
        counts[status] += 1
        if status == "failed":
            failures.append(detail)
        if index % 50 == 0 or index == len(tasks):
            print(f"{index}/{len(tasks)} processed", flush=True)

    manifest = {
        "voice": args.voice,
        "locale": "de-DE",
        "rate": args.rate,
        "format": "MP3, 24 kHz, 48 kbit/s, mono",
        "cards": len(words),
        "source": "data/vocabulary.js",
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(counts), flush=True)
    if failures:
        print("\n".join(failures), file=sys.stderr)
        raise SystemExit(1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", default=DEFAULT_VOICE)
    parser.add_argument("--rate", default=DEFAULT_RATE)
    parser.add_argument("--jobs", type=int, default=6)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    if args.jobs < 1 or args.jobs > 12:
        parser.error("--jobs must be between 1 and 12")
    asyncio.run(generate_all(args))


if __name__ == "__main__":
    main()
