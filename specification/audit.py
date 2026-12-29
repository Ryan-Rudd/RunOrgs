"""Offline PDF and register audit. Run audit.py MANUAL.pdf COVERAGE.csv REPORT.json.

Requires pypdf. If installed, pypdfium2 speeds up text extraction. The report uses
one-based page numbers. Exit 0 means the automated checks passed, 1 indicates
errors, and 2 indicates a problem reading inputs or writing output. Warnings and
price flags are for review. External URLs are inspected locally, never fetched.
"""
import argparse
from collections import Counter, defaultdict
import csv
from decimal import Decimal
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import unquote, urlsplit

import pypdf
from pypdf.generic import IndirectObject

try:
    import pypdfium2 as pdfium
except ImportError:
    pdfium = None

DASHES = str.maketrans({
    **dict.fromkeys("‐‑‒–—―−﹘﹣－", "-"),
    **dict.fromkeys("\u200b\u200c\u200d\ufeff\u2060", None),
    "\u00ad": "-",  # soft hyphen
})
QUOTE = re.compile(r"(?<![A-Za-z0-9])Q\s*-\s*1\s*0\s*4(?!\d)", re.I)
NUMBER = r"(?:\d{1,3}(?:,\s*\d{3})+|\d+)(?:\.\s*\d+)?"
CURRENCY = r"(?:\b(?:USD|CAD|AUD|GBP|EUR|JPY)\b|US\$|\$|€|£|¥)"
MONEY = re.compile(rf"({CURRENCY})\s*([-+]?{NUMBER})|(?<![\w.])([-+]?{NUMBER})\s*({CURRENCY})(?!\s*\d)", re.I)
PRICES = {3: Decimal("1500"), 4: Decimal("2000")}
VALUES = {
    Decimal("0"): "zero", Decimal("1200"): "cost", PRICES[3]: "v3 price",
    PRICES[4]: "v4 price or minimum", Decimal("2000.01"): "strict threshold",
    Decimal("750"): "first payment", Decimal("1250"): "remainder",
}
A3 = (420 * 72 / 25.4, 297 * 72 / 25.4)


def plain(s):
    return " ".join(unicodedata.normalize("NFKC", s).translate(DASHES).split())


def compact(s):
    return re.sub(r"[\s-]+", "", plain(s)).upper()


def deref(x):
    return x.get_object() if isinstance(x, IndirectObject) else x


def ref(x):
    obj = x if isinstance(x, IndirectObject) else getattr(x, "indirect_reference", None)
    return (obj.idnum, obj.generation) if obj is not None else None


def label(x):
    return x.decode("utf-8", "replace") if isinstance(x, bytes) else str(x)


def quote_check(number, text, quotes, flags):
    """Keep every occurrence. Flag possible anomalies even on mixed-topic pages."""
    matches = list(QUOTE.finditer(text))
    if not matches:
        return
    amounts = []
    for m in MONEY.finditer(text):
        curr = (m[1] or m[4]).upper()
        value = Decimal(re.sub(r"[,\s]", "", m[2] or m[3]))
        left = text[max(0, m.start() - 70):m.start()]
        reasons = []
        if curr not in ("USD", "US$", "$"):
            reasons.append("currency differs from USD")
        if value not in VALUES:
            reasons.append("amount outside fixture")
        version = re.search(r"\b(?:v|version\s+)([34])(?:[ .·,:-]*(?:is|for|at|price|total|was|equals))*[ .·,:-]*$", left, re.I)
        if version and value != PRICES[int(version[1])]:
            reasons.append(f"amount follows v{version[1]} but differs from its price")
        if re.search(r"\bcost(?:s| of| is)?[ .·,:-]*$", left, re.I) and value != Decimal("1200"):
            reasons.append("amount follows cost but differs from $1,200")
        amounts.append((m.start(), m[0], VALUES.get(value, "other")))
        if reasons:
            flags.append(dict(page=number, amount=m[0], reasons=reasons,
                              context=text[max(0, m.start()-100):m.end()+100]))
    for i, m in enumerate(matches, 1):
        start, end = max(0, m.start()-145), m.end()+170
        quotes.append(dict(page=number, occurrence_on_page=i, normalized_offset=m.start(),
                           context=text[start:end], amounts=[dict(text=s, role=r)
                           for p, s, r in amounts if start <= p <= end]))


def structure(root, pages, errors, warnings):
    info = deref(root.get("/MarkInfo")) or {}
    marked = deref(info.get("/Marked"))
    tagged = bool(getattr(marked, "value", marked))
    tree = deref(root.get("/StructTreeRoot")) or {}
    if not tagged or not tree:
        errors.append("Missing MarkInfo.Marked or document structure tree")
    counts = Counter()
    roles = deref(tree.get("/RoleMap")) or {}
    seen, heading_pages, missing_alt = set(), set(), []
    stack = [(tree.get("/K"), None)]
    while stack:
        raw, page = stack.pop()
        key = ref(raw)
        if key is not None:
            if key in seen:
                continue
            seen.add(key)
        obj = deref(raw)
        if isinstance(obj, list):
            stack.extend((child, page) for child in obj)
        elif isinstance(obj, dict):
            page = pages.get(ref(obj.get("/Pg")), page)
            role = obj.get("/S")
            if role:
                name = str(roles.get(role, role)).lstrip("/")
                counts[name] += 1
                if re.fullmatch("H[1-6]?", name) and page:
                    heading_pages.add(page)
                if name == "Figure" and not str(obj.get("/Alt", "")).strip():
                    missing_alt.append(page)
            if "/K" in obj:
                stack.append((obj.get("/K"), page))
    heading_count = sum(count for tag, count in counts.items() if re.fullmatch("H[1-6]?", tag))
    if not heading_count:
        errors.append("No tagged heading found")
    if missing_alt:
        warnings.append(f"{len(missing_alt)} Figure elements lack Alt. Inspect decorative exceptions.")
    return dict(tagged=tagged, has_tree=bool(tree), language=str(root.get("/Lang", "")),
                headings=heading_count, heading_pages_identified=sorted(heading_pages),
                figure_alt_missing=missing_alt, tags=dict(sorted(counts.items())))


def navigation(reader, pages, errors, warnings):
    names = {}
    for key, dest in reader.named_destinations.items():
        target = pages.get(ref(dest.raw_get("/Page"))) if "/Page" in dest else None
        names[label(key).lstrip("/")] = target
        if not target:
            errors.append(f"Unresolved named destination {label(key)}")

    def resolve(dest):
        dest = deref(dest)
        if isinstance(dest, dict):
            dest = deref(dest.get("/D"))
        if isinstance(dest, list) and dest:
            first = dest[0]
            if isinstance(first, int) and 0 <= first < len(pages):
                return "direct", int(first) + 1
            return "direct", pages.get(ref(first))
        if isinstance(dest, (str, bytes)):
            name = label(dest).lstrip("/")
            return "named", names.get(name) or names.get(unquote(name))
        return "invalid", None

    counts, urls, edges = Counter(), defaultdict(set), Counter()
    for i, page in enumerate(reader.pages, 1):
        for obj in deref(page.get("/Annots")) or []:
            link = deref(obj)
            if not link or link.get("/Subtype") != "/Link":
                continue
            rect = deref(link.get("/Rect"))
            if not rect or len(rect) != 4 or rect[0] == rect[2] or rect[1] == rect[3]:
                warnings.append(f"p.{i} link has no usable rectangle")
            elif (max(rect[0], rect[2]) <= page.cropbox.left or min(rect[0], rect[2]) >= page.cropbox.right
                  or max(rect[1], rect[3]) <= page.cropbox.bottom or min(rect[1], rect[3]) >= page.cropbox.top):
                errors.append(f"p.{i} link lies outside the visible page")
            action = deref(link.get("/A")) or {}
            if action.get("/S") == "/URI":
                uri = label(deref(action.get("/URI", "")))
                counts["external"] += 1
                urls[uri].add(i)
                try:
                    parts = urlsplit(uri)
                    valid = parts.scheme in ("http", "https") and bool(parts.hostname) and not re.search(r"\s", uri)
                except ValueError:
                    valid = False
                if not valid:
                    errors.append(f"p.{i} malformed, local or non-web link {uri}")
                continue
            dest = link.get("/Dest", action.get("/D")) if action.get("/S") in (None, "/GoTo") else None
            kind, target = resolve(dest)
            counts[kind] += 1
            if not target:
                errors.append(f"p.{i} unresolved {kind} link {str(dest)[:150]}")
            else:
                edges[i, target] += 1
    if not edges:
        errors.append("No working internal links")
    if not urls:
        errors.append("No external source links")
    outline, visited = [], set()
    outlines = deref(reader.root_object.get("/Outlines")) or {}
    todo = [(outlines.get("/First"), 1)]
    while todo:
        obj, level = todo.pop()
        key = ref(obj)
        if key and key in visited:
            errors.append("Repeated bookmark node")
            continue
        if key:
            visited.add(key)
        item = deref(obj)
        if not item:
            continue
        title = label(deref(item.get("/Title", ""))).strip()
        action = deref(item.get("/A")) or {}
        mode, target = resolve(item.get("/Dest", action.get("/D")))
        outline.append(dict(level=level, title=title, page=target, kind=mode))
        if not title or (not target and not item.get("/First")):
            errors.append(f"Missing title or target for bookmark {title!r}")
        todo.extend([(item.get("/Next"), level), (item.get("/First"), level + 1)])
    if not outline:
        errors.append("No PDF outline")
    return dict(counts=dict(counts), named_destinations=len(names), bookmarks=outline,
                internal_edges=[dict(page=i, target=t, count=n) for (i,t), n in sorted(edges.items())],
                urls=[dict(url=k, pages=sorted(v)) for k, v in sorted(urls.items())])


def coverage(path, texts, errors, warnings):
    required = {"screen_id", "control_id", "page", "test_id", "figure_page"}
    unique = {key: set() for key in ("screen_id", "control_id", "test_id")}
    by_screen, missing = {}, []
    count = 0
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        absent = required.difference(reader.fieldnames or [])
        if absent:
            errors.append(f"Missing CSV columns {sorted(absent)}")
            return {}
        for row in reader:
            count += 1
            line = reader.line_num
            for field, ids in unique.items():
                value = compact(row.get(field) or "")
                if not value or (field != "screen_id" and value in ids):
                    errors.append(f"CSV line {line} empty or duplicate {field} {row.get(field)!r}")
                ids.add(value)
            screen = row["screen_id"]
            if by_screen.setdefault(screen, row["figure_page"]) != row["figure_page"]:
                errors.append(f"{screen} has inconsistent figure pages")
            for column, ids in [("page", ("control_id", "test_id")), ("figure_page", ("screen_id",))]:
                raw = row[column] or ""
                if not raw.strip().isdecimal() or not 1 <= int(raw) <= len(texts):
                    errors.append(f"CSV line {line} invalid {column} {raw!r}")
                    continue
                number = int(raw)
                for field in ids:
                    ident = compact(row[field] or "")
                    if ident not in texts[number-1]:
                        missing.append(dict(line=line, column=field, identifier=row[field], page=number))
    if not count:
        errors.append("CSV register has no actions")
    if missing:
        errors.append(f"{len(missing)} IDs missing at expected register pages. See register.missing.")
    return dict(rows=count, distinct={k: len(v) for k,v in unique.items()}, missing=missing)


def audit(pdf, csv_path):
    reader = pypdf.PdfReader(str(pdf))
    doc = pdfium.PdfDocument(str(pdf)) if pdfium else None
    pages = {ref(p): i for i, p in enumerate(reader.pages, 1)}
    errors, warnings, quotes, flags, sizes, texts = [], [], [], [], [], []
    if not pages:
        errors.append("No PDF pages")
    try:
        for i, page in enumerate(reader.pages, 1):
            unit = float(page.user_unit)
            for label_, box in [("MediaBox", page.mediabox), ("CropBox", page.cropbox)]:
                dims = (float(box.width) * unit, float(box.height) * unit)
                if page.rotation % 180:
                    dims = dims[::-1]
                if any(abs(got - exp) > 2 for got, exp in zip(dims, A3)):
                    errors.append(f"p.{i} {label_} {dims} differs from A3 landscape by >2 pt")
            try:
                if doc is not None:
                    p = doc[i-1]
                    try:
                        textpage = p.get_textpage()
                        try:
                            raw = textpage.get_text_bounded(errors="replace")
                        finally:
                            textpage.close()
                    finally:
                        p.close()
                else:
                    raw = page.extract_text()
            except Exception as exc:
                warnings.append(f"p.{i} extractor fallback after {exc}")
                raw = page.extract_text()
            text = plain(raw)
            texts.append(compact(text))
            sizes.append(len(text))
            if not any(ch.isalnum() for ch in text):
                errors.append(f"p.{i} has no searchable text")
            elif len(text) < 80:
                warnings.append(f"p.{i} has only {len(text)} characters")
            if "\ufffd" in text or "\x00" in text:
                warnings.append(f"p.{i} has replacement or null glyphs")
            quote_check(i, text, quotes, flags)
    finally:
        if doc is not None:
            doc.close()
    if not quotes:
        errors.append("No searchable Q-104 found")
    nav = navigation(reader, pages, errors, warnings)
    tags = structure(reader.root_object, pages, errors, warnings)
    register = coverage(csv_path, texts, errors, warnings)
    summary = dict(pages=len(pages), csv_rows=register.get("rows", 0),
                   bookmarks=len(nav["bookmarks"]), links=nav["counts"],
                   tagged=tags["tagged"], headings=tags["headings"],
                   Q104_occurrences=len(quotes), price_flags=len(flags),
                   errors=len(errors), warnings=len(warnings))
    return dict(summary=summary, pdf=pdf.name, csv=csv_path.name, pypdf=pypdf.__version__,
                extractor="pypdfium2" if pdfium else "pypdf", errors=errors, warnings=warnings,
                text_lengths=sizes, register=register, navigation=nav, structure=tags,
                Q104=dict(occurrences=quotes, price_flags=flags),
                limitations="Manual review required for price context, visual fit, reading order, meaning of link targets and assistive technology. External URLs were not fetched.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("pdf", "csv", "report"):
        parser.add_argument(argument, type=Path)
    args = parser.parse_args()
    if args.report.resolve() in (args.pdf.resolve(), args.csv.resolve()):
        parser.error("Report must be separate from both inputs")
    try:
        result = audit(args.pdf, args.csv)
        args.report.parent.mkdir(exist_ok=True, parents=True)
        args.report.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except Exception as exc:
        print(f"Audit failed: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(result["summary"]))
    return 1 if result["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
