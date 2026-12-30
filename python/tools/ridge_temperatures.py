# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "requests"]
# ///
"""Ground temperatures for the named Moon Base ridges and the polar craters, from LRO Diviner.

    uv run python/tools/ridge_temperatures.py <data-directory>

Prints, for the ground within 1 km of each site, the numbers constants/constants.json carries:

    mean      yearly mean 2 cm down                          Polar Resource Product
    warmest   yearly maximum at the surface                  Polar Resource Product
    coldest   lowest of 144 season-and-hour averages         seasonal Polar Cumulative Product

the crater floors' yearly means that back the shadowed ground's default, and how deep ice has to
lie to last (losing under 1 kg/m^2 in a billion years) in ground of each yearly mean, south of 80 S. The Polar Resource
Product (605 MB) is downloaded whole. The seasonal maps are 31 GB, sorted by position, so only
the rows around each site are read. The app and the engine never run this.

Sources
    Paige et al. 2010, doi:10.1126/science.1187726 (thermal model fitted to Diviner)
    Schorghofer & Williams 2020, doi:10.3847/PSJ/abb6ff (Diviner readings by season)
"""

from __future__ import annotations

import json
import math
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import requests

PDS = "https://pds-geosciences.wustl.edu/lro/urn-nasa-pds-lro_diviner_derived1"
YEARLY = f"{PDS}/data_derived_prp/dlre_prp_south.tab"
SEASONAL = f"{PDS}/data_derived_pcp/seasonal/slon/pols"
MOON_KM = 1737.4
RADIUS_KM = 1.0
# Of about 55 pixels: a map with only a few near a ridge says more about them than about it.
MIN_PIXELS = 15
# Latitude and longitude [deg]: the building spots ridge_sites.py picked.
RIDGES = {
    "connecting-ridge": (-89.45, 222.8),
    "shackleton-rim": (-89.78, 204.1),
    "peak-near-shackleton": (-88.81, 123.8),
    "de-gerlache-rim": (-88.67, 291.6),
    "leibnitz-beta": (-85.41, 31.7),
    "malapert-massif": (-85.97, 357.7),
}
# Latitude, longitude [deg], and radius [km] of flat floor.
CRATERS = {
    "cabeus (LCROSS)": (-84.675, 311.275, 2),
    "haworth": (-87.45, 354.8, 12),
    "shoemaker": (-88.1, 44.9, 12),
    "shackleton": (-89.66, 129.2, 3),
}
local = threading.local()


def session() -> requests.Session:
    if not hasattr(local, "session"):
        local.session = requests.Session()
    return local.session


def yearly(folder: Path) -> dict[str, np.ndarray]:
    path = folder / "dlre_prp_south.tab"
    if not path.exists():
        with session().get(YEARLY, stream=True, timeout=60) as reply:
            reply.raise_for_status()
            partial = path.with_suffix(".part")
            with partial.open("wb") as out:
                for chunk in reply.iter_content(1 << 20):
                    out.write(chunk)
            partial.rename(path)
    # A header, then rows of 210 bytes in 15 fixed columns.
    rows = np.memmap(path, dtype="u1", mode="r")[210:].reshape(-1, 210)
    ends = [k for k, byte in enumerate(bytes(rows[0])) if byte == ord(",")] + [208]

    def column(k: int) -> np.ndarray:
        block = np.ascontiguousarray(rows[:, ends[k - 1] + 1 : ends[k]])
        return block.view(f"S{block.shape[1]}").ravel().astype("f4")

    lon, lat = np.radians(column(9)), np.radians(column(10))
    where = np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], 1)
    return {"where": where, "mean": column(12), "max": column(13), "lat": lat, "ice": column(14)}


def within(table: dict[str, np.ndarray], lat: float, lon: float, km: float) -> np.ndarray:
    a, o = math.radians(lat), math.radians(lon)
    here = np.array([math.cos(a) * math.cos(o), math.cos(a) * math.sin(o), math.sin(a)])
    return ((table["where"] - here) ** 2).sum(1) < (km / MOON_KM) ** 2


def read(url: str, start: int, end: int) -> bytes:
    for attempt in range(5):
        try:
            reply = session().get(url, headers={"Range": f"bytes={start}-{end}"}, timeout=30)
            if reply.status_code == 206 and len(reply.content) == end - start + 1:
                return reply.content
        except requests.RequestException:
            if attempt == 4:
                raise
    raise RuntimeError(f"{url} bytes {start}-{end}")


def season(name: str) -> dict[str, float | None]:
    """Average brightness temperature near each ridge in one season-and-hour map."""
    url = f"{SEASONAL}/{name}"
    size = int(session().head(url, timeout=30).headers["Content-Length"])
    top = read(url, 0, 200)
    head = top.index(b"\n") + 1
    width = top.index(b"\n", head) + 1 - head
    count = (size - head) // width
    result: dict[str, float | None] = {}
    for site, (lat, lon) in RIDGES.items():
        # Stereographic, in Moon radii; rows run in order of x.
        r = 2 * math.tan(math.radians(90 + lat) / 2)
        x, y, reach = r * math.sin(math.radians(lon)), r * math.cos(math.radians(lon)), RADIUS_KM / MOON_KM

        def row(target: float) -> int:
            low, high = 0, count - 1
            while high - low > 1500:
                middle = (low + high) // 2
                at = float(read(url, head + middle * width, head + middle * width + 40).split(b",")[0])
                low, high = (middle, high) if at < target else (low, middle)
            return low

        first, last = row(x - reach), min(count, row(x + reach) + 1501)
        lines = read(url, head + first * width, head + last * width - 1).split(b"\n")
        rows = np.array([[float(v) for v in line.split(b",")] for line in lines if line.strip()])
        near = np.hypot(rows[:, 0] - x, rows[:, 1] - y) < reach
        result[site] = float(rows[near, 5].mean()) if near.sum() >= MIN_PIXELS else None
    return result


def main() -> None:
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    table = yearly(folder)
    names = [f"pcp_avg_tbol_pols_ls{ls:03d}_slon{hour:02d}_240.tab" for ls in range(30, 360, 60) for hour in range(1, 25)]
    with ThreadPoolExecutor(6) as pool:
        seasons = list(pool.map(season, names))
    for site, (lat, lon) in RIDGES.items():
        near = within(table, lat, lon, RADIUS_KM)
        seen = [value for each in seasons if (value := each[site]) is not None]
        print(json.dumps({
            "site": site,
            "meanK": round(float(table["mean"][near].mean()), 1),
            "warmestK": round(float(table["max"][near].mean()), 1),
            "coldestK": round(min(seen), 1),
            "check": {"seasonalWarmestK": round(max(seen), 1), "seasonalMeanK": round(sum(seen) / len(seen), 1), "maps": len(seen)},
        }))
    for crater, (lat, lon, km) in CRATERS.items():
        near = within(table, lat, lon, km)
        print(json.dumps({"crater": crater, "medianMeanK": round(float(np.median(table["mean"][near])), 1), "medianMaxK": round(float(np.median(table["max"][near])), 1)}))

    # A negative depth means the product gives none, so each band covers only the ground it does.
    known = (table["lat"] < math.radians(-80)) & (table["ice"] >= 0)
    for low, high in ((20, 60), (60, 80), (80, 100), (100, 110), (110, 120)):
        depth = table["ice"][known & (table["mean"] >= low) & (table["mean"] < high)]
        print(json.dumps({"meanK": [low, high], "iceDepthM": [round(float(v), 3) for v in np.quantile(depth, [0.1, 0.5, 0.9])]}))


if __name__ == "__main__":
    main()
