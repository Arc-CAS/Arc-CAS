"""Arc desktop / local web launcher. No runtime network dependency."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.util import find_spec
import json
import sys
from pathlib import Path
import re
import threading
from urllib.parse import urlsplit
import zipfile

from arc import VERSION, API, page_plugins
from arc.desktop import launch
from arc.host import build_host

WEB = Path(__file__).resolve().parent / "web"
ARCHIVE = Path(sys.argv[0]).resolve() if sys.argv[0].endswith(".pyz") else None
MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css",
        ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json",
        ".woff2": "font/woff2", ".ico": "image/x-icon", ".png": "image/png"}
ID = re.compile(r"[a-zA-Z0-9_-]{1,64}")


def page_assets(name):
    if name.endswith(".py"):
        return find_spec(name[:-3].replace("/", ".")) is not None
    if ARCHIVE:
        with zipfile.ZipFile(ARCHIVE) as app:
            return name in app.NameToInfo
    return (WEB.parent / name).is_file()


class ExitPolicy:
    """Close a desktop launcher after its final window has gone away."""
    def __init__(self, stop, delay=4):
        self.stop, self.delay = stop, delay
        self.active = set()
        self.timer = None
        self.lock = threading.Lock()

    def update(self, sid, opened):
        with self.lock:
            if self.timer:
                self.timer.cancel()
                self.timer = None
            if opened:
                self.active.add(sid)
            else:
                self.active.discard(sid)
            if not self.active:
                self.timer = threading.Timer(self.delay, self.stop)
                self.timer.daemon = True
                self.timer.start()


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass

    def reply(self, status, data, content_type="application/json"):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (ConnectionError, BrokenPipeError):
            pass

    def local(self):
        host = self.headers.get("Host")
        valid = {f"{name}:{self.server.server_port}" for name in ("127.0.0.1", "localhost")}
        if host in valid and self.headers.get("Origin") in (None, f"http://{host}"):
            return True
        self.reply(403, {"ok": False, "error": "仅支持本机访问"})
        return False

    def do_GET(self):
        if not self.local():
            return
        path = urlsplit(self.path).path
        if path == "/api/info":
            return self.reply(200, {"api": API, "version": VERSION, "ok": True})
        relative = "index.html" if path == "/" else path.lstrip("/")
        if re.fullmatch(r"[a-zA-Z0-9_/.-]+", relative) and ".." not in relative:
            target = WEB / relative
            if target.suffix in MIME:
                try:
                    if ARCHIVE:
                        with zipfile.ZipFile(ARCHIVE) as app:
                            content = app.read("web/" + relative)
                    elif target.resolve().is_relative_to(WEB):
                        content = target.read_bytes()
                    else:
                        raise FileNotFoundError
                    if relative == "index.html":
                        content = content.replace(b"@PAGES@", page_plugins(page_assets).encode())
                    return self.reply(200, content, MIME[target.suffix])
                except (KeyError, OSError):
                    pass
        self.reply(404, {"ok": False, "error": "没有这个文件"})

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", 0))
            # A close with unread request bytes can reset the connection on
            # Windows before a 400/403 response reaches the caller. Drain
            # modest excess bodies in chunks, never enqueue them for the CAS.
            if not 0 < size <= 65536:
                if 65536 < size <= 1024 * 1024:
                    while size:
                        chunk = self.rfile.read(min(8192, size))
                        if not chunk:
                            break
                        size -= len(chunk)
                raise ValueError
            body = self.rfile.read(size)
            if not self.local():
                return
            if len(body) != size or self.headers.get_content_type() != "application/json":
                raise ValueError
            data = json.loads(body)
            if not isinstance(data, dict):
                raise ValueError
            sid, job = data.get("sid"), data.get("job", "0")
            if not all(isinstance(k, str) and ID.fullmatch(k) for k in (sid, job)):
                raise ValueError
            executor = self.server.executor
            if self.path == "/api/run" and isinstance(data.get("op"), str):
                response = executor.run(sid, job, data)
            elif self.path == "/api/cancel":
                response = executor.cancel(sid, job)
            elif self.path == "/api/drop":
                response = executor.drop(sid)
            elif self.path == "/api/open":
                response = {"ok": True, "version": VERSION, "api": API}
                warmup = getattr(executor, "warmup", None)
                if warmup:
                    try:
                        warmup()
                    except OSError:
                        # A first calculation can retry a transient launch failure.
                        pass
            else:
                raise ValueError
            if self.server.lifetime and self.path in ("/api/open", "/api/drop"):
                self.server.lifetime.update(sid, self.path == "/api/open")
            self.reply(200, response)
        except (ValueError, TypeError, RecursionError, TimeoutError):
            self.reply(400, {"ok": False, "error": "请求格式错误"})


def make_server(port, host=None, desktop=False):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.executor = (host or build_host()).get("executor", "default")
    server.lifetime = ExitPolicy(server.shutdown) if desktop else None
    return server


def main():
    parser = argparse.ArgumentParser(description="弧光 CAS 计算")
    parser.add_argument("--port", type=int, help="本机端口，0 表示自动分配")
    parser.add_argument("--no-browser", action="store_true", help="只启动本地服务")
    parser.add_argument("--tab", action="store_true", help="在默认浏览器中打开")
    parser.add_argument("--lite", action="store_true", help="减少界面特效和图形采样量")
    opts = parser.parse_args()
    port = opts.port if opts.port is not None else (8765 if opts.no_browser else 0)
    with make_server(port, desktop=not opts.no_browser) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        if opts.lite:
            url += "?lite=1"
        print(f"Arc v{VERSION}  {url}  (Ctrl+C to exit)", flush=True)
        if not opts.no_browser:
            launch(url, tab=opts.tab)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.executor.close()


if __name__ == "__main__":
    if sys.argv[1:] == ["--worker"]:
        from arc.worker import run
        run()
    else:
        main()
