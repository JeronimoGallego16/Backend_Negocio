import argparse
import json
import math
import os
import random
import signal
import sys
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def positive_int(value: str) -> int:
    number = int(value)
    if number <= 0:
        raise argparse.ArgumentTypeError("must be a positive integer")
    return number


def finite_number(name: str, default: str) -> float:
    value = float(os.environ.get(name, default))
    if not math.isfinite(value):
        raise ValueError(f"{name} debe ser un número finito")
    return value


def validate_url(value: str) -> str:
    parsed = urlparse(value)
    if (parsed.scheme not in ("http", "https") or not parsed.hostname
            or parsed.username or parsed.password or parsed.query or parsed.fragment):
        raise ValueError("La URL del backend debe ser HTTP(S), sin credenciales ni consulta")
    if parsed.scheme != "https" and parsed.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise ValueError("Las URL no locales requieren HTTPS")
    return value.rstrip("/")


class Client:
    def __init__(self, base_url: str, secret: str):
        self.base_url = validate_url(base_url)
        if not secret.strip():
            raise ValueError("TRACKING_SERVICE_TOKEN es obligatorio")
        self.secret = secret
        self.opener = build_opener(NoRedirect())

    def request(self, path: str, payload=None):
        request = Request(
            self.base_url + path,
            data=None if payload is None else json.dumps(payload).encode("utf-8"),
            headers={"X-Service-Token": self.secret, "Content-Type": "application/json"},
            method="GET" if payload is None else "POST",
        )
        with self.opener.open(request, timeout=10) as response:
            data = response.read()
            return (json.loads(data) if data else None), response.status


class Simulation:
    def __init__(self, match_id: int, snapshot: dict, minimum: float, maximum: float, step: float):
        self.match_id = match_id
        self.minimum = minimum
        self.maximum = maximum
        self.step = step
        self.positions = {}
        self.targets = []
        self.reconcile(snapshot)
        self.next_send = 0.0
        self.next_roster = 0.0

    def reconcile(self, snapshot: dict) -> None:
        targets = [("playerId", player["playerId"]) for player in snapshot["players"]]
        targets.append(("ballId", snapshot["ball"]["ballId"]))
        saved = {}
        for position in snapshot["positions"]:
            key = ("playerId", position["playerId"]) if position["playerId"] is not None else (
                "ballId", position["ballId"])
            saved[key] = (float(position["x"]), float(position["y"]))
        updated = {}
        for target in targets:
            if target in self.positions:
                updated[target] = self.positions[target]
            elif target in saved:
                updated[target] = saved[target]
            else:
                updated[target] = (random.uniform(self.minimum, self.maximum),
                                   random.uniform(self.minimum, self.maximum))
        self.targets = targets
        self.positions = updated

    def batch(self) -> dict:
        positions = []
        for target in self.targets:
            x, y = self.positions[target]
            x = round(max(self.minimum, min(self.maximum, x + random.uniform(-self.step, self.step))), 2)
            y = round(max(self.minimum, min(self.maximum, y + random.uniform(-self.step, self.step))), 2)
            positions.append({"matchId": self.match_id, target[0]: target[1], "x": x, "y": y})
        return {"positions": positions}

    def accepted(self, batch: dict) -> None:
        for position in batch["positions"]:
            key = ("playerId", position["playerId"]) if "playerId" in position else (
                "ballId", position["ballId"])
            self.positions[key] = (position["x"], position["y"])


def backoff(failures: int, interval: float) -> float:
    return min(60.0, interval * (2 ** min(failures, 8)))


def error_message(error: HTTPError) -> str:
    try:
        body = json.loads(error.read())
    except (ValueError, UnicodeDecodeError):
        return ""
    message = body.get("message") if isinstance(body, dict) else None
    return " ".join(message.split())[:300] if isinstance(message, str) else ""


def run(client: Client, stop: threading.Event, poll_interval: float, send_interval: float,
        minimum: float, maximum: float, step: float, manual_match: int | None = None):
    simulations: dict[int, Simulation] = {}
    failures: dict[int, int] = {}
    next_attempt: dict[int, float] = {}
    blocked: set[int] = set()
    wanted: set[int] = {manual_match} if manual_match is not None else set()
    next_poll = 0.0
    poll_failures = 0
    print("Simulador en espera.", flush=True)

    while not stop.is_set():
        now = time.monotonic()
        try:
            if manual_match is None and now >= next_poll:
                try:
                    ids, _ = client.request("/internal/tracking/matches")
                    if not isinstance(ids, list) or any(type(item) is not int or item <= 0 for item in ids):
                        raise ValueError("El backend devolvió una lista de partidos inválida")
                    wanted = set(ids)
                    blocked.intersection_update(wanted)
                    poll_failures = 0
                    next_poll = now + poll_interval
                except (URLError, TimeoutError, OSError) as error:
                    if isinstance(error, HTTPError):
                        raise
                    wanted.clear()
                    poll_failures += 1
                    delay = backoff(poll_failures, poll_interval)
                    print(f"Error de red consultando espectadores: {error.reason if isinstance(error, URLError) else error}; reintento en {delay:g}s", flush=True)
                    next_poll = now + delay

            for match_id in list(simulations):
                if match_id not in wanted:
                    del simulations[match_id]
                    failures.pop(match_id, None)
                    next_attempt.pop(match_id, None)
                    print(f"Partido {match_id}: simulación pausada.", flush=True)

            for match_id in wanted - blocked:
                if now < next_attempt.get(match_id, 0):
                    continue
                simulation = simulations.get(match_id)
                try:
                    if simulation is None or now >= simulation.next_roster:
                        snapshot, status = client.request(f"/internal/tracking/matches/{match_id}/prepare", {})
                        if simulation is None:
                            simulation = Simulation(match_id, snapshot, minimum, maximum, step)
                            simulations[match_id] = simulation
                            print(f"Partido {match_id}: simulación iniciada (HTTP {status}).", flush=True)
                        else:
                            simulation.reconcile(snapshot)
                        simulation.next_roster = time.monotonic() + poll_interval
                    if now >= simulation.next_send:
                        batch = simulation.batch()
                        _, status = client.request("/spatial-positions/batch", batch)
                        simulation.accepted(batch)
                        simulation.next_send = time.monotonic() + send_interval
                        print(f"Partido {match_id}: {len(batch['positions'])} posiciones, HTTP {status}.", flush=True)
                    failures.pop(match_id, None)
                    next_attempt.pop(match_id, None)
                except HTTPError as error:
                    if error.code in (401, 403):
                        raise
                    message = error_message(error).replace(client.secret, "[redacted]") if isinstance(client, Client) else error_message(error)
                    if error.code == 400 and message == "Positions can only be recorded for an active match":
                        simulations.pop(match_id, None)
                        blocked.add(match_id)
                        print(f"Partido {match_id}: ya no está activo; simulación detenida.", flush=True)
                        if manual_match is not None:
                            return
                    else:
                        if error.code == 400:
                            simulations.pop(match_id, None)
                        failures[match_id] = failures.get(match_id, 0) + 1
                        delay = backoff(failures[match_id], send_interval)
                        next_attempt[match_id] = time.monotonic() + delay
                        detail = f": {message}" if message else ""
                        print(f"Partido {match_id}: error HTTP {error.code}{detail}; reintento en {delay:g}s.", flush=True)
                except (URLError, TimeoutError, OSError) as error:
                    failures[match_id] = failures.get(match_id, 0) + 1
                    delay = backoff(failures[match_id], send_interval)
                    next_attempt[match_id] = time.monotonic() + delay
                    print(f"Partido {match_id}: error de red: {error.reason if isinstance(error, URLError) else error}; reintento en {delay:g}s.", flush=True)
        except HTTPError as error:
            if error.code in (401, 403):
                print("Secreto de seguimiento rechazado; esperando la detención del proceso.", flush=True)
                stop.wait()
                return
            wanted.clear()
            poll_failures += 1
            delay = backoff(poll_failures, poll_interval)
            next_poll = time.monotonic() + delay
            print(f"Error HTTP {error.code} consultando espectadores; reintento en {delay:g}s.", flush=True)
        stop.wait(0.1)


def main() -> int:
    parser = argparse.ArgumentParser(description="Simulador automático de posiciones.")
    parser.add_argument("--match-id", type=positive_int, help="Modo manual para un partido activo")
    args = parser.parse_args()
    try:
        client = Client(os.environ.get("TRACKING_BACKEND_URL", "http://localhost:3000/api"),
                        os.environ.get("TRACKING_SERVICE_TOKEN", ""))
        poll = finite_number("TRACKING_POLL_INTERVAL", "2")
        interval = finite_number("TRACKING_SEND_INTERVAL", "1")
        minimum = finite_number("TRACKING_COORDINATE_MIN", "0")
        maximum = finite_number("TRACKING_COORDINATE_MAX", "100")
        step = finite_number("TRACKING_STEP", "2")
        if poll <= 0 or interval <= 0 or step <= 0 or not 0 <= minimum < maximum <= 100:
            raise ValueError("Intervalos y paso deben ser positivos; el rango debe estar entre 0 y 100")
        stop = threading.Event()
        for signum in (signal.SIGINT, signal.SIGTERM):
            signal.signal(signum, lambda _signum, _frame: stop.set())
        run(client, stop, poll, interval, minimum, maximum, step, args.match_id)
        print("Simulador detenido.", flush=True)
        return 0
    except (ValueError, KeyError, TypeError) as error:
        print(f"Error de configuración o respuesta: {error}", flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
