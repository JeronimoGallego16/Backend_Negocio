import argparse
import json
import math
import os
import random
import sys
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


def positive_interval(value: str) -> float:
    number = float(value)
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("must be a finite positive number")
    return number


def main() -> int:
    parser = argparse.ArgumentParser(description="Send random match positions to the business backend.")
    parser.add_argument("--url", required=True, help="Full spatial-positions ingestion URL")
    parser.add_argument("--match-id", type=positive_int, required=True)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--ball-id", type=positive_int)
    target.add_argument("--player-id", type=positive_int)
    parser.add_argument("--interval", type=positive_interval, default=1.0, help="Seconds between positions")
    args = parser.parse_args()

    url = urlparse(args.url)
    if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password:
        parser.error("--url must be an HTTP(S) URL")
    if url.scheme != "https" and url.hostname not in ("localhost", "127.0.0.1", "::1"):
        parser.error("non-local URLs must use HTTPS")
    token = os.environ.get("POSITION_TOKEN")
    if not token:
        parser.error("set POSITION_TOKEN in the environment")

    opener = build_opener(NoRedirect())
    try:
        while True:
            data = {
                "matchId": args.match_id,
                "x": round(random.uniform(0, 100), 2),
                "y": round(random.uniform(0, 100), 2),
            }
            data["ballId" if args.ball_id is not None else "playerId"] = (
                args.ball_id if args.ball_id is not None else args.player_id
            )
            request = Request(
                args.url,
                data=json.dumps(data).encode("utf-8"),
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
                method="POST",
            )
            try:
                with opener.open(request, timeout=5) as response:
                    print(f"Position sent: HTTP {response.status}, x={data['x']}, y={data['y']}", flush=True)
            except HTTPError as error:
                print(f"Backend rejected the position: HTTP {error.code}", file=sys.stderr)
                return 1
            except URLError as error:
                print(f"Could not reach the backend: {error.reason}", file=sys.stderr)
                return 1
            except TimeoutError:
                print("The backend did not respond before the timeout", file=sys.stderr)
                return 1
            time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nStopped.")
        return 0


if __name__ == "__main__":
    sys.exit(main())
