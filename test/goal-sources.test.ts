import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { detail } from "../lib/server/providers"

test("365Scores keeps the named assist when the sequence provider fails", async (t) => {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local")
  const original = globalThis.fetch
  let failed = false
  const blocked = t.mock.method(globalThis, "fetch", (url: string, opts: RequestInit) => {
    if (url.startsWith("https://sports.bzzoiro.com/")) {
      failed = true
      throw Error("Sequence feed unavailable")
    }
    return original(url, opts)
  })
  const d = await detail("401900852")
  blocked.mock.restore()
  if (process.env.BSD_TOKEN) {
    assert.ok(failed)
    assert.equal(d.buildupPending, true)
    const recovered = await detail("401900852")
    assert.equal(recovered.buildupPending, undefined)
    assert.equal(
      recovered.tracker?.find((e) => e.kind === "goal" && e.time === "66′")?.buildup?.source,
      "Bzzoiro",
    )
  }
  const goals = d.tracker!.filter((e) => e.kind === "goal")
  const cross = goals.find((g) => g.time === "66′")?.buildup
  assert.equal(cross?.source, "365Scores")
  assert.equal(cross.assistOnly, true)
  assert.equal(cross.assist, "Nawaf Boushal")
  assert.equal(cross.steps[0].end, undefined)
  assert.equal(cross.steps[0].start, undefined)
  assert.equal(goals.find((g) => g.time === "73′")?.buildup, undefined)
})
