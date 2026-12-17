import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import report from "../lib/forecast-report.json"
import { answerMatchQuestion, computeWinProbability, parseEventMinute } from "../lib/ai-analyst"
import { features } from "../lib/server/goal-model"
import type { Detail } from "../lib/models"

const rows = readFileSync("verification/forecast-2025-26.csv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(","))
test("Published holdout metrics match every exported 1X2 prediction", () => {
  assert.equal(rows.length, report.test.overall.n)
  assert.equal(new Set(rows.map((row) => row[2])).size, rows.length)
  for (const method of ["baseline", "model"] as const) {
    let correct = 0,
      brier = 0,
      loss = 0
    for (const row of rows) {
      assert.ok(row[5] < row[1])
      const outcome = Math.sign(+row[7] - +row[6]) + 1
      const offset = method === "baseline" ? 8 : 11
      const p = row.slice(offset, offset + 3).map(Number)
      assert.ok(p.every((v) => v >= 0 && v <= 1) && Math.abs(p[0] + p[1] + p[2] - 1) < 1e-8)
      const top = Math.max(...p)
      if (p[outcome] === top) correct += 1 / p.filter((v) => v === top).length
      loss -= Math.log(p[outcome])
      for (let i = 0; i < 3; i++) brier += (p[i] - Number(i === outcome)) ** 2
    }
    assert.deepEqual(report.test.overall[method], {
      accuracy: +((100 * correct) / rows.length).toFixed(2),
      brier: +(brier / rows.length).toFixed(5),
      logLoss: +(loss / rows.length).toFixed(5),
    })
  }
})

test("Same-day, duplicate and future results cannot move the pre-match inputs", () => {
  const games = rows
    .filter((r) => r[0] === "eng.1")
    .map((r) => ({ id: r[2], home: r[3], away: r[4], season: 2025, day: r[1], h: +r[6], a: +r[7] }))
  const target = games.at(-1)!
  const prior = games.filter((g) => g.day < target.day)
  const inputs = (list: typeof games) => features(list, target.day, target.home, target.away)
  const expected = inputs(prior)
  assert.ok(expected)
  assert.deepEqual(inputs([...games, prior[0], { ...target, id: "later", day: "2026-06-01" }]), expected)
  assert.equal(inputs([]), undefined)
})

test("A historical kickoff is independent of the final score and full-time pressure", () => {
  const d: Detail = {
    match: {
      id: "740596",
      league: { id: "eng.1", name: "Premier League", country: "England" },
      source: "ESPN",
      home: { id: "364", name: "Liverpool" },
      away: { id: "349", name: "AFC Bournemouth" },
      date: "2025-08-15",
      status: "scheduled",
      clock: "",
    },
    home: { members: [] },
    away: { members: [] },
    meetings: [],
    shots: [],
    incidents: [],
    momentum: [],
    stats: [],
    forecast: { home90: 2.160689306471874, away90: 1.0119453963156333, through: "2025-05-25", count: 750 },
  }
  const before = computeWinProbability(d)
  assert.deepEqual(before.kickoff.probabilities, rows[0].slice(11).map(Number))
  const after = computeWinProbability({
    ...d,
    match: { ...d.match, status: "finished", clock: "FT", h: 4, a: 2 },
    stats: [{ name: "Possession", home: 60, away: 40 }],
    pressing: { home: { ppda: 10 }, away: { ppda: 14 } },
  })
  assert.deepEqual(before.kickoff, after.kickoff)
  const prior = answerMatchQuestion(
    { ...d, match: { ...d.match, status: "finished", clock: "FT", h: 4, a: 2 } },
    "Trước trận đội nào có xác suất thắng cao nhất?",
  )
  assert.match(prior.answer, /63%/)
  assert.doesNotMatch(prior.answer, /100%/)
  assert.equal(after.latest.home, 100)
  assert.equal(parseEventMinute("90'+7'").timelineMinute, 97)
  const late = computeWinProbability({
    ...d,
    match: { ...d.match, status: "live", clock: "90'+7'", h: 1, a: 1 },
  })
  assert.equal(late.horizonMinute, 97)
})
