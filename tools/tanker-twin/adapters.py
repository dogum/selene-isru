"""Python and file adapters. Run from this directory with Python 3.11+."""
import argparse
import csv
import json
import sys
from pathlib import Path

from twin import Ops, aggregate, read_profile, simulate


def from_selene(result, params, fleet=None, **kwargs):
    """Use actual water production and the normalized inputs that generated a Selene result."""
    if result["site"] != "polar" or not result.get("ridgePlant"):
        raise ValueError("Select polar / ridge")
    p = result["ridgePlant"]
    rate = result["production"]["waterKgPerDay"]
    a = aggregate(rate, params)
    for key, v in {"tankerCount": a["count"], "tankerMassKg": a["tanker"]["massKg"],
                   "cycleHours": a["cycleHours"], "haulPowerW": a["haulPowerW"],
                   "roundTripWh": a["roundTripWh"]}.items():
        if abs(p[key]-v) > 1e-8*max(1, abs(v)):
            raise ValueError("Result and v0.43 parameters disagree on "+key)
    return simulate(rate, p["tankerCount"] if fleet is None else fleet, params=params, **kwargs)


def from_checkout(root, params, **kwargs):
    """Call the checkout's full plant, including power supply, without changing files."""
    sys.path.insert(0, str(Path(root).resolve()/"python"))
    try:
        from selene_isru.engine import simulate as plant
        from selene_isru.normalize import normalize_params
        import selene_isru.engine as engine
        if not Path(engine.__file__).resolve().is_relative_to(sys.path[0]):
            raise RuntimeError("Another Selene checkout is loaded. Start a fresh interpreter.")
        normalized, warnings = normalize_params(params)
        result = plant(normalized)
        output = from_selene(result, normalized, **kwargs)
        output.update(upstream=result["ridgePlant"], normalization=warnings)
        return output
    finally:
        sys.path.pop(0)


def export(result, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    (folder/"run.json").write_text(json.dumps(result, indent=2, allow_nan=False), encoding="utf-8")
    with (folder/"events.csv").open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["unit","start_h","end_h","activity","start_kg","end_kg","start_Wh","end_Wh"])
        for unit, rows in enumerate(result["trace"], 1):
            writer.writerows([unit, *r] for r in rows)
    with (folder/"segments.csv").open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["leg","index","m","rise","grade","forceN","use","slip","hours","wheelWh",
                         "brakeWh","driveWh","wh"])
        for name in ("up","down"):
            for j, seg in enumerate(result["legs"].get(name, {}).get("segments", []), 1):
                writer.writerow([name, j, *seg.values()])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rate", type=float, default=1000)
    parser.add_argument("--fleet", type=int)
    parser.add_argument("--kind", choices=["rolling", "uniform", "scarp", "connecting"], default="rolling")
    parser.add_argument("--profile", type=Path, help="horizontal_m,elevation_m CSV")
    parser.add_argument("--ops", default="{}", help="Ops fields as JSON")
    parser.add_argument("--days", type=float, default=365)
    parser.add_argument("--warm", type=float, default=30)
    parser.add_argument("--out", default="output")
    parser.add_argument("--checkout", type=Path, help="optional local Selene checkout")
    parser.add_argument("--params", type=Path, help="flat JSON of Selene inputs")
    args = parser.parse_args()
    params = json.loads(args.params.read_text()) if args.params else {}
    kw = dict(ops=Ops(**json.loads(args.ops)), days=args.days, warm=args.warm, kind=args.kind,
              trace_h=(args.days+args.warm)*24, route=read_profile(args.profile) if args.profile else None)
    if args.checkout:
        result = from_checkout(args.checkout, {"site":"polar","polarLayout":"ridge",
                               "targetKgPerDay":args.rate, **params}, fleet=args.fleet, **kw)
    else:
        result = simulate(args.rate, args.fleet if args.fleet is not None else 3, params=params, **kw)
    export(result, args.out)
    print(result["legs"]["block"] or "Dispatched", json.dumps(result["summary"], indent=2))
