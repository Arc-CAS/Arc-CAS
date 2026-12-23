"""Check the published files, shared code, asset references and archive boundaries."""
import hashlib
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile


HERE = Path(__file__).resolve().parents[1]
ROOT = HERE.parents[1]


def check():
    output = HERE / "output"
    report = json.loads((output / "manifest.json").read_text("utf8"))
    bundle = output / report["archive"]
    digest = hashlib.sha256(bundle.read_bytes()).hexdigest()
    assert digest == report["sha256"]
    assert (output / (bundle.name + ".sha256")).read_text("ascii").split() == [digest, bundle.name]
    site = output / "site"
    with ZipFile(bundle) as archive:
        paths = set(archive.namelist())
        assert paths == set(report["assets"]) == {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
        assert len(paths) == len(archive.infolist()) == report["files"] <= 1000
        assert archive.testzip() is None
        assets = {name: archive.read(name) for name in paths}
    for name, data in assets.items():
        assert ".." not in Path(name).parts and not Path(name).is_absolute()
        assert not re.search(r"(\.keystore|\.apk|\.env|\.tmp|\.log|\.pem|\.pyc|\.toml|\.md)$", name)
        assert name.split("/")[0] in {"web", "plugins", "runtime", "engine", "licenses",
                                      "_headers", "index.html", "sw.js", "app.webmanifest", "404.html"}
        assert data == (site / name).read_bytes()
        assert len(data) == report["assets"][name]["size"] <= 25 * 1024**2
        assert hashlib.sha256(data).hexdigest() == report["assets"][name]["sha256"]
        if name.startswith("web/"):
            assert data == (ROOT / name).read_bytes(), name
        if name.startswith("plugins/") or name in ("index.html", "sw.js"):
            assert not re.search(rb"@(MATH|VERSION|BUILD|CORE|RUNTIME|PAGES)@", data)
            assert b"/api/" not in data
    assert "web/main.js" not in paths
    build = re.search(rb'data-build="([0-9a-f]{16})"', assets["index.html"])[1]
    assert build in assets["sw.js"]
    assert f'data-version="{report["version"]}"'.encode() in assets["index.html"]
    assert b'/sw.js' in assets["_headers"] and b'Cache-Control: no-cache' in assets["_headers"]
    assert b'self.skipWaiting()' in assets["sw.js"]
    assert b"'wasm-unsafe-eval'" in assets["_headers"]
    assert b"connect-src 'self'" in assets["_headers"]
    assert "<title>弧光 CAS 计算</title>" in assets["index.html"].decode()
    assert json.loads(assets["app.webmanifest"])["name"] == "弧光 CAS 计算"
    for link in re.findall(rb'(?:href|src)="/([^"]+)"', assets["index.html"]):
        assert link.decode() in paths
    cached = json.loads(re.search(rb"const core=(\[.*\]);", assets["sw.js"])[1])
    assert all(item == "/" or item[1:] in paths for item in cached)
    assert not any(item.startswith(("/runtime/", "/engine/")) for item in cached)
    for license_name in ["Arc-GPL.txt", "Python-LICENSE.txt", "Pyodide-LICENSE.txt",
                         "sympy-LICENSE", "mpmath-LICENSE"]:
        assert "licenses/" + license_name in paths
    wasm, = [n for n in paths if n.endswith(".wasm")]
    assert assets[wasm].startswith(b"\0asm")
    math, = [n for n in paths if n.startswith("engine/")]
    assert hashlib.sha256(assets[math]).hexdigest()[:16] in math
    assert math.encode() in assets["plugins/worker.js"]
    assert math.encode() in assets["sw.js"]
    assert "/plugins/updates.js" in cached
    with ZipFile(io.BytesIO(assets[math])) as engine:
        if b'data-pages="statistics"' in assets["index.html"]:
            assert "arc/stat_table.py" in engine.namelist()
            for file in ("index.js","style.css","sheet.js","results.js","chart.js"):
                assert "/web/statistics/"+file in cached
        assert engine.testzip() is None
        assert not any("tests/" in n or "__pycache__" in n for n in engine.namelist())
        assert not {"arc/worker.py", "arc/desktop.py", "arc/host.py", "app.py"}.intersection(engine.namelist())
        for name in engine.namelist():
            if name.startswith("arc/"):
                assert engine.read(name) == (ROOT / name).read_bytes()
        assert engine.read("cloud_bridge.py") == (HERE / "plugins/python/cloud_bridge.py").read_bytes()
        assert engine.read("session_codec.py") == (ROOT / "package/android_arm/plugins/python/android_cas.py").read_bytes()
        assert "sympy/__init__.py" in engine.namelist() and "mpmath/__init__.py" in engine.namelist()
    shell = sum(len(v) for k, v in assets.items() if not k.startswith(("engine/", "runtime/", "licenses/")))
    largest = max(paths, key=lambda key: len(assets[key]))
    print(f"OK {len(paths)} assets, {report['bytes']} bytes ZIP, {shell} bytes UI, "
          f"largest {largest} ({len(assets[largest])} bytes)")
    print("SHA-256", digest)


if __name__ == "__main__":
    check()
