#!/usr/bin/env python3
"""
NetTopo Studio 轻量级静态托管 + 在线项目 JSON 存储服务（Python 3 标准库，零外部依赖）
"""
import json
import os
import threading
import time
from http import HTTPStatus
from http.server import HTTPServer, SimpleHTTPRequestHandler
from socketserver import ThreadingMixIn
from urllib.parse import urlparse

STATIC_DIR = os.environ.get("NETTOPO_STATIC_DIR", "/opt/nettopo-studio")
DATA_DIR = os.environ.get("NETTOPO_DATA_DIR", "/opt/nettopo-data")
PORT = int(os.environ.get("NETTOPO_PORT", "8080"))

os.makedirs(DATA_DIR, exist_ok=True)
_LOCK = threading.Lock()


class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True


def _safe_id(raw_id: str) -> str:
    return "".join(c for c in raw_id if c.isalnum() or c in ("-", "_"))


def _project_path(proj_id: str) -> str:
    safe = _safe_id(proj_id)
    if not safe:
        raise ValueError("Invalid project id")
    return os.path.join(DATA_DIR, f"{safe}.json")


def _list_projects():
    items = []
    with _LOCK:
        for fname in os.listdir(DATA_DIR):
            if not fname.endswith(".json"):
                continue
            fpath = os.path.join(DATA_DIR, fname)
            try:
                with open(fpath, "r", encoding="utf-8") as f:
                    data = json.load(f)
                data["storage"] = "online"
                items.append(data)
            except Exception:
                continue
    items.sort(key=lambda x: x.get("updatedAt", 0), reverse=True)
    return items


def _save_project(proj: dict):
    proj_id = proj.get("id") or f"proj-{int(time.time() * 1000)}"
    proj["id"] = _safe_id(str(proj_id))
    proj["storage"] = "online"
    proj["updatedAt"] = int(time.time() * 1000)
    fpath = _project_path(proj["id"])
    with _LOCK:
        tmp = fpath + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(proj, f, ensure_ascii=False)
        os.replace(tmp, fpath)
    return proj


def _delete_project(proj_id: str) -> bool:
    fpath = _project_path(proj_id)
    with _LOCK:
        if os.path.exists(fpath):
            os.remove(fpath)
            return True
    return False


class NetTopoHandler(SimpleHTTPRequestHandler):
    def _send_json(self, code: int, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return None
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self):
        self._send_json(HTTPStatus.OK, {"ok": True})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            return self._send_json(HTTPStatus.OK, {"status": "ok"})
        if parsed.path == "/api/projects":
            return self._send_json(HTTPStatus.OK, {"projects": _list_projects()})
        if parsed.path.startswith("/api/projects/"):
            proj_id = parsed.path[len("/api/projects/"):].strip("/")
            try:
                fpath = _project_path(proj_id)
                with _LOCK:
                    if not os.path.exists(fpath):
                        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
                    with open(fpath, "r", encoding="utf-8") as f:
                        data = json.load(f)
                data["storage"] = "online"
                return self._send_json(HTTPStatus.OK, {"project": data})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        return super().do_GET()

    def do_PUT(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/projects/"):
            proj_id = parsed.path[len("/api/projects/"):].strip("/")
            try:
                body = self._read_json_body()
                if not isinstance(body, dict):
                    return self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON"})
                body["id"] = proj_id
                saved = _save_project(body)
                return self._send_json(HTTPStatus.OK, {"project": saved})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/projects/batch":
            try:
                body = self._read_json_body()
                projects = body.get("projects", []) if isinstance(body, dict) else []
                saved_list = [_save_project(p) for p in projects if isinstance(p, dict)]
                return self._send_json(HTTPStatus.OK, {"projects": saved_list})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/projects/"):
            proj_id = parsed.path[len("/api/projects/"):].strip("/")
            try:
                ok = _delete_project(proj_id)
                return self._send_json(HTTPStatus.OK, {"deleted": ok})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})


if __name__ == "__main__":
    os.chdir(STATIC_DIR)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), NetTopoHandler)
    print(f"NetTopo Studio server listening on 0.0.0.0:{PORT}")
    server.serve_forever()
