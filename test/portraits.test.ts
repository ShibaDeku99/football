import { test } from "node:test"
import assert from "node:assert/strict"
import sharp from "sharp"
import { GET } from "../app/api/image/[kind]/[id]/route"
import { portraitId } from "../lib/server/scores365"

test("FPL photo outage falls back to the matching 365Scores athlete", async (t) => {
  const original = globalThis.fetch
  const hosts = new Set<string>()
  t.mock.method(globalThis, "fetch", (url: string, options: RequestInit) => {
    const host = new URL(url).hostname
    hosts.add(host)
    if (host === "resources.premierleague.com") throw Error("Image provider unavailable")
    return original(url, options)
  })
  const id = "184029"
  const url = "http://localhost/api/image/fpl/" + id + "?name=Martin+%C3%98degaard&club=Arsenal&small=1"
  const res = await GET(new Request(url), { params: Promise.resolve({ kind: "fpl", id }) })
  assert.equal(res.status, 200)
  assert.equal(await portraitId("Martin Ødegaard", "Arsenal"), "11583")
  assert.ok(hosts.has("resources.premierleague.com") && hosts.has("imagecache.365scores.com"))
  const image = await sharp(await res.arrayBuffer()).metadata()
  assert.deepEqual([image.width, image.height, image.format], [96, 96, "webp"])
})
