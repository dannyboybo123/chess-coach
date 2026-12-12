"""Summarise both accounts: dates, ratings, results, how games end, openings, blunders, tilt."""
import json, os, re, collections, datetime as dt, statistics as st

D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
CC_USER, LI_USER = "odin_valkiri123", "danielzakharov97"
rows = []  # one dict per game, both sites

for g in json.load(open(os.path.join(D, "chesscom.json"), encoding="utf-8")):
    if g.get("rules") != "chess":
        continue
    me_white = g["white"]["username"].lower() == CC_USER
    me, op = (g["white"], g["black"]) if me_white else (g["black"], g["white"])
    r = me["result"]
    res = "W" if r == "win" else ("D" if r in ("agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient") else "L")
    how = op["result"] if res == "W" else r
    pgn = g.get("pgn", "")
    eco = re.search(r'\[ECOUrl "[^"]*/openings/([^"]+)"\]', pgn)
    moves = len(re.findall(r"\d+\.\s", pgn.split("\n\n")[-1])) if pgn else 0
    acc = g.get("accuracies", {}).get("white" if me_white else "black")
    rows.append(dict(site="cc", t=dt.datetime.fromtimestamp(g["end_time"]), speed=g["time_class"], res=res, how=how,
                     rating=me["rating"], opp=op["rating"], color="w" if me_white else "b",
                     opening=(eco.group(1) if eco else "?").split("-")[0:3], moves=moves, acc=acc, rated=g.get("rated")))

for g in json.load(open(os.path.join(D, "lichess.json"), encoding="utf-8")):
    if g.get("variant") != "standard":
        continue
    pl = g["players"]
    me_white = pl["white"].get("user", {}).get("id") == LI_USER
    me, op = (pl["white"], pl["black"]) if me_white else (pl["black"], pl["white"])
    col = "white" if me_white else "black"
    w = g.get("winner")
    res = "D" if not w else ("W" if w == col else "L")
    an = me.get("analysis")
    rows.append(dict(site="li", t=dt.datetime.fromtimestamp(g["createdAt"] / 1000), speed=g["speed"], res=res,
                     how=g["status"], rating=me.get("rating"), opp=op.get("rating"), color=col[0],
                     opening=[g.get("opening", {}).get("name", "?")], moves=(len(g.get("moves", "").split()) + 1) // 2,
                     acc=(an or {}).get("accuracy"), an=an, rated=g.get("rated")))

rows.sort(key=lambda r: r["t"])
out = []
p = out.append


def pct(a, b):
    return f"{100 * a / b:.0f}%" if b else "-"


for site in ("cc", "li"):
    R = [r for r in rows if r["site"] == site]
    p(f"\n===== {site}  games={len(R)}  first={R[0]['t']:%Y-%m-%d}  last={R[-1]['t']:%Y-%m-%d}")
    # per year x speed
    by = collections.defaultdict(list)
    for r in R:
        by[(r["t"].year, r["speed"])].append(r)
    p("year speed  n  W/D/L  rating start->end (min-max)")
    for k in sorted(by):
        g = by[k]
        rt = [x["rating"] for x in g if x["rating"] and x["rated"]]
        c = collections.Counter(x["res"] for x in g)
        p(f"{k[0]} {k[1]:<14} {len(g):>5}  {pct(c['W'], len(g))}/{pct(c['D'], len(g))}/{pct(c['L'], len(g))}  "
          + (f"{rt[0]}->{rt[-1]} ({min(rt)}-{max(rt)})" if rt else ""))
    # months active
    m = collections.Counter(r["t"].strftime("%Y-%m") for r in R)
    p("busiest months: " + ", ".join(f"{k}:{v}" for k, v in m.most_common(8)))
    p("last 12 active months: " + ", ".join(f"{k}:{m[k]}" for k in sorted(m)[-12:]))
    # how losses end
    L = [r for r in R if r["res"] == "L"]
    p("losses by: " + ", ".join(f"{k}:{pct(v, len(L))}" for k, v in collections.Counter(r["how"] for r in L).most_common(6)))
    p(f"median moves in a loss: {st.median([r['moves'] for r in L]) if L else '-'};  losses before move 20: {pct(sum(r['moves'] < 20 for r in L), len(L))}")
    # colour
    for c in "wb":
        g = [r for r in R if r["color"] == c]
        p(f"as {c}: {len(g)} games, score {pct(sum(r['res'] == 'W' for r in g) + 0.5 * sum(r['res'] == 'D' for r in g), len(g))}")
    # openings
    oc = collections.Counter(" ".join(r["opening"])[:45] for r in R)
    p("top openings (score): " + "; ".join(
        f"{k} {v} ({pct(sum((r['res'] == 'W') + 0.5 * (r['res'] == 'D') for r in R if ' '.join(r['opening'])[:45] == k), v)})"
        for k, v in oc.most_common(8)))
    # accuracy
    A = [(r["t"], r["acc"]) for r in R if r["acc"]]
    if A:
        p(f"games with accuracy: {len(A)}; median {st.median(a for _, a in A):.0f}; "
          + "by year " + ", ".join(f"{y}:{st.median(a for t, a in A if t.year == y):.0f}(n{sum(t.year == y for t, _ in A)})"
                                   for y in sorted({t.year for t, _ in A})))
    # tilt: result after a loss vs after a win within the same session (<30 min gap)
    after = collections.defaultdict(collections.Counter)
    streak_len = []
    for a, b in zip(R, R[1:]):
        if (b["t"] - a["t"]).total_seconds() < 1800 and a["speed"] == b["speed"]:
            after[a["res"]][b["res"]] += 1
    for k in "WL":
        c = after[k]
        n = sum(c.values())
        p(f"next game after a {k} (same session): n={n} win {pct(c['W'], n)} loss {pct(c['L'], n)}")
    # session length effect
    sess, cur = [], [R[0]]
    for a, b in zip(R, R[1:]):
        if (b["t"] - a["t"]).total_seconds() < 1800:
            cur.append(b)
        else:
            sess.append(cur); cur = [b]
    sess.append(cur)
    for lo, hi in ((1, 3), (4, 8), (9, 15), (16, 999)):
        g = [r for s in sess for i, r in enumerate(s, 1) if lo <= i <= hi]
        p(f"game #{lo}-{hi} of a session: n={len(g)} win {pct(sum(r['res'] == 'W' for r in g), len(g))}")
    p(f"sessions: {len(sess)}, median games/session {st.median(len(s) for s in sess)}, longest {max(len(s) for s in sess)}")
    # hour of day
    hb = collections.defaultdict(list)
    for r in R:
        hb[r["t"].hour // 3 * 3].append(r)
    p("by hour (start, n, win%): " + ", ".join(f"{h:02d}h:{len(g)}:{pct(sum(r['res'] == 'W' for r in g), len(g))}" for h, g in sorted(hb.items())))
    # rating gap
    for lab, f in (("vs stronger(+100)", lambda r: r["opp"] - r["rating"] > 100), ("vs equal", lambda r: abs(r["opp"] - r["rating"]) <= 100), ("vs weaker(-100)", lambda r: r["rating"] - r["opp"] > 100)):
        g = [r for r in R if r["opp"] and r["rating"] and f(r)]
        p(f"{lab}: n={len(g)} win {pct(sum(r['res'] == 'W' for r in g), len(g))}")

# lichess analysed games: blunders by phase
an = [r for r in rows if r["site"] == "li" and r.get("an")]
if an:
    tot = collections.Counter(k for r in an for k in ("inaccuracy", "mistake", "blunder") for _ in range(r["an"].get(k, 0)))
    p(f"\nlichess analysed games: {len(an)}; per game inacc {tot['inaccuracy'] / len(an):.1f}, mistakes {tot['mistake'] / len(an):.1f}, blunders {tot['blunder'] / len(an):.1f}; ACPL median {st.median(r['an'].get('acpl', 0) for r in an)}")
    yrs = sorted({r['t'].year for r in an})
    p("ACPL by year: " + ", ".join(f"{y}:{st.median(r['an'].get('acpl', 0) for r in an if r['t'].year == y)}(n{sum(r['t'].year == y for r in an)})" for y in yrs))

open(os.path.join(D, "summary.txt"), "w", encoding="utf-8").write("\n".join(out))
print("\n".join(out))
