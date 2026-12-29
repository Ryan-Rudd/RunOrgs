"""Synthetic fixture checks. Run python3 -B specification/fixture_checks.py.

Requires the adjacent fixtures, core.py, setup.py and business.py from the
editable bundle. No network, application runtime, provider, ledger or ERP.
This is a small reference calculation for the manual, not production code.
"""
import csv
import io
import re
import runpy
import unittest
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
from pathlib import Path


BASE = Path(__file__).resolve().parent
FIXTURES = BASE / "fixtures"
CSV = FIXTURES / "Forma Studio.csv"
BRIEF = FIXTURES / "Forma Studio brief.txt"
COLUMNS = ["External ID", "Company", "Contact", "Brief", "Cost",
           "Price", "Currency", "Source", "Date"]


def cents(text):
    """Strict USD decimal fixture format, without symbols or grouping."""
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]{1,2})?", text):
        raise ValueError("Missing or invalid USD amount")
    whole, _, fraction = text.partition(".")
    return int(whole) * 100 + int(fraction.ljust(2, "0"))


def usd(value):
    return f"${value // 100:,}.{value % 100:02d}"


def margin(price, cost, basis_points=4000, strict=False):
    if price <= 0 or cost < 0 or not 0 <= basis_points < 10000:
        raise ValueError("Review the cost, price and margin rule")
    difference = (price - cost) * 10000 - basis_points * price
    return difference > 0 if strict else difference >= 0


def minimum(cost, basis_points=4000, strict=False):
    if cost < 0 or not 0 <= basis_points < 10000:
        raise ValueError("No automatic price available")
    quotient, remainder = divmod(cost * 10000, 10000 - basis_points)
    return max(1, quotient + int(strict or remainder != 0))


def display_margin(price, cost):
    number = Decimal(100 * (price - cost)) / price
    return str(number.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)) + "%"


def identity(company, row):
    value = row["External ID"].strip().casefold()
    contact = row["Contact"].strip().casefold()
    name = row["Company"].strip().casefold()
    if not name or not (value or re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", contact)):
        raise ValueError("Company and an external ID or email are required")
    return (company, "id", value) if value else (company, "email", contact, name)


def preview(rows):
    accepted, skipped, conflicts = {}, [], []
    for number, row in enumerate(rows, 2):
        key = identity("forma", row)
        if key not in accepted:
            accepted[key] = (number, row)
        elif accepted[key][1] == row:
            skipped.append(number)
        else:
            conflicts.append(number)
    return list(accepted.values()), skipped, conflicts


def merge(existing, incoming, fields, expected_version, current_version):
    """Selectively merge the same lead in one company after explicit review."""
    if expected_version != current_version:
        raise ValueError("Stale lead")
    if identity("forma", existing) != identity("forma", incoming):
        raise ValueError("Check identity")
    if set(fields) - {"Brief", "Date", "Contact"}:
        raise ValueError("Unsupported merge selection")
    changes = {key: incoming[key] for key in fields if incoming[key].strip()}
    result = dict(existing, **changes)
    result["Suppressed"] = existing.get("Suppressed", False) or incoming.get("Suppressed", False)
    return result


def cost_sheet(text):
    evidence = {}
    for line in text.splitlines():
        if not line.startswith("E-"):
            continue
        source, lead, basis, amount = line.split(" | ")
        if source in evidence or not amount.startswith("$"):
            raise ValueError("Duplicate or malformed cost")
        value = cents(amount[1:])
        hours = re.search(r"(\d+) hours at \$([0-9.]+)$", basis)
        if hours:
            if int(hours[1]) * cents(hours[2]) != value:
                raise ValueError("Cost breakdown changed")
        elif not basis.endswith("fixed fee"):
            raise ValueError("Unknown cost basis")
        evidence[source] = lead, value
    return evidence


def check_cost(row, sheet):
    if row["Currency"] != "USD":
        raise ValueError("Review currency before drafting")
    refs = row["Source"].split(" + ")
    if len(set(refs)) != len(refs):
        raise ValueError("Repeated evidence")
    total = 0
    for ref in refs:
        if ref not in sheet or sheet[ref][0] != row["External ID"]:
            raise ValueError("Missing or mismatched evidence")
        total += sheet[ref][1]
    if total != cents(row["Cost"]):
        raise ValueError("Review cost difference")
    return total


class Stories(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = CSV.read_bytes()
        cls.brief = BRIEF.read_text(encoding="utf-8")
        cls.reader = csv.DictReader(io.StringIO(cls.raw.decode("utf-8"), newline=""), strict=True)
        cls.rows = list(cls.reader)
        cls.selected, cls.skipped, cls.conflicts = preview(cls.rows)
        cls.core = runpy.run_path(str(BASE / "core.py"))
        cls.setup = runpy.run_path(str(BASE / "setup.py"))
        cls.business = runpy.run_path(str(BASE / "business.py"))

    def test_01_csv_and_setup(self):
        self.assertLessEqual(len(self.raw), 10 * 1024 ** 2)
        self.assertEqual(self.reader.fieldnames, COLUMNS)
        self.assertEqual(len(self.rows), 6)
        for row in self.rows:
            self.assertEqual(list(row), COLUMNS)
            self.assertTrue(all(v and v.strip() for v in row.values()))
            self.assertRegex(row["Contact"], r"^[^@]+@[^@]+\.example$")
            self.assertIn("net 15", row["Brief"])
            self.assertEqual(date.fromisoformat(row["Date"]).isoformat(), row["Date"])
        bloom = self.rows[1]
        setup = {s["num"]: s for s in self.setup["screens"]}
        mapping = dict(setup[26]["rows"])
        self.assertEqual(mapping["Company → Customer"], bloom["Company"])
        self.assertEqual(mapping["Contact → Email"], bloom["Contact"])
        self.assertIn(bloom["Date"], mapping["Date → Due"])
        for column, key in (("Cost", "Cost → Cost"), ("Price", "Price → Proposed price")):
            self.assertEqual(mapping[key], usd(cents(bloom[column]))[1:] + " USD")
        self.assertIn(setup[27]["fields"][1][2], self.brief)

    def test_02_duplicate_and_fallback_identity(self):
        self.assertEqual((len(self.selected), self.skipped, self.conflicts), (5, [7], []))
        self.assertEqual(self.rows[1], self.rows[-1])
        self.assertEqual(self.rows[1]["External ID"], "L-104")
        row = dict(self.rows[1], **{"External ID": ""})
        other = dict(row, Contact=" BUYER@BLOOM.EXAMPLE ", Company="bloom dental ")
        self.assertEqual(identity("forma", row), identity("forma", other))
        self.assertNotEqual(identity("forma", row), identity("other", row))
        self.assertNotEqual(identity("forma", row), identity("forma", dict(row, Company="Bloom Dental Lab")))
        with self.assertRaises(ValueError):
            identity("forma", dict(row, Contact=""))

    def test_03_review_merge_and_stale_version(self):
        existing = self.rows[1]
        incoming = dict(existing, Date="2027-01-13", Price="500.00", Contact=" ", Suppressed=True)
        self.assertEqual(preview(self.rows[:-1] + [incoming])[1:], ([], [7]))
        changed = merge(existing, incoming, {"Date", "Contact"}, 3, 3)
        self.assertEqual(changed["Date"], incoming["Date"])
        self.assertEqual(changed["Contact"], existing["Contact"])
        self.assertEqual(changed["Price"], existing["Price"])
        self.assertTrue(changed["Suppressed"])
        self.assertEqual(existing["Date"], "2027-01-12")
        with self.assertRaisesRegex(ValueError, "Stale lead"):
            merge(existing, incoming, {"Date"}, 2, 3)
        with self.assertRaisesRegex(ValueError, "Check identity"):
            merge(existing, self.rows[0], {"Date"}, 3, 3)

    def test_04_evidence_and_holds(self):
        sheet = cost_sheet(self.brief)
        self.assertEqual(sheet["E-22"], ("L-104", 104000))
        self.assertEqual(sheet["E-23"], ("L-104", 16000))
        self.assertEqual(len(sheet), 6)
        bloom = self.rows[1]
        self.assertEqual(check_cost(bloom, sheet), 120000)
        for changed in (dict(Currency="EUR"), dict(Cost=""), dict(Cost="1200.01"),
                        dict(Source="E-24"), dict(Source="E-22 + E-22"), dict(Source="E-99")):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                check_cost(dict(bloom, **changed), sheet)
        with self.assertRaises(ValueError):
            cost_sheet(self.brief.replace("16 hours", "17 hours"))

    def test_05_five_quotes_against_manual(self):
        sheet = cost_sheet(self.brief)
        table = next(p["rows"] for p in self.core["pages"] if p["title"] == "Five documents, one exception")
        costs = prices = 0
        blocked = []
        for (number, row), values in zip(self.selected, table):
            lead = row["External ID"]
            cost, price = check_cost(row, sheet), cents(row["Price"])
            self.assertEqual(values[0], f"{number} · {lead}")
            self.assertTrue(values[1].startswith(row["Company"] + " · "))
            self.assertEqual(values[2:5], [usd(cost), usd(price), display_margin(price, cost)])
            self.assertTrue(values[5].startswith(lead.replace("L-", "Q-")))
            if not margin(price, cost):
                blocked.append(lead)
                self.assertIn("Hold", values[5])
                corrected = minimum(cost)
                self.assertEqual(table[-1][3], usd(corrected))
                revised_delta = corrected - price
            else:
                self.assertIn("Ready", values[5])
            costs += cost
            prices += price
        self.assertEqual(blocked, ["L-104"])
        self.assertEqual((costs, prices, prices + revised_delta), (650000, 1100000, 1150000))
        self.assertEqual(CSV.read_bytes(), self.raw)

    def test_06_cents_and_threshold(self):
        for forbidden in ("", "-0.01", "1,200.00", "1.001", "1e3", "12,50", "NaN"):
            with self.assertRaises(ValueError):
                cents(forbidden)
        for args in ((0, 120000), (1, -1), (100, 20, 10000)):
            with self.assertRaises(ValueError):
                margin(*args)
        self.assertEqual(minimum(120000), 200000)
        self.assertEqual(minimum(120000, strict=True), 200001)
        self.assertEqual(display_margin(200001, 120000), "40.00%")
        for cost in (0, 1, 2, 10001, 120000, 120001, 99999999):
            for strict in (False, True):
                price = minimum(cost, strict=strict)
                self.assertTrue(margin(price, cost, strict=strict))
                if price > 1:
                    self.assertFalse(margin(price - 1, cost, strict=strict))

    def test_07_story_3_payments(self):
        table = next(p["rows"] for p in self.business["pages"] if p["title"] == "What moves when Bloom Dental pays")
        quoted = minimum(check_cost(self.rows[1], cost_sheet(self.brief)))
        self.assertEqual(len(table), 7)
        forecast = quoted * 60 // 100
        receipts = {"A": cents("750.00"), "B": cents("1250.00")}
        self.assertEqual(sum(receipts.values()), quoted)
        for i, row in enumerate(table):
            billed = 0 if i < 4 else quoted
            collected = sum(list(receipts.values())[:max(0, i - 4)])
            def whole(value):
                self.assertEqual(value % 100, 0)
                return usd(value)[:-3]
            expected = [whole(forecast if i < 2 else 0), whole(billed),
                        whole(collected) + " / " + whole(billed - collected)]
            self.assertEqual(row[1:4], expected, row[0])

    def test_08_story_4_repair(self):
        page = next(p for p in self.business["pages"] if p["title"] == "Two bays, one estimate and a shortage")
        scope = dict(page["blocks"])
        labor = 2 * cents("135")
        cost = cents("110")
        markup = cost * 20 // 100
        parts = cost + markup
        invoice = labor + parts
        deposit = cents("100")
        final = invoice - deposit
        self.assertEqual((labor, markup, parts, invoice, final), (27000, 2200, 13200, 40200, 30200))
        for value in (labor, cost, markup, parts, invoice):
            self.assertIn(usd(value), scope["Inquiry and price"])
        self.assertIn("$100", scope["Acceptance and deposit"])
        self.assertIn("$302", scope["Settlement"])
        self.assertEqual(invoice - deposit - final, 0)
        on_hand = reserved = 0
        self.assertLess(on_hand - reserved, 1)
        on_hand += 1
        reserved += 1
        self.assertEqual(on_hand - reserved, 0)
        on_hand -= 1
        reserved -= 1
        self.assertEqual((on_hand, reserved), (0, 0))


if __name__ == "__main__":
    print("Synthetic inputs · SHA-256", flush=True)
    for path in (CSV, BRIEF):
        print(sha256(path.read_bytes()).hexdigest(), path.name, flush=True)
    unittest.main(verbosity=2)
