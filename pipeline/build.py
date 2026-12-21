"""Assemble game data files from parsed sources.

Provenance is recorded per block: a block is one dataset for one country (for
example France's goods exports), and every figure in it shares the block's
source, year and flag. Flags: null (main source, reference year), "other_year"
(latest earlier year), "fill_in" (secondary source), "mostly_estimated" (only if a drop
threshold is configured). Services blocks always carry "estimated_share".
"""

from __future__ import annotations

import pandas as pd

from . import goods as goods_mod
from .config import BuildConfig
from .countries import match_iso3
from .sources.baci import PROXY_NOTE, partner_name
from .sources.ilo import LABELS as EMPLOYMENT_LABELS
from .sources.unctad import MAIN_CATEGORIES


def _r(x: float) -> float:
    return float(round(x))


def goods_blocks(
    flows_hs4: pd.DataFrame,
    codes: set[str],
    cfg: BuildConfig,
    src: str = "baci",
    flows_hs6: pd.DataFrame | None = None,
    partners: pd.DataFrame | None = None,
    top_n: int | None = None,
) -> dict:
    """Goods block per country: colour groups, top HS4 items (each with its main HS6 products), partners.

    `partners` has columns iso3, partner, partner_name, value_usd (destinations for exports,
    origins for imports).
    """
    hs6_by = {} if flows_hs6 is None else {k: v for k, v in flows_hs6.groupby("iso3")}
    partners_by = {} if partners is None else {k: v for k, v in partners.groupby("iso3")}
    out = {}
    for iso3, df in flows_hs4[flows_hs4["iso3"].isin(codes)].groupby("iso3"):
        df = df[df["value_usd"] > 0].sort_values("value_usd", ascending=False)
        total = df["value_usd"].sum()
        if total <= 0:
            continue
        top = df.head(top_n or cfg.top_goods)
        h6 = hs6_by.get(iso3)
        items = []
        for r in top.itertuples():
            item = {"hs4": r.hs4, "group": r.group, "value": _r(r.value_usd)}
            if h6 is not None:
                kids = h6[(h6["hs6"].str[:4] == r.hs4) & (h6["value_usd"] > 0)]
                kids = kids.sort_values("value_usd", ascending=False).head(cfg.top_children)
                item["children"] = [{"hs6": k.hs6, "value": _r(k.value_usd)} for k in kids.itertuples()]
            items.append(item)
        block = {
            "src": src,
            "year": cfg.year,
            "flag": None,
            "unit": "USD",
            "total": _r(total),
            "groups": {
                g: _r(v) for g, v in df.groupby("group")["value_usd"].sum().sort_values(ascending=False).items()
            },
            "top": items,
            "other": _r(total - top["value_usd"].sum()),
        }
        if src == "baci" and iso3 in PROXY_NOTE:
            # Figures of a relabelled BACI code: the app shows a data note with them.
            block["proxy"] = PROXY_NOTE[iso3]
        p = partners_by.get(iso3)
        if p is not None:
            p = p[p["partner"] != iso3].sort_values("value_usd", ascending=False).head(cfg.top_partners)
            block["partners"] = [
                {"iso3": r.partner, "name": r.partner_name, "value": _r(r.value_usd)} for r in p.itertuples()
            ]
        out[iso3] = block
    return out


def partner_tables(bilateral: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(destinations of each exporter, origins of each importer) in the goods_blocks partners layout."""
    dest = bilateral.rename(columns={"exporter": "iso3", "importer": "partner", "importer_name": "partner_name"})[
        ["iso3", "partner", "partner_name", "value_usd"]
    ]
    orig = bilateral.rename(columns={"importer": "iso3", "exporter": "partner", "exporter_name": "partner_name"})[
        ["iso3", "partner", "partner_name", "value_usd"]
    ]
    return dest, orig


def services_blocks(
    services: pd.DataFrame, m49_to_iso: dict[str, str], cfg: BuildConfig, name_to_iso: dict[str, str] | None = None
) -> dict:
    """{'exports': {iso3: block}, 'imports': {...}}. Keeps estimated values unless a cutoff is configured.

    Economies are matched on the M49 code, then on the economy label against names and aliases.
    """
    iso = match_iso3(services, m49_to_iso, name_to_iso, "economy_label")
    s = services.assign(iso3=iso).dropna(subset=["iso3"])
    has_flags = bool(services.attrs.get("flag_columns"))
    result = {"exports": {}, "imports": {}}
    for (iso3, flow), all_years in s.groupby(["iso3", "flow"]):
        # Reference year, else the latest earlier year with category data (flagged other_year).
        usable = all_years[all_years["category"].isin(MAIN_CATEGORIES)].dropna(subset=["value_usd"])
        if usable.empty:
            continue
        year = int(usable["year"].max())
        df = all_years[all_years["year"] == year]
        main = df[df["category"].isin(MAIN_CATEGORIES)].dropna(subset=["value_usd"])
        total_rows = df[df["category"] == "total"].dropna(subset=["value_usd"])
        total = float(total_rows["value_usd"].iloc[0]) if len(total_rows) else float(main["value_usd"].sum())
        if total <= 0:
            continue
        est_share = None
        if has_flags:
            est_share = round(
                float(main.loc[main["estimated"], "value_usd"].sum() / max(main["value_usd"].sum(), 1)), 3
            )
        block = {
            "src": "unctad",
            "year": year,
            "flag": None if year == cfg.year else "other_year",
            "unit": "USD",
            "total": _r(total),
            "categories": {
                r.category: _r(r.value_usd)
                for r in main.sort_values("value_usd", ascending=False).itertuples()
                if r.value_usd > 0
            },
            "covered_by_categories": round(float(main["value_usd"].sum()) / total, 3),
            "estimated_share": est_share,
        }
        unallocated = total - float(main["value_usd"].sum())
        if unallocated > 0.005 * total:
            # Part of the total that the source does not break down by category.
            block["unallocated"] = _r(unallocated)
        if "parent" in df:
            det = df[df["parent"].notna()].dropna(subset=["value_usd"])
            det = det[det["value_usd"] > 0]
            if len(det):
                block["details"] = {
                    parent: {
                        r.category_code: _r(r.value_usd)
                        for r in g.sort_values("value_usd", ascending=False).itertuples()
                    }
                    for parent, g in det.groupby("parent")
                }
        threshold = cfg.services_estimate_threshold
        if threshold is not None and est_share is not None and est_share > threshold:
            block = {
                "src": "unctad",
                "year": year,
                "flag": "mostly_estimated",
                "omitted": True,
                "estimated_share": est_share,
                "total": _r(total),
                "reason": f"{est_share:.0%} of the value is estimated (threshold {threshold:.0%})",
            }
        result[flow][iso3] = block
    return result


def indicator_blocks(values: pd.DataFrame, codes: set[str]) -> dict:
    out: dict[str, dict] = {}
    for r in values[values["iso3"].isin(codes)].itertuples():
        out.setdefault(r.iso3, {})[r.field] = {
            "value": float(r.value),
            "year": int(r.year),
            "src": "worldbank",
            "flag": r.flag,
        }
    return out


def labels_payload(
    hs4: pd.DataFrame,
    groups: pd.DataFrame,
    hs6: dict[str, str] | None = None,
    services_details: dict | None = None,
    hs2: dict[str, str] | None = None,
) -> dict:
    services_labels = {
        "manufacturing_services": "Processing goods for others",
        "maintenance_repair": "Maintenance and repair",
        "transport": "Transport",
        "travel": "Travel and tourism",
        "construction": "Construction",
        "insurance_pension": "Insurance and pensions",
        "financial": "Financial services",
        "ip_charges": "Royalties and licence fees",
        "telecom_computer_info": "Telecoms, computer and IT services",
        "other_business": "Other business services",
        "personal_cultural": "Personal, cultural and recreational",
        "government": "Government services",
    }
    return {
        "goods_groups": goods_mod.group_labels(groups),
        "hs2": hs2 or {},
        "hs4": {r.hs4: r.label for r in hs4.itertuples()},
        # Official HS text where it differs from the plain-language label above.
        "hs4_official": {r.hs4: r.official_label for r in hs4.itertuples() if r.official_label != r.label},
        "hs6": hs6 or {},
        "services": services_labels,
        "employment": EMPLOYMENT_LABELS,
        "services_details": services_details or {},
        "power_sources": {
            "coal": "Coal",
            "gas": "Gas",
            "other_fossil": "Other fossil",
            "nuclear": "Nuclear",
            "hydro": "Hydro",
            "wind": "Wind",
            "solar": "Solar",
            "bioenergy": "Bioenergy",
            "other_renewables": "Other renewables",
        },
    }


GAMES = ("exports", "power")


def answer_games(value: str) -> set[str]:
    """The games a country can be the answer in, from the entity list's `answer` column: 'yes' (every game),
    'no' (none: guessable only), or game names separated by '|', such as 'power'."""
    v = (value or "").strip().lower()
    if v == "yes":
        return set(GAMES)
    if v in ("", "no"):
        return set()
    games = {g.strip() for g in v.split("|")}
    unknown = games - set(GAMES)
    if unknown:
        raise ValueError(f"unknown game in entities.csv answer column: {sorted(unknown)}")
    return games


def answer_pools(country_list: list[dict], entities, exports_goods: dict, power: dict) -> None:
    """Set each country's answer pool per game in place: pools = {game: 'daily' | None}.

    'daily' means the country can be the answer in that game, in the daily and in free play: it is allowed
    there and has the required data. None means guessable only. This sets eligibility, never order.
    """
    allowed = {code: answer_games(v) for code, v in zip(entities["iso3"], entities["answer"], strict=False)}
    has_data = {"exports": exports_goods, "power": power}
    for c in country_list:
        c["pools"] = {
            game: "daily" if game in allowed.get(c["iso3"], set()) and has_data[game].get(c["iso3"]) else None
            for game in GAMES
        }


def all_partners(dest: pd.DataFrame, orig: pd.DataFrame, codes: set[str]) -> dict:
    """Every goods trading partner per country, largest first: {iso3: {exports: [[partner, usd]], imports: ...}}.

    Partner codes are BACI's ISO alpha-3 codes; names of partners outside the country list
    (for example territories) are under "_names".
    """
    out: dict = {"_names": {}}
    for key, df in (("exports", dest), ("imports", orig)):
        df = df[df["iso3"].isin(codes) & (df["value_usd"] > 0) & (df["partner"] != df["iso3"])]
        for iso3, g in df.groupby("iso3"):
            g = g.sort_values("value_usd", ascending=False)
            out.setdefault(iso3, {})[key] = [[p, _r(v)] for p, v in zip(g["partner"], g["value_usd"], strict=True)]
        names = df.drop_duplicates("partner")
        for p, n in zip(names["partner"], names["partner_name"], strict=True):
            if p not in codes:
                out["_names"][p] = partner_name(p, n)
    return out


def services_totals(services: dict) -> dict:
    """The services total per country and flow, without categories (the full detail is in services.json)."""
    keep = ("src", "year", "flag", "unit", "total", "estimated_share", "omitted")
    return {
        flow: {c: {k: b[k] for k in keep if k in b} for c, b in blocks.items()} for flow, blocks in services.items()
    }


def gdp_sector_blocks(
    snaama: pd.DataFrame,
    m49_to_iso: dict[str, str],
    codes: set[str],
    cfg: BuildConfig,
    name_to_iso: dict[str, str] | None = None,
    lookback: int = 3,
) -> dict:
    """Value added by activity: seven display groups, the three sectors, totals. USD, current prices."""
    from .sources.snaama import DISPLAY_GROUPS, SECTOR_OF, display_groups

    df = snaama.assign(iso3=match_iso3(snaama, m49_to_iso, name_to_iso, "country")).dropna(subset=["iso3"])
    df = df[df["iso3"].isin(codes) & (df["year"] <= cfg.year) & (df["year"] > cfg.year - lookback - 1)]
    out = {}
    for iso3, g in df.groupby("iso3"):
        for year in sorted(g["year"].unique(), reverse=True):
            sub = g[g["year"] == year]
            wide = dict(zip(sub["key"], sub["value_usd"].astype(float), strict=True))
            groups = display_groups(wide)
            if groups is not None:
                break
        else:
            continue
        notes = []
        if groups["mining_utilities"] < 0:
            # Rounding in the source can make (C-E) - D slightly negative for countries with little mining.
            notes.append(f"mining_utilities derived as {groups['mining_utilities']:.0f}; set to 0")
            groups["mining_utilities"] = 0.0
        parts = sum(groups.values())
        tva = float(wide.get("total_value_added") or parts)
        if parts <= 0:
            continue
        sectors: dict[str, float] = {}
        for k, v in groups.items():
            sectors[SECTOR_OF[k]] = sectors.get(SECTOR_OF[k], 0.0) + v
        blk = {
            "src": "unsd_snaama",
            "year": int(year),
            "flag": None if year == cfg.year else "other_year",
            "unit": "USD",
            "total_value_added": _r(tva),
            "gdp": _r(wide["gdp"]) if wide.get("gdp") else None,
            "groups": {k: _r(groups[k]) for k in DISPLAY_GROUPS},
            "shares": {k: round(groups[k] / parts, 4) for k in DISPLAY_GROUPS},
            "sectors": {k: _r(v) for k, v in sectors.items()},
            "sector_shares": {k: round(v / parts, 4) for k, v in sectors.items()},
            "groups_vs_total": round(parts / tva, 4) if tva else None,
        }
        if notes:
            blk["notes"] = notes
        out[iso3] = blk
    return out


def partner_balances(dest: pd.DataFrame, orig: pd.DataFrame, codes: set[str]) -> dict[str, dict[str, float]]:
    """Goods balance with each partner (exports to it minus imports from it), USD, from BACI."""
    e = dest[dest["partner"] != dest["iso3"]].groupby(["iso3", "partner"])["value_usd"].sum()
    i = orig[orig["partner"] != orig["iso3"]].groupby(["iso3", "partner"])["value_usd"].sum()
    bal = e.sub(i, fill_value=0.0)
    out: dict[str, dict[str, float]] = {}
    for (iso3, partner), v in bal.items():
        if iso3 in codes:
            out.setdefault(iso3, {})[partner] = _r(v)
    return out


def trade_balance_blocks(exports_goods: dict, imports_goods: dict, indicators: dict, codes: set[str], cfg) -> dict:
    """Goods balance from BACI (with share of GDP) and the goods-and-services balance from the World Bank."""
    out: dict = {}
    for iso3 in sorted(codes):
        ex, im = exports_goods.get(iso3), imports_goods.get(iso3)
        ind = indicators.get(iso3, {})
        gdp = ind.get("gdp_usd", {}).get("value")
        blk: dict = {}
        if ex and im:
            bal = ex["total"] - im["total"]
            blk["goods"] = {
                "src": "baci",
                "year": cfg.year,
                "flag": None,
                "unit": "USD",
                "exports": ex["total"],
                "imports": im["total"],
                "balance": _r(bal),
                "balance_pct_gdp": round(100 * bal / gdp, 2) if gdp else None,
                "gdp_year": ind.get("gdp_usd", {}).get("year"),
            }
        pct, usd = ind.get("gs_balance_pct_gdp"), ind.get("gs_balance_usd")
        if pct or usd:
            ref = pct or usd
            blk["goods_and_services"] = {
                "src": "worldbank",
                "year": ref["year"],
                "flag": ref["flag"],
                "unit": "USD",
                "balance": _r(usd["value"]) if usd else None,
                "balance_pct_gdp": round(pct["value"], 2) if pct else None,
                "indicators": "NE.RSB.GNFS.CD, NE.RSB.GNFS.ZS",
            }
        if blk:
            out[iso3] = blk
    return out


def pyramid_blocks(pyr: pd.DataFrame, src: str, cfg: BuildConfig, codes: set[str]) -> dict:
    """Population by five-year band and sex: parallel lists, youngest band first."""
    out = {}
    for iso3, g in pyr[pyr["iso3"].isin(codes)].groupby("iso3"):
        g = g.sort_values("start")
        year = int(g["year"].iloc[0]) if "year" in g and g["year"].notna().all() else cfg.year
        male = [_r(v) for v in g["male"]]
        female = [_r(v) for v in g["female"]]
        out[iso3] = {
            "src": src,
            "year": year,
            "flag": None if year == cfg.year else "other_year",
            "unit": "persons",
            "bands": g["band"].tolist(),
            "male": male,
            "female": female,
            "total": _r(sum(male) + sum(female)),
        }
    return out


def employment_blocks(emp: pd.DataFrame, codes: set[str], cfg: BuildConfig) -> dict:
    """Employment in 14 activity groups (ILO modelled estimates): persons, shares, three sectors."""
    from .sources.ilo import ORDER, SECTOR_OF

    out = {}
    for iso3, g in emp[emp["iso3"].isin(codes)].groupby("iso3"):
        by = g.groupby("group")["persons"].sum()
        if set(by.index) != set(ORDER):
            continue
        total = float(by.sum())
        if total <= 0:
            continue
        sectors: dict[str, float] = {}
        for k in ORDER:
            sectors[SECTOR_OF[k]] = sectors.get(SECTOR_OF[k], 0.0) + float(by[k])
        year = int(g["year"].iloc[0])
        out[iso3] = {
            "src": "ilo_modelled",
            "year": year,
            "flag": None if year == cfg.year else "other_year",
            "modelled": True,
            "unit": "persons",
            "total": _r(total),
            "groups": {k: _r(by[k]) for k in ORDER},
            "shares": {k: round(float(by[k]) / total, 4) for k in ORDER},
            "sectors": {k: _r(v) for k, v in sectors.items()},
            "sector_shares": {k: round(v / total, 4) for k, v in sectors.items()},
        }
    return out


def fingerprint_blocks(indicators: dict, services_exports: dict, codes: set[str]) -> dict:
    """What the economy lives on, as shares of GDP: resource rents, remittances, travel (tourism) exports.

    Tourism uses UNCTADstat travel exports (BPM6 travel credits) over GDP (DGBAS for Taiwan), because the World
    Bank tourism receipts series ends in 2020 for most countries.
    """
    out = {}
    for iso3 in sorted(codes):
        ind = indicators.get(iso3, {})
        blk = {}
        for key, field in (
            ("resource_rents_pct_gdp", "resource_rents_pct_gdp"),
            ("remittances_pct_gdp", "remittances_pct_gdp"),
        ):
            if field in ind:
                v = ind[field]
                blk[key] = {"value": round(v["value"], 2), "year": v["year"], "src": "worldbank", "flag": v["flag"]}
        svc, gdp = services_exports.get(iso3), ind.get("gdp_usd")
        travel = (svc or {}).get("categories", {}).get("travel")
        if travel and gdp and gdp["value"] > 0:
            blk["tourism_pct_gdp"] = {
                "value": round(100 * travel / gdp["value"], 2),
                "usd": travel,
                "year": svc["year"],
                "src": f"unctad_travel_exports/{gdp['src']}_gdp",
                "flag": svc["flag"],
                "gdp_year": gdp["year"],
            }
        if blk:
            out[iso3] = blk
    return out
