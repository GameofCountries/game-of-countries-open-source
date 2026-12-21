"""Coverage and distinctiveness reports for comparing clues across countries."""

from __future__ import annotations

import numpy as np
import pandas as pd

from .config import FINGERPRINT_FIELDS, PROFILE_LOOKBACK

DATASETS = [
    ("pin", "Pin-point"),
    ("goods_exports", "Goods exports"),
    ("goods_imports", "Goods imports"),
    ("services_exports", "Services exports"),
    ("services_imports", "Services imports"),
    ("power_mix", "Power mix"),
    ("gdp_by_sector", "GDP by sector"),
    ("goods_balance", "Goods balance"),
    ("gs_balance", "Goods and services balance"),
    ("population_density", "Population density"),
    ("freshwater", "Freshwater per person"),
    ("pv_potential", "PV potential"),
    ("pyramid", "Population pyramid"),
    ("employment", "Employment by sector"),
    ("gdp_usd", "GDP"),
    ("population", "Population"),
    ("gdp_per_capita_usd", "GDP per capita"),
]
THRESHOLDS = (0.05, 0.10, 0.15, 0.20)


def _status(block: dict | None) -> str:
    if not block:
        return "missing"
    flag = block.get("flag")
    if block.get("omitted") or (block.get("estimated_share") or 0) > 0.5:
        return "estimated"
    return {None: "present", "fill_in": "fill-in", "capital_fallback": "fill-in"}.get(flag, flag)


def coverage_table(countries: list[dict], files: dict) -> pd.DataFrame:
    rows = []
    for c in countries:
        code = c["iso3"]
        ind = files["indicators"].get(code, {})
        row = {"iso3": code, "name": c["name"], "un_status": c["un_status"]}
        for game, pool in (c.get("pools") or {}).items():
            row[f"pool_{game}"] = pool
        row["pin"] = _status(c["pin"])
        row["goods_exports"] = _status(files["exports_goods"].get(code))
        row["goods_imports"] = _status(files["imports_goods"].get(code))
        row["services_exports"] = _status(files["services"]["exports"].get(code))
        row["services_imports"] = _status(files["services"]["imports"].get(code))
        row["power_mix"] = _status(files["power"].get(code))
        eco = files.get("trade_balance", {}).get(code, {})
        geo = files.get("geography", {}).get(code, {})
        row["gdp_by_sector"] = _status(files.get("gdp_sector", {}).get(code))
        row["goods_balance"] = _status(eco.get("goods"))
        row["gs_balance"] = _status(eco.get("goods_and_services"))
        row["population_density"] = _status(geo.get("population_density"))
        row["freshwater"] = _status(geo.get("freshwater"))
        row["pv_potential"] = _status(geo.get("pv_potential"))
        row["pyramid"] = _status(files.get("pyramid", {}).get(code))
        row["employment"] = _status(files.get("employment", {}).get(code))
        tour = files.get("fingerprint", {}).get(code, {}).get("tourism_pct_gdp")
        row["fp_tourism_pct_gdp_unctad"] = tour["year"] if tour else None
        for f in FINGERPRINT_FIELDS:
            blk = ind.get(f)
            row[f"fp_{f}"] = blk["year"] if blk else None
        for key in ("gdp_usd", "population", "gdp_per_capita_usd"):
            row[key] = _status(ind.get(key))
        g = files["exports_goods"].get(code)
        row["goods_exports_usd"] = g["total"] if g else None
        row["population_value"] = ind.get("population", {}).get("value")
        s = files["services"]["exports"].get(code) or {}
        row["services_estimated_share"] = s.get("estimated_share")
        row["services_exports_usd"] = s.get("total")
        rows.append(row)
    return pd.DataFrame(rows)


def coverage_markdown(cov: pd.DataFrame, cfg, unavailable: dict[str, str]) -> str:
    lines = [
        f"# Coverage report, reference year {cfg.year}",
        "",
        f"{len(cov)} entities in the list. Status per dataset: present (main source, reference year), "
        "fill-in (secondary source), other_year (latest earlier year), estimated (more than half the "
        "value estimated; shown with its estimated share), missing.",
        "",
    ]
    if unavailable:
        lines += ["## Sources not loaded in this run", ""]
        lines += [f"- **{k}**: {v.splitlines()[0]}" for k, v in unavailable.items()]
        lines += [""]
    lines += [
        "## Summary",
        "",
        "| Dataset | present | fill-in | other_year | estimated | missing |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for key, label in DATASETS:
        vc = cov[key].value_counts()
        lines.append(
            f"| {label} | {vc.get('present', 0)} | {vc.get('fill-in', 0)} | {vc.get('other_year', 0)} | "
            f"{vc.get('estimated', 0)} | {vc.get('missing', 0)} |"
        )
    lines += ["", "## Gaps by dataset", ""]
    for key, label in DATASETS:
        gaps = cov[cov[key] != "present"]
        if len(gaps) == len(cov):
            lines.append(f"- **{label}**: no data loaded")
        elif len(gaps):
            items = ", ".join(f"{r.name} ({r.iso3}: {getattr(r, key)})" for r in gaps.itertuples())
            lines.append(f"- **{label}** ({len(gaps)}): {items}")
    pool_cols = [c for c in cov.columns if c.startswith("pool_")]
    if pool_cols:
        lines += ["", "## Answer pools", ""]
        for col in pool_cols:
            vc = cov[col].value_counts(dropna=False)
            lines.append(
                f"- {col.removeprefix('pool_').capitalize()}: eligible Free play answers "
                f"{vc.get('daily', 0)}, guessable but never the answer {int(cov[col].isna().sum())}."
            )
    lines += ["", "## Fingerprint figures (World Bank): coverage and latest year", ""]
    lines += fingerprint_lines(cov, cfg)
    lines += ["", "## Countries by size (size does not determine eligibility)", ""]
    lines += tier_lines(cov)
    est = cov["services_estimated_share"].dropna()
    lines += ["", "## Estimated share of services exports", ""]
    if est.empty:
        lines.append(
            "The services file loaded in this run carries no estimate flags, so the estimated share is unknown."
        )
    else:
        for t in (0.1, 0.25, 0.5, 0.75):
            lines.append(f"- Countries with more than {t:.0%} of services exports estimated: {(est > t).sum()}")
        flagged = cov[cov["services_estimated_share"].fillna(0) > 0].sort_values(
            "services_estimated_share", ascending=False
        )
        if len(flagged):
            lines += ["", "| Country | Estimated share | Services exports |", "| --- | --- | --- |"]
            lines += [
                f"| {r.name} | {r.services_estimated_share:.0%} | "
                + (f"USD {r.services_exports_usd / 1e9:,.1f} bn |" if pd.notna(r.services_exports_usd) else "- |")
                for r in flagged.itertuples()
            ]
    lines.append("")
    lines.append("Full table: `build/reports/coverage.csv`.")
    return "\n".join(lines) + "\n"


def fingerprint_lines(cov: pd.DataFrame, cfg) -> list[str]:
    out = [
        f"Countries with a value within {PROFILE_LOOKBACK} years of {cfg.year}, and how old the values are. "
        "A figure is a candidate for dropping when it covers few countries or its values are old.",
        "",
        "| Figure | Countries | Most common year | Share at most 2 years old | Oldest year |",
        "| --- | --- | --- | --- | --- |",
    ]
    for f in [*FINGERPRINT_FIELDS, "tourism_pct_gdp_unctad"]:
        col = cov.get(f"fp_{f}")
        if col is None:
            continue
        yrs = col.dropna().astype(int)
        if yrs.empty:
            out.append(f"| `{f}` | 0 | - | - | - |")
            continue
        recent = (yrs >= cfg.year - 2).mean()
        out.append(f"| `{f}` | {len(yrs)} | {yrs.mode().iloc[0]} | {recent:.0%} | {yrs.min()} |")
    return out


def tier_lines(cov: pd.DataFrame) -> list[str]:
    out = []
    g = cov["goods_exports_usd"].dropna()
    p = cov["population_value"].dropna()
    if len(g):
        out.append("Countries at or above a goods-export threshold:")
        out.append("")
        out.append("| Goods exports at least | Countries |")
        out.append("| --- | --- |")
        for t in (1e9, 5e9, 10e9, 25e9, 50e9):
            out.append(f"| USD {t / 1e9:g} bn | {(g >= t).sum()} |")
        out.append("")
    if len(p):
        out.append("| Population at least | Countries |")
        out.append("| --- | --- |")
        for t in (1e5, 1e6, 5e6, 10e6):
            out.append(f"| {t:,.0f} | {(p >= t).sum()} |")
    if not out:
        out.append("No goods or population data loaded in this run.")
    return out


# --- distinctiveness -------------------------------------------------------------------------


def share_matrix(blocks: dict, extract) -> pd.DataFrame:
    """Rows = countries, columns = components, values = shares summing to 1."""
    rows = {}
    for code, b in blocks.items():
        if not b or b.get("omitted"):
            continue
        vec = extract(b)
        total = sum(vec.values())
        if total > 0:
            rows[code] = {k: v / total for k, v in vec.items()}
    return pd.DataFrame.from_dict(rows, orient="index").fillna(0.0)


def nearest_neighbours(m: pd.DataFrame) -> pd.DataFrame:
    """Total variation distance (half the L1 distance) to each country's closest other country."""
    if len(m) < 2:
        return pd.DataFrame(columns=["iso3", "nearest", "tvd"])
    x = m.to_numpy()
    d = 0.5 * np.abs(x[:, None, :] - x[None, :, :]).sum(axis=2)
    np.fill_diagonal(d, np.inf)
    j = d.argmin(axis=1)
    return pd.DataFrame({"iso3": m.index, "nearest": m.index[j], "tvd": d[np.arange(len(m)), j]})


def _goods_hs4(b):
    vec = {t["hs4"]: t["value"] for t in b["top"]}
    vec["_other"] = b["other"]
    return vec


def _pyramid_vec(b):
    vec = {f"m{band}": v for band, v in zip(b["bands"], b["male"], strict=True)}
    vec.update({f"f{band}": v for band, v in zip(b["bands"], b["female"], strict=True)})
    return vec


def distinctiveness(files: dict, names: dict[str, str]) -> tuple[str, pd.DataFrame]:
    clues = [
        ("Exports: goods, top HS4 items", files["exports_goods"], _goods_hs4),
        ("Exports: goods, colour groups", files["exports_goods"], lambda b: b["groups"]),
        ("Exports: services categories", files["services"]["exports"], lambda b: b["categories"]),
        ("Imports: goods, top HS4 items", files["imports_goods"], _goods_hs4),
        ("Imports: goods, colour groups", files["imports_goods"], lambda b: b["groups"]),
        ("Power mix", files["power"], lambda b: {k: v["twh"] for k, v in b["sources"].items()}),
        ("GDP by sector, seven groups", files.get("gdp_sector", {}), lambda b: b["groups"]),
        ("GDP by sector, three sectors", files.get("gdp_sector", {}), lambda b: b["sectors"]),
        ("Population pyramid, band x sex", files.get("pyramid", {}), _pyramid_vec),
        ("Employment, 14 groups", files.get("employment", {}), lambda b: b["groups"]),
    ]
    lines = [
        "# Distinctiveness report",
        "",
        "For each clue, every country's shares are compared with every other country's. The distance is "
        "the total variation distance (TVD): the share of the clue that would have to move to turn one "
        "country's picture into the other's. 0 means identical, 1 means no overlap. A country whose "
        "nearest neighbour is under 0.10 has a near-twin; the cut-offs are judgement, not a standard.",
        "",
        "The top-HS4 clue compares the items a round shows (top items plus 'other'), so it measures the "
        "clue as displayed.",
        "",
        "| Clue | Countries | " + " | ".join(f"near-twin < {t:.2f}" for t in THRESHOLDS) + " | median NN TVD |",
        "| --- | --- | " + " | ".join("---" for _ in THRESHOLDS) + " | --- |",
    ]
    detail = []
    all_nn = []
    for label, blocks, fn in clues:
        nn = nearest_neighbours(share_matrix(blocks, fn))
        if nn.empty:
            lines.append(f"| {label} | 0 | " + " | ".join("-" for _ in THRESHOLDS) + " | - |")
            continue
        counts = " | ".join(str(int((nn["tvd"] < t).sum())) for t in THRESHOLDS)
        lines.append(f"| {label} | {len(nn)} | {counts} | {nn['tvd'].median():.3f} |")
        closest = nn.sort_values("tvd").head(15)
        detail += [f"## {label}: 15 closest pairs", "", "| Country | Nearest | TVD |", "| --- | --- | --- |"]
        detail += [
            f"| {names.get(r.iso3, r.iso3)} | {names.get(r.nearest, r.nearest)} | {r.tvd:.3f} |"
            for r in closest.itertuples()
        ]
        detail.append("")
        all_nn.append(nn.assign(clue=label))
    lines += [
        "",
        "The trade balance, population density, freshwater and PV potential are single numbers, not share "
        "pictures, so they are not in this table. GDP by sector compares value added, which differs from the "
        "gross sales in the exports clue. The pyramid compares the shape (shares of total population by band "
        "and sex), not the size.",
        "",
    ]
    table = pd.concat(all_nn, ignore_index=True) if all_nn else pd.DataFrame()
    return "\n".join(lines + detail) + "\n", table
