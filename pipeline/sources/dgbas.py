"""Taiwan's annual DGBAS Principal Figures, columns B, F and H (see docs/DATA-NOTICE.md).

Transcribed 19 December 2026 from the 27 November 2026 edition. Use annual averages
for population and the published US dollar columns, without reconverting from NT$.
"""

import csv
from pathlib import Path

from ..config import REFERENCE_DIR


def fill_in(indicators: dict, year: int, path: Path | None = None) -> None:
    """Fill Taiwan's missing World Bank fields from one year, never a later year's figures."""
    rows = {}
    with (path or REFERENCE_DIR / "dgbas_taiwan.csv").open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source):
            y = int(row["year"])
            pop = int(row["average_population"])
            gdp = int(row["gdp_million_usd"]) * 1_000_000
            per_person = int(row["gdp_per_capita_usd"])
            # Allow for rounding of both the published GDP in millions and the per-person figure.
            if y in rows or min(pop, gdp, per_person) <= 0 or abs(gdp / pop - per_person) > 0.5 + 500_000 / pop:
                raise ValueError(f"Invalid or duplicate DGBAS figures for {y}")
            rows[y] = {"population": pop, "gdp_usd": gdp, "gdp_per_capita_usd": per_person}
    if not rows:
        raise ValueError("Missing DGBAS figures")
    available = [y for y in rows if y <= year]
    if available:
        selected = max(available)
        blocks = indicators.setdefault("TWN", {})
        # Game hints have one credit for all three fields. Never silently mix providers.
        existing = rows[selected].keys() & blocks.keys()
        if existing and len(existing) != len(rows[selected]):
            raise ValueError("Partial Taiwan GDP and population data require a source review")
        for field, value in rows[selected].items():
            blocks.setdefault(field, {"value": float(value), "year": selected, "src": "dgbas", "flag": "fill_in"})
