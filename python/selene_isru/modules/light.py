from __future__ import annotations

import math
from typing import Any

from ..constants import RIDGE_LIGHT

HOURS_IN_LUNAR_DAY = 709

Span = tuple[float, float]


def _parse(text: str) -> list[Span]:
    spans = []
    for span in text.split(" "):
        hours, _, percent = span.partition(":")
        spans.append((int(hours), int(percent) / 100 if percent else 1))
    return spans


# Each named ridge's hardest year, midsummer to midsummer: (hours, share of full sun).
RIDGE_SPANS: dict[str, list[Span]] = {ridge: _parse(entry["spans"]) for ridge, entry in RIDGE_LIGHT.items()}


def profile_spans(profile: dict[str, Any]) -> list[Span]:
    """An imported profile as spans, each stretch cut in four, and one over 16 h every 4 h, up to 64 pieces."""
    spans = []
    points = profile["points"]
    for a, b in zip(points[:-1], points[1:], strict=True):
        hours = b["hour"] - a["hour"]
        pieces = min(64, max(4, math.ceil(hours / 4)))
        for piece in range(pieces):
            u = (piece + 0.5) / pieces
            light = a["illumination"] + (b["illumination"] - a["illumination"]) * u
            seen = a["receiverVisibility"] + (b["receiverVisibility"] - a["receiverVisibility"]) * u
            spans.append((hours / pieces, light * seen))
    return spans


def walk_store(spans: list[Span], ratio: float, eta_round_trip: float, at_hour: float = 0) -> tuple[float, float, float, float]:
    """Carry a load through a repeating record; deepest drawdown [h of load], its slope, net gain, and shortfall at an hour."""
    level = level_slope = depth = slope = net = shortfall = 0.0
    for step in range(2):
        hour = 0.0
        for hours, light in spans:
            surplus = ratio * light - 1
            rate = eta_round_trip if surplus > 0 else 1
            if hour <= at_hour < hour + hours:
                shortfall = max(0, -(level + surplus * rate * (at_hour - hour)))
            level += surplus * rate * hours
            level_slope += light * rate * hours
            if step == 0:
                net += surplus * rate * hours
            if level >= 0:
                level = level_slope = 0.0
            elif -level > depth:
                depth, slope = -level, -level_slope
            hour += hours
        if level == 0:
            break
    return depth, slope, net, shortfall


def size_for_light(spans: list[Span], eta_round_trip: float, array_kg_per_kw: float, store_kg_per_kwh: float) -> tuple[float, float]:
    """The array [load multiples] and store [h of load] that carry a load through a record at the least mass."""
    mean = mean_light(spans, 0, sum(hours for hours, _ in spans))
    # An array this large always refills the store; a record with no light gets one too vast to choose.
    lo, hi = 1.0, max(50.0, 1 / (eta_round_trip * max(mean, 1e-9)))
    # Long dim spells can still favour a larger one, until more array saves no store.
    for _ in range(60):
        if array_kg_per_kw + store_kg_per_kwh * walk_store(spans, hi, eta_round_trip)[1] >= 0:
            break
        hi *= 2
    for _ in range(40):
        mid = (lo + hi) / 2
        _, slope, net, _ = walk_store(spans, mid, eta_round_trip)
        if net < 0 or array_kg_per_kw + store_kg_per_kwh * slope < 0:
            lo = mid
        else:
            hi = mid
    return hi, walk_store(spans, hi, eta_round_trip)[0]


def mean_light(spans: list[Span], from_hour: float, to_hour: float) -> float:
    hour = total = 0.0
    for hours, light in spans:
        overlap = min(to_hour, hour + hours) - max(from_hour, hour)
        if overlap > 0:
            total += overlap * light
        hour += hours
    return total / (to_hour - from_hour)


def ridge_sun_from_earth_deg(ridge: str, hour: float) -> float:
    """The Sun's bearing from Earth's, clockwise from above, an hour into a ridge's record [deg]."""
    return RIDGE_LIGHT[ridge]["sunFromEarthDeg"] - 360 * hour / 708.734
