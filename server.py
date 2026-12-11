#!/usr/bin/env python3
"""Persistent Koi Pond HTTP + SSE + SQLite backend."""

from __future__ import annotations

import datetime as dt
import json
import mimetypes
import os
import queue
import signal
import sqlite3
import sys
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DEFAULT_DB_PATH = BASE_DIR / "koi_pond.db"
# Reuse the slideshow's gentle-piano stash in place (one canonical home,
# no 94 MB copy). Override with KOI_POND_MUSIC_DIR if it ever moves.
MUSIC_DIR = Path(
    os.environ.get(
        "KOI_POND_MUSIC_DIR",
        str(BASE_DIR.parent / "slideshow-party" / "music"),
    )
)
MUSIC_EXTENSIONS = {".mp3", ".m4a", ".ogg", ".wav"}

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("image/svg+xml", ".svg")


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


class PondStore:
    """Thread-safe SQLite store for shared feed events and pond statistics."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = str(db_path)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False, timeout=15.0)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL;")
            self._conn.execute("PRAGMA synchronous=NORMAL;")
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS feed_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    created_epoch REAL NOT NULL,
                    norm_x REAL NOT NULL,
                    norm_y REAL NOT NULL,
                    pellet_count INTEGER NOT NULL,
                    eaten_count INTEGER NOT NULL DEFAULT 0,
                    client_id TEXT NOT NULL DEFAULT '',
                    device_label TEXT NOT NULL DEFAULT 'Unknown',
                    view_mode TEXT NOT NULL DEFAULT 'top'
                );

                CREATE INDEX IF NOT EXISTS idx_feed_events_epoch
                    ON feed_events(created_epoch DESC);

                CREATE TABLE IF NOT EXISTS kv_stats (
                    key TEXT PRIMARY KEY,
                    value INTEGER NOT NULL DEFAULT 0
                );

                INSERT OR IGNORE INTO kv_stats(key, value) VALUES ('total_startles', 0);
                """
            )
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def record_feed(
        self,
        norm_x: float,
        norm_y: float,
        pellet_count: int = 5,
        client_id: str = "",
        device_label: str = "Unknown",
        view_mode: str = "top",
    ) -> dict[str, Any]:
        nx = round(clamp(float(norm_x), 0.04, 0.96), 4)
        ny = round(clamp(float(norm_y), 0.04, 0.96), 4)
        pellets = int(clamp(int(pellet_count), 1, 20))
        safe_client = str(client_id)[:64]
        safe_device = (str(device_label).strip() or "Unknown")[:32]
        safe_view = str(view_mode).lower()
        if safe_view not in ("top", "side", "3d"):
            safe_view = "top"

        now = dt.datetime.now(dt.timezone.utc)
        created_at = now.isoformat().replace("+00:00", "Z")
        created_epoch = now.timestamp()

        with self._lock:
            cur = self._conn.execute(
                """
                INSERT INTO feed_events (
                    created_at, created_epoch, norm_x, norm_y,
                    pellet_count, eaten_count, client_id, device_label, view_mode
                )
                VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
                """,
                (
                    created_at,
                    created_epoch,
                    nx,
                    ny,
                    pellets,
                    safe_client,
                    safe_device,
                    safe_view,
                ),
            )
            self._conn.commit()
            event_id = int(cur.lastrowid)

        return {
            "id": event_id,
            "created_at": created_at,
            "created_epoch": created_epoch,
            "norm_x": nx,
            "norm_y": ny,
            "pellet_count": pellets,
            "eaten_count": 0,
            "client_id": safe_client,
            "device_label": safe_device,
            "view_mode": safe_view,
        }

    def record_eat(self, feed_event_id: int | None, count: int = 1) -> bool:
        if not feed_event_id or int(feed_event_id) <= 0:
            return False
        inc = int(clamp(int(count), 1, 20))
        with self._lock:
            cur = self._conn.execute(
                """
                UPDATE feed_events
                SET eaten_count = MIN(pellet_count, eaten_count + ?)
                WHERE id = ? AND eaten_count < pellet_count
                """,
                (inc, int(feed_event_id)),
            )
            self._conn.commit()
            return cur.rowcount > 0

    def record_startle(self) -> int:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO kv_stats(key, value) VALUES ('total_startles', 1)
                ON CONFLICT(key) DO UPDATE SET value = value + 1
                """
            )
            self._conn.commit()
            row = self._conn.execute(
                "SELECT value FROM kv_stats WHERE key = 'total_startles'"
            ).fetchone()
            return int(row["value"]) if row else 0

    def clear_stats(self) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM feed_events")
            self._conn.execute(
                "UPDATE kv_stats SET value = 0 WHERE key = 'total_startles'"
            )
            self._conn.commit()

    def get_stats(self, tz_offset_min: int = 0, limit: int = 50) -> dict[str, Any]:
        safe_offset = int(clamp(int(tz_offset_min), -840, 840))
        safe_limit = int(clamp(int(limit), 1, 200))

        now_utc = dt.datetime.now(dt.timezone.utc)
        local_offset = dt.timedelta(minutes=-safe_offset)
        now_local = now_utc + local_offset
        local_midnight = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
        today_start_epoch = (local_midnight - local_offset).timestamp()

        with self._lock:
            totals = self._conn.execute(
                """
                SELECT
                    COUNT(*) AS total_feedings,
                    COALESCE(SUM(pellet_count), 0) AS total_baits,
                    COALESCE(SUM(eaten_count), 0) AS total_eaten
                FROM feed_events
                """
            ).fetchone()

            today = self._conn.execute(
                """
                SELECT
                    COUNT(*) AS today_feedings,
                    COALESCE(SUM(pellet_count), 0) AS today_baits,
                    COALESCE(SUM(eaten_count), 0) AS today_eaten
                FROM feed_events
                WHERE created_epoch >= ?
                """,
                (today_start_epoch,),
            ).fetchone()

            startle_row = self._conn.execute(
                "SELECT value FROM kv_stats WHERE key = 'total_startles'"
            ).fetchone()

            recent_rows = self._conn.execute(
                """
                SELECT
                    id, created_at, created_epoch, norm_x, norm_y,
                    pellet_count, eaten_count, device_label, view_mode
                FROM feed_events
                ORDER BY id DESC
                LIMIT ?
                """,
                (safe_limit,),
            ).fetchall()

        return {
            "total_feedings": int(totals["total_feedings"]),
            "total_baits": int(totals["total_baits"]),
            "total_eaten": int(totals["total_eaten"]),
            "today_feedings": int(today["today_feedings"]),
            "today_baits": int(today["today_baits"]),
            "today_eaten": int(today["today_eaten"]),
            "total_startles": int(startle_row["value"]) if startle_row else 0,
            "recent": [dict(r) for r in recent_rows],
        }


class EventBroker:
    """In-memory pub/sub broker for Server-Sent Events."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._clients: set[queue.Queue[str]] = set()

    def subscribe(self) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=64)
        with self._lock:
            self._clients.add(q)
        return q

    def unsubscribe(self, q: queue.Queue[str]) -> None:
        with self._lock:
            self._clients.discard(q)

    def client_count(self) -> int:
        with self._lock:
            return len(self._clients)

    def publish(self, event_name: str, payload: dict[str, Any]) -> None:
        msg = f"event: {event_name}\ndata: {json.dumps(payload, separators=(',', ':'))}\n\n"
        with self._lock:
            clients = list(self._clients)
        for q in clients:
            try:
                q.put_nowait(msg)
            except queue.Full:
                try:
                    q.get_nowait()
                    q.put_nowait(msg)
                except (queue.Empty, queue.Full):
                    pass


class KoiPondServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        store: PondStore,
        broker: EventBroker,
        static_dir: Path = STATIC_DIR,
        music_dir: Path = MUSIC_DIR,
    ) -> None:
        self.store = store
        self.broker = broker
        self.static_dir = static_dir.resolve()
        self.music_dir = music_dir
        super().__init__(server_address, KoiPondHandler)


class KoiPondHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: KoiPondServer

    def log_message(self, format: str, *args: Any) -> None:
        ts = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        sys.stdout.write(f"[{ts}] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()

    def _send_json(self, status: int, data: Any) -> None:
        body = json.dumps(data, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 65536:
            return {}
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}

    def _serve_static(self, rel_path: str, head_only: bool = False) -> None:
        clean = unquote(rel_path).lstrip("/")
        if not clean:
            clean = "index.html"
        target = (self.server.static_dir / clean).resolve()
        try:
            target.relative_to(self.server.static_dir)
        except ValueError:
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
            return

        if not target.is_file():
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})
            return

        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype = f"{ctype}; charset=utf-8"

        data = target.read_bytes()
        cache_header = (
            "public, max-age=86400"
            if "/vendor/" in f"/{clean}"
            else "no-cache"
        )
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache_header)
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def _music_tracks(self) -> list[str]:
        if not self.server.music_dir.is_dir():
            return []
        return sorted(
            f.name
            for f in self.server.music_dir.iterdir()
            if f.is_file() and f.suffix.lower() in MUSIC_EXTENSIONS
        )

    def _serve_music(self, rel_path: str, head_only: bool = False) -> None:
        # Basename only: the stash is flat, and this keeps traversal out.
        name = Path(unquote(rel_path)).name
        if Path(name).suffix.lower() not in MUSIC_EXTENSIONS:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})
            return
        target = self.server.music_dir / name
        if not target.is_file():
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})
            return

        size = target.stat().st_size
        ctype, _ = mimetypes.guess_type(str(target))
        start, end = 0, size - 1
        status = HTTPStatus.OK
        range_header = self.headers.get("Range", "")
        if range_header.startswith("bytes="):
            try:
                first, _, last = range_header[len("bytes="):].partition("-")
                if first:
                    start = int(first)
                    end = int(last) if last else size - 1
                elif last:  # suffix range: last N bytes
                    start = max(0, size - int(last))
                end = min(end, size - 1)
                if start > end or start >= size:
                    raise ValueError
                status = HTTPStatus.PARTIAL_CONTENT
            except ValueError:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", ctype or "audio/mpeg")
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        if status == HTTPStatus.PARTIAL_CONTENT:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        if head_only:
            return
        with target.open("rb") as fh:
            fh.seek(start)
            remaining = length
            while remaining > 0:
                chunk = fh.read(min(65536, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError, OSError):
                    return
                remaining -= len(chunk)

    def _handle_sse(self) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        q = self.server.broker.subscribe()
        try:
            hello = json.dumps({"clients": self.server.broker.client_count()})
            self.wfile.write(f"event: hello\ndata: {hello}\n\n".encode("utf-8"))
            self.wfile.flush()

            while True:
                try:
                    msg = q.get(timeout=20.0)
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            self.server.broker.unsubscribe(q)

    def do_HEAD(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/":
            self._serve_static("index.html", head_only=True)
        elif parsed.path.startswith("/static/"):
            self._serve_static(parsed.path[len("/static/"):], head_only=True)
        elif parsed.path.startswith("/music/"):
            self._serve_music(parsed.path[len("/music/"):], head_only=True)
        else:
            self.send_response(HTTPStatus.NOT_FOUND)
            self.send_header("Content-Length", "0")
            self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path == "/api/health":
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "clients": self.server.broker.client_count(),
                    "timestamp": time.time(),
                },
            )
            return

        if path == "/api/stats":
            try:
                tz_offset = int(qs.get("tz_offset_min", ["0"])[0])
            except ValueError:
                tz_offset = 0
            try:
                limit = int(qs.get("limit", ["50"])[0])
            except ValueError:
                limit = 50
            stats = self.server.store.get_stats(tz_offset_min=tz_offset, limit=limit)
            stats["connected_clients"] = self.server.broker.client_count()
            self._send_json(HTTPStatus.OK, stats)
            return

        if path == "/api/music/playlist":
            tracks = self._music_tracks()
            self._send_json(HTTPStatus.OK, {"tracks": tracks, "count": len(tracks)})
            return

        if path.startswith("/music/"):
            self._serve_music(path[len("/music/"):])
            return

        if path == "/api/events":
            self._handle_sse()
            return

        if path == "/":
            self._serve_static("index.html")
            return

        if path == "/manifest.json":
            self._serve_static("manifest.json")
            return

        if path.startswith("/static/"):
            self._serve_static(path[len("/static/"):])
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        body = self._read_json_body()

        if parsed.path == "/api/feed":
            try:
                nx = float(body.get("norm_x", 0.5))
                ny = float(body.get("norm_y", 0.5))
            except (TypeError, ValueError):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "invalid_coordinates"})
                return

            try:
                pellets = int(body.get("pellet_count", 6))
            except (TypeError, ValueError):
                pellets = 6

            try:
                tz_offset = int(body.get("tz_offset_min", 0))
            except (TypeError, ValueError):
                tz_offset = 0

            ev = self.server.store.record_feed(
                norm_x=nx,
                norm_y=ny,
                pellet_count=pellets,
                client_id=str(body.get("client_id", "")),
                device_label=str(body.get("device_label", "Unknown")),
                view_mode=str(body.get("view_mode", "top")),
            )
            stats = self.server.store.get_stats(tz_offset_min=tz_offset, limit=50)
            stats["connected_clients"] = self.server.broker.client_count()

            self.server.broker.publish("feed", {"event": ev})
            self._send_json(HTTPStatus.OK, {"ok": True, "event": ev, "stats": stats})
            return

        if parsed.path == "/api/eat":
            try:
                event_id = int(body.get("feed_event_id", 0))
                count = int(body.get("count", 1))
            except (TypeError, ValueError):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "invalid_payload"})
                return

            updated = self.server.store.record_eat(event_id, count)
            if updated:
                self.server.broker.publish("stats_dirty", {"feed_event_id": event_id})
            self._send_json(HTTPStatus.OK, {"ok": True, "updated": updated})
            return

        if parsed.path == "/api/startle":
            total_startles = self.server.store.record_startle()
            self.server.broker.publish("stats_dirty", {"total_startles": total_startles})
            self._send_json(HTTPStatus.OK, {"ok": True, "total_startles": total_startles})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/stats":
            self.server.store.clear_stats()
            self.server.broker.publish("stats_dirty", {"cleared": True})
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})


def main() -> None:
    host = os.environ.get("KOI_POND_HOST", "127.0.0.1")
    port = int(os.environ.get("KOI_POND_PORT", "8110"))
    db_path = os.environ.get("KOI_POND_DB", str(DEFAULT_DB_PATH))

    store = PondStore(db_path)
    broker = EventBroker()
    httpd = KoiPondServer((host, port), store=store, broker=broker)

    def _shutdown(signum: int, _frame: Any) -> None:
        sys.stdout.write(f"Received signal {signum}, shutting down...\n")
        sys.stdout.flush()
        threading.Thread(target=httpd.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)

    sys.stdout.write(f"Koi Pond server listening on http://{host}:{port} (db={db_path})\n")
    sys.stdout.flush()
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
        store.close()


if __name__ == "__main__":
    main()
