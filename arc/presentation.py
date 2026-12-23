"""Format SymPy results and detect unchanged input without evaluating it again."""
import html
import re
import sympy as s

from .engine import bounded, valid_size
from .plugins import InputError, Plugin


def plain(value):
    text = s.sstr(value, full_prec=False).replace("**", "^")
    if isinstance(value, s.MatrixBase):
        return "[" + ";".join(",".join(plain(v) for v in row) for row in value.tolist()) + "]"
    if isinstance(value, s.Equality):
        return f"{plain(value.lhs)} = {plain(value.rhs)}"
    return text


def format_value(value):
    text = plain(value)
    if len(text) > 5000:
        raise InputError("结果太长，请缩小范围或分步计算")
    # The client imports only whitelisted MathML nodes into a fresh document.
    try:
        markup = s.mathml(value, printer="presentation")
        markup = re.sub(r"&[a-zA-Z]+;", lambda m: html.unescape(m[0]), markup)
        markup = markup.replace("<mo><</mo>", "<mo>&lt;</mo>")
        if len(markup) > 80000:
            markup = None
    except (TypeError, ValueError, AttributeError, NotImplementedError):
        markup = None
    return {"text": text, "math": markup}


def decimal(value, digits):
    if isinstance(value, s.Equality):
        return s.Eq(decimal(value.lhs, digits), decimal(value.rhs, digits), evaluate=False)
    if isinstance(value, (s.FiniteSet, s.Tuple)):
        return value.func(*(decimal(v, digits) for v in value))
    if isinstance(value, s.Interval):
        return s.Interval(decimal(value.start,digits), decimal(value.end,digits),
                          value.left_open, value.right_open)
    if isinstance(value, s.Union):
        return s.Union(*(decimal(v,digits) for v in value.args))
    if isinstance(value, s.MatrixBase):
        return value.applyfunc(lambda v: decimal(v, digits))
    if isinstance(value, s.Integer) and len(str(abs(int(value)))) <= digits:
        return value
    if isinstance(value, s.Expr):
        return value.evalf(digits)
    return value


def formats(c, value, *, numeric=False):
    """A numerical-only result must never be presented as a symbolic equality."""
    printer = c.registry.get("formatter", "display")
    exact = None if numeric else printer(value)
    try:
        approx = printer(decimal(value, c.digits))
    except (ArithmeticError, ValueError, NotImplementedError, TypeError):
        approx = exact or printer(value)
    return {"exact":exact, "approx":approx}


def describe(c, value):
    if value is s.EmptySet:
        c.notes.append("在当前数域内无解")
    elif value in (s.S.Reals, s.S.Complexes, s.S.Integers):
        c.notes.append("当前数域内的所有数都是解")
    elif value.has(s.ConditionSet):
        c.notes.append("条件解，未能显式求出全部根")
    elif value.has(s.Integral, s.Sum, s.Product, s.Limit, s.Derivative):
        c.notes.append("未能完全求值，保留符号形式")
    elif value.has(s.AccumBounds):
        c.notes.append("值在所示范围内振荡")
    elif isinstance(value, s.Interval):
        c.notes.append("圆括号表示不包含端点，方括号表示包含端点")
    elif value.has(s.ImageSet):
        c.notes.append("按整数参数列出的解集，ℤ 表示整数")
    elif not isinstance(value, s.Set) and value.has(s.oo, -s.oo):
        c.notes.append("结果包含无穷大")
    pair = c.registry.get("formatter", "pair")(c,value)
    return {**pair, "numeric":value.has(s.Float), "notes": list(dict.fromkeys(c.notes))}


def calculate(c, data):
    source = data.get("source")
    value = c.compute(source)
    result = describe(c, value)
    root = c.input_tree
    literal = c.registry.find("literal", root.value) if root.kind == "call" else None
    if literal:
        text = literal(value)
        if text is not None:
            result["exact"] = {"text": text, "math": None}
    if result["approx"]["text"] != result["exact"]["text"]:
        # Compare syntax, not evaluated values: 9/2 echoes itself, 18/4 simplifies.
        # Repeated grouping inserted by the natural editor is immaterial.
        try:
            same = root == c.parse(result["exact"]["text"])
        except InputError:
            same = False  # Some printed objects (e.g. sets) are not input syntax.
        if same:
            result["autoApprox"] = True
    c.session.ans = value
    return result


def memory(c, data):
    action = data.get("action")
    if action == "clear":
        c.session.memory = s.S.Zero
    elif action in ("add", "subtract"):
        value = c.compute(data["source"]) if data.get("source") else c.rebind(c.session.ans)
        if not isinstance(value, s.Expr):
            raise InputError("M+ 和 M− 需要一个数或代数式")
        change = value if action == "add" else -value
        c.session.memory = valid_size(bounded(c.rebind(c.session.memory) + change))
    elif action != "read":
        raise InputError("未知的存储操作")
    return describe(c, c.rebind(c.session.memory))


def state(c):
    def display(value, params=()):
        # A menu preview must not invalidate an unrelated calculation if a
        # new assumption leaves an old expression undefined.
        try:
            with c.scope(*params):
                return c.rebind(value)
        except (InputError, ArithmeticError, TypeError, ValueError, NotImplementedError):
            return value

    def summary(value):
        try:
            if not value.has(s.Integral, s.Sum, s.Product, s.Derivative, s.Limit):
                return plain(decimal(value, c.digits))[:128]
        except (ArithmeticError, TypeError, ValueError, NotImplementedError):
            pass
        return plain(value)[:128]

    variables = {k: display(v) for k, v in c.session.variables.items()}
    functions = {k: (params, display(expr, params)) for k, (params, expr, _) in c.session.functions.items()}
    stored = display(c.session.memory)
    return {
        "variables": {k: plain(v)[:128] for k, v in variables.items()},
        "functions": {k: {"params": list(map(str, params)), "body": plain(expr)[:128]}
                      for k, (params, expr) in functions.items()},
        "assumptions": c.session.assumptions,
        "memory": plain(stored)[:128],
        "approx": {
            "variables": {k:summary(v) for k,v in variables.items()},
            "functions": {k:summary(expr) for k,(_,expr) in functions.items()},
            "memory": summary(stored),
        },
        "hasAns": c.session.ans is not None,
    }


def setup(r):
    r.add("formatter", "display", format_value)
    r.add("formatter", "pair", formats)
    r.add("action", "calculate", calculate)
    r.add("action", "memory", memory)
    r.add("action", "inspect", lambda c, data: {})


plugin = Plugin("results", setup, ("sympy",))
