import { z } from "zod"
import { recordActivity, type Attack } from "./activity"
import { recordTracker, trackingFields } from "./tracker"
import type { Detail, Lineup, Match, Play, Shot, Side, Stat, Team } from "../models"
import { norm } from "../models"
import { cache, espn, id, json, numeric, timestamp } from "./cache"
import { competitor, eventSchema, match, statistic, team, venue } from "./espn"

const athlete = z.object({ id: id.optional(), displayName: z.string() })
const play = z.object({
  id: id.optional(),
  type: z.object({ type: z.string().optional(), text: z.string().optional() }),
  team: athlete.optional(),
  clock: z.object({ displayValue: z.string(), value: z.number() }),
  participants: z.array(z.object({ athlete: athlete.optional() })).optional(),
  ...trackingFields,
  shortText: z.string().optional(),
})
const roster = z.object({
  homeAway: z.enum(["home", "away"]),
  formation: z.string().optional(),
  roster: z
    .array(
      z.object({
        athlete: athlete.extend({ id }),
        jersey: id.optional(),
        starter: z.boolean().optional(),
        position: z.object({ abbreviation: z.string() }).optional(),
        stats: z.array(statistic).optional(),
      }),
    )
    .default([]),
})
const summary = z.object({
  header: eventSchema,
  gameInfo: z.object({ venue: venue.optional() }).optional(),
  boxscore: z
    .object({
      teams: z
        .array(z.object({ team: z.object({ id }), statistics: z.array(statistic).optional() }))
        .optional(),
    })
    .optional(),
  rosters: z.array(roster).optional(),
  keyEvents: z.array(play).optional(),
  commentary: z.array(z.object({ play: play.optional() })).optional(),
  seasonseries: z
    .array(
      z.object({
        type: z.string().optional(),
        events: z.array(z.object({ id, date: timestamp, competitors: z.array(competitor) })).optional(),
      }),
    )
    .optional(),
})
function statsOf(data: z.infer<typeof summary>, t: Team) {
  const stats = data.boxscore?.teams?.find((x) => x.team.id === t.id)?.statistics ?? []
  return Object.fromEntries(stats.map((s) => [s.name, s.value ?? Number(s.displayValue)]))
}
function comparisons(data: z.infer<typeof summary>, m: Match) {
  const h = statsOf(data, m.home),
    a = statsOf(data, m.away)
  const labels: Record<string, string> = {
    possessionPct: "Possession",
    totalShots: "Shots",
    shotsOnTarget: "Shots on target",
    expectedGoals: "Expected goals (xG)",
    wonCorners: "Corners",
    foulsCommitted: "Fouls",
    totalPasses: "Passes",
    passPct: "Pass accuracy",
    saves: "Saves",
    offsides: "Offsides",
    totalTackles: "Tackles",
    interceptions: "Interceptions",
    yellowCards: "Yellow cards",
    redCards: "Red cards",
  }
  for (const t of [h, a])
    if (t.totalPasses > 0 && Number.isFinite(t.accuratePasses))
      t.passPct = Math.round((100 * t.accuratePasses) / t.totalPasses)
    else if (t.passPct <= 1) t.passPct *= 100
  const stats: Stat[] = []
  for (const [key, name] of Object.entries(labels))
    if (Number.isFinite(h[key]) && Number.isFinite(a[key]))
      stats.push({ name, home: h[key], away: a[key], percent: key.endsWith("Pct") })
  return stats
}
function convert(data: z.infer<typeof summary>): Detail {
  const m = match(data.header)
  m.venue = data.gameInfo?.venue?.fullName
  const side = (e: z.infer<typeof play>) =>
    e.team?.id === m.home.id || e.team?.displayName === m.home.name
      ? "home"
      : e.team?.id === m.away.id || e.team?.displayName === m.away.name
        ? "away"
        : undefined
  const incidents: Play[] = []
  for (const e of data.keyEvents ?? []) {
    const t = e.type.type ?? ""
    const kind = e.scoringPlay
      ? "goal"
      : /red-card|second-yellow/.test(t)
        ? "red"
        : t === "yellow-card"
          ? "yellow"
          : t === "substitution"
            ? "sub"
            : null
    if (!kind) continue
    const players = e.participants?.map((p) => p.athlete?.displayName)
    incidents.push({
      side: side(e),
      playerId: e.participants?.[0]?.athlete?.id,
      outId: kind === "sub" ? e.participants?.[1]?.athlete?.id : undefined,
      time: e.clock.displayValue,
      kind,
      title: players?.[0] ?? e.shortText ?? e.type.text ?? t,
      detail: kind === "sub" ? players?.[1] : kind === "goal" ? e.type.text : undefined,
    })
  }
  const shots: Shot[] = [],
    attacks: Attack[] = []
  const seen = new Set<string>(),
    touches = new Map<string, { x: number; y: number }[]>()
  for (const { play: e } of data.commentary ?? []) {
    if (!e || (e.id && seen.has(e.id))) continue
    if (e.id) seen.add(e.id)
    const s = side(e),
      t = e.type.type ?? ""
    if (!s) continue
    const minute = Math.max(1, Math.ceil(e.clock.value / 60))
    const attempt = /^shot-|^goal($|---)|^penalty-(scored|saved|missed)/.test(t) || e.scoringPlay
    if (attempt || t === "corner-awarded") {
      attacks.push({
        time: e.clock.displayValue || String(minute),
        side: s,
        kind: attempt ? "shot" : "corner",
      })
    }
    const x = e.fieldPositionX,
      y = e.fieldPositionY
    if (x == null || y == null || x < 0 || x > 100 || y < 0 || y > 100) continue
    const player = e.participants?.[0]?.athlete?.displayName
    if (attempt)
      shots.push({
        side: s,
        x,
        y,
        minute,
        player: player ?? m[s].name,
        playerId: e.participants?.[0]?.athlete?.id,
        goal: !!e.scoringPlay || t.startsWith("goal"),
        result: e.type.text ?? t,
      })
    if (player) {
      const key = s + norm(player)
      if (!touches.has(key)) touches.set(key, [])
      touches.get(key)!.push({ x, y })
    }
  }
  const lineup = (side: Side): Lineup => {
    const squad = data.rosters?.find((r) => r.homeAway === side)
    return {
      formation: squad?.formation,
      members: (squad?.roster ?? []).map((r) => ({
        id: r.athlete.id,
        name: r.athlete.displayName,
        starter: !!r.starter,
        position: r.position?.abbreviation,
        number: r.jersey,
        stats: Object.fromEntries(
          (r.stats ?? []).flatMap((s) => (s.value == null ? [] : [[s.name, s.value]])),
        ),
        points: touches.get(side + norm(r.athlete.displayName)) ?? [],
      })),
    }
  }
  const meetings: Match[] = []
  for (const e of data.seasonseries?.find((x) => x.type === "head-to-head")?.events ?? []) {
    const h = e.competitors.find((c) => c.homeAway === "home"),
      a = e.competitors.find((c) => c.homeAway === "away")
    if (
      h &&
      a &&
      e.id !== m.id &&
      h.score != null &&
      a.score != null &&
      Date.parse(e.date) < Date.parse(m.date)
    )
      meetings.push({
        id: e.id,
        date: e.date,
        league: m.league,
        source: "ESPN",
        home: team(h.team),
        away: team(a.team),
        h: h.score,
        a: a.score,
        status: "finished",
        clock: "FT",
      })
  }
  const detail: Detail = {
    match: m,
    incidents,
    stats: comparisons(data, m),
    home: lineup("home"),
    away: lineup("away"),
    meetings,
    shots,
    shotSource: "ESPN",
    momentum: [],
  }
  recordActivity(detail, attacks, "ESPN")
  const commentary = data.commentary?.flatMap((c) => (c.play ? [c.play] : [])) ?? []
  recordTracker(
    detail,
    [...commentary, ...(data.keyEvents ?? [])]
      .sort((a, b) => a.clock.value - b.clock.value)
      .map((e) => ({
        ...e,
        side: side(e),
        playerId: e.participants?.[0]?.athlete?.id,
        player: e.participants?.[0]?.athlete?.displayName,
        second: e.participants?.[1]?.athlete?.displayName,
      })),
  )
  return detail
}
export function espnDetail(key: string) {
  return cache<Detail>(
    "summary:" + key,
    (d) => (d.match.status === "finished" ? 43200 : d.match.status === "live" ? 12 : 45),
    async () => {
      const data = await json(espn + "all/summary?event=" + key, summary)
      if (data.header.id !== key) throw Error("Match mismatch")
      return convert(data)
    },
  )
}
export function setXg(
  detail: Detail,
  shots: Shot[],
  source: string,
  totals?: { home: number; away: number },
) {
  if (shots.length) {
    detail.shots = shots
    detail.shotSource = source
  }
  if (totals && !detail.stats.some((s) => s.name.includes("xG")))
    detail.stats.splice(3, 0, { name: "Expected goals (xG)", ...totals })
  for (const s of ["home", "away"] as const)
    for (const member of detail[s].members) {
      const attempts = shots.filter((shot) => shot.side === s && norm(shot.player) === norm(member.name))
      if (attempts.length && attempts.every((a) => a.xg != null))
        member.stats.xg = Number(attempts.reduce((n, a) => n + a.xg!, 0).toFixed(2))
    }
}
const shotSchema = z.object({
  X: numeric,
  Y: numeric,
  xG: numeric,
  minute: numeric,
  result: z.string(),
  player: z.string(),
})
const underGame = z.object({
  id,
  datetime: z.string(),
  h: z.object({ title: z.string() }),
  a: z.object({ title: z.string() }),
  xG: z.object({ h: numeric.nullish(), a: numeric.nullish() }),
})
const underLeagues: Record<string, string> = {
  "eng.1": "EPL",
  "ger.1": "Bundesliga",
  "esp.1": "La_liga",
  "ita.1": "Serie_A",
  "fra.1": "Ligue_1",
}
export function sameName(a: string, b: string) {
  const one = norm(a),
    two = norm(b)
  return one === two || (Math.min(one.length, two.length) >= 5 && (one.includes(two) || two.includes(one)))
}
export async function understat(d: Detail) {
  const m = d.match,
    league = underLeagues[m.league.id]
  if (!m.season || !league || m.status !== "finished") return
  const base = "https://understat.com/"
  const list = await cache("under:" + league + m.season, 1800, () =>
    json(base + "getLeagueData/" + league + "/" + m.season, z.object({ dates: z.array(underGame) }), 3000),
  )
  const event = list.dates.find(
    (e) =>
      e.datetime.slice(0, 10) === m.date.slice(0, 10) &&
      sameName(m.home.name, e.h.title) &&
      sameName(m.away.name, e.a.title),
  )
  if (!event) return
  const group = z.object({ h: z.array(shotSchema), a: z.array(shotSchema) })
  const { shots } = await json(base + "getMatchData/" + event.id, z.object({ shots: group }), 3500)
  const points = (side: Side) =>
    (side === "home" ? shots.h : shots.a).map((s) => ({
      x: s.X * 100,
      y: (1 - s.Y) * 100,
      xg: s.xG,
      minute: s.minute,
      goal: s.result === "Goal",
      result: s.result,
      player: s.player,
      side,
    }))
  setXg(
    d,
    [...points("home"), ...points("away")],
    "Understat",
    event.xG.h != null && event.xG.a != null
      ? { home: +event.xG.h.toFixed(2), away: +event.xG.a.toFixed(2) }
      : undefined,
  )
}
