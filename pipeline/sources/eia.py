"""U.S. EIA international energy data: primary energy consumption and production by country and fuel.

Check SOURCE_NAME for other providers before redistribution.
Credit: "Source: U.S. Energy Information Administration
(<month year>)". Layout read from the file on 8 Dec 2026: FIPSCODE, GEOGRAPHY, PRODUCT, ACTIVITY,
UNIT, UNIT_DESCRIPTION, FREQUENCY, DATE (01-Jan-YYYY), DATAVALUE_UNROUNDED, SOURCE_NAME, NOTE.
Countries are keyed by FIPS 10-4 codes, mapped to ISO alpha-3 with Natural Earth's FIPS_10 field.
"""

from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

from ..config import EIA_PROBES
from ..download import cached_file

QBTU_TO_TWH = 293.07107  # 1 quadrillion Btu = 293.07107 TWh
# Products seen in the consumption rows (Dec 2026). "nuclear, renewables, and other" is the sum of
# nuclear and "renewables and other", so it is left out of the mix to avoid double counting.
TOTAL_PRODUCT = "primary_energy"
MIX_PRODUCTS = ["petroleum_and_other_liquids", "natural_gas", "coal", "nuclear", "renewables_and_other"]


def path() -> Path:
    return cached_file("probes", "eia_primaryenergy_annual.csv", [EIA_PROBES["eia_primaryenergy_annual"]])


def _key(product: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", product.strip().lower()).strip("_")


def parse(
    p: Path,
    fips_to_iso: dict[str, str],
    year: int,
    lookback: int = 3,
    name_to_iso: dict[str, str] | None = None,
    activity: str = "consumption",
    latest: bool = True,
) -> pd.DataFrame:
    """`activity` (consumption or production) in TWh per country and product, for the latest year <= `year`
    (within lookback) with a positive primary-energy total. With `latest=False`, every year in the window is kept
    (production is matched to the consumption year with `production_for`)."""
    df = pd.read_csv(p, encoding="utf-8-sig", low_memory=False)
    df = df[df["ACTIVITY"].astype(str).str.lower().eq(activity) & df["UNIT"].astype(str).str.upper().eq("QBTU")].copy()
    df["year"] = pd.to_numeric(df["DATE"].astype(str).str[-4:], errors="coerce")
    df["value"] = pd.to_numeric(df["DATAVALUE_UNROUNDED"], errors="coerce")
    # Match on the country name first; FIPS codes only where the name is unknown. Natural Earth
    # lacks FIPS codes for some countries (Norway, Israel) and may differ from EIA's for others.
    by_fips = df["FIPSCODE"].astype(str).str.strip().map(fips_to_iso)
    if name_to_iso:
        by_name = df["GEOGRAPHY"].astype(str).str.strip().str.lower().map(name_to_iso)
        df["iso3"] = by_name.fillna(by_fips)
    else:
        df["iso3"] = by_fips
    df = df.dropna(subset=["iso3", "year", "value"])
    df = df[(df["year"] <= year) & (df["year"] >= year - lookback)]
    df["product"] = df["PRODUCT"].astype(str).map(_key)
    df = df[df["product"].isin([TOTAL_PRODUCT, *MIX_PRODUCTS])]
    if latest:
        totals = df[df["product"] == TOTAL_PRODUCT]
        best = totals[totals["value"] > 0].groupby("iso3")["year"].max().rename("best")
        df = df.merge(best, left_on="iso3", right_index=True)
        df = df[df["year"] == df["best"]]
    return pd.DataFrame(
        {"iso3": df["iso3"], "year": df["year"].astype(int), "product": df["product"], "twh": df["value"] * QBTU_TO_TWH}
    )


def production_for(production: pd.DataFrame | None, consumption: pd.DataFrame) -> pd.DataFrame | None:
    """Production rows for the same country and year as the consumption figures, so the two compare."""
    if production is None or not len(production):
        return None
    years = consumption[["iso3", "year"]].drop_duplicates()
    return production.merge(years, on=["iso3", "year"])


def inventory(p: Path) -> list[str]:
    """Distinct PRODUCT | ACTIVITY | UNIT combinations, for the build metadata."""
    df = pd.read_csv(p, encoding="utf-8-sig", usecols=["PRODUCT", "ACTIVITY", "UNIT"], low_memory=False)
    return sorted(set(df["PRODUCT"].astype(str) + " | " + df["ACTIVITY"].astype(str) + " | " + df["UNIT"].astype(str)))
