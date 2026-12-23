"""Repeatable local measurements. psutil is optional and not shipped with Arc."""
from pathlib import Path
from statistics import median
from subprocess import Popen, PIPE
from time import perf_counter
from urllib.request import Request, urlopen
import json
import os
import platform
import sys

try:
    import psutil
except ImportError:
    psutil = None

BASE = Path(__file__).resolve().parents[1]


def memory(process):
    if not psutil:
        return "install psutil to include RSS"
    root = psutil.Process(process.pid)
    rows = [root, *root.children(recursive=True)]
    return f"{sum(p.memory_info().rss for p in rows)/2**20:.1f} MiB RSS ({len(rows)} processes)"


def request(url, **payload):
    doc = {"sid":"measurement", "op":"calculate", **payload}
    req = Request(url+"api/run", data=json.dumps(doc).encode(),
                  headers={"Content-Type":"application/json"})
    start = perf_counter()
    with urlopen(req, timeout=35) as handle:
        result = json.load(handle)
        if not result["ok"]:
            raise RuntimeError(result["error"])
    return (perf_counter()-start)*1000


def main():
    default = BASE/(".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python")
    program = sys.argv[1:] or [str(default if default.is_file() else sys.executable), "app.py"]
    print(platform.system(), platform.machine())
    print("Web assets", sum(f.stat().st_size for f in (BASE/"web").rglob("*")
                            if f.suffix in (".js", ".css", ".html", ".svg")), "bytes")
    start = perf_counter()
    with Popen([*program, "--no-browser", "--port", "0"], cwd=BASE,
               stdout=PIPE, text=True) as process:
        try:
            url = process.stdout.readline().split()[2]
            print("Host startup", round((perf_counter()-start)*1000, 1), "ms", memory(process))
            print("First calculation", round(request(url, source="1/3"), 1), "ms", memory(process))
            for job in [
                dict(source="1/3+1/6"),
                dict(source="diff(sin(x)*x^2,x)"),
                dict(source="solve(x^2-5*x+6=0,x)"),
                dict(source="integrate(sin(x),x,0,pi)"),
                dict(op="plot", sources=["sin(x)", "cos(x)"], min=-6, max=6, steps=320),
                dict(source="ode(y''+y=0,y,x,0,1)"),
            ]:
                times = [request(url, **job) for _ in range(9)]
                print(job.get("source", "2 curves, 320 intervals"), f"median {median(times):.2f} ms")
            print("After workload", memory(process))
        finally:
            process.terminate()
            process.wait(timeout=10)


if __name__ == "__main__":
    main()
