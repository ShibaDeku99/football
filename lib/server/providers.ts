import { enrichMatch } from "./core"
import { matchForecast } from "./forecast"
import { withBuildups } from "./bzzoiro"
import { incidentTracker } from "./tracker"
import { findGame, mergeGame, supplementActivity, supplementGoals } from "./scores365"
import { pressures } from "./pressures"
import { z } from "zod"
import { norm, sides, type Detail, type Match, type Member, type Shot, type Side } from "../models"
import { espnDay, fotDay, sofaDay, sofaEvent, sofaMatch } from "./board"
import { cache, fot, id, json, numeric, optional, sofa } from "./cache"
import { espnDetail, sameName, setXg, understat } from "./detail"

const person = z.object({ id, name: z.string(), position: z.string().optional() })
export const sofaPlayer = z.object({
  player: person,
  shirtNumber: id.nullish(),
  substitute: z.boolean().optional(),
  statistics: z.record(z.string(), z.unknown()).optional(),
})
export function member(p: z.infer<typeof sofaPlayer>): Member {
  const stats = Object.fromEntries(
    Object.entries(p.statistics ?? {}).filter(
      (pair): pair is [string, number] => typeof pair[1] === "number",
    ),
  )
  return {
    name: p.player.name,
    id: "s" + p.player.id,
    sofaId: p.player.id,
    position: p.player.position,
    number: p.shirtNumber ?? undefined,
    starter: !p.substitute,
    rating: stats.rating,
    points: [],
    stats,
  }
}
const squad = z.object({ formation: z.string().optional(), players: z.array(sofaPlayer) })
const incident = z.object({
  incidentType: z.string(),
  incidentClass: z.string().optional(),
  time: z.number(),
  isHome: z.boolean().optional(),
  player: person.optional(),
  playerIn: person.optional(),
  playerOut: person.optional(),
})
const stat = z.object({ name: z.string(), home: z.string().nullish(), away: z.string().nullish() })
const group = z.object({ statisticsItems: z.array(stat) })
const graph = z.object({ graphPoints: z.array(z.object({ minute: z.number(), value: z.number() })) })
const point = z.object({ x: numeric, y: numeric })
const shot = z.object({
  player: person,
  isHome: z.boolean(),
  shotType: z.string(),
  time: z.number(),
  xg: numeric.nullish(),
  playerCoordinates: point,
})
function blank(m: Match): Detail {
  return {
    match: m,
    home: { members: [] },
    away: { members: [] },
    stats: [],
    shots: [],
    incidents: [],
    momentum: [],
    meetings: [],
  }
}
function paired(m: Match, items: Match[] | undefined) {
  return items?.find(
    (p) =>
      Math.abs(Date.parse(p.date) - Date.parse(m.date)) < 3600000 &&
      sameName(m.home.name, p.home.name) &&
      sameName(m.away.name, p.away.name),
  )
}
async function sofaInfo(d: Detail, key: string) {
  const base = sofa + "event/" + key + "/"
  const [lineups, incidents, stats, momentum, shots, coaches] = await Promise.all([
    optional(json(base + "lineups", z.object({ home: squad, away: squad }))),
    optional(json(base + "incidents", z.object({ incidents: z.array(incident) }))),
    optional(
      json(
        base + "statistics",
        z.object({ statistics: z.array(z.object({ period: z.string(), groups: z.array(group) })) }),
      ),
    ),
    optional(json(base + "graph", graph)),
    optional(json(base + "shotmap", z.object({ shotmap: z.array(shot) }))),
    optional(
      json(base + "managers", z.object({ homeManager: person.optional(), awayManager: person.optional() })),
    ),
  ])
  d.sofaId = key
  for (const s of sides) {
    const squad = lineups?.[s]
    if (squad?.players.length) {
      const members = squad.players.map((p) => {
        const data = member(p),
          found = d[s].members.find((o) => norm(o.name) === norm(data.name))
        return found
          ? { ...data, id: found.id, stats: { ...found.stats, ...data.stats }, points: found.points }
          : data
      })
      d[s] = { formation: squad.formation, members }
    }
    d[s].coach = (s === "home" ? coaches?.homeManager : coaches?.awayManager)?.name
  }
  if (incidents?.incidents.length) {
    const actions: Detail["incidents"] = []
    for (const a of [...incidents.incidents].reverse()) {
      if (!["goal", "substitution", "card"].includes(a.incidentType)) continue
      const p = a.player ?? a.playerIn
      if (p)
        actions.push({
          kind:
            a.incidentType === "goal"
              ? "goal"
              : a.incidentType === "substitution"
                ? "sub"
                : a.incidentClass === "yellow"
                  ? "yellow"
                  : "red",
          side: a.isHome ? "home" : "away",
          time: a.time + "′",
          title: p.name,
          detail: a.playerOut?.name ?? a.incidentClass,
        })
    }
    if (actions.length) d.incidents = actions
  }
  const all = stats?.statistics.find((s) => s.period === "ALL")
  if (all) {
    const numbers = all.groups.flatMap((g) =>
      g.statisticsItems.flatMap((i) => {
        const home = parseFloat(i.home ?? ""),
          away = parseFloat(i.away ?? "")
        return Number.isFinite(home) && Number.isFinite(away)
          ? [{ name: i.name, home, away, percent: i.home?.includes("%") }]
          : []
      }),
    )
    if (numbers.length) d.stats = numbers
  }
  if (momentum?.graphPoints.length) {
    d.momentum = momentum.graphPoints.map((v) => v.value)
    d.activity = undefined
    d.momentumTimes = momentum.graphPoints.map((p) => p.minute + "′")
    d.momentumSource = "Sofascore"
  }
  if (shots?.shotmap.length)
    setXg(
      d,
      shots.shotmap.map((p) => ({
        player: p.player.name,
        side: p.isHome ? "home" : "away",
        minute: p.time,
        x: 100 - p.playerCoordinates.x,
        y: p.playerCoordinates.y,
        goal: p.shotType === "goal",
        result: p.shotType,
        xg: p.xg ?? undefined,
      })),
      "Sofascore",
    )
}
const fotShot = z.object({
  teamId: id,
  playerName: z.string(),
  x: numeric,
  y: numeric,
  min: numeric,
  eventType: z.string(),
  expectedGoals: numeric.nullish(),
})
const fotStat = z.object({
  title: z.string().optional(),
  stats: z.array(z.union([z.string(), z.number(), z.null()])),
})
const fotDetail = z.object({
  general: z.object({ homeTeam: z.object({ id }) }),
  content: z.object({
    shotmap: z.object({ shots: z.array(fotShot) }).nullish(),
    stats: z
      .object({
        Periods: z.object({ All: z.object({ stats: z.array(z.object({ stats: z.array(fotStat) })) }) }),
      })
      .nullish(),
  }),
})
async function fotInfo(d: Detail, key: string) {
  const { general, content } = await json(fot + "matchDetails?matchId=" + key, fotDetail, 3200)
  const shots: Shot[] = (content.shotmap?.shots ?? []).map((s) => ({
    side: s.teamId === general.homeTeam.id ? "home" : "away",
    x: (s.x / 105) * 100,
    y: (1 - s.y / 68) * 100,
    xg: s.expectedGoals ?? undefined,
    minute: s.min,
    player: s.playerName,
    result: s.eventType,
    goal: s.eventType === "Goal",
  }))
  for (const item of content.stats?.Periods.All.stats.flatMap((g) => g.stats) ?? []) {
    const [home, away] = item.stats.map((t) => parseFloat(String(t)))
    if (
      !item.title ||
      !Number.isFinite(home) ||
      !Number.isFinite(away) ||
      d.stats.some((s) => norm(s.name) === norm(item.title!))
    )
      continue
    d.stats.push({
      name: item.title,
      home,
      away,
      percent: String(item.stats[0]).includes("%") || /possession/i.test(item.title),
    })
  }
  if (shots.length) setXg(d, shots, "FotMob")
}
export async function detail(key: string): Promise<Detail> {
  const base = await cache<Detail>(
    "full:forecast:" + key,
    (d) => (d.match.status === "finished" ? 21600 : d.match.status === "live" ? 12 : 45),
    async () => {
      let d: Detail
      if (/^\d+$/.test(key)) d = structuredClone(await espnDetail(key))
      else {
        let m: Match
        if (key.startsWith("s")) {
          const { event } = await json(sofa + "event/" + key.slice(1), z.object({ event: sofaEvent }))
          m = sofaMatch(event)
        } else {
          const { general } = await json(
            fot + "matchDetails?matchId=" + key.slice(1),
            z.object({ general: z.object({ matchTimeUTCDate: z.string() }) }),
          )
          const match = (await fotDay(general.matchTimeUTCDate.slice(0, 10))).find((v) => v.id === key)
          if (!match) throw Error("Match unavailable")
          m = match
        }
        const esp = paired(m, await optional(espnDay(m.date.slice(0, 10))))
        const found = esp && (await optional(espnDetail(esp.id)))
        d = found
          ? {
              ...structuredClone(found),
              match: { ...m, home: found.match.home, away: found.match.away, league: found.match.league },
            }
          : blank(m)
      }
      const forecast = optional(matchForecast(d.match))
      const supplement = optional(findGame(d.match))
      if (d.match.source === "ESPN") await optional(enrichMatch(d))
      await optional(pressures(d))
      const day = d.match.date.slice(0, 10)
      const [s, f] = await Promise.all([
        key.startsWith("s") ? key : optional(sofaDay(day)).then((list) => paired(d.match, list)?.id),
        key.startsWith("f") ? key : optional(fotDay(day)).then((list) => paired(d.match, list)?.id),
      ])
      if (s) await optional(sofaInfo(d, s.slice(1)))
      if (f) await optional(fotInfo(d, f.slice(1)))
      if (!d.shots.some((s) => s.xg != null)) await optional(understat(d))
      const game = await supplement
      if (!d.tracker?.length && d.incidents.length) incidentTracker(d)
      if (game) {
        mergeGame(d, game)
        await Promise.all([
          optional(supplementGoals(d, game)),
          (d.activity || !d.momentum.length) && optional(supplementActivity(d, game)),
        ])
      }
      d.forecast = await forecast
      return d
    },
  )
  return withBuildups(base).catch(() => ({ ...base, buildupPending: true }))
}
export function heatmap(event: string, player: string) {
  return cache("heat:" + event + ":" + player, 600, () =>
    json(sofa + "event/" + event + "/player/" + player + "/heatmap", z.object({ heatmap: z.array(point) })),
  )
}
export async function seasonHeat(athlete: string, league: string, season: string) {
  return (
    await json(
      sofa + "player/" + athlete + "/unique-tournament/" + league + "/season/" + season + "/heatmap/overall",
      z.object({ points: z.array(point) }),
    )
  ).points
}
