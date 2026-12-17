import { z } from "zod"
import { cache, espn, id, json } from "./cache"
import { competition, eventSchema, match } from "./espn"

export const predictionLeagues = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"]

const incident = z.object({
  team: z.object({ id }),
  clock: z.object({ displayValue: z.string() }),
  scoringPlay: z.boolean().optional(),
  redCard: z.boolean().optional(),
  shootout: z.boolean().optional(),
})
const game = eventSchema.extend({
  competitions: z
    .array(
      competition.extend({
        details: z.array(incident).optional().catch(undefined),
      }),
    )
    .nonempty(),
})

export const result = z.object({
  id: z.string(),
  day: z.string(),
  season: z.number(),
  home: z.string(),
  away: z.string(),
  homeName: z.string().optional(),
  awayName: z.string().optional(),
  h: z.number().int().nonnegative(),
  a: z.number().int().nonnegative(),
  events: z
    .array(
      z.object({
        time: z.string(),
        side: z.enum(["home", "away"]),
        kind: z.enum(["goal", "red"]),
      }),
    )
    .optional(),
})
export type Result = z.infer<typeof result>

const scoreboard = z.object({ events: z.array(z.unknown()) }).transform(({ events }) => {
  const results: Result[] = []
  for (const raw of events) {
    const parsed = game.safeParse(raw)
    if (!parsed.success) continue
    const e = parsed.data
    const m = match(e)
    if (m.status !== "finished" || m.h == null || m.a == null || !m.season || m.clock !== "FT") continue
    const timeline = e.competitions[0].details?.flatMap((item): NonNullable<Result["events"]> => {
      if (item.shootout || !(item.scoringPlay || item.redCard)) return []
      const side = m.home.id === item.team.id ? "home" : m.away.id === item.team.id ? "away" : undefined
      if (!side) return []
      return [{ time: item.clock.displayValue, side, kind: item.scoringPlay ? "goal" : "red" }]
    })
    const complete =
      timeline &&
      timeline.every((item) => /^\d/.test(item.time)) &&
      timeline.filter((t) => t.kind === "goal" && t.side === "home").length === m.h &&
      timeline.filter((t) => t.kind === "goal" && t.side === "away").length === m.a
    results.push({
      id: m.id,
      day: m.date.slice(0, 10),
      season: m.season,
      home: m.home.id,
      away: m.away.id,
      homeName: m.home.name,
      awayName: m.away.name,
      h: m.h,
      a: m.a,
      events: complete ? timeline : undefined,
    })
  }
  return results
})

export function resultsYear(code: string, year: number) {
  if (!predictionLeagues.includes(code)) throw Error("Unsupported league")
  return cache("forecast:names:" + code + ":" + year, year < new Date().getUTCFullYear() ? 86400 : 1800, () =>
    json(espn + code + "/scoreboard?dates=" + year + "&limit=1000", scoreboard, 12000),
  )
}
