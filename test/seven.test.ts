import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { columns, contrasts, groups, type Game } from "../scripts/seven-features"
import { learn, predict } from "../scripts/seven-model"
import report from "../verification/seven-report.json"
import production from "../lib/server/goal-params.json"

const csv = (file: string) =>
  readFileSync("verification/" + file + ".csv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((r) => r.split(","))
const rows = csv("seven-predictions")
const baseLoss = new Map(csv("xg-comparison").map((r) => [r[3], +r[8]]))
test("The current fixture, later observations and other matches on the same date cannot affect contrasts", () => {
  const matches: Game[] = Array.from({ length: 8 }, (_, i) => {
    const home = { xg: 1 + i / 10, npxg: 1, box: 9, set: 0.1, ppda: 9, wins: 5 }
    const away = { xg: 0.8, npxg: 0.8, box: 7, set: 0.2, ppda: 13, wins: 3 }
    return {
      game: { id: String(i), season: 2026, day: "2026-09-0" + (i + 1), home: "H", away: "A", h: 1, a: 0 },
      stats: { home, away },
    }
  })
  const target = matches[6].game
  const before = contrasts(matches.slice(0, 6), target)
  assert.ok(before)
  assert.equal(before[columns.indexOf("wins")], 2)
  assert.equal(before[columns.indexOf("rotation")], undefined)
  assert.equal(contrasts(matches.slice(0, 4), target), undefined)
  assert.deepEqual(contrasts(matches, { ...target, h: 0, a: 4 }), before)
  const missing = matches.map((r) => ({
    ...r,
    stats: { home: { ...r.stats?.home, set: undefined }, away: r.stats?.away },
  }))
  assert.equal(contrasts(missing, target), undefined)
})
test("The training procedure learns a directional effect and leaves unavailable indicators neutral", () => {
  const train = [-1, 1].map((v) => ({
    base: [0.4, 0.2, 0.4],
    outcome: v === 1 ? 0 : 2,
    input: columns.map((k) => (k === "xg" ? v : undefined)),
  }))
  const fitted = learn(train, 0.3)
  assert.ok(fitted.weights[0][0] > 0 && fitted.weights[2][0] < 0)
  assert.equal(fitted.weights[0][1], 0)
  assert.deepEqual(predict({ ...train[0], input: undefined }, fitted), train[0].base)
})
for (const [run, experiment] of [
  ["espn", report.latest],
  ["understat", report.early],
] as const) {
  test(run + " predictions reproduce the saved coefficients and reported 1X2 results", () => {
    const sample = rows.filter((r) => r[0] === run)
    assert.equal(sample.length, run === "espn" ? 205 : 1826)
    assert.equal(new Set(sample.map((r) => r[4])).size, sample.length)
    assert.equal(Object.keys(groups).length, 7)
    assert.deepEqual(report.columns, columns)
    if (run === "espn") assert.deepEqual(experiment.params, production)
    assert.equal(experiment.ridge, experiment.tuning.reduce((a, b) => (a.logLoss <= b.logLoss ? a : b)).ridge)
    for (const r of sample) {
      assert.ok(experiment.split.through < r[3] && r[5] < r[3])
      const base = r.slice(8, 11).map(Number)
      const input = r[6] === "1" ? r.slice(14).map((v) => (v === "" ? undefined : Number(v))) : undefined
      if (run === "espn") assert.ok(input?.length === 17 && input.every((v) => v != null))
      const p = predict({ base, input, outcome: +r[7] }, experiment.model)
      assert.deepEqual(p, r.slice(11, 14).map(Number))
      assert.ok(p.every((v) => v > 0 && v < 1) && Math.abs(p[0] + p[1] + p[2] - 1) < 1e-9)
    }
    for (const scope of ["all", "covered"] as const) {
      const sub = sample.filter((r) => scope === "all" || r[6] === "1")
      assert.equal(sub.length, experiment[scope].n)
      for (const key of ["base", "learned"] as const) {
        let correct = 0,
          loss = 0,
          brier = 0
        const offset = key === "base" ? 8 : 11
        for (const r of sub) {
          const p = r.slice(offset, offset + 3).map(Number),
            actual = +r[7]
          if (p[actual] === Math.max(...p)) correct += 1 / p.filter((v) => v === p[actual]).length
          loss -= Math.log(p[actual])
          const error = p.reduce((s, v, i) => s + (v - Number(i === actual)) ** 2, 0)
          if (run === "espn" && key === "base") assert.equal(error, baseLoss.get(r[4]))
          brier += error
        }
        assert.deepEqual(experiment[scope][key], {
          correct,
          accuracy: +((100 * correct) / sub.length).toFixed(2),
          brier: +(brier / sub.length).toFixed(6),
          logLoss: +(loss / sub.length).toFixed(6),
        })
      }
    }
  })
}
