from pipeline import download
from pipeline.config import BuildConfig
from pipeline.credits import sources_meta
from pipeline.sources import baci


def test_baci_credit_names_release_and_month():
    credit = sources_meta(BuildConfig(year=2024, baci_release="202601"))["baci"]["credit"]
    assert credit.endswith("version 202601 (January 2026)")


def test_baci_credit_without_a_dated_release():
    credit = sources_meta(BuildConfig(year=2024, baci_release="latest"))["baci"]["credit"]
    assert credit.endswith("version latest")


def test_cached_trade_archive_matches_the_credited_release(tmp_path, monkeypatch):
    monkeypatch.setattr(download, "RAW_DIR", tmp_path)
    folder = tmp_path / "baci"
    folder.mkdir()
    for release in ("202501", "202601"):
        (folder / f"BACI_HS22_V{release}.zip").write_bytes(b"fixture")
    cfg = BuildConfig(baci_release="202501", baci_hs="HS22")
    assert baci.archive_path(cfg).name == "BACI_HS22_V202501.zip"
