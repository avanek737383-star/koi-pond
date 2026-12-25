#!/usr/bin/env python3
"""Unit and HTTP integration tests for Koi Pond backend."""

import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from server import EventBroker, KoiPondServer, PondStore


class TestKoiPondBackend(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmpdir.name) / "test.db"
        self.store = PondStore(self.db_path)
        self.broker = EventBroker()
        self.music_dir = Path(self.tmpdir.name) / "music"
        self.music_dir.mkdir()
        (self.music_dir / "gentle.mp3").write_bytes(b"0123456789" * 10)
        (self.music_dir / "notes.txt").write_text("not music")
        self.server = KoiPondServer(
            ("127.0.0.1", 0), self.store, self.broker, music_dir=self.music_dir
        )
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.store.close()
        self.tmpdir.cleanup()

    def _req(self, path: str, method: str = "GET", payload: dict | None = None) -> tuple[int, dict]:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=data,
            headers=headers,
            method=method,
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_feed_eat_startle_and_stats(self) -> None:
        status, health = self._req("/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(health["ok"])

        q = self.broker.subscribe()
        try:
            status, feed_res = self._req(
                "/api/feed",
                method="POST",
                payload={
                    "norm_x": 0.42,
                    "norm_y": 0.68,
                    "pellet_count": 6,
                    "client_id": "test-client-1",
                    "device_label": "Mac",
                    "view_mode": "top",
                },
            )
            self.assertEqual(status, 200)
            ev = feed_res["event"]
            self.assertEqual(ev["pellet_count"], 6)
            self.assertAlmostEqual(ev["norm_x"], 0.42, places=3)

            sse_msg = q.get(timeout=2)
            self.assertIn("event: feed", sse_msg)
            self.assertIn('"pellet_count":6', sse_msg)
        finally:
            self.broker.unsubscribe(q)

        # Eat 4 pellets, then try to eat 10 more -> should cap at 6!
        _, eat1 = self._req("/api/eat", method="POST", payload={"feed_event_id": ev["id"], "count": 4})
        self.assertTrue(eat1["updated"])
        _, eat2 = self._req("/api/eat", method="POST", payload={"feed_event_id": ev["id"], "count": 10})
        self.assertTrue(eat2["updated"])
        _, eat3 = self._req("/api/eat", method="POST", payload={"feed_event_id": ev["id"], "count": 1})
        self.assertFalse(eat3["updated"])

        _, startle = self._req("/api/startle", method="POST", payload={})
        self.assertEqual(startle["total_startles"], 1)

        _, stats = self._req("/api/stats?tz_offset_min=300")
        self.assertEqual(stats["total_feedings"], 1)
        self.assertEqual(stats["total_baits"], 6)
        self.assertEqual(stats["total_eaten"], 6)
        self.assertEqual(stats["total_startles"], 1)
        self.assertEqual(len(stats["recent"]), 1)

        _, cleared = self._req("/api/stats", method="DELETE")
        self.assertTrue(cleared["ok"])
        _, stats_after = self._req("/api/stats")
        self.assertEqual(stats_after["total_feedings"], 0)
        self.assertEqual(stats_after["total_baits"], 0)


    def test_music_playlist_and_range(self) -> None:
        status, playlist = self._req("/api/music/playlist")
        self.assertEqual(status, 200)
        self.assertEqual(playlist, {"tracks": ["gentle.mp3"], "count": 1})

        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}/music/gentle.mp3",
            headers={"Range": "bytes=10-19"},
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            self.assertEqual(resp.status, 206)
            self.assertEqual(resp.headers["Content-Range"], "bytes 10-19/100")
            self.assertEqual(resp.read(), b"0123456789")

        # Traversal / non-audio names never leave the stash.
        for bad in ("/music/notes.txt", "/music/..%2Ftest.db"):
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(
                    f"http://127.0.0.1:{self.port}{bad}", timeout=5
                )
            self.assertEqual(ctx.exception.code, 404)


class TestAdaptiveQualityRegression(unittest.TestCase):
    """v1.2.6 (Andrew, Dec 25 2026): long phone session went glitchy."""

    def test_adaptive_quality_hooks_present(self) -> None:
        root = Path(__file__).parent
        pond = (root / "static" / "pondScene.js").read_text()
        koi = (root / "static" / "koi.js").read_text()
        app = (root / "static" / "app.js").read_text()
        self.assertIn("_qualitySettings()", pond)
        self.assertIn("pointer: coarse", pond)
        self.assertIn("this._frameEmaMs > 24", pond)
        self.assertIn("key === this._lastResizeKey", pond)
        self.assertIn("obj.geometry.dispose()", pond)
        self.assertIn("this._pelletGeom", pond)
        self.assertIn("(frameCount + this.index) % 2 === 0", koi)
        self.assertIn("clearTimeout(resizeSettleTimer)", app)
        self.assertEqual((root / "VERSION").read_text().strip(), "1.2.6")


if __name__ == "__main__":
    unittest.main(verbosity=2)
