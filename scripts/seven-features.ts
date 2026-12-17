import type { Result } from "../lib/server/forecast-history"
import type { Side } from "../lib/models"
import type { observations } from "./seven-data"

export type Game = { game: Result; stats?: Partial<ReturnType<typeof observations>> }
export const groups = {
  attack: ["xg", "npxg", "xgTrend"],
  defense: ["xga", "npxga", "xgaTrend"],
  deadBall: ["set", "setAllowed"],
  pressing: ["ppda", "wins"],
  box: ["box", "boxAllowed"],
  venue: ["venueXg", "venueXga", "opponentPoints"],
  squad: ["days", "rotation"],
} as const
export const columns = Object.values(groups).flat()
type Previous = { game: Result; side: Side; stats: NonNullable<Game["stats"]> }

function previous(rows: Game[], id: string, day: string) {
  return rows.filter(({ game: g }) => g.day < day && (g.home === id || g.away === id))
}
function strength(rows: Game[], id: string, day: string) {
  const past = previous(rows, id, day).slice(-10)
  if (past.length < 5) return
  return (
    past.reduce((sum, { game: g }) => sum + (g.h === g.a ? 1 : g.h > g.a === (g.home === id) ? 3 : 0), 0) /
    past.length
  )
}
function mean(values: (number | undefined)[], min = 3) {
  const sample = values.filter((v) => v != null)
  if (sample.length >= min) return sample.reduce((s, v) => s + v, 0) / sample.length
}
function difference(a?: number, b?: number) {
  if (a != null && b != null) return a - b
}
function form(rows: Game[], g: Result, venue: Side) {
  const id = g[venue]
  const season = previous(rows, id, g.day).filter((r) => r.game.season === g.season)
  if (season.length < 5) return
  const recent = season.slice(-10)
  const history: Previous[] = season.map(({ game, stats }) => ({
    game,
    side: game.home === id ? "home" : "away",
    stats: stats ?? {},
  }))
  const past = history.slice(-10)
  const atVenue = history.filter((r) => r.side === venue)
  const avg = (
    key: "xg" | "npxg" | "set" | "box" | "ppda" | "wins",
    against = false,
    sample = past,
    min = 3,
  ) =>
    mean(
      sample.map(({ side, stats }) => {
        const v = stats[against ? (side === "home" ? "away" : "home") : side]?.[key]
        return key === "ppda" && v === 0 ? undefined : v
      }),
      min,
    )
  const trend = (against: boolean) =>
    difference(avg("xg", against, past.slice(-5)), avg("xg", against, history))
  const starts = past.slice(-6).map((r) => r.stats.xi?.[r.side])
  const changes = starts.slice(1).map((xi, i) => {
    const prior = starts[i]
    if (xi && prior) return xi.filter((p) => !prior.includes(p)).length
  })
  return {
    xg: avg("xg"),
    npxg: avg("npxg"),
    xgTrend: trend(false),
    xga: avg("xg", true),
    npxga: avg("npxg", true),
    xgaTrend: trend(true),
    set: avg("set"),
    setAllowed: avg("set", true),
    ppda: avg("ppda"),
    wins: avg("wins"),
    box: avg("box"),
    boxAllowed: avg("box", true),
    venueXg: avg("xg", false, atVenue, 2),
    venueXga: avg("xg", true, atVenue, 2),
    opponentPoints: mean(recent.map(({ game: r }) => strength(rows, r.home === id ? r.away : r.home, r.day))),
    days: Math.min(14, (Date.parse(g.day) - Date.parse(past.at(-1)!.game.day)) / 86400000),
    rotation: mean(changes),
  }
}

// A signed contrast per indicator. The fixture itself contributes only IDs, date and season.
export function contrasts(prior: Game[], game: Result) {
  const home = form(prior, game, "home"),
    away = form(prior, game, "away")
  if (!home || !away) return
  const values = columns.map((k) => difference(home[k], away[k]))
  if (Object.values(groups).every((keys) => keys.some((k) => values[columns.indexOf(k)] != null)))
    return values
}
