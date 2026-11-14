"""Generate offline IPA for WordMatch's compiled medical vocabulary."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dependencies", required=True, type=Path)
    parser.add_argument("--words", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    dependencies = args.dependencies.resolve()
    sys.path.insert(0, str(dependencies))

    import espeakng_loader  # type: ignore

    os.environ["PHONEMIZER_ESPEAK_LIBRARY"] = espeakng_loader.get_library_path()
    os.environ["PHONEMIZER_ESPEAK_DATA_PATH"] = espeakng_loader.get_data_path()

    from phonemizer import phonemize  # type: ignore

    words = json.loads(args.words.read_text(encoding="utf-8"))
    if not isinstance(words, list) or not all(isinstance(word, str) and word.strip() for word in words):
        raise ValueError("words must be a non-empty JSON string array")

    phonetics = phonemize(
        words,
        language="en-us",
        backend="espeak",
        strip=True,
        with_stress=True,
        preserve_punctuation=False,
        njobs=1,
    )
    result = {word: phonetic.strip() for word, phonetic in zip(words, phonetics)}
    missing = [word for word, phonetic in result.items() if not phonetic]
    if missing:
        raise ValueError(f"IPA generation failed for {len(missing)} words")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated IPA for {len(result)} medical terms")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
