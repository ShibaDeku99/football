import type { AIChatResponse } from "../ai-analyst"
import { sides, type Match, type Side } from "../models"
import {
  selectedGames,
  average,
  fmt,
  insights,
  pressureNote,
  windows,
  type Indicator,
  type WindowKey,
  type PressureCounts,
  type PreMatch,
  type PreviousGame,
  type TeamAnalysis,
} from "../prematch"
import { cache, optional } from "./cache"
import { previousTeamStats, previousPressing } from "./core"
import { espnDetail } from "./detail"
import { predictionLeagues, resultsYear, type Result } from "./forecast-history"
import { findGame } from "./scores365"
import { archive, archivedXg } from "./xg-archive"

async function batch<T>(items: T[], width: number, work: (item: T) => Promise<void>) {
  let index = 0
  async function worker() {
    while (index < items.length) await work(items[index++])
  }
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, worker))
}
function gamesFor(m: Match, history: Result[], side: Side) {
  const season = m.season ?? Number(m.date.slice(0, 4)) - (Number(m.date.slice(5, 7)) < 7 ? 1 : 0)
  const id = m[side].id
  const games = history
    .filter((g) => g.home === id || g.away === id)
    .filter((g, i) => i < 10 || g.season === season)
  return games.map((g): PreviousGame => {
    const home = g.home === id
    const rival = home ? g.away : g.home
    const prev = history.filter((p) => p.day < g.day && (p.home === rival || p.away === rival)).slice(0, 10)
    const points = prev.reduce((n, p) => n + (p.h === p.a ? 1 : p.h > p.a === (p.home === rival) ? 3 : 0), 0)
    return {
      id: g.id,
      day: g.day,
      home,
      current: g.season === season,
      opponent: (home ? g.awayName : g.homeName) ?? rival,
      opposition: prev.length >= 5 ? points / prev.length : undefined,
      goals: home ? g.h : g.a,
      conceded: home ? g.a : g.h,
    }
  })
}
async function history(m: Match) {
  if (
    !predictionLeagues.includes(m.league.id) ||
    m.status === "other" ||
    !sides.every((s) => /^\d+$/.test(m[s].id))
  )
    throw Error("Unsupported fixture")
  const cutoff = m.date.slice(0, 10)
  const year = Number(cutoff.slice(0, 4))
  const years = [year, year - 1, year - 2].filter((y) => y <= new Date().getUTCFullYear())
  const rows = (await Promise.all(years.map((y) => resultsYear(m.league.id, y)))).flat()
  const games = rows.filter((g) => g.day < cutoff && g.id !== m.id).sort((a, b) => b.day.localeCompare(a.day))
  const build = (side: Side): TeamAnalysis => {
    const list = gamesFor(m, games, side)
    return {
      name: m[side].name,
      games: list,
      days: list.length ? Math.round((Date.parse(cutoff) - Date.parse(list[0].day)) / 86400000) : undefined,
    }
  }
  const data: PreMatch = { home: build("home"), away: build("away") }
  return { data, byId: new Map(games.map((g) => [g.id, g])) }
}

type Game365 = NonNullable<Awaited<ReturnType<typeof findGame>>>
function roster(game: Game365, side: Side) {
  const team = side === "home" ? game.homeCompetitor : game.awayCompetitor
  const entries = team.lineups?.members ?? []
  const list = (value: string) =>
    entries
      .filter((p) => p.statusText === value)
      .flatMap((p) => {
        const name = game.members.find((row) => row.id === p.id && row.competitorId === team.id)?.name
        return name ? [name] : []
      })
  return {
    id: team.id,
    xi: entries.filter((e) => e.status === 1).map((e) => e.id),
    missing: list("Missing"),
    doubtful: list("Doubtful"),
    probable: team.lineups?.isProbable !== false && team.lineups?.status !== "Confirmed",
    formation: team.lineups?.formation ?? undefined,
  }
}
async function squads(m: Match, data: PreMatch) {
  if (m.status !== "scheduled") return
  const game = await findGame(m)
  if (!game) return
  await Promise.all(
    sides.map(async (s) => {
      const { id, xi, ...info } = roster(game, s)
      if (!xi.length && !info.missing.length && !info.doubtful.length) return
      data[s].squad = info
      const last = data[s].games[0]
      if (!last || xi.length !== 11) return
      const prior = await optional(espnDetail(last.id).then((d) => findGame(d.match)))
      if (!prior) return
      const past = roster(prior, last.home ? "home" : "away")
      if (id === past.id && past.xi.length === 11 && !past.probable)
        data[s].squad.changes = xi.filter((p) => !past.xi.includes(p)).length
    }),
  )
}
export function preMatch(m: Match) {
  return cache("pre-match:" + m.id + ":" + m.status, m.status === "scheduled" ? 180 : 3600, async () => {
    const { data, byId } = await history(m)
    const lineups = optional(squads(m, data))
    const cutoff = m.date.slice(0, 10)
    const code = m.league.id
    const ids = [...new Set(sides.flatMap((side) => data[side].games.map((g) => g.id)))]
    const eligible = (day: string) => Date.parse(cutoff) - Date.parse(day) >= 31 * 86400000
    await batch(ids, 4, async (id) => {
      const g = byId.get(id)!
      const [home, away] = await Promise.all([
        optional(previousTeamStats(code, id, g.home)),
        optional(previousTeamStats(code, id, g.away)),
      ])
      for (const side of sides) {
        const row = data[side].games.find((r) => r.id === id)
        if (!row) continue
        const [own, rival] = row.home ? [home, away] : [away, home]
        row.box = own?.box
        row.wins = own?.wins
        row.set = own?.set
        row.setAgainst = rival?.set
        row.npxg = own?.npxg ?? rival?.npxga
        row.npxga = rival?.npxg ?? own?.npxga
        row.xg = own?.xg ?? rival?.xga
        row.xga = rival?.xg ?? own?.xga
        if (row.xg != null || row.xga != null) row.source = "ESPN"
      }
    })
    const missing = sides.flatMap((s) => data[s].games.filter((row) => !row.source && eligible(row.day)))
    const index = missing.length ? await optional(archive()) : undefined
    if (index)
      for (const row of missing) {
        const stats = archivedXg(index, code, byId.get(row.id)!, cutoff)
        if (stats) {
          row.xg = row.home ? stats.home : stats.away
          row.xga = row.home ? stats.away : stats.home
          row.source = "xGMind"
        }
      }
    await lineups
    return data
  })
}

export async function prePress(m: Match, range: WindowKey) {
  const { data, byId } = await history(m)
  const output: Record<Side, PressureCounts> = { home: {}, away: {} }
  // When comparing to the season, keep the recent games too if they crossed a season boundary.
  const selected = sides.flatMap((side) =>
    (range === "season" ? data[side].games : selectedGames(data[side].games, side, range)).map((game) => ({
      side,
      game,
    })),
  )
  await batch(selected, 3, async ({ side, game }) => {
    const c = await optional(previousPressing(m.league.id, byId.get(game.id)!))
    const key = game.home ? "home" : "away"
    if (c) output[side][game.id] = { passes: c.passes[key], actions: c.actions[key] }
  })
  return output
}

export async function preMatchAnswer(m: Match, question: string) {
  const q = question
    .toLowerCase()
    .replaceAll("đ", "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
  if (m.status !== "scheduled" && !/truoc tran|gan nhat/.test(q)) return
  const venue = /san nha|san khach/.test(q)
  const range: WindowKey = venue
    ? "venue"
    : /10 tran/.test(q)
      ? "10"
      : /ca mua|mua nay/.test(q)
        ? "season"
        : "5"
  const pressing = /ppda|pressing|doat bong|thu hoi bong/.test(q)
  const squad =
    /vang mat|ai vang|nhan su|chan thuong|doi hinh|xoay tua|ngay nghi|nghi may ngay|lich thi dau/.test(q)
  const form = /xg|bong chet|vong cam|phong do|tao co hoi|chat luong co hoi|phan tich truoc tran/.test(q)
  if (!pressing && !squad && !form) return
  const data = await preMatch(m)
  const press = pressing ? await prePress(m, range) : undefined
  const keys: [Indicator, string][] = form
    ? [
        ["xg", "xG"],
        ["xga", "xGA"],
        ["npxg", "npxG"],
        ["npxga", "npxGA"],
        ["set", "xG bóng chết"],
        ["setAgainst", "xGA bóng chết"],
        ["box", "sút trong vòng cấm"],
      ]
    : []
  if (pressing) keys.unshift(["ppda", "PPDA"], ["wins", "đoạt bóng ⅓ cuối"])
  const lines = [
    `**Trước trận · ${keys.length ? windows[range] : "Nhân sự và lịch thi đấu"}** · ${m.league.name}`,
  ]
  for (const side of sides) {
    const team = data[side],
      list = selectedGames(team.games, side, range)
    const values = keys.flatMap(([k, label]) => {
      const stat = average(list, k, press?.[side])
      return stat ? [`${label} ${fmt(stat.value)} (${stat.n}/${list.length})`] : []
    })
    lines.push(
      `**${team.name}**` +
        (keys.length ? " · " + (values.join(", ") || "Chưa có thống kê cho mẫu này.") : ""),
    )
    if (pressing && !average(list, "ppda", press?.[side])) lines.push("Chưa đủ dữ liệu PPDA.")
    if (squad) {
      const s = team.squad
      if (team.days != null) lines.push(`Cách trận gần nhất tại giải ${team.days} ngày.`)
      if (!s) lines.push("Chưa có thông tin nhân sự trước trận.")
      else {
        lines.push(
          `Đội hình ${s.probable ? "dự kiến" : "xác nhận"} ${s.formation ?? ""}${s.changes != null ? ", " + s.changes + " thay đổi so với trận trước tại giải" : ""}.`,
        )
        if (s.missing.length) lines.push("Vắng mặt · " + s.missing.join(", "))
        if (s.doubtful.length) lines.push("Bỏ ngỏ · " + s.doubtful.join(", "))
      }
    }
  }
  const sources = new Set(["ESPN"])
  for (const side of sides) {
    if (squad && data[side].squad) sources.add("365Scores")
    if (form && data[side].games.some((g) => g.source === "xGMind")) sources.add("xGMind")
  }
  if (form) lines.push(...insights(data, range, press))
  else if (press) {
    const note = pressureNote(data, range, press)
    if (note) lines.push(note)
  }
  return {
    answer: lines.join("\n"),
    citations: [...sources],
    intent: form ? "xg_chances" : pressing ? "pressing" : "players",
  } satisfies Pick<AIChatResponse, "answer" | "citations" | "intent">
}
