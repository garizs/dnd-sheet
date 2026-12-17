"""Inventory the source, translation, PDF anchors and semantic review signals per SRD card."""

import argparse
from collections import Counter, defaultdict
from csv import DictReader
from hashlib import sha256
import json
from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[1]
PDF_SHA256 = "2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0"
GROUPS = {"spells": "Spells", "features": "Features"}
FIELDS = {"spells": {"desc": "desc", "higher_level": "higher", "material": "mat"},
          "features": {"desc": "desc"}}

# Compare rules within each corresponding paragraph. Normalize only equivalent stems
# and units. A mismatch is a review candidate, since Russian can express the same
# relation using a pronoun, a different construction or another sentence.
PATTERNS = {
    "dice": (r"\b(?:\d+\s*)?d\s*\d+(?:\s*[+−-]\s*\d+)?",
             r"\b(?:\d+)?[кd]\d+(?:\s*[+−-]\s*\d+)?"),
    "distance-ft": (r"\b(\d+)\s*[- ](?:foot|feet)\b", r"\b(\d+)\s*[- ](?:фут\w*|фт)\b"),
    "minutes": (r"\b(\d+)\s*[- ]minutes?\b", r"\b(\d+)\s*[- ]минут\w*\b"),
    "hours": (r"\b(\d+)\s*[- ]hours?\b", r"\b(\d+)\s*[- ]час\w*\b"),
    "days": (r"\b(\d+)\s*[- ]days?\b", r"\b(\d+)\s*[- ](?:дн\w*|ден\w*)\b"),
    "level": (r"\b(\d+)(?:st|nd|rd|th)?[- ]level\b|\blevel\s+(\d+)\b",
              r"\b(\d+)(?:-[а-яё]+)?\s*уров\w*\b|\bуров\w*\s+(\d+)\b"),
    "turn-start": (r"(?:start|beginning) of [^.]{0,45}\bturns?\b",
                   r"в\s+начале\s+[^.]{0,42}\bход\w*\b"),
    "turn-end": (r"end of [^.]{0,45}\bturns?\b", r"в\s+конце\s+[^.]{0,42}\bход\w*\b"),
    "until-turn-start": (r"until the start of [^.]{0,45}\bturns?\b",
                         r"до\s+начала\s+[^.]{0,42}\bход\w*\b"),
    "until-turn-end": (r"until the end of [^.]{0,45}\bturns?\b",
                       r"до\s+конца\s+[^.]{0,42}\bход\w*\b"),
    "advantage": (r"(?<!dis)advantage\b", r"\bпреимуществ\w*\b"),
    "disadvantage": (r"\bdisadvantage\b", r"\bпомех\w*\b"),
    "concentration": (r"\bconcentrat\w*\b", r"\bконцентри\w*\b|\bконцентрац\w*\b"),
    "bonus-action": (r"\bbonus action\b", r"\bбонусн\w+ действ\w*\b"),
    "reaction": (r"\breactions?\b", r"\bреакци\w*\b"),
    "half-damage": (r"\bhalf\b[^.]{0,45}\bdamage\b", r"\bполовин\w*\b[^.]{0,45}\bурон\w*\b"),
    "immunity": (r"\bimmun\w*\b", r"\bиммунитет\w*\b|\bневосприимчив\w*\b"),
    "resistance": (r"\bresistance\b", r"\bсопротивлен\w*\b"),
    "only": (r"\bonly\b", r"\bтолько\b|\bлишь\b"),
    "unless-except": (r"\bunless\b|\bexcept\b", r"\bесли только\b|\bкроме\b|\bза исключени\w*\b"),
    "regain": (r"\bregain\w*\b", r"\bвосстанов\w*\b"),
}
ABILITIES = (("strength", "сил"), ("dexterity", "ловкост"), ("constitution", "телосложени"),
             ("intelligence", "интеллект"), ("wisdom", "мудрост"), ("charisma", "харизм"))
DURATION = (r"(?:concentration,?\s*)?(?:up to\s+)?(?:[\d,]+|one)\s+"
            r"(?:rounds?|minutes?|hours?|days?|years?)\b|instantaneous\b|special\b|"
            r"until dispelled(?: or triggered)?\b|permanent\b")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def normalize(value):
    return " ".join(value.lower().replace("ё", "е").replace("’", "'").replace("­", "").split())


def signals(text, ru=False):
    text = normalize(text)
    result = {}
    for key, variants in PATTERNS.items():
        hits = re.findall(variants[ru], text)
        if key == "dice":
            values = [re.sub(r"\s+", "", hit.replace("к", "d").replace("−", "-")) for hit in hits]
        elif key == "level":
            values = [next(part for part in hit if part) for hit in hits]
        elif key in {"distance-ft", "minutes", "hours", "days"}:
            values = hits
        else:
            values = len(hits)
        if values:
            result[key] = sorted(values) if isinstance(values, list) else values
    saves = []
    for en, stem in ABILITIES:
        pattern = rf"спасброс\w*\s+{stem}\w*\b" if ru else rf"\b{en}\s+saving throw"
        saves.extend([en] * len(re.findall(pattern, text)))
    if saves:
        result["save"] = sorted(saves)
    return result


def catalog(path):
    return {row.get("id", row.get("index")): row for row in read(path)}


def spell_header(pdf):
    match = re.search(r"casting time:\s*(.*?)\s*range:\s*(.*?)\s*components?:\s*(.*?)\s*duration:\s*("
                      + DURATION + ")", pdf)
    if not match:
        return {}
    cast, range_, components, duration = match.groups()
    prefix = pdf[:match.start()]
    level = re.search(r"\b(\d+)(?:st|nd|rd|th)", prefix)
    return {"cast": cast, "range": range_, "dur": duration, "level": int(level[1]) if level else 0,
            "ritual": "(ritual)" in prefix, "conc": duration.startswith("concentration"),
            "comp": re.findall(r"\b[vsm]\b", components.split("(", 1)[0])}


def metadata_delta(header, row):
    comp = {"в": "v", "в.": "v", "с": "s", "м": "m"}
    deltas = {}
    for field in ("level", "ritual", "conc", "comp"):
        actual = row.get(field)
        if field == "comp":
            actual = [comp.get(x.lower(), x.lower()) for x in actual or []]
        if field in header and header[field] != actual:
            deltas[field] = [header[field], actual]
    for field in ("cast", "range", "dur"):
        if field not in header:
            continue
        expected = re.findall(r"\d+|\bone\b", header[field])
        expected = ["1" if v == "one" else v for v in expected]
        localized = row.get(field, "")
        actual = re.findall(r"\d+", localized)
        if field == "range" and row.get("aoe") and "(" not in localized and "(" in header[field]:
            actual.append(str(row["aoe"]["size"]))
        if field == "dur" and re.search(r"\bdays?\b", header[field]) and "час" in localized:
            expected = [str(int(value) * 24) for value in expected]
        if expected != actual:
            deltas[field + ".numbers"] = [expected, actual]
        if field == "dur" and "up to" in header[field] and "вплоть до" not in localized:
            deltas["dur.limit"] = [header[field], localized]
    if header.get("cast", "").startswith("1 reaction,") and "," not in row.get("cast", ""):
        deltas["cast.trigger"] = [header["cast"], row.get("cast")]
    for en, ru in (("dispelled", "рассе"), ("triggered", "сработ")):
        if en in header.get("dur", "") and ru not in normalize(row.get("dur", "")):
            deltas["dur." + en] = [header["dur"], row.get("dur")]
    return deltas


def load_pdf(path, spells):
    import pymupdf

    if sha256(path.read_bytes()).hexdigest() != PDF_SHA256:
        raise ValueError("Файл PDF не совпадает с эталоном SRD 5.1")
    titles = {re.sub(r"[^a-z0-9]", "", row["name"].lower()): key for key, row in spells.items()}
    pages, blocks = {}, defaultdict(list)
    card = None
    class_pages = {}
    with pymupdf.open(path) as document:
        for index in range(7, 58):
            class_pages[index + 1] = re.sub(r"[^\w ]+", "", normalize(document[index].get_text()))
        for index in range(105, 194):
            for block in document[index].get_text("dict")["blocks"]:
                for line in block.get("lines", []):
                    spans = line["spans"]
                    title = "".join(s["text"] for s in spans if s["size"] == 12)
                    key = re.sub(r"[^a-z0-9]", "", title.lower())
                    if key in titles:
                        card = titles[key]
                        if card in pages:
                            raise ValueError(f"Неоднозначный заголовок PDF: {card}")
                        pages[card] = index + 1
                    if card:
                        whole = "".join(s["text"] for s in spans if abs(s["size"] - 10.8) > 0.01)
                        blocks[card].append(whole)
    return pages, {key: normalize(" ".join(lines)) for key, lines in blocks.items()}, class_pages


def paragraphs(value):
    return value if isinstance(value, list) else [value] if value else []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, default=ROOT.parent / "work/srd/SRD_CC_v5.1.pdf")
    parser.add_argument("--export", type=Path, help="Путь к отдельной папке, которую создал --srd-only")
    parser.add_argument("--json", action="store_true", help="Реестр карточек, сигналов и старых замечаний")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    with Path(__file__).with_name("review-spells-features-dispositions.tsv").open(encoding="utf-8", newline="") as file:
        reviewed = {}
        for review in DictReader(file, delimiter="\t"):
            key = (review["group"], review["id"], review["field"], int(review["paragraph"]))
            if key in reviewed:
                raise ValueError(f"Повторное решение вычитки: {key}")
            reviewed[key] = (review["status"], review["decision"])
    source = {group: catalog(ROOT / f"sources/srd/en/5e-SRD-{name}.json") for group, name in GROUPS.items()}
    pages, pdf_spells, class_pages = load_pdf(args.pdf, source["spells"])
    notes = defaultdict(list)
    for path in sorted((ROOT / "data/verify").glob("*.json")):
        if not path.name.startswith(("spells-", "features-")):
            continue
        for note in read(path):
            notes[note["id"]].append({"file": path.name, **note})
    rows, errors = [], []
    progression = {}
    if args.export:
        classes = catalog(args.export / "gen/classes.json")
        expected_asi = [sum(level >= at for at in (4, 8, 10, 12, 16, 19)) for level in range(1, 21)]
        progression["rogue ASI"] = {"expected": expected_asi,
                                    "actual": [r["asi"] for r in classes["rogue"]["levels"]]}
        for name, level, key, expected in (("druid", 7, "wild_shape_max_cr", 0.5),
                                           ("sorcerer", 16, "metamagic_known", 3),
                                           ("warlock", 4, "invocations_known", 2),
                                           ("warlock", 6, "invocations_known", 3)):
            actual = classes[name]["levels"][level - 1]["cs"][key]
            progression[f"{name}-{level}.{key}"] = {"expected": expected, "actual": actual}
        for key, check in progression.items():
            if check["expected"] != check["actual"]:
                errors.append(f"{key}: прогрессия не совпадает с SRD")
    for group, entries in source.items():
        translations = {}
        for path in sorted((ROOT / "data/ru/parts").glob(f"{group}-*.json")):
            for key, row in read(path).items():
                if key in translations:
                    errors.append(f"{group}/{key}: повтор перевода")
                translations[key] = (path.name, row)
        personal = catalog(ROOT / f"src/data/gen/{group}.json")
        exported = catalog(args.export / f"gen/{group}.json") if args.export else None
        if exported is not None:
            for key in sorted(set(entries) ^ set(exported)):
                errors.append(f"{group}/{key}: состав игрового каталога отличается от базы SRD")
        if group == "spells" and set(entries) != set(pages):
            errors.append("В PDF найдены не все заголовки заклинаний")
        for key, entry in entries.items():
            if key not in translations:
                errors.append(f"{group}/{key}: нет перевода")
                continue
            part, ru = translations[key]
            out = exported.get(key, {}) if exported is not None else {}
            record = {"group": group, "id": key, "part": part, "notes": notes.pop(key, []),
                      "fields": {}, "pdf_heading_page": pages.get(key), "metadata_missing": [], "pdf_signal_delta": {}}
            if group == "features":
                anchors = [re.sub(r"[^\w ]+", "", normalize(p)) for p in entry.get("desc", []) if len(p.split()) >= 5]
                fragments = [" ".join(p.split()[:8]) for p in anchors]
                record["pdf_feature_anchors"] = [page for page, text in class_pages.items()
                                                 if any(fragment in text for fragment in fragments)]
            if group == "spells":
                metadata = ["level", "range", "cast", "dur", "ritual", "conc", "comp"]
                record["metadata_missing"] = [field for field in metadata
                                              if (out if exported is not None else personal.get(key, {})).get(field) is None]
                text = pdf_spells.get(key, "")
                header = spell_header(text)
                record["pdf_header_read"] = bool(header)
                record["pdf_metadata_delta"] = metadata_delta(header, out if exported is not None else personal.get(key, {}))
                if exported is not None:
                    for field, output in (("casting_time", "cast"), ("range", "range")):
                        translated = ru.get(field + "_srd", ru.get(field))
                        if translated is not None and translated != out.get(output):
                            errors.append(f"{group}/{key}.{field}: пропущено русское уточнение при экспорте")
                # Whole-card PDF signal differences catch upstream transcription errors.
                # Formula and duration differences may also be in headings or metadata.
                raw = " ".join(paragraphs(entry.get("desc")) + paragraphs(entry.get("higher_level")))
                left, right = signals(raw), signals(text)
                record["pdf_signal_delta"] = {k: [left.get(k), right.get(k)] for k in
                                               ("turn-start", "turn-end", "until-turn-start", "until-turn-end", "save")
                                               if left.get(k) != right.get(k)}
            for field, output in FIELDS[group].items():
                en_paras = paragraphs(entry.get(field))
                ru_paras = paragraphs(ru.get(field + "_srd", ru.get(field)))
                if not en_paras and not ru_paras:
                    continue
                mismatches = []
                for index, (en, translated) in enumerate(zip(en_paras, ru_paras), 1):
                    a, b = signals(en), signals(translated, True)
                    changes = {k: [a.get(k), b.get(k)] for k in sorted(a.keys() | b.keys()) if a.get(k) != b.get(k)}
                    if changes:
                        review = reviewed.get((group, key, field, index))
                        if review is None:
                            errors.append(f"{group}/{key}.{field}[{index}]: новый кандидат без решения вычитки")
                        else:
                            status, decision = review
                            mismatches.append({"paragraph": index, "signals": changes,
                                               "status": status, "decision": decision})
                p = personal.get(key, {})
                person_paras = paragraphs(p.get(output))
                record["fields"][field] = {"source_paragraphs": len(en_paras), "translated_paragraphs": len(ru_paras),
                                           "candidates": mismatches, "source_variant": field + "_srd" in ru,
                                           "personal_paragraphs": len(person_paras),
                                           "personal_source_matches": all(para in person_paras for para in paragraphs(ru.get(field))),
                                           "personal_export_identical": person_paras == paragraphs(out.get(output)) if exported is not None else None}
                if exported is not None and any(paragraph not in paragraphs(out.get(output)) for paragraph in ru_paras):
                    errors.append(f"{group}/{key}.{field}: русский фрагмент отсутствует в игровом экспорте")
            rows.append(record)
    if args.json:
        print(json.dumps({"cards": rows, "unlinked_notes": notes, "progression": progression, "export_errors": errors},
                         ensure_ascii=False, indent=2))
    else:
        for group in GROUPS:
            group_rows = [row for row in rows if row["group"] == group]
            fields = [f for row in group_rows for f in row["fields"].values()]
            print(f"{group}: {len(group_rows)} карточек, {len(fields)} полей, "
                  f"{sum(f['translated_paragraphs'] for f in fields)} русских фрагментов, "
                  f"{sum(bool(f['candidates']) for f in fields)} полей с сигналами, "
                  f"{sum(f['source_paragraphs'] != f['translated_paragraphs'] for f in fields)} разбиений иной длины")
        print(f"PDF: {len(pages)} заголовков заклинаний, "
              f"{sum(bool(row.get('pdf_header_read')) for row in rows)} прочитанных шапок заклинаний, "
              f"{sum(bool(row.get('pdf_metadata_delta')) for row in rows)} шапок с сигналами, "
              f"{sum(bool(row.get('pdf_feature_anchors')) for row in rows)} признаков умений по началу абзаца.")
        print(f"Прежние замечания: {sum(len(row['notes']) for row in rows)} связаны с карточками, "
              f"{sum(map(len, notes.values()))} вынесены отдельно.")
        if progression:
            print(f"Проверено записей о прогрессии классов: {len(progression)}.")
        print(f"Ручных решений по исходному набору абзацев: {len(reviewed)}.")
        for error in errors:
            print(error)
    return bool(errors)


if __name__ == "__main__":
    sys.exit(main())
