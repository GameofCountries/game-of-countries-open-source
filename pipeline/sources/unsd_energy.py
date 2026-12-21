"""Electricity's share of final energy consumption from UNdata Energy Balances."""

from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree

from ..download import cached_file

# Both commodities within the same transaction, measured in terajoules.
URL = "https://data.un.org/legacy/ws/rest/data/DF_UNDATA_ENERGYBALANCE/.B07_EL+B09_TE.B25_FEC.."
# Energy balance areas that differ from the game's M49 codes.
AREAS = {
    "251": ("FRA", "France and Monaco"),
    "382": ("ITA", "Italy and San Marino"),
    "412": ("XKX", None),
    "579": ("NOR", "Norway, Svalbard and Jan Mayen"),
    "757": ("CHE", "Switzerland and Liechtenstein"),
}


def load(year: int, m49_to_iso: dict[str, str], codes: set[str]) -> dict:
    # Preserve the ten-year comparison even if the latest complete year is earlier.
    path = cached_file(
        "unsd_energy", f"final_{year - 20}_{year}.xml", [URL], {"startPeriod": year - 20, "endPeriod": year}
    )
    return parse(path, year, m49_to_iso, codes)


def parse(path: Path, year: int, m49_to_iso: dict[str, str], codes: set[str]) -> dict:
    pairs = defaultdict(dict)
    for series in ElementTree.parse(path).findall(".//{*}Series"):
        key = {v.attrib["id"]: v.attrib["value"] for v in series.findall("{*}SeriesKey/{*}Value")}
        area = key["REF_AREA"]
        if key["TRANSACTION"] != "B25_FEC" or key["UNIT"] != "HSO":
            continue
        for obs in series.findall("{*}Obs"):
            y = int(obs.find("{*}ObsDimension").attrib["value"])
            attrs = {v.attrib["id"]: v.attrib["value"] for v in obs.findall("{*}Attributes/{*}Value")}
            if y > year or attrs.get("UNIT_MULT") != "0":
                continue
            value = float(obs.find("{*}ObsValue").attrib["value"])
            pairs[area, y][key["COMMODITY"]] = value, attrs.get("ESTIMATE") == "Y"

    shares = defaultdict(dict)
    for (area, y), pair in pairs.items():
        if "B07_EL" not in pair or "B09_TE" not in pair:
            continue
        electricity, est_el = pair["B07_EL"]
        total, est_total = pair["B09_TE"]
        if total > 0 and 0 <= electricity <= total:
            estimated = None
            if est_el:
                estimated = "both" if est_total else "electricity"
            elif est_total:
                estimated = "total"
            shares[area][y] = 100 * electricity / total, estimated

    out = {}
    for area, values in shares.items():
        iso, scope = AREAS.get(area, (m49_to_iso.get(area), None))
        latest = max(values)
        if iso not in codes or latest < year - 10:
            continue
        share, estimated = values[latest]
        block = {
            "src": "unsd_energy",
            "year": latest,
            "flag": None if latest == year else "other_year",
            "pct": round(share, 3),
            "estimated": estimated is not None,
        }
        if estimated:
            block["estimated_inputs"] = estimated
        if scope:
            block["area"] = scope
        if latest - 10 in values:
            base, base_estimated = values[latest - 10]
            block["change_pp"] = round(share - base, 3)
            block["base_estimated"] = base_estimated is not None
            if base_estimated:
                block["base_estimated_inputs"] = base_estimated
        out[iso] = block
    if not out:
        raise ValueError("No matching UNdata final energy balances")
    return out
