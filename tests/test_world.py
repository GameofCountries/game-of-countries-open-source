import pytest

from pipeline import world


def square(lon, lat, size):
    return [[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]


def feature(adm0, name, rings, label, eh=None, kind="Polygon"):
    return {
        "type": "Feature",
        "properties": {
            "ADM0_A3": adm0,
            "ISO_A3_EH": eh or adm0,
            "NAME": name,
            "LABEL_X": label[0],
            "LABEL_Y": label[1],
            "LABELRANK": 2,
        },
        "geometry": {"type": kind, "coordinates": rings},
    }


def test_projection_frame():
    assert world.project(-180, 0)[0] == pytest.approx(0, abs=1e-9)
    assert world.project(180, 0)[0] == pytest.approx(world.WIDTH)
    assert world.project(0, 90)[1] == pytest.approx(0, abs=1e-9)
    assert world.project(0, -90)[1] == pytest.approx(world.HEIGHT)
    # Equal Earth's width-to-height ratio is about 2.05.
    assert world.WIDTH / world.HEIGHT == pytest.approx(2.0546, abs=0.001)


def test_simplify_drops_collinear_points():
    pts = [(0, 0), (1, 0.01), (2, 0), (2, 2), (0, 2), (0, 0)]
    assert (1, 0.01) not in world.simplify(pts, 0.1)
    assert world.simplify(pts, 0.001) == pts


def test_build_world_keys_names_and_small_states():
    geo = {
        "features": [
            feature("FRA", "France", [[square(-2, 43, 8)], [square(-53, 3, 2)]], (2, 47), kind="MultiPolygon"),
            feature("VAT", "Vatican", [square(12.45, 41.90, 0.005)], (12.452, 41.902)),
            feature("SDS", "S. Sudan", [square(28, 5, 6)], (30, 7), eh="SSD"),
            feature("GRL", "Greenland", [square(-50, 65, 10)], (-42, 72)),
            feature("ATA", "Antarctica", [square(0, -80, 10)], (0, -85)),
        ]
    }
    out = world.build_world(geo, {"FRA": "France", "VAT": "Vatican City", "SSD": "South Sudan"})
    c = out["c"]
    assert set(c) == {"FRA", "VAT", "SSD", "GRL"}
    assert c["FRA"]["g"] and c["VAT"]["n"] == "Vatican City" and not c["GRL"]["g"]
    # French Guiana is drawn but left out of the main-territory box.
    assert c["FRA"]["d"].count("M") == 2
    assert c["FRA"]["bb"][0] > world.project(-10, 45)[0]
    # A state a few hundred metres across still gets a path and a non-empty box.
    assert c["VAT"]["d"].startswith("M") and c["VAT"]["bb"][2] > c["VAT"]["bb"][0]
