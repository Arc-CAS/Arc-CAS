"""Browser-only adapter. JSON is the sole data format crossing the Worker boundary."""
import json
from pathlib import Path

from arc import runtime
from arc.plugins import Plugin
import session_codec

# Pyodide mounts this in memory. No native or network filesystem is used.
directory = Path("/tmp/qingchen")
directory.mkdir(exist_ok=True)
registry = None


def start(saved):
    global registry
    if saved:
        if len(saved.encode("utf8")) > 2*1024*1024:
            raise ValueError("Stored state exceeds size limit")
        (directory / "math-v1.json").write_text(saved, "utf8")
    store = session_codec.AndroidSession(directory)
    registry = runtime.build_registry(Plugin(
        "browser-session", lambda r: r.add("store", "session", store), ("results",)
    ))
    # The shared session adapter dispatches via its own module registry.
    session_codec.registry = registry
    return store.warning or ""


def request(payload):
    try:
        data = json.loads(payload)
        store = registry.get("store", "session")
        result = store.execute(data)
        if data.get("op") in ("calculate", "memory", "reset"):
            result["snapshot"] = store.path.read_text("utf8") if store.path.exists() else ""
        return json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    except Exception as error:
        return json.dumps({"ok": False, "error": runtime.error_text(error)}, ensure_ascii=False)
