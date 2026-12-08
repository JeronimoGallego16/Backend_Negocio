import io
import json
import random
import threading
import unittest
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from scripts.send_positions import Client, CoordinateUnavailable, Simulation, backoff, run


SNAPSHOT = {
    "state": "ACTIVE",
    "sport": {"sportId": 1, "name": "Basketball"},
    "teams": [{"teamId": 2, "name": "Local"}, {"teamId": 3, "name": "Visitante"}],
    "players": [{"playerId": 4, "name": "Ana", "teamId": 2}],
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
            "players": [{"playerId": 4, "teamId": 2}, {"playerId": 5, "teamId": 2}],
            "positions": SNAPSHOT["positions"] + [
                {"playerId": 5, "ballId": None, "x": 20, "y": 30},
            ],
        }
        simulation.reconcile(updated)
        self.assertEqual(simulation.positions[("playerId", 4)], (40, 50))
        self.assertEqual(simulation.positions[("playerId", 5)], (20, 30))
        simulation.reconcile({**updated, "players": [{"playerId": 5, "teamId": 2}]})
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

    def test_rounding_respects_step_and_impossible_ranges_are_not_emitted(self):
        simulation = Simulation(7, SNAPSHOT, 0, 100, 0.006)
        with patch("random.uniform", return_value=0.006):
            batch = simulation.batch()
        self.assertEqual(batch["positions"][0]["x"], 40)
        self.assertEqual(batch["positions"][0]["y"], 50)
        with self.assertRaises(CoordinateUnavailable):
            Simulation(7, SNAPSHOT, 10.011, 10.019, 0.001).batch()
        outside = Simulation(7, SNAPSHOT, 50, 90, 2)
        before = dict(outside.positions)
        with self.assertRaises(CoordinateUnavailable):
            outside.batch()
        self.assertEqual(outside.positions, before)
        large_step = Simulation(7, SNAPSHOT, 0, 100, 1e308)
        self.assertTrue(all(0 <= position["x"] <= 100 and 0 <= position["y"] <= 100
                            for position in large_step.batch()["positions"]))

    def test_football_formation_and_steps_stay_bounded(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "Fútbol"},
            "players": [
                {"playerId": 4, "teamId": 2},
                {"playerId": 5, "teamId": 2},
                {"playerId": 6, "teamId": 3},
            ],
            "positions": [],
        }
        simulation = Simulation(7, snapshot, 0, 100, 2)
        self.assertLess(simulation.positions[("playerId", 4)][0], 50)
        self.assertGreater(simulation.positions[("playerId", 6)][0], 50)
        self.assertEqual(simulation.positions[("ballId", 3)], simulation.positions[("playerId", 4)])
        with patch("scripts.send_positions.random", random.Random(12)):
            for _ in range(80):
                before = dict(simulation.positions)
                batch = simulation.batch()
                self.assertEqual(len(batch["positions"]), 4)
                for position in batch["positions"]:
                    target = ("playerId", position["playerId"]) if "playerId" in position else (
                        "ballId", position["ballId"])
                    for axis, old in zip(("x", "y"), before[target]):
                        value = Decimal(str(position[axis]))
                        self.assertGreaterEqual(value, Decimal("0"))
                        self.assertLessEqual(value, Decimal("100"))
                        self.assertLessEqual(abs(value - Decimal(str(old))), Decimal("2"))
                        self.assertEqual(value * 100, (value * 100).to_integral_value())
                simulation.accepted(batch)

    def test_football_pass_moves_ball_to_a_teammate(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "soccer"},
            "players": [
                {"playerId": 4, "teamId": 2}, {"playerId": 5, "teamId": 2},
                {"playerId": 6, "teamId": 3},
            ],
            "positions": [
                {"playerId": 4, "ballId": None, "x": 20, "y": 50},
                {"playerId": 5, "ballId": None, "x": 35, "y": 50},
                {"playerId": 6, "ballId": None, "x": 90, "y": 50},
                {"playerId": None, "ballId": 3, "x": 20, "y": 50},
            ],
        }
        simulation = Simulation(7, snapshot, 0, 100, 2)
        saw_pass = False
        ball_at_start_of_pass = None
        with patch("scripts.send_positions.random", random.Random(3)):
            for _ in range(40):
                batch = simulation.batch()
                simulation.accepted(batch)
                if simulation.possession[1] == 5:
                    saw_pass = True
                    if ball_at_start_of_pass is None:
                        ball_at_start_of_pass = simulation.positions[("ballId", 3)]
                if saw_pass and simulation.possession[0] == 5 and simulation.possession[1] is None:
                    break
        self.assertTrue(saw_pass)
        self.assertEqual(simulation.possession[0], 5)
        self.assertNotEqual(simulation.positions[("ballId", 3)], ball_at_start_of_pass)

    def test_attacking_team_advances_toward_the_opposing_end(self):
        for team_id, threshold in ((2, 75), (3, 25)):
            for count in (1, 2):
                with self.subTest(team_id=team_id, players=count):
                    snapshot = {
                        **SNAPSHOT,
                        "sport": {"sportId": 2, "name": "soccer"},
                        "players": [
                            {"playerId": player, "teamId": team_id}
                            for player in range(1, count + 1)
                        ],
                        "positions": [],
                    }
                    simulation = Simulation(7, snapshot, 0, 100, 2)
                    ball_x = []
                    with patch("scripts.send_positions.random", random.Random(123)):
                        for _ in range(120):
                            simulation.accepted(simulation.batch())
                            ball_x.append(simulation.positions[("ballId", 3)][0])
                    if team_id == 2:
                        self.assertGreaterEqual(max(ball_x), threshold)
                    else:
                        self.assertLessEqual(min(ball_x), threshold)

    def test_pass_prefers_teammates_ahead_in_either_direction(self):
        for team_id, carrier_x, behind_x, ahead_x in ((2, 40, 20, 65), (3, 60, 80, 35)):
            with self.subTest(team_id=team_id):
                snapshot = {
                    **SNAPSHOT,
                    "sport": {"sportId": 2, "name": "soccer"},
                    "players": [
                        {"playerId": player, "teamId": team_id} for player in (4, 5, 6)
                    ],
                    "positions": [
                        {"playerId": player, "ballId": None, "x": x, "y": 50}
                        for player, x in ((4, carrier_x), (5, behind_x), (6, ahead_x))
                    ] + [{"playerId": None, "ballId": 3, "x": carrier_x, "y": 50}],
                }
                simulation = Simulation(7, snapshot, 0, 100, 2)
                simulation.possession = (4, None, 8)
                with patch("scripts.send_positions.random.choice", side_effect=lambda values: values[0]), \
                        patch("scripts.send_positions.random.uniform", return_value=0):
                    simulation.accepted(simulation.batch())
                self.assertEqual(simulation.possession[1], 6)

    def test_forward_pass_receiver_does_not_run_back_to_the_passer(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "soccer"},
            "players": [{"playerId": 4, "teamId": 2}, {"playerId": 5, "teamId": 2}],
            "positions": [
                {"playerId": 4, "ballId": None, "x": 30, "y": 50},
                {"playerId": 5, "ballId": None, "x": 60, "y": 50},
                {"playerId": None, "ballId": 3, "x": 30, "y": 50},
            ],
        }
        simulation = Simulation(7, snapshot, 0, 100, 2)
        simulation.possession = (4, 5, 9)
        with patch("scripts.send_positions.random.uniform", return_value=0):
            simulation.accepted(simulation.batch())
        self.assertGreaterEqual(simulation.positions[("playerId", 5)][0], 60)
        self.assertGreater(simulation.positions[("ballId", 3)][0], 30)

    def test_single_player_teams_can_recover_the_ball_and_attack_both_ends(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "soccer"},
            "players": [{"playerId": 4, "teamId": 2}, {"playerId": 6, "teamId": 3}],
            "positions": [],
        }
        with patch("scripts.send_positions.random", random.Random(123)):
            simulation = Simulation(7, snapshot, 0, 100, 2)
            ball_x = []
            teams_with_ball = set()
            for _ in range(400):
                simulation.accepted(simulation.batch())
                ball_x.append(simulation.positions[("ballId", 3)][0])
                carrier = simulation.possession[0]
                if carrier is not None:
                    teams_with_ball.add(simulation.player_teams[carrier])
        self.assertEqual(teams_with_ball, {2, 3})
        self.assertGreaterEqual(max(ball_x), 65)
        self.assertLessEqual(min(ball_x), 35)

    def test_attacking_play_respects_custom_range_and_fractional_step(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "soccer"},
            "players": [{"playerId": 4, "teamId": 2}, {"playerId": 6, "teamId": 3}],
            "positions": [],
        }
        with patch("scripts.send_positions.random", random.Random(123)):
            simulation = Simulation(7, snapshot, 20, 40, 0.35)
            ball_x = []
            for _ in range(150):
                previous = dict(simulation.positions)
                batch = simulation.batch()
                for position in batch["positions"]:
                    target = ("playerId", position["playerId"]) if "playerId" in position else (
                        "ballId", position["ballId"])
                    for axis, old in zip(("x", "y"), previous[target]):
                        value = Decimal(str(position[axis]))
                        self.assertTrue(Decimal("20") <= value <= Decimal("40"))
                        self.assertLessEqual(abs(value - Decimal(str(old))), Decimal("0.35"))
                        self.assertEqual(value * 100, (value * 100).to_integral_value())
                simulation.accepted(batch)
                ball_x.append(simulation.positions[("ballId", 3)][0])
        self.assertGreaterEqual(max(ball_x), 34)
        self.assertLessEqual(min(ball_x), 26)

    def test_football_roster_changes_preserve_existing_positions(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "Fútbol"},
            "players": [{"playerId": 4, "teamId": 2}, {"playerId": 6, "teamId": 3}],
            "positions": [],
        }
        simulation = Simulation(7, snapshot, 0, 100, 2)
        before = dict(simulation.positions)
        simulation.reconcile({**snapshot, "players": [
            {"playerId": 5, "teamId": 2}, {"playerId": 6, "teamId": 3},
            {"playerId": 4, "teamId": 2},
        ]})
        self.assertEqual(simulation.positions[("playerId", 4)], before[("playerId", 4)])
        self.assertEqual(simulation.positions[("playerId", 6)], before[("playerId", 6)])
        self.assertEqual(simulation.positions[("ballId", 3)], before[("ballId", 3)])
        self.assertNotEqual(simulation.positions[("playerId", 5)], before[("playerId", 4)])
        simulation.reconcile({**snapshot, "players": [{"playerId": 5, "teamId": 2}]})
        self.assertNotIn(("playerId", 4), simulation.positions)
        self.assertNotIn(("playerId", 6), simulation.positions)

    def test_football_simulation_can_change_possession_between_teams(self):
        snapshot = {
            **SNAPSHOT,
            "sport": {"sportId": 2, "name": "soccer"},
            "players": [
                {"playerId": player, "teamId": 2 if player <= 11 else 3}
                for player in range(1, 23)
            ],
            "positions": [],
        }
        simulation = Simulation(7, snapshot, 0, 100, 2)
        teams_with_ball = set()
        with patch("scripts.send_positions.random", random.Random(123)):
            for _ in range(400):
                simulation.accepted(simulation.batch())
                carrier = simulation.possession[0]
                if carrier is not None:
                    teams_with_ball.add(simulation.player_teams[carrier])
        self.assertEqual(teams_with_ball, {2, 3})

    def test_waiting_match_does_not_block_other_matches(self):
        stop = ClockStop(3)

        class FakeClient:
            def __init__(self):
                self.sent = []

            def request(self, path, payload=None):
                if path.endswith("/matches"):
                    return [7, 8], 200
                if path.endswith("/prepare"):
                    if "/7/" in path:
                        return {**SNAPSHOT, "positions": [
                            {"playerId": 4, "ballId": None, "x": 0, "y": 0},
                            {"playerId": None, "ballId": 3, "x": 0, "y": 0},
                        ]}, 201
                    return SNAPSHOT, 201
                self.sent.append(payload)
                return [], 201

        client = FakeClient()
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now), \
                patch("builtins.print") as output:
            run(client, stop, 1, 1, 10, 90, 2)
        self.assertTrue(client.sent)
        self.assertTrue(all(batch["positions"][0]["matchId"] == 8 for batch in client.sent))
        warnings = [str(call) for call in output.call_args_list if "partido 7 en espera" in str(call)]
        self.assertGreaterEqual(len(warnings), 2)

    def test_waiting_match_can_resume_after_saved_positions_are_corrected(self):
        stop = ClockStop(4)
        initial = {**SNAPSHOT, "positions": [
            {"playerId": 4, "ballId": None, "x": 0, "y": 0},
            {"playerId": None, "ballId": 3, "x": 0, "y": 0},
        ]}

        class FakeClient:
            def __init__(self):
                self.prepares = 0
                self.sent = []

            def request(self, path, payload=None):
                if path.endswith("/prepare"):
                    self.prepares += 1
                    return (initial if self.prepares == 1 else SNAPSHOT), 201
                self.sent.append(payload)
                stop.stopped = True
                return [], 201

        client = FakeClient()
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now), \
                patch("scripts.send_positions.random.uniform", return_value=0):
            run(client, stop, 10, 1, 10, 90, 2, manual_match=7)
        self.assertEqual(client.prepares, 2)
        self.assertEqual(len(client.sent), 1)
        self.assertEqual(client.sent[0]["positions"][0]["x"], 40)

    def test_uncertain_write_resynchronizes_before_retry(self):
        stop = ClockStop(8)

        class FakeClient:
            def __init__(self):
                self.snapshot = SNAPSHOT
                self.batches = []
                self.prepares = 0

            def request(self, path, payload=None):
                if path.endswith("/prepare"):
                    self.prepares += 1
                    return self.snapshot, 201
                self.batches.append(payload)
                if len(self.batches) == 1:
                    self.snapshot = {**SNAPSHOT, "positions": [
                        {**position, "playerId": position.get("playerId"), "ballId": position.get("ballId")}
                        for position in payload["positions"]
                    ]}
                    raise http_error(500)
                stop.stopped = True
                return [], 201

        client = FakeClient()
        with patch("scripts.send_positions.time.monotonic", side_effect=lambda: stop.now), \
                patch("scripts.send_positions.random.uniform", side_effect=[2] * 4 + [-2] * 4):
            run(client, stop, 10, 1, 0, 100, 2, manual_match=7)
        self.assertEqual(client.prepares, 2)
        self.assertEqual(len(client.batches), 2)
        for first, second in zip(client.batches[0]["positions"], client.batches[1]["positions"]):
            self.assertLessEqual(abs(first["x"] - second["x"]), 2)
            self.assertLessEqual(abs(first["y"] - second["y"]), 2)

    def test_client_sends_the_existing_batch_contract_and_service_header(self):
        requests = []

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                requests.append((self.path, self.headers.get("X-Service-Token"), body))
                self.send_response(201)
                self.end_headers()
                self.wfile.write(b"[]")

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            client = Client(f"http://127.0.0.1:{server.server_port}/api", "test-token")
            snapshot = {
                **SNAPSHOT,
                "sport": {"sportId": 2, "name": "soccer"},
                "players": [{"playerId": 4, "teamId": 2}, {"playerId": 5, "teamId": 2}],
                "positions": [
                    {"playerId": 4, "ballId": None, "x": 20, "y": 50},
                    {"playerId": 5, "ballId": None, "x": 35, "y": 50},
                    {"playerId": None, "ballId": 3, "x": 20, "y": 50},
                ],
            }
            simulation = Simulation(7, snapshot, 0, 100, 2)
            saw_pass = False
            with patch("scripts.send_positions.random", random.Random(3)):
                for _ in range(20):
                    previous = dict(simulation.positions)
                    batch = simulation.batch()
                    self.assertEqual(client.request("/spatial-positions/batch", batch)[1], 201)
                    simulation.accepted(batch)
                    saw_pass = saw_pass or simulation.possession[1] == 5
                    for position in batch["positions"]:
                        self.assertEqual(set(position), {"matchId", "x", "y"} | (
                            {"playerId"} if "playerId" in position else {"ballId"}))
                        target = ("playerId", position["playerId"]) if "playerId" in position else (
                            "ballId", position["ballId"])
                        for axis, old in zip(("x", "y"), previous[target]):
                            value = Decimal(str(position[axis]))
                            self.assertTrue(Decimal("0") <= value <= Decimal("100"))
                            self.assertLessEqual(abs(value - Decimal(str(old))), Decimal("2"))
                            self.assertEqual(value * 100, (value * 100).to_integral_value())
            self.assertTrue(saw_pass)
            self.assertEqual(len(requests), 20)
            self.assertTrue(all(path == "/api/spatial-positions/batch" and token == "test-token"
                                for path, token, _body in requests))
        finally:
            server.shutdown()
            thread.join()
            server.server_close()


if __name__ == "__main__":
    unittest.main()
