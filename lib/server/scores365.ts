import { z } from "zod"
import { norm, sides, type Detail, type Match } from "../models"
import { cache, id, json, optional, timestamp } from "./cache"
import { recordActivity, type Attack } from "./activity"

const base = "https://webws.365scores.com/web/"
const options = "/?appTypeId=5&langId=1&timezoneName=UTC&"
const club = z.object({
  id,
  name: z.string(),
  longName: z.string().nullish(),
  shortName: z.string().nullish(),
  score: z.number().nullish(),
})
const fixture = z.object({
  id,
  sportId: z.literal(1),
  startTime: timestamp,
  statusGroup: z.number(),
  homeCompetitor: club,
  awayCompetitor: club,
})
const calendar = z.object({
  games: z
    .array(fixture.optional().catch(undefined))
    .transform((games) => games.filter((g) => g !== undefined)),
})
const entry = z.object({
  id,
  status: z.number(),
  statusText: z.string().nullish().catch(undefined),
  ranking: z.number().nullish(),
  formation: z.object({ name: z.string() }).nullish(),
  stats: z.array(z.object({ name: z.string(), value: z.string() })).nullish(),
  heatMap: z.string().max(2048).nullish(),
})
const squad = club.extend({
  lineups: z
    .object({
      formation: z.string().nullish(),
      isProbable: z.boolean().nullish().catch(undefined),
      status: z.string().nullish().catch(undefined),
      members: z.array(entry),
    })
    .nullish(),
})
const result = z.object({
  game: fixture.extend({
    gameTimeDisplay: z.string().nullish(),
    events: z
      .array(
        z
          .object({
            num: z.number().int().positive(),
            competitorId: id,
            gameTime: z.number().int(),
            addedTime: z.number().int().nullish(),
            playerId: id,
            extraPlayers: z.array(id).nullish(),
            eventType: z.object({ id: z.literal(1), subTypeName: z.literal("Field Goal") }),
          })
          .optional()
          .catch(undefined),
      )
      .nullish()
      .catch(undefined),
    chartEvents: z
      .object({
        events: z.array(
          z
            .object({
              key: id,
              competitorNum: z.union([z.literal(1), z.literal(2)]),
              time: z.string(),
              type: z.number(),
              playerId: id.nullish().catch(undefined),
              side: z.number().min(0).max(100).nullish().catch(undefined),
              line: z.number().min(0).max(100).nullish().catch(undefined),
              outcome: z.object({ name: z.string() }).nullish().catch(undefined),
              xg: z.string().nullish().catch(undefined),
            })
            .optional()
            .catch(undefined),
        ),
      })
      .optional()
      .catch(undefined),
    playByPlay: z.object({ feedURL: z.string() }).optional().catch(undefined),
    homeCompetitor: squad,
    awayCompetitor: squad,
    members: z.array(
      z.object({
        id,
        athleteId: id.nullish(),
        competitorId: id,
        name: z.string(),
        jerseyNumber: z.number().nullish(),
      }),
    ),
  }),
})
type Game = z.infer<typeof result>["game"]

function gameById(key: string) {
  return cache<Game>(
    "365:game:" + key,
    (g) => (g.statusGroup === 4 ? 43200 : 30),
    async () => {
      const { game } = await json(base + "game" + options + "gameId=" + key, result)
      if (game.id !== key) throw Error("Unexpected fixture")
      return game
    },
  )
}

function clubMatches(name: string, team: z.infer<typeof club>) {
  const normalize = (s: string) =>
    norm(s.replace(/^club deportivo\s+/i, "CD ").replace(/^(?:fc|afc)\s+|\s+(?:fc|afc|cf|sc)$/gi, ""))
  return [team.name, team.longName, team.shortName].some((n) => n && normalize(n) === normalize(name))
}

const photoId = z.number().int().positive().transform(String)
const athlete = z.object({ id: photoId, name: z.string(), clubName: z.string().nullish() })
const squadPhotos = z.object({
  squads: z.array(z.object({ competitorId: photoId, athletes: z.array(athlete) })),
})
const people = z.object({ athletes: z.array(athlete.extend({ sportId: z.number() })) })
const teams = z.object({ competitors: z.array(club) })
const lookup = (value: string) => base + "search" + options + "sports=1&query=" + encodeURIComponent(value)

async function rosterPhotos(team: string) {
  const { competitors } = await json(lookup(team), teams, 3000)
  const ids = competitors.filter((c) => /^\d+$/.test(c.id) && clubMatches(team, c)).map((c) => c.id)
  if (!ids.length) return []
  const { squads } = await json(base + "squads" + options + "competitors=" + ids.join(","), squadPhotos, 3500)
  return squads.filter((s) => ids.includes(s.competitorId)).flatMap((s) => s.athletes)
}

function photoName(name: string) {
  return norm(
    name.toLowerCase().replaceAll("ø", "o").replaceAll("ł", "l").replaceAll("đ", "d").replaceAll("æ", "ae"),
  )
}

export async function portraitId(name: string, team: string, short?: string) {
  const key = photoName(name)
  if (!key) return
  if (team) {
    const roster = await optional(cache("photo:team:" + norm(team), 21600, () => rosterPhotos(team)))
    const players = roster?.filter((p) => photoName(p.name) === key)
    if (players?.length === 1) return players[0].id
    if (short && !players?.length) {
      const byAlias = roster?.filter((p) => photoName(p.name) === photoName(short))
      if (byAlias?.length === 1) return byAlias[0].id
    }
  }
  const { athletes } = await cache("photo:name:" + key, 21600, () => json(lookup(name), people, 3000))
  const matches = athletes.filter((p) => p.sportId === 1 && photoName(p.name) === key)
  const sameClub = matches.filter(
    (p) => team && p.clubName && clubMatches(team, { id: p.id, name: p.clubName }),
  )
  if (sameClub.length === 1) return sameClub[0].id
  if (matches.length === 1 && name.trim().includes(" ")) return matches[0].id
}

export async function findGame(m: Match) {
  const day = new Date(m.date).toISOString().slice(0, 10)
  const date = day.split("-").reverse().join("/")
  const { games } = await cache(
    "365:day:" + day,
    day < new Date().toISOString().slice(0, 10) ? 21600 : 60,
    () =>
      json(base + "games/allscores" + options + "sports=1&startDate=" + date + "&endDate=" + date, calendar),
  )
  const matches = (g: z.infer<typeof fixture>) =>
    Math.abs(Date.parse(g.startTime) - Date.parse(m.date)) < 1800000 &&
    clubMatches(m.home.name, g.homeCompetitor) &&
    clubMatches(m.away.name, g.awayCompetitor) &&
    (m.status !== "finished" || (g.homeCompetitor.score === m.h && g.awayCompetitor.score === m.a))
  const candidates = games.filter(matches)
  if (candidates.length !== 1) return
  const game = await gameById(candidates[0].id)
  if (matches(game)) return game
}

const commentary = z.object({
  Messages: z.array(
    z
      .object({
        InnerId: id,
        TypeName: z.enum(["corner", "goal"]),
        Players: z
          .array(z.object({ PID: id }))
          .nullish()
          .catch(undefined),
        Timeline: id,
        TimeLineSecondaryText: z.string().nullish(),
        Comment: z.string(),
      })
      .optional()
      .catch(undefined),
  ),
})

async function comments(game: Game, live: boolean) {
  const feed = game.playByPlay?.feedURL
  const fixtureId = feed && URL.canParse(feed) ? new URL(feed).searchParams.get("fixtureid") : null
  if (fixtureId && /^[a-z0-9]{1,64}$/i.test(fixtureId) && /^\d+$/.test(game.id)) {
    const url =
      "https://pbpgenerator.365scores.com/api/playbyplay/getcomments?fixtureid=" +
      fixtureId +
      "&sportifiergameid=" +
      game.id +
      "&lang=1&isLive=" +
      (live ? "True" : "False")
    return optional(cache("365:comments:" + game.id, live ? 20 : 21600, () => json(url, commentary, 3000)))
  }
}

export async function supplementActivity(d: Detail, game: Game) {
  const attacks: Attack[] = []
  const shots = new Set<string>()
  for (const shot of game.chartEvents?.events ?? []) {
    if (!shot || shot.type !== 0 || shots.has(shot.key)) continue
    shots.add(shot.key)
    attacks.push({ time: shot.time, side: shot.competitorNum === 1 ? "home" : "away", kind: "shot" })
  }
  const data = await comments(game, d.match.status === "live")
  if (data) {
    const corners = new Set<string>()
    for (const c of data.Messages) {
      if (c?.TypeName !== "corner" || corners.has(c.InnerId)) continue
      // Commentary can omit or reverse competitor numbers. Use the named corner recipient.
      const name = c.Comment.match(/^Corner,\s*(.+?)\.(?:\s+Conceded by|\s*$)/i)?.[1]
      if (!name) continue
      const matches = sides.filter(
        (s) =>
          norm(name) === norm(d.match[s].name) ||
          clubMatches(name, s === "home" ? game.homeCompetitor : game.awayCompetitor),
      )
      if (matches.length !== 1) continue
      corners.add(c.InnerId)
      attacks.push({ side: matches[0], time: c.Timeline + (c.TimeLineSecondaryText ?? ""), kind: "corner" })
    }
  }
  recordActivity(d, attacks, "365Scores", game.gameTimeDisplay ?? undefined)
}

// Field goals can have a named assister even when no pass locations are published.
export async function supplementGoals(d: Detail, game: Game) {
  for (const goal of d.tracker ?? []) {
    if (goal.kind !== "goal" || goal.buildup || !goal.side || !goal.score || !goal.title.startsWith("Vào!"))
      continue
    const side = goal.side
    const team = side === "home" ? game.homeCompetitor : game.awayCompetitor
    const number = goal.score[0] + goal.score[1]
    const matches = game.events?.filter(
      (e) =>
        e &&
        e.competitorId === team.id &&
        e.num === number &&
        e.gameTime + (e.addedTime ? "+" + e.addedTime : "") + "′" === goal.time,
    )
    const event = matches?.length === 1 ? matches[0] : undefined
    if (!event) continue
    const player = (id: string) => game.members.find((p) => p.competitorId === team.id && p.id === id)
    const scorer = player(event.playerId)
    if (!scorer || (goal.player && norm(goal.player) !== norm(scorer.name))) continue
    if (!goal.player) {
      goal.player = scorer.name
      goal.text = scorer.name + " ghi bàn."
      if (!d.trackerSource?.includes("365Scores"))
        d.trackerSource = (d.trackerSource ?? d.match.source) + " + 365Scores"
    }
    const assist = event.extraPlayers?.length === 1 ? player(event.extraPlayers[0]) : undefined
    if (!assist || assist.id === scorer.id) continue
    const data = await comments(game, d.match.status === "live")
    const line = data?.Messages.find(
      (m) =>
        m?.TypeName === "goal" &&
        m.Players?.[0]?.PID === scorer.id &&
        (m.Timeline + (m.TimeLineSecondaryText ?? "")).replace(/[\s']/g, "") + "′" === goal.time,
    )?.Comment
    if (line && !/assisted by/i.test(line)) continue
    const cross = /with a cross/i.test(line ?? "")
    const through = /with a through ball/i.test(line ?? "")
    const phase = /following a corner/i.test(line ?? "")
      ? "Phạt góc"
      : /following a fast break/i.test(line ?? "")
        ? "Phản công"
        : undefined
    const roster = d[side].members.filter(
      (p) =>
        norm(p.name) === norm(assist.name) ||
        (assist.jerseyNumber &&
          p.number === String(assist.jerseyNumber) &&
          norm(p.name).startsWith(norm(assist.name))),
    )
    const member = roster.length === 1 ? roster[0] : undefined
    const name = member?.name ?? assist.name
    const title = cross ? "Tạt bóng" : through ? "Chọc khe" : "Kiến tạo"
    const finish = /\bheader\b/i.test(line ?? "")
      ? "đánh đầu"
      : /left footed/i.test(line ?? "")
        ? "sút chân trái"
        : /right footed/i.test(line ?? "")
          ? "sút chân phải"
          : undefined
    if (!goal.text.includes("kiến tạo.")) goal.text += " " + name + " kiến tạo."
    goal.buildup = {
      source: "365Scores",
      assistOnly: true,
      assist: name,
      phase,
      steps: [
        {
          id: "365-" + game.id + "-" + event.num,
          time: goal.time,
          kind: "play",
          side,
          playerId: member?.id,
          player: name,
          title,
          text: name + " " + title.toLowerCase() + " cho " + goal.player + ".",
        },
        { ...goal, text: finish ? goal.player + " " + finish + " ghi bàn." : goal.text },
      ],
    }
  }
}

// Accept only the provider's own renderer and its encoded density grid.
function renderUrls(source?: string | null) {
  const prefix = "https://imagecache.365scores.com/image/fetch/w_1080,q_auto:eco,f_webp/"
  if (!source?.startsWith(prefix)) return
  try {
    const renderer = decodeURIComponent(source.slice(prefix.length))
    if (/^https:\/\/heatmap\.365scores\.com\/\?compressed_data=[a-z0-9%_~-]+&dir=(ltr|rtl)$/i.test(renderer))
      return [source, renderer]
  } catch {
    return
  }
}
export async function mapUrls(gameId: string, memberId: string) {
  const game = await gameById(gameId)
  const member = [game.homeCompetitor, game.awayCompetitor]
    .flatMap((c) => c.lineups?.members ?? [])
    .find((m) => m.id === memberId)
  return renderUrls(member?.heatMap)
}

export function mergeGame(d: Detail, game: Game) {
  for (const e of d.tracker ?? []) {
    if (e.kind !== "goal" || !e.player || !e.side || e.start) continue
    const goals = game.chartEvents?.events.filter(
      (shot) =>
        shot?.type === 0 &&
        shot.outcome?.name === "Goal" &&
        shot.competitorNum === (e.side === "home" ? 1 : 2) &&
        shot.time.replace(/[\s']/g, "") === e.time.replace(/′/g, "") &&
        norm(game.members.find((p) => p.id === shot.playerId)?.name ?? "") === norm(e.player!),
    )
    const shot = goals?.length === 1 ? goals[0] : undefined
    if (shot?.side == null || shot.line == null) continue
    e.start = { x: shot.side, y: shot.line }
    if (shot.xg && Number(shot.xg) >= 0 && Number(shot.xg) <= 1) e.xg = Number(shot.xg)
    if (!d.trackerSource?.includes("365Scores"))
      d.trackerSource = (d.trackerSource ?? d.match.source) + " + 365Scores"
  }
  for (const side of sides) {
    const team = side === "home" ? game.homeCompetitor : game.awayCompetitor
    if (!team.lineups) continue
    const lineup = d[side]
    const people = new Map(game.members.filter((p) => p.competitorId === team.id).map((p) => [p.id, p]))
    const rows = team.lineups.members.flatMap((row) => {
      const p = people.get(row.id)
      if (!p) return []
      if (row.status === 4 && row.formation?.name === "Coach") lineup.coach ??= p.name
      return row.status === 1 || row.status === 2 ? [{ p, row }] : []
    })
    lineup.formation ??= team.lineups.formation ?? undefined
    for (const player of lineup.members) {
      const sameSide = rows.filter(({ row }) => (row.status === 1) === player.starter)
      const byName = sameSide.filter(({ p }) => norm(p.name) === norm(player.name))
      const byNumber = sameSide.filter(({ p }) => p.jerseyNumber && String(p.jerseyNumber) === player.number)
      const selected = byName.length === 1 ? byName : byNumber
      if (selected.length !== 1 || (byNumber.length === 1 && byNumber[0] !== selected[0])) continue
      const { row, p } = selected[0]
      if (p.athleteId && /^\d+$/.test(p.athleteId)) player.logo = "/api/image/athlete/" + p.athleteId
      if (row.ranking && row.ranking > 0 && row.ranking <= 10 && player.rating == null) {
        player.rating = player.stats.rating = row.ranking
      }
      for (const stat of row.stats ?? []) {
        if (!/^\d+$/.test(stat.value)) continue
        if (stat.name === "Touches") player.stats.touches ??= Number(stat.value)
        if (stat.name === "Final Third Possession Won") player.stats.finalThirdWins = Number(stat.value)
      }
      if (renderUrls(row.heatMap))
        player.heatmap =
          "/api/image/heat/" + game.id + "?member=" + row.id + "&v=" + (player.stats.touches ?? "")
    }
    if (rows.length) d.lineupSource = "365Scores"
  }
}
