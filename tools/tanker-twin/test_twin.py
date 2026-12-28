import json
import math
import os
import struct
import subprocess
import sys
import unittest
from pathlib import Path

from adapters import from_checkout
from twin import C, DATA, DOD, Ops, P, SE, aggregate, profile, simulate, minimum_pack, size_fleet

ROOT = os.environ.get("SELENE_ROOT")


class Checks(unittest.TestCase):
    def balance(self, r):
        s = r["summary"]
        for k in ("massErrorKg", "timeErrorH", "energyErrorWh"):
            self.assertLess(abs(s[k]), 1e-5, k)
        self.assertGreaterEqual(s["minSOC"], 1-DOD-1e-10)
        self.assertAlmostEqual(s["filledKg"]+s["curtailedKg"], r["rate"]*r["days"], places=6)
        self.assertAlmostEqual(s["haulGridWh"]+s["startWh"], s["driveWh"]+s["chargeLossWh"]+
                               s["endWh"]+s["thawWh"]+s["parkedWh"], places=5)
        self.assertLessEqual(s["dockH"], 24*r["days"]*r["ops"]["docks"]+1e-8)
        self.assertLessEqual(s["minePlugH"], 24*r["days"]*r["ops"]["plugs"]+1e-8)

    def test_reference(self):
        a = aggregate()
        self.assertAlmostEqual(a["awayHours"], 20.69958847736625)
        self.assertAlmostEqual(a["cycleHours"], 39.89958847736625)
        self.assertAlmostEqual(a["haulPowerW"], 8560.285771118823)
        self.assertEqual(a["count"], 3)
        self.assertEqual(aggregate(67.26)["count"], 2)
        self.assertEqual(aggregate(1000, {"dTankerRouteKm":50})["count"], 7)
        self.assertEqual(aggregate(2400)["cycleHours"], 20+a["driveHours"]*2)
        t = a["tanker"]
        self.assertAlmostEqual(t["climbWh"], t["batteryKg"]*SE*DOD)
        self.assertAlmostEqual(t["massKg"], 1.38*(t["tankKg"]+t["batteryKg"]+
                               (800+t["tankKg"]+t["batteryKg"])/1.5))

    def test_infeasible(self):
        for r in [simulate(kind="scarp"), simulate(ops=Ops(pack=1)), simulate(ops=Ops(mu=.1))]:
            self.balance(r)
            self.assertTrue(r["legs"]["block"])
            self.assertEqual(r["summary"]["trips"], 0)

    def test_partial_intervals_and_queues(self):
        for warm in (0, .1, .8, .93, 1.3, 15.62):
            for days in (.003, .8, 13.213):
                r = simulate(2400, 6, warm=warm, days=days,
                             ops=Ops(mine_w=21, ridge_w=110, failure=.45, repair=33))
                self.balance(r)
        for key in ("mineQueueH","ridgeQueueH","plugQueueH","repairH"):
            self.assertGreater(r["summary"][key], 0)

    def test_trace_and_resources(self):
        end = 2400
        r = simulate(2400, 6, days=100, warm=0, trace_h=end, ops=Ops(failure=.2, mine_w=45))
        self.balance(r)
        tasks = []
        for rows in r["trace"]:
            last, w, b = 0., 0., r["legs"]["capWh"]
            for t, u, phase, m0, m1, b0, b1 in rows:
                self.assertAlmostEqual(t,last)
                self.assertAlmostEqual(m0,w)
                self.assertAlmostEqual(b0,b)
                self.assertTrue(0 <= m1 <= 800)
                self.assertTrue(b1 <= r["legs"]["capWh"]+1e-8)
                if "Fill" in phase or "Thaw" in phase:
                    tasks.append((phase.split()[0], t, u))
                last,w,b = u,m1,b1
            self.assertGreaterEqual(last,end)
        for key in ("Fill","Thaw"):
            intervals = sorted((t,u) for k,t,u in tasks if k == key)
            for prev, nxt in zip(intervals, intervals[1:]):
                self.assertLessEqual(prev[1],nxt[0]+1e-9)

    def test_exact_delivery_and_startup(self):
        first = simulate(days=3, warm=0)["legs"]["up"]["hours"] + 19.2 + 10
        for dt, n in [(-.001, 0), (.001, 1)]:
            r = simulate(days=(first+dt)/24, warm=0)
            self.balance(r)
            self.assertEqual(r["summary"]["trips"],n)

    def test_grade_work(self):
        for k in ("uniform","rolling","connecting"):
            r = simulate(kind=k)
            self.balance(r)
            for name, payload in [("up",800),("down",0)]:
                kg = r["legs"]["dryKg"]+payload
                for x in r["legs"][name]["segments"]:
                    roll = r["legs"]["crr"]*math.sqrt(x["m"]**2-x["rise"]**2)
                    self.assertAlmostEqual(x["wheelWh"]-x["brakeWh"], kg*C["gL"]*(roll+x["rise"])/3600)
                    self.assertAlmostEqual(x["driveWh"]*P["etaDrive"]*(1-x["slip"]), x["wheelWh"])
                    self.assertLessEqual(x["use"],1)

    def test_ideal_and_capacity(self):
        r = simulate(1000, 2, ops=Ops(slip=0, aux=0, pack=1))
        self.balance(r)
        self.assertAlmostEqual(r["legs"]["up"]["hours"],aggregate()["driveHours"])
        self.assertLess(abs(r["summary"]["kgDay"]-38400/aggregate()["cycleHours"]), 800/365)
        self.assertAlmostEqual(simulate(2400,6)["summary"]["kgDay"], 1920, delta=800/365)
        self.assertGreater(simulate(2400,4,ops=Ops(docks=2))["summary"]["kgDay"],2352)

    def test_sizing(self):
        ratio = minimum_pack()
        self.assertGreater(ratio, 1.2)
        self.assertFalse(simulate(ops=Ops(pack=ratio+1e-5))["legs"]["block"])
        self.assertTrue(simulate(ops=Ops(pack=ratio-1e-5))["legs"]["block"])
        self.assertIsNone(minimum_pack("scarp"))
        self.assertEqual(size_fleet()["required"],3)
        self.assertIsNone(size_fleet(2400)["required"])
        self.assertEqual(size_fleet(2400,ops=Ops(docks=2))["required"],4)

    def test_seed(self):
        def run(seed):
            return simulate(1000,3,ops=Ops(failure=.15,repair=60,seed=seed))["summary"]["repairH"]
        self.assertEqual(run(1),run(1))
        self.assertNotEqual(run(1),run(2))

    def test_reject_invalid(self):
        for f in [lambda: aggregate(0),lambda: aggregate(params={"dTankerRouteKm":2000}),
                  lambda: simulate(fleet=0),lambda: simulate(route=[(1,2)]),lambda: Ops(mu=0)]:
            with self.assertRaises(ValueError):
                f()

    @unittest.skipUnless(ROOT, "Set SELENE_ROOT to the upstream checkout")
    def test_upstream(self):
        sys.path.insert(0, str(Path(ROOT)/"python"))
        from selene_isru.modules.ridge_plant import tanker_fleet, tanker_power_w
        from selene_isru.constants import DEFAULTS, c
        for k,v in C.items():
            self.assertEqual(c(k),v)
        for k,v in P.items():
            self.assertEqual(DEFAULTS[k],v)
        cases = [(v,{}) for v in (10,67.26,100,1000,1920,2400)]
        cases += [(1000,{"dTankerRouteKm":50}), (3200,{"tankerWaterKg":400,"vTankerMps":.5,
                  "hTankerClimbM":320,"etaDrive":.8,"Tpsr":70,"tTankerRechargeH":4})]
        ts = json.loads(subprocess.check_output(["node","compare.mjs",ROOT],input=json.dumps(cases),text=True))
        def check(a,b):
            for key,v in a.items():
                if isinstance(v,dict):
                    check(v,b[key])
                else:
                    self.assertTrue(math.isclose(v,b[key],rel_tol=1e-12,abs_tol=1e-10),key)
        for (rate,p), expected in zip(cases,ts,strict=True):
            py = tanker_fleet({**DEFAULTS,**p},rate)
            py["haulPowerW"] = tanker_power_w(py)
            check(py,expected)
            check(py,aggregate(rate,p))
        for source in ("reactor","beam","cable"):
            r = from_checkout(ROOT,dict(site="polar",polarLayout="ridge",minePower=source,targetKgPerDay=1000))
            self.assertAlmostEqual(r["upstream"]["tankerFleetKg"],2689.029759437595)
        raw = Path(ROOT,"packages/app/src/assets/terrain/connecting-ridge.bin").read_bytes()
        z = struct.unpack_from("<49h",raw,48*97*2)
        for (length,dz),a,b in zip(profile("connecting"),z,z[1:]):
            self.assertAlmostEqual(dz,(b-a)*.02)
            self.assertAlmostEqual(length,math.hypot(5,dz))
        print("Checked 8 Python and TypeScript tanker cases, 3 plant supplies and 48 terrain segments at",DATA["commit"])


if __name__ == "__main__":
    unittest.main()
