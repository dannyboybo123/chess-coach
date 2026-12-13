"""The nightly check of his new games (13 Dec 2026): did he stay in his opening lines, did he keep a +3 position,
which puzzle themes his mistakes had. Written to site/data/checks.json; the page (site/day.js) turns it into
tomorrow's drills, and the Progress page compares before and after the drills began."""
import datetime as dt

UP3 = 300


def opening_check(moves: list, color: str, lines: list) -> dict | None:
    """the line(s) of his colour the game followed longest (at least two plies); left = he was the one to leave it."""
    best, common = [], 0
    for line in lines:
        if line["side"] != color:
            continue
        n = 0
        for a, b in zip(moves, line["moves"]):
            if a != b:
                break
            n += 1
        if n > common:
            best, common = [line], n
        elif n == common and n:
            best.append(line)
    if common < 2:
        return None
    his = (common % 2 == 0) == (color == "w")
    left = [l for l in best if common < len(l["moves"]) and common < len(moves) and his]
    if left:
        return {"lines": [l["id"] for l in left], "left": True, "ply": common, "played": moves[common]}
    return {"lines": [l["id"] for l in best], "left": False, "ply": common}


def game_check(g, after: list | None, tags: list, drops: int, lines: list, themes: set) -> dict:
    """one row per game; after = cp from White's side after each move (None: no scores, up3 unknown)."""
    sign = 1 if g.color == "w" else -1
    up3 = None if not after else any(cp is not None and sign * cp >= UP3 for cp in after)
    return {"site": g.site, "id": g.id, "ms": g.played_ms,
            "date": dt.datetime.fromtimestamp(g.played_ms / 1000).strftime("%Y-%m-%d"),
            "won": g.won, "drops": drops, "up3": up3,
            "opening": opening_check(g.pgn_moves, g.color, lines),
            "tags": sorted({t for t in tags if t in themes})}


def merge_checks(old: list, new: list, oldest_ms: int) -> list:
    rows = {(r["site"], r["id"]): r for r in old}
    rows.update({(r["site"], r["id"]): r for r in new})
    return sorted((r for r in rows.values() if r["ms"] >= oldest_ms), key=lambda r: r["ms"])
