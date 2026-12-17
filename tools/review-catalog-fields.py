"""Pair equipment, magic item and reference translations by record and field."""

import argparse
from collections import Counter
from csv import DictReader
from hashlib import sha256
import json
from pathlib import Path
import re
import runpy
import sys


ROOT = Path(__file__).resolve().parents[1]
REFERENCE = ("equipment", "magic-items-1", "magic-items-2", "misc")
signals = runpy.run_path(str(Path(__file__).with_name("review-spells-features.py")))["signals"]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def leaves(value, path):
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, list):
        for index, part in enumerate(value):
            yield from leaves(part, f"{path}.{index}")
    elif isinstance(value, dict):
        for key, part in value.items():
            yield from leaves(part, f"{path}.{key}")


def dice_tables(values, where):
    tables = 0
    for index, line in enumerate(values):
        title = re.match(r"^\|\s*[dк](\d+)\s*\|", line, re.IGNORECASE)
        if not title:
            continue
        faces = int(title[1])
        expected = 1
        for row in values[index + 2:]:
            if not row.startswith("|"):
                break
            roll = re.match(r"^\|\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*\|", row)
            if not roll:
                break
            minimum, maximum = int(roll[1]), int(roll[2] or roll[1])
            if faces == 100 and maximum == 0:
                maximum = 100
            if minimum != expected or maximum < minimum:
                raise ValueError(f"{where}: в таблице ожидалось {expected}, получено {roll[0]}")
            expected = maximum + 1
        if expected != faces + 1:
            raise ValueError(f"{where}: последнее значение таблицы {expected - 1} вместо {faces}")
        tables += 1
    return tables


def pair_slice(name, pdf_text):
    en_path = ROOT / "sources/slices" / f"{name}.json"
    english = read(en_path)
    translations = {}
    for path in sorted((ROOT / "data/ru/parts").glob(f"{name}.*.json")):
        for key, data in read(path).items():
            if key in translations:
                raise ValueError(f"{name}: повтор записи {key}")
            translations[key] = path, data
    if set(translations) != set(english):
        raise ValueError(f"{name}: состав источника и перевода различается")
    output = []
    for key, entry in english.items():
        path, translated = translations[key]
        page_note = translated.get("_desc_src") or translated.get("_src")
        where = f"{name}/{key}"
        if name.startswith("magic-items"):
            en_tables = dice_tables(entry.get("desc", []), where)
            ru_tables = dice_tables(translated.get("desc_srd", translated.get("desc", [])), where)
            if en_tables != ru_tables:
                raise ValueError(f"{where}: число таблиц кубиков изменилось")
        for field, value in entry.items():
            if field.startswith("_"):
                continue
            en_fields = dict(leaves(value, field))
            ru_fields = dict(leaves(translated.get(field + "_srd", translated.get(field)), field))
            if set(en_fields) != set(ru_fields):
                raise ValueError(f"{name}/{key}.{field}: исходные и русские абзацы различаются")
            for field_path, original in en_fields.items():
                # Keep a manual result separate from these machine signals.
                russian = ru_fields[field_path]
                en_signals, ru_signals = signals(original), signals(russian, ru=True)
                delta = sorted(k for k in en_signals.keys() | ru_signals.keys()
                               if en_signals.get(k) != ru_signals.get(k))
                prefix = anchor(original)
                anchors = [page for page, text in pdf_text.items() if prefix and prefix in text]
                output.append({
                    "slice": name, "id": key, "field": field_path,
                    "original": original, "russian": russian,
                    "originalFile": en_path.relative_to(ROOT).as_posix(),
                    "russianFile": path.relative_to(ROOT).as_posix(),
                    "pageNote": page_note, "pdfAnchors": anchors,
                    "fingerprint": sha256(russian.encode()).hexdigest(),
                    "signals": delta,
                })
    return output


def normalize(text):
    return re.sub(r"[^a-z0-9]+", " ", text.casefold().replace("\u00ad", "")).strip()


def anchor(text):
    words = normalize(text).split()
    return " ".join(words[:10]) if len(words) >= 5 else None


def report_pdf(path):
    import pymupdf

    if sha256(path.read_bytes()).hexdigest() != "2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0":
        raise ValueError("Изменился исходный PDF SRD 5.1.")
    with pymupdf.open(path) as document:
        pages = [*range(3, 75), *range(206, 260), 358, 359]
        return {n: normalize(document[n - 1].get_text()) for n in pages}


def validate_reviews(paths, rows):
    current = {(row["slice"], row["id"], row["field"]): row for row in rows}
    reviewed = set()
    for path in paths:
        with path.open(encoding="utf-8", newline="") as stream:
            for line, item in enumerate(DictReader(stream, delimiter="\t"), 2):
                key = (item["slice"], item["id"], item["field"])
                source = current.get(key)
                if key in reviewed or source is None or source["fingerprint"] != item["sha256"]:
                    raise ValueError(f"{path}:{line}: решение повторено или относится к другой редакции поля {key}")
                if not item["rationale"].strip() or item["decision"] not in {"fixed", "verified"}:
                    raise ValueError(f"{path}:{line}: у решения нет статуса или обоснования")
                reviewed.add(key)
    return reviewed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, default=ROOT.parent / "work/srd/SRD_CC_v5.1.pdf")
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--reviewed", type=Path, action="append", default=[])
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    pdf_text = report_pdf(args.pdf)
    rows = [row for name in REFERENCE for row in pair_slice(name, pdf_text)]
    reviewed = validate_reviews(args.reviewed, rows)
    for row in rows:
        row["reviewed"] = (row["slice"], row["id"], row["field"]) in reviewed
    args.report.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Парных полей:", dict(Counter(row["slice"] for row in rows)))
    print("Полей с сигналами:", dict(Counter(row["slice"] for row in rows if row["signals"])))
    if reviewed:
        print("Полей с решениями:", dict(Counter(row["slice"] for row in rows if row["reviewed"])))
    print("Необходимую смысловую сверку проводят по абзацам и PDF, включая поля без сигналов.")


if __name__ == "__main__":
    main()
