import { test } from "node:test"
import assert from "node:assert/strict"
import { detail } from "../lib/server/providers"

test("Summary keeps real goals and their coordinates when the full feed fails", async (t) => {
  const original = globalThis.fetch
  t.mock.method(globalThis, "fetch", (url: string, opts: RequestInit) => {
    if (url.includes("sports.core.api.espn.com") && url.includes("/plays?")) throw Error("Feed unavailable")
    return original(url, opts)
  })
  const d = await detail("401932187")
  const events = d.tracker!
  const goals = events.filter((e) => e.kind === "goal")
  assert.equal(new Set(events.map((e) => e.id)).size, events.length)
  assert.equal(goals.length, 6)
  assert.deepEqual(goals.at(-1)?.score, [4, 2])
  assert.equal(goals[0].player, "James McConnell")
  assert.deepEqual(goals[0].start, { x: 84.4, y: 52.4 })
  assert.equal(goals[0].end?.x, 100)
  assert.equal(events.find((e) => e.kind === "sub")?.start, undefined)
})
test("365Scores fills only matched shot origins when ESPN lacks coordinates", async () => {
  const d = await detail("401900852")
  assert.equal(d.trackerSource, "ESPN + 365Scores")
  const goals = d.tracker!.filter((e) => e.kind === "goal")
  assert.equal(goals.filter((e) => !!e.start).length, 6)
  assert.deepEqual(
    goals.filter((e) => e.player === "Cristiano Ronaldo").map((e) => [e.time, e.start, e.end]),
    [
      ["66′", { x: 92, y: 52.6 }, undefined],
      ["82′", { x: 93, y: 46.8 }, undefined],
    ],
  )
  assert.ok(d.tracker!.filter((e) => e.kind !== "goal").every((e) => !e.start))
})
