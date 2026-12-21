"""Ember Yearly Electricity Data: generation by source. Licence CC BY 4.0.

Two published layouts are handled, because the file changed during 2026:
  * long: one row per area, year, category, subcategory, variable, unit, value
    (columns as used in Our World in Data's April 2026 snapshot);
  * by-source: one row per area, year and electricity source, metrics as columns
    such as "Generation (TWh)" (as described on Ember's data page in December 2026).
"""

from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

from ..config import EMBER_URLS
from ..download import cached_file, find_manual

# Individual (non-aggregate) generation sources in Ember's data, mapped to stable keys.
SOURCES = {
    "bioenergy": "bioenergy",
    "coal": "coal",
    "gas": "gas",
    "hydro": "hydro",
    "nuclear": "nuclear",
    "other fossil": "other_fossil",
    "other renewables": "other_renewables",
    "solar": "solar",
    "wind": "wind",
}


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(s).strip().lower()).strip("_")


def path() -> Path:
    manual = find_manual("ember", ("*.csv",))
    return manual or cached_file("ember", "ember_yearly.csv", EMBER_URLS)


def parse(p: Path) -> pd.DataFrame:
    df = pd.read_csv(p, low_memory=False)
    df.columns = [_norm(c) for c in df.columns]
    iso_col = next((c for c in df.columns if "iso" in c and "3" in c), None) or (
        "country_code" if "country_code" in df.columns else None
    )
    if iso_col is None:
        raise KeyError(f"No ISO-3 column in Ember file: {list(df.columns)}")
    year_col = "year" if "year" in df.columns else "date"
    df["year_"] = pd.to_numeric(df[year_col].astype(str).str[:4], errors="coerce")
    df["iso3"] = df[iso_col].astype(str).str.strip().str.upper()
    df = df[df["iso3"].str.fullmatch(r"[A-Z]{3}")]

    if {"category", "variable", "value"}.issubset(df.columns):
        sel = df[df["category"].str.lower().eq("electricity generation")]
        if "subcategory" in sel.columns:
            sel = sel[sel["subcategory"].str.lower().eq("fuel")]
        if "unit" in sel.columns:
            sel = sel[sel["unit"].str.lower().eq("twh")]
        src = sel["variable"].str.strip().str.lower()
        val = pd.to_numeric(sel["value"], errors="coerce")
    else:
        src_col = next(c for c in df.columns if "source" in c and "aggregat" not in c)
        gen_col = next(c for c in df.columns if c.startswith("generation") and "twh" in c)
        sel = df
        if (agg := next((c for c in df.columns if "aggregat" in c), None)) is not None:
            sel = sel[~sel[agg].astype(str).str.lower().isin(["true", "1", "yes"])]
        src = sel[src_col].str.strip().str.lower()
        val = pd.to_numeric(sel[gen_col], errors="coerce")

    out = pd.DataFrame({"iso3": sel["iso3"], "year": sel["year_"], "source": src.map(SOURCES), "twh": val})
    out = out.dropna(subset=["source", "year"])
    out["year"] = out["year"].astype(int)
    return out.groupby(["iso3", "year", "source"], as_index=False)["twh"].sum(min_count=1)


def mix_for_year(gen: pd.DataFrame, year: int) -> pd.DataFrame:
    """Generation by source for the given year, else the latest earlier year (flagged)."""
    gen = gen[gen["year"] <= year].dropna(subset=["twh"])
    totals = gen.groupby(["iso3", "year"])["twh"].sum()
    totals = totals[totals > 0].reset_index()
    best = totals.sort_values("year").groupby("iso3").last()["year"]
    merged = gen.merge(best.rename("best_year"), left_on="iso3", right_index=True)
    merged = merged[merged["year"] == merged["best_year"]].drop(columns="best_year")
    merged["flag"] = pd.Series(
        ["other_year" if y != year else None for y in merged["year"]], index=merged.index, dtype=object
    )
    return merged


def incomplete_years(
    gen: pd.DataFrame, last_year: int, window: int = 5, drop: float = 0.5, share: float = 0.2
) -> dict[str, list[int]]:
    """Latest years, per country, that look only partly reported: {iso3: [years, newest first]}.

    A year counts as partly reported when, against some year with data in the `window` years before it,
    total generation is less than `drop` times that year's and a source that gave `share` or more of that
    year's generation is absent or zero. Both must hold: a real fall keeps its main sources (Lebanon after
    2020), and a real closure does not halve generation overnight. Only the run of such years at the end of a
    country's series is returned, since only the latest year is shown. Found in the December 2026 file:
    Lesotho, whose 2024 rows hold solar only, where hydro gave 99.8% of 0.43 TWh in 2020.
    """
    gen = gen[(gen["year"] <= last_year) & (gen["twh"] > 0)]
    out: dict[str, list[int]] = {}
    for iso3, g in gen.groupby("iso3"):
        by = g.pivot_table(index="year", columns="source", values="twh", aggfunc="sum").fillna(0.0)
        totals = by.sum(axis=1)
        years = sorted(int(y) for y in totals.index)

        def partial(y: int, by=by, totals=totals, years=years) -> bool:
            for p in (p for p in years if y - window <= p < y):
                main = by.columns[by.loc[p] >= share * totals[p]]
                if totals[y] < drop * totals[p] and (by.loc[y, main] <= 0).any():
                    return True
            return False

        skipped = []
        while years and partial(years[-1]):
            skipped.append(years.pop())
        if skipped:
            out[str(iso3)] = skipped
    return out


def drop_years(df: pd.DataFrame, skipped: dict[str, list[int]]) -> pd.DataFrame:
    """`df` (columns iso3, year) without the country-years in `skipped` (see incomplete_years)."""
    if not skipped or df is None or not len(df):
        return df
    pairs = {(c, y) for c, ys in skipped.items() for y in ys}
    keep = [(c, y) not in pairs for c, y in zip(df["iso3"], df["year"], strict=True)]
    return df[keep]


def load(year: int) -> pd.DataFrame:
    return mix_for_year(parse(path()), year)


HISTORY_YEARS = (2000, 2005, 2010, 2015, 2020)


def history(gen: pd.DataFrame, codes: set[str], last_year: int, years: tuple[int, ...] = HISTORY_YEARS) -> dict:
    """Power mix in selected earlier years plus the latest year up to `last_year`, for the energy profile.

    {iso3: {"src", "unit", "years": [[year, total_twh, {source: share}], ...]}}, oldest first. A year is
    left out when the country has no generation reported for it.
    """
    gen = gen[gen["iso3"].isin(codes) & (gen["year"] <= last_year)].dropna(subset=["twh"])
    out: dict = {}
    for iso3, g in gen.groupby("iso3"):
        totals = g.groupby("year")["twh"].sum()
        totals = totals[totals > 0]
        if totals.empty:
            continue
        latest = int(totals.index.max())
        rows = []
        for y in sorted({*[y for y in years if y < latest], latest}):
            if y not in totals.index:
                continue
            tot = float(totals.loc[y])
            gy = g[(g["year"] == y) & (g["twh"] > 0)].sort_values("twh", ascending=False)
            rows.append([y, round(tot, 3), {r.source: round(float(r.twh) / tot, 4) for r in gy.itertuples()}])
        if rows:
            out[iso3] = {"src": "ember", "unit": "TWh", "years": rows}
    return out


def parse_extras(p: Path) -> pd.DataFrame:
    """Per country and year: total generation, demand, net imports (TWh), CO2 intensity (gCO2e/kWh),
    and capacity by source (GW). Columns: iso3, year, metric, source, value."""
    df = pd.read_csv(p, low_memory=False)
    df.columns = [_norm(c) for c in df.columns]
    iso_col = next(c for c in df.columns if "iso" in c and "3" in c)
    year_col = "year" if "year" in df.columns else "date"
    df["iso3"] = df[iso_col].astype(str).str.strip().str.upper()
    df["year_"] = pd.to_numeric(df[year_col].astype(str).str[:4], errors="coerce")
    df = df[df["iso3"].str.fullmatch(r"[A-Z]{3}") & df["year_"].notna()]
    rows = []

    def add(sel, metric, values, source=None):
        rows.append(
            pd.DataFrame(
                {
                    "iso3": sel["iso3"],
                    "year": sel["year_"].astype(int),
                    "metric": metric,
                    "source": source if source is not None else None,
                    "value": pd.to_numeric(values, errors="coerce"),
                }
            )
        )

    if {"category", "variable", "value"}.issubset(df.columns):  # long layout
        var = df["variable"].astype(str).str.lower()
        cat = df["category"].astype(str).str.lower()
        unit = df["unit"].astype(str).str.lower() if "unit" in df else ""
        for metric, mask in {
            "total_generation_twh": cat.eq("electricity generation") & var.eq("total generation") & unit.eq("twh"),
            "demand_twh": cat.eq("electricity demand") & var.eq("demand") & unit.eq("twh"),
            "net_imports_twh": cat.eq("electricity imports") & var.eq("net imports") & unit.eq("twh"),
            "co2_intensity_g_per_kwh": var.eq("co2 intensity"),
        }.items():
            add(df[mask], metric, df.loc[mask, "value"])
        cap = cat.eq("capacity") & var.map(SOURCES).notna()
        add(df[cap], "capacity_gw", df.loc[cap, "value"], df.loc[cap, "variable"].str.lower().map(SOURCES))
    else:  # by-source layout
        src = df[next(c for c in df.columns if "source" in c and "aggregat" not in c)].astype(str).str.lower()
        gen = next(c for c in df.columns if c.startswith("generation") and c.endswith("twh"))
        inten = next((c for c in df.columns if "intensity" in c), None)
        cap_col = next((c for c in df.columns if c.startswith("capacity")), None)
        total = src.eq("total generation")
        add(df[total], "total_generation_twh", df.loc[total, gen])
        if inten:
            add(df[total], "co2_intensity_g_per_kwh", df.loc[total, inten])
        for metric, label in (("demand_twh", "demand"), ("net_imports_twh", "net imports")):
            m = src.eq(label)
            add(df[m], metric, df.loc[m, gen])
        if cap_col:
            m = src.map(SOURCES).notna()
            add(df[m], "capacity_gw", df.loc[m, cap_col], src[m].map(SOURCES))
    out = pd.concat(rows, ignore_index=True) if rows else pd.DataFrame()
    return out.dropna(subset=["value"])


def extras_for_year(extras: pd.DataFrame, year: int) -> pd.DataFrame:
    """Latest year at or before `year` per country and metric, with that year kept."""
    e = extras[extras["year"] <= year]
    key = ["iso3", "metric"]
    best = e.groupby(key)["year"].max().rename("best").reset_index()
    e = e.merge(best, on=key)
    return e[e["year"] == e["best"]].drop(columns="best")
