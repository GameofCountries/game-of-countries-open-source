import json

import pytest

import pipeline.__main__ as cli
from pipeline import checks
from pipeline.config import BuildConfig

from .conftest import make_raw_dir, wb_json


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    """Build the read-only example once. Restore all patched paths before running any test."""
    folder = tmp_path_factory.mktemp("example")
    with pytest.MonkeyPatch.context() as patch:
        return build_example(make_raw_dir(folder, patch), folder, patch)


def build_example(raw_dir, tmp_path, monkeypatch):
    out, rep = tmp_path / "out", tmp_path / "reports"
    monkeypatch.setattr(cli, "OUT_DIR", out)
    monkeypatch.setattr(cli, "REPORTS_DIR", rep)
    # Restrict the country list to the three fixture countries.
    from pipeline import countries

    real = countries.load_entities

    def three(extra=()):
        e = real(extra)
        return e[e.iso3.isin(["FRA", "DEU", "USA"])].reset_index(drop=True)

    monkeypatch.setattr(countries, "load_entities", three)
    # Fixture trade is tiny; widen the world-total plausibility range for the test.
    monkeypatch.setattr(checks, "WORLD_GOODS_RANGE", (1e6, 1e8))
    from pipeline import config

    monkeypatch.setattr(config, "EIA_PROBES", {})
    # Hermetic: one profile indicator, answered by a World Bank error message in the fixture folder.
    from pipeline.sources import worldbank

    monkeypatch.setattr(
        worldbank,
        "WORLD_BANK_PROFILE_INDICATORS",
        {
            "life_expectancy_years": "XX.FAKE",
            "gs_balance_pct_gdp": "NE.RSB.GNFS.ZS",
            "freshwater_m3_per_capita": "ER.H2O.INTR.PC",
            "forest_pct_land": "AG.LND.FRST.ZS",
            "land_area_km2": "AG.LND.TOTL.K2",
        },
    )
    (raw_dir / "worldbank" / "XX.FAKE_2014_2024.json").write_text(
        '[{"message":[{"id":"120","key":"Invalid value","value":"The provided parameter value is not valid"}]}]'
    )

    wbd = raw_dir / "worldbank"
    wbd.joinpath("NE.RSB.GNFS.ZS_2014_2024.json").write_text(
        wb_json("NE.RSB.GNFS.ZS", [("FRA", 2024, -1.2), ("DEU", 2024, 4.9), ("USA", 2023, -2.8)])
    )
    wbd.joinpath("ER.H2O.INTR.PC_2014_2024.json").write_text(
        wb_json("ER.H2O.INTR.PC", [("FRA", 2021, 2920.0), ("DEU", 2021, 1290.0), ("USA", 2021, 8450.0)])
    )
    wbd.joinpath("AG.LND.TOTL.K2_2014_2024.json").write_text(
        wb_json("AG.LND.TOTL.K2", [("FRA", 2022, 547_557.0), ("USA", 2022, 9_147_420.0)])
    )
    wbd.joinpath("AG.LND.FRST.ZS_2014_2024.json").write_text(
        wb_json("AG.LND.FRST.ZS", [("FRA", 2022, 31.6), ("DEU", 2022, 32.7), ("USA", 2022, 33.9)])
    )
    code = cli.build(BuildConfig(), allow_missing=False)
    return code, out / "2024", rep


def load(d, name):
    return json.loads((d / name).read_text())


def test_build_end_to_end(built):
    code, out, rep = built
    assert code == 0
    exports = load(out, "exports.json")
    fra = exports["FRA"]["goods"]
    assert fra["src"] == "baci" and fra["year"] == 2024 and fra["flag"] is None
    assert fra["total"] == 8_000_500
    assert fra["top"][0]["hs4"] == "8802"
    # Services: exports.json carries the total only; categories stay in services.json.
    assert set(exports["FRA"]["services"]) <= {"src", "year", "flag", "unit", "total", "estimated_share", "omitted"}
    assert exports["FRA"]["services"]["total"] == 400_000e6
    assert exports["FRA"]["services"]["estimated_share"] == 0
    assert load(out, "services.json")["exports"]["FRA"]["categories"]["other_business"] == 150_000e6


def test_estimated_services_are_kept_with_their_share(built):
    _, out, _ = built
    usa = load(out, "services.json")["exports"]["USA"]
    # Keep services and show how much is estimated.
    assert "omitted" not in usa
    assert usa["estimated_share"] == pytest.approx(370 / 380, abs=0.001)
    assert usa["categories"]["financial"] == 190_000e6
    deu = load(out, "services.json")["exports"]["DEU"]
    assert deu["estimated_share"] == pytest.approx(40 / 90, abs=0.001)


def test_drop_threshold_still_works(tmp_path):
    import pandas as pd

    from pipeline import build as b
    from pipeline.sources import unctad

    from .conftest import UNCTAD

    p = tmp_path / "u.csv"
    p.write_text(UNCTAD)
    s = unctad.parse(p, 2024)
    res = b.services_blocks(s, {"840": "USA"}, BuildConfig(services_estimate_threshold=0.5))
    assert res["exports"]["USA"]["omitted"] is True
    assert isinstance(s, pd.DataFrame)


def test_answer_pools(built):
    _, out, _ = built
    c = {x["iso3"]: x for x in load(out, "countries.json")}
    # Small exporters remain eligible for the exports challenge.
    assert {p for x in c.values() for p in x["pools"].values()} <= {"daily", None}
    assert "daily" in {p for x in c.values() for p in x["pools"].values()}


def test_power_and_indicators(built):
    _, out, _ = built
    power = load(out, "powermix.json")
    assert power["USA"]["flag"] == "other_year" and power["USA"]["year"] == 2023
    assert sum(v["share"] for v in power["DEU"]["sources"].values()) == pytest.approx(1, abs=0.002)
    ind = load(out, "indicators.json")
    assert ind["USA"]["population"]["flag"] == "other_year"
    assert "WLD" not in ind


def test_country_list(built):
    _, out, _ = built
    c = {x["iso3"]: x for x in load(out, "countries.json")}
    assert c["FRA"]["pin"]["kind"] == "label_point"
    assert "French Republic" in c["FRA"]["aliases"]
    assert "US" in c["USA"]["aliases"]
    assert c["USA"]["flag_icon"] == "flag-icons/4x3/us.svg"


def test_reports_written(built):
    _, _, rep = built
    cov = (rep / "coverage.md").read_text()
    assert "## Answer pools" in cov
    assert "## Estimated share of services exports" in cov
    assert "| Goods exports | 3 |" in cov
    assert "| Power mix | 2 | 0 | 1 |" in cov
    dist = (rep / "distinctiveness.md").read_text()
    assert "Power mix" in dist and "| Exports: goods, top HS4 items | 3 |" in dist
    assert "| GDP by sector | 2 | 0 | 1 |" in cov
    assert "| Population density | 1 | 1 | 1 |" in cov and "| Population pyramid | 3 |" in cov
    assert "| GDP by sector, seven groups | 3 |" in dist and "| Population pyramid, band x sex | 3 |" in dist


def test_checks_catch_bad_shares():
    files = {
        "exports_goods": {},
        "imports_goods": {},
        "services": {"exports": {}, "imports": {}},
        "indicators": {},
        "power": {"XXX": {"src": "ember", "year": 2024, "sources": {"coal": {"twh": 1, "share": 0.5}}}},
    }
    errs = checks.run([], files, None)
    assert any("shares sum" in e for e in errs)


def test_checks_catch_unit_error():
    blk = {
        "src": "baci",
        "year": 2024,
        "total": 10,
        "top": [{"hs4": "0101", "value": 10}],
        "other": 0,
        "groups": {"animal_products": 10},
    }
    files = {
        "exports_goods": {"AAA": blk},
        "imports_goods": {},
        "services": {"exports": {}, "imports": {}},
        "power": {},
        "indicators": {},
    }
    errs = checks.run([], files, baci_raw_total=25e9)  # 25 bn: a thousand-fold unit error
    assert any("plausible range" in e for e in errs)


def test_services_fall_back_to_latest_year(built):
    _, out, _ = built
    deu = load(out, "services.json")["imports"]["DEU"]
    # Only 2023 (and an out-of-window 2020 row) exist for German services imports.
    assert deu["year"] == 2023 and deu["flag"] == "other_year"
    assert deu["categories"] == {"travel": 90_000e6}
    assert load(out, "exports.json")["FRA"]["services"]["year"] == 2024


def test_goods_children_and_partners(built):
    _, out, _ = built
    exp = load(out, "exports.json")
    fra = exp["FRA"]["goods"]
    aircraft = next(t for t in fra["top"] if t["hs4"] == "8802")
    assert aircraft["children"] == [{"hs6": "880240", "value": 5_000_000}]
    # France exports to the USA (7.0m) and Germany (1.0005m); never to itself.
    assert [p["iso3"] for p in fra["partners"]] == ["USA", "DEU"]
    assert "proxy" not in fra
    imp = load(out, "imports.json")
    assert imp["FRA"]["goods"]["partners"][0]["iso3"] == "DEU"
    labels = load(out, "labels.json")
    assert labels["hs6"]["880240"] == "Test product 880240"
    assert load(out, "indicators.json")["DEU"]["pop_65_plus_pct"]["value"] == 22.2


def test_answer_pool_rules():
    import pandas as pd

    from pipeline import build as b

    ent = pd.DataFrame({"iso3": ["AAA", "BBB", "VAT", "CCC", "XKX"], "answer": ["yes", "yes", "no", "yes", "power"]})
    goods = {"AAA": {"total": 20e9}, "BBB": {"total": 2e9}, "VAT": {"total": 50e9}}
    power = {"AAA": {"total": 1}, "BBB": {"total": 1}, "VAT": {"total": 1}, "XKX": {"total": 1}}
    cl = [{"iso3": c} for c in ent["iso3"]]
    b.answer_pools(cl, ent, goods, power)
    assert [c["pools"] for c in cl] == [
        {"exports": "daily", "power": "daily"},
        {"exports": "daily", "power": "daily"},  # small exporters too
        {"exports": None, "power": None},
        {"exports": None, "power": None},  # no data in either game
        {"exports": None, "power": "daily"},  # Electricity only
    ]
    with pytest.raises(ValueError):
        b.answer_games("chess")


def test_baci_relabel_taiwan():
    import pandas as pd

    from pipeline.sources import baci

    codes = pd.DataFrame({"baci_code": [490, 251], "iso3": ["S19", "FRA"], "baci_name": ["Other Asia, nes", "France"]})
    out = baci.relabel(codes)
    assert out.loc[0, "iso3"] == "TWN" and out.loc[0, "baci_name"] == "Taiwan"
    # A future archive with its own TWN row is left as it is.
    both = pd.concat([codes, pd.DataFrame({"baci_code": [158], "iso3": ["TWN"], "baci_name": ["Taiwan"]})])
    assert baci.relabel(both)["iso3"].tolist() == ["S19", "FRA", "TWN"]


def test_taiwan_annual_figures():
    from pipeline import build
    from pipeline.sources import dgbas

    ind = {}
    dgbas.fill_in(ind, 2024)
    assert set(ind) == {"TWN"}
    tw = ind["TWN"]
    assert tw["population"] == {"value": 23410331, "year": 2024, "src": "dgbas", "flag": "fill_in"}
    assert tw["gdp_usd"]["value"] == 801249e6
    assert tw["gdp_per_capita_usd"]["value"] == 34226
    svc = {"TWN": {"categories": {"travel": 10026e6}, "year": 2024, "flag": None}}
    tourism = build.fingerprint_blocks(ind, svc, {"TWN"})["TWN"]["tourism_pct_gdp"]
    assert tourism["src"] == "unctad_travel_exports/dgbas_gdp"
    assert tourism["value"] == 1.25


def test_taiwan_supplement_respects_year_and_existing_data():
    from pipeline.sources import dgbas

    ind = {}
    dgbas.fill_in(ind, 2021)
    assert not ind
    dgbas.fill_in(ind, 2023)
    assert ind["TWN"]["gdp_usd"]["value"] == 757328e6
    latest = {}
    dgbas.fill_in(latest, 2025)
    assert latest["TWN"]["gdp_usd"]["year"] == 2024
    existing = {key: {"value": 1, "year": 2023, "src": "worldbank", "flag": None} for key in ind["TWN"]}
    ind["TWN"] = existing.copy()
    dgbas.fill_in(ind, 2024)
    assert ind["TWN"] == existing


def test_taiwan_supplement_does_not_mix_sources_under_one_credit():
    from pipeline.sources import dgbas

    ind = {"TWN": {"population": {"value": 1, "year": 2023, "src": "worldbank", "flag": None}}}
    with pytest.raises(ValueError, match="Partial Taiwan"):
        dgbas.fill_in(ind, 2024)
    assert set(ind["TWN"]) == {"population"}


@pytest.mark.parametrize(
    "record",
    [
        "2024,23410331,801249000000,34226",
        "2024,0,801249,34226",
        "2024,23410331,801249,34226\n2024,23410331,801249,34226",
    ],
)
def test_taiwan_supplement_rejects_bad_units_and_duplicates(tmp_path, record):
    from pipeline.sources import dgbas

    path = tmp_path / "table.csv"
    path.write_text("year,average_population,gdp_million_usd,gdp_per_capita_usd\n" + record)
    with pytest.raises(ValueError, match="DGBAS"):
        dgbas.fill_in({}, 2024, path)


def test_services_details_and_unallocated(built):
    _, out, _ = built
    fra = load(out, "services.json")["exports"]["FRA"]
    assert fra["details"] == {"transport": {"SC1": 30_000e6}}
    # 400 bn total, 280 bn in categories.
    assert fra["unallocated"] == 120_000e6
    assert load(out, "labels.json")["services_details"]["SC1"] == "Sea transport"


def test_full_partner_lists(built):
    _, out, _ = built
    p = load(out, "partners.json")
    assert p["FRA"]["exports"] == [["USA", 7_000_000], ["DEU", 1_000_500]]
    assert p["USA"]["imports"] == [["FRA", 7_000_000], ["DEU", 3_000_000]]
    assert p["_names"] == {}


def test_profile_indicators_tolerate_failures(built):
    _, out, _ = built
    meta = load(out, "meta.json")
    # Fixture raw folder has no files for the profile indicators and no network: all skipped, build still passes.
    assert "life_expectancy_years" in meta["worldbank_skipped_indicators"]


def test_energy_profile(built):
    _, out, _ = built
    e = load(out, "energy.json")
    el = e["FRA"]["electricity"]
    assert el["src"] == "ember" and el["demand_twh"] == 449.0 and el["net_imports_twh"] == -89.0
    assert el["co2_intensity_g_per_kwh"] == 21.7
    assert el["capacity_gw"] == {"nuclear": 61.4}
    assert el["demand_per_capita_mwh"] == round(449.0 * 1e6 / 68e6, 3)
    pe = e["FRA"]["primary_energy"]
    # 8.5 quadrillion Btu = 2,491.1 TWh; TJ and production rows are ignored.
    assert pe["total_twh"] == round(8.5 * 293.07107, 3)
    # The "nuclear, renewables, and other" aggregate is excluded from the mix.
    assert pe["mix_twh"] == {"nuclear": round(3.0 * 293.07107, 3), "coal": round(0.2 * 293.07107, 3)}
    # Germany: FIPS GM; 2024 empty, so 2023 is used and flagged.
    assert e["DEU"]["primary_energy"]["year"] == 2023 and e["DEU"]["primary_energy"]["flag"] == "other_year"
    # Unknown FIPS code, matched on the name.
    assert e["USA"]["primary_energy"]["total_twh"] == round(94.0 * 293.07107, 3)


def test_electrification(built):
    _, out, _ = built
    energy = load(out, "energy.json")
    fr = energy["FRA"]["electrification"]
    assert fr["area"] == "France and Monaco" and fr["year"] == 2024
    assert fr["pct"] == 25 and fr["change_pp"] == -8.333
    assert fr["base_estimated"] and not fr["estimated"]
    assert fr["base_estimated_inputs"] == "total" and "estimated_inputs" not in fr
    de = energy["DEU"]["electrification"]
    assert de["year"] == 2023 and de["flag"] == "other_year"
    assert de["pct"] == 0 and "change_pp" not in de
    assert de["estimated"] and de["estimated_inputs"] == "electricity"
    assert "base_estimated_inputs" not in de
    assert "electrification" not in energy["USA"]
    meta = load(out, "meta.json")
    assert meta["energy_coverage"]["electrification"] == 2
    assert "UNdata" in meta["sources"][fr["src"]]["credit"]


def test_self_sufficiency(built):
    _, out, _ = built
    e = load(out, "energy.json")
    ss = e["FRA"]["self_sufficiency"]
    assert ss["src"] == "eia" and ss["year"] == 2024 and ss["flag"] is None
    assert ss["pct"] == round(5.0 / 8.5 * 100, 1)
    assert ss["production_twh"] == round(5.0 * 293.07107, 3)
    # Coal is used but not produced; gas is produced but not used (no share).
    assert ss["fuels"]["coal"]["pct"] == 0.0
    assert ss["fuels"]["natural_gas"]["pct"] is None and ss["fuels"]["natural_gas"]["production_twh"] > 0
    # Germany: production is matched to the consumption year (2023), not the latest production year.
    de = e["DEU"]["self_sufficiency"]
    assert de["year"] == 2023 and de["flag"] == "other_year" and de["pct"] == 30.0
    assert "self_sufficiency" not in e["USA"]


def test_carbon_footprint(built):
    _, out, _ = built
    e = load(out, "energy.json")
    co2 = e["FRA"]["co2"]
    assert co2["src"] == "gcb" and co2["year"] == 2024 and co2["total_mt"] == 280
    assert co2["per_capita_t"] == round(280 * 1e6 / 68e6, 3)
    assert co2["share_world_pct"] == round(280 / 38000 * 100, 3)
    assert co2["base_year"] == 2005 and co2["change_since_base_pct"] == -30.0
    assert co2["cumulative_mt"] == 690 and co2["cumulative_share_world_pct"] == round(690 / 67200 * 100, 3)
    assert set(co2["by_fuel_mt"]) == {"oil", "gas", "coal", "cement"}
    assert "change_since_base_pct" not in e["DEU"]["co2"]
    meta = load(out, "meta.json")
    assert meta["energy_coverage"]["co2"] == 2 and meta["energy_coverage"]["self_sufficiency"] == 2


def test_checks_allow_negative_growth():
    files = {
        "exports_goods": {},
        "imports_goods": {},
        "services": {"exports": {}, "imports": {}},
        "power": {},
        "indicators": {
            "AAA": {
                "gdp_growth_pct": {"value": -1.2, "year": 2024, "src": "worldbank"},
                "population": {"value": 0, "year": 2024, "src": "worldbank"},
            }
        },
    }
    errs = checks.run([], files, None)
    assert errs == ["indicators/AAA/population: non-positive value"]


def test_gdp_by_sector(built):
    _, out, _ = built
    eco = load(out, "economy.json")
    fra = eco["FRA"]["gdp_by_sector"]
    assert fra["src"] == "unsd_snaama" and fra["year"] == 2024 and fra["flag"] is None
    # Mining and utilities = (C-E) - manufacturing.
    assert fra["groups"]["mining_utilities"] == 100e9 and fra["groups"]["manufacturing"] == 300e9
    assert fra["total_value_added"] == 2750e9 and fra["gdp"] == 3100e9
    assert abs(sum(fra["shares"].values()) - 1) < 1e-3
    assert fra["sectors"] == {"primary": 50e9, "secondary": 550e9, "tertiary": 2150e9}
    deu = eco["DEU"]["gdp_by_sector"]
    assert deu["year"] == 2023 and deu["flag"] == "other_year"
    usa = eco["USA"]["gdp_by_sector"]
    assert usa["groups"]["mining_utilities"] == 0 and usa["notes"]


def test_trade_balance_and_partner_balances(built):
    _, out, rep = built
    eco = load(out, "economy.json")
    g = eco["FRA"]["trade_balance"]["goods"]
    assert g["exports"] == 8_000_500 and g["imports"] == 8_000_000 + 4_000_000 + 7_000
    assert g["balance"] == g["exports"] - g["imports"]
    gs = eco["USA"]["trade_balance"]["goods_and_services"]
    assert gs["balance_pct_gdp"] == -2.8 and gs["year"] == 2023 and gs["flag"] == "other_year"
    p = load(out, "partners.json")
    # France: exports to Germany 1,000,500; imports from Germany 8,000,000.
    assert p["FRA"]["balance"]["DEU"] == 1_000_500 - 8_000_000
    assert list(p["FRA"]["balance"])[0] == "DEU"  # largest absolute balance first
    assert (rep / "warnings.md").exists()


def test_geography(built):
    _, out, _ = built
    geo = load(out, "geography.json")
    # Land cover shares are no longer output; land area and population density are.
    assert "land_cover" not in geo["FRA"]
    fra = geo["FRA"]
    assert fra["land_area"]["value"] == 547_557.0 and fra["land_area"]["src"] == "worldbank"
    assert fra["population_density"]["value"] == round(68e6 / 547_557, 2)
    # Germany has no World Bank land area in the fixture: FAOSTAT land minus inland water, flagged.
    deu = geo["DEU"]["land_area"]
    assert deu["src"] == "faostat_lc" and deu["flag"] == "fill_in" and deu["value"] == 310_000.0
    dens = {c: geo[c]["population_density"] for c in ("FRA", "DEU", "USA")}
    assert dens["DEU"]["rank"] == 1 and dens["USA"]["rank"] == 3 and dens["USA"]["of"] == 3
    assert dens["USA"]["flag"] == "other_year"
    r = geo["_ranges"]["population_density"]
    assert r["mean"] == round(sum(d["value"] for d in dens.values()) / 3, 3)
    assert geo["USA"]["pv_potential"]["rank"] == 1
    assert geo["FRA"]["freshwater"]["value"] == 2920.0 and geo["FRA"]["freshwater"]["year"] == 2021
    pv = geo["USA"]["pv_potential"]
    assert pv["value"] == 4.41 and pv["unit"] == "kWh/kWp/day" and "Level 1" in pv["column"]
    assert geo["_ranges"]["pv_potential"]["max"] == 4.41
    assert pv["percentile"] == 66.7 and geo["FRA"]["freshwater"]["percentile"] == 33.3
    assert geo["_ranges"]["freshwater"]["min"] == 1290.0


def test_pyramid(built):
    _, out, _ = built
    pyr = load(out, "pyramids.json")["FRA"]
    assert pyr["src"] == "wpp2024" and pyr["year"] == 2024
    assert pyr["bands"] == ["0-4", "5-9", "100+"]
    assert pyr["male"][0] == 1_700_500 and pyr["female"][2] == 25_000


def test_wb_pyramid_fallback():
    import pandas as pd

    from pipeline.sources import wpp

    rows = [("FRA", "pop_male", 2024, 1000.0), ("FRA", "pop_female", 2024, 2000.0)]
    for b in wpp.WB_BANDS:
        rows += [("FRA", f"pyr_male_{b}", 2024, 100 / 17), ("FRA", f"pyr_female_{b}", 2024, 100 / 17)]
    rows += [("DEU", "pop_male", 2024, 1.0), ("DEU", "pop_female", 2024, 1.0), ("DEU", "pyr_male_0004", 2024, 5.0)]
    df = wpp.from_worldbank(pd.DataFrame(rows, columns=["iso3", "field", "year", "value"]))
    assert set(df["iso3"]) == {"FRA"}  # incomplete Germany dropped
    assert df["band"].iloc[-1] == "80+" and abs(df["male"].sum() - 1000) < 1e-6


def test_snaama_indicator_keys():
    from pipeline.sources.snaama import indicator_key

    assert indicator_key("Mining, Manufacturing, Utilities (ISIC C-E)") == "mining_manufacturing_utilities"
    assert indicator_key("Manufacturing (ISIC D)") == "manufacturing"
    assert indicator_key("Other Activities (ISIC J - P)") == "other_activities"
    assert indicator_key("Total Value Added") == "total_value_added"
    assert indicator_key("Exports of goods and services") is None


def test_sample_command(built, tmp_path, monkeypatch):
    _, out, _ = built
    monkeypatch.setattr(cli, "OUT_DIR", out.parent)
    target = tmp_path / "sample.json"
    assert cli.main(["sample", "--codes", "FRA", "USA", "--out", str(target)]) == 0
    s = json.loads(target.read_text())
    assert s["FRA"]["gdp_by_sector"]["year"] == 2024 and s["FRA"]["pyramid"]["bands"][0] == "0-4"
    assert s["FRA"]["partner_balance_top10"] and "pv_potential" in s["_ranges"]


def test_employment(built):
    _, out, rep = built
    emp = load(out, "employment.json")
    fra = emp["FRA"]
    assert fra["src"] == "ilo_modelled" and fra["modelled"] and fra["year"] == 2024  # 2025 ignored
    assert len(fra["groups"]) == 14 and fra["groups"]["agriculture"] == 100_000
    assert fra["total"] == sum(fra["groups"].values()) == 2_310_000
    assert fra["groups"]["real_estate_business"] == 190_000  # L + M + N
    assert fra["sectors"]["primary"] == 100_000 and abs(sum(fra["shares"].values()) - 1) < 1e-3
    assert "USA" not in emp
    fp = load(out, "economy.json")["FRA"]["fingerprint"]["tourism_pct_gdp"]
    assert fp["usd"] == 70_000e6 and fp["value"] == round(100 * 70_000e6 / 3.1e12, 2)
    assert load(out, "labels.json")["employment"]["health_social"] == "Health and social work"
    cov = (rep / "coverage.md").read_text()
    assert "| Employment by sector | 2 |" in cov and "Fingerprint figures" in cov
    assert "| Employment, 14 groups | 2 |" in (rep / "distinctiveness.md").read_text()


def test_ilo_group_codes():
    from pipeline.sources.ilo import group_of

    assert group_of("ECO_ISIC4_M") == "real_estate_business" and group_of("ECO_ISIC4_U") == "other_services"
    assert group_of("ECO_ISIC4_TOTAL") is None and group_of("ECO_SECTOR_AGR") is None
    assert group_of("ECO_AGGREGATE_MAN") is None and group_of("ECO_DETAILS_HJ") == "transport_communication"


def test_missing_core_source_writes_nothing(raw_dir, tmp_path, monkeypatch):
    out, rep = tmp_path / "out", tmp_path / "reports"
    monkeypatch.setattr(cli, "OUT_DIR", out)
    monkeypatch.setattr(cli, "REPORTS_DIR", rep)
    from pipeline.sources import baci, worldbank

    monkeypatch.setattr(worldbank, "WORLD_BANK_PROFILE_INDICATORS", {})
    monkeypatch.setattr(baci, "load", lambda cfg: (_ for _ in ()).throw(RuntimeError("403 Forbidden")))
    assert cli.build(BuildConfig(), allow_missing=True) == 2
    assert not out.exists()
