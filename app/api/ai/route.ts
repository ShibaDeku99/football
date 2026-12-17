import { z } from "zod"
import leagues from "@/lib/leagues.json"
import type { Detail, Table } from "@/lib/models"
import { detail as loadMatchDetail } from "@/lib/server/providers"
import { table as loadLeagueTable } from "@/lib/server/leagues"
import { preMatchAnswer } from "@/lib/server/prematch"
import {
  answerMatchQuestion,
  hasLeagueStandings,
  serializeMatchContextForLLM,
  type AIChatResponse,
  type ChatTurn,
} from "@/lib/ai-analyst"

export const runtime = "nodejs"

const turnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
})

const str = z.string().optional()
const num = z.number().optional()
const side = z.enum(["home", "away"])
const point = z.object({ x: z.number(), y: z.number() })
const team = z.object({
  id: z.string().default("0"),
  name: z.string().min(1).max(120),
  logo: str,
  color: str,
  abbr: str,
  form: str,
})
const league = z.object({ id: z.string(), name: z.string(), country: z.string().default("") })
const match = z.object({
  id: z.string().default("0"),
  date: z.string().default(() => new Date().toISOString()),
  league,
  home: team,
  away: team,
  status: z.enum(["live", "finished", "scheduled", "other"]),
  clock: z.string().default(""),
  h: num,
  a: num,
  venue: str,
  round: str,
  season: num,
  source: z.enum(["Sofascore", "FotMob", "ESPN"]),
})
const action = z.object({
  id: z.string(),
  time: z.string(),
  side: side.optional(),
  playerId: str,
  player: str,
  kind: z.enum(["goal", "shot", "corner", "yellow", "red", "sub", "var", "penalty", "play", "period"]),
  title: z.string(),
  text: z.string(),
  start: point.optional(),
  end: point.optional(),
  passes: z.array(z.object({ start: point, end: point })).optional(),
  score: z.tuple([z.number(), z.number()]).optional(),
  xg: num,
})
const event = action.extend({
  buildup: z
    .object({
      source: z.enum(["ESPN", "365Scores", "Bzzoiro"]),
      assistOnly: z.boolean().optional(),
      phase: str,
      assist: str,
      steps: z.array(action),
    })
    .optional(),
})
const pass = z.object({
  id: str,
  side,
  minute: z.number(),
  time: str,
  kind: z.enum(["pass", "cross"]),
  playerId: str,
  player: str,
  toId: str,
  to: str,
  completed: z.boolean(),
  start: point,
  end: point,
})
const lineup = z
  .object({
    formation: str,
    coach: str,
    members: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          number: str,
          position: str,
          starter: z.boolean(),
          rating: num,
          stats: z.record(z.string(), z.number()).default({}),
          points: z.array(point).default([]),
        }),
      )
      .default([]),
  })
  .default({ members: [] })
const pressing = z.object({
  pressures: num,
  counterpressures: num,
  passes: num,
  actions: num,
  ppda: num,
  finalThirdWins: num,
})
const detailPayloadSchema = z.object({
  match,
  forecast: z
    .object({
      home90: z.number().positive().max(4.5),
      away90: z.number().positive().max(4.5),
      through: z.iso.date(),
      count: z.number().int().positive(),
    })
    .optional(),
  tracker: z.array(event).optional(),
  trackerSource: str,
  passEvents: z.array(pass).optional(),
  passSource: str,
  incidents: z
    .array(
      z.object({
        side: side.optional(),
        playerId: str,
        outId: str,
        time: z.string(),
        title: z.string(),
        detail: str,
        kind: z.enum(["goal", "red", "yellow", "sub"]),
      }),
    )
    .default([]),
  stats: z
    .array(
      z.object({ name: z.string(), home: z.number(), away: z.number(), percent: z.boolean().optional() }),
    )
    .default([]),
  home: lineup,
  away: lineup,
  shots: z
    .array(
      point.extend({
        side,
        player: z.string(),
        playerId: str,
        goal: z.boolean(),
        minute: z.number(),
        xg: num,
        result: z.string(),
      }),
    )
    .default([]),
  momentum: z.array(z.number()).default([]),
  momentumTimes: z.array(z.string()).optional(),
  momentumSource: str,
  shotSource: str,
  lineupSource: str,
  pressing: z.object({ home: pressing, away: pressing }).optional(),
  meetings: z.array(match).default([]),
})
const tablePayloadSchema = z.object({
  league,
  season: str,
  year: num,
  rows: z.array(
    z.object({
      team,
      rank: z.number(),
      played: z.number(),
      wins: z.number(),
      draws: z.number(),
      losses: z.number(),
      gf: z.number(),
      ga: z.number(),
      gd: z.number(),
      points: z.number(),
      form: str,
      group: str,
    }),
  ),
})
const requestSchema = z.object({
  question: z.string().trim().min(1).max(600).optional(),
  message: z.string().trim().min(1).max(600).optional(),
  prompt: z.string().trim().min(1).max(600).optional(),
  matchId: z
    .string()
    .trim()
    .regex(/^[fs]?\d{1,10}$/)
    .optional(),
  detail: detailPayloadSchema.optional(),
  standings: tablePayloadSchema.optional(),
  history: z.array(turnSchema).max(12).default([]),
})

const SYSTEM_PROMPT = [
  "Bạn là chuyên gia AI phân tích chiến thuật & dự báo định lượng bóng đá v2 của TOUCHLINE.",
  "Trả lời 100% bằng tiếng Việt chuyên sâu, ngắn gọn, sắc bén (tối đa 170 từ).",
  "BẮT BUỘC giữ nguyên chính xác các con số trong ngữ cảnh trận đấu v2 (tỷ số, BXH mùa giải, kiểm soát bóng, cú sút, xG, +ΔxT, PPDA, thay người chiến thuật, xác suất Thắng/Hòa/Thua, Top 5 tỉ số dự báo, bàn tiếp theo/15 phút tới và độ tin cậy mô hình).",
  "Tuyệt đối không tự suy diễn hay bịa đặt bất kỳ sự kiện hoặc thông số nào ngoài dữ liệu.",
  "Độ tin cậy là điểm về mức độ đầy đủ của dữ liệu. Khi người dùng hỏi tỷ số thực, chỉ báo tỷ số đã ghi nhận. Khi hỏi một bàn cụ thể, chỉ trình bày diễn biến của bàn đó.",
].join(" ")

async function queryGemini(
  apiKey: string,
  context: string,
  question: string,
  history: ChatTurn[],
): Promise<string | undefined> {
  const contents = [
    ...history.slice(-6).map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.content }],
    })),
    {
      role: "user",
      parts: [
        {
          text: `DỮ LIỆU TRẬN ĐẤU & MÔ HÌNH DỰ BÁO V2:\n${context}\n\nCÂU HỎI CỦA NGƯỜI DÙNG: ${question}`,
        },
      ],
    },
  ]

  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.2, maxOutputTokens: 460 },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    },
  )
  if (!res.ok) return undefined
  const parts = z.array(z.object({ text: str }))
  const json = z
    .object({ candidates: z.array(z.object({ content: z.object({ parts }) })) })
    .parse(await res.json())
  const text = json.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim()
  return text || undefined
}

async function queryOpenAI(
  apiKey: string,
  context: string,
  question: string,
  history: ChatTurn[],
): Promise<string | undefined> {
  const messages = [
    { role: "system", content: `${SYSTEM_PROMPT}\n\nDỮ LIỆU TRẬN ĐẤU & MÔ HÌNH DỰ BÁO V2:\n${context}` },
    ...history.slice(-6).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: question },
  ]

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages,
      temperature: 0.2,
      max_tokens: 440,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  })
  if (!res.ok) return undefined
  const json = z
    .object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })) })
    .parse(await res.json())
  const text = json.choices?.[0]?.message?.content?.trim()
  return text || undefined
}

export async function POST(request: Request) {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return Response.json(
      { error: "Dữ liệu yêu cầu không đúng định dạng JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    )
  }

  const parsed = requestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return Response.json(
      { error: "Vui lòng gửi câu hỏi hợp lệ kèm dữ liệu trận đấu." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    )
  }

  const question = parsed.data.question ?? parsed.data.message ?? parsed.data.prompt
  if (!question) {
    return Response.json(
      { error: "Vui lòng nhập câu hỏi phân tích trận đấu." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    )
  }

  let matchDetail: Detail | undefined = parsed.data.detail
  if (!matchDetail && parsed.data.matchId) {
    try {
      matchDetail = await loadMatchDetail(parsed.data.matchId)
    } catch {
      return Response.json(
        { error: "Không thể tải dữ liệu trận đấu ở thời điểm hiện tại." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      )
    }
  }

  if (!matchDetail) {
    return Response.json(
      { error: "Thiếu dữ liệu trận đấu (detail hoặc matchId)." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    )
  }

  const leagueId = matchDetail.match.league.id
  if (!parsed.data.detail && matchDetail.forecast) {
    const analysis = await preMatchAnswer(matchDetail.match, question).catch(() => undefined)
    if (analysis)
      return Response.json(
        {
          ...analysis,
          intentLabel: "Phân tích trước trận",
          source: "local-tactical-engine",
        } satisfies AIChatResponse,
        { headers: { "Cache-Control": "no-store" } },
      )
  }
  const standings: Table | undefined =
    parsed.data.standings ??
    (leagues.some((l) => l.id === leagueId) && hasLeagueStandings(leagueId)
      ? await loadLeagueTable(leagueId).catch(() => undefined)
      : undefined)

  const localResult: AIChatResponse = answerMatchQuestion(
    matchDetail,
    question,
    parsed.data.history,
    standings,
  )

  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  if (geminiKey) {
    try {
      const context = serializeMatchContextForLLM(matchDetail, standings)
      const llmText = await queryGemini(geminiKey, context, question, parsed.data.history)
      if (llmText) {
        return Response.json(
          { ...localResult, answer: llmText, source: "gemini" satisfies AIChatResponse["source"] },
          { headers: { "Cache-Control": "no-store" } },
        )
      }
    } catch {
      // Automatic fallback to local Vietnamese tactical engine
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim()
  if (openaiKey) {
    try {
      const context = serializeMatchContextForLLM(matchDetail, standings)
      const llmText = await queryOpenAI(openaiKey, context, question, parsed.data.history)
      if (llmText) {
        return Response.json(
          { ...localResult, answer: llmText, source: "openai" satisfies AIChatResponse["source"] },
          { headers: { "Cache-Control": "no-store" } },
        )
      }
    } catch {
      // Automatic fallback to local Vietnamese tactical engine
    }
  }

  return Response.json(localResult, { headers: { "Cache-Control": "no-store" } })
}
