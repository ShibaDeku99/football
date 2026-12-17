import { z } from "zod"
import { preMatch, prePress } from "@/lib/server/prematch"
import { detail } from "@/lib/server/providers"
import { espnDetail } from "@/lib/server/detail"

export const runtime = "nodejs"
const query = z.object({
  id: z.string().regex(/^[sf]?\d{1,10}$/),
  press: z.enum(["5", "10", "venue", "season"]).optional(),
})
export async function GET(request: Request) {
  const params = query.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!params.success) return new Response(null, { status: 400 })
  const { id, press } = params.data
  try {
    const { match } = await (/^\d+$/.test(id) ? espnDetail(id) : detail(id))
    const data = await (press ? prePress(match, press) : preMatch(match))
    return Response.json(data, { headers: { "Cache-Control": "private, max-age=120" } })
  } catch {
    return Response.json({ error: "Chưa tải được dữ liệu trước trận." }, { status: 503 })
  }
}
