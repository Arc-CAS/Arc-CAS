"""Exercise the actual process, cancellation, timeout recovery and HTTP protocol."""
import http.client
import json
import threading
import time
import unittest

from app import ExitPolicy, make_server
from arc import VERSION
from arc.host import Supervisor, VolatileStore
from arc.plugins import Plugin
from arc.host import build_host


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.executor = Supervisor(VolatileStore(), timeout=12)
        self.addCleanup(self.executor.close)

    def run_expr(self, source, sid="a"):
        return self.executor.run(sid, "job", {"op":"calculate","source":source})

    def test_isolation_drop_and_reuse(self):
        self.assertTrue(self.run_expr("a:=2")["ok"])
        pid = self.executor.child.pid
        self.assertEqual(self.run_expr("a", "b")["exact"]["text"], "a")
        self.assertEqual(self.run_expr("a+Ans")["exact"]["text"], "4")
        self.assertEqual(pid, self.executor.child.pid)
        self.executor.drop("a")
        self.assertFalse(self.run_expr("Ans")["ok"])
        self.assertEqual(self.run_expr("a")["exact"]["text"], "a")

    def test_cancel_and_restart(self):
        self.assertTrue(self.run_expr("a:=42")["ok"])
        pid = self.executor.child.pid
        results = []
        # A high-order symbolic integral keeps SymPy busy until cancelled.
        t = threading.Thread(target=lambda: results.append(self.run_expr("integrate(sin(x^123)*exp(x^17),x)")))
        t.start()
        end = time.monotonic()+5
        while self.executor.active is None and time.monotonic()<end:
            time.sleep(.002)
        self.assertFalse(self.executor.cancel("other", "job")["cancelled"])
        self.assertTrue(self.run_expr("2+2")["busy"])
        self.assertTrue(self.executor.cancel("a", "job")["cancelled"])
        t.join(4)
        self.assertFalse(t.is_alive())
        self.assertIn("取消", results[0]["error"])
        self.assertEqual(self.run_expr("a+Ans")["exact"]["text"], "84")
        self.assertNotEqual(pid, self.executor.child.pid)

    def test_timeout(self):
        self.executor.timeout = .001
        result = self.run_expr("integrate(sin(x^123)*cos(x^4),x)")
        self.assertIn("超时", result["error"])
        self.executor.timeout = 12
        self.assertEqual(self.run_expr("1+1")["exact"]["text"], "2")

    def test_store_plugin(self):
        store = VolatileStore(capacity=2)
        host = build_host(Plugin("other", lambda r:r.add("store", "session", store)))
        self.assertIs(host.get("executor", "default").store, store)
        for key in "abc":
            store.write(key, key.encode())
        self.assertIsNone(store.read("a"))
        self.assertEqual(store.read("b"), b"b")

    def test_last_window_exit_and_reload(self):
        closed = threading.Event()
        policy = ExitPolicy(closed.set, delay=.08)
        policy.update("one", True)
        policy.update("other", True)
        policy.update("one", False)
        self.assertIsNone(policy.timer)
        policy.update("other", False)
        policy.update("reload", True)
        self.assertFalse(closed.wait(.13))
        policy.update("reload", False)
        self.assertTrue(closed.wait(.5))


class WebAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = make_server(0)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.server.executor.close()
        cls.thread.join()

    def request(self, path, payload=None, origin=None, content="application/json"):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=20)
        headers = {"Content-Type":content}
        if origin:
            headers["Origin"] = origin
        conn.request("POST" if payload is not None else "GET", path,
                     json.dumps(payload) if payload is not None else None, headers)
        res = conn.getresponse()
        data = res.read()
        conn.close()
        return res.status, data

    def test_api(self):
        status, info = self.request("/api/info")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(info)["version"], VERSION)
        self.assertEqual(self.request("/api/open", {"sid":"case"})[0], 200)
        worker = self.server.executor.child
        self.assertIsNotNone(worker)
        self.assertIsNone(self.server.executor.active)
        self.assertIsNone(self.server.executor.store.read("case"))
        status, raw = self.request("/api/run", {"sid":"case", "op":"calculate", "source":"factor(x^2-1)"})
        self.assertTrue(json.loads(raw)["ok"])
        self.assertIs(worker, self.server.executor.child)
        self.assertEqual(self.request("/api/drop", {"sid":"case"})[0], 200)
        _, raw = self.request("/api/run", {"sid":"case","op":"calculate","source":"Ans"})
        self.assertFalse(json.loads(raw)["ok"])

    def test_host_limits(self):
        self.assertEqual(self.request("/api/run", {})[0], 400)
        self.assertEqual(self.request("/api/run", {"sid":"a","op":"inspect"}, content="text/plain")[0], 400)
        self.assertEqual(self.request("/api/run", {"sid":"a","op":"inspect"}, "https://another.example")[0], 403)
        self.assertEqual(self.request("/api/run", {"sid":"a","op":"calculate","source":"1"*70000})[0], 400)
        self.assertEqual(self.request("/")[0], 200)
        self.assertEqual(self.request("/../app.py")[0], 404)
        self.assertEqual(self.request("/arc/engine.py")[0], 404)
        self.assertEqual(self.request("/math/view.js")[0], 200)
