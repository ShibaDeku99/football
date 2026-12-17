import { board } from "@/lib/server/board"
import { espnDetail } from "@/lib/server/detail"
import { detail, heatmap } from "@/lib/server/providers"
import { club, profile, resolveId, search } from "@/lib/server/profiles"
import { fixtures, leaders, table, pressingSeason } from "@/lib/server/leagues"
import { z } from "zod"
export const runtime = "nodejs"
function send(data: unknown, seconds: number) {
  return Response.json(data, {
    headers: {
      "Cache-Control": "public, max-age=0, s-maxage=" + seconds + ", stale-while-revalidate=" + seconds,
    },
  })
}
const numeric = /^\d{1,10}$/
export async function GET(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params
  const q = new URL(request.url).searchParams
  const id = q.get("id") ?? ""
  const invalid = () => Response.json({ error: "Check your request." }, { status: 400 })
  try {
    if (resource === "scores") {
      const [from, to] = [Number(q.get("from")), Number(q.get("to"))]
      if (
        ![from, to].every((n) => Number.isSafeInteger(n) && n > 0 && n < 4102444800000) ||
        to - from > 26 * 3600000 ||
        to - from < 22 * 3600000
      )
        return invalid()
      return send(await board(from, to), to < Date.now() - 86400000 ? 3600 : 10)
    }
    if (resource === "search") {
      const query = z.string().trim().min(2).max(80).safeParse(q.get("q"))
      return query.success ? send(await search(query.data), 300) : invalid()
    }
    if (resource === "preview" && /^[fs]?\d{1,10}$/.test(id)) {
      const { stats } = numeric.test(id) ? await espnDetail(id) : await detail(id)
      return send({ stats }, 20)
    }
    if (resource === "match" && /^[fs]?\d{1,10}$/.test(id)) {
      const data = await detail(id)
      return send(data, data.match.status === "finished" && !data.buildupPending ? 3600 : 10)
    }
    if (resource === "heat" && numeric.test(id) && numeric.test(q.get("player") ?? ""))
      return send(await heatmap(id, q.get("player")!), 300)
    if (resource === "pressing") {
      const kind = q.get("kind"),
        code = q.get("league") ?? ""
      if (!numeric.test(id) || !/^[a-z0-9._]{2,45}$/.test(code) || (kind !== "player" && kind !== "team"))
        return invalid()
      return send(await pressingSeason(code, id, kind), 900)
    }
    if (resource === "team" || resource === "player") {
      const name = q.get("name")?.slice(0, 90)
      const key = numeric.test(id)
        ? id
        : name && /^[sf]\d+$/.test(id)
          ? await resolveId(resource, name)
          : null
      if (!key) return invalid()
      return send(resource === "team" ? await club(key) : await profile(key), 300)
    }
    if (!/^[a-z0-9._]{2,45}$/.test(id)) return invalid()
    if (resource === "standings") return send(await table(id), 120)
    if (resource === "fixtures") return send(await fixtures(id), 120)
    if (resource === "leaders") return send(await leaders(id), 1200)
    return invalid()
  } catch {
    return Response.json(
      { error: "Coverage unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
