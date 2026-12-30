#!/usr/bin/env python3
"""
NetTopo Studio 轻量级静态托管 + 用户认证/权限管理/操作日志/在线项目服务（兼容 Python 3.6+）
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import threading
import time
from http import HTTPStatus
from http.server import HTTPServer, SimpleHTTPRequestHandler
from socketserver import ThreadingMixIn
from urllib.parse import parse_qs, urlparse

STATIC_DIR = os.environ.get("NETTOPO_STATIC_DIR", "/opt/nettopo-studio")
DATA_DIR = os.environ.get("NETTOPO_DATA_DIR", "/opt/nettopo-data")
PORT = int(os.environ.get("NETTOPO_PORT", "8080"))

USERS_FILE = os.path.join(DATA_DIR, "users.json")
LOGS_FILE = os.path.join(DATA_DIR, "audit_logs.json")
MODELS_FILE = os.path.join(DATA_DIR, "device_models.json")
ICON_PACKS_FILE = os.path.join(DATA_DIR, "custom_icon_packs.json")
ICON_PACKS_DIR = os.path.join(DATA_DIR, "custom-icon-packs")
SECRET_FILE = os.path.join(DATA_DIR, ".secret")

# 管理员初始密码的客户端 SHA-256 摘要（不明文存储密码）
ADMIN_USERNAME = "xiaoyi7w7"
ADMIN_CLIENT_SHA256 = "53d9523ba7b0b54576d82f28ad3639172d36b6c8d2f98826a90004417b74a5c6"
TOKEN_TTL_SEC = 7 * 24 * 3600

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(ICON_PACKS_DIR, exist_ok=True)
_LOCK = threading.Lock()


class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True


def _get_secret() -> bytes:
    if os.path.exists(SECRET_FILE):
        with open(SECRET_FILE, "r", encoding="utf-8") as f:
            s = f.read().strip()
            if s:
                return s.encode("utf-8")
    s = secrets.token_hex(32)
    with open(SECRET_FILE, "w", encoding="utf-8") as f:
        f.write(s)
    return s.encode("utf-8")


_SECRET = _get_secret()


def _hash_with_salt(client_sha256: str, salt: str = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", client_sha256.encode("utf-8"), salt.encode("utf-8"), 12000)
    return f"{salt}${dk.hex()}"


def _verify_hash(client_sha256: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt, expected = stored.split("$", 1)
    actual = _hash_with_salt(client_sha256, salt).split("$", 1)[1]
    return hmac.compare_digest(actual, expected)


def _sign_token(username: str) -> str:
    exp = int(time.time()) + TOKEN_TTL_SEC
    payload = base64.urlsafe_b64encode(
        json.dumps({"u": username, "exp": exp}).encode("utf-8")
    ).decode("ascii")
    sig = hmac.new(_SECRET, payload.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def _verify_token(token: str):
    if not token or "." not in token:
        return None
    payload, sig = token.rsplit(".", 1)
    expected_sig = hmac.new(_SECRET, payload.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None
    try:
        data = json.loads(base64.urlsafe_b64decode(payload.encode("ascii")).decode("utf-8"))
        if data.get("exp", 0) < int(time.time()):
            return None
        return data.get("u")
    except Exception:
        return None


def _load_users() -> dict:
    with _LOCK:
        users = {}
        if os.path.exists(USERS_FILE):
            try:
                with open(USERS_FILE, "r", encoding="utf-8") as f:
                    users = json.load(f)
            except Exception:
                users = {}
        if ADMIN_USERNAME not in users:
            users[ADMIN_USERNAME] = {
                "username": ADMIN_USERNAME,
                "passwordHash": _hash_with_salt(ADMIN_CLIENT_SHA256),
                "role": "admin",
                "canViewOnline": True,
                "canEditOnline": True,
                "createdAt": int(time.time() * 1000),
            }
            with open(USERS_FILE, "w", encoding="utf-8") as f:
                json.dump(users, f, ensure_ascii=False, indent=2)
        return users


def _save_users(users: dict):
    with _LOCK:
        tmp = USERS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(users, f, ensure_ascii=False, indent=2)
        os.replace(tmp, USERS_FILE)


def _public_user(u: dict) -> dict:
    is_admin = u.get("role") == "admin"
    can_edit = bool(u.get("canEditOnline", False) or is_admin)
    can_view = bool(u.get("canViewOnline", False) or can_edit or is_admin)
    return {
        "username": u["username"],
        "role": u.get("role", "user"),
        "canViewOnline": can_view,
        "canEditOnline": can_edit,
        "createdAt": u.get("createdAt", 0),
    }


def _append_log(username: str, action: str, project_id: str, project_name: str, detail: str = ""):
    entry = {
        "id": f"log-{int(time.time() * 1000)}-{secrets.token_hex(3)}",
        "timestamp": int(time.time() * 1000),
        "username": username,
        "action": action,
        "projectId": project_id,
        "projectName": project_name,
        "detail": detail,
    }
    with _LOCK:
        logs = []
        if os.path.exists(LOGS_FILE):
            try:
                with open(LOGS_FILE, "r", encoding="utf-8") as f:
                    logs = json.load(f)
            except Exception:
                logs = []
        logs.insert(0, entry)
        logs = logs[:1000]
        tmp = LOGS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(logs, f, ensure_ascii=False)
        os.replace(tmp, LOGS_FILE)


def _read_logs(project_id: str = None):
    with _LOCK:
        if not os.path.exists(LOGS_FILE):
            return []
        try:
            with open(LOGS_FILE, "r", encoding="utf-8") as f:
                logs = json.load(f)
        except Exception:
            return []
    if project_id:
        return [l for l in logs if l.get("projectId") == project_id]
    return logs


def _safe_id(raw_id: str) -> str:
    return "".join(c for c in raw_id if c.isalnum() or c in ("-", "_"))


def _project_path(proj_id: str) -> str:
    safe = _safe_id(proj_id)
    if not safe:
        raise ValueError("Invalid project id")
    return os.path.join(DATA_DIR, f"{safe}.json")


def _is_project_file(fname: str) -> bool:
    return fname.endswith(".json") and fname not in (
        "users.json",
        "audit_logs.json",
        "device_models.json",
        "custom_icon_packs.json",
    )


_DATA_URL_RE = re.compile(r"^data:([^;,]+);base64,(.+)$", re.DOTALL)
_MIME_TO_EXT = {
    "image/png": ".png",
    "image/svg+xml": ".svg",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
}
_EXT_TO_MIME = {
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


def _load_icon_packs() -> list:
    with _LOCK:
        if not os.path.exists(ICON_PACKS_FILE):
            return []
        try:
            with open(ICON_PACKS_FILE, "r", encoding="utf-8") as f:
                items = json.load(f)
            if not isinstance(items, list):
                return []
            items.sort(key=lambda x: x.get("createdAt", 0), reverse=True)
            return items
        except Exception:
            return []


def _save_icon_packs_unlocked(items: list):
    items.sort(key=lambda x: x.get("createdAt", 0), reverse=True)
    tmp = ICON_PACKS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)
    os.replace(tmp, ICON_PACKS_FILE)


def _create_icon_pack(pack_name: str, raw_icons: list, uploaded_by: str) -> dict:
    clean_name = str(pack_name or "").strip() or "自定义外挂库"
    if not isinstance(raw_icons, list) or len(raw_icons) == 0:
        raise ValueError("图标列表不能为空")
    if len(raw_icons) > 1000:
        raise ValueError("单次最多导入 1000 个图标")

    pack_id = f"pack-{int(time.time() * 1000)}-{secrets.token_hex(3)}"
    pack_dir = os.path.join(ICON_PACKS_DIR, pack_id)
    os.makedirs(pack_dir, exist_ok=True)

    saved_icons = []
    idx = 0
    try:
        for item in raw_icons:
            if not isinstance(item, dict):
                continue
            data_url = str(item.get("dataUrl") or item.get("url") or "").strip()
            m = _DATA_URL_RE.match(data_url)
            if not m:
                continue
            mime = m.group(1).strip().lower()
            ext = _MIME_TO_EXT.get(mime)
            if not ext:
                continue
            raw_bytes = base64.b64decode(m.group(2))
            if not raw_bytes or len(raw_bytes) > 5 * 1024 * 1024:
                continue
            idx += 1
            icon_name = str(item.get("name", "")).strip() or f"图标_{idx}"
            fname = f"{idx:04d}{ext}"
            fpath = os.path.join(pack_dir, fname)
            with open(fpath, "wb") as f:
                f.write(raw_bytes)
            saved_icons.append({
                "id": f"{pack_id}-{idx}",
                "name": icon_name,
                "url": f"/api/icon-packs/files/{pack_id}/{fname}",
            })
        if not saved_icons:
            raise ValueError("未解析出有效的图片文件（支持 PNG/SVG/JPG/WebP）")
    except Exception:
        shutil.rmtree(pack_dir, ignore_errors=True)
        raise

    pack_record = {
        "id": pack_id,
        "name": clean_name,
        "source": "custom",
        "uploadedBy": uploaded_by,
        "createdAt": int(time.time() * 1000),
        "icons": saved_icons,
    }
    with _LOCK:
        items = []
        if os.path.exists(ICON_PACKS_FILE):
            try:
                with open(ICON_PACKS_FILE, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                    if isinstance(loaded, list):
                        items = loaded
            except Exception:
                items = []
        items.insert(0, pack_record)
        _save_icon_packs_unlocked(items)
    return pack_record


def _delete_icon_pack(pack_id: str, requester: dict):
    clean_id = _safe_id(str(pack_id or ""))
    with _LOCK:
        items = []
        if os.path.exists(ICON_PACKS_FILE):
            try:
                with open(ICON_PACKS_FILE, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                    if isinstance(loaded, list):
                        items = loaded
            except Exception:
                items = []
        target = next((p for p in items if p.get("id") == clean_id), None)
        if not target:
            return False, clean_id
        is_admin = requester.get("role") == "admin"
        is_owner = target.get("uploadedBy") == requester.get("username")
        if not (is_admin or is_owner):
            raise PermissionError("仅管理员或该图库的上传者本人可删除此云端外挂库")
        new_items = [p for p in items if p.get("id") != clean_id]
        _save_icon_packs_unlocked(new_items)
    pack_dir = os.path.join(ICON_PACKS_DIR, clean_id)
    if os.path.isdir(pack_dir):
        shutil.rmtree(pack_dir, ignore_errors=True)
    return True, target.get("name", clean_id)


def _load_device_models() -> list:
    with _LOCK:
        if not os.path.exists(MODELS_FILE):
            return []
        try:
            with open(MODELS_FILE, "r", encoding="utf-8") as f:
                items = json.load(f)
            if not isinstance(items, list):
                return []
            items.sort(key=lambda x: x.get("updatedAt", 0), reverse=True)
            return items
        except Exception:
            return []


def _save_device_models_unlocked(items: list):
    items.sort(key=lambda x: x.get("updatedAt", 0), reverse=True)
    tmp = MODELS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)
    os.replace(tmp, MODELS_FILE)


def _upsert_device_model(model_id: str, payload: dict):
    clean_id = _safe_id(str(model_id or "")) or f"gm-{int(time.time() * 1000)}"
    clean_model = str(payload.get("model", "")).strip()
    if not clean_model:
        raise ValueError("设备型号名称不能为空")
    clean_brand = str(payload.get("brand", "") or "").strip()
    clean_category = str(payload.get("category", "") or "generic").strip() or "generic"
    ports = payload.get("ports", [])
    if not isinstance(ports, list):
        ports = []
    now_ms = int(time.time() * 1000)
    record = {
        "id": clean_id,
        "brand": clean_brand,
        "model": clean_model,
        "category": clean_category,
        "ports": ports,
        "updatedAt": now_ms,
    }
    with _LOCK:
        items = []
        if os.path.exists(MODELS_FILE):
            try:
                with open(MODELS_FILE, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                    if isinstance(loaded, list):
                        items = loaded
            except Exception:
                items = []
        # 检查是否与其他不同 ID 的型号重名
        for m in items:
            if m.get("id") != clean_id and str(m.get("model", "")).strip().lower() == clean_model.lower():
                raise KeyError(f"设备型号「{clean_model}」已存在，请更换其他名称")
        existed = any(m.get("id") == clean_id for m in items)
        new_items = [record] + [m for m in items if m.get("id") != clean_id]
        _save_device_models_unlocked(new_items)
    return record, existed


def _batch_merge_device_models(incoming: list) -> list:
    with _LOCK:
        items = []
        if os.path.exists(MODELS_FILE):
            try:
                with open(MODELS_FILE, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                    if isinstance(loaded, list):
                        items = loaded
            except Exception:
                items = []
        by_id = {m.get("id"): m for m in items if m.get("id")}
        by_name = {
            str(m.get("model", "")).strip().lower(): m.get("id")
            for m in items
            if str(m.get("model", "")).strip()
        }
        for raw in incoming:
            if not isinstance(raw, dict):
                continue
            cname = str(raw.get("model", "")).strip()
            if not cname:
                continue
            cid = _safe_id(str(raw.get("id", ""))) or f"gm-{int(time.time() * 1000)}-{secrets.token_hex(2)}"
            existing_id = cid if cid in by_id else by_name.get(cname.lower())
            if existing_id:
                continue  # 云端已有则以云端为准，避免覆盖他人最新编辑
            rec = {
                "id": cid,
                "brand": str(raw.get("brand", "") or "").strip(),
                "model": cname,
                "category": str(raw.get("category", "") or "generic").strip() or "generic",
                "ports": raw.get("ports", []) if isinstance(raw.get("ports"), list) else [],
                "updatedAt": int(raw.get("updatedAt") or int(time.time() * 1000)),
            }
            by_id[cid] = rec
            by_name[cname.lower()] = cid
        merged = list(by_id.values())
        _save_device_models_unlocked(merged)
        return merged


def _delete_device_model(model_id: str):
    clean_id = _safe_id(str(model_id or ""))
    with _LOCK:
        items = []
        if os.path.exists(MODELS_FILE):
            try:
                with open(MODELS_FILE, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                    if isinstance(loaded, list):
                        items = loaded
            except Exception:
                items = []
        target = next((m for m in items if m.get("id") == clean_id), None)
        if not target:
            return False, clean_id
        new_items = [m for m in items if m.get("id") != clean_id]
        _save_device_models_unlocked(new_items)
        return True, target.get("model", clean_id)


def _list_projects():
    items = []
    with _LOCK:
        for fname in os.listdir(DATA_DIR):
            if not _is_project_file(fname):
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
    existed = os.path.exists(fpath)
    with _LOCK:
        tmp = fpath + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(proj, f, ensure_ascii=False)
        os.replace(tmp, fpath)
    return proj, existed


def _delete_project(proj_id: str):
    fpath = _project_path(proj_id)
    name = proj_id
    with _LOCK:
        if os.path.exists(fpath):
            try:
                with open(fpath, "r", encoding="utf-8") as f:
                    name = json.load(f).get("name", proj_id)
            except Exception:
                pass
            os.remove(fpath)
            return True, name
    return False, name


# 确保启动即初始化管理员
_load_users()


class NetTopoHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        path = urlparse(self.path).path if getattr(self, "path", None) else "/"
        # 带内容哈希的 /assets/ 与唯一 ID 图标文件可缓存，HTML 和 API 强制禁止浏览器强缓存
        if not path.startswith("/assets/") and not path.startswith("/api/icon-packs/files/"):
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
        super().end_headers()

    def _send_json(self, code: int, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return None
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _current_user(self):
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
            uname = _verify_token(token)
            if uname:
                users = _load_users()
                return users.get(uname)
        return None

    def _require_online_view(self):
        user = self._current_user()
        if not user:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            return None
        if (
            user.get("role") != "admin"
            and not user.get("canViewOnline", False)
            and not user.get("canEditOnline", False)
        ):
            self._send_json(
                HTTPStatus.FORBIDDEN,
                {"error": "当前账号暂无查看在线项目的权限，请联系管理员 xiaoyi7w7 授权"},
            )
            return None
        return user

    def _require_online_edit(self):
        user = self._current_user()
        if not user:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            return None
        if user.get("role") != "admin" and not user.get("canEditOnline", False):
            self._send_json(
                HTTPStatus.FORBIDDEN,
                {"error": "当前账号暂无修改在线项目的权限，请联系管理员 xiaoyi7w7 授权"},
            )
            return None
        return user

    def do_OPTIONS(self):
        self._send_json(HTTPStatus.OK, {"ok": True})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            return self._send_json(HTTPStatus.OK, {"status": "ok"})

        if parsed.path == "/api/auth/me":
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "未登录或会话已过期"})
            return self._send_json(HTTPStatus.OK, {"user": _public_user(user)})

        if parsed.path == "/api/users":
            user = self._current_user()
            if not user or user.get("role") != "admin":
                return self._send_json(HTTPStatus.FORBIDDEN, {"error": "仅管理员可查看用户列表"})
            users = _load_users()
            lst = [_public_user(u) for u in users.values()]
            lst.sort(key=lambda x: (0 if x["role"] == "admin" else 1, -x["createdAt"]))
            return self._send_json(HTTPStatus.OK, {"users": lst})

        if parsed.path == "/api/logs":
            if not self._require_online_view():
                return
            qs = parse_qs(parsed.query)
            pid = qs.get("projectId", [None])[0]
            return self._send_json(HTTPStatus.OK, {"logs": _read_logs(pid)})

        if parsed.path == "/api/icon-packs":
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            return self._send_json(HTTPStatus.OK, {"packs": _load_icon_packs()})

        if parsed.path.startswith("/api/icon-packs/files/"):
            rel = parsed.path[len("/api/icon-packs/files/"):].strip("/")
            parts = rel.split("/")
            if len(parts) != 2:
                return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            pack_id = _safe_id(parts[0])
            fname = os.path.basename(parts[1])
            _, ext = os.path.splitext(fname.lower())
            mime = _EXT_TO_MIME.get(ext)
            if not pack_id or not mime or fname != parts[1]:
                return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            fpath = os.path.join(ICON_PACKS_DIR, pack_id, fname)
            if not os.path.isfile(fpath):
                return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            with open(fpath, "rb") as f:
                raw = f.read()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(raw)
            return

        if parsed.path == "/api/device-models":
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            return self._send_json(HTTPStatus.OK, {"models": _load_device_models()})

        if parsed.path == "/api/projects":
            if not self._require_online_view():
                return
            return self._send_json(HTTPStatus.OK, {"projects": _list_projects()})

        if parsed.path.startswith("/api/projects/"):
            if not self._require_online_view():
                return
            rest = parsed.path[len("/api/projects/"):].strip("/")
            if rest.endswith("/logs"):
                pid = rest[:-5].strip("/")
                return self._send_json(HTTPStatus.OK, {"logs": _read_logs(pid)})
            try:
                fpath = _project_path(rest)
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

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/auth/register":
            try:
                body = self._read_json_body() or {}
                username = str(body.get("username", "")).strip()
                pw_hash = str(body.get("passwordHash", "")).strip()
                if len(username) < 2 or len(username) > 32:
                    return self._send_json(HTTPStatus.BAD_REQUEST, {"error": "用户名长度需在 2~32 个字符之间"})
                if len(pw_hash) != 64:
                    return self._send_json(HTTPStatus.BAD_REQUEST, {"error": "无效的密码摘要"})
                users = _load_users()
                if username in users:
                    return self._send_json(HTTPStatus.CONFLICT, {"error": "该用户名已被注册"})
                users[username] = {
                    "username": username,
                    "passwordHash": _hash_with_salt(pw_hash),
                    "role": "user",
                    "canViewOnline": False,  # 新注册用户默认无在线项目查看权限
                    "canEditOnline": False,  # 新注册用户默认无在线项目编辑权限
                    "createdAt": int(time.time() * 1000),
                }
                _save_users(users)
                token = _sign_token(username)
                _append_log(username, "注册账号", "", "", "新用户注册（默认无在线项目读写权限）")
                return self._send_json(
                    HTTPStatus.OK, {"token": token, "user": _public_user(users[username])}
                )
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path == "/api/auth/login":
            try:
                body = self._read_json_body() or {}
                username = str(body.get("username", "")).strip()
                pw_hash = str(body.get("passwordHash", "")).strip()
                users = _load_users()
                u = users.get(username)
                if not u or not _verify_hash(pw_hash, u.get("passwordHash", "")):
                    return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "用户名或密码错误"})
                token = _sign_token(username)
                return self._send_json(HTTPStatus.OK, {"token": token, "user": _public_user(u)})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path == "/api/icon-packs":
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            try:
                body = self._read_json_body() or {}
                pack_name = body.get("name", "")
                icons = body.get("icons", [])
                created = _create_icon_pack(pack_name, icons, user["username"])
                _append_log(
                    user["username"],
                    "导入外挂图标库",
                    created["id"],
                    created["name"],
                    f"共 {len(created['icons'])} 个图标（全员云端共享）",
                )
                return self._send_json(HTTPStatus.OK, {"pack": created})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path == "/api/device-models/batch":
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            try:
                body = self._read_json_body() or {}
                incoming = body.get("models", []) if isinstance(body, dict) else []
                merged = _batch_merge_device_models(incoming)
                return self._send_json(HTTPStatus.OK, {"models": merged})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path == "/api/projects/batch":
            user = self._require_online_edit()
            if not user:
                return
            try:
                body = self._read_json_body()
                projects = body.get("projects", []) if isinstance(body, dict) else []
                saved_list = []
                for p in projects:
                    if not isinstance(p, dict):
                        continue
                    saved, _ = _save_project(p)
                    saved_list.append(saved)
                    _append_log(
                        user["username"],
                        "同步上传",
                        saved["id"],
                        saved.get("name", ""),
                        f"同步为在线项目（设备 {len(saved.get('devices', []))} 台）",
                    )
                return self._send_json(HTTPStatus.OK, {"projects": saved_list})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    def do_PUT(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/users/") and parsed.path.endswith("/permission"):
            admin = self._current_user()
            if not admin or admin.get("role") != "admin":
                return self._send_json(HTTPStatus.FORBIDDEN, {"error": "仅管理员可修改用户权限"})
            target_name = parsed.path[len("/api/users/"):-len("/permission")].strip("/")
            body = self._read_json_body() or {}
            users = _load_users()
            if target_name not in users:
                return self._send_json(HTTPStatus.NOT_FOUND, {"error": "用户不存在"})
            if users[target_name].get("role") == "admin":
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": "不可修改管理员权限"})
            cur_edit = bool(users[target_name].get("canEditOnline", False))
            cur_view = bool(users[target_name].get("canViewOnline", False) or cur_edit)
            can_view = bool(body["canViewOnline"]) if "canViewOnline" in body else cur_view
            can_edit = bool(body["canEditOnline"]) if "canEditOnline" in body else cur_edit
            # 权限联动：关闭读权限时自动关闭写权限；开启写权限时自动开启读权限
            if "canViewOnline" in body and not can_view:
                can_edit = False
            elif can_edit:
                can_view = True
            users[target_name]["canViewOnline"] = can_view
            users[target_name]["canEditOnline"] = can_edit
            _save_users(users)
            if can_edit:
                perm_desc = "设置为「可读写在线项目」"
            elif can_view:
                perm_desc = "设置为「仅可查看在线项目」"
            else:
                perm_desc = "收回「在线项目读写权限」"
            _append_log(
                admin["username"],
                "权限变更",
                "",
                target_name,
                perm_desc,
            )
            return self._send_json(HTTPStatus.OK, {"user": _public_user(users[target_name])})

        if parsed.path.startswith("/api/icon-packs/"):
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            pack_id = parsed.path[len("/api/icon-packs/"):].strip("/")
            try:
                ok, pname = _delete_icon_pack(pack_id, user)
                if ok:
                    _append_log(user["username"], "删除外挂图标库", pack_id, pname, "从云服务器删除")
                return self._send_json(HTTPStatus.OK, {"deleted": ok})
            except PermissionError as exc:
                return self._send_json(HTTPStatus.FORBIDDEN, {"error": str(exc)})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path.startswith("/api/device-models/"):
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            model_id = parsed.path[len("/api/device-models/"):].strip("/")
            try:
                body = self._read_json_body()
                if not isinstance(body, dict):
                    return self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON"})
                saved, existed = _upsert_device_model(model_id, body)
                _append_log(
                    user["username"],
                    "修改设备型号" if existed else "新增设备型号",
                    saved["id"],
                    saved["model"],
                    f"类型：{saved['category']} · 接口 {len(saved.get('ports', []))} 个",
                )
                return self._send_json(HTTPStatus.OK, {"model": saved})
            except KeyError as exc:
                return self._send_json(HTTPStatus.CONFLICT, {"error": exc.args[0]})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path.startswith("/api/projects/"):
            user = self._require_online_edit()
            if not user:
                return
            proj_id = parsed.path[len("/api/projects/"):].strip("/")
            try:
                body = self._read_json_body()
                if not isinstance(body, dict):
                    return self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON"})
                body["id"] = proj_id
                action_detail = str(body.pop("_auditDetail", "")).strip()
                saved, existed = _save_project(body)
                dev_cnt = len(saved.get("devices", []))
                lnk_cnt = sum(len(e.get("links", [])) for e in saved.get("edges", []))
                detail = action_detail or f"设备 {dev_cnt} 台 · 物理线 {lnk_cnt} 条"
                _append_log(
                    user["username"],
                    "修改在线项目" if existed else "创建在线项目",
                    saved["id"],
                    saved.get("name", ""),
                    detail,
                )
                return self._send_json(HTTPStatus.OK, {"project": saved})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/icon-packs/"):
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            pack_id = parsed.path[len("/api/icon-packs/"):].strip("/")
            try:
                ok, pname = _delete_icon_pack(pack_id, user)
                if ok:
                    _append_log(user["username"], "删除外挂图标库", pack_id, pname, "从云服务器删除")
                return self._send_json(HTTPStatus.OK, {"deleted": ok})
            except PermissionError as exc:
                return self._send_json(HTTPStatus.FORBIDDEN, {"error": str(exc)})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path.startswith("/api/device-models/"):
            user = self._current_user()
            if not user:
                return self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "请先登录账号"})
            model_id = parsed.path[len("/api/device-models/"):].strip("/")
            try:
                ok, mname = _delete_device_model(model_id)
                if ok:
                    _append_log(user["username"], "删除设备型号", model_id, mname, "从云端型号库删除")
                return self._send_json(HTTPStatus.OK, {"deleted": ok})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        if parsed.path.startswith("/api/projects/"):
            user = self._require_online_edit()
            if not user:
                return
            proj_id = parsed.path[len("/api/projects/"):].strip("/")
            try:
                ok, pname = _delete_project(proj_id)
                if ok:
                    _append_log(user["username"], "删除在线项目", proj_id, pname, "从云服务器删除")
                return self._send_json(HTTPStatus.OK, {"deleted": ok})
            except Exception as exc:
                return self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        return self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})


if __name__ == "__main__":
    os.chdir(STATIC_DIR)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), NetTopoHandler)
    print(f"NetTopo Studio server listening on 0.0.0.0:{PORT}")
    server.serve_forever()
