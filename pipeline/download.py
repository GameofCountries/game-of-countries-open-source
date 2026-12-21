"""Cached downloads with a manual-drop fallback.

A raw file is looked up in data/raw/<source>/ first. If it is absent, each
candidate URL is tried in order. If every URL fails, the error names the folder
where a manually downloaded copy can be placed.
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

import requests

from .config import EIA_PROBES, RAW_DIR

log = logging.getLogger(__name__)
USER_AGENT = "country-game-data-pipeline/0.1"


class SourceUnavailable(RuntimeError):
    pass


def request_headers(url: str) -> dict[str, str]:
    """Identify the project and request the published CSV format for EIA downloads."""
    if url in EIA_PROBES.values():
        return {
            "User-Agent": f"{USER_AGENT} (+https://gameofcountries.org/)",
            "Accept": "text/csv, application/octet-stream",
        }
    return {"User-Agent": USER_AGENT}


def cached_file(source: str, filename: str, urls: list[str], params: dict | None = None) -> Path:
    folder = RAW_DIR / source
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / filename
    if target.exists() and target.stat().st_size > 0:
        return target
    errors = []
    for url in urls:
        try:
            log.info("downloading %s", url)
            with requests.get(url, params=params, stream=True, timeout=600, headers=request_headers(url)) as r:
                r.raise_for_status()
                tmp = target.with_suffix(target.suffix + ".part")
                with open(tmp, "wb") as fh:
                    for chunk in r.iter_content(chunk_size=1 << 20):
                        fh.write(chunk)
                os.replace(tmp, target)
            return target
        except Exception as exc:  # noqa: BLE001 - report every candidate
            errors.append(f"{url}: {exc}")
    raise SourceUnavailable(
        f"Could not download {source}/{filename}. Tried:\n  "
        + "\n  ".join(errors)
        + f"\nPlace the file by hand at {target} and re-run."
    )


def find_manual(source: str, patterns: tuple[str, ...]) -> Path | None:
    folder = RAW_DIR / source
    if not folder.exists():
        return None
    for pattern in patterns:
        hits = sorted(folder.glob(pattern))
        if hits:
            return hits[-1]
    return None
