import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { predictionLeagues, result, type Result } from "../lib/server/forecast-history"
import { features, goalRate } from "../lib/server/goal-model"
import params from "../lib/server/goal-params.json"
import { computeWinProbability } from "../lib/ai-analyst"

const ledger = new Map(
  readFileSync("verification/forecast-2025-26.csv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const row = line.split(",")
      return [row[2], row.slice(11).map(Number)]
    }),
)
const thresholds = [0, 0.5, 0.55, 0.6, 0.65, 0.7]
function predict(code: string, prior: Result[], fixture: Pick<Result, "day" | "home" | "away" | "id">) {
  const { day, home, away, id } = fixture
  const x = features(prior, day, home, away)
  assert.ok(x && x.count >= 400 && x.through < day)
  const { probabilities } = computeWinProbability({
    match: {
      id,
      date: day,
      status: "scheduled",
      source: "ESPN",
      clock: "",
      league: { id: code, name: code, country: code.split(".")[0] },
      home: { id: home, name: home },
      away: { id: away, name: away },
    },
    forecast: {
      home90: goalRate(params, x.home),
      away90: goalRate(params, x.away),
      through: x.through,
      count: x.count,
    },
    meetings: [],
    shots: [],
    incidents: [],
    stats: [],
    momentum: [],
    home: { members: [] },
    away: { members: [] },
  }).kickoff
  assert.ok(probabilities)
  const top = Math.max(...probabilities)
  assert.equal(probabilities.filter((p) => p === top).length, 1)
  return { probabilities, top, pick: probabilities.indexOf(top), through: x.through }
}

const outcomes = ["H", "D", "A"]
const records = []
for (const code of predictionLeagues) {
  const games = [2023, 2024, 2025, 2026]
    .flatMap((year) =>
      result
        .array()
        .parse(JSON.parse(readFileSync(".scratch/results/" + code + "-" + year + ".json", "utf8"))),
    )
    .sort((a, b) => a.day.localeCompare(b.day))
  for (const [i, g] of games.entries()) {
    if (g.season < 2025) continue
    const { day, home, away, id } = g
    const prediction = predict(code, games.slice(0, i), { day, home, away, id })
    if (g.season === 2025) assert.deepEqual(prediction.probabilities, ledger.get(id))
    const actual = 1 + Math.sign(g.a - g.h)
    records.push({ code, ...g, ...prediction, actual, hit: prediction.pick === actual })
  }
}
assert.equal(new Set(records.map((r) => r.id)).size, records.length)
assert.equal(records.filter((r) => r.season === 2025).length, ledger.size)

const rows = [
  "season,league,day,event,home_id,away_id,prior_through,p_home,p_draw,p_away,top_probability,pick,home_goals,away_goals,outcome,correct,selected_at_55pct,match_url",
]
for (const r of records) {
  rows.push(
    [
      r.season,
      r.code,
      r.day,
      r.id,
      r.home,
      r.away,
      r.through,
      ...r.probabilities,
      r.top,
      outcomes[r.pick],
      r.h,
      r.a,
      outcomes[r.actual],
      +r.hit,
      +(r.top >= 0.55),
      "http://127.0.0.1:3000/match/" + r.id,
    ].join(","),
  )
}
writeFileSync("verification/forecast-coverage.csv", rows.join("\n") + "\n")
for (const season of [2025, 2026]) {
  const all = records.filter((r) => r.season === season)
  console.log(
    season,
    all.length,
    all
      .map((r) => r.day)
      .sort()
      .at(-1),
  )
  for (const threshold of thresholds) {
    const selected = all.filter((r) => r.top >= threshold)
    const hits = selected.filter((r) => r.hit).length
    console.log(
      threshold,
      hits,
      selected.length,
      ((100 * hits) / selected.length).toFixed(2),
      ((100 * selected.length) / all.length).toFixed(2),
    )
  }
}
