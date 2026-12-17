import { readFileSync, existsSync, writeFileSync } from "node:fs"
import { z } from "zod"
import { kickoff } from "./kickoff"
import { predictionLeagues, result, resultsYear, type Result } from "../lib/server/forecast-history"
import { features, goalRate } from "../lib/server/goal-model"
import params from "../lib/server/goal-params.json"
import { archivedXg, archive, parseArchive } from "../lib/server/xg-archive"

// Fixed comparison. Keep 75% of the deployed goal rates, add 25% of the two teams' recent xG / xGA.
async function run() {
  const data = existsSync(".scratch/xgmind.csv")
    ? parseArchive(readFileSync(".scratch/xgmind.csv", "utf8"))
    : await archive()
  const rows: string[] = [
    "league,season,day,id,home_samples,away_samples,prior_correct,blend_correct,prior_brier,blend_brier",
  ]
  for (const code of predictionLeagues) {
    const games: Result[] = []
    for (const year of [2023, 2024, 2025, 2026]) {
      const path = ".scratch/xg-history/" + code + "-" + year + ".json"
      if (existsSync(path)) {
        const names = z.record(z.string(), z.string()).parse(JSON.parse(readFileSync(path, "utf8")))
        const results = result
          .array()
          .parse(JSON.parse(readFileSync(".scratch/results/" + code + "-" + year + ".json", "utf8")))
        for (const r of results) games.push({ ...r, homeName: names[r.home], awayName: names[r.away] })
      } else games.push(...(await resultsYear(code, year)))
    }
    games.sort((a, b) => a.day.localeCompare(b.day))
    for (const [i, g] of games.entries()) {
      if (g.season < 2025 || g.day > "2026-12-14") continue
      const past = games.slice(0, i).filter((r) => r.day < g.day)
      const x = features(past, g.day, g.home, g.away)
      if (!x || x.count < 400) continue
      function form(team: string) {
        const stats = past
          .filter((r) => r.home === team || r.away === team)
          .slice(-10)
          .flatMap((r) => {
            const pair = archivedXg(data, code, r, g.day)
            return !pair ? [] : r.home === team ? [[pair.home, pair.away]] : [[pair.away, pair.home]]
          })
        return {
          n: stats.length,
          for: stats.reduce((s, p) => s + p[0], 0) / stats.length,
          against: stats.reduce((s, p) => s + p[1], 0) / stats.length,
        }
      }
      const home = form(g.home),
        away = form(g.away)
      if (Math.min(home.n, away.n) < 5) continue
      const baseH = goalRate(params, x.home),
        baseA = goalRate(params, x.away)
      const measure = (home90: number, away90: number) => {
        const p = kickoff(code, g, x, home90, away90)
        const actual = 1 + Math.sign(g.a - g.h)
        const best = Math.max(...p)
        return {
          correct: p[actual] === best ? 1 / p.filter((v) => v === best).length : 0,
          brier: p.reduce((s, v, i) => s + (v - Number(i === actual)) ** 2, 0),
        }
      }
      const before = measure(baseH, baseA),
        after = measure(
          0.75 * baseH + 0.125 * (home.for + away.against),
          0.75 * baseA + 0.125 * (away.for + home.against),
        )
      rows.push(
        [
          code,
          g.season,
          g.day,
          g.id,
          home.n,
          away.n,
          before.correct,
          after.correct,
          before.brier,
          after.brier,
        ].join(","),
      )
    }
  }
  for (const year of ["2025", "2026", "all"]) {
    const group = rows
      .slice(1)
      .map((r) => r.split(","))
      .filter((r) => year === "all" || r[1] === year)
    console.log(
      year,
      group.length,
      [6, 7, 8, 9].map((i) => group.reduce((s, r) => s + Number(r[i]), 0) / group.length),
    )
  }
  writeFileSync("verification/xg-comparison.csv", rows.join("\n") + "\n")
}
void run()
