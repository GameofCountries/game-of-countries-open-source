"""UN World Population Prospects 2024: population by five-year age group and sex (medium variant).

The UN CSV catalogue covers both age-group filenames under CC BY 3.0 IGO (see docs/DATA-NOTICE.md).
Values in the file are thousands.

Fallback: World Bank indicators SP.POP.<band>.FE.5Y / .MA.5Y (share of the female / male population
by five-year band, 80+ as the top band) times SP.POP.TOTL.FE.IN / .MA.IN. The World Bank series are
themselves based on WPP; the block's src says which was used.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from ..config import WPP_AGE5_URLS
from ..download import cached_file, find_manual

WB_BANDS = [f"{a:02d}{a + 4:02d}" for a in range(0, 80, 5)] + ["80UP"]


def path() -> Path:
    manual = find_manual("wpp", ("*PopulationByAge5GroupSex*.csv*", "*Age5*.csv*"))
    return manual or cached_file("wpp", "WPP2024_PopulationByAge5GroupSex_Medium.csv.gz", WPP_AGE5_URLS)


def band_label(start: int, span: int | None) -> str:
    if span is None or span < 0 or span >= 100:
        return f"{start}+"
    return f"{start}-{start + span - 1}"


def parse(p: Path, year: int) -> pd.DataFrame:
    """iso3, band, start, male, female (persons) for `year`, countries only."""
    want = ["ISO3_code", "LocTypeName", "Time", "AgeGrp", "AgeGrpStart", "AgeGrpSpan", "PopMale", "PopFemale"]
    frames = []
    reader = pd.read_csv(p, usecols=lambda c: c in want, chunksize=500_000, low_memory=False, encoding="latin-1")
    for chunk in reader:
        chunk = chunk[(chunk["Time"] == year) & chunk["ISO3_code"].notna()]
        if "LocTypeName" in chunk:
            chunk = chunk[chunk["LocTypeName"].astype(str).str.contains("Country", case=False)]
        frames.append(chunk)
    df = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=want)
    if df.empty:
        raise ValueError(f"{p}: no country rows for {year}")
    span = df["AgeGrpSpan"] if "AgeGrpSpan" in df else pd.Series([5] * len(df))
    out = pd.DataFrame(
        {
            "iso3": df["ISO3_code"].astype(str),
            "start": df["AgeGrpStart"].astype(int),
            "band": [band_label(int(s), int(w)) for s, w in zip(df["AgeGrpStart"], span, strict=True)],
            "male": df["PopMale"].astype(float) * 1000,
            "female": df["PopFemale"].astype(float) * 1000,
        }
    )
    return out.sort_values(["iso3", "start"]).reset_index(drop=True)


def from_worldbank(values: pd.DataFrame) -> pd.DataFrame:
    """Same layout as parse(), from World Bank band shares (fields pyr_<sex>_<band>) and sex totals."""
    rows = []
    for iso3, g in values.groupby("iso3"):
        v = dict(zip(g["field"], g["value"], strict=True))
        yr = dict(zip(g["field"], g["year"], strict=True))
        tot_m, tot_f = v.get("pop_male"), v.get("pop_female")
        if not tot_m or not tot_f:
            continue
        for b in WB_BANDS:
            sm, sf = v.get(f"pyr_male_{b}"), v.get(f"pyr_female_{b}")
            if sm is None or sf is None:
                break
            start = int(b[:2])
            rows.append(
                {
                    "iso3": iso3,
                    "start": start,
                    "band": f"{start}+" if b.endswith("UP") else f"{start}-{start + 4}",
                    "male": sm / 100 * tot_m,
                    "female": sf / 100 * tot_f,
                    "year": int(yr.get("pop_male")),
                }
            )
        else:
            continue
        rows = [r for r in rows if r["iso3"] != iso3]  # incomplete bands: drop the country
    return pd.DataFrame(rows, columns=["iso3", "start", "band", "male", "female", "year"])


def worldbank_codes() -> dict[str, str]:
    codes = {"pop_male": "SP.POP.TOTL.MA.IN", "pop_female": "SP.POP.TOTL.FE.IN"}
    for b in WB_BANDS:
        codes[f"pyr_male_{b}"] = f"SP.POP.{b}.MA.5Y"
        codes[f"pyr_female_{b}"] = f"SP.POP.{b}.FE.5Y"
    return codes
