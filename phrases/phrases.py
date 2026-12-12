"""One plain sentence per answer, filled from lichess theme tags and the engine's line."""
import json
from pathlib import Path

import chess

T = json.loads((Path(__file__).resolve().parent / "table.json").read_text(encoding="utf-8"))
NAMES = {chess.PAWN: "pawn", chess.KNIGHT: "knight", chess.BISHOP: "bishop", chess.ROOK: "rook",
         chess.QUEEN: "queen", chess.KING: "king"}


def ordinal(n: int) -> str:
    return f"{n}{ {1: 'st', 2: 'nd', 3: 'rd'}.get(n if n < 20 else n % 10, 'th') }"


def pick_tag(tags: list[str]) -> str | None:
    norm = ["mate" if t.startswith("mateIn") else t for t in tags]
    for t in T["order"]:
        if t in norm:
            return t
    return None


def _san_line(board: chess.Board, ucis: list[str]) -> list[str]:
    b, out = board.copy(), []
    for u in ucis:
        m = chess.Move.from_uci(u)
        out.append(b.san(m))
        b.push(m)
    return out


def _ctx(p: dict, uci: str) -> dict:
    board = chess.Board(p["fen"])
    me = board.turn
    a = p["answers"][uci]
    move = chess.Move.from_uci(uci)
    best_cp = p["answers"][p["best"]]["cp"]
    pawns = (best_cp - a.get("cp", best_cp)) / 100
    c = {"move": board.san(move), "best": board.san(chess.Move.from_uci(p["best"])),
         "pawns": "a lot of" if pawns > 20 else f"{max(0.5, round(pawns * 2) / 2):g}"}
    after = board.copy()
    after.push(move)
    ref = a.get("refutation") or []
    if ref:
        line = _san_line(after, ref)
        c["reply"], c["line"] = line[0], " ".join(line)
        r = chess.Move.from_uci(ref[0])
        target = after.piece_at(r.to_square)
        c["square"] = chess.square_name(r.to_square)
        c["piece"] = NAMES[target.piece_type] if target else NAMES[after.piece_at(move.to_square).piece_type]
        b2 = after.copy()
        b2.push(r)
        hit = [s for s in b2.attacks(r.to_square) if b2.piece_at(s) and b2.piece_at(s).color == me
               and b2.piece_at(s).piece_type != chess.PAWN]
        c["targets"] = " and ".join(f"your {NAMES[b2.piece_at(s).piece_type]} on {chess.square_name(s)}" for s in hit) or "two pieces"
        pinned = [s for s in chess.SQUARES if b2.piece_at(s) and b2.piece_at(s).color == me and b2.is_pinned(me, s)]
        c["pin_line"] = None
        if pinned:
            s, k = pinned[0], b2.king(me)
            c["line"] = (f"{chess.FILE_NAMES[chess.square_file(s)]}-file" if chess.square_file(s) == chess.square_file(k)
                         else f"{ordinal(chess.square_rank(s) + 1)} rank" if chess.square_rank(s) == chess.square_rank(k)
                         else f"diagonal to your king on {chess.square_name(k)}")
            c["pin_line"] = c["line"]
    else:
        c.setdefault("piece", NAMES[board.piece_at(move.from_square).piece_type])
        c.setdefault("square", chess.square_name(move.to_square))
    return c


def phrase(p: dict, uci: str) -> str:
    a = p["answers"][uci]
    c = _ctx(p, uci)
    if a["ok"]:
        return T["ok_best"] if uci == p["best"] else T["ok_other"].format(**c)
    tag = pick_tag(a.get("tags", []))
    if tag == "pin" and not c.get("pin_line"):
        tag = None                      # no pin on the board right after the reply: don't print the move list
    if tag and tag in T["wrong"] and a.get("refutation"):
        try:
            return T["wrong"][tag].format(**c)
        except KeyError:
            pass
    return T["fallback"].format(**c) if a["loss"] >= 0.2 else T["small"].format(**c)


def _best_phrase(p: dict) -> str:
    board = chess.Board(p["fen"])
    m = chess.Move.from_uci(p["best"])
    best = board.san(m)
    if p["kind"] != "missed":
        return T["best_avoid"].format(best=best)
    tag = pick_tag(p.get("tags", [])) or "default"
    victim = board.piece_at(m.to_square)
    reason = T["reasons"].get(tag, T["reasons"]["default"]).format(
        piece=NAMES[victim.piece_type] if victim else "piece", square=chess.square_name(m.to_square))
    return T["best_missed"].format(best=best, reason=reason)


def attach(p: dict) -> dict:
    for u, a in p["answers"].items():
        a["phrase"] = phrase(p, u)
    p["best_phrase"] = _best_phrase(p)
    return p
