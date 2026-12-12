"""Classify his mistakes/blunders in engine-analysed lichess games."""
import json, os, collections, chess

D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
ME = "danielzakharov97"
V = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}


def ev(a, white):
    """eval in pawns from his side; mate = +-20."""
    e = a["eval"] / 100 if "eval" in a else (20 if a["mate"] > 0 else -20)
    return e if white else -e


def loose(board, color):
    """his pieces (not pawns/king) that are attacked and either undefended or attacked by a cheaper piece."""
    out = []
    for sq, pc in board.piece_map().items():
        if pc.color != color or pc.piece_type in (chess.KING, chess.PAWN):
            continue
        att = board.attackers(not color, sq)
        if not att:
            continue
        cheapest = min(V[board.piece_at(s).piece_type] for s in att)
        if not board.attackers(color, sq) or cheapest < V[pc.piece_type]:
            out.append((sq, pc))
    return out


kinds = collections.Counter()
phase = collections.Counter()
thrown = games = 0
missed_free = 0
for g in json.load(open(os.path.join(D, "lichess.json"), encoding="utf-8")):
    an = g.get("analysis")
    if not an or g.get("variant") != "standard":
        continue
    white = g["players"]["white"].get("user", {}).get("id") == ME
    color = chess.WHITE if white else chess.BLACK
    games += 1
    b = chess.Board()
    moves = g["moves"].split()
    best_seen = -99
    for i, san in enumerate(moves):
        if i >= len(an):
            break
        mine = (i % 2 == 0) == white
        before = b.copy()
        move = b.push_san(san)
        if mine:
            best_seen = max(best_seen, ev(an[i], white))
        j = an[i].get("judgment", {}).get("name")
        if not mine or j not in ("Blunder", "Mistake"):
            continue
        mv_no = i // 2 + 1
        phase["opening(1-12)" if mv_no <= 12 else "middlegame(13-30)" if mv_no <= 30 else "endgame-ish(31+)"] += 1
        # did he miss a free capture? (best move was a capture of a loose enemy piece)
        best = an[i].get("best")
        if best:
            bm = chess.Move.from_uci(best)
            if before.is_capture(bm) and bm.to_square in [s for s, _ in loose(before, not color)]:
                missed_free += 1
        old = {s for s, _ in loose(before, color)}
        now = loose(b, color)
        moved_to = move.to_square
        if any(s == moved_to for s, _ in now):
            kinds["moved a piece onto an attacked square (hung it)"] += 1
        elif any(s in old for s, _ in now):
            kinds["left a piece that was already attacked (ignored the threat)"] += 1
        elif now:
            kinds["uncovered another piece (it became hanging)"] += 1
        else:
            kinds["deeper tactic / bad plan (nothing simply hanging)"] += 1
    final = g.get("winner")
    if best_seen >= 3 and final and (final == "white") != white:
        thrown += 1

n = sum(kinds.values())
print(f"analysed games: {games}; his mistakes+blunders: {n}  ({n / games:.1f} per game)")
for k, v in kinds.most_common():
    print(f"  {v / n:5.0%}  {k}")
print("by phase:", ", ".join(f"{k} {v / n:.0%}" for k, v in phase.items()))
print(f"times his best move was simply taking a loose enemy piece and he didn't: {missed_free} ({missed_free / n:.0%} of his errors)")
print(f"games he was +3 or better at some point and still lost: {thrown} of {games} ({thrown / games:.0%})")
