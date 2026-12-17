"""Reduce the public Understat archive to the fields needed for the seven-group backtest."""
import csv
import io
import json
import math
import urllib.request
import zipfile
from pathlib import Path

source = "https://www.kaggle.com/api/v1/datasets/download/arkadiuszkaros/soccer-data-of-teams-players-and-shots-2018-2023"
root = Path(".scratch")
root.mkdir(exist_ok=True)
archive = root / "understat5.zip"
if not archive.exists():
    urllib.request.urlretrieve(source, archive)
leagues = {"EPL": "eng.1", "Serie A": "ita.1", "Ligue 1": "fra.1", "La liga": "esp.1", "Bundesliga": "ger.1"}
sides = {"h": "home", "a": "away"}


def rows(name):
    with data.open(name + ".csv") as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8"))


with zipfile.ZipFile(archive) as data:
    games = {}
    for row in rows("Matches"):
        key = row["id"]
        if key in games:
            raise ValueError("Duplicate match " + key)
        game = dict(id=key, day=row["date"][:10], season=int(row["season"]), home=row["h"], away=row["a"],
                    h=int(row["h_goals"]), a=int(row["a_goals"]))
        stats = {"xi": {"home": [], "away": []}}
        for short, side in sides.items():
            stats[side] = dict(ppda=float(row[short + "_ppda"]), remaining=int(row[short + "_shot"]),
                               xg=0, npxg=0, set=0, box=0)
        games[key] = dict(code=leagues[row["league"]], game=game, stats=stats)

    for row in rows("Rosters"):
        if row["position"] == "Sub":
            continue
        match, side = games[row["match_id"]], sides[row["h_a"]]
        if row["team_id"] != match["game"][side]:
            raise ValueError("Wrong team in lineup")
        match["stats"]["xi"][side].append(row["player_id"])

    seen = set()
    for row in rows("Shots"):
        if row["result"] == "OwnGoal":
            continue
        if row["id"] in seen:
            raise ValueError("Duplicate shot")
        seen.add(row["id"])
        group = games[row["match_id"]]["stats"][sides[row["h_a"]]]
        x, y, xg = (float(row[k]) for k in ["X", "Y", "xG"])
        if not all(0 <= v <= 1 for v in [x, y, xg]):
            raise ValueError("Invalid shot")
        group["remaining"] -= 1
        group["xg"] += xg
        if row["situation"] != "Penalty":
            group["npxg"] += xg
        if row["situation"] in ("SetPiece", "DirectFreekick", "FromCorner"):
            group["set"] += xg
        if x >= 1 - 16.5 / 105 and abs(y - .5) <= 20.16 / 68:
            group["box"] += 1

    for match in games.values():
        stats = match["stats"]
        if any(len(ids) != 11 or len(set(ids)) != 11 for ids in stats["xi"].values()):
            del stats["xi"]
        for side in sides.values():
            values = stats[side]
            if values.pop("remaining") != 0:
                stats[side] = {"ppda": values["ppda"]}
            if not math.isfinite(values["ppda"]) or values["ppda"] <= 0:
                del stats[side]["ppda"]

with (root / "understat5.json").open("w", encoding="utf8") as output:
    json.dump(list(games.values()), output, allow_nan=False, separators=(",", ":"))
print(len(games), "Understat fixtures")

