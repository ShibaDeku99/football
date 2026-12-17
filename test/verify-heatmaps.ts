import { createHash } from "node:crypto"
import { writeFile } from "node:fs/promises"
import assert from "node:assert/strict"
import sharp from "sharp"
import { z } from "zod"

const player = z.object({
  id: z.string(),
  name: z.string(),
  rating: z.number().positive().max(10).optional(),
  heatmap: z.string().startsWith("/api/image/heat/").optional(),
  stats: z.object({ touches: z.number().int().nonnegative().optional() }),
})
const side = z.object({ members: z.array(player) })
const response = z.object({ home: side, away: side })
const origin = process.env.TEST_URL ?? "http://127.0.0.1:3000"

async function check(match: string) {
  const data = response.parse(await (await fetch(origin + "/api/match?id=" + match)).json())
  const members = [...data.home.members, ...data.away.members].filter((p) => p.stats.touches || p.heatmap)
  assert.ok(members.length)
  const rows: string[] = []
  const hashes = new Set<string>()
  for (let i = 0; i < members.length; i += 3) {
    await Promise.all(
      members.slice(i, i + 3).map(async (p) => {
        assert.ok(p.heatmap && p.stats.touches, p.name)
        const res = await fetch(origin + p.heatmap)
        assert.equal(res.status, 200, p.name)
        assert.equal(res.headers.get("content-type"), "image/webp")
        const buffer = Buffer.from(await res.arrayBuffer())
        const { info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true })
        const hash = createHash("sha256").update(buffer).digest("hex")
        assert.ok(info.width >= 400 && info.height >= 200)
        hashes.add(hash)
        rows.push(
          [
            match,
            p.id,
            p.name,
            p.rating ?? "",
            p.stats.touches,
            res.status,
            info.width,
            info.height,
            hash,
          ].join("\t"),
        )
      }),
    )
  }
  const header = "match\tplayer\tname\trating\ttouches\tHTTP\twidth\theight\tSHA256"
  await writeFile("verification/alternatives/" + match + ".tsv", [header, ...rows.sort(), ""].join("\n"))
  console.log(
    match,
    members.filter((p) => p.rating).length,
    "ratings,",
    rows.length,
    "decoded maps,",
    hashes.size,
    "unique images",
  )
}

async function run() {
  for (const match of ["401932185", "401879206"]) await check(match)
}
void run()
