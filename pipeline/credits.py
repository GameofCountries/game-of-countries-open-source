"""Source names, licences and credits published with the data."""

from .config import BuildConfig

MONTHS = "January February March April May June July August September October November December".split()

SOURCES_META = {
    "baci": {
        "name": "CEPII BACI",
        "url": "https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/baci_webpage.html",
        "licence": "Etalab Open Licence 2.0",
        "credit": "CEPII BACI database (Gaulier and Zignago, 2010)",
    },
    "unctad": {
        "name": "UNCTADstat, Services (BPM6): Exports and imports by service category (US.TradeServCatTotal)",
        "url": "https://unctadstat.unctad.org/datacentre/dataviewer/US.TradeServCatTotal",
        "licence": "CC BY 3.0 IGO",
        "credit": "United Nations Trade and Development Data Hub",
    },
    "ember": {
        "name": "Ember, Yearly Electricity Data",
        "url": "https://ember-energy.org/data/yearly-electricity-data/",
        "licence": "CC BY 4.0",
        "credit": "Ember, Yearly Electricity Data",
    },
    "worldbank": {
        "name": "World Bank, World Development Indicators",
        "url": "https://data.worldbank.org/",
        "licence": "CC BY 4.0",
        "credit": "The World Bank: World Development Indicators, Human Capital Index and country metadata",
    },
    "unsd_snaama": {
        "name": "UN National Accounts Main Aggregates Database: GDP and its breakdown, current USD",
        "url": "https://unstats.un.org/UNSD/snaama/",
        "licence": "UN data terms of use",
        "credit": "United Nations Statistics Division, National Accounts Main Aggregates Database",
    },
    "faostat_lc": {
        "name": "FAOSTAT Land Cover (LC)",
        "url": "https://www.fao.org/faostat/en/#data/LC",
        "licence": "CC BY 4.0",
        "credit": "FAO. 2026. FAOSTAT: Land Cover. Accessed on 19 December 2026. "
        "https://www.fao.org/faostat/en/#data/LC Licence: CC-BY-4.0.",
    },
    "esmap_solargis": {
        "name": "Global Photovoltaic Power Potential by Country (World Bank ESMAP, Solargis, 2020)",
        "url": "https://datacatalog.worldbank.org/search/dataset/0038379",
        "licence": "CC BY 4.0",
        "credit": "World Bank (ESMAP) and Solargis, Global Photovoltaic Power Potential by Country, 2020",
    },
    "wpp2024": {
        "name": "UN World Population Prospects 2024, population by five-year age group and sex (medium)",
        "url": "https://population.un.org/wpp/",
        "licence": "CC BY 3.0 IGO",
        "credit": "© 2024 United Nations, Department of Economic and Social Affairs, Population Division (2024). "
        "World Population Prospects 2024, Online Edition",
    },
    "ilo_modelled": {
        "name": "ILO modelled estimates: employment by sex and economic activity (EMP_2EMP_SEX_ECO_NB_A)",
        "url": "https://ilostat.ilo.org/databases/iloest/description/",
        "licence": "CC BY 4.0",
        "credit": "ILO modelled estimates, ILOSTAT",
    },
    "eia": {
        "name": "U.S. EIA International Energy Data, primary energy consumption and production (annual)",
        "url": "https://www.eia.gov/international/data/",
        "licence": "Public domain for U.S. government work. Other providers retain their rights",
        "credit": "Source: U.S. Energy Information Administration (November 2026). "
        "Some oil consumption figures come from the International Energy Agency, United Nations Statistics "
        "Division and India's Petroleum Planning and Analysis Cell",
    },
    "unsd_energy": {
        "name": "UNdata, Energy Balances",
        "url": "https://unstats.un.org/unsd/energystats/dataPortal/",
        "licence": "Reuse with attribution to UNdata",
        "credit": "UNdata, United Nations Statistics Division. Shares calculated from final energy consumption.",
    },
    "gcb": {
        "name": "Global Carbon Project, fossil CO2 emissions dataset 2026v11",
        "url": "https://zenodo.org/records/23667912",
        "licence": "CC BY 4.0",
        "credit": "Andrew, R. M. and Peters, G. P., The Global Carbon Project's fossil CO2 emissions dataset, 2026v11",
    },
    "dgbas": {
        "name": "Taiwan, National Accounts: average population, GDP and GDP per person",
        "url": "https://eng.stat.gov.tw/cp.aspx?n=2334",
        "licence": "Open Government Data License, version 1.0 (Taiwan)",
        "credit": "Directorate-General of Budget, Accounting and Statistics (DGBAS), Taiwan, "
        "Principal Figures (2008 SNA), 27 November 2026. GDP converted from millions of US dollars. "
        "Average population used to calculate density and per-person energy use and emissions",
    },
    "natural_earth": {
        "name": "Natural Earth, Admin 0 countries (1:50m)",
        "url": "https://www.naturalearthdata.com/",
        "licence": "Public domain",
        "credit": "Made with Natural Earth",
    },
    "hs": {
        "name": "Harmonized System 2022 headings (datasets/harmonized-system, from UN Comtrade)",
        "url": "https://github.com/datasets/harmonized-system",
        "licence": "ODC-PDDL-1.0",
        "credit": "Harmonized System nomenclature, World Customs Organization",
    },
}


def sources_meta(cfg: BuildConfig) -> dict:
    """SOURCES_META with the BACI release in its credit: the Etalab licence asks for the date of the last update."""
    rel = cfg.baci_release
    dated = len(rel) == 6 and rel.isdigit() and 1 <= int(rel[4:6]) <= 12
    when = f" ({MONTHS[int(rel[4:6]) - 1]} {rel[:4]})" if dated else ""
    baci = dict(SOURCES_META["baci"], credit=f"{SOURCES_META['baci']['credit']}, version {rel}{when}")
    return {**SOURCES_META, "baci": baci}
