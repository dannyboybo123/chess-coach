"""Download all public games of the two accounts into Projects/chess/data/."""
import json, os, urllib.request

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "personal-chess-study-script"}


def get(url, accept=None):
    h = dict(UA)
    if accept:
        h["Accept"] = accept
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=120) as r:
        return r.read().decode("utf-8")


# chess.com
cc = []
arch = json.loads(get("https://api.chess.com/pub/player/odin_valkiri123/games/archives"))["archives"]
for a in arch:
    cc += json.loads(get(a))["games"]
json.dump(cc, open(os.path.join(OUT, "chesscom.json"), "w", encoding="utf-8"))
print("chess.com games:", len(cc))

# lichess (ndjson, with evals and accuracy where analysed)
nd = get("https://lichess.org/api/games/user/danielzakharov97?evals=true&accuracy=true&opening=true&clocks=false",
         accept="application/x-ndjson")
li = [json.loads(l) for l in nd.splitlines() if l.strip()]
json.dump(li, open(os.path.join(OUT, "lichess.json"), "w", encoding="utf-8"))
print("lichess games:", len(li))
