import { z } from "zod"
import { norm, sides, type Detail } from "../models"
import { cache, json } from "./cache"

// https://github.com/hudl/open-data — only derived counts leave this server.
const root = "https://raw.githubusercontent.com/hudl/open-data/master/data/"
const editions: Record<string, string> = {
  "fifa.world:2022": "43/106",
  "fifa.world:2018": "43/3",
  "uefa.euro:2024": "55/282",
  "uefa.euro:2021": "55/43",
  "conmebol.america:2024": "223/282",
  "fifa.wwc:2023": "72/107",
  "fifa.wwc:2019": "72/30",
  "uefa.weuro:2025": "53/315",
  "uefa.weuro:2022": "53/106",
}
const fixtures = z.array(
  z.object({
    match_id: z.number().int().positive(),
    match_date: z.string(),
    home_team: z.object({ home_team_name: z.string(), home_team_id: z.number() }),
    away_team: z.object({ away_team_name: z.string(), away_team_id: z.number() }),
  }),
)
const lineups = z.array(
  z.object({
    team_id: z.number(),
    lineup: z.array(z.object({ player_id: z.number(), jersey_number: z.number() })),
  }),
)
const events = z.array(
  z.object({
    id: z.string(),
    type: z.object({ name: z.string() }),
    team: z.object({ id: z.number() }),
    player: z.object({ id: z.number() }).optional(),
    counterpress: z.boolean().optional(),
  }),
)

export async function pressures(d: Detail) {
  if (process.env.STATSBOMB_RESEARCH !== "1" || d.match.status !== "finished") return
  const m = d.match
  const edition = editions[m.league.id + ":" + m.date.slice(0, 4)]
  if (!edition) return
  const games = await cache("sb:" + edition, 86400, () =>
    json(root + "matches/" + edition + ".json", fixtures),
  )
  const game = games.find(
    (g) =>
      g.match_date === m.date.slice(0, 10) &&
      norm(g.home_team.home_team_name) === norm(m.home.name) &&
      norm(g.away_team.away_team_name) === norm(m.away.name),
  )
  if (!game) return
  const [log, teams] = await Promise.all([
    json(root + "events/" + game.match_id + ".json", events, 10000),
    json(root + "lineups/" + game.match_id + ".json", lineups),
  ])
  const recorded = log.filter((e) => e.type.name === "Pressure")
  if (!recorded.length || new Set(recorded.map((e) => e.id)).size !== recorded.length) return
  d.pressing ??= { home: {}, away: {} }
  for (const s of sides) {
    const id = s === "home" ? game.home_team.home_team_id : game.away_team.away_team_id
    const team = teams.find((t) => t.team_id === id)
    if (!team) continue
    const actions = recorded.filter((e) => e.team.id === id)
    d.pressing[s].pressures = actions.length
    d.pressing[s].counterpressures = actions.filter((e) => e.counterpress).length
    for (const p of d[s].members) {
      const players = team.lineup.filter((a) => String(a.jersey_number) === p.number)
      if (players.length !== 1) continue
      const own = actions.filter((a) => a.player?.id === players[0].player_id)
      if (!own.length && !p.stats.appearances) continue
      p.stats.pressures = own.length
      p.stats.counterpressures = own.filter((a) => a.counterpress).length
    }
  }
}
