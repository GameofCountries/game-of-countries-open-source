"""Fixtures: tiny synthetic source files in the documented layouts of each source."""

import json
import zipfile
from pathlib import Path

import pytest

FIX = Path(__file__).parent / "fixtures"


def make_baci_zip(path: Path, year: int = 2024) -> Path:
    # Codes: 251 France, 276 Germany, 842 USA (BACI numeric codes with ISO alpha-3 in country_codes).
    trade = "t,i,j,k,v,q\n" + "\n".join(
        [
            f"{year},251,276,220421,1000.5,10",  # FRA -> DEU wine, 1,000.5 thousand USD
            f"{year},251,842,880240,5000,1",  # FRA -> USA aircraft
            f"{year},251,842,300490,2000,1",  # FRA -> USA medicines
            f"{year},276,251,870323,8000,100",  # DEU -> FRA cars
            f"{year},276,842,870899,3000,50",  # DEU -> USA car parts
            f"{year},842,251,270900,4000,9000",  # USA -> FRA crude oil
            f"{year},842,276,854231,2500,1",  # USA -> DEU chips
            f"{year},842,276,100199,500,700",  # USA -> DEU wheat
            f"{year},999,251,100199,7,1",  # unknown code: dropped
        ]
    )
    codes = (
        "country_code,country_name,country_iso2,country_iso3\n251,France,FR,FRA\n276,Germany,DE,DEU\n842,USA,US,USA\n"
    )
    products = 'code,description\n220421,"Wine; still"\n880240,Aeroplanes\n300490,Medicaments\n'
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr(f"BACI_HS22_Y{year}_V202601.csv", trade)
        zf.writestr(f"BACI_HS22_Y{year - 1}_V202601.csv", trade.replace(str(year), str(year - 1)))
        zf.writestr("country_codes_V202601.csv", codes)
        zf.writestr("product_codes_HS22_V202601.csv", products)
    return path


EMBER_LONG = """Area,ISO 3 code,Year,Area type,Continent,Category,Subcategory,Variable,Unit,Value
France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Nuclear,TWh,361.7
France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Hydro,TWh,74.0
France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Wind,TWh,46.6
France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Gas,TWh,17.4
France,FRA,2024,Country or economy,Europe,Electricity generation,Aggregate fuel,Clean,TWh,500
France,FRA,2024,Country or economy,Europe,Electricity generation,Total,Total Generation,TWh,539
France,FRA,2024,Country or economy,Europe,Electricity generation,Fuel,Nuclear,%,67.1
Germany,DEU,2024,Country or economy,Europe,Electricity generation,Fuel,Wind,TWh,136.4
Germany,DEU,2024,Country or economy,Europe,Electricity generation,Fuel,Coal,TWh,108.0
Germany,DEU,2024,Country or economy,Europe,Electricity generation,Fuel,Solar,TWh,72.2
Germany,DEU,2024,Country or economy,Europe,Electricity generation,Fuel,Gas,TWh,76.0
United States,USA,2023,Country or economy,North America,Electricity generation,Fuel,Gas,TWh,1800
United States,USA,2023,Country or economy,North America,Electricity generation,Fuel,Coal,TWh,675
United States,USA,2023,Country or economy,North America,Electricity generation,Fuel,Nuclear,TWh,775
World,,2024,Region,,Electricity generation,Fuel,Coal,TWh,10000
France,FRA,2024,Country or economy,Europe,Electricity demand,Demand,Demand,TWh,449.0
France,FRA,2024,Country or economy,Europe,Electricity imports,Electricity imports,Net Imports,TWh,-89.0
France,FRA,2024,Country or economy,Europe,Power sector emissions,CO2 intensity,CO2 intensity,gCO2/kWh,21.7
France,FRA,2024,Country or economy,Europe,Capacity,Fuel,Nuclear,GW,61.4
"""

EIA_PRIMARY = """\ufeffFIPSCODE,GEOGRAPHY,PRODUCT,ACTIVITY,UNIT,UNIT_DESCRIPTION,FREQUENCY,DATE,DATAVALUE_UNROUNDED,SOURCE_NAME,NOTE
FR,France,primary energy,consumption,QBTU,quadrillion Btu,A,01-Jan-2024,8.5,EIA,
FR,France,coal,consumption,QBTU,quadrillion Btu,A,01-Jan-2024,0.2,EIA,Derived
FR,France,nuclear,consumption,QBTU,quadrillion Btu,A,01-Jan-2024,3.0,EIA,
FR,France,"nuclear, renewables, and other",consumption,QBTU,quadrillion Btu,A,01-Jan-2024,4.0,EIA,
FR,France,primary energy,consumption,TJ,terajoules,A,01-Jan-2024,9000000,EIA,
FR,France,primary energy,production,QBTU,quadrillion Btu,A,01-Jan-2024,5.0,EIA,
FR,France,coal,production,QBTU,quadrillion Btu,A,01-Jan-2024,0,EIA,
FR,France,natural gas,production,QBTU,quadrillion Btu,A,01-Jan-2024,0.01,EIA,
GM,Germany,primary energy,production,QBTU,quadrillion Btu,A,01-Jan-2024,4.0,EIA,
GM,Germany,primary energy,production,QBTU,quadrillion Btu,A,01-Jan-2023,3.3,EIA,
GM,Germany,primary energy,consumption,QBTU,quadrillion Btu,A,01-Jan-2023,11.0,EIA,
XX,United States,primary energy,consumption,QBTU,quadrillion Btu,A,01-Jan-2024,94.0,EIA,
GM,Germany,primary energy,consumption,QBTU,quadrillion Btu,A,01-Jan-2024,,EIA,
"""

# Layout guessed from the Global Carbon Project's file names; the parser finds columns by header text.
GCB = """Country,ISO 3166-1 alpha-3,UN M49,Year,Total,Coal,Oil,Gas,Cement,Flaring,Other,Per Capita
France,FRA,250,1850,10,10,0,0,0,0,,0.3
France,FRA,250,2005,400,60,250,85,5,0,,6.5
France,FRA,250,2024,280,20,170,80,10,0,,4.1
Germany,DEU,276,2024,570,190,240,130,10,0,,6.8
Global,WLD,,1850,200,200,0,0,0,0,,0.2
Global,WLD,,2005,29000,11000,11000,6000,1000,0,,4.4
Global,WLD,,2024,38000,15000,13000,8000,1600,400,,4.7
"""

EMBER_BY_SOURCE = """Area,ISO 3 code,Year,Electricity source,Is aggregated source,Generation (TWh),Share of generation (%)
France,FRA,2024,Nuclear,FALSE,361.7,67.1
France,FRA,2024,Hydro,FALSE,74.0,13.7
France,FRA,2024,Clean,TRUE,500,92.0
France,FRA,2024,Total generation,TRUE,539,100
Germany,DEU,2024,Wind,FALSE,136.4,31
Germany,DEU,2024,Coal,FALSE,108.0,24
"""

UNCTAD = """Year,Economy,Economy Label,Flow,Flow Label,Category,Category Label,US dollars at current prices in millions,US dollars at current prices in millions Footnote,US dollars at current prices in millions Missing value
2024,250,France,1,Exports,S,Services,400000,,
2024,250,France,1,Exports,SC,Transport,60000,,
2024,250,France,1,Exports,SD,Travel,70000,,
2024,250,France,1,Exports,SJ,Other business services,150000,,
2024,250,France,1,Exports,SC1,Sea transport,30000,,
2024,250,France,2,Imports,S,Services,380000,,
2024,250,France,2,Imports,SD,Travel,60000,,
2024,276,Germany,1,Exports,S,Services,450000,,
2024,276,Germany,1,Exports,SH,Charges for the use of intellectual property n.i.e.,50000,,
2024,276,Germany,1,Exports,SI,"Telecommunications, computer, and information services",40000,Estimated,
2024,840,United States of America,1,Exports,S,Services,1100000,,
2024,840,United States of America,1,Exports,SD,Travel,180000,UNCTAD-WTO estimate,
2024,840,United States of America,1,Exports,SG,Financial services,190000,UNCTAD-WTO estimate,
2024,840,United States of America,1,Exports,SJ,Other business services,10000,,
2023,250,France,1,Exports,SD,Travel,65000,,
2023,276,Germany,2,Imports,SD,Travel,90000,,
2020,276,Germany,2,Imports,SC,Transport,1,,
2024,0000,World,1,Exports,S,Services,8000000,,
"""


def wb_json(indicator: str, rows: list[tuple[str, str, float | None]]) -> str:
    data = [
        {"indicator": {"id": indicator, "value": ""}, "countryiso3code": iso3, "date": str(year), "value": value}
        for iso3, year, value in rows
    ]
    return json.dumps([{"page": 1, "pages": 1, "per_page": 20000, "total": len(data)}, data])


def wb_countries_json() -> str:
    def c(i, name, region, cap, lat, lon):
        return {
            "id": i,
            "iso2Code": i[:2],
            "name": name,
            "region": {"id": "", "value": region},
            "incomeLevel": {"value": "High income"},
            "capitalCity": cap,
            "longitude": lon,
            "latitude": lat,
        }

    return json.dumps(
        [
            {"page": 1, "pages": 1, "per_page": 1000, "total": 4},
            [
                c("FRA", "France", "Europe & Central Asia", "Paris", "48.8566", "2.35097"),
                c("DEU", "Germany", "Europe & Central Asia", "Berlin", "52.5235", "13.4115"),
                c("USA", "United States", "North America", "Washington D.C.", "38.8895", "-77.032"),
                c("WLD", "World", "Aggregates", "", "", ""),
            ],
        ]
    )


def make_snaama_xlsx(path: Path) -> Path:
    import pandas as pd

    names = {
        "agriculture": "Agriculture, hunting, forestry, fishing (ISIC A-B)",
        "cde": "Mining, Manufacturing, Utilities (ISIC C-E)",
        "d": "Manufacturing (ISIC D)",
        "f": "Construction (ISIC F)",
        "gh": "Wholesale, retail trade, restaurants and hotels (ISIC G-H)",
        "i": "Transport, storage and communication (ISIC I)",
        "jp": "Other Activities (ISIC J-P)",
        "tva": "Total Value Added",
        "gdp": "Gross Domestic Product (GDP)",
        "x": "Household consumption expenditure (including Non-profit institutions serving households)",
    }
    # USD; France 2024, Germany only up to 2023 (other_year), USA mining+utilities < manufacturing by rounding.
    data = {
        ("250", "France"): {2024: [50, 400, 300, 150, 350, 150, 1650, 2750, 3100, 1500], 2023: [1] * 10},
        ("276", "Germany"): {2023: [40, 1000, 800, 250, 450, 250, 2010, 4000, 4500, 2000]},
        ("840", "United States"): {2024: [250, 2700, 2701, 1100, 4000, 1500, 15000, 24550, 29000, 19000]},
    }
    rows = [["GDP and its breakdown at current prices in US Dollars", None, None, None, None, None]]
    rows.append(["All countries for all years - sorted alphabetically", None, None, None, None, None])
    rows.append([None] * 6)
    rows.append(["CountryID", "Country", "IndicatorName", 2022, 2023, 2024])
    for (cid, cname), years in data.items():
        for j, key in enumerate(names):
            vals = [years.get(y, [None] * 10)[j] for y in (2022, 2023, 2024)]
            vals = [v * 1e9 if v is not None else None for v in vals]
            rows.append([int(cid), cname, names[key], *vals])
    pd.DataFrame(rows).to_excel(path, header=False, index=False)
    return path


FAOSTAT_LC = """Area Code,Area Code (M49),Area,Item Code,Item,Element Code,Element,Year Code,Year,Unit,Value,Flag
68,'250,France,6970,Tree-covered areas,6000,Area from MODIS,2022,2022,1000 ha,17000,E
68,'250,France,6971,Herbaceous crops,6000,Area from MODIS,2022,2022,1000 ha,30000,E
68,'250,France,6972,Artificial surfaces (including urban and associated areas),6000,Area from MODIS,2022,2022,1000 ha,3000,E
68,'250,France,6973,Coastal water bodies and intertidal areas,6000,Area from MODIS,2022,2022,1000 ha,500,E
79,'276,Germany,6970,Tree-covered areas,6000,Area from MODIS,2021,2021,1000 ha,11000,E
79,'276,Germany,6971,Herbaceous crops,6000,Area from MODIS,2021,2021,1000 ha,20000,E
79,'276,Germany,6974,Inland water bodies,6000,Area from MODIS,2021,2021,1000 ha,800,E
231,'840,United States of America,6970,Tree-covered areas,6000,Area from MODIS,2022,2022,1000 ha,300000,E
231,'840,United States of America,6975,Grassland,6000,Area from MODIS,2022,2022,1000 ha,400000,E
231,'840,United States of America,6976,Permanent snow and glaciers,6000,Area from MODIS,2022,2022,1000 ha,10000,E
231,'840,United States of America,6977,Terrestrial barren land,6000,Area from MODIS,2022,2022,1000 ha,200000,E
68,'250,France,6970,Tree-covered areas,6001,Area from CCI_LC,2022,2022,1000 ha,16000,E
"""


def make_esmap_xlsx(path: Path) -> Path:
    import pandas as pd

    rows = [
        ["Global PV potential - country ranking", None, None, None],
        [None, None, None, None],
        ["Country or region", "ISO_A3", "PVOUT Level 1 (kWh/kWp/day) long-term average", "PVOUT Level 2 (kWh/kWp/day)"],
        ["France", "FRA", "3.13", "2.9"],
        ["Germany", "DEU", "2.83", "2.6"],
        ["United States", "USA", "4.41", "4.0"],
        ["Note: Solargis", None, None, None],
    ]
    with pd.ExcelWriter(path) as xw:
        pd.DataFrame([["About this file"]]).to_excel(xw, sheet_name="About", header=False, index=False)
        pd.DataFrame(rows).to_excel(xw, sheet_name="Country ranking", header=False, index=False)
    return path


def make_wpp_csv_gz(path: Path) -> Path:
    import gzip

    head = "SortOrder,LocID,Notes,ISO3_code,ISO2_code,SDMX_code,LocTypeID,LocTypeName,ParentID,Location,VarID,Variant,Time,MidPeriod,AgeGrp,AgeGrpStart,AgeGrpSpan,PopMale,PopFemale,PopTotal"
    rows = [head]
    for iso, loc in (("FRA", 250), ("DEU", 276), ("USA", 840)):
        for t in (2023, 2024):
            for grp, start, span, m, f in (
                ("0-4", 0, 5, 1700.5, 1600.25),
                ("5-9", 5, 5, 1900, 1800),
                ("100+", 100, -1, 5, 25),
            ):
                rows.append(
                    f"1,{loc},,{iso},{iso[:2]},{iso[:2]},4,Country/Area,1,{iso},2,Medium,{t},{t}.5,{grp},{start},{span},{m},{f},{m + f}"
                )
    rows.append("1,900,,,,,1,World,0,World,2,Medium,2024,2024.5,0-4,0,5,300000,280000,580000")
    with gzip.open(path, "wt", encoding="utf-8") as fh:
        fh.write("\n".join(rows) + "\n")
    return path


def ilo_csv() -> str:
    # Layout of the ILOSTAT API file: single ISIC Rev.4 sections; D+E, H+J, L+M+N, R+S+T+U are summed.
    codes = ["A", "B", "C", "DE", "F", "G", "HJ", "I", "K", "LMN", "O", "P", "Q", "RSTU"]
    rows = ["ref_area,source,indicator,sex,classif1,time,obs_value,obs_status,note_classif,note_indicator,note_source"]
    for iso in ("FRA", "DEU"):
        for t in (2023, 2024, 2025):
            for i, c in enumerate(codes):
                for letter in c:
                    v = (100 + i * 10) / len(c)
                    rows.append(f"{iso},XA:2215,EMP_2EMP_SEX_ECO_NB,SEX_T,ECO_ISIC4_{letter},{t},{v},,,,")
                rows.append(f"{iso},XA:2215,EMP_2EMP_SEX_ECO_NB,SEX_F,ECO_ISIC4_{c[0]},{t},{50 + i},,,,")
            rows.append(f"{iso},XA:2215,EMP_2EMP_SEX_ECO_NB,SEX_T,ECO_SECTOR_AGR,{t},100,,,,")
            rows.append(f"{iso},XA:2215,EMP_2EMP_SEX_ECO_NB,SEX_T,ECO_ISIC4_TOTAL,{t},2310,,,,")
    # USA: one group missing, so no block.
    rows.append("USA,XA:2215,EMP_2EMP_SEX_ECO_NB,SEX_T,ECO_ISIC4_A,2024,2000,,,,")
    rows.append("X01,XA:2215,EMP_2EMP_SEX_ECO_NB,SEX_T,ECO_ISIC4_A,2024,9,,,,")
    return "\n".join(rows) + "\n"


@pytest.fixture
def raw_dir(tmp_path, monkeypatch):
    return make_raw_dir(tmp_path, monkeypatch)


def final_energy_xml():
    # France-Monaco has an estimated base year. For Germany the last complete pair
    # is 2023, with no 2013 observation. Never compare it to 2014.
    rows = {
        "251": [(2014, 100, 300), (2024, 1, 4)],
        "276": [(2014, 10, 100), (2023, 0, 100), (2024, 20, None)],
        "840": [(2023, 1, 0), (2024, 51, 50)],
    }
    estimated = {("251", 2014, 2), ("276", 2023, 1)}
    series = []
    for area, values in rows.items():
        for i, commodity in enumerate(("B07_EL", "B09_TE"), 1):
            observations = "".join(
                f'<Obs><ObsDimension value="{row[0]}"/><ObsValue value="{row[i]}"/><Attributes>'
                f'<Value id="ESTIMATE" value="{"Y" if (area, row[0], i) in estimated else "N"}"/>'
                '<Value id="UNIT_MULT" value="0"/></Attributes></Obs>'
                for row in values
                if row[i] is not None
            )
            series.append(
                f'<Series><SeriesKey><Value id="REF_AREA" value="{area}"/><Value id="COMMODITY" value="{commodity}"/>'
                '<Value id="TRANSACTION" value="B25_FEC"/><Value id="UNIT" value="HSO"/>'
                f"</SeriesKey>{observations}</Series>"
            )
    return '<DataSet xmlns="urn:sdmx">' + "".join(series) + "</DataSet>"


def make_raw_dir(tmp_path, monkeypatch):
    """A raw-data folder holding every source in fixture form, wired into the pipeline."""
    import pipeline.download as dl

    raw = tmp_path / "raw"
    for sub in ("baci", "ember", "unctad", "worldbank", "natural_earth", "hs"):
        (raw / sub).mkdir(parents=True)
    make_baci_zip(raw / "baci" / "BACI_HS22_V202601.zip")
    (raw / "ember" / "ember_yearly.csv").write_text(EMBER_LONG)
    (raw / "unctad" / "US_TradeServCatTotal.csv").write_text(UNCTAD)
    (raw / "probes").mkdir()
    (raw / "probes" / "eia_primaryenergy_annual.csv").write_text(EIA_PRIMARY, encoding="utf-8")
    (raw / "natural_earth" / "ne_50m_admin_0_countries.geojson").write_text((FIX / "ne_mini.geojson").read_text())
    (raw / "hs" / "harmonized-system.csv").write_text((FIX / "hs_mini.csv").read_text())
    wb = raw / "worldbank"
    wb.joinpath("NY.GDP.MKTP.CD_2021_2024.json").write_text(
        wb_json(
            "NY.GDP.MKTP.CD",
            [("FRA", 2024, 3.1e12), ("DEU", 2024, 4.6e12), ("USA", 2024, 29e12), ("WLD", 2024, 110e12)],
        )
    )
    wb.joinpath("SP.POP.TOTL_2021_2024.json").write_text(
        wb_json("SP.POP.TOTL", [("FRA", 2024, 68e6), ("DEU", 2024, 83e6), ("USA", 2023, 335e6), ("USA", 2024, None)])
    )
    wb.joinpath("NY.GDP.PCAP.CD_2021_2024.json").write_text(
        wb_json("NY.GDP.PCAP.CD", [("FRA", 2024, 46000), ("DEU", 2024, 55000), ("USA", 2024, 85000)])
    )
    for code, vals in {
        "SP.POP.0014.TO.ZS": (17.0, 13.9, 17.5),
        "SP.POP.1564.TO.ZS": (61.6, 63.9, 64.6),
        "SP.POP.65UP.TO.ZS": (21.4, 22.2, 17.9),
    }.items():
        rows = [(iso, 2024, v) for iso, v in zip(("FRA", "DEU", "USA"), vals, strict=True)]
        wb.joinpath(f"{code}_2021_2024.json").write_text(wb_json(code, rows))
    wb.joinpath("countries.json").write_text(wb_countries_json())
    for sub in ("snaama", "faostat", "esmap", "wpp", "ilo", "gcb", "unsd_energy"):
        (raw / sub).mkdir()
    (raw / "unsd_energy" / "final_2004_2024.xml").write_text(final_energy_xml())
    (raw / "gcb" / "GCB_MtCO2_flat.csv").write_text(GCB)
    make_snaama_xlsx(raw / "snaama" / "snaama_gdp_breakdown_current_usd.xlsx")
    with zipfile.ZipFile(raw / "faostat" / "faostat_land_cover.zip", "w") as zf:
        zf.writestr("Environment_LandCover_E_All_Data_(Normalized).csv", FAOSTAT_LC)
        zf.writestr("Environment_LandCover_E_Flags.csv", "Flag,Flags\nE,Estimated value\n")
    make_esmap_xlsx(raw / "esmap" / "solargis_pvpotential_countryranking_2020_data.xlsx")
    make_wpp_csv_gz(raw / "wpp" / "WPP2024_PopulationByAge5GroupSex_Medium.csv.gz")
    import gzip

    with gzip.open(raw / "ilo" / "EMP_2EMP_SEX_ECO_NB_A.csv.gz", "wt") as fh:
        fh.write(ilo_csv())
    monkeypatch.setattr(dl, "RAW_DIR", raw)
    return raw
