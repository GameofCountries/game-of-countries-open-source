"""Names shown for trading partners and map areas outside the country list."""

import json

from pipeline.config import ROOT
from pipeline.sources.baci import fix_mojibake, partner_name
from pipeline.world import NE_LABELS


def test_mojibake_is_undone_and_plain_text_kept():
    assert fix_mojibake("CuraÃ§ao") == "Curaçao"
    assert fix_mojibake("Saint BarthÃ©lemy") == "Saint Barthélemy"
    assert fix_mojibake("Türkiye") == "Türkiye"
    assert fix_mojibake("Aruba") == "Aruba"


def test_partner_names_are_short_and_spelled_out():
    assert partner_name("HKG", "China, Hong Kong SAR") == "Hong Kong"
    assert partner_name("MAC", "China, Macao SAR") == "Macao"
    assert partner_name("CYM", "Cayman Isds") == "Cayman Islands"
    assert partner_name("VGB", "Br. Virgin Isds") == "British Virgin Islands"
    assert partner_name("CUW", "CuraÃ§ao") == "Curaçao"


def test_committed_outputs_use_the_display_names():
    out = ROOT / "data" / "out" / "2024"
    names = json.loads((out / "partners.json").read_text("utf-8"))["_names"]
    assert all("Ã" not in n and "Isds" not in n and "SAR" not in n for n in names.values())
    world = json.loads((out / "world.json").read_text("utf-8"))["c"]
    assert not {m["n"] for m in world.values()} & set(NE_LABELS)
