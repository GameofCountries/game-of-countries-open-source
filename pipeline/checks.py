"""Checks run after every build. A failed check stops the build (exit code 1)."""

from __future__ import annotations

import math

# Loose plausibility ranges for world totals in current USD. They catch unit errors
# (thousands vs units, millions vs units), not small revisions.
WORLD_GOODS_RANGE = (10e12, 40e12)
WORLD_SERVICES_RANGE = (3e12, 20e12)
# Indicators that can only be positive. Growth rates can be negative and some shares can be zero.
MUST_BE_POSITIVE = {"gdp_usd", "population", "gdp_per_capita_usd", "life_expectancy_years"}


def run(countries: list[dict], files: dict, baci_raw_total: float | None) -> list[str]:
    errors: list[str] = []
    codes = [c["iso3"] for c in countries]
    if len(codes) != len(set(codes)):
        errors.append("duplicate iso3 codes in the country list")
    for c in countries:
        p = c["pin"]
        if p and not (-90 <= p["lat"] <= 90 and -180 <= p["lon"] <= 180):
            errors.append(f"{c['iso3']}: pin-point out of range {p}")

    for name in ("exports_goods", "imports_goods"):
        for code, b in files[name].items():
            _provenance(errors, f"{name}/{code}", b)
            parts = sum(t["value"] for t in b["top"]) + b["other"]
            if not math.isclose(parts, b["total"], rel_tol=1e-6, abs_tol=2 * len(b["top"]) + 2):
                errors.append(f"{name}/{code}: top items + other ({parts}) != total ({b['total']})")
            if not math.isclose(sum(b["groups"].values()), b["total"], rel_tol=1e-6, abs_tol=len(b["groups"]) + 2):
                errors.append(f"{name}/{code}: groups do not sum to total")
            if any(v < 0 for v in b["groups"].values()):
                errors.append(f"{name}/{code}: negative value")

    if baci_raw_total is not None and files["exports_goods"]:
        world = baci_raw_total
        if not (WORLD_GOODS_RANGE[0] <= world <= WORLD_GOODS_RANGE[1]):
            errors.append(f"BACI world goods total {world:.3e} USD outside plausible range {WORLD_GOODS_RANGE}")
        listed = sum(b["total"] for b in files["exports_goods"].values())
        if listed > world * (1 + 1e-6):
            errors.append("goods exports of listed countries exceed the BACI world total")

    for flow in ("exports", "imports"):
        for code, b in files["services"][flow].items():
            _provenance(errors, f"services_{flow}/{code}", b)
            if b.get("omitted"):
                continue
            # Reported components can exceed the reported total slightly (Sweden 2024: 3%); more than
            # 10% points to double counting in the parser.
            if b.get("covered_by_categories", 1) > 1.10 or sum(b["categories"].values()) > b["total"] * 1.10:
                errors.append(f"services_{flow}/{code}: categories exceed total by more than 10%")
    svc_world = sum(b.get("total", 0) for b in files["services"]["exports"].values())
    if files["services"]["exports"] and svc_world > WORLD_SERVICES_RANGE[1]:
        errors.append(f"services exports sum {svc_world:.3e} USD above plausible world range")

    for code, b in files["power"].items():
        _provenance(errors, f"power/{code}", b)
        s = sum(v["share"] for v in b["sources"].values())
        if not math.isclose(s, 1.0, abs_tol=0.002):
            errors.append(f"power/{code}: shares sum to {s}")

    for code, ind in files["indicators"].items():
        for key, b in ind.items():
            _provenance(errors, f"indicators/{code}/{key}", b)
            if not math.isfinite(b["value"]):
                errors.append(f"indicators/{code}/{key}: not a finite number")
            elif key in MUST_BE_POSITIVE and b["value"] <= 0:
                errors.append(f"indicators/{code}/{key}: non-positive value")
    for code, b in files.get("geography", {}).items():
        if code.startswith("_"):
            continue
        for key in ("land_area", "population_density"):
            if key in b:
                _provenance(errors, f"geography/{code}/{key}", b[key])
                if not b[key]["value"] > 0:
                    errors.append(f"geography/{code}/{key}: non-positive value")
    for code, b in files.get("gdp_sector", {}).items():
        _provenance(errors, f"gdp_by_sector/{code}", b)
        if any(v < 0 for v in b["groups"].values()):
            errors.append(f"gdp_by_sector/{code}: negative group")
    for code, b in files.get("pyramid", {}).items():
        _provenance(errors, f"pyramid/{code}", b)
        if len(b["male"]) != len(b["bands"]) or len(b["female"]) != len(b["bands"]):
            errors.append(f"pyramid/{code}: band lists differ in length")
        if min(b["male"] + b["female"], default=0) < 0:
            errors.append(f"pyramid/{code}: negative count")
    return errors


def warnings(files: dict) -> list[str]:
    """Plausibility notes that do not stop the build: written to build/reports/warnings.md."""
    out: list[str] = []
    for code, b in files.get("gdp_sector", {}).items():
        r = b.get("groups_vs_total")
        if r is not None and abs(r - 1) > 0.02:
            out.append(f"gdp_by_sector/{code}: groups sum to {r:.1%} of total value added")
        for n in b.get("notes", []):
            out.append(f"gdp_by_sector/{code}: {n}")
    for code, b in files.get("power", {}).items():
        if b.get("skipped_years"):
            years = ", ".join(str(y) for y in b["skipped_years"])
            out.append(
                f"powermix/{code}: {years} left out as partly reported (generation under half of an earlier "
                f"year's and a main source missing); {b['year']} shown. Check the source at the next refresh"
            )
    for code, b in files.get("pyramid", {}).items():
        pop = files["indicators"].get(code, {}).get("population", {}).get("value")
        if pop and abs(b["total"] / pop - 1) > 0.05:
            out.append(f"pyramid/{code}: total {b['total']:,.0f} differs from World Bank population {pop:,.0f} by >5%")
    for code, b in files.get("trade_balance", {}).items():
        g, gs = b.get("goods"), b.get("goods_and_services")
        if g and gs and g.get("balance_pct_gdp") is not None and gs.get("balance_pct_gdp") is not None:
            if abs(g["balance_pct_gdp"] - gs["balance_pct_gdp"]) > 25:
                out.append(
                    f"trade_balance/{code}: goods balance {g['balance_pct_gdp']}% of GDP vs goods and services "
                    f"{gs['balance_pct_gdp']}%"
                )
    return out


def _provenance(errors: list[str], where: str, block: dict) -> None:
    if not block.get("src") or not block.get("year"):
        errors.append(f"{where}: missing src or year")
