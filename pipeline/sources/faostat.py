"""FAOSTAT Land Cover (domain LC): area of 14 land cover classes per country, from satellite products.

CC BY 4.0 with FAO Statistical Database Terms of Use. Update the year and access date in
pipeline/credits.py at refresh. The bulk file is located through FAOSTAT's dataset index
(datasets_E.xml); a fixed file name is tried as a fallback, and a manually placed zip is accepted.

The domain has one element per satellite product ("Area from MODIS", "Area from CCI_LC", "Area from
CGLS", "Area from WorldCover"), each with its own years. One product is used for every country, so the
classes mean the same thing everywhere; the choice is recorded in the output.
"""

from __future__ import annotations

import io
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pandas as pd

from ..config import FAOSTAT_BULK_BASE, FAOSTAT_INDEX_URLS, FAOSTAT_LC_FILES
from ..download import cached_file, find_manual

# FAOSTAT item -> display class. Coastal water and intertidal areas are not land and are left out.
CLASS_OF = {
    "tree-covered areas": "tree_cover",
    "mangroves": "tree_cover",
    "shrub-covered areas": "shrub_grass",
    "grassland": "shrub_grass",
    "shrubs and/or herbaceous vegetation, aquatic or regularly flooded": "shrub_grass",
    "herbaceous crops": "cropland",
    "woody crops": "cropland",
    "multiple or layered crops": "cropland",
    "sparsely natural vegetated areas": "barren_sparse",
    "terrestrial barren land": "barren_sparse",
    "permanent snow and glaciers": "snow_ice",
    "inland water bodies": "inland_water",
    "artificial surfaces (including urban and associated areas)": "built_up",
}
CLASSES = ["tree_cover", "shrub_grass", "cropland", "barren_sparse", "snow_ice", "inland_water", "built_up"]
EXCLUDED_ITEMS = {"coastal water bodies and intertidal areas"}
# Preference when several products reach the same latest year with enough countries.
PRODUCT_PREFERENCE = ["Area from CCI_LC", "Area from MODIS", "Area from WorldCover", "Area from CGLS"]


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", str(s).strip().lower())


def class_of(item: str) -> str | None:
    n = _norm(item)
    if n in CLASS_OF:
        return CLASS_OF[n]
    if n.startswith("artificial surfaces"):
        return "built_up"
    return None


def locate_bulk_file(index_path: Path) -> str | None:
    """FileLocation of the Land Cover dataset in FAOSTAT's datasets_E.xml, or None."""
    root = ET.fromstring(Path(index_path).read_bytes())
    for ds in root.iter():
        fields = {child.tag.lower(): (child.text or "").strip() for child in ds}
        code = fields.get("datasetcode", "")
        name = fields.get("datasetname", "")
        if code.upper() == "LC" or "land cover" in name.lower():
            loc = fields.get("filelocation")
            if loc:
                return loc
    return None


def path() -> Path:
    manual = find_manual("faostat", ("*LandCover*.zip", "*Land_Cover*.zip", "*LandCover*.csv"))
    if manual:
        return manual
    from ..download import RAW_DIR

    cached = RAW_DIR / "faostat" / "faostat_land_cover.zip"
    if cached.exists() and cached.stat().st_size > 0:
        return cached
    urls = []
    try:
        loc = locate_bulk_file(cached_file("faostat", "datasets_E.xml", FAOSTAT_INDEX_URLS))
        if loc:
            urls.append(loc)
    except Exception:  # noqa: BLE001 - fall back to the fixed names
        pass
    urls += [f"{FAOSTAT_BULK_BASE}/{name}" for name in FAOSTAT_LC_FILES]
    return cached_file("faostat", "faostat_land_cover.zip", urls)


def _read(p: Path) -> pd.DataFrame:
    if str(p).lower().endswith(".zip"):
        with zipfile.ZipFile(p) as zf:
            names = [n for n in zf.namelist() if n.lower().endswith(".csv")]
            main = [n for n in names if "all_data" in n.lower() and "flag" not in n.lower()] or names
            data = zf.read(sorted(main, key=len)[0])
        return pd.read_csv(io.BytesIO(data), encoding="latin-1", low_memory=False)
    return pd.read_csv(p, encoding="latin-1", low_memory=False)


def _wide_to_long(df: pd.DataFrame) -> pd.DataFrame:
    """Accept the wide bulk layout (Y2001, Y2001F, ... columns) as well as the normalized one."""
    if any(c.lower() == "year" for c in df.columns):
        return df
    ycols = [c for c in df.columns if re.fullmatch(r"Y\d{4}", str(c))]
    if not ycols:
        return df
    ids = [c for c in df.columns if not re.fullmatch(r"Y\d{4}[A-Z]?", str(c))]
    long = df.melt(id_vars=ids, value_vars=ycols, var_name="Year", value_name="Value")
    long["Year"] = long["Year"].str[1:]
    return long


def parse(p: Path) -> pd.DataFrame:
    """Long table: m49, area, product, year, item, cls, area_kha, flag."""
    df = _wide_to_long(_read(p))
    cols = {c.lower(): c for c in df.columns}
    m49_col = cols.get("area code (m49)") or cols.get("m49 code")
    need = ["area", "item", "element", "year", "value"]
    missing = [c for c in need if c not in cols]
    if missing or not m49_col:
        raise ValueError(f"{p}: unexpected FAOSTAT layout, columns {list(df.columns)[:20]}")
    out = pd.DataFrame(
        {
            "m49": df[m49_col].astype(str).str.replace("'", "", regex=False).str.strip(),
            "area": df[cols["area"]].astype(str),
            "product": df[cols["element"]].astype(str).str.strip(),
            "year": pd.to_numeric(df[cols["year"]], errors="coerce"),
            "item": df[cols["item"]].astype(str),
            "area_kha": pd.to_numeric(df[cols["value"]], errors="coerce"),
            "flag": df[cols["flag"]].astype(str) if "flag" in cols else "",
        }
    )
    if "unit" in cols:
        units = set(df[cols["unit"]].astype(str).str.lower().unique())
        out.attrs["units"] = sorted(units)
    out["cls"] = out["item"].map(class_of)
    unknown = sorted(set(out.loc[out["cls"].isna(), "item"].map(_norm)) - EXCLUDED_ITEMS)
    out.attrs["unmapped_items"] = unknown
    out = out.dropna(subset=["year", "area_kha"])
    out["year"] = out["year"].astype(int)
    out["m49"] = out["m49"].map(lambda x: f"{int(x):03d}" if x.isdigit() else None)
    return out[out["product"].str.lower().str.startswith("area")].reset_index(drop=True)


def choose_product(df: pd.DataFrame, year: int, min_countries: int = 150) -> tuple[str, int]:
    """The product and year to use: the latest year <= `year` covered for at least `min_countries`."""
    d = df[(df["year"] <= year) & df["cls"].notna()]
    cover = d.groupby(["product", "year"])["m49"].nunique().reset_index(name="n")
    ok = cover[cover["n"] >= min_countries]
    if ok.empty:
        ok = cover
    best_year = int(ok["year"].max())
    cands = ok[ok["year"] == best_year]
    # Widest coverage first, then the stated preference.
    ranked = sorted(
        zip(cands["product"], cands["n"], strict=True),
        key=lambda pn: (-pn[1], PRODUCT_PREFERENCE.index(pn[0]) if pn[0] in PRODUCT_PREFERENCE else 99),
    )
    return ranked[0][0], best_year


def inventory(df: pd.DataFrame) -> dict:
    """Countries covered per product and year, for meta.json."""
    cover = df[df["cls"].notna()].groupby(["product", "year"])["m49"].nunique()
    out: dict = {}
    for (prod, yr), n in cover.items():
        out.setdefault(prod, {})[str(yr)] = int(n)
    return out
