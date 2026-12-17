import { computeWinProbability } from "../lib/ai-analyst"
import type { Result } from "../lib/server/forecast-history"

export function kickoff(
  code: string,
  g: Result,
  x: { count: number; through: string },
  home90: number,
  away90: number,
) {
  const { probabilities: p } = computeWinProbability({
    match: {
      id: g.id,
      league: { id: code, name: code, country: code },
      date: g.day,
      home: { id: g.home, name: g.homeName ?? g.home },
      away: { id: g.away, name: g.awayName ?? g.away },
      status: "scheduled",
      source: "ESPN",
      clock: "",
    },
    forecast: { home90, away90, count: x.count, through: x.through },
    meetings: [],
    shots: [],
    incidents: [],
    stats: [],
    momentum: [],
    home: { members: [] },
    away: { members: [] },
  }).kickoff
  if (!p) throw Error("Missing probabilities")
  return p
}
