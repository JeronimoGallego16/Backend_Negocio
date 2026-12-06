import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch

from scripts.send_positions import Client, run


class AuthHandler(BaseHTTPRequestHandler):
    log_message = lambda *args: None
    logins = 0

    def respond(self, status, body=None, cookie=None):
        self.send_response(status)
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        if body is not None:
            self.wfile.write(json.dumps(body).encode())

    def do_GET(self):
        if self.path == "/api/auth/csrf":
            self.respond(200, {"token": "csrf"}, "XSRF-TOKEN=csrf; Path=/api")
        elif self.path == "/api/test":
            if self.headers.get("Authorization") == "Bearer token2":
                self.respond(200, {"ok": True})
            else:
                self.respond(401)
        else:
            self.respond(404)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.headers.get("X-XSRF-TOKEN") != "csrf" or "XSRF-TOKEN=csrf" not in self.headers.get("Cookie", ""):
            self.respond(403)
        elif self.path == "/api/auth/login" and body == {"email": "admin@example.invalid", "password": "password"}:
            AuthHandler.logins += 1
            self.respond(401, {"challengeId": "challenge"})
        elif self.path == "/api/auth/2fa/verify" and body == {"challengeId": "challenge", "code": "123456"}:
            self.respond(204, cookie=f"AUTH_TOKEN=token{AuthHandler.logins}; Path=/")
        else:
            self.respond(400)


class PositionScriptTests(unittest.TestCase):
    def test_interactive_login_and_expired_session_renewal(self):
        AuthHandler.logins = 0
        server = ThreadingHTTPServer(("127.0.0.1", 0), AuthHandler)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            base = f"http://127.0.0.1:{server.server_port}/api"
            with patch.dict("os.environ", {"POSITION_TOKEN": ""}), \
                    patch("builtins.input", return_value="admin@example.invalid"), \
                    patch("getpass.getpass", side_effect=["password", "123456", "password", "123456"]):
                client = Client(base, base)
                self.assertEqual(client.business("/test"), {"ok": True})
            self.assertEqual(AuthHandler.logins, 2)
        finally:
            server.shutdown()
            thread.join()
            server.server_close()

    def test_creates_ball_after_confirmation_and_sends_all_targets(self):
        class FakeClient:
            def __init__(self):
                self.sent = []

            def business(self, path, payload=None):
                self.sent.append((path, payload))
                if path.endswith("/tracking"):
                    return {
                        "state": "ACTIVE",
                        "players": [{"playerId": 4}, {"playerId": 5}],
                        "ball": {"ballId": 3, "isActive": True}
                        if any(call[0].endswith("/ball") for call in self.sent) else None,
                    }
                return {}

        client = FakeClient()
        with patch("builtins.input", return_value="s"), patch("time.sleep", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                run(client, 7, 1, None)
        batch = client.sent[-1]
        self.assertEqual(batch[0], "/spatial-positions/batch")
        self.assertEqual(
            {(p.get("playerId"), p.get("ballId")) for p in batch[1]["positions"]},
            {(4, None), (5, None), (None, 3)},
        )

    def test_inactive_match_stops_before_creating_or_sending(self):
        class FakeClient:
            def business(self, path, payload=None):
                self.path = path
                return {"state": "FINISHED"}

        client = FakeClient()
        with self.assertRaisesRegex(RuntimeError, "no está ACTIVE"):
            run(client, 7, 1, None)
        self.assertEqual(client.path, "/matches/7/tracking")


if __name__ == "__main__":
    unittest.main()
