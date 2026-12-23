"""Build and smoke-test Arc. Outputs contain no working data or virtualenv."""
import argparse
from hashlib import sha256
from importlib import metadata
import json
from pathlib import Path
import os
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen, Request
from zipfile import ZipFile, ZIP_DEFLATED

BASE = Path(__file__).resolve().parents[1]
OUT = BASE / "dist"
sys.path.insert(0, str(BASE))
from arc import VERSION, PAGE_FILES, page_plugins

NAME = f"Arc-v{VERSION}"


def runtime_files():
    yield BASE/"app.py", "__main__.py"
    yield BASE/"LICENSE", "licenses/Arc-LICENSE"
    for folder, glob in [("arc", "*.py"), ("web", "*")]:
        for file in sorted((BASE/folder).rglob(glob)):
            if file.is_file():
                yield file, file.relative_to(BASE).as_posix()
    for module in ("sympy", "mpmath"):
        dist = metadata.distribution(module)
        for part in sorted(dist.files):
            name = part.as_posix()
            if ("licenses/" in name.lower() or part.name == "LICENSE") and ".dist-info/" in name:
                yield part.locate(), f"licenses/{module}-{part.name}"
            elif (name.startswith(module+"/") and part.suffix in (".py", ".lark", ".xsl")
                  and not set(part.parts).intersection({"tests", "benchmarks", "test-examples"})):
                yield part.locate(), name


def portable():
    path = OUT / (NAME+".pyz")
    with ZipFile(path, "w", ZIP_DEFLATED, compresslevel=7) as bundle:
        for file, name in runtime_files():
            bundle.write(file, name)
    return path


def desktop():
    work = BASE / "build" / "freeze"
    work.mkdir(exist_ok=True, parents=True)
    dist = work / "bin"
    extra = ["--icon", str(BASE/"web"/"arc.ico")] if (BASE/"web"/"arc.ico").is_file() else []
    subprocess.run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--onedir",
        "--name", "Arc", "--distpath", str(dist), "--specpath", str(work),
        "--workpath", str(work/"work"), "--log-level", "WARN",
        "--add-data", str(BASE/"web")+os.pathsep+"web", *extra,
        "--exclude-module", "tkinter",
        str(BASE/"app.py")
    ], check=True, cwd=BASE, env={**os.environ, "PYINSTALLER_CONFIG_DIR":str(work/"cache")})
    root = dist/"Arc"
    licences = root / "licenses"
    licences.mkdir(exist_ok=True)
    for file, name in runtime_files():
        if name.startswith("licenses/"):
            (root/name).write_bytes(Path(file).read_bytes())
    python_license = Path(sys.base_prefix)/"LICENSE.txt"
    if python_license.is_file():
        (licences/"Python-LICENSE.txt").write_bytes(python_license.read_bytes())
    if (BASE/"README.md").is_file():
        (root/"README.md").write_bytes((BASE/"README.md").read_bytes())
    for part in metadata.files("PyInstaller"):
        if part.name == "COPYING.txt":
            (licences/"PyInstaller-COPYING.txt").write_bytes(part.locate().read_bytes())
    shutil.copytree(BASE/"docs", root/"docs", dirs_exist_ok=True)
    program = "Arc.exe" if os.name == "nt" else "Arc"
    archive = OUT/f"{NAME}-{sys.platform}-{os.uname().machine if hasattr(os, 'uname') else os.environ.get('PROCESSOR_ARCHITECTURE','')}.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED, compresslevel=7) as bundle:
        for file in sorted(root.rglob("*")):
            if file.is_file():
                bundle.write(file, file.relative_to(dist).as_posix())
    with TemporaryDirectory(dir=work, prefix="verify-") as folder:
        with ZipFile(archive) as bundle:
            bundle.extractall(folder)
        binary = Path(folder)/"Arc"/program
        if os.name != "nt":
            binary.chmod(0o755)
        smoke([str(binary)])
    return archive


def smoke(command):
    """Use a fresh interpreter/process, not an import of the working tree."""
    with subprocess.Popen([*command, "--no-browser", "--port", "0"], stdout=subprocess.PIPE,
                          text=True, cwd=OUT) as proc:
        try:
            start = proc.stdout.readline().strip()
            if not start.startswith("Arc v"+VERSION):
                raise RuntimeError("Launch failed: "+start)
            url = start.split()[2]
            pages = page_plugins(lambda name: (BASE/name).is_file())
            paths = ["", "main.js", "math/view.js", "device.css", "arc.svg"]
            for name in pages.split():
                paths.extend(name+"/"+file for file in PAGE_FILES[name])
            for path in paths:
                with urlopen(url+path, timeout=10) as response:
                    body = response.read()
                    assert response.status == 200 and body
                    if not path:
                        assert f'data-pages="{pages}"'.encode() in body
            def post(**data):
                request = Request(url+"api/run", json.dumps(dict(sid="smoke", **data)).encode(),
                                  headers={"Content-Type":"application/json"})
                with urlopen(request, timeout=35) as response:
                    result = json.load(response)
                assert result["ok"], result
                return result
            expressions = [
                ("int(sin(x),x,0,pi)", "2"), ("Ans/3", "2/3"), ("diff(x^4,x)", "4*x^3"),
                ("solve(x^2=4,x)", "{-2, 2}"), ("ode(y'=2*y,y,x,1)", "y(x) = exp(2*x)"),
                ("det([1,2;3,4])", "-2"), ("mean([1,2,3])", "2"),
                ("pde(partial(u,x)+partial(u,y)=0,u,x,y)", "u(x, y) = F(x - y)"),
                ("hessian(x^2+x*y+3*y^2,[x,y])", "[2,1;1,6]"),
                ("f(x):=x^2+1", "x^2 + 1"), ("f'(3)", "6"),
                ("a:=x^2", "x^2"), ("diff(a,x)", "2*x"), ("assume(x,positive)", "x"),
                ("diff(a,x)", "2*x"), ("a-x^2", "0"), ("clear(x)", "x"), ("diff(a,x)", "2*x")
            ]
            for expression, expected in expressions:
                result = post(op="calculate", source=expression)
                assert result["exact"]["text"] == expected, result
            assert post(op="plot", sources=["cos(x)"], min=-3, max=3, steps=96)["curves"][0]["ys"][48] == 1
            roots = post(op="investigate", kind="roots", source="x^2-1", min=-2, max=2)
            assert roots["exact"]["text"] == "{-1, 1}"
            cross = post(op="investigate",kind="intersection",source="X+2",other="sin(X)",min=-6,max=6)
            assert cross["searched"] and len(cross["points"])==1
            assert abs(cross["points"][0]["x"]+2.554195952837043)<1e-12
            table = post(op="coordinates",source="1/3",min=-1,max=1,steps=40,indices=[20])
            assert table["points"][0]["approxY"]["text"].startswith("0.33333")
            if "statistics" in pages.split():
                rows = [["sqrt(4)", "2*X1+1", "1"], ["3", "2*X2+1", "2"]]
                summary = post(op="table", rows=rows, frequency=True, task="pair")["metrics"]
                assert summary["X.mean"]["exact"]["text"] == "8/3"
                assert summary["r"]["exact"]["text"] == "1"
                fit = post(op="table", rows=rows, task="linear")
                assert fit["metrics"]["b"]["exact"]["text"] == "2" and fit["chart"]["curve"]
            request = Request(url+"api/drop", b'{"sid":"smoke"}', headers={"Content-Type":"application/json"})
            with urlopen(request, timeout=10) as response:
                assert json.load(response)["ok"]
            print("Smoke tests passed", command[-1], flush=True)
        finally:
            proc.terminate()
            proc.wait(timeout=10)


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--desktop", action="store_true", help="Also create a PyInstaller directory bundle")
    options = args.parse_args()
    OUT.mkdir(exist_ok=True)
    pyz = portable()
    smoke([sys.executable, "-I", "-S", str(pyz)])
    built = [pyz]
    if options.desktop:
        built.append(desktop())
    for path in built:
        digest = sha256(path.read_bytes()).hexdigest()
        (path.with_name(path.name+".sha256")).write_text(f"{digest}  {path.name}\n", encoding="ascii")
        print(path.name, path.stat().st_size, digest)


if __name__ == "__main__":
    main()
