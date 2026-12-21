import math

import pytest

from pipeline.geo import bearing_deg, compass, distance_km

# Shared cases for the front-end implementation. Expected values are computed with the
# haversine formula on a sphere of radius 6371.0088 km; tolerances allow 0.1 km / 0.1 deg.
CASES = [
    # (lat1, lon1, lat2, lon2, km, bearing)
    (0, 0, 0, 90, 10007.557, 90.0),
    (0, 0, 90, 0, 10007.557, 0.0),
    (0, 0, 0, -90, 10007.557, 270.0),
    (0, 0, -45, 0, 5003.779, 180.0),
    (47.0868, 19.4479, 23.92, -102.2894, 10201.582, 256.664),  # Hungary to Mexico
    (60, -60, 60, 60, 5706.288, 90.0),  # same latitude
]


@pytest.mark.parametrize("lat1,lon1,lat2,lon2,km,brg", CASES)
def test_distance_and_bearing(lat1, lon1, lat2, lon2, km, brg):
    assert distance_km(lat1, lon1, lat2, lon2) == pytest.approx(km, abs=0.1)
    assert bearing_deg(lat1, lon1, lat2, lon2) == pytest.approx(brg, abs=0.1)


def test_symmetry_and_zero():
    a, b = (48.85, 2.35), (40.42, -3.70)
    assert distance_km(*a, *b) == pytest.approx(distance_km(*b, *a))
    assert distance_km(*a, *a) == 0


def test_paris_madrid_plausible():
    # Paris to Madrid is roughly 1,050 km by great circle, heading south-west.
    d = distance_km(48.8566, 2.3522, 40.4168, -3.7038)
    assert 1000 < d < 1100
    assert compass(bearing_deg(48.8566, 2.3522, 40.4168, -3.7038)) in {"SW", "SSW"}


def test_antimeridian():
    # Crossing 180 degrees must take the short way.
    assert distance_km(0, 179, 0, -179) == pytest.approx(2 * math.pi * 6371.0088 * 2 / 360, abs=0.1)
    assert bearing_deg(0, 179, 0, -179) == pytest.approx(90.0, abs=0.01)


def test_compass_boundaries():
    assert compass(0) == "N"
    assert compass(359) == "N"
    assert compass(11.24) == "N"
    assert compass(11.26) == "NNE"
    assert compass(180) == "S"
