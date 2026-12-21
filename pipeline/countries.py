"""The unified country list: codes, names, alternative names, pin-point, flag reference."""

from __future__ import annotations

import pandas as pd

from .config import REFERENCE_DIR


def load_entities(extra: tuple[str, ...] = ()) -> pd.DataFrame:
    ent = pd.read_csv(REFERENCE_DIR / "entities.csv", dtype=str, keep_default_na=False)
    keep = ent["include"].str.lower().eq("yes") | ent["iso3"].isin(extra)
    return ent[keep].reset_index(drop=True)


def match_iso3(df: pd.DataFrame, m49_to_iso: dict[str, str], name_to_iso: dict[str, str] | None, name_col: str):
    """Match numeric M49 codes first, then fall back to country names and aliases."""
    iso = df["m49"].map(m49_to_iso)
    if name_to_iso and name_col in df:
        iso = iso.fillna(df[name_col].astype(str).str.strip().str.lower().map(name_to_iso))
    return iso


def build(entities: pd.DataFrame, ne: pd.DataFrame, wb_countries: pd.DataFrame | None) -> list[dict]:
    aliases = pd.read_csv(REFERENCE_DIR / "aliases.csv", dtype=str)
    alias_map = aliases.groupby("iso3")["alias"].apply(list).to_dict()
    ne_by = {r["iso3"]: r for r in ne.to_dict("records")}
    wb_by = {} if wb_countries is None else {r["iso3"]: r for r in wb_countries.to_dict("records")}

    out = []
    for e in entities.to_dict("records"):
        code = e["iso3"]
        n = ne_by.get(code, {})
        w = wb_by.get(code, {})
        pin = None
        if n.get("label_lat") is not None and pd.notna(n.get("label_lat")):
            pin = {
                "lat": round(float(n["label_lat"]), 4),
                "lon": round(float(n["label_lon"]), 4),
                "kind": "label_point",
                "src": "natural_earth",
            }
        elif w.get("capital_lat") is not None and pd.notna(w.get("capital_lat")):
            pin = {
                "lat": round(float(w["capital_lat"]), 4),
                "lon": round(float(w["capital_lon"]), 4),
                "kind": "capital",
                "src": "worldbank",
                "flag": "capital_fallback",
            }
        names = set(n.get("ne_names") or []) | set(alias_map.get(code, []))
        if w.get("wb_name"):
            names.add(w["wb_name"])
        names.discard(e["name"])
        iso2 = n.get("iso2")
        out.append(
            {
                "iso3": code,
                "iso2": iso2,
                "m49": n.get("m49"),
                "name": e["name"],
                "aliases": sorted(names, key=str.lower),
                "un_status": e["un_status"],
                "continent": n.get("continent"),
                "region": n.get("region_un"),
                "subregion": n.get("subregion"),
                "capital": w.get("capital") if isinstance(w.get("capital"), str) and w.get("capital") else None,
                "pin": pin,
                "flag_icon": f"flag-icons/4x3/{iso2.lower()}.svg" if iso2 else None,
            }
        )
    return out
