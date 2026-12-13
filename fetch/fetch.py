"""Download his new games from lichess and chess.com (public APIs, no sign-in)."""
import argparse
import datetime as dt
import io
import json
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import chess.pgn

LI_USER, CC_USER = "danielzakharov97", "odin_valkiri123"
UA = {"User-Agent": "personal-chess-study-script"}
STATE = Path(__file__).resolve().parent.parent / "data" / "state.json"
SKIP_STATUS = {"aborted", "noStart", "created", "started", "unknownFinish", "cheat"}


@dataclass
class Game:
    site: str
    id: str
    played_ms: int
    color: str              # "w" or "b": his side
    pgn_moves: list         # SAN
    speed: str
    lichess_evals: list | None
    url: str
    rating: int | None = None   # his rating in that game
    won: bool | None = None     # False for a loss or a draw


def normalise_lichess(o: dict) -> Game | None:
    if o.get("variant") != "standard" or o.get("status") in SKIP_STATUS or o.get("speed") == "correspondence":
        return None
    moves = o.get("moves", "").split()
    if not moves:
        return None
    white = o["players"]["white"].get("user", {}).get("id") == LI_USER
    me = o["players"]["white" if white else "black"]
    return Game("lichess", o["id"], o["createdAt"], "w" if white else "b", moves, o["speed"],
                o.get("analysis") or None, f"https://lichess.org/{o['id']}", me.get("rating"),
                o.get("winner") == ("white" if white else "black"))


def normalise_chesscom(o: dict, user: str = CC_USER) -> Game | None:
    if o.get("rules") != "chess" or o.get("time_class") == "daily" or not o.get("pgn"):
        return None
    pg = chess.pgn.read_game(io.StringIO(o["pgn"]))
    if pg is None:
        return None
    board, moves = pg.board(), []
    for mv in pg.mainline_moves():
        moves.append(board.san(mv))
        board.push(mv)
    if not moves:
        return None
    white = o["white"]["username"].lower() == user.lower()
    return Game("chesscom", o["url"].rsplit("/", 1)[-1], o["end_time"] * 1000, "w" if white else "b", moves,
                o["time_class"], None, o["url"], o["white" if white else "black"].get("rating"),
                o["white" if white else "black"].get("result") == "win")


def _get(url: str, accept: str | None = None) -> str:
    h = dict(UA, **({"Accept": accept} if accept else {}))
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=120) as r:
        return r.read().decode("utf-8")


def fetch_new(since: dict | int) -> list[Game]:
    """games after each site's last seen time: {"lichess": ms, "chesscom": ms} (an int means both)."""
    if isinstance(since, int):
        since = {"lichess": since, "chesscom": since}
    out: list[Game] = []
    nd = _get(f"https://lichess.org/api/games/user/{LI_USER}?since={since['lichess'] + 1}&evals=true&moves=true",
              "application/x-ndjson")
    out += [g for g in (normalise_lichess(json.loads(l)) for l in nd.splitlines() if l.strip()) if g]
    since_ms = since["chesscom"]
    first = dt.datetime.fromtimestamp(since_ms / 1000).strftime("%Y/%m")
    archives = json.loads(_get(f"https://api.chess.com/pub/player/{CC_USER}/games/archives"))["archives"]
    for a in archives:
        if a[-7:] >= first:
            out += [g for g in (normalise_chesscom(x) for x in json.loads(_get(a))["games"]) if g and g.played_ms > since_ms]
    return sorted(out, key=lambda g: g.played_ms)


def load_state() -> int:
    return json.loads(STATE.read_text())["last_ms"] if STATE.exists() else 0


def save_state(last_ms: int) -> None:
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps({"last_ms": last_ms}))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", help="YYYY-MM-DD")
    a = ap.parse_args()
    since = int(dt.datetime.fromisoformat(a.since).timestamp() * 1000) if a.since else load_state()
    games = fetch_new(since)
    print(len(games), "new games", {s: sum(g.site == s for g in games) for s in ("lichess", "chesscom")})
