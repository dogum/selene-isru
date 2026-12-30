# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "tifffile", "imagecodecs", "spiceypy"]
# ///
"""Sunlight and terrain for the named Moon Base ridges, from NASA's maps of the south pole.

    uv run python/tools/ridge_sites.py <data-directory> [site-id ...]

Missing inputs (about 700 MB) are downloaded into the data directory. For each site the
script picks a building spot, traces its skyline, follows the Sun and Earth for 18.6 years,
prints the sunlight table and the hour-by-hour year that constants/constants.json carries and
the nearest ground that would hide a reactor from the plant, and writes the scene's terrain file to
packages/app/src/assets/terrain/. The app and the engine never run this.

Sources
    5 m elevation, near ground   LOLA, Barker et al. 2021, doi:10.1016/j.pss.2020.105119
    the same, sharpened by       Shape from shading, Bertone et al. 2026, doi:10.3847/PSJ/ae5b70, and its
    photographs, and its error   height error, doi:10.5281/zenodo.17954508 (CC BY 4.0); not Shackleton rim
    240 m elevation, far ground  LRO LOLA GDR LDEM_75S_240M, NASA PDS
    average sunlight, a check    AVGVISIB_85S_060M_201608, Mazarico et al. 2011,
    and average Earth, a check   AVGVISIB_85S_060M_201608_EARTH, doi:10.1016/j.icarus.2010.10.030
    Sun and Moon orientation     NAIF DE440s and the DE421 lunar frame
"""

from __future__ import annotations

import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

import numpy as np
import tifffile

PGDA = "https://pgda.gsfc.nasa.gov/data"
PDS = "https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img"
NAIF = "https://naif.jpl.nasa.gov/pub/naif/generic_kernels"
KERNELS = (
    f"{NAIF}/lsk/naif0012.tls",
    f"{NAIF}/spk/planets/de440s.bsp",
    f"{NAIF}/pck/moon_pa_de421_1900-2050.bpc",
    f"{NAIF}/fk/satellites/moon_080317.tf",
    f"{NAIF}/fk/satellites/moon_assoc_me.tf",
)
FAR_MAP = f"{PDS}/ldem_75s_240m.img"
LIGHT_MAP = f"{PGDA}/MoonIllumination/AVGVISIB_85S_060M_201608.TIF"
EARTH_MAP = f"{PGDA}/MoonIllumination/AVGVISIB_85S_060M_201608_EARTH.TIF"
SITES = {
    "connecting-ridge": "01",
    "shackleton-rim": "04",
    "peak-near-shackleton": "07",
    "de-gerlache-rim": "11",
    "leibnitz-beta": "20",
    "malapert-massif": "23",
}
# Regions of the shape-from-shading maps, on the same grid as the laser maps they sharpen.
SHARP = {
    "connecting-ridge": ("6_Connecting_Ridge", "A306"),
    "peak-near-shackleton": ("8_Peak_Near_Shackleton", "A308"),
    "de-gerlache-rim": ("9_deGerlache_Rim", "A309"),
    "leibnitz-beta": ("10_Leibnitz_Beta_Plateau", "A310"),
    "malapert-massif": ("11_Malapert_Massif", "A311"),
}
SHARP_FILES = "https://zenodo.org/api/records/17954508/files"
OUT = Path(__file__).resolve().parents[2] / "packages" / "app" / "src" / "assets" / "terrain"

MOON_M = 1_737_400.0
SUN_KM = 695_700.0
EARTH_KM = 6_371.0
# The top half of a vertical array on a 10 m mast.
MAST_M = 10.0
STEP_H = 1.0
YEARS = 18.6
AZIMUTHS = 720

# The year kept hour by hour: midsummer to midsummer, in the steps of sunlight it is rounded to. It is the
# year that needs the most storage, averaged over arrays this many times the load, at NASA's fuel cell round trip.
LIGHT_STEP = 0.2
YEAR_ARRAYS = (2.5, 3.0, 4.0, 5.0, 6.0, 8.0)
YEAR_ROUND_TRIP = 0.38
# A mast this high clears the ground's own bumps, as NASA's 60 m map does.
CHECK_M = 2.0

# A building spot: mean slope over the 240 m scene, and relief about that slope where the plant stands.
BUILD_M = 240
PLANT_M = 120
MAX_SLOPE_DEG = 5.0
MAX_RELIEF_M = 8.0

# The scene file: a 5 m grid out to NEAR_M, then rings whose distance grows geometrically to FAR_M.
NEAR_M = 240.0
FAR_M = 300_000.0
RING_AZIMUTHS = 240
RINGS = 56
HEIGHT_STEP_M = 0.02
ANGLE_STEP_DEG = 0.002

# A pad for a reactor hidden from the plant: ground this thick between them, over a plant PLANT_M across.
# 34 m blocks more than NASA's 3 m high, 68 m wide hill does halfway up (Levinsky et al. 2026).
HIDDEN_CHORD_M = 34.0
HIDDEN_SLOPE_DEG = 10.0
HIDDEN_EYES_M = (2.0, 10.0)
HIDDEN_FILL_DEG = 0.5
# Where the scene draws Earth, as a bearing from its -z axis toward +x.
SCENE_EARTH_DEG = float(np.degrees(np.arctan2(-0.74, 1.0)))


def fetch(folder: Path, url: str) -> Path:
    path = folder / url.rsplit("/", 1)[1]
    if not path.exists():
        print(f"downloading {url}", file=sys.stderr)
        partial = path.with_suffix(".part")
        urllib.request.urlretrieve(url, partial)  # noqa: S310
        partial.rename(path)
    return path


class Remote(io.RawIOBase):
    """A file on a server, read by byte range, so one map can come out of a 2 GB archive."""

    def __init__(self, url: str) -> None:
        self.url, self.place = url, 0
        with self.ask(0, 0) as reply:
            self.size = int(reply.headers["Content-Range"].split("/")[1])

    def ask(self, first: int, last: int) -> Any:
        return urllib.request.urlopen(  # noqa: S310
            urllib.request.Request(self.url, headers={"Range": f"bytes={first}-{last}"}), timeout=120  # noqa: S310
        )

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.place

    def seek(self, offset: int, whence: int = 0) -> int:
        self.place = offset + (0, self.place, self.size)[whence]
        return self.place

    def readinto(self, buffer: Any) -> int:
        last = min(self.place + len(buffer), self.size) - 1
        if last < self.place:
            return 0
        with self.ask(self.place, last) as reply:
            data = reply.read()
        buffer[: len(data)] = data
        self.place += len(data)
        return len(data)


def fetch_sharp(folder: Path, site: str, layer: str) -> Path:
    region, code = SHARP[site]
    name = f"{code}_{layer}_005.tif"
    path = folder / name
    if not path.exists():
        print(f"downloading {name}", file=sys.stderr)
        archive = f"{SHARP_FILES}/A3CLR22_{region}.zip/content"
        with zipfile.ZipFile(io.BufferedReader(Remote(archive), 4 << 20)) as bundle:
            path.write_bytes(bundle.read(f"A3CLR22_{region}/{name}"))
    return path


class Grid:
    """A south polar stereographic map; x0, y0 is the outer corner of the upper-left pixel [m]."""

    def __init__(self, values: np.ndarray, step: float, x0: float, y0: float) -> None:
        self.values, self.step, self.x0, self.y0 = values, step, x0, y0

    @classmethod
    def geotiff(cls, path: Path, scale: float = 1.0) -> Grid:
        with tifffile.TiffFile(path) as tiff:
            page = tiff.pages[0]
            tags = {tag.name: tag.value for tag in page.tags.values()}
            values = page.asarray().astype(np.float32) * scale
        step, tie = tags["ModelPixelScaleTag"][0], tags["ModelTiepointTag"]
        return cls(values, step, tie[3] - tie[0] * step, tie[4] + tie[1] * step)

    def at(self, x: Any, y: Any) -> np.ndarray:
        """Bilinear value; NaN off the map."""
        col = (np.asarray(x) - self.x0) / self.step - 0.5
        row = (self.y0 - np.asarray(y)) / self.step - 0.5
        i, j = np.floor(row).astype(int), np.floor(col).astype(int)
        rows, cols = self.values.shape
        inside = (i >= 0) & (j >= 0) & (i < rows - 1) & (j < cols - 1)
        i, j = np.clip(i, 0, rows - 2), np.clip(j, 0, cols - 2)
        u, v, a = col - j, row - i, self.values
        top = a[i, j] * (1 - u) + a[i, j + 1] * u
        bottom = a[i + 1, j] * (1 - u) + a[i + 1, j + 1] * u
        return np.where(inside, top * (1 - v) + bottom * v, np.nan)


def unit(x: float, y: float) -> np.ndarray:
    """Unit vector from the Moon's centre to a map point, in the Moon's own frame."""
    colat, lon = 2 * np.arctan(np.hypot(x, y) / (2 * MOON_M)), np.arctan2(x, y)
    return np.array([np.sin(colat) * np.cos(lon), np.sin(colat) * np.sin(lon), -np.cos(colat)])


def frame(x: float, y: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Up, and the level directions that run toward the map's +X and +Y."""
    up = unit(x, y)
    east = unit(x + 1, y) - unit(x - 1, y)
    east -= up * (east @ up)
    east /= np.linalg.norm(east)
    north = np.cross(up, east)
    if north @ (unit(x, y + 1) - unit(x, y - 1)) < 0:
        north = -north
    return up, east, north


def sight_angles(near: Grid, far: Grid, x: float, y: float, eye_m: float, azimuth: np.ndarray, distance: np.ndarray):
    """Elevation angle of the ground along great circles, over the Moon's curve [deg], and its distances."""
    up, east, north = frame(x, y)
    along = np.cos(azimuth)[:, None] * north + np.sin(azimuth)[:, None] * east
    arc = distance / MOON_M
    points = np.cos(arc)[None, :, None] * up + np.sin(arc)[None, :, None] * along[:, None, :]
    radius = 2 * MOON_M * np.tan(np.arccos(np.clip(-points[..., 2], -1, 1)) / 2)
    lon = np.arctan2(points[..., 1], points[..., 0])
    px, py = radius * np.sin(lon), radius * np.cos(lon)
    ground = near.at(px, py)
    ground = np.where(np.isnan(ground), far.at(px, py), ground)
    eye = MOON_M + float(near.at(x, y)) + eye_m
    r = MOON_M + ground
    return np.degrees(np.arctan2(r * np.cos(arc) - eye, r * np.sin(arc)))


def ray_distances() -> np.ndarray:
    return np.concatenate(
        [np.arange(5.0, 9_000, 5), np.arange(9_000.0, 60_000, 120), np.arange(60_000.0, FAR_M + 1, 240)]
    )


def skyline(near: Grid, far: Grid, x: float, y: float, eye_m: float) -> np.ndarray:
    azimuth = np.arange(AZIMUTHS) * 2 * np.pi / AZIMUTHS
    return np.nanmax(sight_angles(near, far, x, y, eye_m, azimuth, ray_distances()), axis=1)


def positions(folder: Path) -> tuple[np.ndarray, np.ndarray]:
    """The Sun and Earth from the Moon's centre in the Moon's mean-Earth frame [km], hourly over one nodal cycle."""
    import spiceypy

    for url in KERNELS:
        spiceypy.furnsh(str(fetch(folder, url)))
    start = spiceypy.str2et("2028-01-01")
    times = start + np.arange(0, YEARS * 365.25 * 24, STEP_H) * 3600
    sun, earth = (np.asarray(spiceypy.spkpos(body, times, "MOON_ME", "LT+S", "MOON")[0]) for body in ("SUN", "EARTH"))
    return sun, earth


def longest_run(mask: np.ndarray) -> float:
    edges = np.flatnonzero(np.diff(np.concatenate([[0], mask.astype(int), [0]])))
    return float((edges[1::2] - edges[::2]).max() * STEP_H) if len(edges) else 0.0


def in_view(body: np.ndarray, radius_km: float, near: Grid, x: float, y: float, eye_m: float, horizon: np.ndarray):
    """Share of a body's disc above the skyline each hour, and its bearing [deg]."""
    up, east, north = frame(x, y)
    toward = body - up * (MOON_M + float(near.at(x, y)) + eye_m) / 1000
    distance = np.linalg.norm(toward, axis=1)
    elevation = np.degrees(np.arcsin(toward @ up / distance))
    azimuth = np.degrees(np.arctan2(toward @ east, toward @ north)) % 360
    edge = np.interp(azimuth, np.arange(AZIMUTHS + 1) * 360 / AZIMUTHS, np.append(horizon, horizon[0]))
    q = np.clip((elevation - edge) / np.degrees(radius_km / distance), -1, 1)
    return (np.arccos(-q) + q * np.sqrt(1 - q * q)) / np.pi, azimuth


def sunlight(sun: np.ndarray, near: Grid, x: float, y: float, eye_m: float, horizon: np.ndarray) -> dict[str, float]:
    disc, _ = in_view(sun, SUN_KM, near, x, y, eye_m, horizon)
    return {
        "averageDisc": float(disc.mean()),
        "longestBelowHalfH": longest_run(disc < 0.5),
        "longestDarkH": longest_run(disc <= 0),
    }


def drawdown(light: np.ndarray, array: float) -> tuple[float, int, int]:
    """Deepest storage use [h of load] for an array this many times the load, and the hours it starts and ends."""
    level = deepest = 0.0
    full = start = end = 0
    for hour, share in enumerate(light.tolist()):
        gain = array * share - 1
        level += gain * YEAR_ROUND_TRIP if gain > 0 else gain
        if level >= 0:
            level, full = 0.0, hour + 1
        elif level < deepest:
            deepest, start, end = level, full, hour + 1
    return -deepest, start, end


def light_year(sun: np.ndarray, earth: np.ndarray, near: Grid, x: float, y: float, horizon: np.ndarray) -> dict[str, Any]:
    """The hardest midsummer-to-midsummer year for storage as spans of "hours:percent sunlit", a bare number being full sun."""
    disc, azimuth = in_view(sun, SUN_KM, near, x, y, MAST_M, horizon)
    # The Sun stands farthest south each midsummer; smooth out the month to find it.
    south = np.degrees(np.arcsin(sun[:, 2] / np.linalg.norm(sun, axis=1)))
    smooth = np.convolve(south, np.ones(1440) / 1440, "same")
    days = np.arange(1440, len(smooth) - 1440, 24)
    summers = [int(i) for i in days if smooth[i] <= smooth[days[np.abs(days - i) <= 3000]].min()]
    years = list(zip(summers[:-1], summers[1:], strict=True))
    need = [np.mean([drawdown(disc[a:b], array)[0] for array in YEAR_ARRAYS]) for a, b in years]
    first, last = years[int(np.argmax(need))]
    light = disc[first:last]
    step = np.round(light / LIGHT_STEP)
    edges = np.concatenate([[0], np.flatnonzero(np.diff(step)) + 1, [len(light)]])
    spans = []
    for a, b in zip(edges[:-1], edges[1:], strict=True):
        percent = round(100 * float(light[a:b].mean()))
        spans.append(str(b - a) if percent == 100 else f"{b - a}:{percent}")
    # The month drawn on the timeline opens with the store full, in the last two days of sun before the hardest spell.
    _, spell, _ = drawdown(light, 4.0)
    month = next(h for h in range(spell - 48, 0, -1) if light[h : h + 48].mean() > 0.98)
    up, east, north = frame(x, y)
    toward_earth = np.array([1.0, 0.0, 0.0])
    earth_bearing = np.degrees(np.arctan2(toward_earth @ east, toward_earth @ north))
    bearing = np.degrees(np.unwrap(np.radians(azimuth[first:last] - earth_bearing)))
    _, start_bearing = np.polyfit(np.arange(len(light)), bearing, 1)
    seen, _ = in_view(earth, EARTH_KM, near, x, y, MAST_M, horizon)
    return {
        "hours": len(light),
        "spans": " ".join(spans),
        "startYear": round(2028 + first * STEP_H / 8766, 2),
        "monthStartH": month,
        "sunFromEarthDeg": round(float(start_bearing) % 360, 1),
        "earthFraction": round(float((seen > 0.5).mean()), 3),
        "longestNoEarthHours": longest_run(seen <= 0.5),
    }


def building_spot(near: Grid, far: Grid, light: Grid, sun: np.ndarray) -> tuple[float, float, dict[str, float]]:
    """The spot whose mast sees the most Sun among the eight that NASA's map ranks brightest and are flat enough."""
    height = near.values.astype(float)
    rows, cols = height.shape
    margin, half = 300, int(BUILD_M / near.step / 2)
    total = np.cumsum(np.cumsum(np.pad(height, ((1, 0), (1, 0))), 0), 1)

    def mean(i0: Any, j0: Any, i1: Any, j1: Any) -> np.ndarray:
        return (total[i1, j1] - total[i0, j1] - total[i1, j0] + total[i0, j0]) / ((i1 - i0) * (j1 - j0))

    i, j = np.meshgrid(np.arange(margin, rows - margin, 4), np.arange(margin, cols - margin, 4), indexing="ij")
    east = (mean(i - half, j, i + half, j + half) - mean(i - half, j - half, i + half, j)) / (BUILD_M / 2)
    north = (mean(i - half, j - half, i, j + half) - mean(i, j - half, i + half, j + half)) / (BUILD_M / 2)
    slope = np.degrees(np.arctan(np.hypot(east, north)))
    x, y = near.x0 + j * near.step, near.y0 - i * near.step
    score = np.where(slope < MAX_SLOPE_DEG, light.at(x, y), -1)
    offsets = np.arange(-PLANT_M / 2, PLANT_M / 2 + 1, 5)
    ox, oy = np.meshgrid(offsets, offsets)
    plane = np.c_[ox.ravel(), oy.ravel(), np.ones(ox.size)]
    spots: list[tuple[float, float, dict[str, float]]] = []
    for k in np.argsort(-score, axis=None):
        cx, cy = float(x.flat[k]), float(y.flat[k])
        if any(np.hypot(cx - px, cy - py) < 150 for px, py, _ in spots):
            continue
        patch = near.at(cx + ox, cy + oy).ravel()
        relief = float(np.ptp(patch - plane @ np.linalg.lstsq(plane, patch, rcond=None)[0]))
        if relief > MAX_RELIEF_M:
            continue
        seen = sunlight(sun, near, cx, cy, MAST_M, skyline(near, far, cx, cy, MAST_M))
        nasa = float(light.at(cx, cy))
        spots.append((cx, cy, {"slopeDeg": float(slope.flat[k]), "plantReliefM": relief, "nasaAverage": nasa, **seen}))
        if len(spots) == 8:
            break
    return max(spots, key=lambda spot: spot[2]["averageDisc"])


def earth_bearing(x: float, y: float) -> float:
    """Earth's mean bearing, clockwise from the map's +Y [deg]."""
    up, east, north = frame(x, y)
    earth = np.array([1.0, 0.0, 0.0]) - up * up[0]
    return float(np.degrees(np.arctan2(earth @ east, earth @ north)))


def scene_file(near: Any, far: Any, x: float, y: float, turn_deg: float, step: float = 5.0) -> bytes:
    """Terrain with the scene's -z axis at this bearing on the map.

    Little-endian int16: the near grid, row by row from the scene's -z edge, in HEIGHT_STEP_M
    about the plant's mean level; then for each ring, going outward, the sight angle from
    MAST_M above that level at each bearing from -z toward +x, in ANGLE_STEP_DEG. A ring
    keeps the highest angle in its band of distance, so the skyline survives, and ground
    hidden behind a nearer crest is raised to HIDDEN_FILL_DEG under it.
    """
    turn = np.radians(turn_deg)
    axis = np.arange(-NEAR_M, NEAR_M + 1, step)
    sx, sz = np.meshgrid(axis, axis)
    # Scene (right, away) to map (+X, +Y); the bearing turns clockwise seen from above.
    right, away = sx, -sz
    mx = right * np.cos(turn) + away * np.sin(turn)
    my = -right * np.sin(turn) + away * np.cos(turn)
    ground = near.at(x + mx, y + my)
    plant = (np.abs(sx) <= PLANT_M / 2) & (np.abs(sz) <= PLANT_M / 2)
    level = float(ground[plant].mean())
    grid = np.round((ground - level) / HEIGHT_STEP_M)

    azimuth = np.arange(RING_AZIMUTHS) * 2 * np.pi / RING_AZIMUTHS + turn
    eye = level + MAST_M - float(near.at(x, y))
    distance = ray_distances()
    distance = distance[distance >= NEAR_M]
    angles = np.stack(
        [sight_angles(near, far, x, y, eye, azimuth + d, distance) for d in np.radians([-0.5, 0.0, 0.5])]
    ).max(0)
    band = np.log(distance / NEAR_M) / np.log(FAR_M / NEAR_M) * (RINGS - 1)
    rings = np.empty((RINGS, RING_AZIMUTHS))
    for ring in range(RINGS):
        inside = np.abs(band - ring) <= 0.5
        if ring == 0 or not inside.any():
            inside = np.abs(band - ring) == np.abs(band - ring).min()
        rings[ring] = angles[:, inside].max(1)
    # Compressed distance would open valleys no one at the base can see, so fill them to just under the sight line.
    inner = sight_angles(near, far, x, y, eye, azimuth, np.arange(5.0, NEAR_M, 5)).max(1)
    crest = np.maximum.accumulate(np.vstack([inner, rings]), axis=0)[:-1]
    rings[1:] = np.maximum(rings[1:], crest[1:] - HIDDEN_FILL_DEG)
    encoded = np.concatenate([grid.ravel(), np.round(rings / ANGLE_STEP_DEG).ravel()])
    if not np.isfinite(encoded).all() or np.abs(encoded).max() > 32_767:
        raise ValueError("terrain does not fit the scene file")
    return encoded.astype("<i2").tobytes()


def hidden_pads(near: Grid, x: float, y: float) -> dict[str, dict[str, float]]:
    """Nearest gentle ground hidden from the whole plant, and how much of the compass is hidden 0.5, 1 and 2 km out."""
    azimuth, distance = np.radians(np.arange(0, 360, 2)), np.arange(150.0, 2001, 25)
    A, D = np.meshgrid(azimuth, distance, indexing="ij")
    tx, ty = x + np.sin(A) * D, y + np.cos(A) * D
    ground = near.at(tx, ty)
    rise = np.hypot(near.at(tx + 15, ty) - near.at(tx - 15, ty), near.at(tx, ty + 15) - near.at(tx, ty - 15)) / 30
    gentle = np.degrees(np.arctan(rise)) <= HIDDEN_SLOPE_DEG
    result = {}
    for eye in HIDDEN_EYES_M:
        thinnest = np.full(ground.shape, np.inf)
        half = PLANT_M / 2
        for ox, oy in ((0, 0), (half, 0), (-half, 0), (0, half), (0, -half)):
            ex, ey = x + ox, y + oy
            top = float(near.at(ex, ey)) + eye
            length = np.hypot(tx - ex, ty - ey)
            blocked = np.zeros(ground.shape)
            for u in (np.arange(400) + 0.5) / 400:
                bulge = u * (1 - u) * length**2 / (2 * MOON_M)
                line = top + (ground + 1.5 - top) * u  # to a reactor core 1.5 m up
                blocked += near.at(ex + (tx - ex) * u, ey + (ty - ey) * u) + bulge > line
            thinnest = np.minimum(thinnest, blocked / 400 * length)
        hidden = thinnest >= HIDDEN_CHORD_M
        pads = np.flatnonzero((hidden & gentle).any(0))
        share = {f"hidden{km}km": round(float(hidden[:, np.argmin(abs(distance - km * 1000))].mean()), 2) for km in (0.5, 1, 2)}
        result[f"eye{eye:g}m"] = {"nearestPadM": float(distance[pads[0]]) if pads.size else float("nan"), **share}
    return result


def sharpened(
    folder: Path, site: str, near: Grid, far: Grid, laser: Grid, sun: np.ndarray, x: float, y: float
) -> dict[str, Any]:
    """The height error where the plant stands, and what the laser map alone would have said there."""
    error = Grid.geotiff(fetch_sharp(folder, site, "GLDSIGM"))
    ox, oy = np.meshgrid(np.arange(-NEAR_M, NEAR_M + 1, 5), np.arange(-NEAR_M, NEAR_M + 1, 5))
    here = (x + ox, y + oy)
    before = sunlight(sun, laser, x, y, MAST_M, skyline(laser, far, x, y, MAST_M))
    return {
        "heightErrorM": round(float(np.median(error.at(*here))), 2),
        "changeFromLaserM": round(float(np.sqrt(np.mean((near.at(*here) - laser.at(*here)) ** 2))), 2),
        "laserAverageDisc": round(before["averageDisc"], 4),
        "laserLongestBelowHalfH": before["longestBelowHalfH"],
    }


def main() -> None:
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    wanted = sys.argv[2:] or list(SITES)
    sun, earth = positions(folder)
    raw = np.fromfile(fetch(folder, FAR_MAP), "<i2").reshape(3812, 3812).astype(np.float32) * 0.5
    far = Grid(raw, 240.0, -3812 * 120.0, 3812 * 120.0)
    light = Grid.geotiff(fetch(folder, LIGHT_MAP), 4e-5)
    earth_light = Grid.geotiff(fetch(folder, EARTH_MAP), 4e-5)
    OUT.mkdir(parents=True, exist_ok=True)
    for site in wanted:
        number = SITES[site]
        laser = Grid.geotiff(fetch(folder, f"{PGDA}/LOLA_5mpp/Site{number}/Site{number}_final_adj_5mpp_surf.tif"))
        near = Grid.geotiff(fetch_sharp(folder, site, "GLDELEV")) if site in SHARP else laser
        x, y, spot = building_spot(near, far, light, sun)
        # Earth's true bearing goes where the scene draws Earth.
        bearing = earth_bearing(x, y)
        (OUT / f"{site}.bin").write_bytes(scene_file(near, far, x, y, bearing - SCENE_EARTH_DEG))
        horizon = skyline(near, far, x, y, MAST_M)
        ground = sunlight(sun, near, x, y, 0.5, skyline(near, far, x, y, 0.5))
        low, _ = in_view(earth, EARTH_KM, near, x, y, CHECK_M, skyline(near, far, x, y, CHECK_M))
        colat = np.degrees(2 * np.arctan(np.hypot(x, y) / (2 * MOON_M)))
        row = {
            "site": site,
            "xM": x,
            "yM": y,
            "latitudeDeg": round(float(colat) - 90, 3),
            "longitudeEDeg": round(float(np.degrees(np.arctan2(x, y))) % 360, 1),
            "earthMapBearingDeg": round(bearing, 1),
            **{key: round(value, 4) for key, value in spot.items()},
            "groundAverageDisc": round(ground["averageDisc"], 4),
            "groundLongestBelowHalfH": ground["longestBelowHalfH"],
            **(sharpened(folder, site, near, far, laser, sun, x, y) if site in SHARP else {}),
            "lightYear": light_year(sun, earth, near, x, y, horizon),
            "earthFraction2m": round(float((low > 0.5).mean()), 3),
            "nasaEarthAverage": round(float(earth_light.at(x, y)), 3),
            "hiddenReactorPads": hidden_pads(near, x, y),
            "skylineDeg": [round(float(value), 2) for value in horizon[::10]],
        }
        print(json.dumps(row), flush=True)


if __name__ == "__main__":
    main()
