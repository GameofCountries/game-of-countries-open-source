import pandas as pd
import pytest

from pipeline import download, goods
from pipeline.config import EIA_PROBES, BuildConfig
from pipeline.sources import baci, ember, natural_earth, unctad, worldbank

from .conftest import EMBER_BY_SOURCE, EMBER_LONG, FIX, UNCTAD, make_baci_zip


def test_only_eia_downloads_request_csv():
    for url in EIA_PROBES.values():
        headers = download.request_headers(url)
        assert headers["Accept"] == "text/csv, application/octet-stream"
        assert "https://gameofcountries.org/" in headers["User-Agent"]
    assert download.request_headers("https://example.org/data.csv") == {"User-Agent": download.USER_AGENT}


def test_baci_units_and_mapping(tmp_path):
    z = make_baci_zip(tmp_path / "b.zip")
    res = baci.load(BuildConfig(), path=z)
    exp = res["exports"].set_index(["iso3", "hs6"])["value_usd"]
    # v is thousands of USD: 1,000.5 -> 1,000,500 USD
    assert exp[("FRA", "220421")] == pytest.approx(1_000_500)
    # Unknown exporter codes are dropped, not silently mapped.
    assert set(res["exports"]["iso3"]) == {"FRA", "DEU", "USA"}
    # Leading zeros of HS codes survive.
    imp = res["imports"].set_index(["iso3", "hs6"])["value_usd"]
    assert imp[("DEU", "100199")] == pytest.approx(500_000)
    assert res["raw_total_usd"] == pytest.approx(26_007_500)


def test_goods_hs4_and_groups(tmp_path):
    res = baci.load(BuildConfig(), path=make_baci_zip(tmp_path / "b.zip"))
    hs4 = goods.to_hs4(res["exports"], goods.load_groups())
    fra = hs4[hs4.iso3 == "FRA"].set_index("hs4")
    assert fra.loc["8802", "group"] == "vehicles"
    assert fra.loc["2204", "group"] == "food_drink"
    assert fra.loc["3004", "group"] == "chemicals"


def test_goods_groups_cover_every_chapter():
    mapping = goods.hs2_to_group(goods.load_groups())
    assert all(f"{c:02d}" in mapping for c in range(1, 98))


@pytest.mark.parametrize("text", [EMBER_LONG, EMBER_BY_SOURCE])
def test_ember_layouts(tmp_path, text):
    p = tmp_path / "e.csv"
    p.write_text(text)
    gen = ember.parse(p)
    fra = gen[(gen.iso3 == "FRA") & (gen.year == 2024)].set_index("source")["twh"]
    # Aggregates (Clean, Total) and % rows are excluded.
    assert fra["nuclear"] == pytest.approx(361.7)
    assert "clean" not in fra.index
    assert fra.sum() < 539


def test_ember_falls_back_to_latest_year(tmp_path):
    p = tmp_path / "e.csv"
    p.write_text(EMBER_LONG)
    mix = ember.mix_for_year(ember.parse(p), 2024)
    usa = mix[mix.iso3 == "USA"]
    assert set(usa["year"]) == {2023}
    assert set(usa["flag"]) == {"other_year"}
    assert set(mix[mix.iso3 == "FRA"]["flag"]) == {None}


def test_unctad_categories_and_estimates(tmp_path):
    p = tmp_path / "u.csv"
    p.write_text(UNCTAD)
    s = unctad.parse(p, 2024)
    # Sub-categories (Sea transport) and other years are excluded; the total is kept.
    fra_all = s[(s.m49 == "250") & (s.flow == "exports")]
    fra = fra_all.dropna(subset=["category"]).set_index("category")["value_usd"]
    assert set(fra.index) == {"total", "transport", "travel", "other_business"}
    # Sea transport (SC1) is kept as a detail row under transport.
    sea = fra_all[fra_all["category_code"] == "SC1"]
    assert sea["parent"].tolist() == ["transport"]
    assert fra["total"] == pytest.approx(400_000e6)
    usa = s[(s.m49 == "840") & (s.flow == "exports")]
    assert usa.set_index("category")["estimated"]["travel"]
    assert s.attrs["flag_columns"]


def test_category_labels():
    assert unctad.category_key("Telecommunications, computer, and information services") == "telecom_computer_info"
    assert unctad.category_key("Sea transport") is None
    assert unctad.category_key("Services") == "total"
    assert unctad.category_key("Financial services explicitly charged and other financial services") is None
    assert unctad.category_key("Maintenance and repair services n.i.e.") == "maintenance_repair"
    assert unctad.category_key("Other business services n.i.e.") is None
    assert unctad.category_key("Other business services") == "other_business"


def test_worldbank_pick_year(raw_dir):
    df = pd.concat([worldbank.parse_indicator(p) for p in sorted((raw_dir / "worldbank").glob("*_2024.json"))])
    picked = worldbank.pick_year(df, 2024).set_index(["iso3", "indicator"])
    assert picked.loc[("USA", "SP.POP.TOTL"), "year"] == 2023
    assert picked.loc[("USA", "SP.POP.TOTL"), "flag"] == "other_year"
    assert picked.loc[("FRA", "SP.POP.TOTL"), "flag"] is None


def test_natural_earth_codes(raw_dir):
    ne = natural_earth.load()
    m = natural_earth.match(ne, ["FRA", "XKX", "USA"]).set_index("iso3")
    # France and Kosovo have -99 in ISO_A3 in Natural Earth; they must still match.
    assert set(m.index) == {"FRA", "XKX", "USA"}
    assert m.loc["FRA", "m49"] == "250"
    assert 40 < m.loc["FRA", "label_lat"] < 52


def test_unctad_reads_7z(tmp_path):
    import py7zr

    csv = tmp_path / "US_TradeServCatTotal.csv"
    csv.write_text(UNCTAD)
    archive = tmp_path / "bulk.download"
    with py7zr.SevenZipFile(archive, "w") as z:
        z.write(csv, arcname="US_TradeServCatTotal.csv")
    s = unctad.parse(archive, 2024)
    assert (s["category"] == "travel").any()


def test_unctad_bulk_header(tmp_path):
    # Header layout of the bulk file served on 8 Dec 2026.
    header = UNCTAD.splitlines()[0]
    real = (
        "Year,Economy,Economy Label,Flow,Flow Label,Category,Category Label,"
        "Millions of US$ at current prices,Millions of US$ at current prices Footnote,"
        "Millions of US$ at current prices Missing value,Percentage of total world,"
        "Percentage of total world Footnote,Percentage of total world Missing value"
    )
    body = "\n".join(line + ",1.0,," for line in UNCTAD.splitlines()[1:])
    p = tmp_path / "u.csv"
    p.write_text(real + "\n" + body + "\n")
    assert header != real
    s = unctad.parse(p, 2024)
    fra = s[(s.m49 == "250") & (s.flow == "exports")].dropna(subset=["category"]).set_index("category")["value_usd"]
    assert fra["total"] == pytest.approx(400_000e6)
    assert s.attrs["flag_columns"] == [
        "millions_of_us_at_current_prices_footnote",
        "millions_of_us_at_current_prices_missing_value",
    ]


def _gen(rows):
    return pd.DataFrame(rows, columns=["iso3", "year", "source", "twh"])


def test_ember_leaves_out_partly_reported_latest_years():
    # Lesotho in the December 2026 file: hydro gave nearly everything until its rows stopped; only solar is left.
    lso = [("LSO", y, "hydro", v) for y, v in [(2020, 0.43), (2021, 0.53), (2022, 0.48)]]
    lso += [("LSO", 2023, "solar", 0.01), ("LSO", 2024, "solar", 0.056), ("LSO", 2024, "hydro", float("nan"))]
    # Lebanon: a real fall over several years, every source still reported.
    lbn = [("LBN", y, "other_fossil", v) for y, v in [(2020, 17.0), (2021, 9.4), (2022, 2.4), (2024, 3.0)]]
    lbn += [("LBN", y, "hydro", 0.7) for y in (2020, 2021, 2022, 2024)]
    # A closure: coal gone, generation not halved.
    gbr = [("GBR", 2023, "coal", 30.0), ("GBR", 2023, "gas", 100.0), ("GBR", 2024, "gas", 110.0)]
    gen = _gen(lso + lbn + gbr)
    skipped = ember.incomplete_years(gen, 2024)
    assert skipped == {"LSO": [2024, 2023]}
    # Nothing later than the reference year is looked at.
    assert ember.incomplete_years(gen, 2022) == {}

    mix = ember.mix_for_year(ember.drop_years(gen, skipped), 2024)
    lso_mix = mix[mix.iso3 == "LSO"]
    assert set(lso_mix["year"]) == {2022} and set(lso_mix["flag"]) == {"other_year"}
    assert set(mix[mix.iso3 == "LBN"]["year"]) == {2024}
    from pipeline import checks, energy

    blocks = energy.power_blocks(mix, {"LSO", "LBN"}, skipped)
    assert blocks["LSO"]["skipped_years"] == [2023, 2024] and blocks["LSO"]["sources"]["hydro"]["share"] == 1
    assert "skipped_years" not in blocks["LBN"]
    assert [w for w in checks.warnings({"power": blocks}) if w.startswith("powermix/LSO: 2023, 2024 left out")]

    # The history and the profile's electricity figures leave the same years out, so every file shows 2022.
    assert ember.history(ember.drop_years(gen, skipped), {"LSO"}, 2024)["LSO"]["years"][-1][0] == 2022
    extras = pd.DataFrame(
        {"iso3": "LSO", "year": [2022, 2024], "metric": "demand_twh", "source": None, "value": [0.9, 0.6]}
    )
    kept = ember.extras_for_year(ember.drop_years(extras, skipped), 2024)
    assert list(kept["year"]) == [2022] and list(kept["value"]) == [0.9]


def test_ember_never_leaves_a_country_without_a_year():
    # A single year has nothing to be compared with, and the earliest year of a series is never left out.
    assert ember.incomplete_years(_gen([("AAA", 2024, "solar", 0.1)]), 2024) == {}
    falling = _gen([("BBB", 2022, "hydro", 8.0), ("BBB", 2023, "solar", 1.0), ("BBB", 2024, "wind", 0.1)])
    assert ember.incomplete_years(falling, 2024) == {"BBB": [2024, 2023]}


def test_ember_extras_by_source_layout(tmp_path):
    text = (
        "Area,ISO 3 code,Year,Area type,Electricity source,Is aggregated source,Generation (TWh),Capacity (GW),"
        "Emissions intensity (gCO2e/kWh)\n"
        "France,FRA,2024,Country,Nuclear,False,361.7,61.4,5.0\n"
        "France,FRA,2024,Country,Total generation,True,539.0,,21.7\n"
        "France,FRA,2024,Country,Demand,True,449.0,,\n"
        "France,FRA,2024,Country,Net imports,True,-89.0,,\n"
    )
    p = tmp_path / "e.csv"
    p.write_text(text)
    x = ember.parse_extras(p).set_index(["metric", "source"], drop=False)
    m = {r.metric if r.source is None else f"{r.metric}:{r.source}": r.value for r in x.itertuples()}
    assert m == {
        "total_generation_twh": 539.0,
        "co2_intensity_g_per_kwh": 21.7,
        "demand_twh": 449.0,
        "net_imports_twh": -89.0,
        "capacity_gw:nuclear": 61.4,
    }


def test_ember_history(tmp_path):
    from pipeline.sources import ember

    rows = [
        "Area,ISO 3 code,Year,Area type,Continent,Category,Subcategory,Variable,Unit,Value",
        "France,FRA,2000,Country or economy,Europe,Electricity generation,Fuel,Nuclear,TWh,400",
        "France,FRA,2000,Country or economy,Europe,Electricity generation,Fuel,Coal,TWh,100",
        "France,FRA,2003,Country or economy,Europe,Electricity generation,Fuel,Coal,TWh,100",
        "France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Nuclear,TWh,360",
        "France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Wind,TWh,40",
        "France,FRA,2025,Country or economy,Europe,Electricity generation,Fuel,Wind,TWh,50",
    ]
    p = tmp_path / "e.csv"
    p.write_text("\n".join(rows) + "\n")
    h = ember.history(ember.parse(p), {"FRA"}, 2024)
    years = h["FRA"]["years"]
    assert [y[0] for y in years] == [2000, 2024]
    assert years[0][1] == 500 and years[0][2] == {"nuclear": 0.8, "coal": 0.2}
    assert years[1][2]["wind"] == 0.1


def test_hs2_labels():
    from pipeline import goods

    nom = goods.load_hs_nomenclature(FIX / "hs_mini.csv")
    assert goods.hs2_labels(nom)["10"] == "Test product 10"
