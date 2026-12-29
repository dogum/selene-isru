# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "tifffile", "imagecodecs", "spiceypy", "rasterio"]
# ///
"""Terrain, night length, and titanium for the named mare sites, from NASA's maps of four Apollo landing areas.

    uv run python/tools/mare_sites.py <data-directory> [site-id ...]

Missing inputs (about 950 MB) are downloaded into the data directory. For each site the script picks a
building spot outside the 2 km NASA asks new landers to keep from the Apollo landers, traces its skyline,
follows the Sun for 18.6 years to find the longest night, reads the titanium map, prints what
constants/constants.json carries, and writes the scene's terrain file to packages/app/src/assets/terrain/.
The app and the engine never run this.

Sources
    2 and 5 m elevation, near    LROC NAC stereo terrain models, Henriksen et al. 2017, doi:10.1016/j.icarus.2016.05.012
    118 m elevation, far         SLDEM2015, Barker et al. 2016, doi:10.1016/j.icarus.2015.07.039
    1.9 km elevation, farther    LRO LOLA GDR LDEM_16, NASA PDS
    titanium                     LROC WAC TiO2 map, Sato et al. 2017, doi:10.1016/j.icarus.2017.06.013
    Sun and Moon orientation     NAIF DE440s and the DE421 lunar frame
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

import numpy as np
import tifffile
from ridge_sites import (
    BUILD_M,
    MAST_M,
    MAX_SLOPE_DEG,
    MOON_M,
    NEAR_M,
    OUT,
    PLANT_M,
    fetch,
    positions,
    scene_file,
    skyline,
    sunlight,
)

LROC = "https://pds.mcp.nasa.gov/data/store/img/lunar_reconnaissance_orbiter/pds4/lroc/lro-l-lroc-5-rdr/LROLRC_2001"
SLDEM = "https://imbrium.mit.edu/DATA/SLDEM2015/TILES/JP2/SLDEM2015_256"
LDEM = "https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_16.img"
# The Apollo landers [deg], Wagner et al. 2017, doi:10.1016/j.icarus.2016.05.011, and the titanium tile each is on.
SITES = {
    "apollo-11": (0.67416, 23.47314, "E350N0450"),
    "apollo-12": (-3.01280, -23.42190, "E350S3150"),
    "apollo-15": (26.13239, 3.63330, "E350N0450"),
    "apollo-17": (20.19106, 30.77225, "E350N0450"),
}
# NASA's 2011 recommendations keep new landings 2 km from every Apollo lander.
KEEP_OUT_M = 2_000.0
SEARCH_M = 6_000.0
# How far below the lander's own reading the map may fall at the plant [wt%].
TIO2_SLACK = 0.5
LUNATION_H = 29.530589 * 24
SLDEM_DEG = 3.0
# The scene's Sun comes up at this bearing from -z toward +x, so true east goes there.
SCENE_SUNRISE_DEG = 45.0


class Lat:
    """An equirectangular map read by latitude and longitude; row 0 is its northern edge."""

    def __init__(self, values: np.ndarray, top: float, left: float, per_deg_lat: float, per_deg_lon: float) -> None:
        self.values, self.top, self.left, self.rows, self.cols = values, top, left, per_deg_lat, per_deg_lon

    def at(self, lat: Any, lon: Any) -> np.ndarray:
        """Bilinear value; NaN off the map or beside a gap in it."""
        # Counted from the first pixel's middle, so a map of the whole globe has no seam.
        col = (np.asarray(lon) - self.left - 0.5 / self.cols) % 360 * self.cols
        row = (self.top - np.asarray(lat)) * self.rows - 0.5
        i, j = np.floor(row).astype(int), np.floor(col).astype(int)
        height, width = self.values.shape
        inside = (i >= 0) & (j >= 0) & (i < height - 1) & (j < width - 1)
        i, j = np.clip(i, 0, height - 2), np.clip(j, 0, width - 2)
        u, v, a = col - j, row - i, self.values
        value = (a[i, j] * (1 - u) + a[i, j + 1] * u) * (1 - v) + (a[i + 1, j] * (1 - u) + a[i + 1, j + 1] * u) * v
        return np.where(inside, value, np.nan)


class Local:
    """Maps seen from one spot: x east and y north on a stereographic plane that touches the Moon there.

    That is the plane ridge_sites.py works in, with this spot standing in for the south pole. The first
    map with ground at a point answers for it.
    """

    def __init__(self, lat: float, lon: float, maps: list[Lat]) -> None:
        self.lat, self.lon, self.maps = np.radians(lat), np.radians(lon), maps

    def place(self, x: Any, y: Any) -> tuple[np.ndarray, np.ndarray]:
        arc, bearing = 2 * np.arctan(np.hypot(x, y) / (2 * MOON_M)), np.arctan2(x, y)
        sin = np.sin(self.lat) * np.cos(arc) + np.cos(self.lat) * np.sin(arc) * np.cos(bearing)
        lon = np.arctan2(np.sin(bearing) * np.sin(arc) * np.cos(self.lat), np.cos(arc) - np.sin(self.lat) * sin)
        return np.degrees(np.arcsin(sin)), np.degrees(self.lon + lon)

    def at(self, x: Any, y: Any) -> np.ndarray:
        lat, lon = self.place(np.asarray(x, float), np.asarray(y, float))
        value = self.maps[0].at(lat, lon)
        for other in self.maps[1:]:
            value = np.where(np.isnan(value), other.at(lat, lon), value)
        return value

    def turned(self, vectors: np.ndarray) -> np.ndarray:
        """Vectors from the Moon's own frame into the one where this spot is the south pole."""
        cos, sin = np.cos(self.lat), np.sin(self.lat)
        up = np.array([cos * np.cos(self.lon), cos * np.sin(self.lon), sin])
        east = np.array([-np.sin(self.lon), np.cos(self.lon), 0.0])
        return np.stack([vectors @ np.cross(up, east), vectors @ east, -(vectors @ up)], axis=-1)


def stereo_model(folder: Path, site: str) -> Lat:
    name = site.replace("-", "").upper()
    path = fetch(folder, f"{LROC}/DATA/SDP/NAC_DTM/{name}/NAC_DTM_{name}.TIF")
    with tifffile.TiffFile(path) as tiff:
        page = tiff.pages[0]
        tags = {tag.name: tag.value for tag in page.tags.values()}
        values = page.asarray()
    step, tie, center = tags["ModelPixelScaleTag"][0], tags["ModelTiepointTag"], tags["GeoDoubleParamsTag"][1:3]
    # Equirectangular meters: the longitude scale is true at the map's own standard parallel.
    metres = np.radians(1) * MOON_M
    across = metres * np.cos(np.radians(center[1]))
    values = np.where(values < -1e30, np.nan, values)
    return Lat(values, tie[4] / metres, center[0] + tie[3] / across, metres / step, across / step)


def wide_map(folder: Path, site: str, lat: float, lon: float) -> Lat:
    """The 118 m map within SLDEM_DEG of a site, read out of the server's 270 MB tiles."""
    path = folder / f"sldem_{site}.npz"
    ppd, half = 256, int(SLDEM_DEG * 256)
    first, left = round((60 - lat) * ppd) - half, round((lon % 360) * ppd) - half
    if not path.exists():
        import rasterio
        from rasterio.windows import Window

        print(f"reading {path.name}", file=sys.stderr)
        heights = np.zeros((2 * half, 2 * half), "i2")
        west = int(lon % 360 // 120) * 120
        for tile, start in (("0N_60N", 0), ("60S_0S", 60 * ppd)):
            a, b = max(first, start), min(first + 2 * half, start + 60 * ppd)
            if a < b:
                with rasterio.open(f"/vsicurl/{SLDEM}_{tile}_{west:03d}_{west + 120:03d}.JP2") as source:
                    heights[a - first : b - first] = source.read(1, window=Window(left - west * ppd, a - start, 2 * half, b - a))
        np.savez(path, z=heights)
    return Lat(np.load(path)["z"].astype(np.float32) * 0.5, 60 - first / ppd, left / ppd, ppd, ppd)


def titanium(folder: Path, tile: str) -> Lat:
    """TiO2 [wt%]; the map holds 1 where there is less than the 2% it can detect."""
    path = fetch(folder, f"{LROC}/DATA/SDP/WAC_TIO2/WAC_TIO2_{tile}.IMG")
    # One record of label, then a record for each row.
    cols = int(re.search(rb"RECORD_BYTES\s*=\s*(\d+)", path.open("rb").read(2000))[1]) // 4  # type: ignore[index]
    values = np.fromfile(path, "<f4").reshape(-1, cols)[1:]
    rows = len(values)
    top, left = (70.0 if "N0" in tile else 0.0), (0.0 if tile.endswith("0450") else 270.0)
    return Lat(values, top, left, rows / 70, cols / 90)


def building_spot(near: Local, ore: Lat, least: float) -> tuple[float, float, dict[str, float]]:
    """The smoothest gentle ground outside the keep-out, within SEARCH_M of the lander, on soil with this much TiO2."""
    offsets = np.arange(-PLANT_M / 2, PLANT_M / 2 + 1, 10)
    ox, oy = np.meshgrid(offsets, offsets)
    plane = np.c_[ox.ravel(), oy.ravel(), np.ones(ox.size)]
    solve = np.linalg.pinv(plane)
    edge = np.arange(-NEAR_M * 1.5, NEAR_M * 1.5 + 1, 60)
    ex, ey = np.meshgrid(edge, edge)
    best: tuple[float, float, dict[str, float]] | None = None
    for x in np.arange(-SEARCH_M, SEARCH_M + 1, 50):
        ys = np.arange(-SEARCH_M, SEARCH_M + 1, 50)
        away = np.hypot(x, ys)
        ys = ys[(away >= KEEP_OUT_M) & (away <= SEARCH_M)]
        # The scene needs every sample; turned any way, it reaches 1.5 times its half width.
        ys = ys[~np.isnan(near.at(x + ex[None], ys[:, None, None] + ey[None])).any((1, 2))]
        if len(ys) == 0:
            continue
        patch = near.at(x + ox[None], ys[:, None, None] + oy[None]).reshape(len(ys), -1)
        fit = patch @ solve.T
        relief = np.ptp(patch - fit @ plane.T, axis=1)
        half = BUILD_M / 2
        run = np.hypot(near.at(x + half, ys) - near.at(x - half, ys), near.at(x, ys + half) - near.at(x, ys - half)) / BUILD_M
        slope = np.degrees(np.arctan(run))
        rich = ore.at(*near.place(x, ys)) >= least
        relief = np.where((slope < MAX_SLOPE_DEG) & rich, relief, np.inf)
        k = int(np.argmin(relief))
        if np.isfinite(relief[k]) and (best is None or relief[k] < best[2]["plantReliefM"]):
            best = float(x), float(ys[k]), {"plantReliefM": round(float(relief[k]), 2), "slopeDeg": round(float(slope[k]), 2)}
    if best is None:
        raise ValueError("no gentle ground outside the keep-out")
    return best


def main() -> None:
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    sun, _ = positions(folder)
    moon = np.fromfile(fetch(folder, LDEM), "<i2").reshape(2880, 5760).astype(np.float32) * 0.5
    globe = Lat(np.concatenate([moon, moon[:, :1]], axis=1), 90.0, 0.0, 16, 16)
    OUT.mkdir(parents=True, exist_ok=True)
    for site in [arg for arg in sys.argv[2:] if arg in SITES] or list(SITES):
        lat, lon, tile = SITES[site]
        model, wide = stereo_model(folder, site), wide_map(folder, site, lat, lon)
        # The two maps are tied to the laser separately; close the few meters between them so no edge stands up.
        lander = Local(lat, lon, [model])
        gx, gy = np.meshgrid(np.arange(-SEARCH_M, SEARCH_M + 1, 200), np.arange(-SEARCH_M, SEARCH_M + 1, 200))
        shift = float(np.nanmedian(Local(lat, lon, [wide]).at(gx, gy) - lander.at(gx, gy)))
        model.values = model.values + shift
        ore = titanium(folder, tile)
        # Landslides and ejecta can hide the mare whose soil came home, so keep to ground as rich as the lander's.
        x, y, spot = building_spot(lander, ore, float(ore.at(lat, lon)) - TIO2_SLACK)
        at_lat, at_lon = (float(v) for v in lander.place(x, y))
        near, far = Local(at_lat, at_lon, [model]), Local(at_lat, at_lon, [wide, globe])
        near.maps.append(wide)
        (OUT / f"{site}.bin").write_bytes(scene_file(near, far, 0.0, 0.0, 90.0 - SCENE_SUNRISE_DEG))
        horizon = skyline(near, far, 0.0, 0.0, MAST_M)
        light = sunlight(near.turned(sun), near, 0.0, 0.0, MAST_M, horizon)
        flat = sunlight(near.turned(sun), near, 0.0, 0.0, MAST_M, np.zeros_like(horizon))
        ring = np.radians(np.arange(0, 360, 30))
        print(
            json.dumps(
                {
                    "site": site,
                    "latitudeDeg": round(at_lat, 3),
                    "longitudeEDeg": round(at_lon, 3),
                    "fromLanderM": round(float(np.hypot(x, y))),
                    "mapShiftM": round(shift, 1),
                    **spot,
                    "longestNightH": light["longestBelowHalfH"],
                    "longestNightFlatHorizonH": flat["longestBelowHalfH"],
                    "averageDisc": round(light["averageDisc"], 4),
                    "nightShare": round(light["longestBelowHalfH"] / LUNATION_H, 4),
                    "tiO2Pct": round(float(ore.at(at_lat, at_lon)), 1),
                    "tiO2AtLanderPct": round(float(ore.at(lat, lon)), 1),
                    "tiO2WithinKmPct": [round(float(v), 1) for v in np.quantile(
                        ore.at(at_lat + np.cos(ring) / 30.3, at_lon + np.sin(ring) / 30.3 / np.cos(np.radians(at_lat))), [0, 0.5, 1])],
                    "skylineDeg": [round(float(value), 2) for value in horizon[::20]],
                }
            ),
            flush=True,
        )


if __name__ == "__main__":
    main()
