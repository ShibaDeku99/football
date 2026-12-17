import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { z } from "zod"
import { buildVoiceCommentary, hasLeagueStandings } from "@/lib/ai-analyst"
import { cache, optional } from "@/lib/server/cache"
import { detail } from "@/lib/server/providers"
import { table } from "@/lib/server/leagues"

export const runtime = "nodejs"
const root = join(process.cwd(), ".scratch", "voice")
const python = join(root, process.platform === "win32" ? "Scripts/python.exe" : "bin/python")
const model = join(root, "vi_VN-vais1000-medium.onnx")
const params = z.object({
  id: z.string().regex(/^[fs]?\d{1,10}$/),
  mode: z.enum(["overview", "hot"]),
  segment: z.string().min(1).max(120),
})

let active = 0
async function render(text: string) {
  if (active >= 2) throw Error("Voice busy")
  active++
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      const child = execFile(
        python,
        ["-X", "utf8", "-m", "piper", "-m", model, "-f", "-"],
        {
          encoding: "buffer",
          windowsHide: true,
          timeout: 24000,
          maxBuffer: 8 * 1024 * 1024,
        },
        (error, wav) => {
          if (error || wav.length <= 44 || wav.toString("ascii", 0, 4) !== "RIFF")
            reject(Error("Voice unavailable"))
          else resolve(wav)
        },
      )
      child.stdin?.on("error", reject)
      child.stdin?.end(
        text
          .replaceAll("′", "")
          .replace(/\bFT\b/g, "hết giờ")
          .replace(/\bxG\b/gi, "bàn thắng kỳ vọng")
          .replace(/(\d)\s*[-–]\s*(\d)/g, "$1, $2")
          .replace(/\s+/g, " "),
      )
    })
  } finally {
    active--
  }
}

// Only synthesize a published match segment, never arbitrary request text.
export async function GET(request: Request) {
  const parsed = params.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) return new Response(null, { status: 400 })
  if (!existsSync(python) || !existsSync(model)) return new Response(null, { status: 503 })
  const { id, mode, segment } = parsed.data
  try {
    const d = await detail(id)
    const league = d.match.league.id
    const standings = hasLeagueStandings(league) ? await optional(table(league)) : undefined
    const line = buildVoiceCommentary(d, mode, standings).segments.find((s) => s.id === segment)
    if (!line) return new Response(null, { status: 404 })
    const wav = await cache("vi-audio:" + line.text, 600, () => render(line.text))
    return new Response(new Uint8Array(wav), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" },
    })
  } catch {
    return new Response(null, { status: 503 })
  }
}
