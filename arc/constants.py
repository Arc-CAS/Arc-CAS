"""CODATA 2022, SI units. https://physics.nist.gov/cuu/Constants/Table/allascii.txt"""
from decimal import Decimal, localcontext
from sympy import pi, Rational

from .engine import register
from .plugins import InputError, Plugin

# Finite values are read as decimal strings, never through binary float.
# Measurements are the published central values, without error propagation.
MEASURED = {
    "eps0": "8.8541878188e-12", "mu0": "1.25663706127e-6", "Z0": "376.730313412",
    "G": "6.67430e-11", "lP": "1.616255e-35", "tP": "5.391247e-44",
    "muN": "5.0507837393e-27", "muB": "9.2740100657e-24",
    "mp": "1.67262192595e-27", "mn": "1.67492750056e-27", "me": "9.1093837139e-31",
    "mmu": "1.883531627e-28", "a0": "5.29177210544e-11", "alpha": "7.2973525643e-3",
    "re": "2.8179403205e-15", "lambdaC": "2.42631023538e-12", "gammaP": "2.6752218708e8",
    "lambdaCp": "1.32140985360e-15", "lambdaCn": "1.31959090382e-15",
    "Rinf": "10973731.568157", "mup": "1.41060679545e-26", "mue": "-9.2847646917e-24",
    "mun": "-9.6623653e-27", "mumu": "-4.49044830e-26", "mtau": "3.16754e-27",
    "mu": "1.66053906892e-27",
}

# Derive non-terminating SI values from their defining constants, including
# the ideal-gas molar volume at 273.15 K and one standard atmosphere.
h, c, e, k, NA = map(Rational, ("6.62607015e-34", "299792458", "1.602176634e-19",
                                "1.380649e-23", "6.02214076e23"))
VALUES = {
    **{name: Rational(value) for name, value in MEASURED.items()},
    "h": h, "hbar": h/(2*pi), "c": c, "e": e, "phi0": h/(2*e), "G0": 2*e**2/h,
    "KJ": 2*e/h, "RK": h/e**2, "F": NA*e, "NA": NA, "k": k,
    "Vm": NA*k*Rational("273.15")/101325, "R": NA*k,
    "c1": 2*pi*h*c**2, "c2": h*c/k, "sigma": 2*pi**5*k**4/(15*h**3*c**2),
    "gn": Rational("9.80665"), "atm": Rational(101325),
    "RK90": Rational("25812.807"), "KJ90": Rational("483597.9e9"),
}


def physical(context, key):
    # A raw identifier is a table key. It never references a user variable.
    if key.kind != "name" or key.value not in VALUES:
        raise InputError("未知科学常数，请从「科学常数」选择")
    return VALUES[key.value]


def finite_decimal(value):
    """Print a terminating ratio without rounding or expanding a tiny quantity."""
    if not isinstance(value, Rational) or value.is_Integer:
        return None
    with localcontext() as ctx:
        ctx.prec = 80
        decimal = Decimal(int(value.p)) / Decimal(int(value.q))
        if Rational(str(decimal)) != value:
            return None
        return str(decimal).replace("E", "e")


def setup(registry):
    register(registry, "phys", 1, physical, raw=True)
    registry.add("literal", "phys", finite_decimal)


plugin = Plugin("codata", setup, ("sympy",))
