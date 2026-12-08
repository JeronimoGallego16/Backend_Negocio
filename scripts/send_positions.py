import argparse
from decimal import Decimal, ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_EVEN
import json
import math
import os
import random
import re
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


class CoordinateUnavailable(ValueError):
    pass


class Simulation:
    def __init__(self, match_id: int, snapshot: dict, minimum: float, maximum: float, step: float):
        self.match_id = match_id
        self.minimum = minimum
        self.maximum = maximum
        self.step = step
        self.positions = {}
        self.targets = []
        self.slots = {}
        self.player_teams = {}
        self.teams = []
        self.football = False
        self.possession = (None, None, 0)
        self.pending_possession = None
        self.reconcile(snapshot)
        self.next_send = 0.0
        self.next_roster = 0.0

    def coordinate(self, desired: float, previous: float | None = None) -> float:
        lower = Decimal(str(self.minimum))
        upper = Decimal(str(self.maximum))
        if previous is not None:
            current = Decimal(str(previous))
            step = Decimal(str(self.step))
            lower = max(lower, current - step)
            upper = min(upper, current + step)
        low_cent = int((lower * 100).to_integral_value(rounding=ROUND_CEILING))
        high_cent = int((upper * 100).to_integral_value(rounding=ROUND_FLOOR))
        if low_cent > high_cent:
            raise CoordinateUnavailable("no existe una coordenada con dos decimales dentro del rango y del paso máximo")
        cent = int((Decimal(str(desired)) * 100).to_integral_value(rounding=ROUND_HALF_EVEN))
        return float(Decimal(max(low_cent, min(high_cent, cent))) / 100)

    def anchor(self, player_id: int) -> tuple[float, float]:
        formation = (
            (0.10, 0.50), (0.28, 0.15), (0.28, 0.38), (0.28, 0.62), (0.28, 0.85),
            (0.49, 0.20), (0.49, 0.50), (0.49, 0.80),
            (0.70, 0.25), (0.70, 0.50), (0.70, 0.75),
        )
        team_id = self.player_teams[player_id]
        slot = self.slots[(team_id, player_id)]
        x, y = formation[slot % len(formation)]
        if slot >= len(formation):
            y = max(0.05, min(0.95, y + 0.04 * ((slot // len(formation)) % 5 - 2)))
        if team_id == self.teams[1]:
            x = 1 - x
        span = self.maximum - self.minimum
        return self.minimum + x * span, self.minimum + y * span

    def reconcile(self, snapshot: dict, resync: bool = False) -> None:
        football = bool(re.search(r"f[uú]tbol|football|soccer", snapshot["sport"]["name"], re.IGNORECASE))
        teams = [team["teamId"] for team in snapshot["teams"]]
        player_teams = {player["playerId"]: player["teamId"] for player in snapshot["players"]}
        if len(teams) != 2 or any(team not in teams for team in player_teams.values()):
            raise ValueError("El snapshot contiene equipos de seguimiento inválidos")
        if self.football != football or self.teams != teams:
            self.slots.clear()
            self.possession = (None, None, 0)
        self.football = football
        self.teams = teams
        self.player_teams = player_teams
        active_slots = {(team, player) for player, team in player_teams.items()}
        self.slots = {key: slot for key, slot in self.slots.items() if key in active_slots}
        if football:
            for team in teams:
                used = {slot for (slot_team, _), slot in self.slots.items() if slot_team == team}
                for player in sorted(player for player, player_team in player_teams.items() if player_team == team):
                    if (team, player) not in self.slots:
                        slot = next(index for index in range(len(used) + 1) if index not in used)
                        self.slots[(team, player)] = slot
                        used.add(slot)
        targets = [("playerId", player["playerId"]) for player in snapshot["players"]]
        targets.append(("ballId", snapshot["ball"]["ballId"]))
        saved = {}
        for position in snapshot["positions"]:
            key = ("playerId", position["playerId"]) if position["playerId"] is not None else (
                "ballId", position["ballId"])
            saved[key] = (float(position["x"]), float(position["y"]))
        updated = {}
        for target in targets:
            if resync and target in saved:
                updated[target] = saved[target]
            elif target in self.positions:
                updated[target] = self.positions[target]
            elif target in saved:
                updated[target] = saved[target]
            else:
                if football and target[0] == "playerId":
                    x, y = self.anchor(target[1])
                elif football and updated:
                    x, y = next(iter(updated.values()))
                else:
                    x = random.uniform(self.minimum, self.maximum)
                    y = random.uniform(self.minimum, self.maximum)
                updated[target] = (self.coordinate(x), self.coordinate(y))
        self.targets = targets
        self.positions = updated
        carrier, receiver, _ = self.possession
        if resync or carrier not in player_teams or (receiver is not None and receiver not in player_teams):
            self.possession = (None, None, 0)
        self.pending_possession = None

    def move(self, current: tuple[float, float], target: tuple[float, float]) -> tuple[float, float]:
        result = []
        for value, destination in zip(current, target):
            desired = value + max(-self.step, min(self.step, destination - value))
            result.append(self.coordinate(desired, value))
        return result[0], result[1]

    def football_batch(self) -> dict:
        players = [target[1] for target in self.targets if target[0] == "playerId"]
        ball = next(target for target in self.targets if target[0] == "ballId")
        if not players:
            return self.random_batch()
        ball_position = self.positions[ball]
        player_positions = {player: self.positions[("playerId", player)] for player in players}
        distance = math.dist
        capture_distance = max(0.01, (self.maximum - self.minimum) * 0.025)
        carrier, receiver, age = self.possession
        if carrier not in player_positions:
            carrier, receiver, age = None, None, 0
        if receiver not in player_positions:
            receiver = None
        if carrier is not None and receiver is None and distance(player_positions[carrier], ball_position) > capture_distance:
            carrier, age = None, 0
        nearest = min(players, key=lambda player: (distance(player_positions[player], ball_position), player))
        if carrier is None and distance(player_positions[nearest], ball_position) <= capture_distance:
            carrier, age = nearest, 0
        attacking_team = self.player_teams[carrier] if carrier is not None else self.player_teams[nearest]
        direction = 1 if attacking_team == self.teams[0] else -1
        span = self.maximum - self.minimum
        attack_end = self.minimum + span * (0.9 if direction == 1 else 0.1)
        if carrier is not None and receiver is None and age >= 8:
            teammates = [player for player in players if player != carrier and self.player_teams[player] == attacking_team]
            forward = [player for player in teammates
                       if direction * (player_positions[player][0] - player_positions[carrier][0]) > span * 0.02]
            if forward:
                receiver = random.choice(forward)
            elif teammates and direction * (attack_end - player_positions[carrier][0]) <= span * 0.08:
                receiver = random.choice(teammates)

        pressing = None
        opponents = [player for player in players if self.player_teams[player] != attacking_team]
        if carrier is not None and opponents and direction * (attack_end - ball_position[0]) <= span * 0.25:
            closest = min(opponents, key=lambda player: (distance(player_positions[player], ball_position), player))
            if distance(player_positions[closest], ball_position) <= span * 0.12:
                pressing = closest

        jitter = min(self.step * 0.12, span * 0.005)
        next_players = {}
        for player in players:
            current = player_positions[player]
            if player == receiver:
                advance = max(0, min(self.step * 0.5, direction * (attack_end - current[0])))
                goal = (current[0] + direction * advance, current[1])
            elif (carrier is None and player == nearest) or player == pressing:
                goal = ball_position
            else:
                anchor_x, anchor_y = self.anchor(player)
                player_direction = 1 if self.player_teams[player] == self.teams[0] else -1
                bias = player_direction * span * (0.06 if self.player_teams[player] == attacking_team else -0.04)
                if player == carrier and receiver is None:
                    goal_x = attack_end
                elif carrier is not None and self.player_teams[player] == attacking_team:
                    formation_offset = anchor_x - self.anchor(carrier)[0]
                    goal_x = ball_position[0] + max(-span * 0.25, min(span * 0.25, formation_offset)) + bias
                else:
                    goal_x = anchor_x + bias + (ball_position[0] - anchor_x) * 0.5
                goal_y = anchor_y + (ball_position[1] - anchor_y) * 0.12
                separation = span * 0.035
                for other in players:
                    if other == player:
                        continue
                    dx = current[0] - player_positions[other][0]
                    dy = current[1] - player_positions[other][1]
                    apart = math.hypot(dx, dy)
                    if apart < separation:
                        if apart == 0:
                            dx, dy, apart = (1 if player < other else -1), 0, 1
                        strength = (separation - min(apart, separation)) * 0.5
                        goal_x += dx / apart * strength
                        goal_y += dy / apart * strength
                goal = (goal_x + random.uniform(-jitter, jitter),
                        goal_y + random.uniform(-jitter, jitter))
            next_players[player] = self.move(current, goal)

        ball_goal = next_players[receiver] if receiver is not None else (
            next_players[carrier] if carrier is not None else ball_position)
        next_ball = self.move(ball_position, ball_goal)
        if receiver is not None and distance(next_ball, next_players[receiver]) <= capture_distance:
            carrier, receiver, age = receiver, None, 0
        if carrier is not None:
            opponents = [player for player in players if self.player_teams[player] != self.player_teams[carrier]]
            if opponents:
                opponent = min(opponents, key=lambda player: (distance(next_players[player], next_ball), player))
                opponent_distance = distance(next_players[opponent], next_ball)
                if (opponent_distance < capture_distance
                        and (opponent_distance < distance(next_players[carrier], next_ball)
                             or (opponent == pressing and opponent_distance <= capture_distance * 0.5))):
                    carrier, receiver, age = opponent, None, 0
            age += 1
        self.pending_possession = (carrier, receiver, age)
        return {"positions": [
            {"matchId": self.match_id, "playerId": player, "x": next_players[player][0], "y": next_players[player][1]}
            for player in players
        ] + [{"matchId": self.match_id, "ballId": ball[1], "x": next_ball[0], "y": next_ball[1]}]}

    def random_batch(self) -> dict:
        positions = []
        max_step = min(self.step, self.maximum - self.minimum)
        for target in self.targets:
            x, y = self.positions[target]
            x = self.coordinate(x + random.uniform(-max_step, max_step), x)
            y = self.coordinate(y + random.uniform(-max_step, max_step), y)
            positions.append({"matchId": self.match_id, target[0]: target[1], "x": x, "y": y})
        return {"positions": positions}

    def batch(self) -> dict:
        self.pending_possession = None
        return self.football_batch() if self.football else self.random_batch()

    def accepted(self, batch: dict) -> None:
        for position in batch["positions"]:
            key = ("playerId", position["playerId"]) if "playerId" in position else (
                "ballId", position["ballId"])
            self.positions[key] = (position["x"], position["y"])
        if self.pending_possession is not None:
            self.possession = self.pending_possession
        self.pending_possession = None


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
    needs_sync: set[int] = set()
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
                    needs_sync.discard(match_id)
                    print(f"Partido {match_id}: simulación pausada.", flush=True)

            for match_id in wanted - blocked:
                if now < next_attempt.get(match_id, 0):
                    continue
                simulation = simulations.get(match_id)
                posting = False
                try:
                    if simulation is None or now >= simulation.next_roster or match_id in needs_sync:
                        snapshot, status = client.request(f"/internal/tracking/matches/{match_id}/prepare", {})
                        if simulation is None:
                            simulation = Simulation(match_id, snapshot, minimum, maximum, step)
                            simulations[match_id] = simulation
                            print(f"Partido {match_id}: simulación iniciada (HTTP {status}).", flush=True)
                        else:
                            simulation.reconcile(snapshot, resync=match_id in needs_sync)
                        needs_sync.discard(match_id)
                        simulation.next_roster = time.monotonic() + poll_interval
                    if now >= simulation.next_send:
                        batch = simulation.batch()
                        posting = True
                        _, status = client.request("/spatial-positions/batch", batch)
                        posting = False
                        simulation.accepted(batch)
                        simulation.next_send = time.monotonic() + send_interval
                        print(f"Partido {match_id}: {len(batch['positions'])} posiciones, HTTP {status}.", flush=True)
                    failures.pop(match_id, None)
                    next_attempt.pop(match_id, None)
                except CoordinateUnavailable as error:
                    needs_sync.add(match_id)
                    next_attempt[match_id] = time.monotonic() + send_interval
                    print(f"Advertencia: partido {match_id} en espera: {error}.", flush=True)
                except HTTPError as error:
                    if error.code in (401, 403):
                        raise
                    message = error_message(error).replace(client.secret, "[redacted]") if isinstance(client, Client) else error_message(error)
                    if error.code == 400 and message == "Positions can only be recorded for an active match":
                        simulations.pop(match_id, None)
                        needs_sync.discard(match_id)
                        blocked.add(match_id)
                        print(f"Partido {match_id}: ya no está activo; simulación detenida.", flush=True)
                        if manual_match is not None:
                            return
                    else:
                        if error.code == 400:
                            simulations.pop(match_id, None)
                            needs_sync.discard(match_id)
                        elif posting:
                            needs_sync.add(match_id)
                        failures[match_id] = failures.get(match_id, 0) + 1
                        delay = backoff(failures[match_id], send_interval)
                        next_attempt[match_id] = time.monotonic() + delay
                        detail = f": {message}" if message else ""
                        print(f"Partido {match_id}: error HTTP {error.code}{detail}; reintento en {delay:g}s.", flush=True)
                except (URLError, TimeoutError, OSError) as error:
                    if posting:
                        needs_sync.add(match_id)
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
