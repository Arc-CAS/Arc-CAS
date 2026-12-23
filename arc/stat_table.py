"""Optional worksheet. All user expressions pass through the existing CAS grammar."""
from collections import Counter
from itertools import repeat
from math import isfinite
import re
from statistics import median

import sympy as s

from .engine import valid_size
from .plugins import InputError, Plugin
from .presentation import decimal, plain

MAX_ROWS = 160
MAX_COUNT = 10000
COLUMNS = "XYF"
REFERENCE = re.compile(r"([XYFxyf])([1-9][0-9]*)\Z")
MODELS = {"linear": 1, "quadratic": 2, "cubic": 3, "log": 1, "exp": 1, "power": 1, "inverse": 1}


def address(row, col):
    return COLUMNS[col] + str(row + 1)


def references(node):
    if node.kind == "name":
        match = REFERENCE.fullmatch(node.value)
        if match:
            yield node.value, (int(match[2]) - 1, COLUMNS.index(match[1].upper()))
    for child in node.args:
        yield from references(child)


def canonical(values):
    """Combine equal numbers even when their symbolic spellings differ."""
    if all(v.is_Rational for v in values):
        return values
    # Fast path for orderable sets. SymPy can leave a comparison like
    # 2*log(2) < log(4) undecided until the two sides are simplified.
    try:
        sorted(set(values))
        return values
    except TypeError:
        cleaned = {v: s.simplify(v) for v in set(values)}
        try:
            sorted(set(cleaned.values()))
        except TypeError as exc:
            raise InputError("无法确定数据大小，请先化简公式或提高精度") from exc
        return tuple(cleaned[v] for v in values)


class Sheet:
    """Resolve references within one request. Never assign variables or change Ans."""

    def __init__(self, context, data):
        rows = data.get("rows")
        self.freq = data.get("frequency", False)
        if type(self.freq) is not bool or not isinstance(rows, list) or len(rows) > MAX_ROWS:
            raise InputError(f"统计表最多 {MAX_ROWS} 行，请检查表格格式")
        if any(not isinstance(row, list) or len(row) != 3 or
               any(not isinstance(src, str) or len(src) > 512 for src in row) for row in rows):
            raise InputError("每行应包含 X、Y 和频数，每格最多 512 个字符")
        self.rows = [[src.strip() for src in row] for row in rows]
        self.c = context
        self.cache = {}
        self.active = set()
        self.errors = {}

    def cell(self, row, col):
        pos = row, col
        name = address(row, col)
        if pos in self.cache:
            return self.cache[pos]
        if pos in self.active:
            raise InputError(f"{name} 存在循环引用")
        if pos in self.errors:
            raise InputError(self.errors[pos])
        if row >= len(self.rows) or not self.rows[row][col]:
            if col == 2 and row < MAX_ROWS:
                return s.S.One
            raise InputError(f"{name} 为空")
        self.active.add(pos)
        try:
            # A leading '=' is conventional for spreadsheet formula entry.
            source = self.rows[row][col].removeprefix("=")
            expr = self.c.parse(source)
            if expr.value in (":=", "clear", "assume"):
                raise InputError("单元格只接受数值算式，请在 CAS 中定义变量或函数")
            local = {key: self.cell(*target) for key, target in references(expr)}
            with self.c.scope(**local), self.c.restrictions() as conditions:
                value = valid_size(self.c.value(expr), 240)
            if s.false in conditions:
                raise InputError("请检查函数或分母的定义域")
            if (not isinstance(value, s.Expr) or value.is_number is not True
                    or value.is_real is not True or value.is_finite is not True):
                raise InputError("请输入可计算的有限实数")
            if col == 2 and (not value.is_Integer or not 1 <= value <= MAX_COUNT):
                raise InputError(f"频数应为 1 到 {MAX_COUNT} 的整数")
            self.cache[pos] = value
            return value
        except (InputError, ArithmeticError, ValueError, TypeError, NotImplementedError) as exc:
            reason = str(exc) if isinstance(exc, InputError) else "请检查算式和定义域"
            # Bound diagnostic size even with long chains of bad references.
            self.errors[pos] = (name + " · " + reason)[:112]
            raise InputError(self.errors[pos]) from exc
        finally:
            self.active.remove(pos)

    def preview(self):
        values = []
        for i, row in enumerate(self.rows):
            line = []
            for col, src in enumerate(row):
                if not src or col == 2 and not self.freq:
                    line.append(None)
                    continue
                try:
                    value = self.cell(i, col)
                    text = plain(value)
                    approx = plain(decimal(value, self.c.digits))
                    line.append({"exact": text if len(text) <= 100 and not value.has(s.Float) else None,
                                 "approx": approx})
                except InputError as exc:
                    line.append({"error": str(exc)})
            values.append(line)
        return {"cells": values}

    def sample(self, columns):
        samples, weights = [], []
        for i, row in enumerate(self.rows):
            if not any(row[j] for j in columns):
                if self.freq and row[2] and not (row[0] or row[1]):
                    raise InputError(f"第 {i+1} 行只有频数，请填写数据")
                continue
            samples.append([self.cell(i, j) for j in columns])
            weights.append(int(self.cell(i, 2)) if self.freq else 1)
        if not samples:
            raise InputError("请先在 " + "、".join(COLUMNS[j] for j in columns) + " 列录入数据")
        if sum(weights) > MAX_COUNT:
            raise InputError(f"总频数不能超过 {MAX_COUNT}")
        return [canonical(values) for values in zip(*samples)], weights

    def order(self, column, reverse):
        if type(column) is not int or column not in (0, 1) or type(reverse) is not bool:
            raise InputError("请选择排序列和顺序")
        full, blank = [], []
        for i, row in enumerate(self.rows):
            (full if row[column] else blank).append(i)
        values = canonical([self.cell(i, column) for i in full])
        keys = dict(zip(full, values))
        return {"order": sorted(full, key=keys.get, reverse=reverse) + blank}


def summary(values, weights):
    # FiniteRV takes a probability mass function. Repeated values must be
    # merged, including when they originate from different expressions.
    from sympy.stats import E, FiniteRV, variance
    counts = Counter()
    for value, weight in zip(values, weights):
        counts[value] += weight
    n = sum(weights)
    rv = FiniteRV("D", {v: s.Rational(w, n) for v, w in counts.items()})
    mean, var = E(rv), variance(rv)
    sample_var = var * n / (n - 1) if n > 1 else None
    # Median of each half, excluding an odd middle observation (1-Var Stats).
    # Hold references only; the frequency cap also bounds this small list.
    ordered = [v for v in sorted(counts) for _ in repeat(None, counts[v])]
    half = n // 2
    lo, hi = ordered[0], ordered[-1]
    return {"mean": mean, "sum": mean*n, "squares": E(rv**2)*n,
            "std": s.sqrt(var), "variance": var,
            "sampleStd": s.sqrt(sample_var) if n > 1 else None, "sampleVar": sample_var,
            "min": lo, "q1": median(ordered[:half]) if half else lo,
            "median": median(ordered), "q3": median(ordered[-half:]) if half else hi,
            "max": hi, "range": hi - lo}


def paired(xs, ys, weights, x, y):
    n = sum(weights)
    products = s.Matrix(xs).multiply_elementwise(s.Matrix(ys))
    xy = products.dot(s.Matrix(weights))
    # Center first, so large offsets do not spoil approximate inputs.
    u = s.Matrix([a - x["mean"] for a in xs])
    v = s.Matrix([b - y["mean"] for b in ys])
    cov = u.dot(v.multiply_elementwise(s.Matrix(weights))) / n
    scale = x["std"] * y["std"]
    return {"products": xy, "cov": cov, "sampleCov": cov*n/(n-1) if n > 1 else None,
            "r": None if scale.is_zero else cov/scale}


def approximate(value, precision):
    """Carry guard digits without rounding the normal equations a second time."""
    if value.is_Rational:
        return value
    try:
        # Retain exact additive offsets such as 10^100 in 10^100 + pi.
        offset, rest = value.as_coeff_Add()
        return s.Rational(offset) + s.Rational(rest.evalf(precision+20, strict=True))
    except (TypeError, ValueError, s.PrecisionExhausted) as exc:
        raise InputError("数值精度不足，请提高求解精度或化简公式") from exc


def prepare(values, precision, budget=8):
    # A symbolic variance of many distinct functions grows quadratically.
    # Preserve ordinary fractions exactly, approximate only complex columns.
    expressions = {v for v in values if not v.is_Rational}
    numeric = (any(v.has(s.Float) for v in expressions) or len(expressions) > budget or
               sum(s.count_ops(v) for v in expressions) > 4*budget)
    if not numeric:
        return values, False
    cache = {v: approximate(v, precision) for v in expressions}
    prepared = tuple(cache.get(v, v) for v in values)
    originals = {}
    for original, rounded in zip(values, prepared):
        previous = originals.setdefault(rounded, original)
        if previous != original and s.simplify(previous - original).is_zero is not True:
            raise InputError("数据过于接近，请提高求解精度或化简公式")
    return prepared, True


def regression(model, xs, ys, weights, precision):
    degree = MODELS[model]
    if len(set(xs)) <= degree:
        raise InputError(f"回归至少需要 {degree+1} 个不同的 X 值")
    if model in ("log", "power") and any(v <= 0 for v in xs):
        raise InputError("对数和幂回归要求 X 大于 0")
    if model in ("exp", "power") and any(v <= 0 for v in ys):
        raise InputError("指数和幂回归要求 Y 大于 0")
    if model == "inverse" and any(v.is_zero for v in xs):
        raise InputError("反比回归要求 X 不为 0")
    # Use exact least squares for algebraic data. Log transforms are
    # numerical fits; keep guard digits through solution and residuals.
    tx = s.log if model in ("log", "power") else (lambda v: 1/v) if model == "inverse" else s.Id
    ty = s.log if model in ("exp", "power") else s.Id
    x, nx = prepare(tuple(map(tx, xs)), precision, 0)
    y, ny = prepare(tuple(map(ty, ys)), precision, 0)
    numeric = nx or ny or model in ("log", "exp", "power")
    if len(set(x)) <= degree:
        raise InputError(f"回归至少需要 {degree+1} 个不同的 X 值")
    # Scale each equation by sqrt(frequency), without duplicating rows.
    roots = [s.sqrt(w) for w in weights]
    design = s.Matrix([[w*v**i for i in range(degree+1)] for v, w in zip(x, roots)])
    target = s.Matrix([v*w for v, w in zip(y, roots)])
    try:
        coefficients = design.solve_least_squares(target, method="GJ")
    except (ValueError, ZeroDivisionError, s.matrices.exceptions.MatrixError) as exc:
        raise InputError("回归没有唯一解，请检查 X 值或提高精度") from exc
    residuals = target - design * coefficients
    error = residuals.dot(residuals)
    mean = s.Matrix(y).dot(s.Matrix(weights)) / sum(weights)
    deviations = s.Matrix([(v-mean)*w for v, w in zip(y, roots)])
    total = deviations.dot(deviations)
    result = dict(zip("abcd", coefficients))
    if model in ("exp", "power"):
        result["a"] = s.exp(result["a"])
    result["r2"] = None if len(set(ys)) == 1 or total.is_zero else 1 - error/total
    if degree == 1:
        average = s.Matrix(x).dot(s.Matrix(weights)) / sum(weights)
        centered = s.Matrix([(v-average)*w for v, w in zip(x, roots)])
        scale = s.sqrt(centered.dot(centered)*total)
        result["r"] = None if result["r2"] is None or scale.is_zero else centered.dot(deviations)/scale
    return result, numeric


def metric(c, value, numeric=False):
    if value is None:
        return None
    value = s.sympify(value)
    if value.has(s.zoo, s.oo, -s.oo, s.nan) or value.is_real is False:
        raise InputError("统计结果无定义，请检查数据或提高精度")
    numeric = numeric or value.has(s.Float)
    if not numeric and (s.count_ops(value) > 90 or len(plain(value)) > 1200):
        numeric = True
    pair = c.registry.get("formatter", "pair")(c, value, numeric=numeric)
    return {**pair, "numeric": numeric}


def chart(series, weights, stats=None, model=None, fit=None):
    """Plotting coordinates never feed back into the statistical calculations."""
    try:
        coords = [[float(v) for v in column] for column in series]
        if any(not isfinite(v) or abs(v) >= 1e100 for column in coords for v in column):
            return None
        if any(len(set(column)) != len(set(axis)) or any(v != 0 and p == 0 for v, p in zip(column, axis))
               for column, axis in zip(series, coords)):
            return None
        if len(series) == 1:
            return {"box": [float(stats[key]) for key in ("min", "q1", "median", "q3", "max")]}
        xs, ys = coords
        plot = {"points": list(zip(xs, ys, weights))}
        if fit:
            from .graph import sample
            x = s.Symbol("x", real=True)
            a, b = fit["a"], fit["b"]
            if model == "exp":
                expr = a*s.exp(b*x)
            elif model == "log":
                expr = a+b*s.log(x)
            elif model == "power":
                expr = a*x**b
            elif model == "inverse":
                expr = a+b/x
            else:
                expr = s.Poly.from_list([fit[k] for k in "dcba" if k in fit], x).as_expr()
            function = s.lambdify(x, expr.evalf(17), modules=["math"], dummify=True, docstring_limit=0)
            curve = sample(function, min(xs), max(xs), 160)
            if model == "inverse" and min(xs) < 0 < max(xs):
                curve["gaps"].append(int(-min(xs)*160/(max(xs)-min(xs)))+1)
            plot["curve"] = curve
        return plot
    except (ArithmeticError, TypeError, ValueError, NotImplementedError):
        return None


def table(c, data):
    sheet = Sheet(c, data)
    task = data.get("task", "preview")
    if task == "preview":
        return sheet.preview()
    if task == "sort":
        return sheet.order(data.get("column"), data.get("reverse", False))
    if not isinstance(task, str) or task not in ("x", "y", "pair", *MODELS):
        raise InputError("未知统计方式")
    columns = [0] if task == "x" else [1] if task == "y" else [0, 1]
    series, weights = sheet.sample(columns)
    result = {"n": metric(c, sum(weights))}
    if task in MODELS:
        fit, numeric = regression(task, *series, weights, c.precision)
        result.update({key: metric(c, value, numeric) for key, value in fit.items()})
        plot = chart(series, weights, model=task, fit=fit)
    else:
        prepared = [prepare(values, c.precision) for values in series]
        stats = [summary(values, weights) for values, _ in prepared]
        if task == "pair":
            (xs, nx), (ys, ny) = prepared
            result.update({key: metric(c, value, nx or ny)
                           for key, value in paired(xs, ys, weights, *stats).items()})
        for col, record, (_, numeric) in zip(columns, stats, prepared):
            result.update({COLUMNS[col]+"."+key: metric(c, value, numeric) for key, value in record.items()})
        plot = chart(series, weights, stats[0])
    return {"metrics": result, "chart": plot}


plugin = Plugin("stat-table", lambda r: r.add("action", "table", table), ("results",))
