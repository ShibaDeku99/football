import { test } from "node:test"
import assert from "node:assert/strict"
import { detail } from "../lib/server/providers"
import { leaders } from "../lib/server/leagues"
import { z } from "zod"
import { json } from "../lib/server/cache"

test("Published lineups survive an unavailable primary provider and reject unrated values", async (t) => {
  const original = globalThis.fetch
  t.mock.method(globalThis, "fetch", (url: string, opts: RequestInit) => {
    const host = new URL(url).hostname
    if (host === "api.sofascore.com" || host === "www.fotmob.com") throw Error("Unavailable")
    return original(url, opts)
  })
  const d = await detail("401932185")
  const p = d.home.members.find((m) => m.id === "298008")
  assert.equal(d.home.coach, "Enzo Maresca")
  assert.equal(d.away.coach, "Michael Duff")
  assert.equal(p?.rating, 10)
  assert.equal(p.stats.touches, 125)
  assert.match(p.heatmap ?? "", /^\/api\/image\/heat\/4886862\?member=40408252&/)
  const players = [...d.home.members, ...d.away.members]
  assert.deepEqual(
    players.filter((m) => m.stats.touches).map((m) => m.id),
    players.filter((m) => m.heatmap).map((m) => m.id),
  )
  assert.ok(players.every((m) => m.rating == null || (m.rating > 0 && m.rating <= 10)))
  assert.equal(players.find((m) => m.name === "Floyd Samba")?.rating, undefined)
  assert.equal(d.pressing?.home.ppda, 4.84)
  assert.equal(d.pressing?.away.ppda, 38.23)
})
test("Unavailable published maps and ratings keep the labeled fallback independent", async (t) => {
  const original = globalThis.fetch
  t.mock.method(globalThis, "fetch", (url: string, opts: RequestInit) => {
    const host = new URL(url).hostname
    if (["api.sofascore.com", "www.fotmob.com", "webws.365scores.com"].includes(host))
      throw Error("Unavailable")
    return original(url, opts)
  })
  const d = await detail("401879206")
  assert.ok(d.home.members.some((p) => p.points.length))
  assert.match(d.heatSource ?? "", /Recorded on-ball actions/)
  assert.ok(d.home.members.every((p) => !p.heatmap && p.rating == null))
  assert.deepEqual([d.pressing?.home.finalThirdWins, d.pressing?.away.finalThirdWins], [4, 9])
  assert.deepEqual([d.pressing?.home.ppda, d.pressing?.away.ppda], [13.56, 9.34])
})
test("Premier League selection matches all eleven FPL point values", async () => {
  const { dreamTeam } = await leaders("eng.1")
  assert.ok(dreamTeam)
  const source = await json(
    "https://fantasy.premierleague.com/api/dream-team/" + dreamTeam.week + "/",
    z.object({ team: z.array(z.object({ points: z.number(), position: z.number() })).length(11) }),
  )
  assert.deepEqual(
    dreamTeam.players.map((m) => m.points),
    source.team.sort((a, b) => a.position - b.position).map((m) => m.points),
  )
  assert.equal(new Set(dreamTeam.players.map((p) => p.name)).size, 11)
})
