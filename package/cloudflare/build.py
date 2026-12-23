"""Build a self-contained Cloudflare Pages site, with no platform server."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import runpy
import subprocess
import tarfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = HERE / ".work"
OUTPUT = HERE / "output"
SITE = OUTPUT / "site"
CONFIG = runpy.run_path(str(ROOT/"arc/__init__.py"))
VERSION = CONFIG["VERSION"]
PAGES = CONFIG["page_plugins"](lambda name: (ROOT/name).is_file())
BUNDLE = OUTPUT / f"Arc-CAS-v{VERSION}-Cloudflare.zip"
PYODIDE = "0.27.7"
RUNTIME = "runtime/" + PYODIDE + "/"
DEPS = {
    "pyodide.tgz": ("https://registry.npmjs.org/pyodide/-/pyodide-0.27.7.tgz",
                     "89d5d952675eb08e11286e52c7238f1248ce71726e896db9703e73bef23dc343"),
    "sympy.whl": ("https://files.pythonhosted.org/packages/a2/09/77d55d46fd61b4a135c444fc97158ef34a095e5681d0a6c10b75bf356191/sympy-1.14.0-py3-none-any.whl",
                  "e091cc3e99d2141a0ba2847328f5479b05d94a6635cb96148ccb3f34671bd8f5"),
    "mpmath.whl": ("https://files.pythonhosted.org/packages/43/e3/7d92a15f894aa0c9c4b49b8ee9ac9850d6e63b03c9c32c0367a13ae62209/mpmath-1.3.0-py3-none-any.whl",
                   "a0b2b9fe80bbcd81a6647ff13108738cfb482d481d826cc0e02f5b35e5c88d2c"),
    "Pyodide-LICENSE": ("https://raw.githubusercontent.com/pyodide/pyodide/0.27.7/LICENSE",
                        "1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5"),
    "Python-LICENSE": ("https://raw.githubusercontent.com/python/cpython/v3.12.7/LICENSE",
                       "3b2f81fe21d181c499c59a256c8e1968455d6689d269aa85373bfb6af41da3bf"),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def prepare(offline):
    CACHE.mkdir(exist_ok=True)
    for name,(url,expected) in DEPS.items():
        dest = CACHE / name
        if not dest.is_file() or sha(dest.read_bytes()) != expected:
            if offline:
                raise SystemExit("Missing or incorrect local dependency: " + name)
            print("Downloading",name,flush=True)
            tmp = dest.with_suffix(".part")
            subprocess.run(["curl","-fSLsS","--retry","3","--max-time","180","-o",str(tmp),url],check=True)
            if sha(tmp.read_bytes()) != expected:
                raise SystemExit("Invalid SHA-256: "+name)
            tmp.replace(dest)


def archive(files):
    buffer=io.BytesIO()
    with ZipFile(buffer,"w") as bundle:
        for name,data in sorted(files.items()):
            entry=ZipInfo(name,date_time=(2025,1,1,0,0,0))
            entry.external_attr=0o100644 << 16
            bundle.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=8)
    return buffer.getvalue()


def math_archive(assets):
    files={}
    for package in ("sympy","mpmath"):
        with ZipFile(CACHE/(package+".whl")) as wheel:
            for name in wheel.namelist():
                p=Path(name)
                if p.name in ("LICENSE","AUTHORS","LICENSE.txt"):
                    assets["licenses/"+package+"-"+p.name]=wheel.read(name)
                if not name.startswith(package+"/") or p.suffix not in (".py",".lark",".xsl"):
                    continue
                if {"tests","benchmarks","test-examples","__pycache__"} & set(p.parts):
                    continue
                files[name]=wheel.read(name)
    # Explicit allowlist excludes the desktop HTTP, worker and launcher code.
    modules = ["__init__","plugins","runtime","engine","syntax","operations","graph","real_roots","presentation","constants"]
    if "statistics" in PAGES.split():
        modules.append("stat_table")
    for module in modules:
        name=f"arc/{module}.py"
        files[name]=(ROOT/name).read_bytes()
    # Reuse only the existing SymPy/JSON codec, from a read-only build input.
    files["session_codec.py"]=(ROOT/"package/android_arm/plugins/python/android_cas.py").read_bytes()
    files["cloud_bridge.py"]=(HERE/"plugins/python/cloud_bridge.py").read_bytes()
    return archive(files)


def collect():
    assets={}
    for name in ("Pyodide-LICENSE","Python-LICENSE"):
        assets["licenses/"+name+".txt"]=(CACHE/name).read_bytes()
    assets["licenses/Arc-GPL.txt"]=(ROOT/"LICENSE").read_bytes()
    for src in (ROOT/"web").rglob("*"):
        folder=src.relative_to(ROOT/"web").parts[0]
        if folder in CONFIG["PAGE_FILES"] and folder not in PAGES.split():
            continue
        if src.suffix in (".js",".css",".png",".svg") and src.name!="main.js":
            assets[src.relative_to(ROOT).as_posix()]=src.read_bytes()
    for prefix,suffixes in (("public",{".html",".css",".webmanifest",""}),("plugins/web",{".js",".css"})):
        for file in (HERE/prefix).glob("*"):
            if file.is_file() and file.suffix in suffixes:
                name=("" if prefix=="public" else "plugins/")+file.name
                assets[name]=file.read_bytes()
    with tarfile.open(CACHE/"pyodide.tgz") as tar:
        for file in ("pyodide.js","pyodide.asm.js","pyodide.asm.wasm","pyodide-lock.json","python_stdlib.zip"):
            assets[RUNTIME+file]=tar.extractfile("package/"+file).read()
    math=math_archive(assets)
    python_path="engine/cas-"+sha(math)[:16]+".zip"
    assets[python_path]=math
    for name in ("index.html","plugins/entry.js","plugins/worker.js"):
        text=assets[name].decode("utf8")
        for token,value in (("@PAGES@",PAGES),("@VERSION@",VERSION),("@RUNTIME@",RUNTIME),("@MATH@",python_path)):
            text=text.replace(token,value)
        assets[name]=text.encode()
    core=sorted("/"+p for p in assets if not p.startswith(("runtime/","engine/","licenses/"))
                and p not in ("_headers","404.html","index.html"))
    code=(HERE/"service-worker.js").read_text("utf8")
    build=sha((code+json.dumps({k:sha(v) for k,v in assets.items()},sort_keys=True)).encode())[:16]
    # Hash the input templates first to avoid a self-referential build ID.
    assets["index.html"]=assets["index.html"].replace(b"@BUILD@",build.encode())
    assets["sw.js"]=(code.replace("@BUILD@",build).replace("@CORE@",json.dumps(["/"]+core))
                     .replace("@MATH@",python_path).replace("@RUNTIME@",RUNTIME)).encode()
    return assets


def build(offline=False):
    prepare(offline)
    assets=collect()
    if len(assets)>1000 or any(len(b)>25*1024**2 for b in assets.values()):
        raise SystemExit("Pages direct upload limits exceeded")
    # Only clean generated files recorded by the previous build.
    report=OUTPUT/"manifest.json"
    if report.exists():
        for key in json.loads(report.read_text("utf8"))["assets"].keys()-assets.keys():
            path=(SITE/key).resolve()
            if path.is_relative_to(SITE.resolve()) and path.is_file():
                path.unlink()
    for key,content in assets.items():
        dest=SITE/key
        dest.parent.mkdir(exist_ok=True,parents=True)
        dest.write_bytes(content)
    unexpected={f.relative_to(SITE).as_posix() for f in SITE.rglob("*") if f.is_file()}-assets.keys()
    if unexpected:
        raise SystemExit(f"Unmanaged files in deploy folder: {unexpected}")
    BUNDLE.write_bytes(archive(assets))
    checksum=sha(BUNDLE.read_bytes())
    (OUTPUT/(BUNDLE.name+".sha256")).write_text(checksum+"  "+BUNDLE.name+"\n","ascii")
    report.write_text(json.dumps({"version":VERSION,"files":len(assets),"archive":BUNDLE.name,
        "sha256":checksum,"bytes":BUNDLE.stat().st_size,
        "assets":{k:{"size":len(v),"sha256":sha(v)} for k,v in sorted(assets.items())}},
        indent=2)+"\n",encoding="utf8")
    print(f"{BUNDLE.name}  {len(assets)} files  {BUNDLE.stat().st_size} bytes  SHA-256 {checksum}")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--offline",action="store_true",help="Use only pinned files in .work")
    build(parser.parse_args().offline)
