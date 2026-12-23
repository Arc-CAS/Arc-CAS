"""Android-only entry point. The unchanged arc runtime supplies all math."""
import json
import os
from pathlib import Path

os.environ.setdefault("SYMPY_CACHE_SIZE", "128")
import sympy as sp
from sympy.functions.elementary.piecewise import ExprCondPair
from arc import runtime
from arc.engine import Session, DEPENDENT, InputError
from arc.plugins import Plugin

# Store data, not Python code, pickle, or text which would need evaluation.
# These are deliberately explicit constructors, including unevaluated forms.
TYPES = {obj.__name__: obj for obj in (
    sp.Add, sp.Mul, sp.Pow, sp.sin, sp.cos, sp.tan, sp.sec, sp.cot, sp.csc,
    sp.asin, sp.acos, sp.atan, sp.atan2, sp.acot, sp.sinh, sp.cosh, sp.tanh,
    sp.asinh, sp.acosh, sp.atanh, sp.Abs, sp.log, sp.exp, sp.sign, sp.re, sp.im,
    sp.arg, sp.conjugate, sp.floor, sp.ceiling, sp.Min, sp.Max, sp.Mod,
    sp.gamma, sp.erf, sp.erfc, sp.sinc, sp.binomial, sp.factorial, sp.Heaviside,
    sp.DiracDelta, sp.LambertW, sp.FiniteSet, sp.Interval, sp.Union, sp.Intersection,
    sp.Complement, sp.ImageSet, sp.ConditionSet, sp.Lambda, sp.Tuple, sp.And, sp.Or,
    sp.Not, sp.Eq, sp.Ne, sp.Gt, sp.Ge, sp.Lt, sp.Le, sp.Piecewise, ExprCondPair,
    sp.Integral, sp.Sum, sp.Product, sp.Derivative, sp.Limit, sp.Subs, sp.AccumBounds
)}
CONSTANTS = {obj.func.__name__:obj for obj in (
    sp.pi, sp.E, sp.I, sp.oo, -sp.oo, sp.true, sp.false, sp.EmptySet,
    sp.S.Reals, sp.S.Complexes, sp.S.Integers, sp.S.Naturals, sp.S.Naturals0,
    sp.S.Rationals, sp.EulerGamma, sp.Catalan, sp.GoldenRatio
)}


def encode(obj):
    if obj is None:
        return None
    if isinstance(obj, sp.Symbol):
        return ["symbol", obj.name, obj._assumptions_orig, getattr(obj, "dummy_index", None)]
    if isinstance(obj, sp.Rational):
        return ["number", str(obj.p), str(obj.q)]
    if isinstance(obj, sp.Float):
        return ["float", list(obj._mpf_), obj._prec]
    if isinstance(obj, sp.MatrixBase):
        return ["matrix",obj.rows,obj.cols,[encode(v) for v in obj]]
    key = obj.func.__name__
    if key in CONSTANTS:
        return ["constant",key]
    if key in DEPENDENT and obj.func is DEPENDENT[key]:
        return ["dependent",key,[encode(arg) for arg in obj.args]]
    if TYPES.get(key) is obj.func:
        return ["expr",key,[encode(arg) for arg in obj.args]]
    raise ValueError("Unsupported persisted form")


def decode(data):
    if data is None:
        return None
    kind, *args = data
    if kind == "symbol":
        name, assumptions, dummy = args
        if dummy is not None:
            return sp.Dummy(name, dummy_index=dummy, **assumptions)
        return sp.Symbol(name, **assumptions)
    if kind == "number":
        return sp.Rational(int(args[0]),int(args[1]))
    if kind == "float":
        return sp.Float._new(tuple(args[0]),args[1],zero=False)
    if kind == "matrix":
        return sp.ImmutableMatrix(args[0],args[1],[decode(v) for v in args[2]])
    if kind == "constant":
        return CONSTANTS[args[0]]
    if kind in ("expr","dependent"):
        fn = (TYPES if kind=="expr" else DEPENDENT)[args[0]]
        values = [decode(v) for v in args[1]]
        if fn in (sp.Derivative, sp.Eq, sp.Ne):
            return fn(*values, evaluate=False)
        return fn(*values)
    raise ValueError("Unexpected data")


class AndroidSession:
    def __init__(self, directory):
        self.path = Path(directory)/"math-v1.json"
        self.value = Session()
        self.warning = None
        if self.path.exists():
            try:
                if self.path.stat().st_size > 2*1024*1024:
                    raise ValueError("Large state")
                data = json.loads(self.path.read_text("utf-8"))
                if data["version"] != 1:
                    raise ValueError("Unexpected version")
                self.value = Session(
                    ans=decode(data["ans"]), memory=decode(data["memory"]),
                    variables={k:decode(v) for k,v in data["variables"].items()},
                    assumptions=data["assumptions"],
                    functions={k:(tuple(map(decode,p)),decode(expr),tuple(map(decode,conditions)))
                               for k,(p,expr,conditions) in data["functions"].items()})
            except Exception:
                self.warning = "计算状态无法恢复，历史与图形仍可查看"

    def commit(self, session):
        skipped = []
        def keep(name, obj):
            try:
                return encode(obj)
            except (TypeError,ValueError,AttributeError,RecursionError):
                skipped.append(name)
                return None
        data = {"version":1, "ans":keep("Ans",session.ans), "memory":keep("M",session.memory),
                "variables":{}, "assumptions":session.assumptions, "functions":{}}
        if data["memory"] is None:
            data["memory"]=encode(sp.S.Zero)
        for k,v in session.variables.items():
            saved=keep(k,v)
            if saved is not None:
                data["variables"][k]=saved
        for k,(params,expr,conditions) in session.functions.items():
            values=[keep(k,expr), *(keep(k,c) for c in conditions)]
            if None not in values:
                data["functions"][k]=[list(map(encode,params)),values[0],values[1:]]
        payload=json.dumps(data,separators=(",",":"),ensure_ascii=False).encode()
        if len(payload)>2*1024*1024:
            raise InputError("变量存储空间不足，请清理变量")
        temporary=self.path.with_suffix(".tmp")
        with temporary.open("wb") as file:
            file.write(payload)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary,self.path)
        self.value=session
        if skipped:
            self.warning="部分特殊符号值仅本次可用，计算历史仍会保留"

    def execute(self, request):
        if request.get("op")=="reset":
            self.path.unlink(missing_ok=True)
            self.value=Session()
            self.warning=None
            request={"op":"inspect"}
        old=self.value
        # SymPy values are immutable. Isolate the mutable maps until success.
        session=Session(old.ans,old.memory,old.variables.copy(),old.assumptions.copy(),old.functions.copy())
        response=runtime.dispatch(registry,request,session)
        if request.get("op") in ("calculate","memory"):
            self.commit(session)
        if self.warning:
            response["warning"]=self.warning
            self.warning=None
        return response


registry=None
def run(text, directory):
    global registry
    try:
        if registry is None:
            plugin=Plugin("android-session",lambda r:r.add("store","session",AndroidSession(directory)),("results",))
            registry=runtime.build_registry(plugin)
        result=registry.get("store","session").execute(json.loads(text))
        return json.dumps(result,ensure_ascii=False,allow_nan=False,separators=(",",":"))
    except OSError:
        return json.dumps({"ok":False,"error":"本地保存失败，请检查设备空间"},ensure_ascii=False)
    except Exception as exc:
        return json.dumps({"ok":False,"error":runtime.error_text(exc)},ensure_ascii=False)
