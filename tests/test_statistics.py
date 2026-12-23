"""Cross-check worksheet results against independent standard-library calculations."""
from fractions import Fraction
import math
from pathlib import Path
import random
import statistics
import sys
import unittest
from unittest.mock import patch

import sympy as s

import arc
from arc import engine, runtime
from arc.plugins import InputError

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = runtime.build_registry()


def row(x="", y="", freq=""):
    return list(map(str, (x, y, freq)))


def exact(data, key):
    return data[key]["exact"]["text"]


def number(data, key):
    return float(data[key]["approx"]["text"])


class OptionalPage(unittest.TestCase):
    def test_registry_and_assets(self):
        def exists(name):
            return (ROOT/name).is_file()

        files = ["arc/stat_table.py", *("web/statistics/"+name for name in arc.PAGE_FILES["statistics"])]
        expected = "statistics" if arc.ENABLE_STATISTICS and all(map(exists, files)) else ""
        self.assertEqual(arc.page_plugins(exists), expected)
        for missing in files:
            self.assertEqual(arc.page_plugins(lambda name: name != missing), "")
        with patch.object(arc, "ENABLE_STATISTICS", False):
            self.assertEqual(arc.page_plugins(exists), "")
        for disabled in [patch.object(runtime, "ENABLE_STATISTICS", False),
                         patch.dict(sys.modules, {"arc.stat_table": None})]:
            with disabled:
                registry = runtime.build_registry()
                self.assertNotIn("stat-table", registry.installed)
                self.assertIsNone(registry.find("action", "table"))
                self.assertIn("statistics", registry.installed)
                result = runtime.dispatch(registry, dict(op="calculate", source="mean([1,4])"), engine.Session())
                self.assertEqual(result["exact"]["text"], "5/2")
                graph = runtime.dispatch(registry, dict(op="plot", sources=["x^2"], min=-2, max=2, steps=32), engine.Session())
                self.assertEqual(graph["curves"][0]["ys"][16], 0)


@unittest.skipUnless("stat-table" in REGISTRY.installed, "optional worksheet disabled")
class Statistics(unittest.TestCase):
    def setUp(self):
        self.session = engine.Session()

    def run_table(self, rows, task="x", **options):
        return runtime.dispatch(REGISTRY, dict(op="table", rows=rows, task=task, **options), self.session)

    def stats(self, rows, task="x", **options):
        return self.run_table(rows, task, **options)["metrics"]

    def test_casio_weighted_sample(self):
        data = [row(v, "", w) for v, w in enumerate([1,2,1,2,2,2,3,4,2,1], 1)]
        result = self.stats(data, frequency=True)
        sample = [int(x) for x, _, w in data for _ in range(int(w))]
        self.assertEqual(exact(result, "n"), "20")
        self.assertEqual(exact(result, "X.mean"), str(Fraction(sum(sample), len(sample))))
        self.assertAlmostEqual(number(result, "X.std"), statistics.pstdev(sample), places=10)
        self.assertAlmostEqual(number(result, "X.sampleStd"), statistics.stdev(sample), places=10)
        self.assertEqual(exact(self.stats(data), "n"), "10")

    def test_ti_pairs_and_linear_fit(self):
        xs, ys = [3,5,8,10], [7,2,3,1]
        data = [row(*pair) for pair in zip(xs, ys)]
        metrics = self.stats(data, "pair")
        fit = self.stats(data, "linear")
        ref = statistics.linear_regression(xs, ys)
        self.assertAlmostEqual(number(fit, "a"), ref.intercept, places=10)
        self.assertAlmostEqual(number(fit, "b"), ref.slope, places=10)
        self.assertAlmostEqual(number(metrics, "r"), statistics.correlation(xs, ys), places=10)
        self.assertAlmostEqual(number(fit, "r2"), statistics.correlation(xs, ys)**2, places=10)
        self.assertAlmostEqual(number(metrics, "sampleCov"), statistics.covariance(xs, ys), places=10)
        self.assertEqual(exact(metrics, "products"), str(sum(x*y for x,y in zip(xs,ys))))

    def test_random_weighted_against_expanded_fractions(self):
        rng = random.Random(55)
        for k in range(30):
            data = [row(Fraction(rng.randint(-30,30), rng.randint(1,6)),
                        Fraction(rng.randint(-10,10), rng.randint(1,6)), rng.randint(1,7))
                    for _ in range(rng.randint(3,16))]
            result = self.stats(data, "pair", frequency=True, options={"digits":24})
            expanded = [[Fraction(record[i]) for record in data for _ in range(int(record[2]))]
                        for i in range(2)]
            for axis, vals in zip("XY", expanded):
                ordered = sorted(vals)
                half = len(vals)//2
                expected = dict(mean=statistics.mean(vals), sum=sum(vals), squares=sum(v*v for v in vals),
                                min=min(vals), max=max(vals), median=statistics.median(vals),
                                variance=statistics.pvariance(vals), sampleVar=statistics.variance(vals),
                                q1=statistics.median(ordered[:half]), q3=statistics.median(ordered[-half:]),
                                range=max(vals)-min(vals))
                for label, value in expected.items():
                    self.assertEqual(exact(result, axis+"."+label), str(value), (k, label, data))
                self.assertAlmostEqual(number(result, axis+".std"), math.sqrt(expected["variance"]), places=11)
                self.assertAlmostEqual(number(result, axis+".sampleStd"), math.sqrt(expected["sampleVar"]), places=11)
            xs, ys = expanded
            xy = sum(x*y for x, y in zip(xs,ys))
            cov = xy/len(xs)-statistics.mean(xs)*statistics.mean(ys)
            self.assertEqual(exact(result, "cov"), str(cov))
            self.assertEqual(exact(result, "sampleCov"), str(cov*len(xs)/(len(xs)-1)))
            self.assertEqual(exact(result, "products"), str(xy))
            if len(set(xs)) > 1 and len(set(ys)) > 1:
                xx, yy = [list(map(float, data)) for data in expanded]
                self.assertAlmostEqual(number(result,"r"),statistics.correlation(xx,yy),places=11)
                fit = self.stats(data,"linear",frequency=True,options={"digits":24})
                ref = statistics.linear_regression(xx,yy)
                self.assertAlmostEqual(number(fit,"a"),ref.intercept,places=10)
                self.assertAlmostEqual(number(fit,"b"),ref.slope,places=10)

    def test_cas_functions_references_and_no_state_writes(self):
        c = engine.Context(REGISTRY, self.session, {})
        for source in ["a:=3", "f(x):=x^2+a", "X1:=100", "7/3"]:
            c.compute(source)
        self.session.ans = s.Rational(7,3)
        data = [row("sqrt(4)", "f(x1)", "nCr(3,2)"), row("Y1+sin(30)", "X2*2", "F1-1"),
                row("a+Ans", "phys(c)", "1"), row("int(x,x,0,2)", "Y3-X1", "")]
        preview = self.run_table(data, "preview", frequency=True, options={"angle":"deg"})["cells"]
        self.assertEqual([[item and item.get("exact") for item in line] for line in preview],
                         [["2","7","3"], ["15/2","15","2"], ["16/3","299792458","1"], ["2","299792456",None]])
        self.assertEqual(exact(self.stats(data, frequency=True, options={"angle":"deg"}), "X.sum"), "85/3")
        self.assertEqual(self.session.variables, {"a":3, "X1":100})
        self.assertEqual(self.session.ans, s.Rational(7,3))
        self.assertEqual(self.session.memory, 0)
        self.assertAlmostEqual(number(self.stats([row("sin(30)")]), "X.mean"), math.sin(30), places=10)
        self.assertEqual(exact(self.stats([row("0.1"),row("0.2")]),"X.sum"),"3/10")

    def test_singletons_repeated_data_and_missing_samples(self):
        for data in [[row(5)], [row(5),row(5),row(5)]]:
            result = self.stats(data)
            self.assertEqual(exact(result,"X.std"),"0")
            for key in ("q1","median","q3"):
                self.assertEqual(exact(result,"X."+key),"5")
        self.assertIsNone(self.stats([row(5)])["X.sampleVar"])
        self.assertEqual(exact(self.stats([row(5,"",2)],frequency=True),"X.sampleVar"),"0")
        self.assertIsNone(self.stats([row(1,2)],"pair")["sampleCov"])
        data=[row(1,5),row(),row(2,5)]
        self.assertIsNone(self.stats(data,"pair")["r"])
        fit=self.stats(data,"linear")
        self.assertIsNone(fit["r2"])
        self.assertIsNone(fit["r"])
        self.assertEqual(exact(fit,"b"),"0")
        data=[row(2,""),row("",4)]
        self.assertEqual(exact(self.stats(data,"x"),"X.sum"),"2")
        self.assertEqual(exact(self.stats(data,"y"),"Y.sum"),"4")
        with self.assertRaisesRegex(InputError, "Y1"):
            self.stats(data, "pair")

    def test_models_and_residuals(self):
        cases={
            "linear":(lambda x: 3-2*x,[3,-2]),
            "quadratic":(lambda x: 2+3*x-x*x,[2,3,-1]),
            "cubic":(lambda x: 1-5*x+7*x*x-2*x**3,[1,-5,7,-2]),
            "exp":(lambda x: 3*2**x,[3,math.log(2)]),
            "log":(lambda x: "3-2*ln("+str(x)+")",[3,-2]),
            "power":(lambda x: Fraction(2,x**2),[2,-2]),
            "inverse":(lambda x: 7+Fraction(3,x),[7,3]),
        }
        for model,(function,coeffs) in cases.items():
            with self.subTest(model=model):
                data=[row(x,function(x),x+1) for x in range(1,8)]
                fit=self.stats(data,model,frequency=True)
                for key,value in zip("abcd",coeffs):
                    self.assertAlmostEqual(number(fit,key),value,places=10)
                self.assertAlmostEqual(number(fit,"r2"),1,places=10)
                if model in ("log","exp","power"):
                    self.assertTrue(fit["a"]["numeric"])
                    self.assertIsNone(fit["a"]["exact"])
        # Nonzero residuals, independently verify weighted normal equations.
        rows=[row(x,y,w) for x,y,w in [(1,3,2),(1,4,1),(2,6,7),(3,1,4),(5,-4,8),(9,-9,1)]]
        fit=self.stats(rows,"quadratic",frequency=True)
        a,b,c=[Fraction(exact(fit,key)) for key in "abc"]
        for degree in range(3):
            self.assertEqual(sum(w*(a+b*x+c*x*x-y)*x**degree for x,y,w in
                                 (map(int,line) for line in rows)),0)

    def test_invalid_cells_and_input_contracts(self):
        for src in ["1/0","unknown","x:=5","clear(z)","sqrt(-1)","[1,2]","oo","i","sqrt(-1)^2",
                    "log(-1)", "0^0", "tan(pi/2)", "X3", "X1", "solve(x=2,x)","1+"]:
            with self.subTest(src=src):
                data=[row(src,2)]
                cells=self.run_table(data,"preview")["cells"]
                self.assertIn("X1",cells[0][0]["error"])
                self.assertEqual(cells[0][1]["exact"],"2")
                with self.assertRaisesRegex(InputError,"X1"):
                    self.stats(data)
        self.assertEqual(self.session.variables,{})
        with self.assertRaisesRegex(InputError,"循环"):
            self.stats([row("y2"),row(1,"x1")])
        for bad in [None,"1",{},[row(1)]*161,[[1,2,3]],[["1","2"]],[row("1"*513)]]:
            with self.assertRaises(InputError):
                self.stats(bad)
        for task in ("",None,"bogus",[]):
            with self.assertRaises(InputError):
                self.stats([row(1)],task)
        for f in ("0","-1","1/2","z","10001"):
            data=[row(2,"",f)]
            with self.assertRaisesRegex(InputError,"F1"):
                self.stats(data,frequency=True)
            self.assertEqual(exact(self.stats(data),"n"),"1")
        for values in [[],[row()],[row("","",2)],[row(3,4,9999),row(4,5,2)]]:
            with self.assertRaises(InputError):
                self.stats(values,frequency=True)
        self.assertEqual(exact(self.stats([row(7,0,10000)],frequency=True),"X.median"),"7")

    def test_invalid_regressions(self):
        for task, rows in [("linear",[row(1,1),row(1,2)]),("quadratic",[row(1,1),row(2,3)]),
                           ("cubic",[row(1,2),row(2,3),row(3,4)]),("log",[row(-1,3),row(2,4)]),
                           ("exp",[row(1,0),row(2,3)]),("power",[row(0,2),row(1,3)]),
                           ("inverse",[row(0,3),row(1,4)])]:
            with self.subTest(task=task),self.assertRaises(InputError):
                self.stats(rows,task)

    def test_chart_data_and_spreadsheet_formulas(self):
        data=[row("=sqrt(4)","=2*x1+1",2),row(3,"2*X2+1",1),row(5,"11",1)]
        box=self.run_table(data,frequency=True)["chart"]["box"]
        self.assertEqual(box,[2,2,2.5,4,5])
        result=self.run_table(data,"linear",frequency=True)
        self.assertEqual(result["chart"]["points"],[(2,5,2),(3,7,1),(5,11,1)])
        for i,y in enumerate(result["chart"]["curve"]["ys"]):
            self.assertAlmostEqual(y,5+6*i/160,places=11)
        inverse=self.run_table([row(-1,-1),row(1,1)],"inverse")["chart"]["curve"]
        self.assertIsNone(inverse["ys"][80])
        self.assertIn(81,inverse["gaps"])
        huge=self.run_table([row("1e100"),row("1e100+1")])
        self.assertIsNone(huge["chart"])
        self.assertEqual(exact(huge["metrics"],"X.range"),"1")

    def test_accuracy_at_scale_and_size_boundaries(self):
        data=[row(10**100+x,3*x+1) for x in range(5)]
        self.assertEqual(exact(self.stats(data),"X.variance"),"2")
        self.assertEqual(exact(self.stats(data,"linear"),"b"),"3")
        data=[row(x,"sin("+str(x)+")") for x in range(1,161)]
        result=self.stats(data,"pair",options={"digits":30})
        self.assertEqual(exact(result,"X.mean"),"161/2")
        self.assertIsNone(result["Y.mean"]["exact"])
        self.assertTrue(result["r"]["numeric"])
        self.assertAlmostEqual(number(result,"Y.mean"),statistics.mean(math.sin(i) for i in range(1,161)),places=14)
        self.assertAlmostEqual(number(result,"Y.std"),statistics.pstdev(math.sin(i) for i in range(1,161)),places=14)
        self.assertAlmostEqual(number(result,"r"),statistics.correlation(range(1,161),[math.sin(i) for i in range(1,161)]),places=14)
        data=[row(1 if x==1 else "X"+str(x-1)+"+1") for x in range(1,161)]
        self.assertEqual(exact(self.stats(data),"X.sum"),"12880")

    def test_stable_sort_and_blank_rows(self):
        data=[row(3,0),row(),row(10,3),row(-1,2),row("sqrt(9)",2)]
        self.assertEqual(self.run_table(data,"sort",column=0)["order"],[3,0,4,2,1])
        self.assertEqual(self.run_table(data,"sort",column=0,reverse=True)["order"],[2,0,4,3,1])
        self.assertEqual(self.run_table(data,"sort",column=1)["order"],[0,3,4,2,1])
        for col in [-1,2,"X",None]:
            with self.assertRaises(InputError):
                self.run_table(data,"sort",column=col)

    def test_symbolic_ties_and_large_offsets(self):
        for a,b in [("ln(4)","2*ln(2)"),("sin(1)^2+cos(1)^2","1")]:
            data=[row(a,2),row(b,7)]
            self.assertEqual(self.run_table(data,"sort",column=0)["order"],[0,1])
            values=self.stats(data,"pair")
            self.assertEqual(exact(values,"X.variance"),"0")
            self.assertIsNone(values["r"])
            with self.assertRaises(InputError):
                self.stats(data,"linear")
        data=[row("1e100+pi",2),row("1e100+pi+1",7)]
        self.assertEqual(number(self.stats(data,"linear"),"b"),5)
        data=[row(1,2),row("approx(1)",4),row(2,6)]
        self.assertAlmostEqual(number(self.stats(data),"X.mean"),4/3,places=10)
        self.assertAlmostEqual(number(self.stats(data,"linear"),"b"),3,places=10)


if __name__ == "__main__":
    unittest.main()
