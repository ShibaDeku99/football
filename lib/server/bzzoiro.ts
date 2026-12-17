import { z } from "zod"
import { norm, type Detail, type Point, type Side, type TrackerAction } from "../models"
import { cache, optional, timestamp } from "./cache"

const fixture = z.object({
  id: z.number().int().positive(),
  home_team: z.string(),
  away_team: z.string(),
  event_date: timestamp,
  home_score: z.number().nullish(),
  away_score: z.number().nullish(),
})
const fixtures = z.object({ results: z.array(fixture.optional().catch(undefined)) })
const percent = z.number().min(0).max(100)
const point = z.object({ x: percent, y: percent })
const action = z.object({
  event: z.string(),
  player: z.string().min(1),
  pid: z.number().nullish(),
  pos: point,
  end: point.nullish(),
  assist: z.boolean().nullish(),
  body: z.string().nullish(),
})
const goal = z.object({
  type: z.literal("goal"),
  goal_type: z.literal("regular"),
  minute: z.number(),
  added_time: z.number().nullish(),
  home_score: z.number(),
  away_score: z.number(),
  is_home: z.boolean(),
  player: z.string(),
  player_id: z.number().nullish(),
  assist: z.string().nullish(),
  sequence: z.array(action).min(1).max(100),
})
const incidents = z.object({ event_id: z.number(), incidents: z.array(goal.optional().catch(undefined)) })
const squad = z.array(
  z.object({ id: z.number().nullish(), name: z.string(), jersey_number: z.number().nullish() }),
)
const team = z.object({ players: squad, substitutes: squad })
const lineups = z.object({
  event_id: z.number(),
  lineup_status: z.literal("confirmed"),
  lineups: z.object({ home: team, away: team }),
})

let retryAfter = 0
function read<T extends z.ZodType>(path: string, schema: T, ttl: number) {
  return cache("bsd:" + path, ttl, async () => {
    const token = process.env.BSD_TOKEN?.trim()
    if (!token || Date.now() < retryAfter) throw Error("BSD unavailable")
    const request = () =>
      fetch("https://sports.bzzoiro.com/api/v2/events/" + path, {
        headers: { Authorization: "Token " + token },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(3500),
      })
    const response = await request().catch((err: unknown) => {
      if (err instanceof TypeError || (err instanceof Error && err.name === "TimeoutError")) return request()
      throw err
    })
    if ([401, 403, 429].includes(response.status))
      retryAfter = Date.now() + 1000 * (Number(response.headers.get("Retry-After")) || 60)
    if (!response.ok) throw Error("BSD " + response.status)
    return schema.parse(await response.json())
  })
}

const labels: Record<string, string> = {
  pass: "Chuyền bóng",
  cross: "Tạt bóng",
  "ball-touch": "Chạm bóng",
  "ball-movement": "Dẫn bóng",
  "take-on": "Qua người",
  save: "Sút bị cản phá",
  interception: "Cắt bóng",
  "throw-in": "Ném biên",
  "free-kick": "Đá phạt",
  corner: "Phạt góc",
}
const club = (s: string) =>
  norm(s.replace(/^(?:fc|afc|cd|sc|club deportivo)\s+|\s+(?:fc|afc|cf|sc|balompié)$/gi, ""))
function matchesName(full: string, short: string) {
  if (norm(full) === norm(short)) return true
  const initial = short.match(/^(\p{L})\.\s+(.+)$/u)
  if (initial) return norm(full).startsWith(norm(initial[1])) && norm(full).endsWith(norm(initial[2]))
  return !short.includes(" ") && full.toLowerCase().startsWith(short.toLowerCase() + " ")
}
// BSD uses fixed pitch coordinates. The tracker stores each side facing right.
function position(pos: Point, side: Side): Point {
  const flip = (v: number) => Math.round((100 - v) * 1000) / 1000
  return side === "home" ? pos : { x: flip(pos.x), y: flip(pos.y) }
}

export async function withBuildups(d: Detail): Promise<Detail> {
  if (!process.env.BSD_TOKEN || !d.tracker?.length) return d
  // Keep the cached base feed intact so a delayed sequence can be fetched on the next poll.
  const tracker = d.tracker.map((e) => (e.kind === "goal" ? { ...e } : e))
  const pending = tracker.filter(
    (e) =>
      e.kind === "goal" &&
      e.side &&
      e.score &&
      e.title === "Vào!" &&
      (!e.buildup || e.buildup.source === "365Scores"),
  )
  if (!pending.length) return d
  const m = d.match,
    live = m.status === "live"
  const kickoff = Date.parse(m.date)
  const iso = (delta: number) => new Date(kickoff + delta).toISOString()
  const list = await read(
    "?date_from=" + iso(-120000) + "&date_to=" + iso(120000) + "&limit=200",
    fixtures,
    live ? 300 : 21600,
  )
  const candidates = list.results.filter(
    (f) =>
      f &&
      Math.abs(Date.parse(f.event_date) - kickoff) <= 120000 &&
      club(f.home_team) === club(m.home.name) &&
      club(f.away_team) === club(m.away.name) &&
      (live || (f.home_score === m.h && f.away_score === m.a)),
  )
  const match = candidates.length === 1 ? candidates[0] : undefined
  if (!match) return d
  const [data, teams] = await Promise.all([
    read(match.id + "/incidents/", incidents, live ? 15 : 21600),
    optional(read(match.id + "/lineups/", lineups, live ? 600 : 21600)),
  ])
  if (data.event_id !== match.id) return d
  for (const e of pending) {
    if (!e.side || !e.score) continue
    const side = e.side
    const matches = data.incidents.filter(
      (g) =>
        g &&
        g.is_home === (side === "home") &&
        g.home_score === e.score?.[0] &&
        g.away_score === e.score?.[1] &&
        g.minute + (g.added_time ? "+" + g.added_time : "") + "′" === e.time,
    )
    const g = matches.length === 1 ? matches[0] : undefined
    if (!g) continue
    const finish = g.sequence.at(-1)
    if (
      !finish ||
      finish.event !== "goal" ||
      (finish.pid != null && g.player_id != null && finish.pid !== g.player_id)
    )
      continue
    const roster = teams?.event_id === match.id ? teams.lineups[side] : undefined
    const players = roster ? [...roster.players, ...roster.substitutes] : []
    function participant(a: z.infer<typeof action>) {
      const p = a.pid == null ? undefined : players.find((p) => p.id === a.pid)
      const name = p?.name ?? a.player
      const members = d[side].members.filter(
        (member) =>
          (!p?.jersey_number || !member.number || member.number === String(p.jersey_number)) &&
          (matchesName(member.name, name) || matchesName(member.name, a.player)),
      )
      const member = members.length === 1 ? members[0] : undefined
      return { player: member?.name ?? name, playerId: member?.id }
    }
    const scorer = participant(finish)
    if (e.player && !matchesName(e.player, scorer.player) && !matchesName(e.player, g.player)) continue
    const steps: TrackerAction[] = []
    const passes: NonNullable<TrackerAction["passes"]> = []
    let assist = g.assist ?? undefined
    for (const [i, a] of g.sequence.slice(0, -1).entries()) {
      const who = participant(a)
      const start = position(a.pos, side),
        end = a.end ? position(a.end, side) : undefined
      const title = labels[a.event] ?? "Xử lý bóng"
      if (a.assist) assist = who.player
      steps.push({
        id: "bsd-" + e.id + "-" + i,
        time: e.time,
        side,
        ...who,
        kind: a.event === "save" ? "shot" : "play",
        title,
        text:
          who.player +
          " " +
          title.toLowerCase() +
          "." +
          (a.assist ? " Kiến tạo cho " + (e.player ?? scorer.player) + "." : ""),
        start,
        end,
        passes: passes.length ? passes.slice(-3) : undefined,
      })
      if (end && (a.event === "pass" || a.event === "cross")) passes.push({ start, end })
    }
    if (!steps.length) {
      if (!assist || e.buildup) continue
      steps.push({
        id: "bsd-assist-" + e.id,
        side,
        kind: "play",
        title: "Kiến tạo",
        player: assist,
        time: e.time,
        text: assist + " kiến tạo cho " + (e.player ?? scorer.player) + ".",
      })
    }
    const name = e.player ?? scorer.player
    const body =
      finish.body === "head"
        ? "đánh đầu"
        : finish.body === "left-foot"
          ? "sút chân trái"
          : finish.body === "right-foot"
            ? "sút chân phải"
            : undefined
    const text = name + (body ? " " + body : "") + " ghi bàn." + (assist ? " " + assist + " kiến tạo." : "")
    const start = position(finish.pos, side)
    e.start ??= start
    e.player ??= name
    e.playerId ??= scorer.playerId
    if (assist && !e.text.includes("kiến tạo.")) e.text += " " + assist + " kiến tạo."
    e.passes = passes.length ? passes.slice(-3) : undefined
    steps.push({
      id: e.id,
      kind: "goal",
      title: e.title,
      text,
      side,
      player: name,
      playerId: e.playerId,
      time: e.time,
      score: e.score,
      start,
      xg: e.xg,
      passes: e.passes,
    })
    e.buildup = {
      source: "Bzzoiro",
      assistOnly: g.sequence.length === 1,
      phase: e.buildup?.phase,
      assist,
      steps,
    }
  }
  return { ...d, tracker }
}
