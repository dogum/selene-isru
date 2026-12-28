"""Precompute deterministic scenarios for the offline 3D viewer and engineering tables."""
from dataclasses import asdict, replace
import csv
import json
from pathlib import Path
from statistics import mean

from twin import HERE, Ops, profile, simulate

CASES = {
    "Nominal": Ops(),
    "Repairs": Ops(failure=.15, repair=60),
    "Slow charge": Ops(ridge_w=110),
    "Two docks": Ops(docks=2),
    "Stock pack": Ops(pack=1),
}
RATES = [67.26, 1000, 1500, 2000, 2400]
ROUTES = ["rolling","uniform","scarp","connecting"]


def table(path, rows):
    with path.open("w",newline="") as f:
        w = csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def rounded(obj):
    if isinstance(obj,float):
        return round(obj,8)
    if isinstance(obj,list):
        return [rounded(x) for x in obj]
    if isinstance(obj,dict):
        return {k:rounded(v) for k,v in obj.items()}
    return obj


def build(out):
    out.mkdir(exist_ok=True,parents=True)
    db = dict(rates=RATES, routes={k:profile(k) for k in ROUTES}, options={k:asdict(v) for k,v in CASES.items()},
              runs={}, travel={}, baseline={})
    rows = []
    for k in ROUTES:
        for mode,o in CASES.items():
            for rate in RATES:
                for n in range(1,7):
                    r = simulate(rate,n,k,o,trace_h=720 if rate < 100 else 144)
                    s, a, l = r["summary"], r["aggregate"], r["legs"]
                    for field in ("massErrorKg","energyErrorWh","timeErrorH"):
                        if abs(s[field]) > 1e-5:
                            raise ArithmeticError((k,mode,rate,n,field,s[field]))
                    rows.append(dict(route=k,mode=mode,target=rate,fleet=n,baselineCount=a["count"],
                                     blocked=l["block"],dryFleetKg=l["dryKg"]*n,**s))
                    db["baseline"][f"{k}/{rate}"] = a
                    db["travel"][f"{k}/{mode}"] = l
                    db["runs"][f"{k}/{mode}/{rate}/{n}"] = [s,r["trace"]]
    table(out/"sweep.csv",rows)
    page = (HERE/"viewer.html").read_text(encoding="utf-8")
    scene = (HERE/"scene.js").read_text(encoding="utf-8")
    (out/"Selene-Tanker.html").write_text(page.replace("/*SCENE*/",scene).replace("/*DATA*/",
        json.dumps(rounded(db),allow_nan=False,separators=(",",":"))),encoding="utf-8")
    print(len(rows),"cases checked")
    for key in ("massErrorKg","energyErrorWh","timeErrorH"):
        print("Max absolute", key, max(abs(r[key]) for r in rows))


def replicate(out):
    draws,summary = [],[]
    for n in range(2,6):
        values = []
        for seed in range(43,75):
            s = simulate(1000,n,ops=replace(CASES["Repairs"], seed=seed))["summary"]
            values.append(s["kgDay"])
            draws.append(dict(fleet=n,seed=seed,**s))
        values.sort()
        summary.append(dict(fleet=n,mean=mean(values),minimum=values[0],maximum=values[-1],
                            atLeast980=sum(v >= 980 for v in values),runs=len(values)))
    table(out/"replicates.csv",draws)
    table(out/"reliability.csv",summary)
    print(summary)


if __name__ == "__main__":
    import sys
    path = Path(sys.argv[1] if len(sys.argv)>1 else "output")
    build(path)
    replicate(path)
