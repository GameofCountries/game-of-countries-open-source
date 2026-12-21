"""Goods grouping (colour groups) and HS 4-digit labels.

Group items by HS chapter. Use curated labels for four-digit headings where available
and official HS text for the remaining headings.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from .config import HS_NOMENCLATURE_URLS, REFERENCE_DIR
from .download import cached_file


def load_groups(path: Path | None = None) -> pd.DataFrame:
    return pd.read_csv(path or REFERENCE_DIR / "goods_groups.csv", dtype=str)


def hs2_to_group(groups: pd.DataFrame) -> dict[str, str]:
    mapping = {}
    for r in groups.itertuples():
        for ch in range(int(r.hs2_from), int(r.hs2_to) + 1):
            mapping[f"{ch:02d}"] = r.group
    return mapping


def group_labels(groups: pd.DataFrame) -> dict[str, str]:
    return dict(zip(groups["group"], groups["label"], strict=False))


def load_hs_nomenclature(path: Path | None = None) -> pd.DataFrame:
    path = path or cached_file("hs", "harmonized-system.csv", HS_NOMENCLATURE_URLS)
    return pd.read_csv(path, dtype=str, keep_default_na=False)


def hs4_labels(nomenclature: pd.DataFrame, plain_path: Path | None = None) -> pd.DataFrame:
    hs4 = nomenclature[nomenclature["level"].astype(str).str.startswith("4")][["hscode", "description"]]
    hs4 = hs4.rename(columns={"hscode": "hs4", "description": "official_label"})
    plain = pd.read_csv(plain_path or REFERENCE_DIR / "hs4_plain_labels.csv", dtype=str)
    out = hs4.merge(plain, on="hs4", how="left")
    out["label"] = out["plain_label"].fillna(out["official_label"])
    return out


def hs2_labels(nomenclature: pd.DataFrame) -> dict[str, str]:
    """Official HS 2022 chapter names, keyed by the 2-digit code."""
    two = nomenclature[nomenclature["level"].astype(str).str.startswith("2")]
    return dict(zip(two["hscode"], two["description"], strict=False))


def to_hs4(flows: pd.DataFrame, groups: pd.DataFrame) -> pd.DataFrame:
    """Aggregate HS6 flows (iso3, hs6, value_usd) to HS4, with colour group."""
    df = flows.assign(hs4=flows["hs6"].str[:4])
    df = df.groupby(["iso3", "hs4"], as_index=False)["value_usd"].sum()
    df["group"] = df["hs4"].str[:2].map(hs2_to_group(groups)).fillna("other")
    return df


def hs6_labels(nomenclature: pd.DataFrame, trade: dict | None, wanted: set[str]) -> dict[str, str]:
    """Official HS 2022 text for the HS6 products shown, falling back to BACI's product file."""
    six = nomenclature[nomenclature["level"].astype(str).str.startswith("6")]
    labels = dict(zip(six["hscode"], six["description"], strict=False))
    if trade is not None:
        for code, desc in zip(trade["products"]["hs6"], trade["products"]["description"], strict=False):
            labels.setdefault(code, desc)
    return {c: labels[c] for c in sorted(wanted) if c in labels}
