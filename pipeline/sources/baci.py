"""CEPII BACI: reconciled bilateral trade in goods at HS 6-digit level.

Licence: Etalab Open Licence 2.0; cite BACI and CEPII with a link to the BACI page.
Units (BACI documentation): v = thousands of current USD, q = metric tons.
Exporter/importer codes are numeric and mapped to ISO alpha-3 with the
country_codes file shipped in the same archive.
"""

from __future__ import annotations

import io
import re
import zipfile
from pathlib import Path

import pandas as pd

from ..config import BuildConfig, baci_urls
from ..download import cached_file

# BACI codes relabelled as a country. The BACI FAQ ("Is there data for Taiwan?",
# https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/FAQ_BACI.html, read 12 Dec 2026): the UN does not publish trade
# statistics for Taiwan; code 490 "Other Asia, nes" (ISO-like code S19) is a good proxy, mostly Taiwan's trade
# with a few exceptions among reporting countries.
RELABEL = {"S19": ("TWN", "Taiwan")}
# Countries whose goods figures come from a relabelled BACI code: shown with a data note.
PROXY_NOTE = {"TWN": "BACI code 490, Other Asia, not elsewhere specified"}

# Display names for trading partners outside the country list, where BACI's own name is abbreviated or long.
# Use short names for Hong Kong and Macao and expand abbreviations for the remaining partners.
PARTNER_NAMES = {
    "HKG": "Hong Kong",
    "MAC": "Macao",
    "ATF": "French Southern Territories",
    "IOT": "British Indian Ocean Territory",
    "MNP": "Northern Mariana Islands",
    "SXM": "Sint Maarten",
    "CXR": "Christmas Island",
    "NFK": "Norfolk Island",
}


def fix_mojibake(s: str) -> str:
    """Undo UTF-8 text that was decoded as Latin-1 ("CuraÃ§ao" -> "Curaçao"); other text is returned unchanged."""
    if not re.search("[ÃÂ]", s):
        return s
    try:
        return s.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return s


def partner_name(iso3: str, baci_name: str) -> str:
    """How a partner outside the country list is named in the profiles."""
    if iso3 in PARTNER_NAMES:
        return PARTNER_NAMES[iso3]
    name = fix_mojibake(baci_name)
    name = re.sub(r"\bIsds\b", "Islands", name)
    return re.sub(r"^Br\. ", "British ", name)


def archive_path(cfg: BuildConfig) -> Path:
    # A cached or manually supplied archive must match the release in the credit.
    return cached_file("baci", f"BACI_{cfg.baci_hs}_V{cfg.baci_release}.zip", baci_urls(cfg))


def _member(names: list[str], pattern: str) -> str:
    hits = [n for n in names if re.search(pattern, Path(n).name, flags=re.IGNORECASE)]
    if not hits:
        raise FileNotFoundError(f"No file matching {pattern!r} in BACI archive: {names[:20]}")
    return sorted(hits)[-1]


def _col(df: pd.DataFrame, *candidates: str) -> str:
    lower = {c.lower().strip(): c for c in df.columns}
    for cand in candidates:
        if cand in lower:
            return lower[cand]
    raise KeyError(f"None of {candidates} in columns {list(df.columns)}")


def read_country_codes(zf: zipfile.ZipFile) -> pd.DataFrame:
    name = _member(zf.namelist(), r"^country_codes.*\.csv$")
    df = pd.read_csv(zf.open(name), dtype=str, keep_default_na=False, encoding="utf-8")
    code = _col(df, "country_code", "code")
    iso3 = _col(df, "country_iso3", "iso_3digit_alpha", "iso3")
    nm = _col(df, "country_name", "country_name_full", "name")
    out = pd.DataFrame(
        {"baci_code": df[code].astype(int), "iso3": df[iso3].str.strip().str.upper(), "baci_name": df[nm]}
    )
    return relabel(out)


def relabel(codes: pd.DataFrame) -> pd.DataFrame:
    """Apply RELABEL, unless the archive already has a row with the target code (then nothing is changed)."""
    codes = codes.copy()
    for old, (new, name) in RELABEL.items():
        hit = codes["iso3"].eq(old)
        if hit.any() and not codes["iso3"].eq(new).any():
            codes.loc[hit, "iso3"] = new
            codes.loc[hit, "baci_name"] = name
    return codes


def read_product_codes(zf: zipfile.ZipFile) -> pd.DataFrame:
    name = _member(zf.namelist(), r"^product_codes.*\.csv$")
    df = pd.read_csv(zf.open(name), dtype=str, keep_default_na=False, encoding="utf-8")
    code = _col(df, "code", "k", "hs6")
    desc = _col(df, "description", "desc")
    return pd.DataFrame({"hs6": df[code].str.zfill(6), "description": df[desc]})


def read_year(zf: zipfile.ZipFile, year: int) -> pd.DataFrame:
    name = _member(zf.namelist(), rf"^BACI_.*_Y{year}_V\d+\.csv$")
    with zf.open(name) as fh:
        df = pd.read_csv(
            io.TextIOWrapper(fh, encoding="utf-8"),
            usecols=["t", "i", "j", "k", "v"],
            dtype={"t": "int16", "i": "int32", "j": "int32", "k": str, "v": "float64"},
        )
    df["k"] = df["k"].str.strip().str.zfill(6)
    return df


def aggregate(trade: pd.DataFrame, codes: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Exports by exporter and HS6, imports by importer and HS6, values in USD."""
    code_to_iso = dict(zip(codes["baci_code"], codes["iso3"], strict=False))
    exp = trade.groupby(["i", "k"], as_index=False)["v"].sum()
    imp = trade.groupby(["j", "k"], as_index=False)["v"].sum()
    exp = pd.DataFrame({"iso3": exp["i"].map(code_to_iso), "hs6": exp["k"], "value_usd": exp["v"] * 1000.0})
    imp = pd.DataFrame({"iso3": imp["j"].map(code_to_iso), "hs6": imp["k"], "value_usd": imp["v"] * 1000.0})
    return exp.dropna(subset=["iso3"]), imp.dropna(subset=["iso3"])


def bilateral_totals(trade: pd.DataFrame, codes: pd.DataFrame) -> pd.DataFrame:
    """Total goods trade per exporter-importer pair, USD, with BACI names for partners outside the list."""
    pairs = trade.groupby(["i", "j"], as_index=False)["v"].sum()
    iso = dict(zip(codes["baci_code"], codes["iso3"], strict=False))
    name = dict(zip(codes["baci_code"], codes["baci_name"], strict=False))
    return pd.DataFrame(
        {
            "exporter": pairs["i"].map(iso),
            "importer": pairs["j"].map(iso),
            "exporter_name": pairs["i"].map(name),
            "importer_name": pairs["j"].map(name),
            "value_usd": pairs["v"] * 1000.0,
        }
    ).dropna(subset=["exporter", "importer"])


def load(cfg: BuildConfig, path: Path | None = None):
    path = path or archive_path(cfg)
    with zipfile.ZipFile(path) as zf:
        codes = read_country_codes(zf)
        products = read_product_codes(zf)
        trade = read_year(zf, cfg.year)
    raw_total_usd = float(trade["v"].sum() * 1000.0)
    exports, imports = aggregate(trade, codes)
    partners = bilateral_totals(trade, codes)
    return {
        "exports": exports,
        "imports": imports,
        "codes": codes,
        "products": products,
        "partners": partners,
        "raw_total_usd": raw_total_usd,
        "archive": Path(path).name,
    }
