import { z } from "zod"
import leagues from "../leagues.json"
import { norm, type Board, type Match, type Team, type Source } from "../models"
import { cache, espn, first, fot, id, json, sofa, timestamp } from "./cache"
import { events, match } from "./espn"

export const sofaTeam = z.object({
  id,
  name: z.string(),
  shortName: z.string().optional(),
  teamColors: z.object({ primary: z.string() }).optional(),
})
export const sofaEvent = z.object({
  id,
  startTimestamp: z.number(),
  homeTeam: sofaTeam,
  awayTeam: sofaTeam,
  homeScore: z.object({ current: z.number().optional() }),
  awayScore: z.object({ current: z.number().optional() }),
  status: z.object({ type: z.string(), description: z.string().optional() }),
  time: z
    .object({ currentPeriodStartTimestamp: z.number().optional(), initial: z.number().optional() })
    .optional(),
  tournament: z.object({
    name: z.string(),
    category: z.object({ name: z.string() }).optional(),
    uniqueTournament: z.object({ id, name: z.string() }).optional(),
  }),
  roundInfo: z.object({ round: z.number().optional() }).optional(),
  season: z.object({ id }).optional(),
  customId: z.string().optional(),
})
export function sofaClub(t: z.infer<typeof sofaTeam>): Team {
  return { id: "s" + t.id, name: t.name, logo: "/api/image/sofa/" + t.id, color: t.teamColors?.primary }
}
export function sofaMatch(e: z.infer<typeof sofaEvent>): Match {
  const l = e.tournament.uniqueTournament
  const status =
    e.status.type === "inprogress"
      ? "live"
      : e.status.type === "finished"
        ? "finished"
        : e.status.type === "notstarted"
          ? "scheduled"
          : "other"
  const start = e.time?.currentPeriodStartTimestamp
  const minute = start ? Math.ceil((Date.now() / 1000 - start + (e.time?.initial ?? 0)) / 60) : 0
  return {
    id: "s" + e.id,
    source: "Sofascore",
    status,
    date: new Date(e.startTimestamp * 1000).toISOString(),
    home: sofaClub(e.homeTeam),
    away: sofaClub(e.awayTeam),
    h: e.homeScore.current,
    a: e.awayScore.current,
    clock:
      status === "finished"
        ? "FT"
        : status === "live" && minute > 0 && minute < 135 && !/half ?time/i.test(e.status.description ?? "")
          ? minute + "'"
          : (e.status.description ?? ""),
    round: e.roundInfo?.round?.toString(),
    league: leagues.find(
      (t) => norm(t.name) === norm(l?.name ?? "") && t.country === e.tournament.category?.name,
    ) ?? {
      id: "s" + (l?.id ?? e.id),
      name: l?.name ?? e.tournament.name,
      country: e.tournament.category?.name ?? "",
    },
  }
}
const fotTeam = z.object({ id, name: z.string(), score: z.number().optional() })
const fotData = z.object({
  leagues: z.array(
    z.object({
      id,
      name: z.string(),
      ccode: z.string().optional(),
      matches: z.array(
        z.object({
          id,
          home: fotTeam,
          away: fotTeam,
          status: z.object({
            utcTime: timestamp,
            started: z.boolean().optional(),
            finished: z.boolean().optional(),
            cancelled: z.boolean().optional(),
            liveTime: z.object({ short: z.string() }).optional(),
          }),
        }),
      ),
    }),
  ),
})
const fotClub = (t: z.infer<typeof fotTeam>) => ({
  id: "f" + t.id,
  name: t.name,
  logo: "/api/image/fot/" + t.id,
})
function dates(from: number, to: number, zone: string) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return Array.from(new Set([local.format(from), local.format(to - 1)]))
}
export function ttl(day: string) {
  const delta = Date.now() - Date.parse(day + "T00:00Z")
  return delta > 2 * 86400000 ? 21600 : delta < -86400000 ? 900 : 15
}
export function sofaDay(day: string) {
  return cache("sofa:" + day, ttl(day), async () =>
    (
      await json(
        sofa + "sport/football/scheduled-events/" + day,
        z.object({ events: z.array(sofaEvent) }),
        2800,
      )
    ).events.map(sofaMatch),
  )
}
export function fotDay(day: string) {
  return cache("fot:" + day, ttl(day), async () => {
    const data = await json(fot + "matches?date=" + day.replaceAll("-", "") + "&timezone=UTC", fotData, 2800)
    return data.leagues.flatMap((l) =>
      l.matches.map((m): Match => ({
        id: "f" + m.id,
        source: "FotMob",
        league: leagues.find((t) => norm(t.name) === norm(l.name)) ?? {
          id: "f" + l.id,
          name: l.name,
          country: l.ccode ?? "",
        },
        date: m.status.utcTime,
        home: fotClub(m.home),
        away: fotClub(m.away),
        h: m.status.started ? m.home.score : undefined,
        a: m.status.started ? m.away.score : undefined,
        status: m.status.cancelled
          ? "other"
          : m.status.finished
            ? "finished"
            : m.status.started
              ? "live"
              : "scheduled",
        clock: m.status.finished ? "FT" : (m.status.liveTime?.short ?? ""),
      })),
    )
  })
}
export function espnDay(day: string) {
  return cache("espn:" + day, ttl(day), async () =>
    (await json(espn + "all/scoreboard?dates=" + day.replaceAll("-", "") + "&limit=500", events)).events.map(
      match,
    ),
  )
}
export async function board(from: number, to: number): Promise<Board> {
  async function load(source: Source, fn: (d: string) => Promise<Match[]>): Promise<Board> {
    const days = dates(from, to, source === "ESPN" ? "America/New_York" : "UTC")
    const results = await Promise.allSettled(days.map(fn))
    const unique = new Map<string, Match>()
    for (const result of results)
      if (result.status === "fulfilled")
        for (const m of result.value) {
          const time = Date.parse(m.date)
          if (time >= from && time < to) unique.set(m.id, m)
        }
    const incomplete = results.some((r) => r.status === "rejected")
    if (source === "ESPN" ? incomplete && !unique.size : incomplete || !unique.size)
      throw Error("Incomplete feed")
    return {
      matches: [...unique.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)),
      sources: [source],
      incomplete,
      updated: Date.now(),
    }
  }
  return first(
    () => load("Sofascore", sofaDay),
    () => load("FotMob", fotDay),
    () => load("ESPN", espnDay),
  )
}
