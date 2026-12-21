"""Electricity clues and energy profiles from Ember, EIA and the Global Carbon Budget."""

from __future__ import annotations

import pandas as pd

from .config import BuildConfig


def power_blocks(mix: pd.DataFrame, codes: set[str], skipped: dict[str, list[int]] | None = None) -> dict:
    """Generation by source per country. `skipped` lists later years left out as partly reported
    (ember.incomplete_years): they are kept in the block as `skipped_years`, so the site can say so."""
    out = {}
    for iso3, df in mix[mix["iso3"].isin(codes)].groupby("iso3"):
        total = float(df["twh"].sum())
        if total <= 0:
            continue
        out[iso3] = {
            "src": "ember",
            "year": int(df["year"].iloc[0]),
            "flag": df["flag"].iloc[0],
            "unit": "TWh",
            "total": round(total, 3),
            "sources": {
                r.source: {"twh": round(float(r.twh), 3), "share": round(float(r.twh) / total, 4)}
                for r in df.sort_values("twh", ascending=False).itertuples()
                if r.twh > 0
            },
        }
        if skipped and skipped.get(iso3):
            out[iso3]["skipped_years"] = sorted(skipped[iso3])
    return out


SELF_SUFFICIENCY_FUELS = ("petroleum_and_other_liquids", "natural_gas", "coal")


def energy_blocks(
    extras: pd.DataFrame | None,
    primary: pd.DataFrame | None,
    population: dict,
    codes: set[str],
    cfg: BuildConfig,
    production: pd.DataFrame | None = None,
    carbon: pd.DataFrame | None = None,
) -> dict:
    """Energy profile per country: electricity (Ember), primary energy consumption and production (EIA) and fossil
    CO2 emissions (Global Carbon Budget)."""
    out: dict = {}
    if extras is not None and len(extras):
        for iso3, g in extras[extras["iso3"].isin(codes)].groupby("iso3"):
            scal = g[g["metric"] != "capacity_gw"].set_index("metric")
            blk = {"src": "ember", "year": int(g["year"].max())}
            blk["flag"] = None if blk["year"] == cfg.power_year else "other_year"
            for metric in ("total_generation_twh", "demand_twh", "net_imports_twh", "co2_intensity_g_per_kwh"):
                if metric in scal.index:
                    blk[metric] = round(float(scal.loc[metric, "value"]), 3)
            pop = population.get(iso3)
            if "demand_twh" in blk and pop:
                blk["demand_per_capita_mwh"] = round(blk["demand_twh"] * 1e6 / pop, 3)
            cap = g[(g["metric"] == "capacity_gw") & (g["value"] > 0)]
            if len(cap):
                blk["capacity_gw"] = {r.source: round(float(r.value), 3) for r in cap.itertuples()}
            out.setdefault(iso3, {})["electricity"] = blk
    if primary is not None and len(primary):
        for iso3, g in primary[primary["iso3"].isin(codes)].groupby("iso3"):
            year = int(g["year"].iloc[0])
            tot = g[g["product"] == "primary_energy"]["twh"]
            if tot.empty:
                continue
            total = float(tot.iloc[0])
            blk = {
                "src": "eia",
                "year": year,
                "flag": None if year == cfg.year else "other_year",
                "total_twh": round(total, 3),
            }
            pop = population.get(iso3)
            if pop:
                blk["per_capita_mwh"] = round(total * 1e6 / pop, 3)
            mix = g[(g["product"] != "primary_energy") & (g["twh"] > 0)]
            blk["mix_twh"] = {
                r.product: round(float(r.twh), 3) for r in mix.sort_values("twh", ascending=False).itertuples()
            }
            out.setdefault(iso3, {})["primary_energy"] = blk
    if production is not None and len(production) and primary is not None:
        for iso3, g in production[production["iso3"].isin(codes)].groupby("iso3"):
            blk = self_sufficiency_block(primary[primary["iso3"] == iso3], g, cfg)
            if blk:
                out.setdefault(iso3, {})["self_sufficiency"] = blk
    if carbon is not None and len(carbon):
        from .sources import gcb

        world = gcb.world(carbon)
        for iso3, g in carbon[carbon["iso3"].isin(codes)].groupby("iso3"):
            blk = carbon_block(g, world, population.get(iso3), cfg)
            if blk:
                out.setdefault(iso3, {})["co2"] = blk
    return out


def self_sufficiency_block(cons: pd.DataFrame, prod: pd.DataFrame, cfg: BuildConfig) -> dict | None:
    """Production against consumption, in total and for oil, gas and coal, for the consumption year.

    pct is production as a share of consumption: over 100 means the country produces more than it uses (a net
    exporter of that fuel, before stock changes). It is None where the country uses none of the fuel."""
    c = cons.set_index("product")["twh"]
    p = prod.set_index("product")["twh"]
    if "primary_energy" not in c.index or "primary_energy" not in p.index or c["primary_energy"] <= 0:
        return None
    year = int(prod["year"].iloc[0])

    def pair(k: str) -> dict:
        cv, pv = float(c.get(k, 0) or 0), float(p.get(k, 0) or 0)
        return {
            "production_twh": round(max(pv, 0), 3),
            "consumption_twh": round(max(cv, 0), 3),
            "pct": round(pv / cv * 100, 1) if cv > 0 else None,
        }

    tot = pair("primary_energy")
    return {
        "src": "eia",
        "year": year,
        "flag": None if year == cfg.year else "other_year",
        **tot,
        "fuels": {k: pair(k) for k in SELF_SUFFICIENCY_FUELS if (c.get(k, 0) or 0) > 0 or (p.get(k, 0) or 0) > 0},
    }


def carbon_block(g: pd.DataFrame, world: pd.Series, pop: float | None, cfg: BuildConfig) -> dict | None:
    """Fossil CO2 for the reference year (or the latest earlier year within 3): total, per person, share of the
    world, change since the base year and the cumulative total since GCB_CUMULATIVE_FROM."""
    from .config import GCB_BASE_YEAR, GCB_CUMULATIVE_FROM

    g = g.dropna(subset=["total"]).set_index("year").sort_index()
    ok = g[(g.index <= cfg.year) & (g.index >= cfg.year - 3)]
    if ok.empty:
        return None
    year = int(ok.index.max())
    row = g.loc[year]
    total = float(row["total"])
    blk: dict = {"src": "gcb", "year": year, "flag": None if year == cfg.year else "other_year"}
    blk["total_mt"] = round(total, 3)
    if pop:
        blk["per_capita_t"] = round(total * 1e6 / pop, 3)
    w = world.get(year)
    if w is not None and w > 0:
        blk["share_world_pct"] = round(total / w * 100, 3)
    base = g["total"].get(GCB_BASE_YEAR)
    if base is not None and base > 0:
        blk["base_year"] = GCB_BASE_YEAR
        blk["change_since_base_pct"] = round((total / base - 1) * 100, 1)
    span = g.loc[(g.index >= GCB_CUMULATIVE_FROM) & (g.index <= year), "total"]
    if len(span):
        blk["cumulative_from"] = GCB_CUMULATIVE_FROM
        blk["cumulative_mt"] = round(float(span.sum()), 1)
        ws = world[(world.index >= GCB_CUMULATIVE_FROM) & (world.index <= year)].sum()
        if ws > 0:
            blk["cumulative_share_world_pct"] = round(float(span.sum()) / ws * 100, 3)
    fuels = {f: round(float(row[f]), 3) for f in ("coal", "oil", "gas", "cement", "flaring", "other") if f in row.index}
    fuels = {k: v for k, v in fuels.items() if v == v and v > 0}
    if fuels:
        blk["by_fuel_mt"] = fuels
    return blk
