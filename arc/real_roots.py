"""Bounded real-root search for plots when solveset leaves an implicit set.

SymPy supplies the residual and its derivative. mpmath refines brackets at
working precision. No plot pixels or rounded screen coordinates are used.
"""
import mpmath as mp
import sympy as s

from .plugins import InputError, Plugin

MAX_POINTS = 64
LIMIT_MESSAGE = "点数较多，请先放大图形再分析"
EVAL_ERRORS = (ArithmeticError, ValueError, TypeError, NameError)


def compiled(x, expr):
    return s.lambdify(x, expr, modules="mpmath", dummify=True, docstring_limit=0)


def real(fn, value):
    try:
        result = mp.mpf(fn(value))
        return result if mp.isfinite(result) else None
    except EVAL_ERRORS:
        return None


def refine(fn, a, b, tol, steps):
    """Refine inside the bracket and reject failed or non-real iterates."""
    if a == b:
        return a
    try:
        root = mp.findroot(fn, (a, b), solver="bisect", tol=tol, maxsteps=steps, verify=False)
        if a <= root <= b and mp.isfinite(root):
            return root
    except EVAL_ERRORS:
        pass
    return None


def scan(fn, left, right, steps):
    """Add samples on the valid side of a domain edge, e.g. near log(0)."""
    a, fa = left, fn(left)
    yield a, fa
    for i in range(1, steps+1):
        b = right if i == steps else left + (right-left)*i/steps
        fb = fn(b)
        if (fa is None) != (fb is None):
            good, bad = (a,b) if fa is not None else (b,a)
            extra = []
            for _ in range(min(180,mp.mp.dps+12)):
                mid = (good + bad)/2
                if mid==good or mid==bad:
                    break
                value = fn(mid)
                if value is None:
                    bad = mid
                else:
                    good = mid
                    extra.append((mid, value))
            yield from (extra if fa is not None else reversed(extra))
        yield b, fb
        a, fa = b, fb


def search(c, x, expr, domain, interval):
    """Return sorted unique candidate abscissas, checked against the original domain."""
    if not expr.has(x) or domain is s.false:
        return []
    try:
        residual = compiled(x, expr)
        defined = compiled(x, domain)
    except (TypeError, ValueError, NotImplementedError) as error:
        raise InputError("当前函数无法在视窗内数值求根") from error

    def evaluate(t):
        try:
            if not defined(t):
                return None
        except EVAL_ERRORS:
            return None
        return real(residual, t)

    digits = max(24, c.precision)
    with mp.workdps(digits+22):
        lo, hi = (mp.mpf(int(v.p))/int(v.q) for v in (interval.start,interval.end))
        tol = mp.power(10, -digits-16)
        steps = 4*(digits+24)
        # Split at zero so a multiple root (e.g. sin(x) = x) can be
        # evaluated there without loss of significance on an asymmetric range.
        if lo < 0 < hi:
            zero = mp.mpf(0)
            grid = list(scan(evaluate,lo,zero,512))[:-1] + list(scan(evaluate,zero,hi,512))
        else:
            grid = list(scan(evaluate,lo,hi,1024))
        # A cancelled factor may leave a hole in an otherwise smooth
        # residual. Split there before refining, even if the grid misses it.
        excluded = set()
        for test in domain.atoms(s.Unequality):
            factor = test.lhs-test.rhs
            if factor.is_polynomial(x) and s.degree(factor,x) <= 4:
                holes = s.solveset(factor,x,domain=interval)
                if isinstance(holes,s.FiniteSet):
                    excluded.update(mp.mpf(str(p.evalf(digits+16))) for p in holes)
        if excluded:
            grid = [(t,None if t in excluded else v) for t,v in grid]
            grid.extend((t,None) for t in excluded)
            grid.sort(key=lambda pair:pair[0])
        roots = []
        attempts = 0

        def accept(t, scale):
            if t is None or not lo <= t <= hi:
                return
            # Re-evaluate after refinement. A sign change alone can be a pole
            # or a jump. Scale tolerance by nearby residuals for tiny functions.
            with mp.workdps(digits+34):
                value = evaluate(t)
                if value is None or abs(value) > min(mp.mpf(1),scale)*mp.power(10,-digits+5):
                    return
            if any(abs(t-old) <= mp.power(10,-digits+5)*max(1,abs(t)) for old in roots):
                return
            roots.append(t)
            if len(roots)>MAX_POINTS:
                raise InputError(LIMIT_MESSAGE)

        # A tangency need not change sign. Split at extrema to also catch
        # two distinct crossings inside a single sample interval. Check
        # both boundary cells of each real branch, even for monotone samples.
        try:
            derivative = compiled(x,s.diff(expr,x))
        except (TypeError,ValueError,NotImplementedError):
            derivative = None
        candidates = list(grid)
        for i,((a,fa),(b,fb)) in enumerate(zip(grid,grid[1:])):
            if derivative is None:
                break
            if fa is None or fb is None or a==b or fa==0 or fb==0:
                continue
            before=grid[i-1][1] if i else None
            after=grid[i+2][1] if i+2<len(grid) else None
            if (before is not None and after is not None
                    and (fa-before)*(fb-fa)>0 and (fb-fa)*(after-fb)>0):
                continue
            da, db = real(derivative,a),real(derivative,b)
            if da is None or db is None or da*db>0:
                continue
            attempts += 1
            if attempts > MAX_POINTS*4:
                raise InputError("区间内变化过快，请缩小横坐标范围")
            critical = refine(derivative,a,b,tol,steps)
            if critical is not None:
                val = evaluate(critical)
                if val is not None:
                    candidates.append((critical,val))
                    accept(critical,max(abs(fa),abs(fb)))
        candidates.sort(key=lambda pair:pair[0])
        for i,(a,fa) in enumerate(candidates):
            if fa is None:
                continue
            if fa == 0:
                accept(a,1)
            if i == 0:
                continue
            b,fb = candidates[i-1]
            if fb is not None and fb*fa < 0:
                attempts += 1
                if attempts > MAX_POINTS*6:
                    raise InputError("区间内变化过快，请缩小横坐标范围")
                accept(refine(residual,b,a,tol,steps),max(abs(fa),abs(fb)))
        result = []
        for t in sorted(roots):
            # Never infer an exact root by rounding alone. Re-check integer
            # candidates symbolically before including them as exact values.
            integer = int(mp.nint(t))
            if (abs(t-integer) < mp.power(10,-digits//2) and lo <= integer <= hi
                    and domain.subs(x,integer) is s.true and expr.subs(x,integer).is_zero):
                result.append(s.Integer(integer))
            else:
                result.append(s.Float(mp.nstr(t,digits+18),digits+18))
        return result


plugin = Plugin("real-roots", lambda r: r.add("solver","real-window",search), ("sympy",))
