import { z } from "zod"
import leagues from "../leagues.json"
import type { Team, Match, League } from "../models"
import { id, numeric, timestamp } from "./cache"

export const badge = (id: string) => "/api/image/team/" + id
export const teamSchema = z.object({
  id,
  displayName: z.string(),
  abbreviation: z.string().optional(),
  color: z.string().optional(),
  form: z.string().optional(),
})
export function team(t: z.infer<typeof teamSchema>): Team {
  return {
    id: t.id,
    name: t.displayName,
    logo: badge(t.id),
    abbr: t.abbreviation,
    color: t.color && /^[a-f\d]{6}$/i.test(t.color) ? "#" + t.color : undefined,
    form: t.form,
  }
}
export const leagueSchema = z.object({
  id,
  slug: z.string(),
  name: z.string(),
  abbreviation: z.string().optional(),
})
export function league(uid: string, name?: string, slug?: string, country?: string): League {
  return (
    leagues.find((l) => l.uid === uid || l.id === slug) ?? {
      id: slug ?? "espn-" + uid,
      uid,
      name: name || "Football",
      country: country ?? "",
    }
  )
}
export const competitor = z.object({
  homeAway: z.enum(["home", "away"]),
  team: teamSchema,
  form: z.string().optional(),
  score: z.union([numeric, z.object({ value: z.number() }).transform((s) => s.value)]).nullish(),
})
export const venue = z.object({
  fullName: z.string().optional(),
  address: z.object({ country: z.string().optional(), city: z.string().optional() }).optional(),
})
export const competition = z.object({
  date: timestamp,
  competitors: z.array(competitor).length(2),
  venue: venue.optional(),
  altGameNote: z.string().optional(),
  status: z.object({
    displayClock: z.string().optional(),
    type: z.object({
      state: z.string(),
      shortDetail: z.string().optional(),
      description: z.string().optional(),
      name: z.string().optional(),
    }),
  }),
})
export const eventSchema = z.object({
  id,
  uid: z.string().default(""),
  season: z.object({ year: z.number() }).optional(),
  league: leagueSchema.optional(),
  competitions: z.array(competition).nonempty(),
})
export const events = z.object({
  events: z.array(z.unknown()).transform((items) => {
    const results = items.flatMap((i) => {
      const p = eventSchema.safeParse(i)
      return p.success ? [p.data] : []
    })
    if (items.length && !results.length) throw Error("Invalid events")
    return results
  }),
})
export function match(e: z.infer<typeof eventSchema>): Match {
  const c = e.competitions[0],
    s = c.status.type
  const [home, away] = [...c.competitors].sort((a, b) =>
    a.homeAway === b.homeAway ? 0 : a.homeAway === "home" ? -1 : 1,
  )
  const [name, round] = c.altGameNote?.split(", ") ?? []
  const l = league(
    e.league?.id ?? e.uid.match(/~l:(\d+)/)?.[1] ?? "",
    e.league?.name ?? name,
    e.league?.slug,
    c.venue?.address?.country,
  )
  const status = /POSTPONED|CANCEL|SUSPEND|ABANDON/.test(s.name ?? "")
    ? "other"
    : s.state === "in"
      ? "live"
      : s.state === "post"
        ? "finished"
        : "scheduled"
  const show = status === "live" || status === "finished"
  return {
    id: e.id,
    source: "ESPN",
    league: l,
    date: c.date,
    season: e.season?.year,
    round,
    venue: c.venue?.fullName,
    home: { ...team(home.team), form: home.form ?? home.team.form },
    away: { ...team(away.team), form: away.form ?? away.team.form },
    h: show ? (home.score ?? undefined) : undefined,
    a: show ? (away.score ?? undefined) : undefined,
    status,
    clock:
      status === "live"
        ? (s.shortDetail ?? c.status.displayClock ?? "Live")
        : status === "finished"
          ? (s.shortDetail ?? "FT")
          : status === "other"
            ? (s.description ?? "Delayed")
            : "",
  }
}
export const statistic = z.object({
  name: z.string(),
  value: z.number().optional(),
  displayValue: z.string().optional(),
})
