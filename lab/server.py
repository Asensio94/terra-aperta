"""Two local servers, bound to 127.0.0.1 only (no public port):

- public evidence, read-only: docs/ as GitHub Pages would serve it (default port 8765);
- trial lab: lab/build (docs plus the lab band, configuration and demo data) with the private sync service under
  /sync/v1 and the citizen-science gateway under /gateway/v1 (default port 8766).

Different ports are different origins, so the browser keeps their storage, caches and service workers apart.
/__lab/fault (admin token from lab/data/cuentas-ensayo.json) injects the failures of test H: service down, or the
answer of the next push lost after the server saved it.
"""
from __future__ import annotations

import json
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from . import evidence, gateway, store, sync

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
BUILD = Path(__file__).resolve().parent / "build"

FAULT = {"mode": "none"}
LOCK = threading.Lock()


class Static(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".json": "application/json",
                      ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".pdf": "application/pdf"}

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

    def do_POST(self):
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED)

    do_PUT = do_DELETE = do_PATCH = do_POST


class Public(Static):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(DOCS), **k)


class Lab(Static):
    sync_db = None
    gw_db = None
    admin = None

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(BUILD), **k)

    # --- API plumbing ---
    def _json(self, status: int, body: dict) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _body(self) -> dict:
        n = int(self.headers.get("Content-Length") or 0)
        if n > 256 * 1024:
            raise sync.Bad("body too large")
        try:
            return json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            raise sync.Bad("invalid JSON")

    def _api(self, method: str) -> bool:
        url = urlparse(self.path)
        p = url.path
        if not (p.startswith("/sync/v1/") or p.startswith("/gateway/v1/") or p.startswith("/__lab/") or p.startswith("/storage/v1/")):
            return False
        try:
            if p.startswith("/__lab/"):
                self._admin(method, p)
                return True
            if FAULT["mode"] == "down":
                self._json(503, {"error": "service down (injected)"})
                return True
            auth = self.headers.get("Authorization")
            if method == "GET" and p.startswith("/storage/v1/file/"):
                q = parse_qs(url.query)
                with LOCK:
                    raw, ctype = evidence.read(self.sync_db, p.rsplit("/", 1)[1], (q.get("exp") or [""])[0], (q.get("sig") or [""])[0])
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(raw)
                return True
            with LOCK:
                if p.startswith("/storage/v1/"):
                    res = self._storage(method, p, auth)
                elif p.startswith("/sync/v1/"):
                    res = self._sync(method, p, url, auth)
                else:
                    res = self._gateway(method, p, auth)
            if res is None:
                self._json(404, {"error": "not found"})
            elif res == "dropped":
                self.close_connection = True       # saved, but the answer never leaves
            else:
                self._json(200, res)
        except (sync.Denied, sync.Bad, sync.Gone, gateway.Forbidden, gateway.Conflict) as e:
            self._json(e.status, {"error": str(e)})
        return True

    def _sync(self, method, p, url, auth):
        db = self.sync_db
        if method == "POST" and p == "/sync/v1/login":
            return sync.login(db, self._body())
        acc = sync.account_of(db, auth)
        if method == "POST" and p == "/sync/v1/logout":
            return sync.logout(db, acc, auth)
        if method == "POST" and p == "/sync/v1/push":
            res = sync.push(db, acc, self._body())
            if FAULT["mode"] == "drop_next_push":
                FAULT["mode"] = "none"
                return "dropped"
            return res
        if method == "GET" and p == "/sync/v1/changes":
            q = parse_qs(url.query)
            since = int((q.get("since") or ["0"])[0] or 0)
            return sync.changes(db, acc, since, snapshot=(q.get("snapshot") or ["0"])[0] == "1")
        return None

    def _storage(self, method, p, auth):
        acc = sync.account_of(self.sync_db, auth)          # private storage of the account, same session
        parts = p.split("/")[3:]
        if method == "POST" and parts == ["init"]:
            return evidence.init(self.sync_db, acc, self._body())
        if method == "GET" and parts == ["mine"]:
            return evidence.mine(self.sync_db, acc)
        if method == "PUT" and len(parts) == 1:
            n = int(self.headers.get("Content-Length") or 0)
            if n > evidence.MAX:
                raise sync.Bad("too large")
            return evidence.put(self.sync_db, acc, parts[0], self.rfile.read(n))
        if method == "GET" and len(parts) == 2 and parts[1] == "url":
            return evidence.link(self.sync_db, acc, parts[0])
        if method == "POST" and len(parts) == 2 and parts[1] == "withdraw":
            return evidence.withdraw(self.sync_db, acc, parts[0])
        return None

    def _gateway(self, method, p, auth):
        db = self.gw_db
        u = gateway.user_of(db, auth)
        parts = p.split("/")[3:]
        if method == "GET" and parts == ["me"]:
            return u
        if parts == ["campaigns"]:
            return gateway.campaigns(db, u) if method == "GET" else gateway.create_campaign(db, u, self._body())
        if len(parts) == 3 and parts[0] == "campaigns":
            cid, what = parts[1], parts[2]
            if method == "GET" and what == "aggregate":
                return gateway.aggregate(db, u, cid)
            if method == "GET" and what == "participation":
                return gateway.participation(db, u, cid)
            if method == "GET" and what == "export":
                return gateway.export(db, u, cid)
            if method == "POST" and what == "version":
                return gateway.new_version(db, u, cid)
            if method == "POST" and what == "close":
                return gateway.close_campaign(db, u, cid)
        if method == "POST" and parts == ["consents"]:
            return gateway.consent(db, u, self._body())
        if parts == ["submissions"]:
            return gateway.mine(db, u) if method == "GET" else gateway.submit(db, u, self._body())
        if method == "POST" and len(parts) == 3 and parts[0] == "submissions" and parts[2] == "withdraw":
            return gateway.withdraw(db, u, parts[1])
        if method == "POST" and len(parts) == 3 and parts[0] == "submissions" and parts[2] == "publish":
            return gateway.set_publish(db, u, parts[1], self._body())
        if method == "GET" and parts == ["review", "queue"]:
            return gateway.queue(db, u)
        if method == "POST" and len(parts) == 2 and parts[0] == "review":
            return gateway.review(db, u, parts[1], self._body())
        return None

    def _admin(self, method, p):
        if self.headers.get("Authorization") != f"Bearer {self.admin}":
            raise sync.Denied("admin only")
        if method == "POST" and p == "/__lab/fault":
            FAULT["mode"] = self._body().get("mode", "none")
            self._json(200, FAULT)
        elif method == "GET" and p == "/__lab/counts":
            ops = {}
            for (res,) in self.sync_db.execute("select result from ops"):
                st = json.loads(res)["status"]
                ops[st] = ops.get(st, 0) + 1
            self._json(200, {"gateway_submissions": gateway.submissions_count(self.gw_db),
                             "sync_records": self.sync_db.execute("select count(*) from records").fetchone()[0],
                             "sync_ops": ops})
        elif method == "POST" and p == "/__lab/compact":
            self._json(200, {"floor": sync.compact(self.sync_db)})
        elif method == "POST" and p == "/__lab/clean":
            self._json(200, {"removed": evidence.clean(self.sync_db, float(self._body().get("older_than_s", 600)))})
        elif method == "GET" and p == "/__lab/epoch":
            self._json(200, {"epoch": store.epoch(self.sync_db)})
        elif method == "POST" and p == "/__lab/revoke":
            self._json(200, {"revoked": sync.revoke(self.sync_db, self._body().get("account", ""))})
        else:
            self._json(404, {"error": "not found"})

    def do_GET(self):
        if not self._api("GET"):
            super().do_GET()

    def do_POST(self):
        if not self._api("POST"):
            self.send_error(HTTPStatus.METHOD_NOT_ALLOWED)

    def do_PUT(self):
        if not self._api("PUT"):
            self.send_error(HTTPStatus.METHOD_NOT_ALLOWED)


def serve(public_port: int = 8765, lab_port: int = 8766, public: bool = True, lab: bool = True) -> list[ThreadingHTTPServer]:
    servers = []
    if public:
        servers.append(ThreadingHTTPServer(("127.0.0.1", public_port), Public))
    if lab:
        if not BUILD.exists():
            raise SystemExit("lab/build missing: run  python -m lab build")
        creds_file = store.DATA / "cuentas-ensayo.json"
        if not creds_file.exists():
            store.reset()
        Lab.sync_db, Lab.gw_db = store.connect("sync"), store.connect("gateway")
        Lab.admin = json.loads(creds_file.read_text(encoding="utf-8"))["admin"]
        servers.append(ThreadingHTTPServer(("127.0.0.1", lab_port), Lab))
    for s in servers:
        threading.Thread(target=s.serve_forever, daemon=True).start()
    return servers
