"""Sample validated SymPy expressions on a bounded real viewport."""
from math import isfinite
import sympy as s
from sympy.core.function import AppliedUndef

from .engine import valid_size, bounded
from .plugins import InputError, Plugin
from .real_roots import MAX_POINTS, LIMIT_MESSAGE
from .syntax import Node


def numeric(f, x):
    try:
        y = float(f(x))
        return y if isfinite(y) and abs(y) < 1e100 else None
    except (ArithmeticError, ValueError, TypeError):
        return None


def expression(c, source):
    x = s.Symbol("x", real=True)
    node = c.parse(source)
    if node.kind == "binary" and node.value == "=":
        lhs, node = node.args
        label = lhs.kind == "name" and lhs.value.lower() in ("y","y1","y2","y3","y4")
        if not label and lhs not in (Node("call","f",(Node("name",v),)) for v in ("x","X")):
            raise InputError("请输入关于 x 的函数，例如 y=sin(x)")
    with c.scope(x, X=x), c.restrictions() as conditions:
        value = valid_size(c.value(node), 500)
    if not isinstance(value, s.Expr) or value.has(AppliedUndef, s.Integral, s.Sum, s.Derivative):
        raise InputError("请使用可求值的实函数")
    condition = s.And(*conditions)
    unknown = (value.free_symbols | condition.free_symbols) - {x}
    if unknown:
        raise InputError("请先给 " + "、".join(sorted(map(str, unknown))) + " 赋值")
    return x, value, condition


def compile_curve(c, source):
    x, value, condition = expression(c, source)
    # All names have been resolved above. Only the internal symbol x and
    # approved SymPy operations reach the numeric code generator.
    try:
        function = s.lambdify(x, value, modules=["math"], dummify=True, docstring_limit=0)
        if condition is s.true:
            return function
        defined = s.lambdify(x, condition, modules=["math"], dummify=True, docstring_limit=0)
        return lambda t: function(t) if defined(t) else None
    except Exception as error:
        raise InputError("此表达式暂不能绘图") from error


def sample(f, lo, hi, steps):
    dx = (hi-lo)/steps
    ys, gaps = [], []
    for i in range(steps+1):
        x = lo+i*dx
        y = numeric(f, x)
        if i and y is not None and ys[-1] is not None:
            # Test the midpoint as well, so poles between samples don't
            # appear as a valid vertical segment through the viewport.
            prev = ys[-1]
            middle = numeric(f, x-dx/2)
            if middle is None or abs(middle-(y+prev)/2) > 0.48*abs(y-prev)+1e-7 and (
                y*prev < 0 or abs(middle) > max(abs(y), abs(prev))*1.5
            ):
                gaps.append(i)
        ys.append(y)
    return {"ys": ys, "gaps": gaps}


def plot(c, data):
    sources = data.get("sources")
    lo, hi, steps = data.get("min"), data.get("max"), data.get("steps", 400)
    if not isinstance(sources, list) or not 1 <= len(sources) <= 4:
        raise InputError("一次可绘制 1 至 4 条曲线")
    if type(steps) is not int or not 32 <= steps <= 1800:
        raise InputError("采样数应在 32 到 1800 之间")
    if not all(type(x) in (int, float) and abs(x) <= 1e10 for x in (lo, hi)) or hi-lo < 1e-9:
        raise InputError("横坐标范围无效")
    curves = []
    for idx, source in enumerate(sources):
        try:
            curves.append(sample(compile_curve(c, source), lo, hi, steps))
        except InputError as exc:
            raise InputError(f"曲线 {idx+1} · {exc}") from exc
    return {"curves": curves, "min": lo, "max": hi}


def window(data):
    left, right = data.get("min"), data.get("max")
    if not all(type(v) in (int, float) and abs(v) <= 1e10 for v in (left, right)) or right <= left:
        raise InputError("视窗坐标范围无效")
    return s.Interval(s.Rational(str(left)), s.Rational(str(right)))


def point(pair, c, rx, ry):
    """Keep plotting numbers separate from both forms of the displayed coordinates."""
    a = float(rx.evalf(16))
    b = float(ry.evalf(16)) if ry is not None else None
    if not isfinite(a) or (b is not None and not isfinite(b)):
        raise ValueError("non-finite coordinate")
    numerical = rx.has(s.Float) or (ry is not None and ry.has(s.Float))
    vx = pair(c,rx,numeric=rx.has(s.Float))
    vy = pair(c,ry,numeric=numerical) if ry is not None else {"exact":None,"approx":None}
    return {"x":a,"y":b,"exactX":vx["exact"],"exactY":vy["exact"],
            "approxX":vx["approx"],"approxY":vy["approx"],"numeric":numerical}


def coordinates(c, data):
    """Compute exact values only at requested sample indices, never per screen pixel."""
    interval = window(data)
    steps, indices = data.get("steps"), data.get("indices")
    if (type(steps) is not int or not 32 <= steps <= 1800 or not isinstance(indices,list)
            or not 1 <= len(indices) <= 21 or any(type(i) is not int or not 0 <= i <= steps for i in indices)):
        raise InputError("请选择视窗内的采样点")
    x, curve, domain = expression(c,data.get("source"))
    pair = c.registry.get("formatter","pair")
    points = []
    for i in indices:
        rx = interval.start + interval.measure*i/steps
        try:
            ry = curve.subs(x,rx) if domain.subs(x,rx) is s.true else None
            if ry is not None and (ry.is_real is False or ry.is_finite is False):
                ry = None
            points.append(point(pair,c,rx,ry))
        except (TypeError,ArithmeticError,ValueError):
            points.append(point(pair,c,rx,None))
    return {"points":points}


def investigate(c, data):
    """Use exact expressions in the selected window, independent of pixels."""
    op = data.get("kind")
    pair = c.registry.get("formatter","pair")
    x, curve, domain = expression(c, data.get("source"))
    interval = window(data)
    lower, upper = interval.start, interval.end
    if op == "intersection":
        _, other, restrictions = expression(c, data.get("other"))
        expr = curve - other
        domain &= restrictions
    elif op == "stationary":
        expr = s.diff(curve, x)
        c.notes.append("驻点满足导数为零，未必是极值")
    elif op == "roots":
        expr = curve
    elif op == "integral":
        result = bounded(s.integrate(curve, (x, lower, upper)))
        if result.is_extended_real is False:
            raise InputError("本区间内无法得到实数积分")
        c.notes.append("所选横坐标区间内的有向积分")
        return {**pair(c,valid_size(result)),
                "notes": c.notes, "points": []}
    else:
        raise InputError("未知的图形分析操作")
    try:
        roots = s.solveset(expr, x, domain=interval)
    except NotImplementedError:
        roots = s.ConditionSet(x, s.Eq(expr,0), interval)
    searched = False
    if roots is not s.EmptySet and not isinstance(roots, s.FiniteSet):
        if expr.is_zero or isinstance(roots, s.Interval) or (
                isinstance(roots,s.Union) and any(isinstance(v,s.Interval) for v in roots.args)):
            if domain != s.true:
                roots = s.ConditionSet(x,domain,roots)
            c.notes.append("曲线在区间内重合，没有孤立交点" if op=="intersection" else "解包含连续区间，无法逐点列举")
        else:
            solve = c.registry.get("solver","real-window")
            found_roots = solve(c,x,expr,domain,interval)
            # Keep exact roots when SymPy returns a union of finite and
            # implicit components. Do not count their numerical copies twice.
            known = [root for part in roots.args if isinstance(part,s.FiniteSet)
                     for root in part] if isinstance(roots,s.Union) else []
            eps = s.S(10)**(-max(16,c.precision-6))
            more = [t for t in found_roots if not any(
                abs((t-root).evalf(c.precision+6)) < eps*max(1,abs(t)) for root in known)]
            roots = s.FiniteSet(*known,*more)
            searched = True
    found = []
    if isinstance(roots, s.FiniteSet):
        if len(roots) > MAX_POINTS:
            raise InputError(LIMIT_MESSAGE)
        for root in roots:
            if domain.subs(x, root) is s.false:
                continue
            if searched and root.is_Float:
                y = s.S.Zero if op=='roots' else curve.evalf(c.precision,subs={x:root})
                if op=='intersection':
                    y2 = other.evalf(c.precision,subs={x:root})
                    if any(v.is_real is not True or v.is_finite is not True for v in (y,y2)):
                        continue
                    if abs(y-y2) > s.S(10)**(-max(10,c.precision-5))*max(1,abs(y),abs(y2)):
                        continue
                    if y2.is_zero:
                        y = s.S.Zero
            else:
                y = s.simplify(curve.subs(x, root))
            if op == "stationary" and curve.has(s.Abs, s.Piecewise, s.sign, s.floor, s.ceiling):
                # SymPy gives sign(0) = 0. At a corner such as |x| the
                # actual one-sided slopes must also agree and vanish.
                quotient = (curve-y)/(x-root)
                if any(s.limit(quotient, x, root, dir=d) != 0 for d in ("-", "+")):
                    continue
            try:
                coords = point(pair,c,root,y)
            except (TypeError, OverflowError, ValueError):
                continue
            found.append((root,coords))
        found.sort(key=lambda row: row[1]["x"])
        roots = s.FiniteSet(*(row[0] for row in found))
    if searched and not found:
        c.notes.append("当前视窗内未找到可验证的数值解")
    elif roots is s.EmptySet:
        c.notes.append("当前横坐标区间内没有找到符合条件的实数点")
    points = [coords for _,coords in found]
    numerical = any(p["numeric"] for p in points)
    if numerical:
        c.notes.append("标有 ≈ 的坐标为近似值")
    return {**pair(c,valid_size(roots),numeric=numerical), "points":points,
            "numeric":numerical, "searched":searched, "notes":c.notes}


plugin = Plugin("plot", lambda r: r.add("action", "plot", plot), ("sympy",))


def setup_analysis(r):
    r.add("action","investigate",investigate)
    r.add("action","coordinates",coordinates)


analysis = Plugin("plot-analysis", setup_analysis, ("plot","results","real-roots"))
