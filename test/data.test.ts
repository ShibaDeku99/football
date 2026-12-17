import { test } from "node:test"
import assert from "node:assert/strict"
import { board } from "../lib/server/board"
import { club, profile, search } from "../lib/server/profiles"
import { table, fixtures, leaders } from "../lib/server/leagues"
import { detail } from "../lib/server/providers"
import { splits } from "../lib/standings"

test("A failed primary and rate-limited secondary fall through to actual ESPN fixtures", async (t) => {
  const original = globalThis.fetch,
    hosts = new Set<string>()
  t.mock.method(globalThis, "fetch", (url: string, opts: RequestInit) => {
    const host = new URL(url).hostname
    hosts.add(host)
    if (host === "api.sofascore.com") throw Error("Source failure")
    if (host === "www.fotmob.com") return new Response(null, { status: 429 })
    return original(url, opts)
  })
  const result = await board(Date.parse("2026-12-12T00:00Z"), Date.parse("2026-12-13T00:00Z"))
  assert.deepEqual(result.sources, ["ESPN"])
  assert.ok(result.matches.some((m) => m.id === "401879206"))
  assert.ok(hosts.has("api.sofascore.com") && hosts.has("www.fotmob.com") && hosts.has("site.api.espn.com"))
})
test("A completed match has real events and coordinates", async () => {
  const d = await detail("401879206")
  assert.ok(d.stats.length && d.incidents.length && d.meetings.length && d.momentum.length)
  const shots = d.stats.find((s) => s.name === "Shots")
  assert.ok(shots)
  assert.equal(d.shots.length, shots.home + shots.away)
  assert.ok(d.shots.every((s) => s.xg != null))
  assert.ok(d.stats.find((s) => s.name.includes("xG")))
  assert.ok(d.shots.every((s) => [s.x, s.y].every((n) => n >= 0 && n <= 100)))
  assert.ok(d.home.members.some((m) => m.points.length > 0))
  assert.equal(d.home.members.filter((m) => m.starter).length, 11)
  assert.equal(d.away.members.filter((m) => m.starter).length, 11)
})
for (const code of ["eng.1", "esp.1", "ger.1"]) {
  test(code + " standings reconcile with the match log", async () => {
    const [t, f, l] = await Promise.all([table(code), fixtures(code), leaders(code)])
    const home = splits(t.rows, f.games, "home"),
      away = splits(t.rows, f.games, "away")
    assert.ok(!f.partial && t.rows.length > 0 && l.goals.length && l.assists.length)
    assert.equal(f.games.length, t.rows.length * (t.rows.length - 1))
    for (const r of t.rows) {
      const h = home.find((s) => s.team.id === r.team.id)!,
        a = away.find((s) => s.team.id === r.team.id)!
      for (const field of ["played", "wins", "draws", "losses", "gf", "ga"] as const)
        assert.equal(h[field] + a[field], r[field], r.team.name + " " + field)
    }
    assert.ok(l.goals.every((p, i) => i === 0 || p.value <= l.goals[i - 1].value))
  })
}
test("Search results resolve to the right team, player and league", async () => {
  const [team, person, league] = await Promise.all(["Arsenal", "Saka", "Premier League"].map(search))
  assert.ok(team.some((t) => t.id === "359" && t.kind === "team"))
  assert.ok(person.some((t) => t.id === "280555" && t.kind === "player"))
  assert.ok(league.some((t) => t.id === "eng.1" && t.kind === "league"))
  const [c, p] = await Promise.all([club("359"), profile("280555")])
  assert.ok(c.past.length && c.future.length && c.squad.length && c.venue)
  assert.ok(p.seasons.length && p.games.length)
})
