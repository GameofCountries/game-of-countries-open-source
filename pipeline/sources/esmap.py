"""World Bank ESMAP / Solargis, Global Photovoltaic Power Potential by Country (June 2020).

Licence CC BY 4.0. Credit: "Global Photovoltaic Power Potential by Country, World Bank (ESMAP) and
Solargis, 2020". File: solargis_pvpotential_countryranking_2020_data.xlsx, listed in the World Bank
Data Catalog (dataset 0038379, read 8 Dec 2026). The column layout is not documented on the catalog
page, so the parser finds the country-code column and the PVOUT columns by their header text, and the
build saves the first rows of each sheet to build/reports/probes/ for review.
"""

from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

from ..config import ESMAP_PV_URLS
from ..download import cached_file, find_manual


def path() -> Path:
    manual = find_manual("esmap", ("*pvpotential*.xlsx", "*.xlsx"))
    return manual or cached_file("esmap", "solargis_pvpotential_countryranking_2020_data.xlsx", ESMAP_PV_URLS)


def _header_score(cells: list[str]) -> int:
    low = [c.lower() for c in cells]
    return sum(("iso" in c) for c in low) + sum(("pvout" in c) for c in low)


def pick_pvout_column(columns: list[str]) -> str | None:
    """The long-term average practical potential, in kWh/kWp per day, when the file offers it."""
    cands = [c for c in columns if "pvout" in c.lower()]
    if not cands:
        return None

    def rank(c: str) -> tuple:
        low = c.lower()
        return (
            "level 1" not in low and "level1" not in low,
            "day" not in low and "daily" not in low,
            "average" not in low and "mean" not in low and "long" not in low,
            len(c),
        )

    return sorted(cands, key=rank)[0]


def parse(p: Path) -> pd.DataFrame:
    """iso3, value (kWh/kWp/day unless the column says otherwise); attrs: sheet, column, unit_hint."""
    sheets = pd.read_excel(p, sheet_name=None, header=None, dtype=str)
    best = None
    for name, raw in sheets.items():
        for i in range(min(len(raw), 25)):
            cells = [str(c).strip() for c in raw.iloc[i].tolist()]
            # Headers sometimes span two rows: join each cell with the one below.
            if i + 1 < len(raw):
                below = [str(c).strip() for c in raw.iloc[i + 1].tolist()]
                joined = [" ".join(x for x in (a, b) if x and x != "nan") for a, b in zip(cells, below, strict=False)]
            else:
                joined = cells
            for row_cells, skip in ((cells, 1), (joined, 2)):
                score = _header_score(row_cells)
                if score >= 2 and (best is None or score > best[0]):
                    best = (score, name, i, row_cells, skip)
    if best is None:
        raise ValueError(f"{p}: no sheet with an ISO column and a PVOUT column")
    _, sheet, row, cells, skip = best
    raw = sheets[sheet]
    df = raw.iloc[row + skip :].copy()
    df.columns = [c if c and c != "nan" else f"col{j}" for j, c in enumerate(cells)]
    iso_col = next(c for c in df.columns if "iso" in c.lower())
    col = pick_pvout_column(list(df.columns))
    out = pd.DataFrame({"iso3": df[iso_col].astype(str).str.strip().str.upper(), "value": df[col]})
    out["value"] = pd.to_numeric(out["value"], errors="coerce")
    out = out[out["iso3"].str.fullmatch(r"[A-Z]{3}") & out["value"].notna()]
    out = out.drop_duplicates("iso3").reset_index(drop=True)
    out.attrs.update({"sheet": sheet, "column": col, "iso_column": iso_col})
    out.attrs["unit_hint"] = "kWh/kWp/day" if re.search(r"day|daily", col, re.I) else "see column"
    return out


def head_rows(p: Path, n: int = 12) -> str:
    """First rows of every sheet, as CSV text, for the probe report."""
    parts = []
    for name, raw in pd.read_excel(p, sheet_name=None, header=None, dtype=str).items():
        parts.append(f"# sheet: {name} ({raw.shape[0]} rows x {raw.shape[1]} columns)\n")
        parts.append(raw.head(n).to_csv(index=False, header=False))
    return "".join(parts)
