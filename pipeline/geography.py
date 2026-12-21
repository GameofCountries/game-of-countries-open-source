"""Land product selection, resource figures and cross-country ranks for the geography tip."""

from __future__ import annotations

import pandas as pd

from .config import BuildConfig
from .countries import match_iso3


def land_cover_blocks(
    lc: pd.DataFrame,
    product: str,
    year: int,
    m49_to_iso: dict[str, str],
    codes: set[str],
    name_to_iso: dict[str, str] | None = None,
) -> dict:
    """Shares of land area in seven classes, from one FAOSTAT satellite product for every country."""
    from .sources.faostat import CLASSES

    d = lc[(lc["product"] == product) & lc["cls"].notna() & (lc["year"] <= year)]
    d = d.assign(iso3=match_iso3(d, m49_to_iso, name_to_iso, "area")).dropna(subset=["iso3"])
    out = {}
    for iso3, g in d[d["iso3"].isin(codes)].groupby("iso3"):
        y = int(g["year"].max())
        g = g[g["year"] == y]
        by = g.groupby("cls")["area_kha"].sum()
        land = float(by.sum())
        if land <= 0:
            continue
        out[iso3] = {
            "src": "faostat_lc",
            "product": product,
            "year": y,
            "flag": None if y == year else "other_year",
            "unit": "share of land area",
            "land_area_kha": round(land, 1),
            "land_excl_inland_water_kha": round(land - float(by.get("inland_water", 0.0)), 1),
            "classes": {c: round(float(by.get(c, 0.0)) / land, 4) for c in CLASSES},
        }
    return out


def rank_land_products(
    lc: pd.DataFrame,
    year: int,
    m49_to_iso: dict[str, str],
    codes: set[str],
    indicators: dict,
    name_to_iso: dict[str, str] | None = None,
    min_countries: int = 150,
) -> pd.DataFrame:
    """Each FAOSTAT product at its latest year, scored by agreement of tree cover with World Bank forest.

    Mean absolute difference in percentage points between the product's tree cover share and
    AG.LND.FRST.ZS (FAO Forest Resources Assessment). The definitions differ (land cover vs land use),
    so the score ranks products; it is not an error measure.
    """
    forest = {k: v["forest_pct_land"]["value"] for k, v in indicators.items() if "forest_pct_land" in v}
    rows = []
    for product in sorted(lc["product"].unique()):
        d = lc[(lc["product"] == product) & (lc["year"] <= year) & lc["cls"].notna()]
        if d.empty:
            continue
        y = int(d["year"].max())
        blocks = land_cover_blocks(lc, product, y, m49_to_iso, codes, name_to_iso)
        diffs = [abs(100 * b["classes"]["tree_cover"] - forest[k]) for k, b in blocks.items() if k in forest]
        rows.append(
            {
                "product": product,
                "year": y,
                "countries": len(blocks),
                "compared": len(diffs),
                "mad_tree_vs_wb_forest_pp": round(sum(diffs) / len(diffs), 2) if diffs else None,
            }
        )
    out = pd.DataFrame(rows)
    if out.empty:
        return out
    out["eligible"] = out["countries"] >= min_countries
    return out.sort_values(["eligible", "mad_tree_vs_wb_forest_pp"], ascending=[False, True]).reset_index(drop=True)


def geography_blocks(
    land_cover: dict, indicators: dict, pv: pd.DataFrame | None, codes: set[str], cfg: BuildConfig | None = None
) -> dict:
    """Geography per country: land area, population density, freshwater, PV potential; plus value ranges.

    Land area is the World Bank's (AG.LND.TOTL.K2, land excluding inland water); where it is missing, the
    FAOSTAT land cover total minus inland water is used (flag fill_in). Land cover shares are no longer
    output. Each figure carries its rank in the country list (1 = highest)
    and its percentile; `_ranges` holds min, p5, median, mean, p95 and max.
    """
    pv_map = dict(zip(pv["iso3"], pv["value"], strict=True)) if pv is not None and len(pv) else {}
    out: dict = {}
    for iso3 in sorted(codes):
        ind = indicators.get(iso3, {})
        blk: dict = {}
        area = None
        if "land_area_km2" in ind:
            area = {**ind["land_area_km2"], "unit": "km2"}
        elif iso3 in land_cover:
            lc = land_cover[iso3]
            kha = lc["land_excl_inland_water_kha"]
            area = {"value": round(kha * 10, 1), "year": lc["year"], "src": "faostat_lc", "flag": "fill_in"}
            area["unit"] = "km2"
        if area:
            blk["land_area"] = area
            pop = ind.get("population")
            if pop and area["value"] > 0:
                blk["population_density"] = {
                    "value": round(pop["value"] / area["value"], 2),
                    "year": pop["year"],
                    "src": f"{pop.get('src', 'worldbank')}_population/{area['src']}_land_area",
                    # Land area barely changes, so an older land-area year does not flag the density.
                    "flag": pop["flag"] or ("fill_in" if area["flag"] == "fill_in" else None),
                    "unit": "people per km2 of land",
                    "land_area_year": area["year"],
                }
        if "freshwater_m3_per_capita" in ind:
            blk["freshwater"] = {
                **ind["freshwater_m3_per_capita"],
                "unit": "m3 per person per year (renewable internal resources)",
            }
        if iso3 in pv_map:
            blk["pv_potential"] = {
                "src": "esmap_solargis",
                "year": 2020,
                "flag": None,
                "value": round(float(pv_map[iso3]), 3),
                "unit": pv.attrs.get("unit_hint", "see meta.json"),
                "column": pv.attrs.get("column"),
            }
        if blk:
            out[iso3] = blk
    out["_ranges"] = add_ranks(out, ("population_density", "freshwater", "pv_potential"))
    return out


def add_ranks(blocks: dict, keys) -> dict:
    """Set rank (1 = highest), of, percentile on each block's figures in place; return the ranges."""
    ranges = {}
    for key in keys:
        items = [(k, b[key]["value"]) for k, b in blocks.items() if not k.startswith("_") and key in b]
        if not items:
            continue
        s = pd.Series(dict(items))
        rank = s.rank(ascending=False, method="min").astype(int)
        for k, v in items:
            b = blocks[k][key]
            b["rank"] = int(rank[k])
            b["of"] = len(s)
            # Share of countries with a lower value, 0-100.
            b["percentile"] = round(100 * float((s < v).sum()) / len(s), 1)
        ranges[key] = {
            "min": float(s.min()),
            "p5": round(float(s.quantile(0.05)), 3),
            "median": round(float(s.median()), 3),
            "mean": round(float(s.mean()), 3),
            "p95": round(float(s.quantile(0.95)), 3),
            "max": float(s.max()),
            "countries": len(s),
        }
    return ranges
