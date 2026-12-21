"""Great-circle distance and rhumb-line bearing between pin-points.

Reference implementation for the game: the front end must give the same results
(tests/test_geo.py holds the shared test cases).
"""

from __future__ import annotations

import math

EARTH_RADIUS_KM = 6371.0088  # IUGG mean radius
COMPASS_16 = [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
]


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Haversine distance on a sphere."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Constant compass heading from guess to answer, taking the shorter way around Earth."""
    east = math.radians(math.remainder(lon2 - lon1, 360))
    north = math.asinh(math.tan(math.radians(lat2))) - math.asinh(math.tan(math.radians(lat1)))
    return (math.degrees(math.atan2(east, north)) + 360.0) % 360.0


def compass(bearing: float) -> str:
    return COMPASS_16[int((bearing % 360) / 22.5 + 0.5) % 16]
