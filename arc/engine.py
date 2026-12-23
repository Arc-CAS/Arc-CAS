"""SymPy evaluation boundary, scope handling and elementary operations."""
from contextlib import contextmanager
from dataclasses import dataclass, field
import operator

import sympy as s
from sympy.core.function import AppliedUndef

from .plugins import InputError, Plugin
from .syntax import MAX_MATRIX, Node

CONSTANTS = {"pi": s.pi, "e": s.E, "i": s.I, "inf": s.oo, "oo": s.oo,
             "true": s.true, "false": s.false}
ASSUMPTIONS = ("real", "positive", "negative", "nonnegative", "integer", "nonzero")
RANGES = {"real": s.S.Reals, "complex": s.S.Complexes}
# Registered here so that solutions containing undefined functions can be
# transferred between trusted workers after an interruption.
DEPENDENT = {k: s.Function(k) for k in "yfghuvF"}
for _name, _fn in DEPENDENT.items():
    _fn.__module__ = __name__
    globals()[_name] = _fn


@dataclass
class Session:
    ans: object = None
    memory: object = s.S.Zero
    variables: dict = field(default_factory=dict)
    assumptions: dict = field(default_factory=dict)
    functions: dict = field(default_factory=dict)


def check_integer(value, lo=0, hi=1000):
    if not isinstance(value, s.Integer) or value < lo or value > hi:
        raise InputError(f"这里需要 {lo} 到 {hi} 之间的整数")
    return int(value)


def bounded(value):
    """Guard intermediate results as well as the displayed answer."""
    if type(value) is int:  # Matrix.rank returns a native integer.
        value = s.Integer(value)
    if isinstance(value, s.MatrixBase):
        if max(value.shape) > MAX_MATRIX:
            raise InputError("矩阵维度超出限制")
        value = value.as_immutable()
    if not isinstance(value, s.Basic):
        raise InputError("运算结果类型不支持")
    if value.has(s.zoo, s.nan):
        raise InputError("结果无定义，请检查分母、定义域和极限")
    if isinstance(value, s.Rational) and max(abs(int(value.p)).bit_length(), int(value.q).bit_length()) > 12000:
        raise InputError("数值过大，请减小指数或分步计算")
    return value


def valid_size(expr, limit=1800):
    for idx, _ in enumerate(s.preorder_traversal(expr)):
        if idx >= limit:
            raise InputError("结果过于复杂，请先化简或分步计算")
    return expr


def checked_power(base, exponent):
    if isinstance(base, s.MatrixBase):
        check_integer(exponent, -30, 30)
    if exponent.is_number:
        if exponent.is_finite is False or abs(exponent).is_comparable and abs(exponent) > 10000:
            raise InputError("幂指数过大")
        if isinstance(base, s.Rational) and exponent.is_Integer:
            size = max(abs(int(base.p)).bit_length(), int(base.q).bit_length())
            if size * abs(int(exponent)) > 16000:
                raise InputError("乘方结果过大")
    if base == 0 and exponent == 0:
        raise InputError("0 的零次幂在这里没有定义")
    return base ** exponent


def factorial(value):
    if value.is_number:
        check_integer(value)
    return s.factorial(value)


def division(left, right):
    if right == 0:
        raise InputError("除数不能为 0")
    if isinstance(right, s.MatrixBase):
        return left * right.inv()
    return left / right


BINARY = {
    "+": operator.add, "-": operator.sub, "*": operator.mul, "/": division,
    "^": checked_power, "%": s.Mod, "=": lambda a, b: s.Eq(a, b, evaluate=False),
    "!=": s.Ne, "<": s.Lt, ">": s.Gt, "<=": s.Le, ">=": s.Ge,
}


def elementwise(op, a, b):
    func = BINARY[op[1:]]
    if isinstance(a, s.MatrixBase) and isinstance(b, s.MatrixBase):
        if a.shape != b.shape:
            raise InputError("逐项计算需要相同大小的矩阵")
        return s.ImmutableMatrix(a.rows, a.cols, [func(i, j) for i, j in zip(a, b)])
    if isinstance(a, s.MatrixBase):
        return a.applyfunc(lambda v: func(v, b))
    if isinstance(b, s.MatrixBase):
        return b.applyfunc(lambda v: func(a, v))
    return func(a, b)


class Context:
    def __init__(self, registry, session, options):
        self.registry, self.session = registry, session
        if not isinstance(options, dict):
            raise InputError("设置格式错误")
        self.domain = options.get("domain", "real")
        self.angle = options.get("angle", "rad")
        self.digits = options.get("digits", 12)
        self.precision = options.get("precision", 32)
        if self.domain not in ("real", "complex") or self.angle not in ("rad", "deg"):
            raise InputError("未知的角度或数域设置")
        if any(type(v) is not int or not 3 <= v <= 100 for v in (self.digits, self.precision)):
            raise InputError("精度范围为 3 到 100 位")
        self.precision = max(self.digits, self.precision)
        self.local = {}
        self.notes = []
        self.ode_var = None
        self.conditions = None

    def parse(self, source):
        return self.registry.get("converter", "expression")(source)

    def symbol(self, node):
        if node.kind != "name":
            raise InputError("这里需要变量名，例如 x")
        name = node.value
        if name.lower() in CONSTANTS or name.lower() == "ans" or name in ("M", "assume", "clear") or self.registry.find("function", name):
            raise InputError(f"「{name}」已用作常量或函数，请换一个变量名")
        return self.current_symbol(name)

    def current_symbol(self, name):
        # A plot, calculus operator or formal parameter may bind this name.
        local = self.local.get(name)
        if type(local) is s.Symbol:
            return local
        assumption = self.session.assumptions.get(name)
        if assumption:
            return s.Symbol(name, **{assumption: True})
        return s.Symbol(name, real=True) if self.domain == "real" else s.Symbol(name)

    def rebind(self, value):
        """Read a saved result in this scope without rewriting its snapshot."""
        if value is None or (value.is_Atom and not value.is_Symbol):
            return value
        replacements = {}
        for old in value.free_symbols:
            # Dummy symbols belong to SymPy, even when their names coincide.
            if type(old) is s.Symbol:
                new = self.current_symbol(old.name)
                if old != new:
                    replacements[old] = new
        # subs respects bound variables in definite integrals and sums.
        # Do not substitute current *values* or re-evaluate assignment sources.
        if not replacements:
            return value
        return bounded(value.subs(replacements))

    @contextmanager
    def scope(self, *variables, **bindings):
        old = self.local
        self.local = {**old, **{v.name: v for v in variables}, **bindings}
        try:
            yield
        finally:
            self.local = old

    @contextmanager
    def restrictions(self, track=True):
        """Retain restrictions that would disappear during simplification."""
        previous = self.conditions
        self.conditions = [] if track else None
        try:
            yield self.conditions
        finally:
            self.conditions = previous

    def require(self, *conditions):
        if self.conditions is not None:
            self.conditions.extend(test for test in conditions if test is not s.true)

    def restrict_function(self, key, values):
        if self.conditions is None or not values:
            return
        first = values[0]
        real = self.domain == "real"
        if key == "sqrt" and real:
            self.require(s.Ge(first, 0))
        if key in ("ln", "log", "log10"):
            for argument in values:
                self.require(s.Gt(argument, 0) if real else s.Ne(argument, 0))
            if len(values) == 2:
                self.require(s.Ne(values[1], 1))
        if key == "frac":
            self.require(s.Ne(values[1], 0))
        if key == "acosh" and real:
            self.require(s.Ge(first, 1))
        if key == "atanh" and real:
            self.require(s.Lt(s.Abs(first), 1))

    def lookup(self, node):
        name = node.value
        if name in self.local:
            return self.local[name]
        if name.lower() == "ans":
            if self.session.ans is None:
                raise InputError("还没有上一次计算结果")
            return self.rebind(self.session.ans)
        if name == "M":
            return self.rebind(self.session.memory)
        if name.lower() in CONSTANTS:
            return CONSTANTS[name.lower()]
        if name in self.session.variables:
            return self.rebind(self.session.variables[name])
        if name in self.session.functions:
            raise InputError(f"已定义函数 {name}，请填写自变量")
        if self.registry.find("function", name):
            raise InputError(f"请在 {name} 后填写括号和参数")
        return self.symbol(node)

    def value(self, node):
        return bounded(self.evaluate(node))

    def apply_definition(self, name, arguments, order=0):
        params, expr, conditions = self.session.functions[name]
        if len(arguments) != len(params):
            raise InputError(f"{name} 需要 {len(params)} 个参数")
        if order and (len(params) != 1 or order > 30):
            raise InputError("撇号求导需要一元函数，最高 30 阶")
        values = [self.value(a) for a in arguments]
        # The function's original parameters shadow caller assumptions.
        # Its captured free variables follow the caller, including plot x.
        with self.scope(*params):
            expr = self.rebind(expr)
            conditions = tuple(self.rebind(test) for test in conditions)
        substitution = dict(zip(params,values))
        for test in conditions:
            actual = test.xreplace(substitution)
            if actual is s.false:
                raise InputError(f"给定的参数不在 {name} 的定义域内")
            self.require(actual)
        if order:
            expr = s.diff(expr, params[0], order)
        for power in expr.atoms(s.Pow):
            exponent = power.exp.xreplace(substitution)
            if exponent.is_number and abs(exponent).is_comparable and abs(exponent) > 10000:
                raise InputError("函数代入后的幂指数过大")
        return s.Lambda(params, expr)(*values)

    def evaluate(self, node):
        args, key = node.args, node.value
        if node.kind == "number":
            return s.Rational(key)
        if node.kind == "name":
            return self.lookup(node)
        if node.kind == "array":
            data = [self.value(a) for a in args]
            rows = int(key)
            if any(isinstance(v, s.MatrixBase) for v in data):
                if rows != 1 or any(not isinstance(v, s.MatrixBase) or v.rows != 1 for v in data):
                    raise InputError("嵌套矩阵请使用 [[1,2],[3,4]] 格式")
                return s.ImmutableMatrix.vstack(*data)
            if any(not isinstance(v, s.Expr) for v in data):
                raise InputError("矩阵元素需要是数或代数式")
            return s.ImmutableMatrix(rows, len(data)//rows, data)
        if node.kind == "unary":
            val = self.value(args[0])
            return -val if key == "-" else val
        if node.kind == "postfix":
            val = self.value(args[0])
            if key == "!":
                return factorial(val)
            if isinstance(val, s.MatrixBase):
                return val.H
            if self.ode_var is None:
                raise InputError("导数请使用求导模板，y′ 可在微分方程中使用")
            return s.diff(val, self.ode_var)
        if node.kind == "at":
            if self.ode_var is None:
                original, order = args[0], 0
                while original.kind == "postfix" and original.value == "'":
                    original, order = original.args[0], order+1
                if original.kind == "name" and original.value in self.session.functions:
                    return self.apply_definition(original.value, (args[1],), order)
            if self.ode_var is None or self.value(args[1]) != self.ode_var:
                raise InputError("导数后的参数应与微分方程的自变量一致")
            return self.value(args[0])
        if node.kind == "binary":
            if key == ":=":
                raise InputError("赋值只能写在算式最外层")
            a, b = (self.value(n) for n in args)
            if self.conditions is not None:
                if key == "/" and isinstance(b, s.Expr):
                    self.require(s.Ne(b, 0))
                if key == "^" and isinstance(a, s.Expr):
                    if b.is_negative:
                        self.require(s.Ne(a, 0))
                    if self.domain == "real" and isinstance(b, s.Rational) and b.q % 2 == 0:
                        self.require(s.Ge(a, 0))
            if key.startswith("."):
                return elementwise(key, a, b)
            return BINARY[key](a, b)
        if node.kind == "call":
            if key in DEPENDENT and key in self.local and self.local[key].func is DEPENDENT[key]:
                fn = self.local[key]
                if len(fn.args) != len(args):
                    raise InputError(f"请检查 {key} 的自变量个数")
                return fn.func(*(self.value(arg) for arg in args))
            if key in self.session.functions:
                return self.apply_definition(key, args)
            if key in DEPENDENT and len(args) == 1:
                if key not in self.session.variables and key not in self.local:
                    return DEPENDENT[key](self.value(args[0]))
                return self.lookup(Node("name", key)) * self.value(args[0])
            spec = self.registry.find("function", key)
            if not spec:
                raise InputError(f"未知函数「{key}」，可从函数菜单选择")
            arities, call, raw = spec
            if len(args) not in arities:
                counts = "、".join(map(str, sorted(arities)))
                raise InputError(f"{key} 需要 {counts} 个参数")
            if raw:
                return call(self, *args)
            values = [self.value(a) for a in args]
            self.restrict_function(key, values)
            return call(*values)
        raise InputError("无法处理这个表达式")

    def define(self, left, right):
        """Evaluate a definition once, with its parameters shadowing assigned names."""
        name = self.symbol(Node("name",left.value)).name
        if not 1 <= len(left.args) <= 4:
            raise InputError("自定义函数需要 1 到 4 个参数")
        params = tuple(self.symbol(a) for a in left.args)
        if len(set(params)) != len(params) or name in {a.name for a in params}:
            raise InputError("函数名和各参数名不能重复")
        if name not in self.session.functions and len(self.session.functions) >= 16:
            raise InputError("已定义 16 个函数，请先清除部分函数")
        with self.scope(*params), self.restrictions() as conditions:
            result = valid_size(self.value(right))
        if not isinstance(result, (s.Expr, s.MatrixBase)) or result.has(AppliedUndef):
            raise InputError("函数体应为可计算的表达式，请先定义其中使用的函数")
        self.session.functions[name] = (params, result, tuple(dict.fromkeys(conditions)))
        self.session.variables.pop(name, None)
        self.session.assumptions.pop(name, None)
        self.notes.append(f"已定义 {name}({', '.join(map(str, params))})")
        return result

    def compute(self, source):
        root = self.parse(source)
        self.input_tree = root
        if root.kind == "binary" and root.value == ":=":
            left, right = root.args
            if left.kind == "call":
                result = self.define(left, right)
            else:
                name = self.symbol(left).name
                result = self.value(right)
                if name not in self.session.variables and len(self.session.variables) >= 32:
                    raise InputError("已存储 32 个变量，请先清除部分变量")
                self.session.variables[name] = result
                self.session.functions.pop(name, None)
                self.notes.append(f"已赋值给 {name}")
        elif root.kind == "call" and root.value in ("assume", "clear"):
            if len(root.args) != (2 if root.value == "assume" else 1):
                raise InputError("请使用 assume(x,positive) 或 clear(x)")
            name = self.symbol(root.args[0]).name
            if root.value == "assume":
                flag = root.args[1]
                if flag.kind != "name" or flag.value not in ASSUMPTIONS:
                    raise InputError("假设可选 positive、negative、real、integer、nonnegative、nonzero")
                if name not in self.session.assumptions and len(self.session.assumptions) >= 32:
                    raise InputError("变量假设已达 32 个")
                self.session.assumptions[name] = flag.value
                self.notes.append(f"{name} 的假设已更新")
            else:
                self.session.assumptions.pop(name, None)
                self.notes.append(f"已清除 {name}")
            self.session.variables.pop(name, None)
            self.session.functions.pop(name, None)
            result = self.symbol(root.args[0])
        else:
            result = self.value(root)
        valid_size(result)
        if self.domain == "real":
            values = list(result) if isinstance(result, s.MatrixBase) else [result]
            if any(isinstance(v, s.Expr) and v.is_number and v.is_extended_real is False for v in values):
                raise InputError("结果含虚数，请在设置中切换至复数域")
        return result


def register(registry, names, arity, func, raw=False):
    counts = (arity,) if isinstance(arity, int) else tuple(arity)
    for name in names.split():
        registry.add("function", name, (counts, func, raw))


def trig(name):
    def evaluate(ctx, *args):
        values = [ctx.value(a) for a in args]
        function = getattr(s, name)
        if name in ("acos", "asin") and ctx.domain == "real":
            ctx.require(s.Le(s.Abs(values[0]), 1))
        if ctx.angle == "rad":
            return function(*values)
        if name.startswith("a"):
            return function(*values) * 180/s.pi
        return function(values[0] * s.pi/180)
    return evaluate


def nth_root(ctx, base, index):
    n = check_integer(ctx.value(index), 1, 1000)
    val = ctx.value(base)
    if ctx.domain == "real" and n % 2:
        return s.real_root(val, n)
    if ctx.domain == "real":
        ctx.require(s.Ge(val, 0))
    return s.root(val, n)


def piecewise(ctx, *args):
    cases = []
    # A restriction from a non-selected branch must not restrict the others.
    with ctx.restrictions(False):
        for a, b in zip(args[::2], args[1::2]):
            condition = ctx.value(b)
            if condition is s.false:
                continue
            cases.append((ctx.value(a), condition))
            if condition is s.true:
                break
        else:
            if len(args) % 2:
                cases.append((ctx.value(args[-1]), True))
    if not cases:
        raise InputError("分段函数在此处未定义")
    return s.Piecewise(*cases)


def elementary(r):
    r.add("engine", "default", Context)
    for name in ("sin", "cos", "tan", "cot", "sec", "csc", "asin", "acos", "atan", "atan2", "acot"):
        register(r, name, 2 if name == "atan2" else 1, trig(name), True)
    for name in ("sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "exp", "sqrt", "sign",
                 "floor", "re", "im", "arg", "conjugate", "erf", "erfc", "sinc"):
        register(r, name, 1, getattr(s, name))
    register(r, "abs Abs", 1, s.Abs)
    register(r, "ceil", 1, s.ceiling)
    register(r, "ln log", (1, 2), s.log)
    register(r, "log10", 1, lambda a: s.log(a, 10))
    register(r, "root nthroot", 2, nth_root, True)
    register(r, "cbrt", 1, lambda ctx, a: s.real_root(ctx.value(a), 3) if ctx.domain == "real" else s.cbrt(ctx.value(a)), True)
    register(r, "factorial", 1, factorial)
    register(r, "mod rem", 2, s.Mod)
    register(r, "gcd", 2, s.gcd)
    register(r, "lcm", 2, s.lcm)
    register(r, "min", range(1, 17), s.Min)
    register(r, "max", range(1, 17), s.Max)
    register(r, "piecewise", range(2, 18), piecewise, True)
    register(r, "approx N vpa", (1, 2), lambda c, a, n=None: s.N(c.value(a), check_integer(c.value(n), 3, 100) if n else c.precision), True)
    register(r, "frac", 2, division)


plugin = Plugin("sympy", elementary, ("syntax",))
