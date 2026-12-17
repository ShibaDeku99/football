import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { computeWinProbability, parseEventMinute } from "../lib/ai-analyst"
import { type Detail, type Table, type Row, type Match } from "../lib/models"
import { predictionLeagues, result, type Result } from "../lib/server/forecast-history"
import { features, goalRate } from "../lib/server/goal-model"
import { fit, type Sample } from "./fit-poisson"

function history(code: string) {
  const games: Result[] = []
  const ids = new Set<string>()
  for (let year = 2017; year <= 2026; year++) {
    const rows = result
      .array()
      .parse(JSON.parse(readFileSync(".scratch/results/" + code + "-" + year + ".json", "utf8")))
    for (const row of rows) {
      if (ids.has(row.id)) throw Error("Duplicate " + row.id)
      ids.add(row.id)
      games.push(row)
    }
  }
  return games.sort((a, b) => a.day.localeCompare(b.day))
}

const archive = predictionLeagues.map((code) => ({ code, games: history(code) }))
const training: Sample[] = []
for (const { games } of archive) {
  for (const [i, g] of games.entries()) {
    if (g.season < 2019 || g.season > 2023) continue
    const x = features(games.slice(Math.max(0, i - 1100), i), g.day, g.home, g.away)
    if (x && x.count >= 400) training.push({ x: x.home, y: g.h }, { x: x.away, y: g.a })
  }
}
const params = fit(training)
console.log("Train:", training.length / 2, params)

// Rebuild v2's original inputs rather than using today's standings, lineups or post-match ratings.
function snapshot(code: string, prior: Result[], g: Result) {
  const league = { id: code, name: code, country: code }
  const team = (id: string) => ({ id, name: id })
  const rows = new Map<string, Row>()
  const recent: Match[] = []
  for (const a of prior) {
    if (a.day >= g.day) continue
    if ([a.home, a.away].includes(g.home) && [a.home, a.away].includes(g.away)) {
      recent.push({
        id: a.id,
        date: a.day,
        home: team(a.home),
        away: team(a.away),
        h: a.h,
        a: a.a,
        league,
        status: "finished",
        clock: "FT",
        source: "ESPN",
      })
    }
    if (a.season !== g.season) continue
    for (const [id, gf, ga] of [
      [a.home, a.h, a.a],
      [a.away, a.a, a.h],
    ] as const) {
      const r: Row = rows.get(id) ?? {
        team: team(id),
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        rank: 0,
      }
      r.played++
      r.gf += gf
      r.ga += ga
      r.gd += gf - ga
      r.points += gf > ga ? 3 : gf === ga ? 1 : 0
      r.form = ((r.form ?? "") + (gf > ga ? "W" : gf === ga ? "D" : "L")).slice(-5)
      rows.set(id, r)
    }
  }
  const table: Table = {
    league,
    rows: [...rows.values()].sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf),
  }
  table.rows.forEach((r, i) => {
    r.rank = i + 1
  })
  const d: Detail = {
    match: {
      id: g.id,
      league,
      date: g.day,
      home: team(g.home),
      away: team(g.away),
      status: "scheduled",
      source: "ESPN",
      clock: "",
    },
    meetings: recent.reverse().slice(0, 6),
    shots: [],
    incidents: [],
    stats: [],
    momentum: [],
    home: { members: [] },
    away: { members: [] },
  }
  return { d, table }
}

type Prediction = { probabilities?: [number, number, number] }
function measure(p: Prediction, g: Result) {
  const actual = g.h > g.a ? 0 : g.h === g.a ? 1 : 2
  const probs = p.probabilities
  if (!probs || Math.abs(probs[0] + probs[1] + probs[2] - 1) > 1e-6) throw Error("Invalid distribution")
  const top = Math.max(...probs)
  return {
    correct: probs[actual] === top ? 1 / probs.filter((v) => v === top).length : 0,
    brier: probs.reduce((s, v, i) => s + (v - Number(i === actual)) ** 2, 0),
    logLoss: -Math.log(Math.max(1e-15, probs[actual])),
  }
}
type Score = ReturnType<typeof measure>
type Pair = { baseline: Score; model: Score; code: string; minute: number }
function summarize(rows: Pair[]) {
  function metrics(k: "baseline" | "model") {
    const avg = (field: keyof Score) => rows.reduce((s, r) => s + r[k][field], 0) / rows.length
    return {
      accuracy: +(avg("correct") * 100).toFixed(2),
      brier: +avg("brier").toFixed(5),
      logLoss: +avg("logLoss").toFixed(5),
    }
  }
  return { n: rows.length, baseline: metrics("baseline"), model: metrics("model") }
}

function evaluate(season: number) {
  const pairs: Pair[] = []
  const log = [
    "league,date,event,home_id,away_id,prior_through,home_goals,away_goals,v2_home,v2_draw,v2_away,model_home,model_draw,model_away",
  ]
  for (const { code, games } of archive) {
    for (const [i, g] of games.entries()) {
      if (g.season !== season) continue
      const prior = games.slice(Math.max(0, i - 1100), i)
      const x = features(prior, g.day, g.home, g.away)
      if (!x || x.count < 400) throw Error("No history: " + g.id)
      const { d, table } = snapshot(code, prior, g)
      const forecast = {
        home90: goalRate(params, x.home),
        away90: goalRate(params, x.away),
        through: x.through,
        count: x.count,
      }
      for (const minute of g.events ? [0, 45, 60, 75] : [0]) {
        if (minute && g.events) {
          d.incidents = g.events
            .filter((e) => parseEventMinute(e.time).timelineMinute <= minute)
            .map((e) => ({ ...e, title: e.kind }))
          d.match.status = "live"
          d.match.clock = minute === 45 ? "HT" : minute + "′"
          d.match.h = d.incidents.filter((e) => e.kind === "goal" && e.side === "home").length
          d.match.a = d.incidents.filter((e) => e.kind === "goal" && e.side === "away").length
        }
        const base = computeWinProbability(d, table).latest
        const model = computeWinProbability({ ...d, forecast }, table).latest
        pairs.push({ code, minute, baseline: measure(base, g), model: measure(model, g) })
        if (!minute)
          log.push(
            [
              code,
              g.day,
              g.id,
              g.home,
              g.away,
              x.through,
              g.h,
              g.a,
              ...(base.probabilities ?? []),
              ...(model.probabilities ?? []),
            ].join(","),
          )
      }
    }
  }
  const before = pairs.filter((p) => p.minute === 0)
  if (season === 2025) {
    mkdirSync("verification", { recursive: true })
    writeFileSync("verification/forecast-2025-26.csv", log.join("\n") + "\n")
  }
  return {
    overall: summarize(before),
    leagues: predictionLeagues.map((code) => ({ code, ...summarize(before.filter((p) => p.code === code)) })),
    live: [45, 60, 75].map((minute) => ({ minute, ...summarize(pairs.filter((p) => p.minute === minute)) })),
  }
}
const validation = evaluate(2024)
console.log("2024/25", JSON.stringify(validation))
if (process.argv.includes("--holdout")) {
  const test = evaluate(2025)
  console.log("2025/26", JSON.stringify(test))
  for (const { model, baseline } of [validation.overall, test.overall]) {
    if (
      model.brier >= baseline.brier ||
      model.logLoss >= baseline.logLoss ||
      model.accuracy < baseline.accuracy
    )
      throw Error("Model rejected")
  }
  writeFileSync("lib/server/goal-params.json", JSON.stringify(params) + "\n")
  writeFileSync(
    "lib/forecast-report.json",
    JSON.stringify({ train: training.length / 2, validation, test }, null, 2) + "\n",
  )
}
