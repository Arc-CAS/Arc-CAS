"""One reusable, interruptible process plus a replaceable RAM session store."""
from collections import OrderedDict
from pathlib import Path
import pickle
import subprocess
import sys
import threading

from .plugins import Plugin, Registry


class VolatileStore:
    def __init__(self, capacity=8):
        self.entries = OrderedDict()
        self.capacity = capacity

    def read(self, key):
        return self.entries.get(key)

    def write(self, key, data):
        self.entries[key] = data
        self.entries.move_to_end(key)
        while len(self.entries) > self.capacity:
            self.entries.popitem(last=False)

    def drop(self, key):
        self.entries.pop(key, None)

    def empty(self):
        return not self.entries


class Supervisor:
    def __init__(self, store, timeout=18):
        self.store, self.timeout = store, timeout
        self.child = self.active = None
        self.reason = None
        self.lock = threading.Lock()

    def _ensure(self):
        if self.child and self.child.poll() is None:
            return
        self._stop()
        root = Path(__file__).resolve().parent.parent
        if getattr(sys, "frozen", False):
            command = [sys.executable, "--worker"]
        elif root.suffix == ".pyz":
            command = [sys.executable, "-I", "-S", str(root), "--worker"]
            root = root.parent
        else:
            command = [sys.executable, "-m", "arc.worker"]
        self.child = subprocess.Popen(
            command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            cwd=root,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )

    def warmup(self):
        """Spawn the worker to import SymPy without reserving a job or session."""
        with self.lock:
            if self.active is None:
                self._ensure()

    def _stop(self):
        if self.child:
            if self.child.poll() is None:
                self.child.kill()
            self.child.wait()
            self.child.stdin.close()
            self.child.stdout.close()
            self.child = None

    def _interrupt(self, active, reason):
        with self.lock:
            if self.active is active and self.child and self.child.poll() is None:
                self.reason = reason
                self.child.kill()

    def close(self):
        with self.lock:
            self._stop()

    def cancel(self, sid, job):
        with self.lock:
            hit = self.active == (sid, job)
            if hit and self.child and self.child.poll() is None:
                self.reason = "计算已取消"
                self.child.kill()
            return {"ok": True, "cancelled": hit}

    def drop(self, sid):
        with self.lock:
            self.store.drop(sid)
            if self.active and self.active[0] == sid:
                self.reason = "会话已结束"
                if self.child and self.child.poll() is None:
                    self.child.kill()
            elif not self.active and getattr(self.store, "empty", lambda: False)():
                self._stop()
        return {"ok": True}

    def run(self, sid, job, payload):
        with self.lock:
            if self.active is not None:
                return {"ok": False, "error": "计算中，请稍后再试", "busy": True}
            try:
                self._ensure()
            except OSError:
                return {"ok": False, "error": "无法启动计算进程，请检查本地运行权限"}
            self.active = active = (sid, job)
            self.reason = None
            child = self.child
            snapshot = self.store.read(sid)
        alarm = threading.Timer(self.timeout, self._interrupt,
                                (active, "计算超时，已中止。可分步计算或缩小范围"))
        alarm.daemon = True
        alarm.start()
        try:
            # The pipe has no public name. Only internally created snapshots
            # travel alongside JSON-compatible requests, never through HTTP.
            pickle.dump((payload, snapshot), child.stdin, protocol=5)
            child.stdin.flush()
            result, updated = pickle.load(child.stdout)
            with self.lock:
                if self.reason:
                    return {"ok": False, "error": self.reason}
                if updated:
                    self.store.write(sid, updated)
            return result
        except (OSError, ValueError, EOFError, pickle.PickleError):
            with self.lock:
                self._stop()
                return {"ok": False, "error": self.reason or "计算进程已停止，请检查依赖或简化表达式"}
        finally:
            alarm.cancel()
            with self.lock:
                if self.active is active:
                    self.active = None


def build_host(store_plugin=None):
    store = store_plugin or Plugin("ram", lambda r: r.add("store", "session", VolatileStore()))
    process = Plugin("worker", lambda r: r.add("executor", "default", Supervisor(r.get("store", "session"))), (store.id,))
    return Registry().use(store, process)
