"""Command line: python -m pipeline build --year 2024 [--allow-missing].

Downloads (or reuses cached) raw files, builds build/out/<year>/*.json and
build/reports/*.md|csv, then runs the checks.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd

from . import build as b
from . import checks, countries, energy, geography, goods, reports, world
from .config import FINGERPRINT_FIELDS, OUT_DIR, REPORTS_DIR, BuildConfig
from .credits import sources_meta
from .sources import (
    baci,
    dgbas,
    eia,
    ember,
    esmap,
    faostat,
    gcb,
    ilo,
    natural_earth,
    snaama,
    unctad,
    unsd_energy,
    worldbank,
    wpp,
)

log = logging.getLogger("pipeline")

REQUIRED_SOURCES = ("baci", "worldbank", "hs")


def _try(name: str, fn, unavailable: dict, allow_missing: bool):
    try:
        return fn()
    except Exception as exc:  # noqa: BLE001
        if not allow_missing:
            raise
        log.warning("%s unavailable: %s", name, exc)
        unavailable[name] = f"{type(exc).__name__}: {exc}"
        return None


def build(cfg: BuildConfig, allow_missing: bool) -> int:
    unavailable: dict[str, str] = {}
    ent = countries.load_entities(cfg.extra_entities)
    codes = set(ent["iso3"])
    ne = natural_earth.match(natural_earth.load(), list(codes))

    wb = _try("worldbank", lambda: worldbank.load(cfg.year), unavailable, allow_missing)
    wb_values, wb_countries, wb_skipped = wb if wb else (None, None, {})
    country_list = countries.build(ent, ne, wb_countries)
    m49_to_iso = {c["m49"]: c["iso3"] for c in country_list if c["m49"]}
    name_to_iso = {n.lower(): c["iso3"] for c in country_list for n in [c["name"], *c["aliases"]]}

    groups = goods.load_groups()
    nomenclature = _try("hs", goods.load_hs_nomenclature, unavailable, allow_missing)
    hs4 = goods.hs4_labels(nomenclature) if nomenclature is not None else None

    trade = _try("baci", lambda: baci.load(cfg), unavailable, allow_missing)
    services = _try("unctad", lambda: unctad.load(cfg.year), unavailable, allow_missing)
    ember_gen = _try("ember", lambda: ember.parse(ember.path()), unavailable, allow_missing)
    # Latest years that are only partly reported are left out everywhere, so the last complete year is shown.
    power_skipped = ember.incomplete_years(ember_gen, cfg.power_year) if ember_gen is not None else {}
    if ember_gen is not None:
        ember_gen = ember.drop_years(ember_gen, power_skipped)
    power = ember.mix_for_year(ember_gen, cfg.power_year) if ember_gen is not None else None
    # Energy-profile sources never stop the build: they are additions for the round-end profile.
    ember_extras = _try(
        "ember_extras",
        lambda: ember.extras_for_year(
            ember.drop_years(ember.parse_extras(ember.path()), power_skipped), cfg.power_year
        ),
        unavailable,
        True,
    )
    fips_to_iso = {r.fips: r.iso3 for r in ne.itertuples() if r.fips}
    primary = _try(
        "eia", lambda: eia.parse(eia.path(), fips_to_iso, cfg.year, name_to_iso=name_to_iso), unavailable, True
    )
    production = None
    if primary is not None:
        production = _try(
            "eia_production",
            lambda: eia.production_for(
                eia.parse(
                    eia.path(), fips_to_iso, cfg.year, name_to_iso=name_to_iso, activity="production", latest=False
                ),
                primary,
            ),
            unavailable,
            True,
        )
    carbon = _try("gcb", lambda: gcb.parse(gcb.path()), unavailable, True)

    # These optional sources add clues or profile sections.
    gdp_va = _try("unsd_snaama", lambda: snaama.parse(snaama.path()), unavailable, True)
    lc = _try("faostat_lc", lambda: faostat.parse(faostat.path()), unavailable, True)
    pv = _try("esmap_solargis", lambda: esmap.parse(esmap.path()), unavailable, True)
    emp = _try("ilo_modelled", lambda: ilo.parse(ilo.path(), cfg.year), unavailable, True)
    pyr = _try("wpp2024", lambda: wpp.parse(wpp.path(), cfg.year), unavailable, True)
    pyr_src = "wpp2024"
    if pyr is None:
        pyr = _try("wpp_worldbank_fallback", lambda: _wb_pyramid(cfg.year), unavailable, True)
        pyr_src = "worldbank"

    # Preserve the previous outputs when a required download fails.
    missing_core = [s for s in REQUIRED_SOURCES if s in unavailable]
    if missing_core:
        log.error("required sources unavailable, nothing written: %s", missing_core)
        return 2

    dest, orig = b.partner_tables(trade["partners"]) if trade else (None, None)
    files = {
        "exports_goods": b.goods_blocks(
            goods.to_hs4(trade["exports"], groups), codes, cfg, flows_hs6=trade["exports"], partners=dest
        )
        if trade
        else {},
        "imports_goods": b.goods_blocks(
            goods.to_hs4(trade["imports"], groups),
            codes,
            cfg,
            flows_hs6=trade["imports"],
            partners=orig,
            top_n=cfg.top_goods_imports,
        )
        if trade
        else {},
        "services": b.services_blocks(services, m49_to_iso, cfg, name_to_iso)
        if services is not None
        else {"exports": {}, "imports": {}},
        "power": energy.power_blocks(power, codes, power_skipped) if power is not None else {},
        "indicators": b.indicator_blocks(wb_values, codes) if wb_values is not None else {},
    }

    if "TWN" in codes:
        _try("dgbas", lambda: dgbas.fill_in(files["indicators"], cfg.year), unavailable, allow_missing)

    b.answer_pools(country_list, ent, files["exports_goods"], files["power"])

    files["gdp_sector"] = b.gdp_sector_blocks(gdp_va, m49_to_iso, codes, cfg, name_to_iso) if gdp_va is not None else {}
    files["trade_balance"] = b.trade_balance_blocks(
        files["exports_goods"], files["imports_goods"], files["indicators"], codes, cfg
    )
    lc_choice, lc_ranking = None, None
    if lc is not None and len(lc):
        # Use the satellite product whose tree cover agrees best with World Bank forest area; fall back to
        # the widest coverage at the latest year when the forest indicator is missing.
        lc_ranking = geography.rank_land_products(lc, cfg.year, m49_to_iso, codes, files["indicators"], name_to_iso)
        best = lc_ranking.iloc[0] if len(lc_ranking) and lc_ranking["mad_tree_vs_wb_forest_pp"].notna().any() else None
        lc_choice = (best["product"], int(best["year"])) if best is not None else faostat.choose_product(lc, cfg.year)
    land = geography.land_cover_blocks(lc, *lc_choice, m49_to_iso, codes, name_to_iso) if lc_choice else {}
    files["geography"] = geography.geography_blocks(land, files["indicators"], pv, codes, cfg)
    files["fingerprint"] = b.fingerprint_blocks(files["indicators"], files["services"]["exports"], codes)
    files["employment"] = b.employment_blocks(emp, codes, cfg) if emp is not None else {}
    files["pyramid"] = b.pyramid_blocks(pyr, pyr_src, cfg, codes) if pyr is not None else {}

    out = OUT_DIR / str(cfg.year)
    out.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    def write(name, obj):
        (out / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1, sort_keys=True) + "\n", "utf-8")

    write("countries.json", country_list)
    # Services: one total per country in exports/imports (the clue no longer shows categories);
    # the full category detail stays available in services.json.
    svc_tot = b.services_totals(files["services"])
    write(
        "exports.json",
        {c: {"goods": files["exports_goods"].get(c), "services": svc_tot["exports"].get(c)} for c in sorted(codes)},
    )
    write(
        "imports.json",
        {c: {"goods": files["imports_goods"].get(c), "services": svc_tot["imports"].get(c)} for c in sorted(codes)},
    )
    write("services.json", files["services"])
    write(
        "economy.json",
        {
            c: {
                "gdp_by_sector": files["gdp_sector"].get(c),
                "trade_balance": files["trade_balance"].get(c),
                "fingerprint": files["fingerprint"].get(c),
            }
            for c in sorted(codes)
        },
    )
    write("geography.json", files["geography"])
    write("pyramids.json", files["pyramid"])
    write("employment.json", files["employment"])
    write("powermix.json", files["power"])
    if ember_gen is not None:
        write("powermix_history.json", ember.history(ember_gen, codes, cfg.power_year))
    _write_world(out, country_list, unavailable)
    population = {k: v["population"]["value"] for k, v in files["indicators"].items() if "population" in v}
    energy_data = energy.energy_blocks(
        ember_extras, primary, population, codes, cfg, production=production, carbon=carbon
    )
    final = _try("unsd_energy", lambda: unsd_energy.load(cfg.year, m49_to_iso, codes), unavailable, True)
    for iso, block in (final or {}).items():
        energy_data.setdefault(iso, {})["electrification"] = block
    write("energy.json", energy_data)
    if trade:
        partners = b.all_partners(dest, orig, codes)
        for iso3, bal in b.partner_balances(dest, orig, codes).items():
            partners.setdefault(iso3, {})["balance"] = dict(sorted(bal.items(), key=lambda kv: -abs(kv[1])))
        write("partners.json", partners)
    _probe(REPORTS_DIR / "probes")
    _probe_new(REPORTS_DIR / "probes")
    write("indicators.json", files["indicators"])
    if hs4 is not None:
        shown6 = {
            k["hs6"]
            for name in ("exports_goods", "imports_goods")
            for blk in files[name].values()
            for t in blk["top"]
            for k in t.get("children", [])
        }
        write(
            "labels.json",
            b.labels_payload(
                hs4,
                groups,
                goods.hs6_labels(nomenclature, trade, shown6),
                services.attrs.get("detail_labels") if services is not None else None,
                goods.hs2_labels(nomenclature),
            ),
        )
    write(
        "meta.json",
        {
            "built_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "reference_year": cfg.year,
            "power_year": cfg.power_year,
            "baci_archive": trade["archive"] if trade else None,
            "services_flag_columns": services.attrs.get("flag_columns") if services is not None else None,
            "services_category_labels": _try("unctad_labels", lambda: unctad.list_labels(unctad.path()), {}, True),
            # Distinct footnote / missing-value texts in the services file, to judge what "estimated" means.
            "services_notes": services["note"].replace("", None).dropna().value_counts().head(25).to_dict()
            if services is not None
            else None,
            "sources": sources_meta(cfg),
            "unavailable": unavailable,
            "worldbank_skipped_indicators": wb_skipped,
            "partners_file": "partners.json",
            "eia_products": sorted(primary["product"].unique().tolist()) if primary is not None else None,
            "energy_coverage": {
                k: sum(1 for v in energy_data.values() if k in v)
                for k in ("electricity", "primary_energy", "electrification", "self_sufficiency", "co2")
            },
            "gcb_columns": list(carbon.columns) if carbon is not None else None,
            "eia_inventory": _try("eia_inventory", lambda: eia.inventory(eia.path()), {}, True),
            "fips_mapped": len(fips_to_iso),
            "snaama_years": sorted(int(y) for y in gdp_va["year"].unique())[-5:] if gdp_va is not None else None,
            "snaama_unmatched": _unmatched(gdp_va, m49_to_iso, name_to_iso, "country") if gdp_va is not None else None,
            "land_cover_choice": {"product": lc_choice[0], "year": lc_choice[1]} if lc_choice else None,
            "land_cover_ranking": lc_ranking.to_dict(orient="records") if lc_ranking is not None else None,
            "land_cover_inventory": faostat.inventory(lc) if lc is not None else None,
            "land_cover_units": lc.attrs.get("units") if lc is not None else None,
            "land_cover_unmapped_items": lc.attrs.get("unmapped_items") if lc is not None else None,
            "pv_column": dict(pv.attrs) if pv is not None else None,
            "pyramid_src": pyr_src if pyr is not None else None,
            "ilo_classif1_values": emp.attrs.get("classif1_values") if emp is not None else None,
        },
    )

    cov = reports.coverage_table(country_list, files)
    cov.to_csv(REPORTS_DIR / "coverage.csv", index=False)
    (REPORTS_DIR / "coverage.md").write_text(reports.coverage_markdown(cov, cfg, unavailable), "utf-8")
    names = {c["iso3"]: c["name"] for c in country_list}
    md, nn = reports.distinctiveness(files, names)
    (REPORTS_DIR / "distinctiveness.md").write_text(md, "utf-8")
    if not nn.empty:
        nn.to_csv(REPORTS_DIR / "distinctiveness.csv", index=False)
    if hs4 is not None and files["exports_goods"]:
        _label_todo(files, hs4)

    warnings = checks.warnings(files)
    (REPORTS_DIR / "warnings.md").write_text(
        "# Build warnings\n\n" + ("\n".join(f"- {w}" for w in warnings) or "None.") + "\n", "utf-8"
    )
    errors = checks.run(country_list, files, trade["raw_total_usd"] if trade else None)
    for e in errors:
        log.error("check failed: %s", e)
    log.info("built %s countries; unavailable sources: %s", len(country_list), list(unavailable) or "none")
    return 1 if errors else 0


def _write_world(out, country_list: list[dict], unavailable: dict) -> None:
    """world.json: map geometry. Compact JSON, since the app loads it as is."""
    geo = _try("natural_earth_shapes", world.load_geojson, unavailable, True)
    if geo is None:
        return
    data = world.build_world(geo, {c["iso3"]: c["name"] for c in country_list})
    (out / "world.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")


def _probe(folder) -> None:
    """Save the first lines of sources not parsed yet, so their layout can be read from the repo."""
    from . import config
    from .download import RAW_DIR, cached_file

    folder.mkdir(parents=True, exist_ok=True)
    ember_raw = RAW_DIR / "ember" / "ember_yearly.csv"
    if ember_raw.exists():
        with open(ember_raw, encoding="utf-8", errors="replace") as fh:
            (folder / "ember_yearly.head.csv").write_text("".join(fh.readline() for _ in range(40)), "utf-8")
    for name, url in config.EIA_PROBES.items():
        try:
            path = cached_file("probes", f"{name}.csv", [url])
            with open(path, encoding="utf-8", errors="replace") as fh:
                head = [next(fh) for _ in range(40)]
            (folder / f"{name}.head.csv").write_text("".join(head), "utf-8")
        except StopIteration:
            pass
        except Exception as exc:  # noqa: BLE001
            # A probe never fails the build: it only gathers layouts for parsers still to be written.
            (folder / f"{name}.error.txt").write_text(f"{type(exc).__name__}: {exc}\n", "utf-8")


def _wb_pyramid(year: int):
    frames = []
    for field, code in wpp.worldbank_codes().items():
        frames.append(worldbank.parse_indicator(worldbank.fetch_indicator(code, year)).assign(field=field))
    vals = worldbank.pick_year(pd.concat(frames, ignore_index=True), year)
    vals["field"] = vals["indicator"].map({v: k for k, v in wpp.worldbank_codes().items()})
    return wpp.from_worldbank(vals)


def _unmatched(df, m49_to_iso, name_to_iso, name_col) -> list[str]:
    iso = countries.match_iso3(df, m49_to_iso, name_to_iso, name_col)
    return sorted(df.loc[iso.isna(), name_col].astype(str).unique().tolist())[:300]


def _probe_new(folder) -> None:
    """First rows of the new-scope raw files, so their layouts can be checked from the repo."""
    folder.mkdir(parents=True, exist_ok=True)
    jobs = {
        "snaama": lambda: pd.read_excel(snaama.path(), header=None, nrows=15, dtype=str).to_csv(index=False),
        "esmap_pv": lambda: esmap.head_rows(esmap.path()),
        "gcb": lambda: gcb.head_rows(gcb.path()),
        "faostat_lc": lambda: faostat._read(faostat.path()).head(30).to_csv(index=False),
        "wpp": lambda: pd.read_csv(wpp.path(), nrows=25, encoding="latin-1").to_csv(index=False),
        "ilo_employment": lambda: pd.read_csv(ilo.path(), nrows=30).to_csv(index=False),
    }
    for name, fn in jobs.items():
        try:
            (folder / f"{name}.head.csv").write_text(fn(), "utf-8")
        except Exception as exc:  # noqa: BLE001
            (folder / f"{name}.error.txt").write_text(f"{type(exc).__name__}: {exc}\n", "utf-8")


def _label_todo(files: dict, hs4) -> None:
    """HS4 headings shown in any round that still lack a plain-language label."""
    shown = {
        t["hs4"] for name in ("exports_goods", "imports_goods") for blk in files[name].values() for t in blk["top"]
    }
    todo = hs4[hs4["hs4"].isin(shown) & hs4["plain_label"].isna()][["hs4", "official_label"]]
    todo.sort_values("hs4").to_csv(REPORTS_DIR / "hs4_labels_todo.csv", index=False)


SAMPLE_CODES = ["DEU", "FRA", "NOR", "CHL", "NGA", "IND", "PHL", "BRA", "KEN", "IRL"]


def sample(year: int, codes: list[str], out_path: str) -> int:
    """Economy, geography and pyramid blocks for a few countries, with the value ranges, from build/out."""
    d = OUT_DIR / str(year)

    def rd(name):
        f = d / name
        return json.loads(f.read_text("utf-8")) if f.exists() else {}

    emp, ind = rd("employment.json"), rd("indicators.json")
    eco, geo, pyr, exp, imp = (
        rd(n) for n in ("economy.json", "geography.json", "pyramids.json", "exports.json", "imports.json")
    )
    partners, countries_, meta = rd("partners.json"), rd("countries.json"), rd("meta.json")
    names = {c["iso3"]: c["name"] for c in countries_} if countries_ else {}
    result = {
        "_about": f"Sample of build/out/{year}/ (economy.json, geography.json, pyramids.json, partners.json balance, "
        "services totals). See meta.json in the same build for full source credits.",
        "_built_at": meta.get("built_at"),
        "_ranges": geo.get("_ranges", {}),
        "_sources": {
            k: v
            for k, v in meta.get("sources", {}).items()
            if k
            in ("unsd_snaama", "faostat_lc", "esmap_solargis", "wpp2024", "worldbank", "dgbas", "baci", "ilo_modelled")
        },
    }
    for c in codes:
        bal = partners.get(c, {}).get("balance", {})
        result[c] = {
            "name": names.get(c, c),
            "gdp_by_sector": eco.get(c, {}).get("gdp_by_sector"),
            "trade_balance": eco.get(c, {}).get("trade_balance"),
            "partner_balance_top10": dict(list(bal.items())[:10]),
            "partner_balance_count": len(bal),
            "geography": geo.get(c),
            "pyramid": pyr.get(c),
            "employment": emp.get(c),
            "fingerprint": eco.get(c, {}).get("fingerprint"),
            "fingerprint_wb_all": {k: v for k, v in (ind.get(c) or {}).items() if k in FINGERPRINT_FIELDS},
            "services_total": {
                "exports": (exp.get(c) or {}).get("services"),
                "imports": (imp.get(c) or {}).get("services"),
            },
        }
    Path(out_path).write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", "utf-8")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="pipeline")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("build", help="download sources and build game data")
    p.add_argument("--year", type=int, default=BuildConfig.year)
    p.add_argument("--power-year", type=int, default=None)
    p.add_argument("--baci-release", default=BuildConfig.baci_release)
    p.add_argument("--include", nargs="*", default=[], help="extra entity codes to include")
    p.add_argument("--allow-missing", action="store_true", help="build with the sources that are reachable")
    w = sub.add_parser("world", help="rebuild only world.json (map geometry) from Natural Earth")
    w.add_argument("--year", type=int, default=BuildConfig.year)
    sp = sub.add_parser("sample", help="write a small JSON sample of the built files for design mock-ups")
    sp.add_argument("--year", type=int, default=BuildConfig.year)
    sp.add_argument("--codes", nargs="+", default=SAMPLE_CODES)
    sp.add_argument("--out", required=True)
    args = ap.parse_args(argv)
    if args.cmd == "sample":
        return sample(args.year, args.codes, args.out)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    if args.cmd == "world":
        out = OUT_DIR / str(args.year)
        country_list = json.loads((out / "countries.json").read_text("utf-8"))
        _write_world(out, country_list, {})
        return 0
    cfg = BuildConfig(
        year=args.year,
        power_year=args.power_year or args.year,
        baci_release=args.baci_release,
        extra_entities=tuple(args.include),
    )
    return build(cfg, args.allow_missing)


if __name__ == "__main__":
    sys.exit(main())
