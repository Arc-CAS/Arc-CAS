"""Start an isolated test instance until the browser runner closes stdin."""
from pathlib import Path
import sys
from threading import Thread

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import make_server

with make_server(0) as server:
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    print(f"http://127.0.0.1:{server.server_port}/", flush=True)
    try:
        sys.stdin.readline()
    finally:
        server.shutdown()
        server.executor.close()
        thread.join(3)
