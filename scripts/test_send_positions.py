import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from scripts.send_positions import Client, Simulation, backoff, run


SNAPSHOT = {
    "state": "ACTIVE",
    "players": [{"playerId": 4}],
    "ball": {"ballId": 3, "isActive": True},
    "positions": [
        {"playerId": 4, "ballId": None, "x": 40, "y": 50},
        {"playerId": None, "ballId": 3, "x": 60, "y": 70},
    ],
}


class ClockStop:
    def __init__(self, limit=8):
        self.now = 0.0
        self.limit = limit
        self.stopped = False

    def is_set(self):
        return self.stopped or self.now >= self.limit

    def wait(self, delay=None):
        if delay is None:
            self.stopped = True
        else:
            self.now += delay


def http_error(code, message=""):
    return HTTPError("http://localhost", code, "error", {}, io.BytesIO(
        json.dumps({"message": message}).encode()))


class PositionScriptTests(unittest.TestCase):
    def test_requires_secret_and_secure_remote_url(self):
        with self.assertRaisesRegex(ValueError, "TRACKING_SERVICE_TOKEN"):
            Client("http://localhost:3000/api", "")
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            Client("http://example.invalid/api", "secret")

    def test_saved_positions_resume_with_small_bounded_steps(self):
        simulation = Simulation(7, SNAPSHOT, 0, 100, 2)
        with patch("random.uniform", return_value=2):
            batch = simulation.batch()
        self.assertEqual(batch["positions"], [
            {"matchId": 7, "playerId": 4, "x": 42, "y": 52},
            {"matchId": 7, "ballId": 3, "x": 62, "y": 72},
        ])
        simulation.accepted(batch)
        self.assertEqual(simulation.positions[("playerId", 4)], (42, 52))

    def test_roster_refresh_adds_and_removes_players_without_resetting_positions(self):
        simulation = Simulation(7, SNAPSHOT, 0, 100, 2)
        updated = {
            **SNAPSHOT,
            "players": [{"playerId": 4}, {"playerId": 5}],
            "positions": SNAPSHOT["positions"] + [
                {"playerId": 5, "ballId": None, "x": 20, "y": 30},
            ],
        }
        simulation.reconcile(updated)
        self.assertEqual(simulation.positions[("playerId", 4)], (40, 50))
        self.assertEqual(simulation.positions[("playerId", 5)], (20, 30))
        simulation.reconcile({**updated, "players": [{"playerId": 5}]})
        self.assertNotIn(("playerId", 4), simulation.positions)

    def test_presence_pause_and_resume_reload_last_saved_positions(self):
        stop = ClockStop(5)

        class FakeClient:
            def __init__(self):
                self.polls = 0
                self.prepares = 0
                self.batches = []

            def request(self, path, payload=None):
                if path.endswith("/matches"):
                    self.polls += 1
                    return ([7] if self.polls in (1, 3) else []), 200
                if path.endswith("/prepare"):
                    self.prepares += 1
                    return SNAPSHOT, 201
                self.batches.append(payload)
                return [], 201

        client = FakeClient()
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now), \
                patch("random.uniform", return_value=0):
            run(client, stop, 1, 1, 0, 100, 2)
        self.assertEqual(client.prepares, 2)
        self.assertEqual(len(client.batches), 2)
        self.assertEqual(client.batches[1]["positions"][0]["x"], 40)

    def test_invalid_secret_waits_without_retry(self):
        stop = ClockStop()
        client = unittest.mock.Mock()
        client.request.side_effect = http_error(401)
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now):
            run(client, stop, 1, 1, 0, 100, 2)
        self.assertEqual(client.request.call_count, 1)
        self.assertTrue(stop.stopped)

    def test_manual_match_stops_when_no_longer_active(self):
        stop = ClockStop()
        client = unittest.mock.Mock()
        client.request.side_effect = [(SNAPSHOT, 201), http_error(
            400, "Positions can only be recorded for an active match")]
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now):
            run(client, stop, 1, 1, 0, 100, 2, manual_match=7)
        self.assertEqual(client.request.call_count, 2)

    def test_network_failure_uses_increasing_backoff(self):
        stop = ClockStop(8)
        client = unittest.mock.Mock()
        client.request.side_effect = URLError("unavailable")
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now):
            run(client, stop, 1, 1, 0, 100, 2)
        self.assertEqual(client.request.call_count, 3)
        self.assertEqual([backoff(n, 1) for n in (1, 2, 3, 10)], [2, 4, 8, 60])


if __name__ == "__main__":
    unittest.main()
