import { metrics, enrichMatch } from "./core"
import { findGame, mergeGame } from "./scores365"
import { z } from "zod"
import { norm, type Club, type Favorite, type Footballer, type Profile } from "../models"
import leagues from "../leagues.json"
import { cache, espn, id, json, optional, request, sofa, timestamp } from "./cache"
import { badge, events, league, leagueSchema, match, team, teamSchema } from "./espn"
import { espnDetail, sameName } from "./detail"
import { seasonId, table, tournament } from "./leagues"
import { seasonHeat } from "./providers"

const searchResult = z.object({
  items: z.array(
    z.object({
      id,
      displayName: z.string(),
      type: z.string(),
      sport: z.string().optional(),
      label: z.string().optional(),
    }),
  ),
})
export function search(query: string) {
  return cache("search:" + query.toLowerCase(), 600, async () => {
    const matches: Favorite[] = leagues
      .filter((l) => norm(l.name + " " + l.country).includes(norm(query)))
      .map((l) => ({ ...l, note: l.country, kind: "league" }))
    const groups = await Promise.all(
      (["team", "player"] as const).map(async (kind) => {
        const r = await optional(
          json(
            "https://site.api.espn.com/apis/common/v3/search?query=" +
              encodeURIComponent(query) +
              "&type=" +
              kind +
              "&limit=40",
            searchResult,
            4000,
          ),
        )
        return r?.items
          .filter((i) => i.sport === "soccer" && i.type === kind && /^\d+$/.test(i.id))
          .slice(0, 10)
          .map((i) => ({
            kind,
            id: i.id,
            name: i.displayName,
            logo: kind === "team" ? badge(i.id) : undefined,
            note: i.label,
          }))
      }),
    )
    if (groups.every((g) => !g) && !matches.length) throw Error("Search unavailable")
    const rank = (e: Favorite) =>
      norm(e.name) === norm(query)
        ? 0
        : e.name.split(" ").some((w) => norm(w) === norm(query))
          ? 1
          : norm(e.name).startsWith(norm(query))
            ? 2
            : 3
    return [...matches, ...groups.flatMap((g) => g ?? [])].sort((a, b) => rank(a) - rank(b))
  })
}
const person = z.object({
  id,
  displayName: z.string(),
  jersey: id.nullish(),
  age: z.number().optional(),
  citizenship: z.string().optional(),
  position: z.object({ displayName: z.string().optional(), name: z.string().optional() }).optional(),
})
function player(p: z.infer<typeof person>): Footballer {
  return {
    id: p.id,
    name: p.displayName,
    position: p.position?.displayName ?? p.position?.name,
    age: p.age,
    country: p.citizenship,
    number: p.jersey ?? undefined,
  }
}
const clubSchema = z.object({ team: teamSchema.extend({ defaultLeague: leagueSchema.optional() }) })
const squadSchema = z.object({ athletes: z.array(person) })
const fb: Record<string, string> = {
  "eng.1": "9",
  "esp.1": "12",
  "ita.1": "11",
  "ger.1": "20",
  "fra.1": "13",
}
async function advanced(code: string, name: string, kind: "player" | "team", clubName?: string) {
  if (!fb[code]) return {}
  const html = await cache("fb:" + code, 86400, async () =>
    (await request("https://fbref.com/en/comps/" + fb[code] + "/stats/", 3000)).text(),
  )
  const { load } = await import("cheerio")
  const dom = load(html.replaceAll("<!--", "").replaceAll("-->", ""))
  const data: Record<string, number> = {}
  const labels: Record<string, string> = {
    progressive_passes: "Progressive passes",
    progressive_carries: "Progressive carries",
    pressures: "Pressures",
    xg: "Expected goals",
    xg_assist: "Expected assists",
    progressive_passes_received: "Progressive passes received",
  }
  dom((kind === "team" ? "#stats_squads_standard_for" : "#stats_standard") + " tbody tr").each((_, row) => {
    const field = (key: string) =>
      dom(row)
        .find('[data-stat="' + key + '"]')
        .text()
        .trim()
    if (
      !sameName(field(kind === "player" ? "player" : "team"), name) ||
      (clubName && !sameName(field("team"), clubName))
    )
      return
    for (const [key, label] of Object.entries(labels)) {
      const value = field(key).replaceAll(",", "")
      if (value && Number.isFinite(+value)) data[label] = +value
    }
  })
  return data
}
export function club(key: string) {
  return cache<Club>("club:" + key, 300, async () => {
    const base = espn + "all/teams/" + key
    const [{ team: t }, results, fixtures] = await Promise.all([
      json(base, clubSchema),
      optional(json(base + "/schedule", events)),
      optional(json(base + "/schedule?fixture=true", events)),
    ])
    const l = t.defaultLeague,
      code = l?.slug
    const [roster, standings, extra] = code
      ? await Promise.all([
          optional(json(espn + code + "/teams/" + key + "/roster", squadSchema)),
          optional(table(code)),
          optional(advanced(code, t.displayName, "team")),
        ])
      : []
    const past = results?.events.map(match) ?? [],
      future = fixtures?.events.map(match) ?? []
    const venue = [...future, ...past].find((g) => g.home.id === key && g.venue)?.venue
    const r = standings?.rows.find((r) => r.team.id === key)
    const deep =
      code && standings?.year ? await optional(metrics(code, standings.year, "teams", key)) : undefined
    const stats: Record<string, string | number> = r
      ? {
          Played: r.played,
          Points: r.points,
          Wins: r.wins,
          Draws: r.draws,
          Losses: r.losses,
          "Goals scored": r.gf,
          "Goals conceded": r.ga,
          "Goal difference": r.gd,
        }
      : {}
    return {
      team: team(t),
      league: l ? league(l.id, l.name, l.slug) : undefined,
      venue,
      squad: roster?.athletes.map(player) ?? [],
      past,
      future,
      stats: { ...stats, ...deep, ...extra },
      season: standings?.season,
    }
  })
}
const athlete = z.object({
  athlete: person.extend({
    team: teamSchema.extend({ defaultLeague: leagueSchema.optional().catch(undefined) }).optional(),
  }),
})
const logEvent = z.object({
  id,
  gameDate: timestamp,
  opponent: z.object({ displayName: z.string() }),
  score: z.string(),
  gameResult: z.string().optional(),
})
const overview = z.object({
  statistics: z
    .object({
      displayNames: z.array(z.string()),
      splits: z.array(z.object({ displayName: z.string(), stats: z.array(z.string()) })),
    })
    .optional(),
  gameLog: z.object({ events: z.record(z.string(), logEvent) }).optional(),
})
async function enrichProfile(data: Profile, code: string) {
  if (!data.team || !tournament[code]) return
  const found = await json(
    sofa + "search/all?q=" + encodeURIComponent(data.player.name),
    z.object({
      results: z.array(
        z.object({
          type: z.string(),
          entity: z
            .object({ id, name: z.string().optional(), team: z.object({ name: z.string() }).optional() })
            .optional(),
        }),
      ),
    }),
    2200,
  )
  const candidate = found.results.find(
    (r) =>
      r.type === "player" &&
      r.entity?.name &&
      norm(r.entity.name) === norm(data.player.name) &&
      r.entity.team &&
      sameName(r.entity.team.name, data.team!.name),
  )?.entity
  if (!candidate) return
  const year = (await table(code)).year
  if (!year) return
  const season = await seasonId(code, year)
  if (!season) return
  const [heat, ratings] = await Promise.all([
    optional(seasonHeat(candidate.id, tournament[code], season)),
    optional(
      json(
        sofa + "player/" + candidate.id + "/events/last/0",
        z.object({
          events: z.array(z.object({ id, startTimestamp: z.number() })),
          statisticsMap: z.record(z.string(), z.object({ rating: z.number().optional() })),
        }),
      ),
    ),
  ])
  if (heat?.length) {
    data.heat = heat
    data.heatSource = "Season touches · Sofascore"
  }
  if (ratings)
    data.ratings = ratings.events
      .flatMap((e) => {
        const rating = ratings.statisticsMap[e.id]?.rating
        return rating == null
          ? []
          : [{ date: new Date(e.startTimestamp * 1000).toISOString(), value: rating }]
      })
      .sort((a, b) => a.date.localeCompare(b.date))
}
export function profile(key: string) {
  return cache<Profile>("player:" + key, 900, async () => {
    const base = "https://site.web.api.espn.com/apis/common/v3/sports/soccer/"
    const { athlete: t } = await json(base + "all/athletes/" + key, athlete)
    const code =
      t.team?.defaultLeague?.slug ??
      (t.team
        ? await optional(json(espn + "all/teams/" + t.team.id, clubSchema)).then(
            (d) => d?.team.defaultLeague?.slug,
          )
        : null) ??
      "all"
    const [info, extra] = await Promise.all([
      optional(json(base + code + "/athletes/" + key + "/overview", overview)),
      optional(advanced(code, t.displayName, "player", t.team?.displayName)),
    ])
    const rows = info?.statistics
    const seasons: Profile["seasons"] =
      rows?.splits.map((s) => ({
        name: s.displayName,
        stats: Object.fromEntries(
          rows.displayNames.flatMap((n, i) => (s.stats[i] != null ? [[n, s.stats[i]]] : [])),
        ),
      })) ?? []
    const standing = await optional(table(code))
    if (standing?.year) {
      const deep = await optional(metrics(code, standing.year, "athletes", key))
      const season = seasons.find((s) => s.name === standing.season)
      if (deep && Object.keys(deep).length) {
        if (season) Object.assign(season.stats, deep)
        else seasons.unshift({ name: standing.season ?? code, stats: deep })
      }
      if (season) seasons.unshift(...seasons.splice(seasons.indexOf(season), 1))
    }
    if (extra && Object.keys(extra).length) seasons.push({ name: "Advanced · FBref", stats: extra })
    const games = Object.values(info?.gameLog?.events ?? {})
      .map((e) => ({
        id: e.id,
        date: e.gameDate,
        opponent: e.opponent.displayName,
        score: e.score,
        result: e.gameResult,
      }))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    const data: Profile = {
      player: player(t),
      league: standing?.league,
      team: t.team ? team(t.team) : undefined,
      seasons,
      games,
      ratings: [],
      heat: [],
    }
    await optional(enrichProfile(data, code))
    if (data.ratings.length) data.ratingSource = "Sofascore"
    const logs = await Promise.all(
      data.games.slice(0, 5).map(async (g) => {
        const raw = await optional(espnDetail(g.id))
        if (!raw || raw.match.status !== "finished") return
        const d = structuredClone(raw)
        const p = [...d.home.members, ...d.away.members].find((p) => p.id === key)
        if (!p) return
        const game = await optional(findGame(d.match))
        if (game) {
          mergeGame(d, game)
          g.rating = p.rating
          g.heatmap = p.heatmap
          g.touches = p.stats.touches
          g.finalThirdWins = p.stats.finalThirdWins
        }
        if (p.stats.appearances) return { d, p }
      }),
    )
    const ratings = data.games
      .flatMap((g) => (g.rating != null ? [{ date: g.date, value: g.rating }] : []))
      .reverse()
    if (ratings.length) {
      data.ratings = ratings
      data.ratingSource = "365Scores"
    }
    const last = logs.find((log) => log != null)
    data.player.logo = logs.find((log) => log?.p.logo)?.p.logo
    if (last && !data.heat.length && !data.games.some((g) => g.heatmap)) {
      await optional(enrichMatch(last.d))
      data.heat = last.p.points
      if (data.heat.length)
        data.heatSource = "Recorded event locations · ESPN · " + last.d.match.date.slice(0, 10)
    }
    return data
  })
}
export async function resolveId(kind: "team" | "player", name: string) {
  const result = (await search(name)).find((r) => r.kind === kind && norm(r.name) === norm(name))
  if (!result) throw Error("No profile match")
  return result.id
}
