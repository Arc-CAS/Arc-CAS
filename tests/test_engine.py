"""Unit and integration checks for exactness, scoping and fault handling."""
from math import cos, sin, log, tan, pi
import unittest

import sympy as s

from arc import engine, runtime, syntax, constants
from arc.plugins import InputError, Plugin

REGISTRY = runtime.build_registry()
X = s.Symbol("x", real=True)


class Calculator(unittest.TestCase):
    def setUp(self):
        self.session = engine.Session()
        self.ctx = engine.Context(REGISTRY, self.session, {})

    def compute(self, source, **settings):
        if settings:
            return engine.Context(REGISTRY, self.session, settings).compute(source)
        return self.ctx.compute(source)

    def test_exact_arithmetic(self):
        for text, answer in [
            ("1/3+1/6", s.Rational(1, 2)), ("0.1+0.2", s.Rational(3, 10)),
            ("3.5E-2", s.Rational(7, 200)), ("2^3^2", 512),
            ("-2^2", -4), ("(-2)^2", 4), ("-2²", -4), ("2^-3", s.Rational(1, 8)),
            ("√8", 2*s.sqrt(2)), ("sqrt(8)", 2*s.sqrt(2)), ("sin(π/3)", s.sqrt(3)/2),
            ("π÷2", s.pi/2), ("2sin(pi/3)", s.sqrt(3)), ("2x+3(x+1)", 5*X+3),
            ("2π(x+1)", 2*s.pi*(X+1)), ("x(x+1)", X*(X+1)),
            ("5!", 120), ("nCr(9,2)", 36), ("nPr(5,3)", 60), ("root(-27,3)", -3),
            ("gcd(24,18)", 6), ("lcm(8,12)", 24), ("7%3", 1)
        ]:
            with self.subTest(text=text):
                self.assertEqual(self.compute(text), answer)

    def test_algebra(self):
        self.assertEqual(self.compute("expand((x+1)^3)"), X**3+3*X**2+3*X+1)
        self.assertEqual(self.compute("factor(x^2-1)"), (X-1)*(X+1))
        self.assertEqual(self.compute("simplify((x^2-1)/(x-1))"), X+1)
        self.assertEqual(self.compute("trigsimp(sin(x)^2+cos(x)^2)"), 1)
        self.assertEqual(self.compute("subs(x^2+1,x,3)"), 10)
        self.assertEqual(self.compute("piecewise(-x,x<0,x)"), s.Piecewise((-X, X<0), (X, True)))

    def test_scoped_calculus(self):
        self.compute("x:=7")
        self.assertEqual(self.compute("x"), 7)
        self.assertEqual(self.compute("diff(x^3+sin(x),x)"), 3*X**2+s.cos(X))
        self.assertEqual(self.compute("partial(x^3*y,x,2)"), 6*X*s.Symbol('y', real=True))
        self.assertEqual(self.compute("int(sin(x),x,0,pi)"), 2)
        self.assertEqual(s.diff(self.compute("integrate(2*x*cos(x^2),x)"), X), 2*X*s.cos(X**2))
        self.assertEqual(self.compute("integrate(diff(x^3,x),x,0,2)"), 8)
        self.assertEqual(self.compute("limit(sin(x)/x,x,0)"), 1)
        self.assertEqual(self.compute("leftlimit(1/x,x,0)"), -s.oo)
        self.assertEqual(self.compute("rightlimit(1/x,x,0)"), s.oo)
        with self.assertRaisesRegex(InputError, "不存在"):
            self.compute("limit(1/x,x,0)")
        self.assertEqual(self.compute("sum(k^2,k,1,10)"), 385)
        self.assertEqual(self.compute("product(n,n,1,6)"), 720)
        self.assertEqual(self.compute("series(exp(x),x,0,3)"), 1+X+X**2/2+X**3/6)
        self.assertEqual(self.compute("x"), 7)

    def test_equations(self):
        self.assertEqual(self.compute("solve(x^2=9,x)"), s.FiniteSet(-3, 3))
        self.assertEqual(self.compute("solve(x^2+1=0,x)"), s.EmptySet)
        self.assertEqual(self.compute("solve(x=x,x)"), s.S.Reals)
        self.assertEqual(self.compute("solve(x/x=1,x)"), s.S.Reals-s.FiniteSet(0))
        self.assertEqual(self.compute("solve(sqrt(x)^2=x,x)"), s.Interval(0, s.oo))
        self.assertEqual(self.compute("solve(ln(x)=ln(x),x)"), s.Interval.open(0, s.oo))
        self.assertEqual(self.compute("solve(x^-1=x^-1,x)"), s.S.Reals-s.FiniteSet(0))
        self.assertEqual(self.compute("solve(x^2<4,x)"), s.Interval.open(-2, 2))
        self.assertEqual(self.compute("solve([x+y=5,x-y=1],[x,y])"), s.FiniteSet((3, 2)))
        self.assertEqual(self.compute("solve([x=y,x^2=4],[x,y])"), s.FiniteSet((2, 2), (-2, -2)))
        self.assertIsInstance(self.compute("solve(sin(x)=x,x)"), s.ConditionSet)
        root = self.compute("nsolve(cos(x)=x,x,1)", precision=60)
        self.assertLess(abs(root-s.cos(root)), s.Float('1e-55'))

    def test_ode_by_residual(self):
        for text in ("ode(y''+y=0,y,x)", "dsolve(diff(y(x),x,2)+y(x)=0,y(x))",
                     "ode(y''(x)+y(x)=0,y,x)", "dsolve(y″+y=0,y)"):
            with self.subTest(text=text):
                rhs = self.compute(text).rhs
                self.assertEqual(s.simplify(s.diff(rhs, X, 2)+rhs), 0)
                self.assertEqual(len(rhs.free_symbols-{X}), 2)
        self.assertEqual(self.compute("ode(y'=2*y,y,x,3)").rhs, 3*s.exp(2*X))
        self.assertEqual(self.compute("ode(y''+y=0,y,x,0,1)").rhs, s.sin(X))
        with self.assertRaisesRegex(InputError, "导数"):
            self.compute("ode(y=1,y,x)")

    def test_domain_and_angle(self):
        self.assertEqual(self.compute("sin(30)", angle="deg"), s.Rational(1, 2))
        self.assertEqual(self.compute("acos(1/2)", angle="deg"), 60)
        self.assertEqual(self.compute("diff(sin(x),x)", angle="deg"), s.pi*s.cos(s.pi*X/180)/180)
        self.assertEqual(self.compute("solve(x^2+1,x)", domain="complex"), s.FiniteSet(-s.I, s.I))
        self.assertEqual(self.compute("sqrt(-1)", domain="complex"), s.I)
        with self.assertRaisesRegex(InputError, "复数"):
            self.compute("sqrt(-1)")
        self.assertEqual(self.compute("sqrt(x^2)"), s.Abs(X))
        self.compute("assume(x,positive)")
        self.assertTrue(self.compute("sqrt(x^2)").is_positive)
        self.assertEqual(self.compute("solve(x^2=4,x)"), s.FiniteSet(2))
        self.compute("clear(x)")
        self.assertEqual(self.compute("solve(x^2=4,x)"), s.FiniteSet(-2, 2))

    def test_assumptions_follow_free_symbols_not_stored_values(self):
        self.compute("a:=x^2")
        self.compute("b:=sqrt(a)")
        self.compute("v:=[x,a]")
        self.compute("f(t):=a*t")
        self.compute("g(x):=x/x")
        for flag in ("positive","negative","integer","real","nonzero","nonnegative",None):
            with self.subTest(flag=flag):
                var = self.compute(f"assume(x,{flag})" if flag else "clear(x)")
                self.assertEqual(self.compute("diff(a,x)"), 2*var)
                self.assertEqual(self.compute("a-x^2"), 0)
                self.assertEqual(self.compute("subs(a,x,3)"), 9)
                self.assertEqual(self.compute("integrate(a,x,0,3)"), 9)
                self.assertEqual(self.compute("diff(v,x)"), s.Matrix([[1,2*var]]))
                self.assertEqual(self.compute("diff(f(3),x)"), 6*var)
                self.assertEqual(self.compute("f'(4)"), var**2)
                self.assertEqual(self.compute("b"), s.Abs(var))
                self.assertEqual(self.session.variables["b"], s.Abs(X))
                with self.assertRaisesRegex(InputError, "定义域"):
                    self.compute("g(0)")
        self.compute("x:=99")
        self.assertEqual(self.compute("a"), X**2)
        self.assertEqual(self.compute("diff(a,x)"), 2*X)

    def test_bound_symbols_and_local_parameters(self):
        dummy = s.Dummy("x")
        bound = s.Integral(s.exp(X**3), (X,-1,1))
        self.session.variables["a"] = bound + dummy + X
        positive = self.compute("assume(x,positive)")
        self.assertEqual(self.compute("a"), bound + dummy + positive)
        self.assertEqual(self.compute("diff(a,x)"), 1)
        self.compute("clear(x)")
        self.compute("f(x):=sqrt(x^2)")
        self.compute("assume(x,positive)")
        self.assertEqual(self.compute("f(-3)"), 3)
        self.assertEqual(self.compute("f(x)"), positive)
        self.compute("g(t):=t+x")
        self.compute("clear(x)")
        self.assertEqual(self.compute("diff(g(1),x)"), 1)

    def test_matrix(self):
        self.assertEqual(self.compute("det([1,2;3,4])"), -2)
        self.assertEqual(self.compute("det([1 2; 3 4])"), -2)
        self.assertEqual(self.compute("[1+2 -3; 2^2 8]"), s.Matrix([[3, -3], [4, 8]]))
        self.assertEqual(self.compute("[1 + 2, 3 - 4]"), s.Matrix([[3, -1]]))
        self.assertEqual(self.compute("inv([[1,2],[3,4]])*[1,2;3,4]"), s.eye(2))
        self.assertEqual(self.compute("[1,2;3,4]^2"), s.Matrix([[7, 10], [15, 22]]))
        self.assertEqual(self.compute("[1,2;3,4].^2"), s.Matrix([[1, 4], [9, 16]]))
        self.assertEqual(self.compute("[1,2].*[3,4]"), s.Matrix([[3, 8]]))
        self.assertEqual(self.compute("[1,2]'"), s.Matrix([1, 2]))
        self.assertEqual(self.compute("dot([1,2,3],[4,5,6])"), 32)
        self.assertEqual(self.compute("cross([1,0,0],[0,1,0])"), s.Matrix([[0, 0, 1]]))
        self.assertEqual(self.compute("rank([1,2;2,4])"), 1)
        self.assertEqual(self.compute("median([1,2,3,4])"), s.Rational(5, 2))
        self.assertEqual(self.compute("mean([2,3,7])"), 4)
        self.assertEqual(self.compute("std([1,2,3])"), s.sqrt(s.Rational(2, 3)))

    def test_multivariate_and_transforms(self):
        y = s.Symbol("y", real=True)
        t = s.Symbol("t", real=True)
        freq = s.Symbol("s", real=True)
        for expr in ["pde(partial(u,x)+partial(u,y)=0,u,x,y)",
                     "pdsolve(diff(u(x,y),x)+diff(u(x,y),y)=0,u(x,y))"]:
            rhs = self.compute(expr).rhs
            self.assertEqual(s.simplify(s.diff(rhs,X) + s.diff(rhs,y)), 0)
        self.assertEqual(self.compute("hessian(x^2+x*y+3*y^2,[x,y])"), s.Matrix([[2,1],[1,6]]))
        self.assertEqual(self.compute("grad(x^2+y^2,[x,y])"), s.Matrix([2*X,2*y]))
        self.assertEqual(self.compute("jacobian([x*y,sin(x)],[x,y])"), s.Matrix([[y,X],[s.cos(X),0]]))
        self.assertEqual(self.compute("laplace(sin(t),t,s)"), 1/(freq**2+1))
        self.assertEqual(self.compute("ilaplace(1/(s^2+1),s,t)"), s.sin(t)*s.Heaviside(t))

    def test_malformed_and_bounds(self):
        for text in ("1+", "2)", "", "(1", "1..2", "2 3", "2;3", "1<2<3", "[]",
                     "[1;1,2]", "unknown(123)", "1/0", "0^0", "ln(0)", "x:=y:=1", "Ans:=2",
                     "ans:=2", "pi:=3", "f(1,2)", "1e10000", "2^100000",
                     "10001!", "a"*34, "x"*4100, "("*61+"x"+")"*61, "eye(13)",
                     "x.__class__", "__import__('sys')", "open(1)", "x # note", "sum(x,x,1,1000000)"):
            with self.subTest(text=text):
                res, state = runtime.process(REGISTRY, {"op":"calculate","source":text}, None)
                self.assertFalse(res["ok"])
                self.assertIsNone(state)

    def test_plugin_boundary(self):
        def add(r):
            engine.register(r, "twice", 1, lambda x: 2*x)
        registry = runtime.build_registry(Plugin("example", add, ("sympy",)))
        self.assertEqual(engine.Context(registry, self.session, {}).compute("twice(1/3)"), s.Rational(2, 3))
        with self.assertRaises(RuntimeError):
            registry.use(syntax.plugin)
        with self.assertRaises(RuntimeError):
            registry.use(Plugin("test", add, ("missing",)))


class Operations(unittest.TestCase):
    def setUp(self):
        self.state = None

    def request(self, source="", op="calculate", **kw):
        res, data = runtime.process(REGISTRY, {"op":op,"source":source,**kw}, self.state)
        if data is not None:
            self.state = data
        return res

    def test_automatic_approximation(self):
        for source in ("9/2","((9)/(2))","9 ÷ 2","sqrt(2)","pi","1/3"):
            response=self.request(source)
            self.assertTrue(response.get("autoApprox"),source)
            self.assertNotEqual(response["exact"]["text"],response["approx"]["text"])
        self.assertEqual(self.request("Ans*3")["exact"]["text"],"1")
        response=self.request("9/2")
        self.assertEqual(response["exact"]["text"],"9/2")
        self.assertEqual(response["approx"]["text"],"4.5")
        for source in ("18/4","a:=9/2","Ans","a","sqrt(8)/2","x"):
            self.assertFalse(self.request(source).get("autoApprox"),source)

    def test_codata(self):
        self.assertEqual(len(constants.VALUES),46)
        for name,value in constants.VALUES.items():
            result=self.request("phys("+name+")")
            self.assertEqual(result["notes"], [], name)
            self.assertTrue(result["ok"],(name,result))
            self.assertAlmostEqual(float(result["approx"]["text"])/float(value),1,places=10)
        self.assertEqual(self.request("phys(c)*c")["exact"]["text"],"299792458*c")
        self.assertEqual(self.request("c")["exact"]["text"],"c")
        self.request("c:=4")
        self.assertEqual(self.request("phys(c)+c")["exact"]["text"],"299792462")
        self.assertEqual(self.request("2*pi*phys(hbar)/phys(h)")["exact"]["text"],"1")
        self.assertEqual(self.request("phys(NA)*phys(k)-phys(R)")["exact"]["text"],"0")
        self.assertEqual(self.request("phys(KJ)*phys(phi0)")["exact"]["text"],"1")
        self.assertEqual(self.request("phys(KJ90)")["exact"]["text"],"483597900000000")
        self.assertEqual(self.request("diff(phys(c)*x,x)")["exact"]["text"],"299792458")
        for source in ("phys(c+1)","phys(z)","phys(1)","phys(c):=5"):
            self.assertFalse(self.request(source)["ok"],source)

    def test_precision_and_memory(self):
        result = self.request("1/3", options={"digits":10})
        self.assertIn("<mfrac>", result["exact"]["math"])
        self.assertEqual(result["approx"]["text"], "0.3333333333")
        self.assertEqual(self.request("Ans*3")["exact"]["text"], "1")
        self.assertEqual(self.request("1/3", op="memory", action="add")["state"]["memory"], "1/3")
        self.assertEqual(self.request("1/6", op="memory", action="subtract")["state"]["memory"], "1/6")
        self.assertEqual(self.request("M+Ans")["exact"]["text"], "7/6")
        self.assertEqual(self.request(op="memory", action="clear")["state"]["memory"], "0")
        self.assertFalse(self.request("a:=1/0")["ok"])
        self.assertEqual(self.request("Ans")["exact"]["text"], "7/6")
        self.assertEqual(self.request("a")["exact"]["text"], "a")

    def test_assumptions_across_worker_snapshots(self):
        for source, expected in [
            ("a:=x^2","x^2"), ("diff(a,x)","2*x"), ("assume(x,positive)","x"),
            ("diff(a,x)","2*x"), ("a-x^2","0"), ("clear(x)","x"), ("diff(a,x)","2*x"),
            ("assume(x,negative)","x"), ("p:=x^2","x^2"), ("clear(x)","x"), ("p-a","0"),
            ("assume(x,positive)","x"), ("solve(a=4,x)","{2}"), ("clear(x)","x"),
            ("solve(a=4,x)","{-2, 2}")
        ]:
            self.assertEqual(self.request(source)["exact"]["text"],expected,source)
        self.assertEqual(self.request("a")["exact"]["text"],"x^2")
        self.assertEqual(self.request("diff(Ans,x)", options={"domain":"complex"})["exact"]["text"],"2*x")
        self.assertEqual(self.request("a-x^2",options={"domain":"complex"})["exact"]["text"],"0")
        self.request("a", op="memory", action="add")
        self.request("assume(x,positive)")
        self.assertEqual(self.request("diff(M,x)")["exact"]["text"],"2*x")
        self.assertEqual(self.request("x^2",op="memory",action="subtract")["exact"]["text"],"0")

    def test_assumption_previews_are_reversible(self):
        self.request("b:=sqrt(x^2)")
        self.request("f(t):=b+t")
        self.request("g(x):=sqrt(x^2)")
        self.request("b",op="memory",action="add")
        before = self.request(op="inspect")["state"]
        after = self.request("assume(x,negative)")["state"]
        self.assertEqual(after["variables"]["b"],"-x")
        self.assertEqual(after["memory"],"-x")
        self.assertEqual(after["functions"]["f"]["body"],"t - x")
        self.assertEqual(after["functions"]["g"],before["functions"]["g"])
        self.assertEqual(self.request("clear(x)")["state"],before)

    def test_plot_uses_its_real_axis_after_assumption_changes(self):
        self.request("assume(x,positive)")
        self.request("a:=x^2")
        self.request("f(t):=a+t")
        data = self.request(op="plot",sources=["a","f(x)"],min=-2,max=2,steps=32)
        self.assertTrue(data["ok"], data)
        self.assertEqual(data["curves"][0]["ys"][0],4)
        self.assertEqual(data["curves"][1]["ys"][0],2)
        self.assertEqual(self.request("a",op="investigate",kind="stationary",min=-2,max=2)["exact"]["text"],"{0}")

    def test_session_functions(self):
        self.assertEqual(self.request("diff(f(x),x)")["exact"]["text"], "Derivative(f(x), x)")
        self.request("a:=2")
        self.request("x:=99")
        definition = self.request("f(x):=x^2+a")
        self.assertEqual(definition["state"]["functions"]["f"]["params"], ["x"])
        self.request("a:=5")
        self.assertEqual(self.request("f(3)")["exact"]["text"], "11")
        self.assertEqual(self.request("diff(f(x),x)")["exact"]["text"], "2*x")
        self.assertEqual(self.request("f''(2)")["exact"]["text"], "2")
        self.assertEqual(self.request("solve(f(x)=6,x)")["exact"]["text"], "{-2, 2}")
        self.request("g(x,y):=f(x)*y")
        self.assertEqual(self.request("g(3,2)")["exact"]["text"], "22")
        self.assertFalse(self.request("g(1)")["ok"])
        data = self.request(op="plot", sources=["f(x)"], min=-1, max=1, steps=32)
        self.assertEqual(data["curves"][0]["ys"][16], 2)
        self.request("h(x):=x/x")
        self.assertFalse(self.request("h(0)")["ok"])
        self.assertTrue(self.request("h(1)")["ok"])
        self.assertNotIn("f", self.request("clear(f)")["state"]["functions"])

    def test_graph(self):
        self.request("a:=2")
        self.request("x:=3")
        data = self.request(op="plot", sources=["y=a*sin(x)", "cos(x)", "1/x","1/(x-.01)"], min=-4, max=4, steps=128)
        self.assertTrue(data["ok"])
        sin_line, cos_line, hole, pole = data["curves"]
        for i in range(129):
            self.assertAlmostEqual(sin_line["ys"][i], 2*sin(-4+i/16))
            self.assertAlmostEqual(cos_line["ys"][i], cos(-4+i/16))
        self.assertIsNone(hole["ys"][64])
        self.assertIn(65, pole["gaps"])
        self.assertEqual(self.request("Ans")["exact"]["text"], "3")
        restricted = self.request(op="plot", sources=["x/x","sqrt(x)^2"], min=-2, max=2, steps=40)
        self.assertIsNone(restricted["curves"][0]["ys"][20])
        self.assertIsNone(restricted["curves"][1]["ys"][19])
        self.assertEqual(restricted["curves"][1]["ys"][20], 0)
        for invalid in ("z+x", "x:=3", "foo(x)", "y(x)", "[x,x]"):
            self.assertFalse(self.request(op="plot", sources=[invalid], min=-4, max=4)["ok"])

    def test_ode_snapshot(self):
        first = self.request("ode(y'=y,y,x)")
        self.assertTrue(first["ok"])
        self.assertEqual(self.request("Ans")["exact"], first["exact"])

    def test_graph_tools(self):
        def analyze(expr, kind, **options):
            return self.request(expr, op="investigate", kind=kind, min=-3, max=3, **options)
        self.request("3+4")
        self.assertEqual(analyze("x^2-4","roots")["exact"]["text"], "{-2, 2}")
        self.assertEqual(analyze("x^2-1","stationary")["points"][0]["y"], -1)
        self.assertEqual(analyze("abs(x)","stationary")["points"], [])
        self.assertEqual(analyze("x^2","intersection",other="x+2")["exact"]["text"], "{-1, 2}")
        self.assertEqual(analyze("x^2","integral")["exact"]["text"], "18")
        self.assertEqual(analyze("x^2/x","roots")["points"], [])
        self.assertEqual(self.request("Ans")["exact"]["text"],"7")

    def intersection(self, a, b, lo=-6, hi=6, **options):
        result = self.request(a,op="investigate",kind="intersection",other=b,
                              min=lo,max=hi,options=options)
        self.assertTrue(result["ok"],result)
        return result

    def test_transcendental_points(self):
        self.request("1/7")
        for a,b in [("Y1=X+2","Y2=sin(X)"),("sin(x)","x+2")]:
            response=self.intersection(a,b)
            self.assertTrue(response["searched"])
            self.assertEqual(len(response["points"]),1)
            point=response["points"][0]
            self.assertTrue(point["numeric"])
            self.assertIsNone(point["exactX"])
            self.assertIsNone(point["exactY"])
            self.assertAlmostEqual(point["x"],-2.554195952837043,places=13)
            self.assertAlmostEqual(point["y"],point["x"]+2,places=13)
            self.assertAlmostEqual(point["y"],sin(point["x"]),places=13)
            self.assertAlmostEqual(float(point["approxY"]["text"]),point["y"],places=10)
        plotted=self.request(op="plot",sources=["Y1=X+2","Y2=sin(X)"],min=-3,max=3,steps=60)
        self.assertEqual(plotted["curves"][0]["ys"][30],2)
        self.assertEqual(plotted["curves"][1]["ys"][30],0)
        self.assertEqual(self.request("Ans*7")["exact"]["text"],"1")
        # The CAS solve action still returns its original symbolic result.
        self.assertIn("ConditionSet",self.request("solve(x+2=sin(x),x)")["exact"]["text"])

    def test_multiple_solutions_tangencies_and_viewports(self):
        points=self.intersection("sin(x)","x/2")["points"]
        self.assertEqual(len(points),3)
        self.assertEqual(points[1]["exactX"]["text"],"0")
        self.assertLess(points[0]["x"],points[1]["x"])
        self.assertLess(points[1]["x"],points[2]["x"])
        for p in points:
            self.assertAlmostEqual(sin(p["x"]),p["x"]/2,places=12)
        for a,b in [("ln(x)","x-1"),("exp(x)","x+1")]:
            tangent=self.intersection(a,b,-1.57,4.72)["points"]
            self.assertEqual(len(tangent),1)
            self.assertAlmostEqual(tangent[0]["x"],1 if a=="ln(x)" else 0,places=12)
        # Two crossings separated by far less than one display pixel.
        close=self.intersection("ln(x)","x-1-1e-12",0.4,2.3)["points"]
        self.assertEqual(len(close),2)
        self.assertLess(close[0]["x"],1)
        self.assertGreater(close[1]["x"],1)
        self.assertEqual(self.intersection("ln(x)","x-1+1e-12")["points"],[])
        self.assertEqual(self.intersection("ln(x)","x-1",0,1.00001)["points"][0]["x"],1)
        mixed=self.intersection("(x^2-2)*(x-sin(x))","0")
        self.assertEqual([p["exactX"]["text"] for p in mixed["points"]],["-sqrt(2)","0","sqrt(2)"])
        self.assertEqual(self.intersection("sin(x)","x/2",0,2)["points"][0]["x"],0)
        self.assertEqual(self.intersection("x+2","sin(x)",-2,6)["points"],[])
        self.assertEqual(self.intersection("x","exp(x)")["points"],[])
        self.assertIn("重合",self.intersection("sin(x)","sin(x)")["notes"][0])

    def test_real_domains_and_discontinuities(self):
        for a,b in [("ln(x)","x-2"),("sin(x)","ln(x)")]:
            points=self.intersection(a,b)["points"]
            self.assertEqual(len(points),2 if a.startswith("ln") else 1)
            for p in points:
                x=p["x"]
                self.assertGreater(x,0)
                self.assertAlmostEqual(log(x),x-2 if a.startswith("ln") else sin(x),places=12)
        self.assertEqual(self.intersection("ln(x)","sin(x)",-6,0)["points"],[])
        self.assertEqual(self.intersection("sin(x-1)","(x-1)^2/(x-1)")["points"],[])
        self.assertEqual(self.intersection("tan(x)","x",1.3,1.8)["points"],[])
        points=self.intersection("tan(x)","x")["points"]
        self.assertEqual(len(points),3)
        for p in points:
            self.assertAlmostEqual(tan(p["x"]),p["x"],places=11)
        point=self.intersection("cos(X)","X",angle="deg",digits=16)["points"][0]
        self.assertAlmostEqual(cos(point["x"]*pi/180),point["x"],places=13)
        self.assertFalse(self.request("x",op="investigate",kind="intersection",other="q+x",min=-3,max=3)["ok"])

    def test_graph_output_formats(self):
        point=self.intersection("x^2","2",0,3)["points"][0]
        self.assertEqual(point["exactX"]["text"],"sqrt(2)")
        self.assertAlmostEqual(float(point["approxX"]["text"]),2**.5,places=10)
        self.assertEqual(point["exactY"]["text"],"2")
        response=self.request("x^2",op="investigate",kind="integral",min=0,max=1)
        self.assertEqual(response["exact"]["text"],"1/3")
        self.assertEqual(response["approx"]["text"],"0.333333333333")
        response=self.request("1/x",op="coordinates",min=-1,max=1,steps=40,indices=[10,20,30])
        self.assertIsNone(response["points"][1]["y"])
        self.assertEqual(response["points"][0]["exactX"]["text"],"-1/2")
        self.assertEqual(response["points"][0]["exactY"]["text"],"-2")
        self.assertFalse(self.request("x",op="coordinates",min=-1,max=1,steps=40,indices=[41])["ok"])
        self.assertTrue(self.request("nsolve(cos(x)=x,x,1)")["numeric"])
        self.assertIn("1.4142",self.request("solve(x^2<2,x)")["approx"]["text"])
        state=self.request("a:=1/3")["state"]
        self.assertEqual(state["variables"]["a"],"1/3")
        self.assertTrue(state["approx"]["variables"]["a"].startswith("0.333"))
        self.assertEqual(self.request("a*3")["exact"]["text"],"1")
