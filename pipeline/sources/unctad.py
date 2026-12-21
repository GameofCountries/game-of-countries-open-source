"""UNCTADstat "Services (BPM6): Exports and imports by service category" (US.TradeServCatTotal).

Licence CC BY 3.0 IGO. Cite "United Nations Trade and Development Data Hub".
Compiled jointly with the WTO. Check whether additional WTO terms apply before redistribution.

The parser finds columns by name and reports missing headers.
"""

from __future__ import annotations

import os
import re
import zipfile
from pathlib import Path

import pandas as pd

from ..config import UNCTAD_BULK_URLS
from ..download import cached_file, find_manual

# EBOPS 2010 main components, matched on the whole label after normalisation (lower case,
# punctuation removed), so sub-categories never match a main component. "n.i.e." variants are
# listed one by one: the source has both "Other business services" (the main component) and
# "Other business services n.i.e." (a sub-item), so they cannot be stripped globally.
MAIN_LABELS = {
    "total": ["services", "total services"],
    "manufacturing_services": ["manufacturing services on physical inputs owned by others"],
    "maintenance_repair": ["maintenance and repair services n i e", "maintenance and repair services"],
    "transport": ["transport"],
    "travel": ["travel"],
    "construction": ["construction"],
    "insurance_pension": ["insurance and pension services"],
    "financial": ["financial services"],
    "ip_charges": [
        "charges for the use of intellectual property n i e",
        "charges for the use of intellectual property",
    ],
    "telecom_computer_info": ["telecommunications computer and information services"],
    "other_business": ["other business services"],
    "personal_cultural": ["personal cultural and recreational services"],
    "government": ["government goods and services n i e", "government goods and services"],
}
MAIN_CATEGORIES = [k for k in MAIN_LABELS if k != "total"]
# EBOPS 2010 codes used by UNCTADstat for the same components (preferred when the file has codes).
MAIN_CODES = {
    "S": "total",
    "SA": "manufacturing_services",
    "SB": "maintenance_repair",
    "SC": "transport",
    "SD": "travel",
    "SE": "construction",
    "SF": "insurance_pension",
    "SG": "financial",
    "SH": "ip_charges",
    "SI": "telecom_computer_info",
    "SJ": "other_business",
    "SK": "personal_cultural",
    "SL": "government",
}


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(s).strip().lower()).strip("_")


def normalise_label(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(label).lower()).strip()


_LOOKUP = {lab: key for key, labs in MAIN_LABELS.items() for lab in labs}


def category_key(label: str) -> str | None:
    return _LOOKUP.get(normalise_label(label))


def path() -> Path:
    manual = find_manual("unctad", ("*TradeServCat*.csv", "*TradeServCat*.7z", "*TradeServCat*.zip", "*.csv"))
    if manual:
        return manual
    params = {"fileType": "csv"}
    if os.environ.get("CG_UNCTAD_KEY"):
        params["subscription-key"] = os.environ["CG_UNCTAD_KEY"]
    return cached_file("unctad", "US_TradeServCatTotal.download", UNCTAD_BULK_URLS, params=params)


def _read_any(p: Path) -> pd.DataFrame:
    head = Path(p).read_bytes()[:6]
    if head.startswith(b"7z\xbc\xaf"):
        import tempfile

        import py7zr

        # extractall works across py7zr versions (readall was removed in 1.0).
        with tempfile.TemporaryDirectory() as tmp, py7zr.SevenZipFile(p) as z:
            z.extractall(path=tmp)
            csv = next(Path(tmp).rglob("*.csv"))
            return pd.read_csv(csv, low_memory=False, encoding="utf-8-sig")
    if head.startswith(b"PK"):
        with zipfile.ZipFile(p) as zf:
            name = next(n for n in zf.namelist() if n.lower().endswith(".csv"))
            return pd.read_csv(zf.open(name), low_memory=False)
    return pd.read_csv(p, low_memory=False, encoding="utf-8-sig")


def parse(p: Path, year: int, lookback: int = 3) -> pd.DataFrame:
    """Rows for the reference year and up to `lookback` earlier years (for the other_year fallback)."""
    raw = _read_any(p)
    raw.columns = [_norm(c) for c in raw.columns]
    cols = list(raw.columns)

    def find(pred, what):
        hit = next((c for c in cols if pred(c)), None)
        if hit is None:
            raise KeyError(f"UNCTAD file: no {what} column in {cols}")
        return hit

    year_col = find(lambda c: c in ("year", "period"), "year")
    econ_col = find(lambda c: c == "economy", "economy code")
    econ_label = next((c for c in cols if c == "economy_label"), None)
    flow_col = next((c for c in cols if c == "flow_label"), None) or find(lambda c: c == "flow", "flow")
    cat_col = next((c for c in cols if c == "category_label"), None) or find(lambda c: c == "category", "category")
    val_col = find(
        # Seen as "Millions of US$ at current prices" in the bulk file (Dec 2026).
        lambda c: (
            "million" in c and ("dollar" in c or "us" in c.split("_")) and "footnote" not in c and "missing" not in c
        ),
        "US dollars value",
    )
    note_cols = [c for c in cols if c.startswith(val_col) and c != val_col]

    years = pd.to_numeric(raw[year_col], errors="coerce")
    df = raw[(years <= year) & (years >= year - lookback)].copy()
    notes = (
        df[note_cols].astype("string").fillna("").agg(" ".join, axis=1) if note_cols else pd.Series("", index=df.index)
    )
    out = pd.DataFrame(
        {
            "year": pd.to_numeric(df[year_col]).astype(int),
            "m49": df[econ_col].astype(str).str.strip().str.zfill(3),
            "economy_label": df[econ_label] if econ_label else None,
            "flow": df[flow_col].astype(str).str.strip().str.lower(),
            "category": df[cat_col].map(category_key),
            "category_label": df[cat_col],
            "value_usd": pd.to_numeric(df[val_col], errors="coerce") * 1e6,
            "estimated": notes.str.contains("estimat", case=False, regex=False),
            "note": notes.str.strip(),
        }
    )
    code_col = "category" if cat_col != "category" and "category" in cols else None
    out["category_code"] = df[code_col].astype(str).str.strip() if code_col else None
    out["parent"] = None
    if code_col:
        # EBOPS codes seen in the file (Dec 2026): S total, SA..SL main components, one more
        # character for the next level (SC1 Sea transport, SI2 Computer services, SJ1 R&D ...).
        out["category"] = out["category_code"].map(MAIN_CODES)
        is_detail = (
            out["category_code"].str.len().eq(3)
            & out["category_code"].str[:2].isin([c for c, k in MAIN_CODES.items() if k != "total"])
            & ~out["category_label"].astype(str).str.contains("(ALT)", regex=False)
        )
        out.loc[is_detail, "parent"] = out.loc[is_detail, "category_code"].str[:2].map(MAIN_CODES)
    out = out[out["flow"].isin(["exports", "imports"])]
    labels = out[["category_code", "category_label"]].drop_duplicates()
    out.attrs["category_labels"] = sorted(
        f"{c} | {lab}" for c, lab in zip(labels["category_code"], labels["category_label"], strict=False)
    )
    main = out[out["category"].notna()]
    dup = main.duplicated(["m49", "flow", "year", "category"], keep=False)
    if dup.any():
        sample = main.loc[dup, ["m49", "year", "flow", "category", "category_label"]].head(10).to_dict("records")
        raise ValueError(f"UNCTAD: several rows map to one main category: {sample}")
    out = out[out["category"].notna() | out["parent"].notna()]
    out.attrs["flag_columns"] = note_cols
    out.attrs["detail_labels"] = dict(
        zip(
            out.loc[out["parent"].notna(), "category_code"],
            out.loc[out["parent"].notna(), "category_label"],
            strict=True,
        )
    )
    return out


def load(year: int) -> pd.DataFrame:
    return parse(path(), year)


def list_labels(p: Path) -> list[str]:
    """Distinct category code and label pairs in the file, for the build metadata."""
    raw = _read_any(p)
    raw.columns = [_norm(c) for c in raw.columns]
    code = raw["category"].astype(str) if "category" in raw else ""
    label = raw["category_label"] if "category_label" in raw else raw["category"]
    return sorted(set(code + " | " + label.astype(str)))
