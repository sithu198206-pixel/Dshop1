from __future__ import annotations

import base64
import json
import mimetypes
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

STATUS_OPTIONS = (
    "Pending",
    "Processing",
    "Filled",
    "Need Receipt",
    "Rejected",
)

DEFAULT_CONFIG = {
    "brandName": "Diamond Shop",
    "brandSubtitle": "Simple MLBB top up",
    "heroTag": "Website order flow",
    "heroTitle": "Clear MLBB top up with easy order tracking.",
    "heroDescription": "Customers can place orders and track them by order ID in a clean customer-only view. Admin updates stay on the private admin page.",
    "noticeText": "Prices may change at any time.",
    "noticeSubtext": "Orders sync through the live website server, and admin updates are handled on the private admin page only.",
    "paymentPhone": "09452459546",
    "paymentName": "SithuMaung",
    "featured": {
        "label": "Popular",
        "name": "Weekly Pass",
        "description": "Best quick-pick option for regular top up orders.",
        "price": "6,650 ks",
    },
    "packages": {
        "quick": [
            {"label": "11 Diamonds", "name": "11 Diamonds", "price": "1,100 ks"},
            {"label": "22 Diamonds", "name": "22 Diamonds", "price": "2,200 ks"},
            {"label": "56 Diamonds", "name": "56 Diamonds", "price": "4,800 ks"},
            {"label": "112 Diamonds", "name": "112 Diamonds", "price": "8,900 ks"},
        ],
        "main": [
            {"label": "86 Diamonds", "name": "86 Diamonds", "price": "6,400 ks"},
            {"label": "172 Diamonds", "name": "172 Diamonds", "price": "11,500 ks"},
            {"label": "257 Diamonds", "name": "257 Diamonds", "price": "16,700 ks", "note": "Recharge incomplete"},
            {"label": "343 Diamonds", "name": "343 Diamonds", "price": "21,700 ks"},
            {"label": "429 Diamonds", "name": "429 Diamonds", "price": "26,700 ks"},
            {"label": "514 Diamonds", "name": "514 Diamonds", "price": "31,700 ks", "note": "Recharge incomplete"},
            {"label": "600 Diamonds", "name": "600 Diamonds", "price": "36,900 ks"},
            {"label": "706 Diamonds", "name": "706 Diamonds", "price": "42,300 ks"},
            {"label": "963 Diamonds", "name": "963 Diamonds", "price": "58,000 ks"},
            {"label": "1049 Diamonds", "name": "1049 Diamonds", "price": "63,000 ks", "note": "Recharge incomplete"},
            {"label": "1135 Diamonds", "name": "1135 Diamonds", "price": "68,000 ks"},
            {"label": "1412 Diamonds", "name": "1412 Diamonds", "price": "84,500 ks"},
            {"label": "2195 Diamonds", "name": "2195 Diamonds", "price": "126,900 ks"},
            {"label": "3688 Diamonds", "name": "3688 Diamonds", "price": "209,500 ks"},
            {"label": "5532 Diamonds", "name": "5532 Diamonds", "price": "324,000 ks"},
            {"label": "9288 Diamonds", "name": "9288 Diamonds", "price": "547,000 ks"},
        ],
        "bonus": [
            {"label": "50 + 50", "name": "50 + 50 Double Diamonds", "price": "4,250 ks"},
            {"label": "150 + 150", "name": "150 + 150 Double Diamonds", "price": "11,900 ks"},
            {"label": "250 + 250", "name": "250 + 250 Double Diamonds", "price": "17,900 ks"},
            {"label": "500 + 500", "name": "500 + 500 Double Diamonds", "price": "34,900 ks"},
        ],
        "bonusFootnote": "Double diamond bonus is only available for the first recharge.",
    },
    "paymentMethods": [
        {"name": "Kpay", "image": "Image/k.png", "description": "Transfer with KBZPay."},
        {"name": "Wave Pay", "image": "Image/wave.png", "description": "Transfer with Wave Pay."},
        {"name": "Aya Pay", "image": "Image/aya.png", "description": "Transfer with AYA Pay."},
    ],
}

TEXT_FIELDS = (
    "brandName",
    "brandSubtitle",
    "heroTag",
    "heroTitle",
    "heroDescription",
    "noticeText",
    "noticeSubtext",
    "paymentPhone",
    "paymentName",
)


def deep_clone(value):
    return json.loads(json.dumps(value))


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def normalize_status(status: str | None) -> str:
    if status in {"Completed", "Confirmed"}:
        return "Filled"

    if status == "Cancelled":
        return "Rejected"

    return status if status in STATUS_OPTIONS else "Pending"


def normalize_text(value: object, fallback: str) -> str:
    if isinstance(value, str) and value.strip():
        return value.strip()

    return fallback


def normalize_named_items(raw_items: object, fallback_items: list[dict]) -> list[dict]:
    if not isinstance(raw_items, list):
        return deep_clone(fallback_items)

    cleaned: list[dict] = []

    for item in raw_items:
        if not isinstance(item, dict):
            continue

        name = normalize_text(item.get("name"), "")
        label = normalize_text(item.get("label"), name)
        price = normalize_text(item.get("price"), "")

        if not name or not label or not price:
            continue

        next_item = {
            "label": label,
            "name": name,
            "price": price,
        }

        note = normalize_text(item.get("note"), "")

        if note:
            next_item["note"] = note

        cleaned.append(next_item)

    return cleaned or deep_clone(fallback_items)


def normalize_payment_methods(raw_items: object, fallback_items: list[dict]) -> list[dict]:
    if not isinstance(raw_items, list):
        return deep_clone(fallback_items)

    cleaned: list[dict] = []

    for item in raw_items:
        if not isinstance(item, dict):
            continue

        name = normalize_text(item.get("name"), "")
        image = normalize_text(item.get("image"), "")
        description = normalize_text(item.get("description"), "")

        if not name or not image or not description:
            continue

        cleaned.append({
            "name": name,
            "image": image,
            "description": description,
        })

    return cleaned or deep_clone(fallback_items)


def normalize_config(raw_config: object) -> dict:
    config = deep_clone(DEFAULT_CONFIG)
    source = raw_config if isinstance(raw_config, dict) else {}

    for field in TEXT_FIELDS:
        config[field] = normalize_text(source.get(field), config[field])

    featured = source.get("featured")

    if isinstance(featured, dict):
        for field in ("label", "name", "description", "price"):
            config["featured"][field] = normalize_text(featured.get(field), config["featured"][field])

    packages = source.get("packages")

    if isinstance(packages, dict):
        config["packages"]["quick"] = normalize_named_items(packages.get("quick"), config["packages"]["quick"])
        config["packages"]["main"] = normalize_named_items(packages.get("main"), config["packages"]["main"])
        config["packages"]["bonus"] = normalize_named_items(packages.get("bonus"), config["packages"]["bonus"])
        config["packages"]["bonusFootnote"] = normalize_text(
            packages.get("bonusFootnote"),
            config["packages"]["bonusFootnote"],
        )

    config["paymentMethods"] = normalize_payment_methods(source.get("paymentMethods"), config["paymentMethods"])
    return config


def public_order(order: dict | None) -> dict | None:
    if not order:
        return None

    return {
        "id": order["id"],
        "status": normalize_status(order["status"]),
        "adminReply": order["adminReply"] or "Waiting for admin review.",
        "createdAt": order["createdAt"],
        "updatedAt": order["updatedAt"],
        "packageName": order["packageName"],
        "packagePrice": order["packagePrice"],
        "paymentMethod": order["paymentMethod"],
        "playerId": order["playerId"],
        "serverId": order["serverId"],
        "nickname": order["nickname"],
        "receiptFileName": order["receiptFileName"],
        "receiptNote": order["receiptNote"] or "",
    }


class Store:
    def __init__(self, root: Path):
        self.root = root
        self.data_dir = root / "data"
        self.receipts_dir = self.data_dir / "receipts"
        self.db_path = self.data_dir / "diamond_shop.sqlite3"
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.receipts_dir.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path)
        connection.row_factory = sqlite3.Row
        return connection

    def _initialize(self) -> None:
        with self._connect() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS orders (
                    id TEXT PRIMARY KEY,
                    status TEXT NOT NULL,
                    admin_reply TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    package_name TEXT NOT NULL,
                    package_price TEXT NOT NULL,
                    payment_method TEXT NOT NULL,
                    player_id TEXT NOT NULL,
                    server_id TEXT NOT NULL,
                    nickname TEXT NOT NULL,
                    receipt_file_name TEXT NOT NULL,
                    receipt_note TEXT NOT NULL,
                    receipt_path TEXT NOT NULL,
                    receipt_mime_type TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS admin_sessions (
                    token TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL
                );
                """
            )

    def get_config(self) -> dict:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT value FROM settings WHERE key = ?",
                ("site_config",),
            ).fetchone()

        if not row:
            return deep_clone(DEFAULT_CONFIG)

        try:
            raw_value = json.loads(row["value"])
        except json.JSONDecodeError:
            return deep_clone(DEFAULT_CONFIG)

        return normalize_config(raw_value)

    def save_config(self, raw_config: object) -> dict:
        config = normalize_config(raw_config)

        with self._connect() as connection:
            connection.execute(
                """
                INSERT INTO settings (key, value)
                VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                ("site_config", json.dumps(config, ensure_ascii=False)),
            )

        return config

    def reset_config(self) -> dict:
        with self._connect() as connection:
            connection.execute("DELETE FROM settings WHERE key = ?", ("site_config",))

        return deep_clone(DEFAULT_CONFIG)

    def create_admin_session(self) -> str:
        token = secrets.token_urlsafe(32)

        with self._connect() as connection:
            connection.execute(
                "INSERT INTO admin_sessions (token, created_at) VALUES (?, ?)",
                (token, utc_now_iso()),
            )

        return token

    def session_exists(self, token: str) -> bool:
        if not token:
            return False

        with self._connect() as connection:
            row = connection.execute(
                "SELECT token FROM admin_sessions WHERE token = ?",
                (token,),
            ).fetchone()

        return row is not None

    def delete_session(self, token: str) -> None:
        if not token:
            return

        with self._connect() as connection:
            connection.execute("DELETE FROM admin_sessions WHERE token = ?", (token,))

    def _row_to_order(self, row: sqlite3.Row | None) -> dict | None:
        if row is None:
            return None

        return {
            "id": row["id"],
            "status": normalize_status(row["status"]),
            "adminReply": row["admin_reply"] or "Waiting for admin review.",
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "packageName": row["package_name"],
            "packagePrice": row["package_price"],
            "paymentMethod": row["payment_method"],
            "playerId": row["player_id"],
            "serverId": row["server_id"],
            "nickname": row["nickname"],
            "receiptFileName": row["receipt_file_name"],
            "receiptNote": row["receipt_note"] or "",
            "receiptPath": row["receipt_path"],
            "receiptMimeType": row["receipt_mime_type"],
        }

    def _sanitize_base_name(self, file_name: str) -> str:
        allowed = []

        for character in Path(file_name).stem:
            if character.isalnum() or character in {"-", "_"}:
                allowed.append(character)
            else:
                allowed.append("-")

        cleaned = "".join(allowed).strip("-_")
        return cleaned[:40] or "receipt"

    def _guess_receipt_extension(self, mime_type: str, file_name: str) -> str:
        suffix = Path(file_name).suffix.lower()

        if suffix in {".png", ".jpg", ".jpeg", ".pdf", ".webp"}:
            return suffix

        guessed = mimetypes.guess_extension(mime_type or "")

        if guessed == ".jpe":
            return ".jpg"

        return guessed or ".bin"

    def _decode_receipt(self, raw_data_url: str) -> tuple[str, bytes]:
        if not isinstance(raw_data_url, str) or not raw_data_url.startswith("data:") or "," not in raw_data_url:
            raise ValueError("Receipt data is invalid.")

        header, encoded = raw_data_url.split(",", 1)

        if ";base64" not in header:
            raise ValueError("Receipt upload must be base64 encoded.")

        mime_type = header[5:].split(";")[0] or "application/octet-stream"

        try:
            content = base64.b64decode(encoded, validate=True)
        except ValueError as error:
            raise ValueError("Receipt data could not be decoded.") from error

        return mime_type, content

    def _next_order_id(self, connection: sqlite3.Connection) -> str:
        date_part = datetime.now().strftime("%Y%m%d")

        while True:
            candidate = f"DS-{date_part}-{secrets.token_hex(2).upper()}"
            row = connection.execute("SELECT id FROM orders WHERE id = ?", (candidate,)).fetchone()

            if row is None:
                return candidate

    def _write_receipt(self, order_id: str, file_name: str, declared_mime_type: str, data_url: str) -> tuple[str, str, str]:
        detected_mime_type, content = self._decode_receipt(data_url)
        mime_type = declared_mime_type or detected_mime_type or "application/octet-stream"
        safe_file_name = Path(file_name).name or "receipt"
        extension = self._guess_receipt_extension(mime_type, safe_file_name)
        base_name = self._sanitize_base_name(safe_file_name)
        relative_path = Path("data") / "receipts" / f"{order_id}-{base_name}{extension}"
        absolute_path = self.root / relative_path
        absolute_path.write_bytes(content)
        return relative_path.as_posix(), mime_type, safe_file_name

    def create_order(self, payload: dict) -> dict:
        required_fields = {
            "playerId": "Player ID is required.",
            "serverId": "Server ID is required.",
            "nickname": "Nickname is required.",
            "packageName": "Package name is required.",
            "packagePrice": "Package price is required.",
            "paymentMethod": "Payment method is required.",
            "receiptFileName": "Receipt file name is required.",
            "receiptDataUrl": "Receipt upload is required.",
        }

        for key, message in required_fields.items():
            value = payload.get(key)

            if not isinstance(value, str) or not value.strip():
                raise ValueError(message)

        with self._connect() as connection:
            order_id = self._next_order_id(connection)
            now = utc_now_iso()
            receipt_path, receipt_mime_type, receipt_file_name = self._write_receipt(
                order_id,
                payload["receiptFileName"].strip(),
                str(payload.get("receiptMimeType") or "").strip(),
                payload["receiptDataUrl"].strip(),
            )

            connection.execute(
                """
                INSERT INTO orders (
                    id,
                    status,
                    admin_reply,
                    created_at,
                    updated_at,
                    package_name,
                    package_price,
                    payment_method,
                    player_id,
                    server_id,
                    nickname,
                    receipt_file_name,
                    receipt_note,
                    receipt_path,
                    receipt_mime_type
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    order_id,
                    "Pending",
                    "Waiting for admin review.",
                    now,
                    now,
                    payload["packageName"].strip(),
                    payload["packagePrice"].strip(),
                    payload["paymentMethod"].strip(),
                    payload["playerId"].strip(),
                    payload["serverId"].strip(),
                    payload["nickname"].strip(),
                    receipt_file_name,
                    str(payload.get("receiptNote") or "").strip(),
                    receipt_path,
                    receipt_mime_type,
                ),
            )

            row = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()

        return public_order(self._row_to_order(row))

    def get_order(self, order_id: str) -> dict | None:
        with self._connect() as connection:
            row = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()

        return self._row_to_order(row)

    def list_orders(self, search: str = "") -> list[dict]:
        query = """
            SELECT *
            FROM orders
        """
        parameters: list[str] = []
        search_value = search.strip().lower()

        if search_value:
            like_value = f"%{search_value}%"
            query += """
                WHERE
                    LOWER(id) LIKE ?
                    OR LOWER(player_id) LIKE ?
                    OR LOWER(server_id) LIKE ?
                    OR LOWER(nickname) LIKE ?
                    OR LOWER(package_name) LIKE ?
                    OR LOWER(payment_method) LIKE ?
            """
            parameters.extend([like_value] * 6)

        query += " ORDER BY datetime(created_at) DESC, id DESC"

        with self._connect() as connection:
            rows = connection.execute(query, parameters).fetchall()

        return [public_order(self._row_to_order(row)) for row in rows]

    def update_order(self, order_id: str, status: str | None = None, admin_reply: str | None = None) -> dict | None:
        existing = self.get_order(order_id)

        if not existing:
            return None

        next_status = normalize_status(status or existing["status"])
        next_reply = admin_reply.strip() if isinstance(admin_reply, str) and admin_reply.strip() else existing["adminReply"]
        next_updated_at = utc_now_iso()

        with self._connect() as connection:
            connection.execute(
                """
                UPDATE orders
                SET status = ?, admin_reply = ?, updated_at = ?
                WHERE id = ?
                """,
                (next_status, next_reply, next_updated_at, order_id),
            )

        return public_order(self.get_order(order_id))

    def get_receipt_record(self, order_id: str) -> dict | None:
        order = self.get_order(order_id)

        if not order:
            return None

        if not order["receiptPath"]:
            return None

        path = self.root / order["receiptPath"]

        if not path.exists() or not path.is_file():
            return None

        return {
            "fileName": order["receiptFileName"],
            "mimeType": order["receiptMimeType"] or "application/octet-stream",
            "path": path,
        }
