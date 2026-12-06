import argparse
import getpass
import http.cookiejar
import json
import math
import os
import random
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import HTTPRedirectHandler, HTTPCookieProcessor, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def positive_int(value: str) -> int:
    number = int(value)
    if number <= 0:
        raise argparse.ArgumentTypeError("must be a positive integer")
    return number


def positive_interval(value: str) -> float:
    number = float(value)
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("must be a positive finite number")
    return number


def validate_url(value: str) -> str:
    parsed = urlparse(value)
    if (parsed.scheme not in ("http", "https") or not parsed.hostname
            or parsed.username or parsed.password or parsed.query or parsed.fragment):
        raise argparse.ArgumentTypeError("URL must be HTTP(S) without credentials, query or fragment")
    if parsed.scheme != "https" and parsed.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise argparse.ArgumentTypeError("non-local URLs must use HTTPS")
    return value.rstrip("/")


class Client:
    def __init__(self, business_url: str, security_url: str):
        self.business_url = business_url
        self.security_url = security_url
        self.cookies = http.cookiejar.CookieJar()
        self.opener = build_opener(NoRedirect(), HTTPCookieProcessor(self.cookies))
        self.token = os.environ.get("POSITION_TOKEN", "").strip()
        self.external_token = bool(self.token)

    def request(self, url: str, payload=None, headers=None):
        request = Request(
            url,
            data=None if payload is None else json.dumps(payload).encode("utf-8"),
            headers=headers or {},
            method="GET" if payload is None else "POST",
        )
        with self.opener.open(request, timeout=10) as response:
            data = response.read()
            return json.loads(data) if data else None

    def login(self):
        csrf = self.request(self.security_url + "/auth/csrf")["token"]
        headers = {"Content-Type": "application/json", "X-XSRF-TOKEN": csrf}
        email = input("Correo de administrador: ").strip()
        password = getpass.getpass("Contraseña: ")
        try:
            challenge = self.request(
                self.security_url + "/auth/login",
                {"email": email, "password": password}, headers,
            )
        except HTTPError as error:
            if error.code != 401:
                raise
            challenge = json.loads(error.read())
        if not isinstance(challenge, dict) or not challenge.get("challengeId"):
            raise RuntimeError("Inicio de sesión rechazado: no se recibió un desafío 2FA.")
        code = getpass.getpass("Código 2FA: ")
        self.request(
            self.security_url + "/auth/2fa/verify",
            {"challengeId": challenge["challengeId"], "code": code}, headers,
        )
        tokens = [cookie.value for cookie in self.cookies if cookie.name == "AUTH_TOKEN" and cookie.value]
        if len(tokens) != 1:
            raise RuntimeError("El servicio de seguridad no entregó una sesión válida.")
        self.token = tokens[0]

    def business(self, path: str, payload=None):
        if not self.token:
            self.login()
        headers = {"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"}
        try:
            return self.request(self.business_url + path, payload, headers)
        except HTTPError as error:
            if error.code != 401 or self.external_token:
                raise
            print("La sesión expiró; inicia sesión nuevamente.")
            self.login()
            headers["Authorization"] = f"Bearer {self.token}"
            return self.request(self.business_url + path, payload, headers)


def coordinates(match_id: int, target: dict) -> dict:
    return {
        "matchId": match_id,
        **target,
        "x": round(random.uniform(0, 100), 2),
        "y": round(random.uniform(0, 100), 2),
    }


def run(client: Client, match_id: int, interval: float, target: dict | None):
    if target is not None:
        while True:
            client.business("/spatial-positions", coordinates(match_id, target))
            print("Posición guardada.")
            time.sleep(interval)

    while True:
        snapshot = client.business(f"/matches/{match_id}/tracking")
        if snapshot["state"].strip().upper() != "ACTIVE":
            raise RuntimeError("El partido no está ACTIVE; se detuvo el seguimiento.")
        ball = snapshot["ball"]
        if ball is None:
            answer = input("No hay pelota. ¿Crear una para este partido? [s/N] ").strip().lower()
            if answer not in ("s", "si", "sí"):
                raise RuntimeError("No se creó la pelota; se detuvo el seguimiento.")
            try:
                client.business(f"/matches/{match_id}/ball", {})
            except HTTPError as error:
                if error.code != 409:
                    raise
            snapshot = client.business(f"/matches/{match_id}/tracking")
            ball = snapshot["ball"]
        if not ball or not ball["isActive"]:
            raise RuntimeError("No existe una pelota activa para este partido.")
        targets = [{"playerId": player["playerId"]} for player in snapshot["players"]]
        targets.append({"ballId": ball["ballId"]})
        client.business("/spatial-positions/batch", {
            "positions": [coordinates(match_id, item) for item in targets],
        })
        print(f"Guardadas {len(targets)} posiciones para el partido {match_id}.")
        time.sleep(interval)


def main() -> int:
    parser = argparse.ArgumentParser(description="Enviar posiciones al backend de negocio.")
    parser.add_argument("--url", required=True, type=validate_url,
                        help="URL de ingesta, por ejemplo http://localhost:3000/api/spatial-positions")
    parser.add_argument("--security-url", type=validate_url, default="http://localhost:8181/api")
    parser.add_argument("--match-id", type=positive_int, required=True)
    target = parser.add_mutually_exclusive_group()
    target.add_argument("--ball-id", type=positive_int)
    target.add_argument("--player-id", type=positive_int)
    parser.add_argument("--interval", type=positive_interval, default=1.0)
    args = parser.parse_args()
    suffix = "/spatial-positions"
    if not args.url.endswith(suffix):
        parser.error("--url debe terminar en /spatial-positions")
    client = Client(args.url[:-len(suffix)], args.security_url)
    single_target = ({"ballId": args.ball_id} if args.ball_id else
                     {"playerId": args.player_id} if args.player_id else None)
    try:
        run(client, args.match_id, args.interval, single_target)
    except KeyboardInterrupt:
        print("\nSeguimiento detenido.")
        return 0
    except HTTPError as error:
        print(f"Error HTTP {error.code}; el seguimiento se detuvo.", file=sys.stderr)
    except (URLError, TimeoutError, ValueError, RuntimeError) as error:
        print(f"No se pudo continuar el seguimiento: {error}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
