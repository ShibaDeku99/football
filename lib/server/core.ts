import { z } from "zod"
import {
  sides,
  type Detail,
  type Point,
  type Shot,
  type Side,
  type Pressing,
  type SeasonWins,
} from "../models"
import { cache, id, json, optional } from "./cache"
import { setXg } from "./detail"
import { recordTracker, trackingFields } from "./tracker"

const base = "https://sports.core.api.espn.com/v2/sports/soccer/leagues/"
const reference = z.object({ $ref: z.string() }).transform((r) => r.$ref.match(/\/(\d+)(?:\?|$)/)?.[1])
const action = z.object({
  id,
  ...trackingFields,
  type: z.object({ type: z.string().optional(), text: z.string().optional() }),
  team: reference.optional(),
  participants: z.array(z.object({ athlete: reference.optional(), type: z.string().nullish() })).optional(),
  clock: z.object({ value: z.number(), displayValue: z.string().nullish() }),
  addedClock: z.object({ value: z.number() }).nullish().catch(undefined),
  period: z.object({ number: z.number() }).nullish().catch(undefined),
  possessionId: id.nullish().catch(undefined),
  shotInfo: z.object({ text: z.string() }).nullish().catch(undefined),
})
const playPage = z.object({
  items: z.array(action),
  pageCount: z.number().int().positive().max(6),
  count: z.number().int().nonnegative(),
})
const probabilities = z.object({
  items: z.array(z.object({ competitor: reference, probability: z.number(), displayClock: z.string() })),
})
const touch =
  /^(pass|ball-touch|clear|goal-kick|tackle|interception|throw-in|cross|goal|take-on|free-kick|shot-|claim|keeper-sweeper|save|smother|punch)/
async function actions(url: string) {
  const first = await json(url + "plays?limit=1000", playPage, 8000)
  const rest = await Promise.all(
    Array.from({ length: first.pageCount - 1 }, (_, i) =>
      json(url + "plays?limit=1000&page=" + (i + 2), playPage, 8000),
    ),
  )
  const items = [first, ...rest].flatMap((p) => p.items)
  return {
    items,
    complete: items.length === first.count && new Set(items.map((a) => a.id)).size === first.count,
  }
}
const defense = new Set(["tackle", "attempted-tackle", "interception", "foul", "blocked-pass"])
// ESPN records x in the acting team's direction. Both counts must use the same physical area.
function countPressing(home: string, away: string, plays: z.infer<typeof action>[]) {
  const passes = { home: 0, away: 0 },
    actions = { home: 0, away: 0 }
  const perPlayer = new Map<string, number>()
  for (const a of plays) {
    const type = a.type.type ?? ""
    if (a.valid === false || (type !== "pass" && type !== "cross" && !defense.has(type))) continue
    const side = a.team === home ? "home" : a.team === away ? "away" : undefined
    const x = a.fieldPositionX
    if (!side || x == null || x < 0 || x > 100) return
    if (defense.has(type)) {
      if (x < 100 / 3) continue
      actions[side]++
      const player = a.participants?.[0]?.athlete
      if (player) perPlayer.set(player, (perPlayer.get(player) ?? 0) + 1)
    } else if (x <= 200 / 3) passes[side === "home" ? "away" : "home"]++
  }
  if (!passes.home || !passes.away) return
  return { passes, actions, perPlayer }
}
function measurePressing(d: Detail, plays: z.infer<typeof action>[]) {
  const counts = countPressing(d.match.home.id, d.match.away.id, plays)
  if (!counts) return
  const { passes, actions, perPlayer } = counts
  d.pressing ??= { home: {}, away: {} }
  for (const side of sides) {
    const stat = d.pressing[side]
    stat.passes = passes[side]
    stat.actions = actions[side]
    if (stat.actions) stat.ppda = Number((stat.passes / stat.actions).toFixed(2))
    for (const p of d[side].members) {
      const count = perPlayer.get(p.id)
      if (count != null) p.stats.pressActions = count
    }
  }
}
export function previousPressing(code: string, game: { id: string; home: string; away: string }) {
  return cache("previous-press:" + game.id, 86400, async () => {
    const url = base + code + "/events/" + game.id + "/competitions/" + game.id + "/"
    const feed = await actions(url)
    if (!feed.complete) return
    const counts = countPressing(game.home, game.away, feed.items)
    if (counts) return { passes: counts.passes, actions: counts.actions }
  })
}

export function previousTeamStats(code: string, event: string, team: string) {
  return cache("previous-stats:" + event + ":" + team, 86400, async () => {
    const url = base + code + "/events/" + event + "/competitions/" + event + "/competitors/" + team
    const data = await json(url + "/statistics", seasonStats, 5000)
    const map = new Map(data.splits.categories.flatMap((c) => c.stats).map((s) => [s.name, s.value]))
    const get = (name: string) => {
      const value = map.get(name)
      return value != null && value >= 0 ? value : undefined
    }
    // Some feeds zero-fill all xG fields even when they record several attempts.
    const xg = get("expectedGoals"),
      xga = get("expectedGoalsConceded")
    const valid = xg !== undefined && (xg > 0 || get("totalShots") === 0)
    const against = xga !== undefined && (xga > 0 || get("shotsFaced") === 0)
    return {
      xg: valid ? xg : undefined,
      xga: against ? xga : undefined,
      npxg: valid ? get("expectedGoalsNonPenalty") : undefined,
      npxga: against ? get("expectedGoalsNonPenaltyConceded") : undefined,
      set: valid ? get("expectedGoalsSetPlay") : undefined,
      ppda: get("ppda"),
      box: get("attemptsIbox"),
      wins: get("possWonAtt3rd"),
    }
  })
}
async function pressingStats(url: string, team: string): Promise<Pressing> {
  const data = await json(url + "competitors/" + team + "/statistics", seasonStats)
  const stat = data.splits.categories.flatMap((c) => c.stats).find((s) => s.name === "possWonAtt3rd")
  return { finalThirdWins: stat && stat.value >= 0 ? stat.value : undefined }
}
export async function enrichMatch(d: Detail) {
  const m = d.match
  if (m.status === "scheduled" || m.status === "other" || !/^\d+$/.test(m.id)) return
  const url = base + m.league.id + "/events/" + m.id + "/competitions/" + m.id + "/"
  const duration = m.status === "finished" ? 86400 : 45
  const wins = (side: Side) =>
    optional(cache("wins:" + m.id + ":" + m[side].id, duration, () => pressingStats(url, m[side].id)))
  const [feed, momentum, home, away] = await Promise.all([
    optional(cache("plays:" + m.id, m.status === "live" ? 12 : duration, () => actions(url))),
    optional(cache("momentum:" + m.id, duration, () => json(url + "momentum?limit=200", probabilities))),
    wins("home"),
    wins("away"),
  ])
  if (home?.finalThirdWins != null || away?.finalThirdWins != null)
    d.pressing = { home: home ?? {}, away: away ?? {} }
  const plays = feed?.items
  if (feed?.complete) measurePressing(d, feed.items)
  if (
    momentum?.items.length &&
    momentum.items.every((i) => i.competitor === m.home.id || i.competitor === m.away.id)
  ) {
    d.momentum = momentum.items.map((i) => (i.competitor === m.home.id ? 1 : -1) * i.probability)
    d.activity = undefined
    d.momentumTimes = momentum.items.map((i) => i.displayClock)
    d.momentumSource = "Attacking momentum by minute, including added time · ESPN"
  }
  if (!plays?.length) return
  const members = new Map(sides.flatMap((s) => d[s].members.map((p) => [p.id, p] as const)))
  recordTracker(
    d,
    plays.map((a) => {
      const playerId = a.participants?.[0]?.athlete
      const secondId = a.participants?.[1]?.athlete
      const assistId = a.participants?.find((p) => p.type === "assister")?.athlete
      return {
        ...a,
        side: sides.find((s) => m[s].id === a.team),
        playerId,
        player: playerId ? members.get(playerId)?.name : undefined,
        second: secondId ? members.get(secondId)?.name : undefined,
        assist: assistId ? members.get(assistId)?.name : undefined,
      }
    }),
  )
  const shots: Shot[] = [],
    points = new Map<string, Point[]>(),
    seen = new Set<string>()
  for (const a of plays) {
    const x = a.fieldPositionX,
      y = a.fieldPositionY,
      type = a.type.type ?? ""
    if (a.valid === false || x == null || y == null || x < 0 || x > 100 || y < 0 || y > 100 || seen.has(a.id))
      continue
    seen.add(a.id)
    const pid = a.participants?.[0]?.athlete,
      person = pid ? members.get(pid) : undefined
    if (person && touch.test(type)) {
      if (!points.has(person.id)) points.set(person.id, [])
      points.get(person.id)!.push({ x, y })
    }
    const side = a.team === m.home.id ? "home" : a.team === m.away.id ? "away" : undefined
    if (side && (a.expectedGoals != null || type.startsWith("shot-") || a.scoringPlay)) {
      shots.push({
        side,
        x,
        y,
        minute: Math.max(1, Math.ceil(a.clock.value / 60)),
        goal: !!a.scoringPlay,
        player: person?.name ?? m[side].name,
        playerId: person?.id,
        result: a.type.text ?? type,
        xg: a.expectedGoals ?? undefined,
      })
    }
  }
  if (points.size) {
    for (const member of members.values()) {
      member.points = points.get(member.id) ?? []
      if (member.points.length) member.stats.located = member.points.length
    }
    d.heatSource = "Recorded on-ball actions · ESPN"
  }
  if (shots.length >= d.shots.length && shots.length) {
    const count = d.stats.find((s) => s.name === "Shots")
    const complete =
      shots.every((s) => s.xg != null) &&
      count &&
      sides.every((s) => shots.filter((p) => p.side === s).length === count[s])
    const sum = (side: string) =>
      Number(
        shots
          .filter((s) => s.side === side)
          .reduce((n, p) => n + p.xg!, 0)
          .toFixed(2),
      )
    setXg(d, shots, "ESPN", complete ? { home: sum("home"), away: sum("away") } : undefined)
  }
}
const seasonStats = z.object({
  splits: z.object({
    categories: z.array(z.object({ stats: z.array(z.object({ name: z.string(), value: z.number() })) })),
  }),
})
const appearances = z.object({
  events: z.object({
    pageCount: z.literal(1),
    items: z.array(z.object({ event: reference, teamId: id, played: z.boolean() })),
  }),
})
export async function playerGames(code: string, year: number, player: string) {
  const log = await json(
    base + code + "/seasons/" + year + "/athletes/" + player + "/eventlog?limit=100",
    appearances,
  )
  return log.events.items.flatMap((e) =>
    e.played && e.event && /^\d+$/.test(e.teamId) ? [{ event: e.event, team: e.teamId }] : [],
  )
}
export async function seasonWins(
  code: string,
  season: string,
  games: { event: string; team: string }[],
  player?: string,
) {
  const totals: SeasonWins = {
    season,
    games: 0,
    attack: { wins: 0, covered: 0 },
    midfield: { wins: 0, covered: 0 },
    defense: { wins: 0, covered: 0 },
  }
  async function zones({ event, team }: { event: string; team: string }) {
    const url =
      base +
      code +
      "/events/" +
      event +
      "/competitions/" +
      event +
      "/competitors/" +
      team +
      (player ? "/roster/" + player + "/statistics/0" : "/statistics")
    return cache("zones:" + url, 86400, async () => {
      const data = await json(url, seasonStats, 4500)
      const stats = new Map(data.splits.categories.flatMap((c) => c.stats).map((s) => [s.name, s.value]))
      if (player && stats.get("appearances") === 0) return null
      const attack = stats.get("possWonAtt3rd"),
        midfield = stats.get("possWonMid3rd"),
        defense = stats.get("possWonDef3rd")
      return { attack, midfield, defense }
    })
  }
  for (let i = 0; i < games.length; i += 3) {
    const rows = await Promise.all(games.slice(i, i + 3).map((g) => optional(zones(g))))
    for (const row of rows) {
      if (row === null) continue
      totals.games++
      for (const zone of ["attack", "midfield", "defense"] as const) {
        const value = row?.[zone]
        if (value == null || value < 0) continue
        totals[zone].covered++
        totals[zone].wins += value
      }
    }
  }
  return totals
}
const labels: Record<string, string> = {
  possWonAtt3rd: "Final-third possession wins",
  avgExpectedGoals: "xG per match",
  avgExpectedGoalsConceded: "xG conceded per match",
  progressiveCarries: "Progressive carries",
  progressivePasses: "Progressive passes",
  touchesInOppBox: "Touches in opposition box",
  shotAssists: "Shot assists",
  duelsWon: "Duels won",
  totalTackles: "Tackles",
  interceptions: "Interceptions",
  recoveries: "Recoveries",
  totalPasses: "Passes",
  passPct: "Pass accuracy",
  possessionPct: "Possession",
  accurateCrosses: "Accurate crosses",
  touches: "Touches",
  minutes: "Minutes",
}
export async function metrics(code: string, year: number, kind: "teams" | "athletes", key: string) {
  const data = await json(
    base + code + "/seasons/" + year + "/types/1/" + kind + "/" + key + "/statistics",
    seasonStats,
  )
  const result: Record<string, number | string> = {}
  for (const s of data.splits.categories.flatMap((c) => c.stats)) {
    if (labels[s.name])
      result[labels[s.name]] = s.name.endsWith("Pct")
        ? Number((s.value * (s.name === "passPct" ? 100 : 1)).toFixed(1)) + "%"
        : Number(s.value.toFixed(2))
  }
  return result
}
