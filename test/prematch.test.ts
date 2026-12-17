import { test } from "node:test"
import assert from "node:assert/strict"
import { average, insights, selectedGames, type PreviousGame } from "../lib/prematch"
import { archivedXg, parseArchive } from "../lib/server/xg-archive"

const games: PreviousGame[] = [
  {
    id: "1",
    day: "2026-08-23",
    opponent: "A",
    home: true,
    current: true,
    xg: 0,
    conceded: 0,
    xga: 1.5,
    box: 4,
  },
  { id: "2", day: "2026-08-15", opponent: "B", home: false, current: true, box: 3 },
  {
    id: "3",
    day: "2026-05-24",
    opponent: "C",
    home: true,
    current: false,
    xg: 2,
    conceded: 0,
    xga: 1.2,
    box: 5,
  },
]
test("Venue compares only this season, while recent form crosses the season break", () => {
  assert.deepEqual(selectedGames(games, "home", "venue"), [games[0]])
  assert.deepEqual(selectedGames(games, "away", "venue"), [games[1]])
  assert.deepEqual(selectedGames(games, "home", "season"), games.slice(0, 2))
  const history = [...games, ...games, ...games, ...games]
  for (const n of ["5", "10"] as const)
    assert.deepEqual(selectedGames(history, "away", n), history.slice(0, Number(n)))
})
test("A missing observation has no weight, a recorded zero does, PPDA pools the underlying counts", () => {
  assert.deepEqual(average(games, "xg"), { n: 2, value: 1 })
  assert.equal(average(games, "npxg"), undefined)
  assert.deepEqual(
    average(games, "ppda", { "1": { passes: 80, actions: 10 }, "3": { passes: 220, actions: 20 } }),
    { value: 10, n: 2 },
  )
  assert.equal(average(games, "ppda", { "1": { passes: 10, actions: 0 } }), undefined)
})
test("Require enough evidence for tactical notes and compare pressing on the matched sample", () => {
  const home = { name: "Home", games },
    away = { name: "Away", games: [] }
  assert.deepEqual(insights({ home, away }, "season"), [])
  assert.match(insights({ home, away }, "5").join(" "), /4,00 cú sút trong vòng cấm/)
  const sample = games.map((g) => ({ ...g, xga: g.xga ?? 0.2, wins: 3 }))
  const pressure = Object.fromEntries(games.map((g) => [g.id, { passes: 100, actions: 10 }]))
  const data = {
    home: { ...home, games: sample },
    away: { ...away, games: sample.map((g) => ({ ...g, wins: 5 })) },
  }
  const notes = insights(data, "5", {
    home: pressure,
    away: { ...pressure, "1": { passes: 160, actions: 10 } },
  }).join(" ")
  assert.match(notes, /2\/2 trận giữ sạch lưới/)
  assert.match(notes, /Home có PPDA thấp hơn Away.*thấp hơn \(3,00 so với 5,00/)
  assert.doesNotMatch(insights(data, "5", { home: pressure, away: {} }).join(" "), /PPDA/)
})
test("Archive requires a unique league, date, team and score match published before kickoff day", () => {
  const header =
    "match_id,match_date,season_year,league_code,league,country,round,home_team,away_team,home_score,away_score,half_home_score,half_away_score,xg_home,xg_away"
  const row =
    "QXC-2d490cdcb3,2026-11-08,2026,QXC-LG-66a6cf07,Premier League,England,Regular Season - 10,Manchester United,Aston Villa,4,4,2,2,3.63,2.94"
  const game = {
    id: "1",
    day: "2026-11-08",
    season: 2026,
    home: "a",
    away: "b",
    homeName: "Manchester United",
    awayName: "Aston Villa",
    h: 4,
    a: 4,
  }
  const index = parseArchive([header, row].join("\n"))
  const day = "2026-12-09"
  assert.deepEqual(archivedXg(index, "eng.1", game, day), { home: 3.63, away: 2.94 })
  assert.equal(archivedXg(index, "eng.1", game, "2026-12-08"), undefined)
  assert.equal(archivedXg(index, "eng.1", { ...game, h: 3 }, day), undefined)
  assert.equal(archivedXg(index, "eng.1", { ...game, awayName: "Chelsea" }, day), undefined)
  assert.equal(archivedXg(index, "esp.1", game, day), undefined)
  assert.equal(archivedXg(parseArchive([header, row, row].join("\n")), "eng.1", game, day), undefined)
  assert.equal(
    archivedXg(parseArchive([header, row.replace("3.63", "")].join("\n")), "eng.1", game, day),
    undefined,
  )
})
