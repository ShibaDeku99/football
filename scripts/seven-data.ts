import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { setTimeout as sleep } from "node:timers/promises"
import { z } from "zod"
import { espn, id, json } from "../lib/server/cache"
import { previousTeamStats } from "../lib/server/core"
import { predictionLeagues, result, type Result } from "../lib/server/forecast-history"

export const end = "2026-12-14"
const root = ".scratch/seven"
export const stats = z.object({
  xg: z.number().nonnegative().optional(),
  npxg: z.number().nonnegative().optional(),
  set: z.number().nonnegative().optional(),
  box: z.number().nonnegative().optional(),
  wins: z.number().nonnegative().optional(),
  ppda: z.number().nonnegative().optional(),
})
const xi = z
  .array(id)
  .length(11)
  .refine((ids) => new Set(ids).size === 11)
export const lineups = z.object({ home: xi, away: xi })
const summary = z.object({
  header: z.object({ id }),
  rosters: z.array(
    z.object({
      team: z.object({ id }),
      roster: z.array(z.object({ athlete: z.object({ id }), starter: z.boolean().optional() })),
    }),
  ),
})
export function fixtures(code: string) {
  const games = [2024, 2025, 2026].flatMap((year) =>
    result.array().parse(JSON.parse(readFileSync(".scratch/results/" + code + "-" + year + ".json", "utf8"))),
  )
  if (new Set(games.map((g) => g.id)).size !== games.length) throw Error("Duplicate fixtures")
  return games.filter((g) => g.day <= end).sort((a, b) => a.day.localeCompare(b.day))
}
function path(g: Result, key: string) {
  return root + "/" + g.id + "-" + key + ".json"
}
function read<T extends z.ZodType>(g: Result, key: string, schema: T): z.output<T> | undefined {
  const p = path(g, key)
  if (existsSync(p)) return schema.parse(JSON.parse(readFileSync(p, "utf8")))
}
export function observations(g: Result) {
  const home = read(g, "home", stats),
    away = read(g, "away", stats),
    xi = read(g, "xi", lineups)
  if (!home || !away || !xi)
    throw Error("Missing ESPN data for " + g.id + ". Run tsx scripts/seven-data.ts --collect.")
  return { home, away, xi }
}
async function starting(g: Result) {
  const d = await json(espn + "all/summary?event=" + g.id, summary, 10000)
  if (d.header.id !== g.id) throw Error("Wrong fixture")
  const side = (team: string) =>
    d.rosters
      .find((r) => r.team.id === team)
      ?.roster.filter((r) => r.starter)
      .map((r) => r.athlete.id)
  return lineups.parse({ home: side(g.home), away: side(g.away) })
}
async function collect() {
  mkdirSync(root, { recursive: true })
  const games = predictionLeagues
    .flatMap((code) =>
      fixtures(code)
        .filter((g) => g.season === 2026)
        .map((g) => ({ g, code })),
    )
    .sort((a, b) => a.g.day.localeCompare(b.g.day))
  await Promise.all(
    (["home", "away", "xi"] as const).map(async (key) => {
      let found = 0,
        failed = 0,
        consecutive = 0
      for (const { g, code } of games) {
        const file = path(g, key)
        if (existsSync(file)) {
          found++
          continue
        }
        try {
          const data =
            key === "xi" ? await starting(g) : stats.parse(await previousTeamStats(code, g.id, g[key]))
          writeFileSync(file, JSON.stringify(data))
          consecutive = 0
          found++
          if (found % 100 === 0 || found === 1) console.log(key, found, g.day)
        } catch (e) {
          failed++
          consecutive++
          if (failed <= 3) console.warn(key, g.id, String(e).slice(0, 180))
          if (consecutive >= 6 || /403|429|Provider unavailable/.test(String(e))) throw e
        }
        await sleep(180)
      }
      console.log(key, { found, failed, total: games.length })
    }),
  )
}
if (process.argv.includes("--collect")) void collect()
