"""Reference years, source endpoints and paths.

Use the pipeline CLI help for supported overrides. Review source availability and
redistribution terms before preparing a new edition.
The downloader tries each candidate URL in order and also accepts a manually
placed file.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = Path(os.environ.get("CG_RAW_DIR", ROOT / "data" / "raw"))
REFERENCE_DIR = ROOT / "data" / "reference"
OUT_DIR = ROOT / "build" / "out"
REPORTS_DIR = ROOT / "build" / "reports"


@dataclass(frozen=True)
class BuildConfig:
    # Reference year for trade, GDP and population.
    year: int = 2024
    # Year for the power mix.
    power_year: int = 2024
    # BACI release and HS revision. HS22 covers 2022 onwards and matches the HS 2022 labels.
    baci_release: str = os.environ.get("CG_BACI_RELEASE", "202601")
    baci_hs: str = os.environ.get("CG_BACI_HS", "HS22")
    # HS4 items kept per country: 40 for exports, so the treemap names most of the value (with 12, the
    # top items covered a median of 76% of exports and 24% for Germany); 12 for imports (profile only).
    top_goods: int = 40
    top_goods_imports: int = 12
    # Specific HS6 products kept inside each top HS4 item, and trading partners kept per country.
    top_children: int = 5
    top_partners: int = 5
    # Share of services value that may be estimated before services are dropped. None = never drop:
    # services are always shown with the estimated share.
    services_estimate_threshold: float | None = None
    extra_entities: tuple[str, ...] = field(default_factory=tuple)


NATURAL_EARTH_URLS = [
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
]

HS_NOMENCLATURE_URLS = [
    # HS 2022 headings with sections, PDDL licence, compiled from UN Comtrade by the datasets project.
    "https://raw.githubusercontent.com/datasets/harmonized-system/main/data/harmonized-system.csv",
]

WORLD_BANK_API = "https://api.worldbank.org/v2"
WORLD_BANK_INDICATORS = {
    "gdp_usd": "NY.GDP.MKTP.CD",
    "population": "SP.POP.TOTL",
    "gdp_per_capita_usd": "NY.GDP.PCAP.CD",
    # Age structure for the round-end profile (shares of total population, %).
    "pop_0_14_pct": "SP.POP.0014.TO.ZS",
    "pop_15_64_pct": "SP.POP.1564.TO.ZS",
    "pop_65_plus_pct": "SP.POP.65UP.TO.ZS",
}
# Extra indicators for the round-end profiles. Many are reported irregularly, so the latest value
# within PROFILE_LOOKBACK years is used (flagged other_year). An indicator the API rejects is
# skipped and listed in meta.json, not fatal.
PROFILE_LOOKBACK = 10
WORLD_BANK_PROFILE_INDICATORS = {
    # Trade profile: general picture of the country.
    "life_expectancy_years": "SP.DYN.LE00.IN",
    "urban_pct": "SP.URB.TOTL.IN.ZS",
    "gdp_growth_pct": "NY.GDP.MKTP.KD.ZG",
    "trade_pct_gdp": "NE.TRD.GNFS.ZS",
    "tertiary_enrolment_pct": "SE.TER.ENRR",
    "adult_literacy_pct": "SE.ADT.LITR.ZS",
    "human_capital_index": "HD.HCI.OVRL",
    # Energy profile.
    "electricity_access_pct": "EG.ELC.ACCS.ZS",
    "renewable_final_energy_pct": "EG.FEC.RNEW.ZS",
    # Economy profile: external balance on goods and services (share of GDP and current USD),
    # current account balance (same units), and value added shares used to cross-check the UN sector breakdown.
    "gs_balance_pct_gdp": "NE.RSB.GNFS.ZS",
    "gs_balance_usd": "NE.RSB.GNFS.CD",
    "current_account_pct_gdp": "BN.CAB.XOKA.GD.ZS",
    "current_account_usd": "BN.CAB.XOKA.CD",
    "agriculture_va_pct_gdp": "NV.AGR.TOTL.ZS",
    "industry_va_pct_gdp": "NV.IND.TOTL.ZS",
    "manufacturing_va_pct_gdp": "NV.IND.MANF.ZS",
    "services_va_pct_gdp": "NV.SRV.TOTL.ZS",
    # Geography clue and profile.
    "forest_pct_land": "AG.LND.FRST.ZS",
    "agricultural_land_pct": "AG.LND.AGRI.ZS",
    "freshwater_m3_per_capita": "ER.H2O.INTR.PC",
    "land_area_km2": "AG.LND.TOTL.K2",
    # Economic fingerprint for the trade profile.
    # Kept only where coverage is sufficient; build/reports/coverage.md lists countries and years per figure.
    "resource_rents_pct_gdp": "NY.GDP.TOTL.RT.ZS",
    "oil_rents_pct_gdp": "NY.GDP.PETR.RT.ZS",
    "gas_rents_pct_gdp": "NY.GDP.NGAS.RT.ZS",
    "coal_rents_pct_gdp": "NY.GDP.COAL.RT.ZS",
    "mineral_rents_pct_gdp": "NY.GDP.MINR.RT.ZS",
    "forest_rents_pct_gdp": "NY.GDP.FRST.RT.ZS",
    "remittances_pct_gdp": "BX.TRF.PWKR.DT.GD.ZS",
    "remittances_usd": "BX.TRF.PWKR.CD.DT",
    "tourism_receipts_pct_exports": "ST.INT.RCPT.XP.ZS",
    "tourism_receipts_usd": "ST.INT.RCPT.CD",
}
FINGERPRINT_FIELDS = [
    "resource_rents_pct_gdp",
    "oil_rents_pct_gdp",
    "gas_rents_pct_gdp",
    "coal_rents_pct_gdp",
    "mineral_rents_pct_gdp",
    "forest_rents_pct_gdp",
    "remittances_pct_gdp",
    "remittances_usd",
    "tourism_receipts_pct_exports",
    "tourism_receipts_usd",
]


def baci_urls(cfg: BuildConfig) -> list[str]:
    # Each release archive contains
    # BACI_{HS}_Y{year}_V{release}.csv per year plus country and product code files.
    name = f"BACI_{cfg.baci_hs}_V{cfg.baci_release}.zip"
    return [
        f"https://www.cepii.fr/DATA_DOWNLOAD/baci/data/{name}",
    ]


EMBER_URLS = [
    # Named on Ember's Yearly Electricity Data page (read 8 Dec 2026).
    "https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv",
    # Long-format file used by Our World in Data's April 2026 snapshot.
    "https://files.ember-energy.org/public-downloads/yearly_full_release_long_format.csv",
]

UNCTAD_SERVICES_DATASET = "US.TradeServCatTotal"
# The bulk download can return a 7z archive.
# If a key becomes necessary, set CG_UNCTAD_KEY, or place the CSV downloaded from the
# data viewer in data/raw/unctad/ by hand.
UNCTAD_BULK_URLS = [
    "https://unctadstat-api.unctad.org/bulkdownload/US.TradeServCatTotal/US_TradeServCatTotal",
]

# EIA International Energy Statistics. Check provider rights before redistributing any rows.
# The reviewed public selection is documented in docs/DATA-NOTICE.md.
EIA_PROBES = {
    "eia_primaryenergy_annual": "https://www.eia.gov/international/data/csv/primaryenergy_annual.csv",
    "eia_electricity_annual": "https://www.eia.gov/international/data/csv/electricity_annual.csv",
}

# Global Carbon Project fossil CO2 emissions dataset, version 2026v11 (Andrew and Peters, CICERO), published
# 26 Oct 2026 on Zenodo under CC BY 4.0. Record and file names read from https://zenodo.org/records/23667912
# on 11 Dec 2026; the column layout was not readable from here, so the parser finds columns by header text.
GCB_URLS = ["https://zenodo.org/records/23667912/files/GCB2026v11_MtCO2_flat.csv?download=1"]
GCB_BASE_YEAR = 2005  # "change since": a fixed, widely used base year
GCB_CUMULATIVE_FROM = 1850


# UN National Accounts Main Aggregates: "GDP and its breakdown at current prices in US Dollars, all
# countries" (Excel), from https://unstats.un.org/UNSD/snaama/downloads (read 8 Dec 2026).
SNAMA_URLS = ["https://unstats.un.org/unsd/amaapi/api/file/2"]

# FAOSTAT bulk downloads. The dataset index gives each domain's zip; the fixed names are fallbacks
# (not confirmed) for the Land Cover domain.
FAOSTAT_BULK_BASE = "https://fenixservices.fao.org/faostat/static/bulkdownloads"
FAOSTAT_INDEX_URLS = [f"{FAOSTAT_BULK_BASE}/datasets_E.xml", f"{FAOSTAT_BULK_BASE}/datasets_E.json"]
FAOSTAT_LC_FILES = ["Environment_LandCover_E_All_Data_(Normalized).zip", "Environment_LandCover_E_All_Data.zip"]

# World Bank Data Catalog, dataset 0038379 (CC BY 4.0), resource "Global Photovoltaic Potential Country
# Rankings" (read 8 Dec 2026).
ESMAP_PV_URLS = [
    "https://datacatalogfiles.worldbank.org/ddh-published/0038379/1/DR0046831/"
    "solargis_pvpotential_countryranking_2020_data.xlsx",
]

# Both filenames appear in the UN WPP 2024 CSV catalogue.
_WPP_CSV = "https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES"
WPP_AGE5_URLS = [
    f"{_WPP_CSV}/WPP2024_PopulationByAge5GroupSex_Medium.csv.gz",
    f"{_WPP_CSV}/WPP2024_Population1JanuaryByAge5GroupSex_Medium.csv.gz",
]

# ILOSTAT API, ILO modelled estimates of employment by sex and economic activity (thousands). URL as
# cited by the datahub.io "employment-by-sector" mirror (read 8 Dec 2026).
ILO_EMP_URLS = ["https://rplumber.ilo.org/data/indicator?id=EMP_2EMP_SEX_ECO_NB_A&format=.csv.gz"]
