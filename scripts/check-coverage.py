"""Check the implementation register against the editable specification and evidence."""
from collections import Counter
import csv
from pathlib import Path

root = Path(__file__).resolve().parents[1]


def read_rows(relative_path):
    with (root / relative_path).open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))


def require(condition, message):
    if not condition:
        raise SystemExit(message)


source = read_rows("output/pdf/RunOrgs-Coverage.csv")
review = read_rows("docs/coverage.csv")
headings = ("Available", "Partial", "Absent", "Gated")
require(len(review) == len(source) > 0, "Missing or extra implementation rows")
seen = set()
for spec, row in zip(source, review):
    key = row["control_id"]
    require(key and key not in seen, f"Duplicate or missing control ID near {key}")
    seen.add(key)
    for col in ("control_id", "release", "screen_id", "label", "high_risk", "spec_test_id", "spec_route", "spec_command"):
        require(row[col] == spec[col.removeprefix("spec_")], f"{key} changed {col}")
    require(row["status"] in headings and row["implementation_or_gap"].strip(), f"{key} missing decision")
    for path in row["source_files"].split(" | "):
        require((root / path).is_file(), f"{key} missing {path}")

summary = (root / "docs/coverage.md").read_text(encoding="utf-8").splitlines()
for phase in [*dict.fromkeys(row["release"] for row in review), "All"]:
    totals = Counter(row["status"] for row in review if phase in ("All", row["release"]))
    cells = [phase, *(str(totals[key]) for key in headings), str(sum(totals.values()))]
    line = "| " + " | ".join(cells) + " |"
    require(line in summary, f"Coverage summary needs update. Expected {line}")
    print(line)
