"""UN National Accounts Main Aggregates (SNAMA): value added by economic activity, current USD.

Source file: "GDP and its breakdown at current prices in US Dollars, all countries" (Excel), listed on
https://unstats.un.org/UNSD/snaama/downloads (latest upload January 2026, read 8 Dec 2026). Terms: UN
data terms of use; credit "United Nations Statistics Division, National Accounts Main Aggregates Database".

The file is wide: one row per country and indicator, one column per year. Rows are matched to the
seven ISIC groups by the ISIC letters in the indicator name, so small wording changes do not matter.
The header row is found by content, not position.
"""

from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

from ..config import SNAMA_URLS
from ..download import cached_file, find_manual

# ISIC Rev.3 letters in parentheses -> key. "C-E" contains manufacturing (D).
ISIC_KEYS = {
    "A-B": "agriculture",
    "C-E": "mining_manufacturing_utilities",
    "D": "manufacturing",
    "F": "construction",
    "G-H": "trade_hospitality",
    "I": "transport_communication",
    "J-P": "other_activities",
}
# Display groups that add up to total value added (manufacturing taken out of C-E).
DISPLAY_GROUPS = [
    "agriculture",
    "mining_utilities",
    "manufacturing",
    "construction",
    "trade_hospitality",
    "transport_communication",
    "other_activities",
]
# Three-sector split as used by the UN and World Bank: industry (ISIC C-F) includes mining.
SECTOR_OF = {
    "agriculture": "primary",
    "mining_utilities": "secondary",
    "manufacturing": "secondary",
    "construction": "secondary",
    "trade_hospitality": "tertiary",
    "transport_communication": "tertiary",
    "other_activities": "tertiary",
}


def path() -> Path:
    manual = find_manual("snaama", ("*US*Dollars*.xlsx", "*.xlsx", "*.xls"))
    return manual or cached_file("snaama", "snaama_gdp_breakdown_current_usd.xlsx", SNAMA_URLS)


def indicator_key(name: str) -> str | None:
    text = str(name)
    m = re.search(r"\(ISIC\s*([A-Z](?:\s*-\s*[A-Z])?)\)", text, flags=re.I)
    if m:
        return ISIC_KEYS.get(re.sub(r"\s+", "", m.group(1)).upper())
    low = text.strip().lower()
    if low.startswith("total value added"):
        return "total_value_added"
    if low.startswith("gross domestic product"):
        return "gdp"
    return None


def _read_raw(p: Path) -> pd.DataFrame:
    if str(p).lower().endswith(".csv"):
        return pd.read_csv(p, header=None, dtype=str)
    return pd.read_excel(p, header=None, dtype=str)


def parse(p: Path) -> pd.DataFrame:
    """Long table: m49, country, key, year, value_usd (one row per country, group and year)."""
    raw = _read_raw(p)
    header_row = None
    for i in range(min(len(raw), 30)):
        cells = [str(c).strip().lower() for c in raw.iloc[i].tolist()]
        if "country" in cells and any(c.startswith("indicator") for c in cells):
            header_row = i
            break
    if header_row is None:
        raise ValueError(f"{p}: no header row with 'Country' and 'IndicatorName' in the first 30 rows")
    cols = [str(c).strip() for c in raw.iloc[header_row].tolist()]
    df = raw.iloc[header_row + 1 :].copy()
    df.columns = cols
    lower = {c.lower(): c for c in cols}
    id_col = lower.get("countryid") or next((c for c in cols if "id" in c.lower() and "country" in c.lower()), None)
    ind_col = next(c for c in cols if c.lower().startswith("indicator"))
    year_cols = [c for c in cols if re.fullmatch(r"(19|20)\d\d(\.0)?", c)]
    df["key"] = df[ind_col].map(indicator_key)
    df = df.dropna(subset=["key"])
    long = df.melt(id_vars=[c for c in (id_col, lower["country"], "key") if c], value_vars=year_cols)
    long = long.rename(columns={lower["country"]: "country", "variable": "year", "value": "value_usd"})
    long["m49"] = long[id_col].map(_m49) if id_col else None
    long["year"] = long["year"].str[:4].astype(int)
    long["value_usd"] = pd.to_numeric(long["value_usd"].astype(str).str.replace(",", ""), errors="coerce")
    long["country"] = long["country"].astype(str).str.strip()
    long = long.dropna(subset=["value_usd"])
    return long[["m49", "country", "key", "year", "value_usd"]].reset_index(drop=True)


def _m49(x) -> str | None:
    try:
        return f"{int(float(x)):03d}"
    except (TypeError, ValueError):
        return None


def display_groups(wide: dict[str, float]) -> dict[str, float] | None:
    """Seven non-overlapping groups from one country-year's SNAMA values, or None if incomplete."""
    need = ["agriculture", "mining_manufacturing_utilities", "manufacturing", "construction"]
    need += ["trade_hospitality", "transport_communication", "other_activities"]
    if any(k not in wide for k in need):
        return None
    out = {k: wide[k] for k in need if k != "mining_manufacturing_utilities"}
    out["mining_utilities"] = wide["mining_manufacturing_utilities"] - wide["manufacturing"]
    return {k: out[k] for k in DISPLAY_GROUPS}
