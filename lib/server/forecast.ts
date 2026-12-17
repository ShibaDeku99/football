import type { Detail, Match } from "../models"
import { predictionLeagues, resultsYear } from "./forecast-history"
import { features, goalRate } from "./goal-model"
import params from "./goal-params.json"

export async function matchForecast(m: Match): Promise<Detail["forecast"]> {
  const code = m.league.id
  const day = m.date.slice(0, 10)
  // Only ESPN club IDs and out-of-training dates can be compared to the training history.
  if (
    !predictionLeagues.includes(code) ||
    day < "2024-07-01" ||
    m.status === "other" ||
    !/^\d+$/.test(m.home.id) ||
    !/^\d+$/.test(m.away.id)
  )
    return
  const year = Number(day.slice(0, 4))
  const lastYear = Math.min(year, new Date().getUTCFullYear())
  const years = [year - 2, year - 1, year].filter((y) => y <= lastYear)
  const history = (await Promise.all(years.map((y) => resultsYear(code, y)))).flat()
  const games = history.filter((row) => row.id !== m.id).sort((a, b) => a.day.localeCompare(b.day))
  const x = features(games, day, m.home.id, m.away.id)
  if (!x || x.count < 400) return
  return {
    home90: goalRate(params, x.home),
    away90: goalRate(params, x.away),
    count: x.count,
    through: x.through,
  }
}
