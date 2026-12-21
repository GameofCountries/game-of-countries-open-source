"""World Bank Indicators API: GDP, population, GDP per capita, and country metadata.

Licence CC BY 4.0. Credit: "The World Bank: <dataset name>: <data source>".
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from ..config import PROFILE_LOOKBACK, WORLD_BANK_API, WORLD_BANK_INDICATORS, WORLD_BANK_PROFILE_INDICATORS
from ..download import cached_file


def fetch_indicator(code: str, year: int, lookback: int = 3) -> Path:
    url = f"{WORLD_BANK_API}/country/all/indicator/{code}"
    params = {"format": "json", "per_page": 20000, "date": f"{year - lookback}:{year}"}
    return cached_file("worldbank", f"{code}_{year - lookback}_{year}.json", [url], params=params)


def fetch_countries() -> Path:
    url = f"{WORLD_BANK_API}/country"
    return cached_file("worldbank", "countries.json", [url], params={"format": "json", "per_page": 1000})


def parse_indicator(path: Path) -> pd.DataFrame:
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(payload, list) or len(payload) < 2 or payload[1] is None:
        raise ValueError(f"Unexpected World Bank response in {path}: {str(payload)[:300]}")
    meta = payload[0]
    if int(meta.get("pages", 1)) > 1:
        raise ValueError(f"{path}: response has several pages; raise per_page")
    rows = []
    for rec in payload[1]:
        iso3 = rec.get("countryiso3code") or ""
        if len(iso3) != 3 or rec.get("value") is None:
            continue
        rows.append(
            {
                "iso3": iso3,
                "indicator": rec["indicator"]["id"],
                "year": int(rec["date"]),
                "value": float(rec["value"]),
            }
        )
    return pd.DataFrame(rows, columns=["iso3", "indicator", "year", "value"])


def parse_countries(path: Path) -> pd.DataFrame:
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    rows = []
    for rec in payload[1]:
        region = (rec.get("region") or {}).get("value", "")
        lat, lon = rec.get("latitude"), rec.get("longitude")
        rows.append(
            {
                "iso3": rec["id"],
                "wb_name": rec.get("name"),
                "wb_aggregate": region.strip().lower() == "aggregates",
                "capital": rec.get("capitalCity") or None,
                "capital_lat": float(lat) if lat not in (None, "") else None,
                "capital_lon": float(lon) if lon not in (None, "") else None,
                "income_level": (rec.get("incomeLevel") or {}).get("value"),
            }
        )
    return pd.DataFrame(rows)


def pick_year(df: pd.DataFrame, year: int) -> pd.DataFrame:
    """One value per country and indicator: the reference year, else the latest earlier year, flagged."""
    df = df[df["year"] <= year].sort_values("year")
    latest = df.groupby(["iso3", "indicator"], as_index=False).last()
    latest["flag"] = pd.Series(
        ["other_year" if y != year else None for y in latest["year"]], index=latest.index, dtype=object
    )
    return latest


def load(year: int) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, str]]:
    """Core indicators (must load), profile indicators (skipped on error), country metadata."""
    frames = [parse_indicator(fetch_indicator(code, year)) for code in WORLD_BANK_INDICATORS.values()]
    skipped: dict[str, str] = {}
    for field, code in WORLD_BANK_PROFILE_INDICATORS.items():
        try:
            frames.append(parse_indicator(fetch_indicator(code, year, lookback=PROFILE_LOOKBACK)))
        except Exception as exc:  # noqa: BLE001 - an unknown or empty indicator must not stop the build
            skipped[field] = f"{code}: {type(exc).__name__}: {str(exc)[:200]}"
    values = pick_year(pd.concat(frames, ignore_index=True), year)
    inv = {v: k for k, v in {**WORLD_BANK_INDICATORS, **WORLD_BANK_PROFILE_INDICATORS}.items()}
    values["field"] = values["indicator"].map(inv)
    return values, parse_countries(fetch_countries()), skipped
