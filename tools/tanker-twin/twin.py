"""Selene ridge transportation study. Units are hours, metres, kg, watts and Wh."""
import csv
import heapq
import json
import math
import random
from dataclasses import dataclass, asdict, replace
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = json.loads((HERE / "v043.json").read_text())
C, P = DATA["physical"], DATA["parameter"]
DOD = C["DoDTankerBattery"]
SE = C["SETankerBatteryWhPerKg"]


def parameters(params=None):
    p = {k: (params or {}).get(k, v) for k, v in P.items()}
    for k, v in p.items():
        if not math.isfinite(v) or v < 0 or (v == 0 and k not in ("hTankerClimbM", "PTankerW")):
            raise ValueError(k)
    if p["etaDrive"] > 1 or p["Tpsr"] > C["TiceMelt"]:
        raise ValueError("Nonphysical drive efficiency or ice temperature")
    return p


def aggregate(rate=1000, params=None):
    """Direct reproduction of tankerDesign, tankerFleet and tankerPowerW at v0.43."""
    p = parameters(params)
    if not math.isfinite(rate) or rate <= 0:
        raise ValueError("Water production must be positive")
    w, r = p["tankerWaterKg"], p["tankerPayloadRatio"]
    v = w / C["rhoStore_waterIce"] / (1 - C["fTankerUllage"])
    tank = 4 * math.pi * math.cbrt(3*v/(4*math.pi))**2 * C["tTankerWallM"] * C["densityAluminumKgPerM3"]
    rolling = p["eTankerWhPerKgKm"] * p["dTankerRouteKm"]
    specific = rolling + C["gL"] * p["hTankerClimbM"] / p["etaDrive"] / 3600
    b = specific / (DOD * SE)
    margin = 1 + C["fTankerMargin"]
    divisor = 1 - margin * (1 + 1/r) * b
    if divisor <= 0:
        raise ValueError("Battery mass feedback has no finite solution")
    loaded = (w + margin*(tank + (w+tank)/r)) / divisor
    dry = loaded - w
    up, down = loaded * specific, dry * rolling
    trips = rate / w
    fill = 24 / trips
    drive = p["dTankerRouteKm"]*1000/p["vTankerMps"]/3600
    stop = p["tTankerRechargeH"]
    cycle = max(fill, stop) + 2*drive + stop
    n = max(2, math.ceil(cycle/fill - 1e-9))
    thaw = rate * (C["dHfusIce"] + C["cIceMean"]*(C["TiceMelt"]-p["Tpsr"])) / 86400
    drive_w = trips*(up+down)/24
    return dict(tanker=dict(massKg=dry, tankKg=tank, batteryKg=b*loaded, climbWh=up, descentWh=down),
                count=n, tripsPerDay=trips, driveHours=drive, cycleHours=cycle, driveW=drive_w,
                thawW=thaw, ridgeStandingW=(n-1)*p["PTankerW"], mineStandingW=p["PTankerW"],
                fillHours=fill, awayHours=2*drive+stop, roundTripWh=up+down,
                tankerFleetKg=n*dry, haulPowerW=drive_w+thaw+n*p["PTankerW"])


def read_profile(path):
    """Convert horizontal station/elevation metres to (along-road length, rise) per segment."""
    with open(path, encoding="utf-8-sig") as f:
        points = [(float(r["horizontal_m"]), float(r["elevation_m"])) for r in csv.DictReader(f)]
    if len(points) < 2 or not all(math.isfinite(x) for pair in points for x in pair):
        raise ValueError("Supply at least two finite samples")
    out = []
    for (x, z), (y, h) in zip(points, points[1:]):
        if y <= x:
            raise ValueError("Horizontal stations must strictly increase")
        out.append((math.hypot(y-x, h-z), h-z))
    return out


def profile(kind="rolling", params=None):
    if kind == "connecting":
        return read_profile(HERE / "connecting.csv")
    p = parameters(params)
    # Sum of the deviations is zero. Each synthetic segment has equal arc length.
    deviations = {"uniform": [0]*10, "rolling": [-.08, .04, .10, -.02, -.13, .06, .11, -.04, .02, -.06],
                  "scarp": [-.08, 0, .04, .25, -.15, -.06, 0, .01, .04, -.05]}[kind]
    length = p["dTankerRouteKm"]*100
    return [(length, p["hTankerClimbM"]/10 + length*d) for d in deviations]


@dataclass(frozen=True)
class Ops:
    pack: float = 1.5        # installed cells / v0.43 cell mass
    mu: float = .42
    soil: float = 1.0       # rolling multiplier
    slip: float = .13       # slip at full traction demand
    aux: float = 35         # W moving only
    mine_w: float = 350     # per plug, grid side
    ridge_w: float = 350
    eta: float = .90
    plugs: int = 1
    docks: int = 1
    failure: float = 0      # per return
    repair: float = 36      # mean hours
    seed: int = 43

    def __post_init__(self):
        if any(not math.isfinite(x) or x < 0 for x in asdict(self).values()):
            raise ValueError("Negative or nonfinite setting")
        if min(self.pack, self.mu, self.soil, self.eta, self.mine_w, self.ridge_w) <= 0:
            raise ValueError("Missing traction, capacity or charging power")
        if self.eta > 1 or self.slip >= 1 or self.failure > 1:
            raise ValueError("Invalid efficiency, slip or failure probability")
        if any(type(i) is not int or i < 1 for i in (self.plugs, self.docks)):
            raise ValueError("Invalid resource count")


def legs(a, p, route, o):
    design = a["tanker"]
    cells = design["batteryKg"] * o.pack
    dry = design["massKg"] + (cells-design["batteryKg"])*(1+C["fTankerMargin"])*(1+1/p["tankerPayloadRatio"])
    cap = cells*SE
    g, eta = C["gL"], p["etaDrive"]
    crr = o.soil*p["eTankerWhPerKgKm"]*3.6*eta/g
    result = dict(capWh=cap, dryKg=dry, crr=crr, block="")
    for sign, name in [(1, "up"), (-1, "down")]:
        kg = dry + (p["tankerWaterKg"] if sign == 1 else 0)
        rows = []
        for i, (length, dz) in enumerate(route[::sign]):
            sine = sign*dz/length
            cosine = math.sqrt(1-sine*sine)
            force = kg*g*(sine+crr*cosine)
            use = abs(force)/(o.mu*kg*g*cosine)
            if use > 1 + 1e-12:
                result["block"] = f"{name} segment {i+1} exceeds {'braking' if force<0 else 'traction'} limit"
                return result
            slip = o.slip*use
            hours = length/(p["vTankerMps"]*(1-slip))/3600
            wheel = max(0, force)*length/3600
            drive = wheel/(eta*(1-slip))
            rows.append(dict(m=length, rise=sign*dz, grade=sine/cosine, forceN=force, use=use,
                             slip=slip, hours=hours, wheelWh=wheel, brakeWh=max(0,-force)*length/3600,
                             driveWh=drive, wh=drive+o.aux*hours))
        wh = sum(x["wh"] for x in rows)
        result[name] = dict(hours=sum(x["hours"] for x in rows), wh=wh, segments=rows)
        if wh > cap*DOD + 1e-8 and not result["block"]:
            result["block"] = f"{name} needs {wh:.0f} Wh · usable {cap*DOD:.0f} Wh"
    return result


def reserve(heap, arrival, duration):
    start = max(arrival, heap[0])
    heapq.heapreplace(heap, start+duration)
    return start


def simulate(rate=1000, fleet=3, kind="rolling", ops=Ops(), days=365, warm=30, params=None,
             route=None, trace_h=0):
    """Arrival-ordered finite fleet simulation. Summaries cover [warm, warm+days] in days."""
    if type(fleet) is not int or fleet < 1 or days <= 0 or warm < 0 or not math.isfinite(days+warm):
        raise ValueError("Invalid fleet or horizon")
    p = parameters(params)
    if route is None:
        route = profile(kind, p)
    else:
        kind = "user profile"
    if not route or any(not math.isfinite(l+z) or l <= abs(z) for l, z in route):
        raise ValueError("Invalid segment geometry")
    p.update(dTankerRouteKm=sum(x for x, _ in route)/1000, hTankerClimbM=sum(z for _, z in route))
    a = aggregate(rate, p)
    travel = legs(a, p, route, ops)
    w = p["tankerWaterKg"]
    t0, end = warm*24, (warm+days)*24
    cap = travel["capWh"]
    # A vehicle is in exactly one interval. Fill and recharge may overlap within it.
    # State rows: enter, leave, phase, payload start/end, battery start/end.
    traces = [[] for _ in range(fleet)]
    totals = dict(filledKg=0., deliveredKg=0., driveWh=0., mineGridWh=0., ridgeGridWh=0.,
                  parkedH=0., movingH=0., mineQueueH=0., plugQueueH=0., ridgeQueueH=0.,
                  repairH=0., dockH=0., minePlugH=0., trips=0)
    initial, final = [0., 0.], [0., 0.]
    minimum = cap

    def overlap(t, u):
        return max(0., min(u, end)-max(t, t0))

    def row(t, u, phase, m0, m1, b0, b1):
        """Clip each resource integral to the requested window, including partial drives."""
        nonlocal minimum
        if u <= t or t >= end:
            return
        if t < trace_h:
            traces[i].append([t, u, phase, m0, m1, b0, b1])
        h = overlap(t, u)
        moving = phase in ("Up", "Down")
        totals["movingH" if moving else "parkedH"] += h
        if phase == "Repair":
            totals["repairH"] += h
        def battery_at(time):
            if time >= u:
                return b1
            if time <= t:
                return b0
            if not moving:
                return b0+(b1-b0)*(time-t)/(u-t)
            remaining_h, value = time-t, b0
            for segment in travel[phase.lower()]["segments"]:
                portion = min(segment["hours"], remaining_h)
                value -= portion*segment["wh"]/segment["hours"]
                remaining_h -= portion
                if remaining_h <= 0:
                    break
            return value

        if moving:
            totals["driveWh"] += battery_at(t0)-battery_at(end)
        elif m1 > m0:
            totals["filledKg"] += (m1-m0)*h/(u-t)
        elif m1 < m0 and t0 < u <= end:
            totals["deliveredKg"] += m0-m1
            totals["trips"] += 1
        for time, state in ((t0, initial), (end, final)):
            if t < time <= u or time == t == 0:
                f = (time-t)/(u-t)
                # Batch delivery at completion, including when it falls on the cutoff.
                state[0] += m0+(m1-m0)*(f if m1 >= m0 else int(time == u))
                state[1] += battery_at(time)
        minimum = min(minimum, battery_at(end), b0)

    def service(t, depart, start, finish, charge, charged, battery, mine):
        # Split at every state change so interpolation also works at arbitrary cutoffs.
        edges = sorted(set([t, start, finish, charge, charged, depart]))
        def soc(x):
            if x >= charged:
                return cap
            return battery+max(0, x-charge)*power*ops.eta
        def mass(x):
            if mine:
                return w*min(1, max(0, (x-start)/(finish-start)))
            return w if x < finish else 0.
        for left, right in zip(edges, edges[1:]):
            labels = []
            if start <= left < finish:
                labels.append("Fill" if mine else "Thaw")
            if charge <= left < charged:
                labels.append("Charge")
            phase = " + ".join(labels) or ("Mine queue" if mine else "Ridge queue")
            row(left, right, phase, mass(left), mass(right), soc(left), soc(right))

    q = [(0., i, True, cap) for i in range(fleet)]
    rng = [random.Random(ops.seed*100003+i) for i in range(fleet)]
    filler, plugs, docks = [0.], [0.]*ops.plugs, [0.]*ops.docks
    while q:
        t, i, mine, battery = heapq.heappop(q)
        if t >= end:
            break
        if travel["block"]:
            row(0, end, "Hold", 0, 0, cap, cap)
            continue
        power = ops.mine_w if mine else ops.ridge_w
        duration = max(0, cap-battery)/(power*ops.eta)
        if mine:
            start = reserve(filler, t, a["fillHours"])
            finish = start+a["fillHours"]
            charge = reserve(plugs, t, duration) if duration else t
            totals["mineQueueH"] += overlap(t, start)
            totals["plugQueueH"] += overlap(t, charge)
            totals["minePlugH"] += overlap(charge, charge+duration)
        else:
            stop = p["tTankerRechargeH"]
            start = charge = reserve(docks, t, max(stop, duration))
            finish = start+stop
            totals["ridgeQueueH"] += overlap(t, start)
            totals["dockH"] += overlap(start, start+max(stop, duration))
        charged = charge+duration
        depart = max(finish, charged)
        totals["mineGridWh" if mine else "ridgeGridWh"] += power*overlap(charge, charged)
        service(t, depart, start, finish, charge, charged, battery, mine)
        leg = travel["up" if mine else "down"]
        arrive = depart + leg["hours"]
        mass = w if mine else 0
        remaining = cap-leg["wh"]
        row(depart, arrive, "Up" if mine else "Down", mass, mass, cap, remaining)
        if not mine and ops.failure and rng[i].random() < ops.failure:
            ready = arrive+ops.repair*rng[i].uniform(.5, 1.5)
            row(arrive, ready, "Repair", 0, 0, remaining, remaining)
            arrive = ready
        heapq.heappush(q, (arrive, i, not mine, remaining))

    grid = totals["mineGridWh"]+totals["ridgeGridWh"]
    thaw = totals["deliveredKg"]*a["thawW"]*24/rate
    parked = totals["parkedH"]*p["PTankerW"]
    totals.update(startKg=initial[0], endKg=final[0], startWh=initial[1], endWh=final[1],
                  minSOC=minimum/cap, chargeLossWh=grid*(1-ops.eta), parkedWh=parked, thawWh=thaw,
                  haulGridWh=grid+parked+thaw, kgDay=totals["deliveredKg"]/days,
                  curtailedKg=max(0., days*rate-totals["filledKg"]),
                  massErrorKg=initial[0]+totals["filledKg"]-totals["deliveredKg"]-final[0],
                  energyErrorWh=initial[1]+grid*ops.eta-totals["driveWh"]-final[1],
                  timeErrorH=totals["movingH"]+totals["parkedH"]-fleet*days*24)
    return dict(fleet=fleet, rate=rate, kind=kind, days=days, warm=warm, params=p, ops=asdict(ops),
                aggregate=a, legs=travel, summary=totals, trace=traces)


def size_fleet(rate=1000, target_fraction=.98, max_units=6, **kwargs):
    """Scan integer fleet sizes. Retain nonmonotonic results for finite or stochastic runs."""
    if not 0 < target_fraction <= 1 or max_units < 1:
        raise ValueError("Check service threshold and search range")
    rates = [simulate(rate, n, **kwargs)["summary"]["kgDay"] for n in range(1, max_units+1)]
    first = next((n for n, value in enumerate(rates, 1) if value >= rate*target_fraction), None)
    return dict(required=first, targetKgDay=target_fraction*rate, kgDay=rates)


def minimum_pack(kind="rolling", ops=Ops(), params=None):
    """Find the continuous cell mass multiplier meeting both reserves. No design contingency."""
    p = parameters(params)
    route = profile(kind, p)
    p.update(dTankerRouteKm=sum(x for x, _ in route)/1000, hTankerClimbM=sum(z for _, z in route))
    a = aggregate(params=p)
    lo, hi = 0., 1.
    while legs(a, p, route, replace(ops, pack=hi))["block"]:
        hi *= 2
        if hi > 1024:
            return None
    for _ in range(48):
        mid = (lo+hi)/2
        if legs(a, p, route, replace(ops, pack=mid))["block"]:
            lo = mid
        else:
            hi = mid
    return hi
