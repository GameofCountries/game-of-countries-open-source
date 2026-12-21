"""Natural Earth Admin 0 countries: label points (pin-points), codes and names.

Public domain. LABEL_X / LABEL_Y are hand-placed points where a map prints the
country name; the brief prefers them over centroids for the distance hint.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from ..config import NATURAL_EARTH_URLS
from ..download import cached_file

# Natural Earth's own ADM0_A3 codes that differ from the ISO / World Bank codes used here.
NE_CODE_FIXES = {"KOS": "XKX", "SDS": "SSD", "SAH": "ESH", "PSX": "PSE"}
NAME_FIELDS = ["NAME", "NAME_LONG", "NAME_EN", "ADMIN", "FORMAL_EN", "NAME_ALT", "BRK_NAME", "NAME_SORT"]


def load(path: Path | None = None) -> pd.DataFrame:
    path = path or cached_file("natural_earth", "ne_50m_admin_0_countries.geojson", NATURAL_EARTH_URLS)
    return parse(path)


def _clean(v):
    if v is None:
        return None
    s = str(v).strip()
    return None if s in ("", "-99", "-099") else s


def parse(path: Path) -> pd.DataFrame:
    features = json.loads(Path(path).read_text(encoding="utf-8"))["features"]
    rows = []
    for f in features:
        p = f["properties"]
        adm0 = NE_CODE_FIXES.get(p.get("ADM0_A3"), p.get("ADM0_A3"))
        rows.append(
            {
                "adm0_a3": adm0,
                "iso3_eh": _clean(p.get("ISO_A3_EH")),
                "iso2": _clean(p.get("ISO_A2_EH")) or _clean(p.get("ISO_A2")),
                "m49": _clean(p.get("UN_A3")) or _clean(p.get("ISO_N3_EH")),
                "ne_name": p.get("NAME"),
                "ne_names": sorted({str(p[k]).strip() for k in NAME_FIELDS if _clean(p.get(k))}),
                "continent": p.get("CONTINENT"),
                "region_un": p.get("REGION_UN"),
                "subregion": p.get("SUBREGION"),
                "label_lat": p.get("LABEL_Y"),
                "label_lon": p.get("LABEL_X"),
                "ne_type": p.get("TYPE"),
                "fips": _clean(p.get("FIPS_10")),
            }
        )
    return pd.DataFrame(rows)


def match(ne: pd.DataFrame, iso3_codes: list[str]) -> pd.DataFrame:
    """One Natural Earth row per requested code: exact ADM0_A3 first, then ISO_A3_EH."""
    out = {}
    by_adm0 = {r.adm0_a3: r for r in ne.itertuples()}
    for code in iso3_codes:
        if code in by_adm0:
            out[code] = by_adm0[code]
    for r in ne.itertuples():
        if r.iso3_eh in iso3_codes and r.iso3_eh not in out:
            out[r.iso3_eh] = r
    rows = []
    for code, r in out.items():
        d = r._asdict()
        d.pop("Index", None)
        d["iso3"] = code
        rows.append(d)
    return pd.DataFrame(rows)
