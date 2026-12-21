"""Global Carbon Budget: fossil CO2 emissions by country (Global Carbon Project, 2026v11).

Licence CC BY 4.0. Credit: "Andrew, R. M. and Peters, G. P.: The Global Carbon Project's fossil CO2 emissions
dataset, 2026v11, Zenodo, doi:10.5281/zenodo.23667912". Territorial emissions from fossil fuels and cement, in
million tonnes of CO2 (MtCO2), one row per country and year. The layout of the flat CSV could not be read before
the first build, so columns are found by their header text and the build saves the first rows to
build/reports/probes/gcb.head.csv.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from ..config import GCB_URLS
from ..download import cached_file, find_manual

FUELS = ("coal", "oil", "gas", "cement", "flaring", "other")


def path() -> Path:
    manual = find_manual("gcb", ("*MtCO2_flat*.csv",))
    return manual or cached_file("gcb", "GCB_MtCO2_flat.csv", GCB_URLS)


def _col(columns: list[str], *needles: str) -> str | None:
    low = {c: c.strip().lower() for c in columns}
    for n in needles:
        for c, lc in low.items():
            if lc == n:
                return c
    for n in needles:
        for c, lc in low.items():
            if n in lc:
                return c
    return None


def parse(p: Path) -> pd.DataFrame:
    """Long table: iso3, name, year, total (MtCO2) and one column per fuel that the file has.

    Rows without a three-letter code (the world total, regions, international transport) keep their name and an
    empty iso3; `world` reads the global total from them."""
    df = pd.read_csv(p, encoding="utf-8-sig", low_memory=False)
    cols = list(df.columns)
    iso = _col(cols, "iso 3166-1 alpha-3", "iso3", "alpha-3", "iso")
    name = _col(cols, "country", "name")
    year = _col(cols, "year")
    total = _col(cols, "total")
    if not (iso and year and total):
        raise ValueError(f"GCB layout not recognised; columns: {cols}")
    out = pd.DataFrame(
        {
            "iso3": df[iso].astype(str).str.strip().str.upper(),
            "name": df[name].astype(str).str.strip() if name else "",
            "year": pd.to_numeric(df[year], errors="coerce"),
            "total": pd.to_numeric(df[total], errors="coerce"),
        }
    )
    for f in FUELS:
        c = _col(cols, f)
        if c and c not in (iso, name, year, total):
            out[f] = pd.to_numeric(df[c], errors="coerce")
    out.loc[~out["iso3"].str.fullmatch(r"[A-Z]{3}"), "iso3"] = ""
    return out.dropna(subset=["year"]).assign(year=lambda d: d["year"].astype(int))


def world(df: pd.DataFrame) -> pd.Series:
    """Global total by year (the row named Global or World)."""
    g = df[df["name"].str.lower().isin(["global", "world"])]
    if g.empty:
        g = df[df["iso3"].isin(["WLD", "GLB"])]
    return g.groupby("year")["total"].sum(min_count=1)


def head_rows(p: Path, n: int = 30) -> str:
    return pd.read_csv(p, encoding="utf-8-sig", nrows=n).to_csv(index=False)
