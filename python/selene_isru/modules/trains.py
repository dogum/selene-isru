from __future__ import annotations

import math
from typing import Any

DAYS_PER_YEAR = 365


def plan_trains(
    params: dict[str, Any], total_kg: float, shared_kg: float, capacity_kg: float, n_missions: int, shared_days: float, strip_days: float
) -> dict[str, Any]:
    """Each production train's start: what all trains need lands first, the rest is split evenly between them."""
    trains = max(1, math.floor(params["nPlantTrains"]))
    interval_days = DAYS_PER_YEAR / params["landingsPerYear"]
    last_landing_day = max(0, n_missions - 1) * interval_days
    last = max(1, n_missions)

    def landing(j: int) -> int:
        """The lander that completes train `j`; tolerance so a train that exactly fills one counts."""
        if j == trains or capacity_kg <= 0:
            return last
        return min(last, max(1, math.ceil((shared_kg + (total_kg - shared_kg) * j / trains) / capacity_kg - 1e-9)))

    start_days: list[float] = []
    # When the faces stripped so far were done, and the trains running by then.
    day = (landing(1) - 1) * interval_days + shared_days
    running = 0
    for j in range(1, trains + 1):
        # Each train's own face is stripped in turn, by the fleet the trains already running leave free.
        left = strip_days / trains
        while running < len(start_days) and start_days[running] <= day + left * trains / (trains - running):
            start = max(day, start_days[running])
            left = max(0, left - (start - day) * (trains - running) / trains)
            day = start
            running += 1
        day += left * trains / (trains - running)
        start_days.append(max((landing(j) - 1) * interval_days + params["commissioningDays"], day))
    return {
        "startDays": start_days,
        "lastLandingDay": last_landing_day,
        "undividedStartDay": last_landing_day + max(params["commissioningDays"], strip_days + shared_days),
    }


def output_days_by(start_days: list[float], t_days: float) -> float:
    """Days of full output the trains have run by `t_days`."""
    total = 0.0
    for start in start_days:
        total += max(0, t_days - start)
    return total / len(start_days)


def day_at_output(start_days: list[float], output_days: float) -> float:
    """When the trains reach `output_days` days of full output; the inverse of `output_days_by`."""
    started = 0
    day = start_days[0]
    reached = 0.0
    for start in start_days:
        rate = started / len(start_days)
        if started > 0 and reached + rate * (start - day) >= output_days:
            break
        reached += rate * (start - day)
        day = start
        started += 1
    return day + (output_days - reached) * len(start_days) / started
