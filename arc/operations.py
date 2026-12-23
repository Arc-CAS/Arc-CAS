"""Higher-level CAS plugins. Bound variables always get a lexical scope."""
import sympy as s
from collections import Counter
from math import comb
from statistics import median as middle_value
from sympy.solvers.solveset import NonlinearError

from .engine import DEPENDENT, RANGES, check_integer, register
from .plugins import Plugin, InputError
from .syntax import Node, MAX_MATRIX

X = Node("name", "x")
Y = Node("name", "y")


def diff(c, body, name=X, order=None):
    var = c.symbol(name)
    times = check_integer(c.value(order), 1, 30) if order else 1
    with c.scope(var):
        return s.diff(c.value(body), var, times)


def integral(c, body, name=X, *bounds):
    var = c.symbol(name)
    limits = (var, *(c.value(a) for a in bounds)) if bounds else var
    with c.scope(var), c.restrictions(False):
        result = s.integrate(c.value(body), limits)
    if not bounds:
        c.notes.append("原函数可加任意常数 C")
    return result


def limit(direction):
    def evaluate(c, body, name, point):
        var, to = c.symbol(name), c.value(point)
        with c.scope(var), c.restrictions(False):
            val = c.value(body)
            if direction != "+-" or to in (s.oo, -s.oo):
                return s.limit(val, var, to, dir=direction if to.is_finite else "+")
            left = s.limit(val, var, to, dir="-")
            right = s.limit(val, var, to, dir="+")
            if left == right:
                return left
            if left.has(s.Limit) or right.has(s.Limit):
                return s.Limit(val, var, to, dir="+-")
            raise InputError("左右极限不同，双侧极限不存在")
    return evaluate


def aggregate(function):
    def evaluate(c, body, name, start, stop):
        var = c.symbol(name)
        lo, hi = c.value(start), c.value(stop)
        if lo.is_finite and hi.is_finite and (hi-lo).is_number and abs(hi-lo) > 100000:
            raise InputError("求和或连乘区间太大")
        with c.scope(var), c.restrictions(False):
            return function(c.value(body), (var, lo, hi))
    return evaluate


def series(c, body, name, point, degree):
    var = c.symbol(name)
    a = c.value(point)
    n = check_integer(c.value(degree), 0, 40)
    with c.scope(var):
        return s.series(c.value(body), var, a, n+1).removeO()


def calculus(r):
    register(r, "diff derivative partial", (1, 2, 3), diff, True)
    register(r, "integrate int integral", (1, 2, 4), integral, True)
    register(r, "limit lim", 3, limit("+-"), True)
    register(r, "leftlimit", 3, limit("-"), True)
    register(r, "rightlimit", 3, limit("+"), True)
    register(r, "sum symsum", 4, aggregate(s.summation), True)
    register(r, "prod product", 4, aggregate(s.product), True)
    register(r, "series taylor", 4, series, True)


def residual(expr):
    return expr.lhs-expr.rhs if isinstance(expr, s.Equality) else expr


def solutions(c, body, name=X):
    if name.kind == "array" or body.kind == "array":
        if name.kind != "array" or body.kind != "array":
            raise InputError("方程组可写作 solve([x+y=3,x-y=1],[x,y])")
        variables = tuple(c.symbol(n) for n in name.args)
        if max(len(body.args), len(variables)) > 8 or len(set(variables)) != len(variables):
            raise InputError("方程组最多 8 个方程，变量不可重复")
        with c.scope(*variables):
            equations = [residual(c.value(eq)) for eq in body.args]
            try:
                result = s.linsolve(equations, variables)
            except NonlinearError:
                result = s.nonlinsolve(equations, variables)
            c.notes.append("按 " + "、".join(map(str, variables)) + " 排列")
            if c.domain == "real" and isinstance(result, s.FiniteSet):
                return s.FiniteSet(*(row for row in result if all(v.is_extended_real is not False for v in row)))
            return result
    var = c.symbol(name)
    with c.scope(var), c.restrictions() as conditions:
        expr = c.value(body)
    domain = RANGES[c.domain]
    if var.is_integer:
        domain = s.S.Integers
    if var.is_positive:
        domain = domain.intersect(s.Interval.open(0, s.oo))
    elif var.is_negative:
        domain = domain.intersect(s.Interval.open(-s.oo, 0))
    elif var.is_nonnegative:
        domain = domain.intersect(s.Interval(0, s.oo))
    elif var.is_nonzero:
        domain = domain - s.FiniteSet(0)
    for condition in dict.fromkeys(conditions):
        if condition is s.false:
            return s.EmptySet
        if condition.has(var):
            if isinstance(condition, s.Unequality):
                domain -= s.solveset(condition.lhs-condition.rhs, var, domain=domain)
            elif condition.free_symbols == {var}:
                domain = domain.intersect(s.solveset(condition, var, domain=s.S.Reals))
    if expr in (s.true, s.false):
        return domain if expr == s.true else s.EmptySet
    if getattr(expr, "is_Relational", False) and not isinstance(expr, s.Equality):
        if c.domain == "complex":
            raise InputError("不等式求解请切换到实数域")
        return s.solve_univariate_inequality(expr, var, relational=False).intersect(domain)
    roots = s.solveset(residual(expr), var, domain=domain)
    if isinstance(roots, s.FiniteSet):
        c.notes.append(f"{var} 有 {len(roots)} 个不同的解")
    return roots


def numeric_solve(c, body, name, initial):
    var, start = c.symbol(name), c.value(initial)
    with c.scope(var):
        return s.nsolve(residual(c.value(body)), var, start, prec=c.precision)


def differential_equation(c, equation, function=Y, name=None, *initial):
    if function.kind == "call" and len(function.args) == 1:
        if name is not None:
            raise InputError("请用 dsolve(方程,y(x)) 或 ode(方程,y,x)")
        name = function.args[0]
        function = Node("name", function.value)
    if function.kind != "name" or function.value not in DEPENDENT:
        raise InputError("未知函数请选择 y、f、g、u 或 v")
    x = c.symbol(name or X)
    if x.name == function.value:
        raise InputError("因变量和自变量不能相同")
    y = DEPENDENT[function.value](x)
    previous = c.ode_var
    c.ode_var = x
    try:
        with c.scope(x, **{function.value: y}):
            expr = residual(c.value(equation))
    finally:
        c.ode_var = previous
    if not expr.has(s.Derivative):
        raise InputError("方程中请包含导数，例如 y′=2*y")
    conditions = {}
    for n, term in enumerate(initial):
        conditions[s.diff(y, x, n).subs(x, 0)] = c.value(term)
    result = s.dsolve(expr, y, ics=conditions or None)
    if not conditions:
        c.notes.append("C₁、C₂ 等为任意常数")
    return s.Tuple(*result) if isinstance(result, list) else result


def partial_equation(c, equation, function, first=None, second=None):
    if function.kind == "call" and len(function.args) == 2 and first is None:
        first, second = function.args
        function = Node("name", function.value)
    if not first or function.kind != "name" or function.value not in ("u", "v", "f", "g"):
        raise InputError("请指定一个二元未知函数，例如 u(x,y)")
    x, y = c.symbol(first), c.symbol(second)
    if len({x.name, y.name, function.value}) != 3:
        raise InputError("未知函数和两个自变量需要不同的名字")
    unknown = DEPENDENT[function.value](x, y)
    with c.scope(x, y, **{function.value: unknown}):
        expr = residual(c.value(equation))
    if not expr.has(s.Derivative):
        raise InputError("请用偏导模板输入关于未知函数的偏导数")
    c.notes.append("F 是任意可微函数")
    return s.pdsolve(expr, unknown, solvefun=DEPENDENT["F"])


def transform(inverse=False):
    def evaluate(c, expr, source, target):
        before, after = c.symbol(source), c.symbol(target)
        if before == after:
            raise InputError("变换前后的变量名应当不同")
        with c.scope(before, after):
            value = c.value(expr)
        if inverse:
            return s.inverse_laplace_transform(value, before, after)
        transformed, plane, conditions = s.laplace_transform(value, before, after)
        if plane != -s.oo:
            c.notes.append(f"收敛半平面 Re({after}) > {plane}")
        if conditions is not s.true:
            c.notes.append(f"条件 {conditions}")
        return transformed
    return evaluate


def multivariate(operation):
    def evaluate(c, expr, names):
        if names.kind != "array" or len(names.args) > 8:
            raise InputError("请列出不超过 8 个变量，例如 [x,y]")
        variables = [c.symbol(a) for a in names.args]
        if len(set(variables)) != len(variables):
            raise InputError("请勿重复指定变量")
        with c.scope(*variables):
            value = c.value(expr)
        if operation == "jacobian":
            return matrix(value).jacobian(variables)
        if operation == "hessian":
            return s.hessian(value, variables)
        return s.ImmutableMatrix([value]).jacobian(variables).T
    return evaluate


def advanced(r):
    register(r, "pdsolve pde", (2, 4), partial_equation, True)
    register(r, "laplace", 3, transform(), True)
    register(r, "ilaplace", 3, transform(True), True)
    register(r, "grad gradient", 2, multivariate("grad"), True)
    register(r, "jacobian", 2, multivariate("jacobian"), True)
    register(r, "hessian", 2, multivariate("hessian"), True)


def substitute(c, expr, name, replacement):
    var = c.symbol(name)
    with c.scope(var):
        value = c.value(expr)
    return value.subs(var, c.value(replacement))


def expand(expr):
    for p in expr.atoms(s.Pow):
        if p.exp.is_Integer and p.base.is_Add and p.exp.is_positive:
            n, k = int(p.exp), len(p.base.args)-1
            if n > 300 or comb(n+k, k) > 1500:
                raise InputError("展开项数过多，请降低次数")
    return s.expand(expr)


def algebra(r):
    for name in ("simplify", "factor", "cancel", "together", "trigsimp", "expand_trig", "radsimp"):
        register(r, name, 1, getattr(s, name))
    register(r, "expand", 1, expand)
    register(r, "apart", (1, 2), s.apart)
    register(r, "collect", 2, s.collect)
    register(r, "subs", 3, substitute, True)
    register(r, "solve solveset", (1, 2), solutions, True)
    register(r, "nsolve", 3, numeric_solve, True)
    register(r, "dsolve ode", (1, 2, 3, 4, 5), differential_equation, True)


def matrix(m):
    if not isinstance(m, s.MatrixBase):
        raise InputError("这里需要矩阵，例如 [1,2;3,4]")
    return m


def vector(m):
    if 1 not in matrix(m).shape:
        raise InputError("这里需要行向量或列向量")
    return list(m)


def eigen(m):
    values = matrix(m).eigenvals()
    return s.Tuple(*(v for v, k in values.items() for _ in range(k)))


def linear(r):
    register(r, "matrix Matrix", 1, matrix)
    for name, method in {"det": "det", "inv": "inv", "transpose": "transpose", "rank": "rank",
                         "trace": "trace", "norm": "norm"}.items():
        register(r, name, 1, lambda m, attr=method: getattr(matrix(m), attr)())
    register(r, "rref", 1, lambda m: matrix(m).rref()[0])
    register(r, "eig eigenvals", 1, eigen)
    register(r, "eye", 1, lambda n: s.eye(check_integer(n, 1, MAX_MATRIX)))
    register(r, "dot", 2, lambda a, b: matrix(a).dot(matrix(b)))
    register(r, "cross", 2, lambda a, b: matrix(a).cross(matrix(b)))


def statistic(method):
    def evaluate(m):
        # Lazy import keeps probability machinery out of algebra sessions.
        from sympy.stats import FiniteRV, E, variance, std
        values = vector(m)
        weights = {v: s.Rational(n, len(values)) for v, n in Counter(values).items()}
        data = FiniteRV("D", weights)
        return {"mean": E, "variance": variance, "std": std}[method](data)
    return evaluate


def median(m):
    vals = vector(m)
    if not all(v.is_real and v.is_number for v in vals):
        raise InputError("中位数需要一组实数")
    return middle_value(vals)


def combination(n, k):
    if n.is_number:
        check_integer(n, 0, 10000)
    if k.is_number:
        check_integer(k, 0, 10000)
    return s.binomial(n, k)


def statistics(r):
    for name in ("mean", "variance", "std"):
        register(r, name, 1, statistic(name))
    register(r, "median", 1, median)
    register(r, "binomial nCr", 2, combination)
    register(r, "nPr", 2, lambda n, k: s.ff(check_integer(n), check_integer(k)))


plugins = (
    Plugin("calculus", calculus, ("sympy",)),
    Plugin("algebra", algebra, ("calculus",)),
    Plugin("linear", linear, ("sympy",)),
    Plugin("statistics", statistics, ("linear",)),
    Plugin("advanced", advanced, ("algebra", "linear")),
)
