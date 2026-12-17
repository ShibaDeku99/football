import { z } from "zod"
import leagues from "../leagues.json"
import type { DreamTeam, Leader, Leaders, Match, Row, Table } from "../models"
import { cache, espn, id, json, optional, request, sofa } from "./cache"
import { events, match, statistic, team, teamSchema } from "./espn"
import { member, sofaPlayer } from "./providers"
import { sofaTeam, sofaClub } from "./board"
import { sameName } from "./detail"
import { playerGames, seasonWins } from "./core"

export const tournament: Record<string, string> = {
  "eng.1": "17",
  "esp.1": "8",
  "ita.1": "23",
  "ger.1": "35",
  "fra.1": "34",
  "uefa.champions": "7",
  "uefa.europa": "679",
  "ned.1": "37",
  "por.1": "238",
}
export function competition(code: string) {
  const league = leagues.find((l) => l.id === code)
  if (!league) throw Error("Unknown competition")
  return league
}
export function seasonId(code: string, year: number) {
  return cache("season:" + code + year, 86400, async () => {
    const data = await json(
      sofa + "unique-tournament/" + tournament[code] + "/seasons",
      z.object({ seasons: z.array(z.object({ id, year: z.string() })) }),
      2500,
    )
    return data.seasons.find((s) => s.year.split("/")[0].endsWith(String(year).slice(-2)))?.id
  })
}
const standings = z.object({
  season: z.object({ displayName: z.string(), year: z.number() }).optional(),
  children: z.array(
    z.object({
      name: z.string().optional(),
      standings: z.object({ entries: z.array(z.object({ team: teamSchema, stats: z.array(statistic) })) }),
    }),
  ),
})
const standingRow = z.object({
  team: sofaTeam,
  position: z.number(),
  matches: z.number(),
  wins: z.number(),
  draws: z.number(),
  losses: z.number(),
  scoresFor: z.number(),
  scoresAgainst: z.number(),
  points: z.number(),
})
async function sofaStandings(code: string) {
  if (!tournament[code]) return
  const list = await json(
    sofa + "unique-tournament/" + tournament[code] + "/seasons",
    z.object({
      seasons: z.array(z.object({ id, name: z.string(), year: z.string() })),
    }),
    2300,
  )
  const season = list.seasons[0]
  if (!season) return
  const url = sofa + "unique-tournament/" + tournament[code] + "/season/" + season.id + "/standings/total"
  const data = await json(
    url,
    z.object({ standings: z.array(z.object({ name: z.string().optional(), rows: z.array(standingRow) })) }),
    2800,
  )
  const rows: Row[] = data.standings.flatMap((group) =>
    group.rows.map((r) => ({
      team: sofaClub(r.team),
      rank: r.position,
      played: r.matches,
      wins: r.wins,
      draws: r.draws,
      losses: r.losses,
      gf: r.scoresFor,
      ga: r.scoresAgainst,
      gd: r.scoresFor - r.scoresAgainst,
      points: r.points,
      group: data.standings.length > 1 ? group.name : undefined,
    })),
  )
  if (rows.length) return { rows, season: season.name, year: season.year.split("/")[0] }
}
export function table(code: string) {
  return cache<Table>("table:" + code, 180, async () => {
    const league = competition(code)
    const [primary, data] = await Promise.all([
      optional(sofaStandings(code)),
      optional(json("https://site.api.espn.com/apis/v2/sports/soccer/" + code + "/standings", standings)),
    ])
    if (!data) {
      if (!primary) throw Error("Standings unavailable")
      return { league, rows: primary.rows, season: primary.season }
    }
    const rows: Row[] = data.children.flatMap((group) =>
      group.standings.entries.flatMap((item, i) => {
        const t = Object.fromEntries(item.stats.map((s) => [s.name, s.value]))
        const values = [
          t.gamesPlayed,
          t.wins,
          t.ties,
          t.losses,
          t.pointsFor,
          t.pointsAgainst,
          t.pointDifferential,
          t.points,
        ]
        if (values.some((v) => v == null)) return []
        return [
          {
            team: team(item.team),
            rank: t.rank ?? i + 1,
            played: t.gamesPlayed!,
            wins: t.wins!,
            draws: t.ties!,
            losses: t.losses!,
            gf: t.pointsFor!,
            ga: t.pointsAgainst!,
            gd: t.pointDifferential!,
            points: t.points!,
            group: data.children.length > 1 ? group.name : undefined,
          },
        ]
      }),
    )
    // Preserve the IDs used in fixture logs. Never combine different seasons or ambiguous clubs.
    if (primary && data.season && String(data.season.year).endsWith(primary.year)) {
      const joined = primary.rows.map((r) => {
        const candidates = rows.filter((other) => sameName(other.team.name, r.team.name))
        return candidates.length === 1 ? { ...r, team: candidates[0].team } : r
      })
      if (
        joined.length === rows.length &&
        joined.every((r) => /^\d+$/.test(r.team.id)) &&
        new Set(joined.map((r) => r.team.id)).size === rows.length
      ) {
        return { league, season: data.season.displayName, year: data.season.year, rows: joined }
      }
    }
    return { league, season: data.season?.displayName, year: data.season?.year, rows }
  })
}
const calendar = z.object({
  leagues: z.array(
    z.object({ season: z.object({ year: z.number(), endDate: z.string(), displayName: z.string() }) }),
  ),
})
function current(code: string) {
  return cache("calendar:" + code, 1800, async () => {
    competition(code)
    return (await json(espn + code + "/scoreboard", calendar)).leagues[0].season
  })
}
export function fixtures(code: string) {
  return cache("fixtures:" + code, 180, async () => {
    const season = await current(code)
    const year = season.year,
      end = Number(season.endDate.slice(0, 4))
    const years = [...new Set([year, end])]
    const batches = await Promise.all(
      years.map((y) => optional(json(espn + code + "/scoreboard?dates=" + y + "&limit=1000", events, 10000))),
    )
    if (batches.every((b) => !b)) throw Error("No schedule")
    const games = batches.flatMap((b) => b?.events.filter((e) => e.season?.year === year).map(match) ?? [])
    // Use a fixture sequence only if every round includes every club exactly once.
    const clubs = new Set(games.flatMap((m) => [m.home.id, m.away.id])).size
    const width = clubs / 2
    if (width > 0 && Number.isInteger(width) && games.length === clubs * (clubs - 1)) {
      for (const order of [games, games.toSorted((a, b) => +b.id - +a.id)]) {
        const weeks = Array.from({ length: games.length / width }, (_, i) =>
          order.slice(i * width, (i + 1) * width),
        )
        if (weeks.every((w) => new Set(w.flatMap((m) => [m.home.id, m.away.id])).size === clubs)) {
          weeks.sort(
            (a, b) =>
              Date.parse(a.toSorted((x, y) => x.date.localeCompare(y.date))[Math.floor(width / 2)].date) -
              Date.parse(b.toSorted((x, y) => x.date.localeCompare(y.date))[Math.floor(width / 2)].date),
          )
          weeks.forEach((w, i) => w.forEach((m) => (m.round ??= "Matchweek " + (i + 1))))
          break
        }
      }
    }
    // If no complete partition exists, label the chronological groups separately.
    const seen = new Set<string>()
    let week = 1
    for (const m of games) {
      if (m.round) continue
      if (seen.has(m.home.id) || seen.has(m.away.id)) {
        week++
        seen.clear()
      }
      seen.add(m.home.id)
      seen.add(m.away.id)
      m.round = "Fixture group " + week
    }
    return { games, season: season.displayName, partial: batches.some((b) => !b) }
  })
}
export async function pressingSeason(code: string, key: string, kind: "team" | "player") {
  return cache("zone-coverage:" + code + ":" + kind + ":" + key, 1800, async () => {
    const season = await current(code)
    if (kind === "player")
      return seasonWins(code, season.displayName, await playerGames(code, season.year, key), key)
    const schedule = await fixtures(code)
    if (schedule.partial) throw Error("Incomplete schedule")
    const games = schedule.games.filter(
      (m) => m.status === "finished" && (m.home.id === key || m.away.id === key),
    )
    return seasonWins(
      code,
      season.displayName,
      games.map((m) => ({ event: m.id, team: key })),
    )
  })
}
async function bestXI(code: string) {
  if (!tournament[code]) return
  const season = await seasonId(code, (await current(code)).year)
  if (!season) return
  const base = sofa + "unique-tournament/" + tournament[code] + "/season/" + season + "/"
  const { rounds } = await json(
    base + "team-of-the-week/rounds",
    z.object({ rounds: z.array(z.object({ round: id })) }),
  )
  if (!rounds.length) return
  const round = Math.max(...rounds.map((r) => Number(r.round)))
  const { players } = await json(
    base + "team-of-the-week/" + round,
    z.object({ players: z.array(sofaPlayer) }),
  )
  if (players.length === 11) return players.map(member)
}
const fantasy = "https://fantasy.premierleague.com/api/"
const bootstrap = z.object({
  events: z.array(z.object({ id: z.number().int(), finished: z.boolean(), data_checked: z.boolean() })),
  teams: z.array(z.object({ id, name: z.string().min(1) })),
  elements: z.array(
    z.object({
      id,
      team: id,
      first_name: z.string(),
      second_name: z.string(),
      code: id,
      web_name: z.string().min(1),
      element_type: z.number().int().min(1).max(4),
    }),
  ),
})
const selection = z.object({
  team: z
    .array(z.object({ element: id, points: z.number().int(), position: z.number().int().min(1).max(11) }))
    .length(11),
})
async function dreamTeam(): Promise<DreamTeam | undefined> {
  const { events, teams, elements } = await json(fantasy + "bootstrap-static/", bootstrap, 8000)
  const week = Math.max(...events.filter((e) => e.finished && e.data_checked).map((e) => e.id))
  if (!(week > 0)) return
  const { team } = await json(fantasy + "dream-team/" + week + "/", selection)
  if (new Set(team.map((p) => p.element)).size !== 11 || new Set(team.map((p) => p.position)).size !== 11)
    return
  const players = team
    .sort((a, b) => a.position - b.position)
    .flatMap((p) => {
      const e = elements.find((a) => a.id === p.element)
      const club = teams.find((c) => c.id === e?.team)
      return e && club
        ? [
            {
              name: (e.first_name + " " + e.second_name).trim(),
              logo: "/api/image/fpl/" + e.code,
              short: e.web_name,
              club: club.name,
              position: e.element_type,
              points: p.points,
            },
          ]
        : []
    })
  const counts = [1, 2, 3, 4].map((pos) => players.filter((p) => p.position === pos).length)
  if (
    players.length === 11 &&
    counts[0] === 1 &&
    counts[1] >= 3 &&
    counts[1] <= 5 &&
    counts[2] >= 2 &&
    counts[2] <= 5 &&
    counts[3] >= 1 &&
    counts[3] <= 3
  )
    return { week, players }
}
export function leaders(code: string) {
  return cache<Leaders>("leaders:" + code, 1800, async () => {
    competition(code)
    const [res, best, dream] = await Promise.all([
      optional(request("https://www.espn.com/soccer/stats/_/league/" + code)),
      optional(bestXI(code)),
      code === "eng.1" ? optional(dreamTeam()) : undefined,
    ])
    if (!res && !best && !dream) throw Error("Leaders unavailable")
    const { load } = await import("cheerio")
    const dom = load(res ? await res.text() : "")
    function read(index: number) {
      const items: Leader[] = []
      dom("table")
        .eq(index)
        .find("tbody tr")
        .each((_, row) => {
          const fields = dom(row).find("td"),
            link = dom(row).find("a[href*='/player/']").first()
          const player = link.attr("href")?.match(/\/id\/(\d+)/)?.[1],
            name = link.text().trim(),
            team = fields.eq(-3).text().trim(),
            games = fields.eq(-2).text(),
            value = fields.last().text()
          if (player && name && team && /^\d+$/.test(games) && /^\d+$/.test(value))
            items.push({ id: player, name, team, games: +games, value: +value })
        })
      return items
    }
    return { goals: read(0), assists: read(1), best, dreamTeam: dream }
  })
}
