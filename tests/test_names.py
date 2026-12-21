"""Hand-written short product names (data/reference/hs6_short_names.csv) stay short, plain and distinct."""

import csv
import re
from collections import defaultdict

from pipeline.config import REFERENCE_DIR


def _rows():
    with open(REFERENCE_DIR / "hs6_short_names.csv", newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def test_codes_are_unique_six_digits():
    rows = _rows()
    assert all(re.fullmatch(r"\d{6}", r["hs6"]) for r in rows)
    assert len({r["hs6"] for r in rows}) == len(rows)


def test_names_are_short_and_free_of_legal_text():
    for r in _rows():
        name = r["short_name"]
        assert 3 <= len(name) <= 48, (r["hs6"], name)
        assert not re.search(r"\d{4}|n\.e\.|…|\(|;", name), (r["hs6"], name)
        assert name[0].isupper() or name[0].isdigit(), (r["hs6"], name)


def test_names_are_distinct_within_a_heading():
    seen = defaultdict(set)
    for r in _rows():
        key = r["hs6"][:4]
        assert r["short_name"] not in seen[key], (r["hs6"], r["short_name"])
        seen[key].add(r["short_name"])
