import { readFileSync, writeFileSync } from "node:fs"
import { z } from "zod"
import { predictionLeagues, result } from "../lib/server/forecast-history"
import { features, goalRate } from "../lib/server/goal-model"
import production from "../lib/server/goal-params.json"
import { fixtures, lineups, observations, stats } from "./seven-data"
import { columns, contrasts, groups, type Game } from "./seven-features"
import { learn, metrics, predict, type Sample } from "./seven-model"
import { fit } from "./fit-poisson"
import { kickoff } from "./kickoff"

const archive = z
  .array(
    z.object({
      code: z.enum(predictionLeagues),
      game: result,
      stats: z.object({ home: stats, away: stats, xi: lineups.optional() }),
    }),
  )
  .parse(JSON.parse(readFileSync(".scratch/understat5.json", "utf8")))
if (archive.length !== 9029) throw Error("Incomplete Understat archive")

function prepare(code: string, games: Game[], start: number) {
  const history = games.sort((a, b) => a.game.day.localeCompare(b.game.day))
  const scores = history.map((r) => r.game)
  return history.flatMap(({ game: g }, i) => {
    if (g.season < start) return []
    const prior = scores.slice(0, i)
    const x = features(prior, g.day, g.home, g.away)
    if (!x || x.count < 400) return []
    if (x.through >= g.day) throw Error("History cutoff violation")
    return [{ code, g, x, input: contrasts(history.slice(0, i), g), outcome: 1 + Math.sign(g.a - g.h) }]
  })
}
const historical = predictionLeagues.flatMap((code) =>
  prepare(
    code,
    archive.filter((r) => r.code === code),
    2019,
  ),
)
const current = predictionLeagues.flatMap((code) =>
  prepare(
    code,
    fixtures(code).map((game) => ({
      game,
      stats: game.season === 2026 ? observations(game) : undefined,
    })),
    2026,
  ),
)
if (current.length !== 705) throw Error("Missing ESPN fixtures")
type Prepared = (typeof historical)[number]
type Row = Prepared & Sample
function priorModel(rows: Prepared[]) {
  return fit(
    rows.flatMap(({ g, x }) => [
      { x: x.home, y: g.h },
      { x: x.away, y: g.a },
    ]),
  )
}
function scored(rows: Prepared[], params: number[]): Row[] {
  return rows.map((r) => ({
    ...r,
    base: kickoff(r.code, r.g, r.x, goalRate(params, r.x.home), goalRate(params, r.x.away)),
  }))
}
const csv = [
  "run,league,season,day,id,through,seven_groups,outcome,base_home,base_draw,base_away,learned_home,learned_draw,learned_away," +
    columns.join(","),
]
const weights = ["run,group,indicator,seen,mean,sd,home,draw,away"]
function evaluate(
  name: string,
  training: Prepared[],
  validation: Prepared[],
  test: Prepared[],
  fixed?: number[],
) {
  const maxDay = (rows: Prepared[]) =>
    rows
      .map((r) => r.g.day)
      .sort()
      .at(-1)!
  const cutoff = maxDay(training),
    refitThrough = maxDay(validation)
  if (validation.some((r) => r.g.day <= cutoff) || test.some((r) => r.g.day <= refitThrough))
    throw Error("Overlapping time slices")
  const initial = fixed ?? priorModel(training)
  const train = scored(training, initial),
    valid = scored(validation, initial).filter((r) => r.input)
  const tuning = [0.03, 0.1, 0.3, 1, 3].map((ridge) => ({ ridge, ...metrics(valid, learn(train, ridge)) }))
  const best = tuning.reduce((a, b) => (a.logLoss <= b.logLoss ? a : b))
  // Freeze the penalty before refitting with the validation period. No test target enters either fit.
  const past = training.concat(validation)
  const params = fixed ?? priorModel(past)
  const pooled = scored(past, params).filter((r) => r.input)
  const model = learn(pooled, best.ridge)
  const evaluated = scored(test, params)
  for (const [group, fields] of Object.entries(groups))
    for (const field of fields) {
      const i = columns.indexOf(field)
      weights.push(
        [
          name,
          group,
          field,
          model.count[i],
          model.mean[i],
          model.scale[i],
          ...model.weights.map((w) => w[i]),
        ].join(","),
      )
    }
  for (const row of evaluated) {
    const { g, x } = row
    csv.push(
      [
        name,
        row.code,
        g.season,
        g.day,
        g.id,
        x.through,
        Number(!!row.input),
        row.outcome,
        ...row.base,
        ...predict(row, model),
        ...(row.input ?? columns.map(() => "")),
      ].join(","),
    )
  }
  const compare = (rows: Row[]) => ({ n: rows.length, base: metrics(rows), learned: metrics(rows, model) })
  const covered = evaluated.filter((r) => r.input)
  const split = {
    train: train.filter((r) => r.input).length,
    trainThrough: maxDay(training),
    validation: valid.length,
    refit: pooled.length,
    through: maxDay(past),
    testFrom: test.map((r) => r.g.day).sort()[0],
    testThrough: maxDay(test),
  }
  const report = { split, ridge: best.ridge, all: compare(evaluated), covered: compare(covered) }
  console.log(name, JSON.stringify(report))
  return {
    ...report,
    byLeague: Object.fromEntries(
      predictionLeagues.map((code) => [code, compare(evaluated.filter((r) => r.code === code))]),
    ),
    tuning,
    params,
    model,
  }
}

const early = evaluate(
  "understat",
  historical.filter((r) => r.g.season <= 2020),
  historical.filter((r) => r.g.season === 2021),
  historical.filter((r) => r.g.season === 2022),
)
const latest = evaluate(
  "espn",
  historical.concat(current.filter((r) => r.g.day < "2026-10-19")),
  current.filter((r) => r.g.day >= "2026-10-19" && r.g.day < "2026-11-20"),
  current.filter((r) => r.g.day >= "2026-11-20"),
  production,
)
writeFileSync("verification/seven-predictions.csv", csv.join("\n") + "\n")
writeFileSync("verification/seven-weights.csv", weights.join("\n") + "\n")
writeFileSync(
  "verification/seven-report.json",
  JSON.stringify({ columns, groups, early, latest }, null, 2) + "\n",
)
