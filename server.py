from __future__ import annotations

import json
import secrets
import urllib.parse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from pathlib import PurePosixPath

from backend.runtime import load_env
from backend.store import Store

ROOT = Path(__file__).resolve().parent
ENV = load_env(ROOT)
STORE = Store(ROOT)
HOST = ENV.get("HOST", "127.0.0.1")
PORT = int(ENV.get("PORT", "8000"))
ADMIN_PASSCODE = ENV.get("ADMIN_PASSCODE", "diamondadmin")


class DiamondHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def _is_public_asset(self, path: str) -> bool:
        normalized = path or "/"
        parts = PurePosixPath(normalized).parts

        if ".." in parts:
            return False

        return (
            normalized in {"/", "/index.html", "/admin.html", "/style.css", "/site.js", "/admin.js"}
            or normalized.startswith("/Image/")
        )

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_common_headers("application/json; charset=utf-8")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)

        if not parsed.path.startswith("/api/"):
            if not self._is_public_asset(parsed.path):
                return self.send_error(HTTPStatus.NOT_FOUND)

            return super().do_GET()

        try:
            if parsed.path == "/api/health":
                return self._send_json({"ok": True})

            if parsed.path == "/api/store":
                return self._send_json({"config": STORE.get_config()})

            if parsed.path == "/api/admin/session":
                self._require_admin()
                return self._send_json({"ok": True})

            if parsed.path == "/api/admin/orders":
                self._require_admin()
                search = urllib.parse.parse_qs(parsed.query).get("search", [""])[0]
                return self._send_json({"orders": STORE.list_orders(search)})

            if parsed.path.startswith("/api/admin/orders/") and parsed.path.endswith("/receipt"):
                self._require_admin()
                order_id = parsed.path.removeprefix("/api/admin/orders/").removesuffix("/receipt").strip("/")
                return self._send_receipt(order_id)

            if parsed.path.startswith("/api/orders/"):
                order_id = parsed.path.removeprefix("/api/orders/").strip("/")
                order = STORE.get_order(order_id)

                if not order:
                    return self._send_json({"error": "Order not found."}, HTTPStatus.NOT_FOUND)

                return self._send_json({"order": {
                    "id": order["id"],
                    "status": order["status"],
                    "adminReply": order["adminReply"],
                    "createdAt": order["createdAt"],
                    "updatedAt": order["updatedAt"],
                    "packageName": order["packageName"],
                    "packagePrice": order["packagePrice"],
                    "paymentMethod": order["paymentMethod"],
                    "playerId": order["playerId"],
                    "serverId": order["serverId"],
                    "nickname": order["nickname"],
                    "receiptFileName": order["receiptFileName"],
                    "receiptNote": order["receiptNote"],
                }})

            return self._send_json({"error": "Route not found."}, HTTPStatus.NOT_FOUND)
        except PermissionError:
            return self._send_json({"error": "Admin login required."}, HTTPStatus.UNAUTHORIZED)
        except ValueError as error:
            return self._send_json({"error": str(error)}, HTTPStatus.BAD_REQUEST)
        except Exception:
            return self._send_json({"error": "Unexpected server error."}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)

        try:
            if parsed.path == "/api/orders":
                payload = self._read_json_body()
                order = STORE.create_order(payload)
                return self._send_json({"order": order}, HTTPStatus.CREATED)

            if parsed.path == "/api/admin/login":
                payload = self._read_json_body()
                passcode = str(payload.get("passcode") or "").strip()

                if not passcode or not secrets.compare_digest(passcode, ADMIN_PASSCODE):
                    return self._send_json({"error": "Wrong admin passcode."}, HTTPStatus.UNAUTHORIZED)

                token = STORE.create_admin_session()
                return self._send_json({"token": token})

            if parsed.path == "/api/admin/logout":
                token = self.headers.get("X-Admin-Token", "").strip()
                STORE.delete_session(token)
                return self._send_json({"ok": True})

            if parsed.path == "/api/admin/store/reset":
                self._require_admin()
                config = STORE.reset_config()
                return self._send_json({"config": config})

            return self._send_json({"error": "Route not found."}, HTTPStatus.NOT_FOUND)
        except PermissionError:
            return self._send_json({"error": "Admin login required."}, HTTPStatus.UNAUTHORIZED)
        except ValueError as error:
            return self._send_json({"error": str(error)}, HTTPStatus.BAD_REQUEST)
        except Exception:
            return self._send_json({"error": "Unexpected server error."}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlparse(self.path)

        try:
            if parsed.path == "/api/admin/store":
                self._require_admin()
                payload = self._read_json_body()
                config = STORE.save_config(payload.get("config"))
                return self._send_json({"config": config})

            return self._send_json({"error": "Route not found."}, HTTPStatus.NOT_FOUND)
        except PermissionError:
            return self._send_json({"error": "Admin login required."}, HTTPStatus.UNAUTHORIZED)
        except ValueError as error:
            return self._send_json({"error": str(error)}, HTTPStatus.BAD_REQUEST)
        except Exception:
            return self._send_json({"error": "Unexpected server error."}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PATCH(self) -> None:
        parsed = urllib.parse.urlparse(self.path)

        try:
            if parsed.path.startswith("/api/admin/orders/"):
                self._require_admin()
                order_id = parsed.path.removeprefix("/api/admin/orders/").strip("/")
                payload = self._read_json_body()
                order = STORE.update_order(
                    order_id,
                    status=payload.get("status"),
                    admin_reply=payload.get("adminReply"),
                )

                if not order:
                    return self._send_json({"error": "Order not found."}, HTTPStatus.NOT_FOUND)

                return self._send_json({"order": order})

            return self._send_json({"error": "Route not found."}, HTTPStatus.NOT_FOUND)
        except PermissionError:
            return self._send_json({"error": "Admin login required."}, HTTPStatus.UNAUTHORIZED)
        except ValueError as error:
            return self._send_json({"error": str(error)}, HTTPStatus.BAD_REQUEST)
        except Exception:
            return self._send_json({"error": "Unexpected server error."}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def _require_admin(self) -> None:
        token = self.headers.get("X-Admin-Token", "").strip()

        if not STORE.session_exists(token):
            raise PermissionError("Admin login required.")

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"

        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except json.JSONDecodeError as error:
            raise ValueError("Request body must be valid JSON.") from error

        if not isinstance(payload, dict):
            raise ValueError("Request body must be a JSON object.")

        return payload

    def _send_common_headers(self, content_type: str) -> None:
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, OPTIONS")

    def _send_json(self, payload: dict, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_common_headers("application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_receipt(self, order_id: str) -> None:
        record = STORE.get_receipt_record(order_id)

        if not record:
            return self._send_json({"error": "Receipt not found."}, HTTPStatus.NOT_FOUND)

        content = record["path"].read_bytes()
        self.send_response(HTTPStatus.OK)
        self._send_common_headers(record["mimeType"])
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Content-Disposition", f'inline; filename="{record["fileName"]}"')
        self.end_headers()
        self.wfile.write(content)


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), DiamondHandler)
    print(f"Diamond Shop server running at http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
