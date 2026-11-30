#!/usr/bin/env python3
"""Audit the topic word lists in src/content/words/<lang>/<topic>.json.

Checks schema, file size and duplicates, and flags words whose real-world
frequency (wordfreq Zipf scale) is below the threshold for their difficulty.
See src/content/words/README.md for the rubric.

Usage:
    pip install wordfreq
    python3 scripts/word-audit.py                      # every file
    python3 scripts/word-audit.py en/food-drinks.json  # one or more files
    python3 scripts/word-audit.py --flags-only de      # only print flags

Exit code is 1 on schema errors, oversized files or duplicates. Frequency
flags alone never fail the run — they are prompts for a human/agent review.
"""
from __future__ import annotations

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "src" / "content" / "words"
MAX_ENTRIES = 200
DIFFICULTIES = ("easy", "medium")
THRESHOLDS = {
    "en": {"easy": 3.3, "medium": 2.5},
    "de": {"easy": 2.8, "medium": 2.2},
}

try:
    from wordfreq import zipf_frequency
except ImportError:  # pragma: no cover - tooling hint
    zipf_frequency = None


def files_for(args: list[str]) -> list[Path]:
    if not args:
        return sorted(ROOT.glob("*/*.json"))
    out: list[Path] = []
    for a in args:
        p = ROOT / a
        if p.is_dir():
            out.extend(sorted(p.glob("*.json")))
        elif p.exists():
            out.append(p)
        else:
            sys.exit(f"not found: {a}")
    return out


def main() -> int:
    argv = sys.argv[1:]
    flags_only = "--flags-only" in argv
    argv = [a for a in argv if a != "--flags-only"]
    files = files_for(argv)
    if zipf_frequency is None:
        print("wordfreq not installed — frequency flags skipped (pip install wordfreq)")

    failed = False
    # Duplicates are always checked across the whole language, even when only
    # one file is audited, because that's the mistake a single-file edit makes.
    seen: dict[str, dict[str, str]] = defaultdict(dict)
    for p in sorted(ROOT.glob("*/*.json")):
        lang = p.parent.name
        for e in json.loads(p.read_text("utf-8")):
            key = str(e.get("word", "")).strip().lower()
            other = seen[lang].get(key)
            if other is not None and other != p.name:
                if p in files or (ROOT / lang / other) in files:
                    print(f"DUPLICATE {lang}: '{e.get('word')}' in {other} and {p.name}")
                    failed = True
            elif other == p.name:
                if p in files:
                    print(f"DUPLICATE {lang}: '{e.get('word')}' twice in {p.name}")
                    failed = True
            else:
                seen[lang][key] = p.name

    for p in files:
        lang = p.parent.name
        rel = f"{lang}/{p.name}"
        entries = json.loads(p.read_text("utf-8"))
        counts = Counter(e.get("difficulty") for e in entries)
        if not flags_only:
            print(
                f"\n== {rel}: {len(entries)} entries "
                f"(easy {counts.get('easy', 0)}, medium {counts.get('medium', 0)})"
            )
        if len(entries) > MAX_ENTRIES:
            print(f"TOO BIG {rel}: {len(entries)} > {MAX_ENTRIES}")
            failed = True
        for e in entries:
            word, hint, diff = e.get("word"), e.get("hint"), e.get("difficulty")
            if not (isinstance(word, str) and word.strip()) or not (
                isinstance(hint, str) and hint.strip()
            ) or diff not in DIFFICULTIES:
                print(f"SCHEMA {rel}: {e}")
                failed = True
                continue
            if zipf_frequency is None or lang not in THRESHOLDS:
                continue
            z = zipf_frequency(word, lang)
            limit = THRESHOLDS[lang][diff]
            if z < limit:
                print(f"RARE  {rel}: {word!r} ({diff}) zipf={z:.2f} < {limit}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
