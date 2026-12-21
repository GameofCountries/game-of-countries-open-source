"""ILO modelled estimates: employment by sex and economic activity (EMP_2EMP_SEX_ECO_NB_A), thousands.

Licence CC BY 4.0 for ILO datasets from 3 May 2023 (ILO terms). Credit: "ILO modelled estimates,
ILOSTAT". Download through the ILOSTAT API (rplumber), as used by the datahub.io mirror "Employment by
sector" (read 8 Dec 2026). The values are modelled: gaps are imputed, and the ILO warns that estimates
for countries with little data are highly uncertain.

The 14 activity groups are built from the ISIC Rev.4 section at the end of the classif1 value (for
example ECO_ISIC4_L, M and N form real_estate_business); the prefix the API uses does not matter.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from ..config import ILO_EMP_URLS
from ..download import cached_file, find_manual

GROUPS = {
    "A": "agriculture",
    "B": "mining",
    "C": "manufacturing",
    "DE": "utilities",
    "F": "construction",
    "G": "trade",
    "HJ": "transport_communication",
    "I": "accommodation_food",
    "K": "finance",
    "LMN": "real_estate_business",
    "O": "public_admin",
    "P": "education",
    "Q": "health_social",
    "RSTU": "other_services",
}
ORDER = list(GROUPS.values())
# The API serves single ISIC Rev.4 sections (ECO_ISIC4_A ... ECO_ISIC4_U, read from the first build,
# 8 Dec 2026); each is folded into its group. Combined codes (DE, HJ, ...) are accepted as well.
SECTION_TO_GROUP = {letter: g for code, g in GROUPS.items() for letter in code}
# ILO three-sector convention: agriculture; industry (ISIC B-F); services (G-U).
SECTOR_OF = {g: ("primary" if g == "agriculture" else "secondary") for g in ORDER[:5]}
SECTOR_OF.update({g: "tertiary" for g in ORDER[5:]})
LABELS = {
    "agriculture": "Agriculture, forestry and fishing",
    "mining": "Mining and quarrying",
    "manufacturing": "Manufacturing",
    "utilities": "Electricity, gas and water",
    "construction": "Construction",
    "trade": "Wholesale and retail trade",
    "transport_communication": "Transport, storage and communication",
    "accommodation_food": "Hotels and restaurants",
    "finance": "Finance and insurance",
    "real_estate_business": "Real estate, business and administrative services",
    "public_admin": "Public administration and defence",
    "education": "Education",
    "health_social": "Health and social work",
    "other_services": "Other services",
}


def path() -> Path:
    manual = find_manual("ilo", ("EMP_2EMP_SEX_ECO_NB_A*.csv*", "*.csv.gz", "*.csv"))
    return manual or cached_file("ilo", "EMP_2EMP_SEX_ECO_NB_A.csv.gz", ILO_EMP_URLS)


def group_of(classif: str) -> str | None:
    c = str(classif).strip()
    up = c.upper()
    if "SECTOR" in up or "AGGREGATE" in up or "TOTAL" in up:
        return None
    code = up.rsplit("_", 1)[-1]
    return GROUPS.get(code) or (SECTION_TO_GROUP.get(code) if len(code) == 1 else None)


def parse(p: Path, year: int) -> pd.DataFrame:
    """iso3, year, group, persons for the latest year <= `year`; both sexes; the 14 groups only."""
    try:
        df = pd.read_csv(p, low_memory=False)
    except (OSError, UnicodeDecodeError, EOFError):
        # The API may answer with plain CSV even when gzip was asked for.
        df = pd.read_csv(p, low_memory=False, compression=None)
    cols = {c.lower(): c for c in df.columns}
    need = ["ref_area", "sex", "classif1", "time", "obs_value"]
    if any(c not in cols for c in need):
        raise ValueError(f"{p}: unexpected ILOSTAT layout, columns {list(df.columns)}")
    df = df[df[cols["sex"]].astype(str).str.upper().isin(["SEX_T", "T", "TOTAL"])]
    out = pd.DataFrame(
        {
            "iso3": df[cols["ref_area"]].astype(str).str.strip(),
            "year": pd.to_numeric(df[cols["time"]], errors="coerce"),
            "group": df[cols["classif1"]].map(group_of),
            "persons": pd.to_numeric(df[cols["obs_value"]], errors="coerce") * 1000,
        }
    ).dropna()
    out.attrs["classif1_values"] = sorted(df[cols["classif1"]].astype(str).unique().tolist())[:80]
    out = out[(out["year"] <= year) & out["iso3"].str.fullmatch(r"[A-Z]{3}")]
    out["year"] = out["year"].astype(int)
    latest = out.groupby("iso3")["year"].transform("max")
    return out[out["year"] == latest].reset_index(drop=True)
