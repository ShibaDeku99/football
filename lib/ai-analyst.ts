import leagues from "./leagues.json"
import report from "./forecast-report.json"
import { deltaXt } from "./deep-stats"
import {
  norm,
  sides,
  type Detail,
  type Member,
  type Play,
  type Point,
  type Pressing,
  type Row,
  type Shot,
  type Side,
  type Table,
  type Team,
  type TrackerAction,
  type TrackerEvent,
} from "./models"

export type WinProbPoint = {
  minute: number
  probabilities?: [number, number, number]
  label: string
  home: number
  draw: number
  away: number
  score: [number, number]
  xg: [number, number]
  xt: [number, number]
  shots: [number, number]
  reds: [number, number]
  momentum: number
  events: string[]
}

export type WinProbMarker = {
  minute: number
  label: string
  side: Side
  kind: "goal" | "red"
  text: string
}

export type ScorelineForecast = {
  score: string
  home: number
  away: number
  prob: number
  side: Side | "draw"
}

export type NextGoalForecast = {
  home: number
  away: number
  none: number
  goalIn15Min: number
}

export type ForecastConfidence = {
  score: number
  tier: "Cao" | "Khá" | "Trung bình"
  activeSignals: string[]
  missingSignals: string[]
  calibrationNote: string
}

export type SeasonTeamPrior = {
  matched: boolean
  rank?: number
  played?: number
  points?: number
  ppg: number
  gfPerGame: number
  gaPerGame: number
  attackStrength: number
  defenseWeakness: number
  form?: string
}

export type SeasonStrengthPrior = {
  hasStandings: boolean
  leagueAvgGoals: number
  home: SeasonTeamPrior
  away: SeasonTeamPrior
  baseHome90: number
  baseAway90: number
  summary?: string
}

export type TacticalSubstitution = {
  minute: number
  label: string
  side: Side
  teamName: string
  playerIn: string
  playerOut?: string
  posIn?: string
  posOut?: string
  impact: "attacking" | "defensive" | "fresh-legs"
  summary: string
}

export type WinProbabilityResult = {
  modelVersion: "v2"
  currentMinute: number
  horizonMinute: number
  status: Detail["match"]["status"]
  latest: WinProbPoint
  kickoff: WinProbPoint
  series: WinProbPoint[]
  markers: WinProbMarker[]
  swingSummary: string
  seasonPrior: SeasonStrengthPrior
  topScorelines: ScorelineForecast[]
  scorelinesMode: "live-remaining" | "xg-fair"
  scorelinesTitle: string
  nextGoal: NextGoalForecast
  confidence: ForecastConfidence
  tacticalShifts: string[]
  substitutions: TacticalSubstitution[]
  methodology: {
    title: string
    versionBadge: string
    summary: string
    factors: { label: string; detail: string }[]
  }
}

export type TacticalMetric = {
  label: string
  home: string
  away: string
  edge?: Side | "balanced"
}

export type MomentumWindow = {
  range: string
  start: number
  end: number
  dominant: Side | "balanced"
  intensity: number
  summary: string
}

export type StandoutPerformer = {
  id: string
  name: string
  side: Side
  teamName: string
  logo?: string
  number?: string
  position?: string
  rating?: number
  score: number
  roleTag: string
  summary: string
  highlights: string[]
}

export type MatchAnalysisReport = {
  statusBadge: string
  headline: string
  subheadline: string
  verdict: string
  isSparse: boolean
  dataNote?: string
  standingsContext?: string
  tacticalShifts: string[]
  underPressureSide?: Side
  dominantSide?: Side
  keyMetrics: TacticalMetric[]
  tempoSection: {
    title: string
    narrative: string
    windows: MomentumWindow[]
  }
  pressingSection: {
    title: string
    narrative: string
    hasRawPressing: boolean
    homePpda?: number
    awayPpda?: number
    homeFinalThird?: number
    awayFinalThird?: number
  }
  xgSection: {
    title: string
    narrative: string
    homeXg?: number
    awayXg?: number
    homeXt: number
    awayXt: number
    homeShots: number
    awayShots: number
    homeBigChances: number
    awayBigChances: number
  }
  standoutPlayers: StandoutPerformer[]
}

export type GoalContributor = {
  name: string
  playerId?: string
  logo?: string
  number?: string
  position?: string
  side?: Side
  role: "Khởi xướng" | "Luân chuyển" | "Kiến tạo" | "Ghi bàn" | "Kiến tạo & Khởi xướng" | "Phản lưới"
}

export type GoalStepDigest = {
  id: string
  time: string
  player: string
  playerId?: string
  action: string
  zone?: string
}

export type GoalAnalysisItem = {
  id: string
  index: number
  time: string
  minute: number
  side: Side
  teamName: string
  scoreLabel: string
  phase: string
  dataDepth: "full-buildup" | "assist-only" | "scorer-only"
  dataHonestyNote: string
  sourceLabel: string
  initiator?: string
  assister?: string
  scorer: string
  scorerId?: string
  passCount: number
  stepCount: number
  shotLocation?: string
  xg?: number
  xgVerdict?: string
  narrative: string
  contributors: GoalContributor[]
  steps: GoalStepDigest[]
}

export type ChatIntent =
  | "pressure"
  | "pressing"
  | "goals"
  | "xg_chances"
  | "players"
  | "cards_subs"
  | "win_prob"
  | "score"
  | "scoreline"
  | "next_goal"
  | "confidence"
  | "overview"

export type ChatTurn = {
  role: "user" | "assistant"
  content: string
}

export type AIChatResponse = {
  answer: string
  intent: ChatIntent
  intentLabel: string
  citations: string[]
  source: "local-tactical-engine" | "gemini" | "openai"
}

export type CommentaryMode = "overview" | "hot"

export type CommentarySegment = {
  id: string
  timeLabel: string
  title: string
  text: string
  tone: "intro" | "tactical" | "goal" | "drama" | "closing"
}

export type VoiceCommentaryScript = {
  mode: CommentaryMode
  modeLabel: string
  estimatedSeconds: number
  fullText: string
  segments: CommentarySegment[]
}

const PURE_CUP_OR_FRIENDLY =
  /friendly|\.(fa|league_cup|w\.league_cup|copa|copa_del_rey|coppa_italia|dfb_pokal|coupe_de_france|cup|taca\.portugal|intercontinental_cup)$/i

export function hasLeagueStandings(leagueId?: string): boolean {
  if (!leagueId) return false
  if (PURE_CUP_OR_FRIENDLY.test(leagueId)) return false
  return leagues.some((l) => l.id === leagueId)
}

export function parseEventMinute(raw?: string): {
  base: number
  added: number
  timelineMinute: number
  label: string
  sortKey: number
} {
  const clean = (raw ?? "").trim()
  if (!clean) return { base: 0, added: 0, timelineMinute: 0, label: "0′", sortKey: 0 }
  const upper = clean.toUpperCase()
  if (upper === "HT" || upper === "HALF TIME") {
    return { base: 45, added: 0, timelineMinute: 45, label: "45′", sortKey: 45.5 }
  }
  if (upper === "FT" || upper === "FULL TIME") {
    return { base: 90, added: 0, timelineMinute: 90, label: "90′", sortKey: 90.99 }
  }
  if (upper === "AET") {
    return { base: 120, added: 0, timelineMinute: 120, label: "120′", sortKey: 120.99 }
  }
  const addedClockMatch = clean.match(/^(\d{1,3})\+(\d{1,2}):(\d{2})/)
  if (addedClockMatch) {
    const base = Number(addedClockMatch[1])
    const added = Math.max(1, Math.ceil((Number(addedClockMatch[2]) * 60 + Number(addedClockMatch[3])) / 60))
    const timelineMinute = base >= 90 ? base + added : base
    return {
      base,
      added,
      timelineMinute,
      label: `${base}+${added}′`,
      sortKey: base + added * 0.01,
    }
  }
  const clockMatch = clean.match(/^(\d{1,3}):(\d{2})$/)
  if (clockMatch) {
    const mins = Math.max(1, Math.ceil((Number(clockMatch[1]) * 60 + Number(clockMatch[2])) / 60))
    return { base: mins, added: 0, timelineMinute: mins, label: `${mins}′`, sortKey: mins }
  }
  const stdMatch = clean.match(/(\d{1,3})(?:['′’]?\s*\+\s*(\d{1,2}))?/)
  if (stdMatch) {
    const base = Number(stdMatch[1])
    const added = stdMatch[2] ? Number(stdMatch[2]) : 0
    const timelineMinute = base >= 90 && added > 0 ? base + added : base
    const label = added > 0 ? `${base}+${added}′` : `${base}′`
    return { base, added, timelineMinute, label, sortKey: base + added * 0.01 }
  }
  return { base: 0, added: 0, timelineMinute: 0, label: "0′", sortKey: 0 }
}

function findStat(d: Detail, pattern: RegExp): { home: number; away: number; percent?: boolean } | undefined {
  const found = d.stats.find((s) => pattern.test(s.name))
  if (!found || !Number.isFinite(found.home) || !Number.isFinite(found.away)) return undefined
  return { home: found.home, away: found.away, percent: found.percent }
}

function getPossession(d: Detail): [number, number] | undefined {
  const st = findStat(d, /possession|kiểm soát/i)
  if (!st) return undefined
  const sum = st.home + st.away
  if (sum <= 0) return undefined
  if (Math.abs(sum - 100) <= 2) return [Math.round(st.home), 100 - Math.round(st.home)]
  const h = Math.round((st.home / sum) * 100)
  return [h, 100 - h]
}

function getTotalShots(d: Detail): { home: number; away: number; fromFeed: boolean } {
  const st = findStat(d, /^(total\s+)?shots$/i)
  if (st) return { home: st.home, away: st.away, fromFeed: true }
  if (d.shots.length) {
    return {
      home: d.shots.filter((s) => s.side === "home").length,
      away: d.shots.filter((s) => s.side === "away").length,
      fromFeed: true,
    }
  }
  return { home: 0, away: 0, fromFeed: false }
}

function getShotsOnTarget(d: Detail): [number, number] | undefined {
  const st = findStat(d, /shots on target|^on target$/i)
  if (st) return [st.home, st.away]
  if (d.shots.length) {
    const onTarget = (s: Shot) => s.goal || /saved|on[- ]target|goal/i.test(s.result)
    return [
      d.shots.filter((s) => s.side === "home" && onTarget(s)).length,
      d.shots.filter((s) => s.side === "away" && onTarget(s)).length,
    ]
  }
  return undefined
}

function getXgTotals(d: Detail): [number, number] | undefined {
  const st = findStat(d, /expected goals|\bxg\b/i)
  if (st) return [Number(st.home.toFixed(2)), Number(st.away.toFixed(2))]
  const withXg = d.shots.filter((s) => s.xg != null && Number.isFinite(s.xg))
  if (withXg.length && withXg.length === d.shots.length) {
    const sum = (side: Side) =>
      Number(
        withXg
          .filter((s) => s.side === side)
          .reduce((acc, s) => acc + (s.xg ?? 0), 0)
          .toFixed(2),
      )
    return [sum("home"), sum("away")]
  }
  return undefined
}

function findMember(d: Detail, side: Side | undefined, name?: string, playerId?: string): Member | undefined {
  if (!name && !playerId) return undefined
  const pools = side ? [d[side].members] : [d.home.members, d.away.members]
  for (const list of pools) {
    if (playerId) {
      const byId = list.find((m) => m.id === playerId || (m.sofaId && "s" + m.sofaId === playerId))
      if (byId) return byId
    }
    if (name) {
      const target = norm(name)
      const exact = list.find((m) => norm(m.name) === target)
      if (exact) return exact
      const shortMatch = name.match(/^(\p{L})\.\s+(.+)$/u)
      if (shortMatch) {
        const init = norm(shortMatch[1])
        const last = norm(shortMatch[2])
        const candidates = list.filter((m) => norm(m.name).startsWith(init) && norm(m.name).endsWith(last))
        if (candidates.length === 1) return candidates[0]
      }
      const lastToken = norm(name.trim().split(/\s+/).at(-1) ?? "")
      if (lastToken.length >= 4) {
        const byLast = list.filter((m) => norm(m.name.trim().split(/\s+/).at(-1) ?? "") === lastToken)
        if (byLast.length === 1) return byLast[0]
      }
    }
  }
  return undefined
}

export function describePitchZone(pt?: Point): string | undefined {
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return undefined
  const { x, y } = pt
  if (x >= 94 && y >= 37 && y <= 63) return "khu vực 5m50 cận thành"
  if (x >= 83) {
    if (y < 33) return "hành lang trái trong vòng cấm"
    if (y > 67) return "hành lang phải trong vòng cấm"
    return "trung tâm vòng cấm địa"
  }
  if (x >= 75) {
    if (y < 32) return "nách trái sát vòng 16m50"
    if (y > 68) return "nách phải sát vòng 16m50"
    return "chính diện sát rìa vòng 16m50"
  }
  if (x >= 60) {
    if (y < 28) return "biên trái 1/3 sân cuối"
    if (y > 72) return "biên phải 1/3 sân cuối"
    return "ngoài vòng cấm (cự ly sút xa)"
  }
  if (x >= 40) return "khu vực trung tuyến"
  return "phần sân nhà"
}

export function normalizePercentages(
  pHome: number,
  pDraw: number,
  pAway: number,
): { home: number; draw: number; away: number } {
  const safe = [Math.max(0, pHome || 0), Math.max(0, pDraw || 0), Math.max(0, pAway || 0)]
  const total = safe[0] + safe[1] + safe[2]
  if (total <= 0) return { home: 38, draw: 28, away: 34 }
  const scaled = safe.map((v) => (v / total) * 100)
  const floored = scaled.map((v) => Math.floor(v))
  let remainder = 100 - (floored[0] + floored[1] + floored[2])
  const order = [0, 1, 2].sort((a, b) => {
    const diff = scaled[b] - floored[b] - (scaled[a] - floored[a])
    return Math.abs(diff) > 1e-12 ? diff : scaled[b] - scaled[a]
  })
  for (let i = 0; i < order.length && remainder > 0; i++) {
    floored[order[i]] += 1
    remainder -= 1
  }
  return { home: floored[0], draw: floored[1], away: floored[2] }
}

function poissonPmf(lambda: number, maxK = 10): number[] {
  const mu = Math.max(0, Math.min(8.5, lambda))
  const probs = new Array<number>(maxK + 1).fill(0)
  if (mu === 0) {
    probs[0] = 1
    return probs
  }
  let p = Math.exp(-mu)
  probs[0] = p
  let sum = p
  for (let k = 1; k < maxK; k++) {
    p = (p * mu) / k
    probs[k] = p
    sum += p
  }
  probs[maxK] = Math.max(0, 1 - sum)
  return probs
}

function formIndex(form?: string): number {
  if (!form) return 0
  const chars = form
    .toUpperCase()
    .split("")
    .filter((c) => c === "W" || c === "D" || c === "L")
  if (!chars.length) return 0
  const pts = chars.reduce((acc, c) => acc + (c === "W" ? 1 : c === "L" ? -1 : 0), 0)
  return pts / chars.length
}

function h2hEdge(d: Detail): number {
  if (!d.meetings.length) return 0
  let net = 0
  let count = 0
  for (const g of d.meetings.slice(0, 6)) {
    if (g.h == null || g.a == null) continue
    const homeIsCurrentHome = norm(g.home.name) === norm(d.match.home.name)
    const diff = homeIsCurrentHome ? g.h - g.a : g.a - g.h
    net += Math.sign(diff)
    count++
  }
  return count ? net / count : 0
}

function clubKey(name: string): string {
  return norm(
    name.replace(/^(?:fc|afc|cd|sc|ac|as|rc|ud|club deportivo)\s+|\s+(?:fc|afc|cf|sc|ac|balompié)$/gi, ""),
  )
}

export function matchStandingRow(team: Team, rows?: Row[]): Row | undefined {
  if (!rows?.length) return undefined
  const rawId = team.id.replace(/^[sf]/, "")
  const byId = rows.find((r) => r.team.id === team.id || r.team.id.replace(/^[sf]/, "") === rawId)
  if (byId) return byId

  const targetFull = norm(team.name)
  const targetClub = clubKey(team.name)
  const byExact = rows.find(
    (r) => norm(r.team.name) === targetFull || (targetClub.length >= 3 && clubKey(r.team.name) === targetClub),
  )
  if (byExact) return byExact

  if (targetClub.length >= 5) {
    const partial = rows.filter((r) => {
      const ck = clubKey(r.team.name)
      return ck.length >= 5 && (ck.includes(targetClub) || targetClub.includes(ck))
    })
    if (partial.length === 1) return partial[0]
  }
  return undefined
}

function lineupQualityScore(d: Detail, side: Side): number {
  const starters = d[side].members.filter((m) => m.starter)
  if (!starters.length) return 6.8
  const rated = starters.filter((m) => m.rating != null && Number.isFinite(m.rating))
  if (!rated.length) return 6.8
  const sum = rated.reduce((acc, m) => acc + (m.rating ?? 6.8), 0)
  // Empirical-Bayes shrinkage toward 6.8 baseline across 11 starters
  return (sum + Math.max(0, 11 - rated.length) * 6.8) / Math.max(11, rated.length)
}

export function computeSeasonStrengthPrior(d: Detail, standings?: Table): SeasonStrengthPrior {
  const rows = standings?.rows ?? []
  const totalPlayed = rows.reduce((acc, r) => acc + Math.max(0, r.played), 0)
  const totalGf = rows.reduce((acc, r) => acc + Math.max(0, r.gf), 0)
  const lgAvg =
    totalPlayed >= 10 ? Math.max(0.85, Math.min(2.15, totalGf / totalPlayed)) : 1.35

  const homeRow = matchStandingRow(d.match.home, rows)
  const awayRow = matchStandingRow(d.match.away, rows)
  const nTeams = Math.max(2, rows.length)

  const buildTeamPrior = (side: Side, r?: Row): SeasonTeamPrior => {
    if (!r || r.played <= 0) {
      return {
        matched: false,
        ppg: 1.37,
        gfPerGame: lgAvg,
        gaPerGame: lgAvg,
        attackStrength: 1,
        defenseWeakness: 1,
        form: d.match[side].form,
      }
    }
    const attackStrength = Math.max(0.55, Math.min(1.88, (r.gf + 4 * lgAvg) / (r.played + 4) / lgAvg))
    const defenseWeakness = Math.max(0.52, Math.min(1.88, (r.ga + 4 * lgAvg) / (r.played + 4) / lgAvg))
    const ppg = (r.points + 4 * 1.37) / (r.played + 4)
    return {
      matched: true,
      rank: r.rank,
      played: r.played,
      points: r.points,
      ppg: Number(ppg.toFixed(2)),
      gfPerGame: Number((r.gf / r.played).toFixed(2)),
      gaPerGame: Number((r.ga / r.played).toFixed(2)),
      attackStrength: Number(attackStrength.toFixed(3)),
      defenseWeakness: Number(defenseWeakness.toFixed(3)),
      form: d.match[side].form ?? r.form,
    }
  }

  const homePrior = buildTeamPrior("home", homeRow)
  const awayPrior = buildTeamPrior("away", awayRow)
  const hasStandings = homePrior.matched || awayPrior.matched

  const fHome = formIndex(homePrior.form)
  const fAway = formIndex(awayPrior.form)
  const h2h = h2hEdge(d)

  // Starting XI quality baseline (subtle pre-match/early anchor capped to ±7%)
  const xiDiff = Math.max(-0.9, Math.min(0.9, lineupQualityScore(d, "home") - lineupQualityScore(d, "away")))

  // Home advantage split around league goal mean
  const homeBaseLeague = lgAvg * 1.1
  const awayBaseLeague = lgAvg * 0.88

  let rawHome = homeBaseLeague * homePrior.attackStrength * awayPrior.defenseWeakness
  let rawAway = awayBaseLeague * awayPrior.attackStrength * homePrior.defenseWeakness

  if (hasStandings) {
    const hRankPct = homeRow ? 0.5 - (homeRow.rank - 1) / (nTeams - 1) : 0
    const aRankPct = awayRow ? 0.5 - (awayRow.rank - 1) / (nTeams - 1) : 0
    const eloTilt = (homePrior.ppg - awayPrior.ppg) * 0.13 + (hRankPct - aRankPct) * 0.15
    rawHome *= Math.exp(eloTilt * 0.45)
    rawAway *= Math.exp(-eloTilt * 0.45)
  }

  rawHome += 0.15 * (fHome - fAway) + 0.11 * h2h + xiDiff * 0.08
  rawAway += 0.15 * (fAway - fHome) - 0.09 * h2h - xiDiff * 0.08

  const baseHome90 = d.forecast?.home90 ?? Number(Math.max(0.55, Math.min(2.85, rawHome)).toFixed(3))
  const baseAway90 = d.forecast?.away90 ?? Number(Math.max(0.48, Math.min(2.65, rawAway)).toFixed(3))

  let summary: string | undefined
  if (homePrior.matched && awayPrior.matched) {
    summary = `BXH ${standings?.league.name ?? d.match.league.name}: ${d.match.home.name} (#${homePrior.rank}, ${homePrior.points}đ, ${homePrior.gfPerGame} bàn/trận) vs ${d.match.away.name} (#${awayPrior.rank}, ${awayPrior.points}đ, ${awayPrior.gfPerGame} bàn/trận).`
  } else if (homePrior.matched) {
    summary = `BXH ghi nhận ${d.match.home.name} đứng hạng #${homePrior.rank} (${homePrior.points}đ sau ${homePrior.played} trận).`
  } else if (awayPrior.matched) {
    summary = `BXH ghi nhận ${d.match.away.name} đứng hạng #${awayPrior.rank} (${awayPrior.points}đ sau ${awayPrior.played} trận).`
  }

  return {
    hasStandings,
    leagueAvgGoals: Number(lgAvg.toFixed(2)),
    home: homePrior,
    away: awayPrior,
    baseHome90,
    baseAway90,
    summary,
  }
}

/**
 * Piecewise empirical football goal-hazard curve across 90+ minutes.
 * Weights: 1-15' (0.84x), 16-39' (0.94x), 40-45' (1.22x), 46-69' (1.00x), 70-79' (1.10x), 80-90+' (1.30x).
 * Sum over 1..90 = 15*0.84 + 24*0.94 + 6*1.22 + 24*1.00 + 10*1.10 + 11*1.30 = 91.78, normalized to 1.0 over 90'.
 */
const HAZARD_NORM_90 = 91.78

export function minuteGoalHazardWeight(minute: number): number {
  if (minute <= 15) return 0.84 / HAZARD_NORM_90
  if (minute <= 39) return 0.94 / HAZARD_NORM_90
  if (minute <= 45) return 1.22 / HAZARD_NORM_90
  if (minute <= 69) return 1.0 / HAZARD_NORM_90
  if (minute <= 79) return 1.1 / HAZARD_NORM_90
  if (minute <= 98) return 1.3 / HAZARD_NORM_90
  return 0.96 / HAZARD_NORM_90 // Extra-time periods (99..120')
}

export function remainingGoalHazard(fromMinute: number, toMinute: number): number {
  if (toMinute <= fromMinute) return 0
  const startWhole = Math.floor(Math.max(0, fromMinute))
  const endWhole = Math.floor(toMinute)
  const startFrac = Math.max(0, fromMinute) - startWhole
  const endFrac = toMinute - endWhole

  if (startWhole === endWhole) {
    return (endFrac - startFrac) * minuteGoalHazardWeight(startWhole + 1)
  }

  let total = (1 - startFrac) * minuteGoalHazardWeight(startWhole + 1)
  for (let u = startWhole + 2; u <= endWhole; u++) {
    total += minuteGoalHazardWeight(u)
  }
  if (endFrac > 0) {
    total += endFrac * minuteGoalHazardWeight(endWhole + 1)
  }
  return total
}

function positionLineValue(pos?: string): number | undefined {
  if (!pos) return undefined
  const p = pos.trim().toUpperCase()
  if (/^(G|GK)$/.test(p)) return 0
  if (/^(CD|CB|D|DF|SW|LB|RB)$/.test(p) || /^D-/.test(p)) return 1.0
  if (/^(DM|CDM|LWB|RWB|WB)$/.test(p)) return 1.65
  if (/^(CM|M|MF|LM|RM)$/.test(p)) return 2.25
  if (/^(AM|CAM|LW|RW|SS)$/.test(p)) return 3.05
  if (/^(CF|ST|F|FW)$/.test(p)) return 3.55
  return undefined
}

export function analyzeSubstitutions(d: Detail): TacticalSubstitution[] {
  const rawSubs: { side: Side; time: string; playerIn: string; inId?: string; playerOut?: string; outId?: string }[] = []

  const incSubs = d.incidents.filter((e) => e.kind === "sub" && e.side)
  if (incSubs.length) {
    for (const s of incSubs) {
      rawSubs.push({
        side: s.side!,
        time: s.time,
        playerIn: s.title,
        inId: s.playerId,
        playerOut: s.detail,
        outId: s.outId,
      })
    }
  } else {
    for (const e of d.tracker ?? []) {
      if (e.kind !== "sub" || !e.side) continue
      const matchReplace = e.text.match(/vào sân thay\s+([^.]+)\.?/i)
      rawSubs.push({
        side: e.side,
        time: e.time,
        playerIn: e.player ?? d.match[e.side].name,
        inId: e.playerId,
        playerOut: matchReplace?.[1]?.trim(),
      })
    }
  }

  return rawSubs.map((s) => {
    const parsed = parseEventMinute(s.time)
    const inMember = findMember(d, s.side, s.playerIn, s.inId)
    const outMember = s.playerOut ? findMember(d, s.side, s.playerOut, s.outId) : undefined
    const posIn = inMember?.position
    const posOut = outMember?.position
    const vIn = positionLineValue(posIn)
    const vOut = positionLineValue(posOut)
    const teamName = d.match[s.side].name

    let impact: TacticalSubstitution["impact"] = "fresh-legs"
    let summary: string

    if (vIn != null && vOut != null && vIn - vOut >= 0.8) {
      impact = "attacking"
      summary = `${parsed.label} ${teamName} tăng cường hỏa lực tấn công: tung ${inMember?.name ?? s.playerIn} (${posIn}) thay ${outMember?.name ?? s.playerOut} (${posOut}).`
    } else if (vIn != null && vOut != null && vIn - vOut <= -0.8) {
      impact = "defensive"
      summary = `${parsed.label} ${teamName} gia cố khối phòng ngự: đưa ${inMember?.name ?? s.playerIn} (${posIn}) vào thay ${outMember?.name ?? s.playerOut} (${posOut}).`
    } else {
      summary = `${parsed.label} ${teamName} làm mới nhân sự: ${inMember?.name ?? s.playerIn}${posIn ? ` (${posIn})` : ""} vào thay ${outMember?.name ?? s.playerOut ?? "đồng đội"}${posOut ? ` (${posOut})` : ""}.`
    }

    return {
      minute: Math.max(1, parsed.timelineMinute),
      label: parsed.label,
      side: s.side,
      teamName,
      playerIn: inMember?.name ?? s.playerIn,
      playerOut: outMember?.name ?? s.playerOut,
      posIn,
      posOut,
      impact,
      summary,
    }
  })
}

type TimedXtEvent = { side: Side; minute: number; dxt: number }

function collectPositiveXtEvents(d: Detail): TimedXtEvent[] {
  const list: TimedXtEvent[] = []
  if (d.passEvents?.length) {
    for (const p of d.passEvents) {
      if (!p.completed) continue
      const val = deltaXt(p.start, p.end)
      if (val > 0) {
        list.push({ side: p.side, minute: Math.max(1, Math.round(p.minute)), dxt: val })
      }
    }
    return list
  }

  const seenVectors = new Set<string>()
  const pushVec = (side: Side | undefined, min: number, start?: Point, end?: Point) => {
    if (!side || !start || !end) return
    const key = `${side}:${min}:${start.x.toFixed(1)},${start.y.toFixed(1)}->${end.x.toFixed(1)},${end.y.toFixed(1)}`
    if (seenVectors.has(key)) return
    seenVectors.add(key)
    const val = deltaXt(start, end)
    if (val > 0) list.push({ side, minute: Math.max(1, min), dxt: val })
  }

  for (const ev of d.tracker ?? []) {
    const min = Math.max(1, parseEventMinute(ev.time).timelineMinute)
    if (ev.kind === "play" || ev.kind === "corner") {
      pushVec(ev.side, min, ev.start, ev.end)
    }
    for (const ps of ev.passes ?? []) {
      pushVec(ev.side, min, ps.start, ps.end)
    }
    for (const st of ev.buildup?.steps ?? []) {
      if (st.kind !== "goal") {
        pushVec(st.side ?? ev.side, Math.max(1, parseEventMinute(st.time).timelineMinute), st.start, st.end)
      }
    }
  }
  return list
}

type TimelineGoal = {
  minute: number
  label: string
  sortKey: number
  side: Side
  player: string
  playerId?: string
  xg?: number
  event?: TrackerEvent
  incident?: Play
}

function collectUnifiedGoals(d: Detail): TimelineGoal[] {
  const trackerGoals = (d.tracker ?? []).filter((e) => e.kind === "goal" && e.side)
  if (trackerGoals.length) {
    return trackerGoals
      .map((e) => {
        const parsed = parseEventMinute(e.time)
        const matchedShot = d.shots.find(
          (s) =>
            s.goal &&
            s.side === e.side &&
            Math.abs(s.minute - parsed.base) <= 2 &&
            (!e.player || norm(s.player) === norm(e.player)),
        )
        return {
          minute: Math.max(1, parsed.timelineMinute),
          label: parsed.label,
          sortKey: parsed.sortKey,
          side: e.side!,
          player: e.player ?? d.match[e.side!].name,
          playerId: e.playerId,
          xg: e.xg ?? matchedShot?.xg,
          event: e,
        }
      })
      .sort((a, b) => a.sortKey - b.sortKey)
  }

  const incGoals = d.incidents.filter((e) => e.kind === "goal" && e.side)
  if (incGoals.length) {
    return incGoals
      .map((e) => {
        const parsed = parseEventMinute(e.time)
        const matchedShot = d.shots.find(
          (s) =>
            s.goal &&
            s.side === e.side &&
            Math.abs(s.minute - parsed.base) <= 2 &&
            norm(s.player) === norm(e.title),
        )
        return {
          minute: Math.max(1, parsed.timelineMinute),
          label: parsed.label,
          sortKey: parsed.sortKey,
          side: e.side!,
          player: e.title,
          playerId: e.playerId,
          xg: matchedShot?.xg,
          incident: e,
        }
      })
      .sort((a, b) => a.sortKey - b.sortKey)
  }

  const shotGoals = d.shots.filter((s) => s.goal)
  return shotGoals
    .map((s) => ({
      minute: Math.max(1, Math.round(s.minute)),
      label: `${Math.max(1, Math.round(s.minute))}′`,
      sortKey: s.minute,
      side: s.side,
      player: s.player,
      playerId: s.playerId,
      xg: s.xg,
    }))
    .sort((a, b) => a.sortKey - b.sortKey)
}

function collectRedCards(d: Detail): { minute: number; label: string; side: Side; player: string }[] {
  const fromInc = d.incidents.filter((e) => e.kind === "red" && e.side)
  if (fromInc.length) {
    return fromInc.map((e) => {
      const parsed = parseEventMinute(e.time)
      return {
        minute: Math.max(1, parsed.timelineMinute),
        label: parsed.label,
        side: e.side!,
        player: e.title,
      }
    })
  }
  return (d.tracker ?? [])
    .filter((e) => e.kind === "red" && e.side)
    .map((e) => {
      const parsed = parseEventMinute(e.time)
      return {
        minute: Math.max(1, parsed.timelineMinute),
        label: parsed.label,
        side: e.side!,
        player: e.player ?? d.match[e.side!].name,
      }
    })
}

function inferElapsedAndHorizon(
  d: Detail,
  goals: TimelineGoal[],
  reds: { minute: number }[],
): { currentMinute: number; horizonMinute: number } {
  const status = d.match.status
  if (status === "scheduled") {
    return { currentMinute: 0, horizonMinute: 90 }
  }
  const clockParsed = parseEventMinute(d.match.clock)
  const lastMomMin = d.momentumTimes?.length
    ? parseEventMinute(d.momentumTimes.at(-1)).timelineMinute
    : Math.min(90, d.momentum.length)
  const maxEventMin = Math.max(
    0,
    clockParsed.timelineMinute,
    ...goals.map((g) => g.minute),
    ...reds.map((r) => r.minute),
    ...d.shots.map((s) => Math.round(s.minute)),
    ...d.incidents.map((e) => parseEventMinute(e.time).timelineMinute),
    lastMomMin,
  )
  if (status === "live") {
    const currentMinute = Math.max(1, clockParsed.timelineMinute || maxEventMin || 1)
    const horizonMinute =
      currentMinute > 96 && !clockParsed.added && !d.forecast
        ? Math.max(120, currentMinute)
        : Math.max(90, currentMinute)
    return { currentMinute, horizonMinute }
  }
  const finalMinute = Math.max(90, maxEventMin)
  return { currentMinute: finalMinute, horizonMinute: finalMinute }
}

function dixonColesMatrix(
  muH: number,
  muA: number,
  rho: number,
  maxK = 8,
): { matrix: number[][]; pHome: number; pDraw: number; pAway: number; pZeroZero: number } {
  const pmfH = poissonPmf(muH, maxK)
  const pmfA = poissonPmf(muA, maxK)
  const raw: number[][] = Array.from({ length: maxK + 1 }, () => new Array<number>(maxK + 1).fill(0))
  let total = 0

  for (let kH = 0; kH <= maxK; kH++) {
    for (let kA = 0; kA <= maxK; kA++) {
      let joint = pmfH[kH] * pmfA[kA]
      if (kH === 0 && kA === 0) joint *= Math.max(0.78, 1 - muH * muA * rho)
      else if (kH === 0 && kA === 1) joint *= Math.max(0.78, 1 + muH * rho)
      else if (kH === 1 && kA === 0) joint *= Math.max(0.78, 1 + muA * rho)
      else if (kH === 1 && kA === 1) joint *= Math.max(0.78, 1 - rho)
      raw[kH][kA] = joint
      total += joint
    }
  }

  const normFactor = total > 0 ? 1 / total : 1
  let pHome = 0
  let pDraw = 0
  let pAway = 0
  for (let kH = 0; kH <= maxK; kH++) {
    for (let kA = 0; kA <= maxK; kA++) {
      raw[kH][kA] *= normFactor
      if (kH > kA) pHome += raw[kH][kA]
      else if (kH < kA) pAway += raw[kH][kA]
      else pDraw += raw[kH][kA]
    }
  }

  return { matrix: raw, pHome, pDraw, pAway, pZeroZero: raw[0][0] }
}

function extractTopScorelines(
  matrix: number[][],
  baseH: number,
  baseA: number,
  limit = 5,
): ScorelineForecast[] {
  const list: ScorelineForecast[] = []
  for (let kH = 0; kH < matrix.length; kH++) {
    for (let kA = 0; kA < matrix[kH].length; kA++) {
      const h = baseH + kH
      const a = baseA + kA
      const prob = Number((matrix[kH][kA] * 100).toFixed(1))
      if (prob <= 0) continue
      list.push({
        score: `${h} - ${a}`,
        home: h,
        away: a,
        prob,
        side: h > a ? "home" : h < a ? "away" : "draw",
      })
    }
  }
  return list.sort((x, y) => y.prob - x.prob).slice(0, limit)
}

function shotQualityThreat(s: Shot): { xgEq: number; isBig: boolean } {
  const isOnTarget = s.goal || /saved|on[- ]target|goal/i.test(s.result)
  const isBox = s.x >= 83
  const isClose = s.x >= 91 && s.y >= 36 && s.y <= 64
  if (s.xg != null && Number.isFinite(s.xg)) {
    const isBig = s.xg >= 0.3
    if (isBig) return { xgEq: s.xg * 0.92 + 0.06, isBig: true }
    if (s.xg < 0.05 && !isBox) return { xgEq: s.xg * 0.65, isBig: false }
    return { xgEq: s.xg * (isOnTarget ? 1.02 : 0.9), isBig: false }
  }
  if (isClose) return { xgEq: 0.34, isBig: true }
  if (isBox) return { xgEq: isOnTarget ? 0.15 : 0.1, isBig: false }
  return { xgEq: isOnTarget ? 0.06 : 0.032, isBig: false }
}

function momentumScale(values: number[]) {
  // ESPN can report a full match in fractions. Only a flat series needs a fallback.
  return values.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0) || 1
}

export function computeWinProbability(d: Detail, standings?: Table): WinProbabilityResult {
  const goals = collectUnifiedGoals(d)
  const reds = collectRedCards(d)
  const subs = analyzeSubstitutions(d)
  const xtEvents = collectPositiveXtEvents(d)
  const seasonPrior = computeSeasonStrengthPrior(d, standings)
  const { currentMinute, horizonMinute } = inferElapsedAndHorizon(d, goals, reds)

  const baseHome90 = seasonPrior.baseHome90
  const baseAway90 = seasonPrior.baseAway90

  const momMax = momentumScale(d.momentum)
  const xgMatchTotals = getXgTotals(d)
  const shotMatchTotals = getTotalShots(d)
  const sotMatchTotals = getShotsOnTarget(d)
  const cornersStat = findStat(d, /corner/i)
  const trackerCorners = (d.tracker ?? []).filter((e) => e.kind === "corner" && e.side)
  const poss = getPossession(d)

  // Match-level pressing multiplier from PPDA & final-third recoveries
  let pressMultH = 1
  let pressMultA = 1
  if (d.pressing?.home.ppda != null && d.pressing?.away.ppda != null) {
    const ppdaEdge = Math.max(-6, Math.min(6, d.pressing.away.ppda - d.pressing.home.ppda))
    pressMultH *= 1 + ppdaEdge * 0.012
    pressMultA *= 1 - ppdaEdge * 0.012
  }
  if (d.pressing?.home.finalThirdWins != null || d.pressing?.away.finalThirdWins != null) {
    const ftwDiff = Math.max(
      -8,
      Math.min(8, (d.pressing?.home.finalThirdWins ?? 0) - (d.pressing?.away.finalThirdWins ?? 0)),
    )
    pressMultH *= 1 + ftwDiff * 0.008
    pressMultA *= 1 - ftwDiff * 0.008
  }

  const markers: WinProbMarker[] = [
    ...goals.map((g) => ({
      minute: g.minute,
      label: g.label,
      side: g.side,
      kind: "goal" as const,
      text: `⚽ ${g.label} ${g.player} (${d.match[g.side].name})`,
    })),
    ...reds.map((r) => ({
      minute: r.minute,
      label: r.label,
      side: r.side,
      kind: "red" as const,
      text: `🟥 ${r.label} Thẻ đỏ: ${r.player} (${d.match[r.side].name})`,
    })),
  ].sort((a, b) => a.minute - b.minute)

  const series: WinProbPoint[] = []
  let lastActiveMuH = baseHome90
  let lastActiveMuA = baseAway90
  let lastRateH = baseHome90
  let lastRateA = baseAway90
  let lastEffectiveEnd = Math.max(92, horizonMinute + 2)

  for (let m = 0; m <= currentMinute; m++) {
    let gH = goals.filter((g) => g.side === "home" && g.minute <= m).length
    let gA = goals.filter((g) => g.side === "away" && g.minute <= m).length

    if (m === currentMinute && d.match.status !== "scheduled") {
      if (d.match.h != null) gH = d.match.h
      if (d.match.a != null) gA = d.match.a
    }

    const rH = reds.filter((r) => r.side === "home" && r.minute <= m).length
    const rA = reds.filter((r) => r.side === "away" && r.minute <= m).length

    // Multi-signal cumulative threat up to minute m: Shot quality, Big Chances, +ΔxT, Corners
    let sH = 0
    let sA = 0
    let xgH = 0
    let xgA = 0
    let threatXgH = 0
    let threatXgA = 0

    if (d.shots.length) {
      for (const s of d.shots) {
        if (s.minute <= m && m > 0) {
          const q = shotQualityThreat(s)
          if (s.side === "home") {
            sH++
            xgH += s.xg ?? q.xgEq
            threatXgH += q.xgEq
          } else {
            sA++
            xgA += s.xg ?? q.xgEq
            threatXgA += q.xgEq
          }
        }
      }
    } else if (m > 0 && currentMinute > 0 && (!d.forecast || m === currentMinute)) {
      const frac = m / currentMinute
      sH = Math.round(shotMatchTotals.home * frac)
      sA = Math.round(shotMatchTotals.away * frac)
      const sotH = sotMatchTotals ? sotMatchTotals[0] * frac : sH * 0.33
      const sotA = sotMatchTotals ? sotMatchTotals[1] * frac : sA * 0.33
      if (xgMatchTotals) {
        xgH = xgMatchTotals[0] * frac
        xgA = xgMatchTotals[1] * frac
        threatXgH = xgH
        threatXgA = xgA
      } else {
        xgH = sotH * 0.16 + Math.max(0, sH - sotH) * 0.05
        xgA = sotA * 0.16 + Math.max(0, sA - sotA) * 0.05
        threatXgH = xgH
        threatXgA = xgA
      }
    }

    // Cumulative positive Expected Threat (+ΔxT) up to minute m
    let xtH = 0
    let xtA = 0
    if (m > 0 && xtEvents.length) {
      for (const ev of xtEvents) {
        if (ev.minute <= m) {
          if (ev.side === "home") xtH += ev.dxt
          else xtA += ev.dxt
        }
      }
    }

    // Cumulative corners up to minute m
    let cH = 0
    let cA = 0
    if (m > 0) {
      if (trackerCorners.length) {
        for (const c of trackerCorners) {
          if (parseEventMinute(c.time).timelineMinute <= m) {
            if (c.side === "home") cH++
            else cA++
          }
        }
      } else if (cornersStat && currentMinute > 0 && (!d.forecast || m === currentMinute)) {
        const frac = m / currentMinute
        cH = cornersStat.home * frac
        cA = cornersStat.away * frac
      }
    }

    // Rolling 5-minute normalized momentum index in [-1, 1]
    let momIndex = 0
    if (m > 0 && d.momentum.length) {
      if (d.momentumTimes?.length === d.momentum.length) {
        const matching: number[] = []
        for (let idx = 0; idx < d.momentum.length; idx++) {
          const pm = parseEventMinute(d.momentumTimes[idx]).timelineMinute
          if (pm > m - 5 && pm <= m) matching.push(d.momentum[idx])
        }
        if (matching.length) {
          const avg = matching.reduce((acc, v) => acc + v, 0) / matching.length
          momIndex = Math.max(-1, Math.min(1, avg / momMax))
        }
      } else {
        const endIdx = Math.min(d.momentum.length, m)
        const startIdx = Math.max(0, endIdx - 5)
        if (endIdx > startIdx) {
          const slice = d.momentum.slice(startIdx, endIdx)
          const avg = slice.reduce((acc, v) => acc + v, 0) / slice.length
          momIndex = Math.max(-1, Math.min(1, avg / momMax))
        }
      }
    } else if (m > 0 && poss && (!d.forecast || m === currentMinute)) {
      momIndex = Math.max(-0.5, Math.min(0.5, (poss[0] - 50) / 50))
    }

    const minuteEvents = markers.filter((mk) => mk.minute === m && m > 0).map((mk) => mk.text)
    const label = m > 90 && horizonMinute <= 105 ? `90+${m - 90}′` : `${m}′`

    // Dynamic active 90-min goal rate blending season/Elo prior with multi-signal live threat
    let rateH = baseHome90
    let rateA = baseAway90

    const useTotals = !d.forecast || m === currentMinute
    if (
      m >= 4 &&
      (!d.forecast || d.shots.length || (useTotals && (shotMatchTotals.fromFeed || xgMatchTotals)))
    ) {
      const elapsedHazard = Math.max(0.04, remainingGoalHazard(0, m))
      const obsWeight = Math.min(0.6, m / 102)
      const compositeThreatH = threatXgH * 0.78 + xtH * 0.38 + cH * 0.026
      const compositeThreatA = threatXgA * 0.78 + xtA * 0.38 + cA * 0.026
      const paceH = Math.min(3.8, compositeThreatH / elapsedHazard)
      const paceA = Math.min(3.8, compositeThreatA / elapsedHazard)
      rateH =
        ((1 - obsWeight) * baseHome90 + obsWeight * Math.max(0.32, paceH)) * (useTotals ? pressMultH : 1)
      rateA =
        ((1 - obsWeight) * baseAway90 + obsWeight * Math.max(0.32, paceA)) * (useTotals ? pressMultA : 1)
    }

    // Live substitution tactical multipliers up to minute m
    let subAttH = 1
    let subAttA = 1
    for (const sb of subs) {
      if (sb.minute > m || m === 0) continue
      if (sb.impact === "attacking") {
        if (sb.side === "home") {
          subAttH *= 1.09
          subAttA *= 1.045 // Counter-attack vulnerability
        } else {
          subAttA *= 1.09
          subAttH *= 1.045
        }
      } else if (sb.impact === "defensive") {
        if (sb.side === "home") {
          subAttH *= 0.93
          subAttA *= 0.915 // Compact defensive block dampens opponent scoring
        } else {
          subAttA *= 0.93
          subAttH *= 0.915
        }
      } else {
        if (sb.side === "home") subAttH *= 1.022
        else subAttA *= 1.022
      }
    }
    rateH *= Math.max(0.76, Math.min(1.26, subAttH))
    rateA *= Math.max(0.76, Math.min(1.26, subAttA))

    // Red-card man-advantage multiplier
    const netRedHome = rA - rH
    if (rH > 0) rateH *= Math.pow(0.7, rH)
    if (rA > 0) rateA *= Math.pow(0.7, rA)
    if (netRedHome > 0) rateH *= Math.min(1.52, 1 + 0.25 * netRedHome)
    if (netRedHome < 0) rateA *= Math.min(1.52, 1 + 0.25 * -netRedHome)

    // Game-State (Scoreline) asymmetry after 55'
    if (m >= 55) {
      const scoreDiff = gH - gA
      if (Math.abs(scoreDiff) === 1) {
        const ramp = Math.min(1, (m - 55) / 33)
        if (scoreDiff < 0) {
          // Home trailing by 1 -> pushes numbers forward, Away sits deeper & counters
          rateH *= 1 + 0.14 * ramp
          rateA *= 1 - 0.04 * ramp
        } else {
          // Away trailing by 1 -> pushes numbers forward
          rateA *= 1 + 0.14 * ramp
          rateH *= 1 - 0.04 * ramp
        }
      } else if (Math.abs(scoreDiff) >= 2 && m >= 70) {
        // Multi-goal cushion late -> tempo moderates
        rateH *= 0.88
        rateA *= 0.88
      }
    }

    // Momentum instantaneous adjustment
    rateH *= 1 + 0.15 * momIndex
    rateA *= 1 - 0.15 * momIndex

    if (d.match.status === "finished" && m === currentMinute) {
      const finalH = d.match.h ?? gH
      const finalA = d.match.a ?? gA
      const settled =
        finalH > finalA
          ? { home: 100, draw: 0, away: 0 }
          : finalH < finalA
            ? { home: 0, draw: 0, away: 100 }
            : { home: 0, draw: 100, away: 0 }
      lastRateH = rateH
      lastRateA = rateA
      series.push({
        minute: m,
        label,
        ...settled,
        score: [finalH, finalA],
        xg: [Number(xgH.toFixed(2)), Number(xgA.toFixed(2))],
        xt: [Number(xtH.toFixed(2)), Number(xtA.toFixed(2))],
        shots: [sH, sA],
        reds: [rH, rA],
        momentum: Number(momIndex.toFixed(2)),
        events: minuteEvents,
      })
      continue
    }

    // Non-uniform remaining goal-hazard integral
    const effectiveEnd = d.forecast
      ? m === 0
        ? 90
        : m >= 88
          ? m + 3
          : 92
      : d.match.status === "live" && m >= horizonMinute - 2
        ? m + 3
        : Math.max(horizonMinute + 2, m + 1)
    const remHazard = Math.max(0.018, remainingGoalHazard(m, effectiveEnd))

    const muH = Math.max(0.01, rateH * remHazard)
    const muA = Math.max(0.01, rateA * remHazard)
    lastActiveMuH = muH
    lastActiveMuA = muA
    lastRateH = rateH
    lastRateA = rateA
    lastEffectiveEnd = effectiveEnd

    const rho = remHazard > 0.2 ? -0.065 : -0.03
    const dc = dixonColesMatrix(muH, muA, rho, 10)

    let pHome = 0
    let pDraw = 0
    let pAway = 0
    for (let kH = 0; kH <= 10; kH++) {
      for (let kA = 0; kA <= 10; kA++) {
        const totH = gH + kH
        const totA = gA + kA
        if (totH > totA) pHome += dc.matrix[kH][kA]
        else if (totH < totA) pAway += dc.matrix[kH][kA]
        else pDraw += dc.matrix[kH][kA]
      }
    }

    const normalized = normalizePercentages(pHome, pDraw, pAway)
    series.push({
      minute: m,
      label,
      ...normalized,
      probabilities: [pHome, pDraw, pAway],
      score: [gH, gA],
      xg: [Number(xgH.toFixed(2)), Number(xgA.toFixed(2))],
      xt: [Number(xtH.toFixed(2)), Number(xtA.toFixed(2))],
      shots: [sH, sA],
      reds: [rH, rA],
      momentum: Number(momIndex.toFixed(2)),
      events: minuteEvents,
    })
  }

  const kickoff = series[0]
  const latest = series[series.length - 1]

  // Top 5 Scorelines & Next Goal / 15-Min Goal Odds
  let topScorelines: ScorelineForecast[]
  let scorelinesMode: WinProbabilityResult["scorelinesMode"]
  let scorelinesTitle: string
  let nextGoal: NextGoalForecast

  if (d.match.status === "finished") {
    scorelinesMode = "xg-fair"
    scorelinesTitle = "Tỉ số kỳ vọng công bằng (xG & xT Fair Scorelines)"
    const fairMuH = Math.max(
      0.25,
      latest.xg[0] > 0
        ? latest.xg[0] * 0.72 + latest.xt[0] * 0.22 + baseHome90 * 0.24
        : lastRateH * 0.85,
    )
    const fairMuA = Math.max(
      0.22,
      latest.xg[1] > 0
        ? latest.xg[1] * 0.72 + latest.xt[1] * 0.22 + baseAway90 * 0.24
        : lastRateA * 0.85,
    )
    const fairDc = dixonColesMatrix(fairMuH, fairMuA, -0.065, 7)
    topScorelines = extractTopScorelines(fairDc.matrix, 0, 0, 5)
    nextGoal = { home: 0, away: 0, none: 100, goalIn15Min: 0 }
  } else {
    scorelinesMode = "live-remaining"
    scorelinesTitle =
      d.match.status === "scheduled"
        ? "Top 5 Tỉ số dự báo trước trận"
        : "Top 5 Tỉ số chung cuộc dự báo"
    const liveRho = remainingGoalHazard(currentMinute, lastEffectiveEnd) > 0.2 ? -0.065 : -0.03
    const liveDc = dixonColesMatrix(lastActiveMuH, lastActiveMuA, liveRho, 7)
    topScorelines = extractTopScorelines(liveDc.matrix, latest.score[0], latest.score[1], 5)

    const pNone = Math.max(0, Math.min(1, liveDc.pZeroZero))
    const pAny = Math.max(0, 1 - pNone)
    const shareH = lastActiveMuH / Math.max(1e-6, lastActiveMuH + lastActiveMuA)
    const pNextH = pAny * shareH
    const pNextA = pAny * (1 - shareH)
    // Normalize home + none + away === 100
    const ngNorm = normalizePercentages(pNextH, pNone, pNextA)
    const haz15 = remainingGoalHazard(currentMinute, Math.min(lastEffectiveEnd, currentMinute + 15))
    const mu15 = (lastRateH + lastRateA) * haz15
    const goalIn15Min = Math.max(1, Math.min(99, Math.round((1 - Math.exp(-mu15)) * 100)))

    nextGoal = {
      home: ngNorm.home,
      away: ngNorm.away,
      none: ngNorm.draw,
      goalIn15Min,
    }
  }

  // Model Confidence & Signal Completeness Meter
  const activeSignals: string[] = []
  const missingSignals: string[] = []
  let confPoints = 24 // Poisson + Time-Hazard + Scoreline structural base

  if (seasonPrior.hasStandings) {
    activeSignals.push("BXH mùa giải")
    confPoints += seasonPrior.home.matched && seasonPrior.away.matched ? 18 : 12
  } else {
    missingSignals.push("BXH mùa giải")
  }

  const hasShotXg = d.shots.length > 0 && d.shots.every((s) => s.xg != null)
  if (hasShotXg || xgMatchTotals) {
    activeSignals.push(hasShotXg ? "xG từng cú sút" : "Tổng xG hai đội")
    confPoints += hasShotXg ? 18 : 13
  } else if (d.match.status !== "scheduled") {
    missingSignals.push("xG từng cú sút")
  }

  if (xtEvents.length > 0) {
    activeSignals.push("Chuỗi chuyền +xT")
    confPoints += 14
  } else if (d.match.status !== "scheduled") {
    missingSignals.push("Chuỗi chuyền +xT")
  }

  if (d.momentum.length > 0) {
    activeSignals.push("Attack Momentum")
    confPoints += 11
  } else if (d.match.status !== "scheduled") {
    missingSignals.push("Attack Momentum")
  }

  if (d.pressing?.home.ppda != null || d.pressing?.away.ppda != null) {
    activeSignals.push("PPDA Pressing")
    confPoints += 10
  } else if (d.match.status !== "scheduled") {
    missingSignals.push("PPDA Pressing")
  }

  if (d.home.members.length > 0 && d.away.members.length > 0) {
    activeSignals.push("Đội hình & Thay người")
    confPoints += 11
  } else {
    missingSignals.push("Đội hình & Thay người")
  }

  if (d.match.status === "scheduled" && (d.match.home.form || d.match.away.form || d.meetings.length)) {
    confPoints += 14
  }

  const confScore = Math.max(34, Math.min(97, Math.round(confPoints)))
  const confTier: ForecastConfidence["tier"] =
    confScore >= 76 ? "Cao" : confScore >= 55 ? "Khá" : "Trung bình"

  const calibrationNote =
    d.match.status === "scheduled"
      ? `Trước trận, mô hình ước tính ${baseHome90.toFixed(2)} bàn cho chủ nhà và ${baseAway90.toFixed(2)} bàn cho đội khách trong 90 phút.`
      : `Tỷ số ${latest.score[0]}-${latest.score[1]}. ` +
        (xgMatchTotals
          ? `Tổng xG do nguồn cung cấp là ${xgMatchTotals[0].toFixed(2)} và ${xgMatchTotals[1].toFixed(2)}.`
          : latest.xg[0] + latest.xg[1] > 0
            ? "Nguồn thiếu xG. Mô hình ước tính chất lượng cơ hội từ các cú sút đã ghi nhận."
            : "Chưa có dữ liệu xG.")
  // Tactical shifts digest
  const tacticalShifts: string[] = []
  if (seasonPrior.summary) tacticalShifts.push(seasonPrior.summary)
  for (const r of reds) {
    tacticalShifts.push(
      `${r.label} Lợi thế hơn người: Thẻ đỏ của ${r.player} (${d.match[r.side].name}) điều chỉnh mạnh tốc độ tạo bàn kỳ vọng.`,
    )
  }
  const impactfulSubs = subs.filter((s) => s.impact !== "fresh-legs")
  for (const sb of impactfulSubs.slice(-3)) {
    tacticalShifts.push(sb.summary)
  }
  if (
    d.match.status === "live" &&
    currentMinute >= 55 &&
    Math.abs(latest.score[0] - latest.score[1]) === 1
  ) {
    const trailing =
      latest.score[0] < latest.score[1] ? d.match.home.name : d.match.away.name
    tacticalShifts.push(
      `Hiệu ứng thế trận sau phút 55′: ${trailing} đang bị dẫn 1 bàn nên đẩy cao đội hình tấn công (+nhịp dứt điểm & khoảng trống phản công).`,
    )
  }

  // Biggest win-probability swing minute
  let maxDelta = 0
  let swingPoint: WinProbPoint | undefined
  let prevPoint: WinProbPoint | undefined
  for (let i = 1; i < series.length; i++) {
    const delta = Math.abs(series[i].home - series[i - 1].home) + Math.abs(series[i].away - series[i - 1].away)
    if (delta > maxDelta) {
      maxDelta = delta
      swingPoint = series[i]
      prevPoint = series[i - 1]
    }
  }

  let swingSummary: string
  if (d.match.status === "scheduled") {
    swingSummary = `Dự báo v2 trước giờ bóng lăn: ${d.match.home.name} ${kickoff.home}% · Hòa ${kickoff.draw}% · ${d.match.away.name} ${kickoff.away}% (λ = ${baseHome90.toFixed(2)} vs ${baseAway90.toFixed(2)}).`
  } else if (swingPoint && prevPoint && maxDelta >= 10) {
    const favored =
      swingPoint.home - prevPoint.home > swingPoint.away - prevPoint.away
        ? d.match.home.name
        : d.match.away.name
    const reason = swingPoint.events[0] ? ` (${swingPoint.events[0]})` : ""
    swingSummary = `Bước ngoặt lớn nhất xuất hiện ở phút ${swingPoint.label}${reason}, đẩy cán cân xác suất nghiêng mạnh về ${favored} (${swingPoint.home}% - ${swingPoint.draw}% - ${swingPoint.away}%).`
  } else {
    swingSummary = `Biến thiên từ đầu trận: ${d.match.home.name} ${kickoff.home}% → ${latest.home}% · Hòa ${kickoff.draw}% → ${latest.draw}% · ${d.match.away.name} ${kickoff.away}% → ${latest.away}%.`
  }

  return {
    modelVersion: "v2",
    currentMinute,
    horizonMinute,
    status: d.match.status,
    kickoff,
    latest,
    series,
    markers,
    swingSummary,
    seasonPrior,
    topScorelines,
    scorelinesMode,
    scorelinesTitle,
    nextGoal,
    confidence: {
      score: confScore,
      tier: confTier,
      activeSignals,
      missingSignals,
      calibrationNote,
    },
    tacticalShifts,
    substitutions: subs,
    methodology: {
      title: "Phương pháp ước tính",
      versionBadge: "Engine v2 · Đa tín hiệu",
      summary: d.forecast
        ? "Mô hình học từ kết quả từng giải trước ngày thi đấu. Hồi quy Poisson ước lượng số bàn cho hai đội, sau đó ma trận Dixon-Coles chuyển thành xác suất thắng, hòa và thua sau 90 phút kể cả bù giờ."
        : "Mô hình dự báo trực tiếp v2 kết hợp phân phối Poisson – Dixon-Coles trên đường cong mật độ bàn thắng phi đồng nhất theo thời gian (Non-uniform Time-Hazard), hiệu chỉnh đồng thời sức mạnh Công/Thủ mùa giải (BXH Bayes), xG phân tầng cơ hội lớn, chuỗi chuyền +ΔxT, PPDA, thẻ đỏ và tác động thay người chiến thuật (Thắng + Hòa + Thua = 100%).",
      factors: [
        {
          label: d.forecast ? "Elo, phong độ và sân nhà" : "Sức mạnh mùa giải & Đội hình",
          detail: d.forecast
            ? "Dùng tối đa hai năm kết quả để tính Elo, sức tấn công, phòng ngự, số ngày nghỉ và phong độ sân nhà, sân khách. Trận gần đây có trọng số cao hơn."
            : "Chuẩn hóa Empirical-Bayes hiệu suất Công/Thủ, điểm/trận từ BXH giải đấu kết hợp phong độ, H2H và chất lượng đội hình xuất phát.",
        },
        {
          label: "Đa tín hiệu xG, +ΔxT & PPDA",
          detail:
            "Phân tách cơ hội lớn (Big Chances ≥ 0.30 xG) khỏi sút xa xG thấp, cộng hưởng độ nguy hiểm chuyền bóng (+ΔxT 12×8), phạt góc và cường độ PPDA.",
        },
        {
          label: "Time-Hazard & Tâm lý tỷ số",
          detail:
            "Tích phân mật độ bàn thắng tăng cao cuối mỗi hiệp (40–45+′: 1.22x, 80–90+′: 1.30x) và bất đối xứng thế trận khi cách biệt 1 bàn sau phút 55′.",
        },
        {
          label: "Quân số & Thay người chiến thuật",
          detail:
            "Cập nhật tức thời hệ số thẻ đỏ và phân loại thay người (Tăng hỏa lực FW↔DF hay Gia cố phòng ngự) trực tiếp vào ma trận tỉ số dự báo.",
        },
      ],
    },
  }
}

export function detectPressureProfile(d: Detail): {
  underPressureSide: Side
  dominantSide: Side
  pressureGap: number
  recentOnly: boolean
  reasons: string[]
} {
  const poss = getPossession(d)
  const shots = getTotalShots(d)
  const xg = getXgTotals(d)
  const reds = collectRedCards(d)
  const xtEvents = collectPositiveXtEvents(d)
  const xtH = xtEvents.filter((e) => e.side === "home").reduce((a, b) => a + b.dxt, 0)
  const xtA = xtEvents.filter((e) => e.side === "away").reduce((a, b) => a + b.dxt, 0)

  let homeControl = 0
  let recentControl = 0

  if (poss) homeControl += (poss[0] - 50) * 0.45
  if (shots.fromFeed && shots.home + shots.away > 0) {
    homeControl += ((shots.home - shots.away) / (shots.home + shots.away)) * 22
  }
  if (xg && xg[0] + xg[1] > 0) {
    homeControl += ((xg[0] - xg[1]) / (xg[0] + xg[1])) * 25
  }
  if (xtH + xtA > 0.05) {
    homeControl += ((xtH - xtA) / (xtH + xtA)) * 14
  }
  if (d.pressing?.home.ppda != null && d.pressing?.away.ppda != null) {
    homeControl += (d.pressing.away.ppda - d.pressing.home.ppda) * 1.4
  }
  const homeReds = reds.filter((r) => r.side === "home").length
  const awayReds = reds.filter((r) => r.side === "away").length
  homeControl += (awayReds - homeReds) * 16

  if (d.momentum.length) {
    const maxAbs = momentumScale(d.momentum)
    const overallMom = d.momentum.reduce((a, b) => a + b, 0) / (d.momentum.length * maxAbs)
    const recentSlice = d.momentum.slice(-12)
    const recentMom = recentSlice.reduce((a, b) => a + b, 0) / (recentSlice.length * maxAbs)
    homeControl += overallMom * 22
    recentControl = recentMom * 35
  }

  const effectiveScore =
    d.match.status === "live" && d.momentum.length >= 6 ? homeControl * 0.55 + recentControl : homeControl
  const dominantSide: Side = effectiveScore >= 0 ? "home" : "away"
  const underPressureSide: Side = dominantSide === "home" ? "away" : "home"
  const recentOnly = Math.sign(recentControl) !== 0 && Math.sign(recentControl) !== Math.sign(homeControl)

  const reasons: string[] = []
  const domName = d.match[dominantSide].name
  const pressName = d.match[underPressureSide].name

  if (poss) {
    const pPress = underPressureSide === "home" ? poss[0] : poss[1]
    const pDom = dominantSide === "home" ? poss[0] : poss[1]
    if (pPress <= 48) {
      reasons.push(`${pressName} chỉ cầm bóng ${pPress}% (so với ${pDom}% của ${domName})`)
    }
  }
  if (shots.fromFeed && shots.home + shots.away > 0) {
    const sPress = underPressureSide === "home" ? shots.home : shots.away
    const sDom = dominantSide === "home" ? shots.home : shots.away
    if (sDom > sPress) {
      reasons.push(`chịu tới ${sDom} cú dứt điểm từ ${domName} trong khi chỉ đáp trả được ${sPress} lần`)
    }
  }
  if (xg) {
    const xPress = underPressureSide === "home" ? xg[0] : xg[1]
    const xDom = dominantSide === "home" ? xg[0] : xg[1]
    if (xDom > xPress) {
      reasons.push(`chất lượng cơ hội xG lép vế (${xPress.toFixed(2)} so với ${xDom.toFixed(2)} xG)`)
    }
  }
  if (xtH + xtA > 0.1) {
    const tPress = underPressureSide === "home" ? xtH : xtA
    const tDom = dominantSide === "home" ? xtH : xtA
    if (tDom > tPress * 1.25) {
      reasons.push(`độ nguy hiểm luân chuyển bóng +xT thua thiệt (${tPress.toFixed(2)} so với +${tDom.toFixed(2)} xT)`)
    }
  }
  const domPressing: Pressing | undefined = d.pressing?.[dominantSide]
  if (domPressing?.ppda != null && domPressing.ppda <= 11.5) {
    reasons.push(
      `${domName} duy trì khối pressing tầm cao gắt gao với PPDA ${domPressing.ppda.toFixed(1)}${
        domPressing.finalThirdWins != null ? ` và ${domPressing.finalThirdWins} lần đoạt bóng ở 1/3 sân cuối` : ""
      }`,
    )
  }
  const pressReds = underPressureSide === "home" ? homeReds : awayReds
  if (pressReds > 0) {
    reasons.push(`${pressName} phải chơi thiếu người do nhận ${pressReds} thẻ đỏ`)
  }
  if (!reasons.length) {
    reasons.push("Chưa đủ số liệu để xác định đội nào tạo sức ép lớn hơn")
  }

  return {
    underPressureSide,
    dominantSide,
    pressureGap: Math.abs(effectiveScore),
    recentOnly,
    reasons,
  }
}

export function computeMomentumWindows(d: Detail): MomentumWindow[] {
  if (!d.momentum.length) return []
  const maxAbs = momentumScale(d.momentum)
  const hasTimes = d.momentumTimes?.length === d.momentum.length
  const maxMin = hasTimes
    ? parseEventMinute(d.momentumTimes!.at(-1)).timelineMinute
    : d.momentum.length
  const lastLabel =
    hasTimes && d.momentumTimes!.at(-1)
      ? `76′–${d.momentumTimes!.at(-1)}`
      : maxMin > 90
        ? `76′–${maxMin}′`
        : "76′–90′"
  const buckets: [number, number, string][] = [
    [1, 15, "1′–15′"],
    [16, 30, "16′–30′"],
    [31, 45, "31′–45′"],
    [46, 60, "46′–60′"],
    [61, 75, "61′–75′"],
    [76, Math.max(90, maxMin), lastLabel],
  ]
  const windows: MomentumWindow[] = []
  for (const [startMin, endMin, range] of buckets) {
    if (startMin > maxMin) break
    const slice = hasTimes
      ? d.momentum.filter((_, idx) => {
          const parsed = parseEventMinute(d.momentumTimes![idx])
          const bucketMin = parsed.base === 45 && parsed.added > 0 ? 45 : parsed.timelineMinute
          return bucketMin >= startMin && bucketMin <= endMin
        })
      : d.momentum.slice(startMin - 1, Math.min(d.momentum.length, endMin))
    if (!slice.length) continue
    const avg = slice.reduce((a, b) => a + b, 0) / slice.length
    const normAvg = avg / maxAbs
    const dominant: Side | "balanced" =
      normAvg > 0.12 ? "home" : normAvg < -0.12 ? "away" : "balanced"
    const intensity = Math.min(100, Math.round(Math.abs(normAvg) * 100))
    const summary =
      dominant === "balanced"
        ? `Sức ép hai đội khá cân bằng (${range}).`
        : `${d.match[dominant].name} tạo sức ép lớn hơn (${range}).`
    windows.push({
      range,
      start: startMin,
      end: Math.min(maxMin, endMin),
      dominant,
      intensity,
      summary,
    })
  }
  return windows
}

export function rankStandoutPerformers(d: Detail, limit = 4): StandoutPerformer[] {
  const goals = collectUnifiedGoals(d)
  const candidates: StandoutPerformer[] = []

  for (const side of sides) {
    const teamName = d.match[side].name
    for (const m of d[side].members) {
      const playerGoals =
        m.stats.totalGoals ??
        m.stats.goals ??
        goals.filter((g) => g.side === side && (g.playerId === m.id || norm(g.player) === norm(m.name))).length
      const assists = m.stats.goalAssists ?? m.stats.goalAssist ?? 0
      const shots =
        m.stats.totalShots ??
        d.shots.filter((s) => s.side === side && (s.playerId === m.id || norm(s.player) === norm(m.name))).length
      const onTarget = m.stats.shotsOnTarget ?? m.stats.onTargetScoringAttempt ?? 0
      const xg = m.stats.xg ?? m.stats.expectedGoals ?? 0
      const touches = m.stats.touches ?? m.points.length
      const ftw = m.stats.finalThirdWins ?? 0
      const pressures = m.stats.pressures ?? 0
      const saves = m.stats.saves ?? 0
      const passes = m.stats.accuratePass ?? m.stats.totalPass ?? 0

      const hasImpact =
        m.rating != null ||
        playerGoals > 0 ||
        assists > 0 ||
        shots > 0 ||
        touches > 0 ||
        saves > 0 ||
        passes > 0
      if (!hasImpact && d.match.status === "scheduled") continue

      const score =
        (m.rating != null ? m.rating * 10 : 62) +
        playerGoals * 18 +
        assists * 13 +
        xg * 14 +
        shots * 2.4 +
        onTarget * 2.2 +
        ftw * 4.5 +
        pressures * 0.4 +
        saves * 3.5 +
        Math.min(8, touches * 0.08)

      const highlights: string[] = []
      if (m.rating != null) highlights.push(`${m.rating.toFixed(1)} điểm`)
      if (playerGoals > 0) highlights.push(`${playerGoals} bàn thắng`)
      if (assists > 0) highlights.push(`${assists} kiến tạo`)
      if (xg > 0) highlights.push(`${xg.toFixed(2)} xG`)
      else if (shots > 0) highlights.push(`${shots} dứt điểm`)
      if (ftw > 0) highlights.push(`${ftw} thu hồi bóng 1/3 cuối`)
      if (saves >= 2) highlights.push(`${saves} cứu thua`)
      if (touches >= 35 && highlights.length < 4) highlights.push(`${touches} chạm bóng`)

      if (!highlights.length && !m.starter) continue

      const roleTag =
        playerGoals > 0
          ? "Mũi nhọn định đoạt"
          : assists > 0
            ? "Nhạc trưởng kiến thiết"
            : saves >= 3
              ? "Chốt chặn khung gỗ"
              : ftw >= 2 || pressures >= 12
                ? "Động cơ pressing"
                : touches >= 50 || passes >= 40
                  ? "Trạm luân chuyển bóng"
                  : m.position
                    ? `Vị trí ${m.position}`
                    : "Nhân tố chủ chốt"

      const summary = highlights.length
        ? `${m.name} (${teamName}) đóng dấu ấn với ${highlights.slice(0, 3).join(", ")}.`
        : `${m.name} (${teamName}) góp mặt trong đội hình xuất phát${m.position ? ` ở vị trí ${m.position}` : ""}.`

      candidates.push({
        id: m.id,
        name: m.name,
        side,
        teamName,
        logo: m.logo,
        number: m.number,
        position: m.position,
        rating: m.rating,
        score,
        roleTag,
        summary,
        highlights,
      })
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, limit)
}

export function generateMatchAnalysis(d: Detail, standings?: Table): MatchAnalysisReport {
  const home = d.match.home.name
  const away = d.match.away.name
  const hScore = d.match.h ?? 0
  const aScore = d.match.a ?? 0
  const poss = getPossession(d)
  const shots = getTotalShots(d)
  const sot = getShotsOnTarget(d)
  const xg = getXgTotals(d)
  const corners = findStat(d, /corner/i)
  const passes = findStat(d, /^(total\s+)?passes$/i)
  const windows = computeMomentumWindows(d)
  const standouts = rankStandoutPerformers(d, 4)
  const goals = collectUnifiedGoals(d)
  const pressure = detectPressureProfile(d)
  const wp = computeWinProbability(d, standings)
  const xtEvents = collectPositiveXtEvents(d)
  const homeXt = Number(xtEvents.filter((e) => e.side === "home").reduce((a, b) => a + b.dxt, 0).toFixed(2))
  const awayXt = Number(xtEvents.filter((e) => e.side === "away").reduce((a, b) => a + b.dxt, 0).toFixed(2))

  const isSparse =
    d.match.status === "scheduled" ||
    (!d.stats.length && !d.shots.length && !d.momentum.length && !d.incidents.length)

  const statusBadge =
    d.match.status === "live"
      ? `Phân tích trực tiếp · ${d.match.clock || "Đang diễn ra"}`
      : d.match.status === "finished"
        ? `Tổng kết chiến thuật · ${d.match.clock || "FT"}`
        : "Nhận định trước trận"

  const keyMetrics: TacticalMetric[] = []
  if (poss) {
    keyMetrics.push({
      label: "Kiểm soát bóng",
      home: `${poss[0]}%`,
      away: `${poss[1]}%`,
      edge: poss[0] > poss[1] + 4 ? "home" : poss[1] > poss[0] + 4 ? "away" : "balanced",
    })
  }
  if (xg) {
    keyMetrics.push({
      label: "Bàn thắng kỳ vọng (xG)",
      home: xg[0].toFixed(2),
      away: xg[1].toFixed(2),
      edge: xg[0] > xg[1] + 0.2 ? "home" : xg[1] > xg[0] + 0.2 ? "away" : "balanced",
    })
  }
  if (shots.fromFeed) {
    keyMetrics.push({
      label: sot ? "Dứt điểm (Trúng đích)" : "Tổng cú sút",
      home: sot ? `${shots.home} (${sot[0]})` : String(shots.home),
      away: sot ? `${shots.away} (${sot[1]})` : String(shots.away),
      edge: shots.home > shots.away ? "home" : shots.away > shots.home ? "away" : "balanced",
    })
  }
  if (homeXt + awayXt > 0.05) {
    keyMetrics.push({
      label: "Độ nguy hiểm chuyền (+xT)",
      home: `+${homeXt.toFixed(2)}`,
      away: `+${awayXt.toFixed(2)}`,
      edge: homeXt > awayXt + 0.08 ? "home" : awayXt > homeXt + 0.08 ? "away" : "balanced",
    })
  } else if (d.pressing?.home.ppda != null || d.pressing?.away.ppda != null) {
    const hP = d.pressing?.home.ppda
    const aP = d.pressing?.away.ppda
    keyMetrics.push({
      label: "Cường độ PPDA (thấp = rát)",
      home: hP != null ? hP.toFixed(1) : "—",
      away: aP != null ? aP.toFixed(1) : "—",
      edge:
        hP != null && aP != null
          ? hP < aP - 0.8
            ? "home"
            : aP < hP - 0.8
              ? "away"
              : "balanced"
          : "balanced",
    })
  } else if (corners) {
    keyMetrics.push({
      label: "Phạt góc",
      home: String(corners.home),
      away: String(corners.away),
      edge: corners.home > corners.away ? "home" : corners.away > corners.home ? "away" : "balanced",
    })
  }

  let headline: string
  let subheadline: string
  let verdict: string
  let dataNote: string | undefined

  if (d.match.status === "scheduled") {
    const hForm = wp.seasonPrior.home.form ? ` (phong độ ${wp.seasonPrior.home.form})` : ""
    const aForm = wp.seasonPrior.away.form ? ` (phong độ ${wp.seasonPrior.away.form})` : ""
    const formNote =
      d.home.formation || d.away.formation
        ? `Sơ đồ dự kiến ghi nhận ${home} (${d.home.formation ?? "chờ công bố"}) đối đầu ${away} (${d.away.formation ?? "chờ công bố"}).`
        : "Đội hình xuất phát chính thức và thông số trực tiếp sẽ cập nhật ngay khi bóng lăn."
    headline = `Tâm điểm trước giờ bóng lăn: ${home} tiếp đón ${away}`
    subheadline = `${d.match.league.name}${d.match.venue ? " · " + d.match.venue : ""}`
    verdict = `${home}${hForm} chạm trán ${away}${aForm}. ${wp.seasonPrior.summary ? wp.seasonPrior.summary + " " : ""}${formNote} ${
      d.meetings.length
        ? `Lịch sử đối đầu ghi nhận ${d.meetings.length} lần chạm trán gần đây để hiệu chỉnh mô hình xác suất trước trận (${wp.kickoff.home}% - ${wp.kickoff.draw}% - ${wp.kickoff.away}%).`
        : `Mô hình v2 ước tính xác suất trước trận ${home} ${wp.kickoff.home}% · Hòa ${wp.kickoff.draw}% · ${away} ${wp.kickoff.away}%.`
    }`
    dataNote =
      "Trận đấu chưa bắt đầu — AI chỉ sử dụng dữ liệu lịch thi đấu, BXH mùa giải, sơ đồ/nhân sự đã công bố, phong độ và lịch sử đối đầu (không suy diễn thống kê trong trận)."
  } else if (isSparse) {
    const leader = hScore > aScore ? home : aScore > hScore ? away : undefined
    headline = leader
      ? `${leader} tạo khác biệt trên bảng tỷ số (${hScore}-${aScore})`
      : `${home} và ${away} cầm chân nhau ${hScore}-${aScore}`
    subheadline = `${d.match.league.name} · Nguồn dữ liệu rút gọn (${d.match.source})`
    verdict = `Bảng tỷ số ghi nhận ${home} ${hScore}-${aScore} ${away}. ${wp.seasonPrior.summary ? wp.seasonPrior.summary + " " : ""}Nhà cung cấp hiện chỉ gửi luồng tỷ số cơ bản và chưa công bố đầy đủ thống kê chuyên sâu (xG, bản đồ cú sút, momentum) cho trận đấu này.`
    dataNote =
      "Nguồn dữ liệu trận này có độ phủ giới hạn — báo cáo phản ánh trung thực các sự kiện đã ghi nhận mà không tự tạo số liệu giả định."
  } else {
    const scoreDiff = hScore - aScore
    const xgDiff = xg ? xg[0] - xg[1] : 0
    if (scoreDiff !== 0) {
      const winnerSide: Side = scoreDiff > 0 ? "home" : "away"
      const winner = d.match[winnerSide].name
      const loser = d.match[winnerSide === "home" ? "away" : "home"].name
      const winPoss = poss ? (winnerSide === "home" ? poss[0] : poss[1]) : 50
      const winXg = xg ? (winnerSide === "home" ? xg[0] : xg[1]) : undefined
      const loseXg = xg ? (winnerSide === "home" ? xg[1] : xg[0]) : undefined

      if (winPoss <= 43) {
        headline = `${winner} thực dụng sắc lẹm, trừng phạt ${loser} dù nhường quyền kiểm soát`
      } else if (winXg != null && loseXg != null && winXg < loseXg - 0.35) {
        headline = `Bản lĩnh dứt điểm giúp ${winner} vượt lên dù ${loser} tạo xG cao hơn`
      } else if (Math.abs(scoreDiff) >= 2) {
        headline = `${winner} áp đặt thế trận toàn diện, khuất phục ${loser} ${hScore}-${aScore}`
      } else {
        headline = `${winner} nắm lợi thế chiến thuật trong màn so tài căng thẳng (${hScore}-${aScore})`
      }
    } else {
      if (xg && Math.abs(xgDiff) >= 0.65) {
        const wasteful = xgDiff > 0 ? home : away
        headline = `${wasteful} áp đảo cơ hội xG nhưng bảng tỷ số vẫn ghìm ở mốc hòa ${hScore}-${aScore}`
      } else if (hScore === 0) {
        headline = `Thế trận khóa chặt không gian: ${home} và ${away} chưa thể phá vỡ thế bế tắc`
      } else {
        headline = `Màn rượt đuổi ăn miếng trả miếng giữ ${home} và ${away} ở thế cân bằng ${hScore}-${aScore}`
      }
    }

    subheadline = `${d.match.league.name} · ${
      d.home.formation && d.away.formation
        ? `Đối đầu sơ đồ ${d.home.formation} vs ${d.away.formation}`
        : `Nguồn dữ liệu ${d.match.source}`
    }`

    const domName = d.match[pressure.dominantSide].name
    const tacticalSubNote = wp.substitutions.find((s) => s.impact !== "fresh-legs")?.summary
    const reasons = pressure.reasons.slice(0, 2).join(" và ")
    verdict = [
      reasons && `${domName} tạo sức ép lớn hơn theo các chỉ số hiện có. ${reasons}.`,
      d.match.h != null && d.match.a != null && `Tỷ số ${home} ${d.match.h}–${d.match.a} ${away}.`,
      tacticalSubNote,
    ].filter(Boolean).join(" ")
  }

  let tempoNarrative: string
  if (!windows.length) {
    tempoNarrative =
      d.match.status === "scheduled"
        ? "Biểu đồ nhịp độ và các khung 15 phút (Momentum Windows) sẽ được kích hoạt khi trận đấu diễn ra."
        : passes
          ? `Nguồn dữ liệu không cung cấp chuỗi Attack Momentum từng phút; nhịp luân chuyển bóng ghi nhận ${home} thực hiện ${passes.home} đường chuyền so với ${passes.away} của ${away}.`
          : "Chưa có chuỗi dữ liệu Attack Momentum từng phút từ nhà cung cấp cho trận đấu này."
  } else {
    const peak = [...windows].sort((a, b) => b.intensity - a.intensity)[0]
    const homeWins = windows.filter((w) => w.dominant === "home").length
    const awayWins = windows.filter((w) => w.dominant === "away").length
    tempoNarrative = peak.dominant === "balanced"
      ? "Chưa có khoảng 15 phút nào ghi nhận chênh lệch sức ép rõ rệt giữa hai đội."
      : `Trong ${windows.length} khoảng thời gian, ${home} tạo sức ép lớn hơn ở ${homeWins} khoảng, ${away} ở ${awayWins} khoảng. Chênh lệch lớn nhất nghiêng về ${d.match[peak.dominant].name} ở phút ${peak.range}.`
  }

  const hPress = d.pressing?.home
  const aPress = d.pressing?.away
  const hasRawPressing = !!(
    hPress?.ppda != null ||
    aPress?.ppda != null ||
    hPress?.finalThirdWins != null ||
    aPress?.finalThirdWins != null ||
    hPress?.pressures != null
  )

  let pressingNarrative: string
  if (hasRawPressing) {
    const parts: string[] = []
    if (hPress?.ppda != null && aPress?.ppda != null) {
      const tighter = hPress.ppda <= aPress.ppda ? home : away
      const tighterVal = Math.min(hPress.ppda, aPress.ppda)
      const looserVal = Math.max(hPress.ppda, aPress.ppda)
      const style =
        tighterVal < 9
          ? "pressing tầm cao nghẹt thở (gegenpressing)"
          : tighterVal < 12.5
            ? "pressing chủ động có chọn lọc ở khu trung tuyến"
            : "khối phòng ngự lùi sâu chờ bẫy chuyển đổi"
      parts.push(
        `${tighter} vận hành ${style} với chỉ số PPDA đạt ${tighterVal.toFixed(1)} (so với ${looserVal.toFixed(1)} của đối thủ — PPDA càng thấp chứng tỏ tần suất can thiệp cắt luồng chuyền đối phương càng rát).`,
      )
    }
    if (hPress?.finalThirdWins != null || aPress?.finalThirdWins != null) {
      parts.push(
        `Số pha đoạt lại bóng ngay ở 1/3 sân đối phương đạt ${hPress?.finalThirdWins ?? 0} lần cho ${home} và ${aPress?.finalThirdWins ?? 0} lần cho ${away}, tạo tiền đề cho các pha chuyển đổi ngắn trực diện khung thành.`,
      )
    }
    if (hPress?.pressures != null && aPress?.pressures != null) {
      parts.push(
        `Tổng sự kiện gây áp lực ghi nhận ${hPress.pressures} lần (${hPress.counterpressures ?? 0} chống phản công) từ ${home} đối trọng với ${aPress.pressures} lần (${aPress.counterpressures ?? 0} chống phản công) từ ${away}.`,
      )
    }
    pressingNarrative = parts.join(" ")
  } else {
    const tackles = findStat(d, /tackle/i)
    const interceptions = findStat(d, /interception/i)
    const fouls = findStat(d, /foul/i)
    if (tackles || interceptions || fouls) {
      const bits: string[] = [
        "Chỉ số PPDA chuyên biệt không được công bố ở nguồn trận này; đánh giá qua thông số phòng ngự thực chiến:",
      ]
      if (tackles) bits.push(`Tắc bóng ${tackles.home} - ${tackles.away}`)
      if (interceptions) bits.push(`Cắt bóng ${interceptions.home} - ${interceptions.away}`)
      if (fouls) bits.push(`Phạm lỗi chiến thuật ${fouls.home} - ${fouls.away}`)
      pressingNarrative = bits.join(" · ") + "."
    } else {
      pressingNarrative =
        d.match.status === "scheduled"
          ? "Thông số PPDA và thu hồi bóng 1/3 sân cuối sẽ được tổng hợp từ dữ liệu sự kiện sau khi bóng lăn."
          : "Nguồn dữ liệu hiện tại chưa công bố thông số PPDA và sự kiện pressing cho trận đấu này."
    }
  }

  const homeBigChances = d.shots.filter((s) => s.side === "home" && shotQualityThreat(s).isBig).length
  const awayBigChances = d.shots.filter((s) => s.side === "away" && shotQualityThreat(s).isBig).length
  const homeBoxShots = d.shots.filter((s) => s.side === "home" && s.x >= 83).length
  const awayBoxShots = d.shots.filter((s) => s.side === "away" && s.x >= 83).length

  let xgNarrative: string
  const xtClause =
    homeXt + awayXt > 0.05
      ? ` Độ nguy hiểm tịnh tiến bóng (+ΔxT) đạt +${homeXt.toFixed(2)} cho ${home} và +${awayXt.toFixed(2)} cho ${away}.`
      : ""

  if (xg) {
    const hAvg = shots.home > 0 ? (xg[0] / shots.home).toFixed(2) : "0.00"
    const aAvg = shots.away > 0 ? (xg[1] / shots.away).toFixed(2) : "0.00"
    const hDelta = hScore - xg[0]
    const aDelta = aScore - xg[1]
    const finishNote =
      hDelta >= 0.55
        ? `${home} dứt điểm sắc bén vượt kỳ vọng (+${hDelta.toFixed(2)} bàn so với xG)`
        : hDelta <= -0.65
          ? `${home} phung phí cơ hội rõ rệt (${hDelta.toFixed(2)} so với xG)`
          : aDelta >= 0.55
            ? `${away} tận dụng cơ hội cực kỳ lạnh lùng (+${aDelta.toFixed(2)} bàn so với xG)`
            : aDelta <= -0.65
              ? `${away} bỏ lỡ nhiều cơ hội ngon ăn (${aDelta.toFixed(2)} so với xG)`
              : "Tỷ số thực tế bám sát chất lượng cơ hội xG mà hai hàng công tạo ra"

    xgNarrative = `${home} đạt ${xg[0].toFixed(2)} xG từ ${shots.home} cú sút (${hAvg} xG/cú sút${
      d.shots.length ? `, ${homeBoxShots} pha trong vòng cấm, ${homeBigChances} cơ hội lớn` : ""
    }), trong khi ${away} tạo ${xg[1].toFixed(2)} xG qua ${shots.away} pha dứt điểm (${aAvg} xG/cú sút${
      d.shots.length ? `, ${awayBoxShots} pha trong vòng cấm, ${awayBigChances} cơ hội lớn` : ""
    }). ${finishNote}.${xtClause}`
  } else if (shots.fromFeed) {
    xgNarrative = `Trận đấu ghi nhận ${shots.home} cú sút cho ${home}${sot ? ` (${sot[0]} trúng đích)` : ""} và ${shots.away} cú sút cho ${away}${sot ? ` (${sot[1]} trúng đích)` : ""}. Chỉ số xG chi tiết từng cú sút chưa được nhà cung cấp công bố ở trận này.${xtClause}`
  } else {
    xgNarrative =
      d.match.status === "scheduled"
        ? "Chất lượng cơ hội xG, chuỗi +ΔxT và bản đồ dứt điểm sẽ được phân tích theo thời gian thực khi hai đội tung ra các pha kết thúc."
        : "Chưa có dữ liệu bản đồ dứt điểm và xG cho trận đấu này."
  }

  return {
    statusBadge,
    headline,
    subheadline,
    verdict,
    isSparse,
    dataNote,
    standingsContext: wp.seasonPrior.summary,
    tacticalShifts: wp.tacticalShifts,
    underPressureSide: d.match.status === "scheduled" ? undefined : pressure.underPressureSide,
    dominantSide: d.match.status === "scheduled" ? undefined : pressure.dominantSide,
    keyMetrics,
    tempoSection: {
      title: "Nhịp độ & Biến động thế trận",
      narrative: tempoNarrative,
      windows,
    },
    pressingSection: {
      title: "Cường độ Pressing & Thu hồi bóng",
      narrative: pressingNarrative,
      hasRawPressing,
      homePpda: hPress?.ppda,
      awayPpda: aPress?.ppda,
      homeFinalThird: hPress?.finalThirdWins,
      awayFinalThird: aPress?.finalThirdWins,
    },
    xgSection: {
      title: "Chất lượng cơ hội (xG · +xT) & Hiệu suất dứt điểm",
      narrative: xgNarrative,
      homeXg: xg?.[0],
      awayXg: xg?.[1],
      homeXt,
      awayXt,
      homeShots: shots.home,
      awayShots: shots.away,
      homeBigChances,
      awayBigChances,
    },
    standoutPlayers: standouts,
  }
}

export const buildMatchAnalysis = generateMatchAnalysis

function parseAssistFromText(text?: string): string | undefined {
  if (!text) return undefined
  const m = text.match(/\.\s+([^.]+?)\s+kiến tạo\.?$/iu)
  if (m && m[1]) return m[1].trim()
  const en = text.match(/assisted by\s+([^.,]+)/i)
  if (en && en[1]) return en[1].trim()
  return undefined
}

function inferGoalPhase(ev?: TrackerEvent, inc?: Play): string {
  if (ev?.buildup?.phase) return ev.buildup.phase
  const combined = `${ev?.title ?? ""} ${ev?.text ?? ""} ${inc?.detail ?? ""}`.toLowerCase()
  if (combined.includes("phản lưới") || combined.includes("own goal")) return "Phản lưới nhà"
  if (combined.includes("phạt đền") || combined.includes("penalty")) return "Phạt đền (11m)"
  if (combined.includes("phạt góc") || combined.includes("corner")) return "Dàn xếp phạt góc"
  if (combined.includes("đá phạt") || combined.includes("free kick")) return "Tình huống cố định"
  if (combined.includes("phản công") || combined.includes("fast break")) return "Phản công nhanh"
  return "Chưa rõ cách triển khai"
}

function xgDifficultyLabel(xg?: number): string | undefined {
  if (xg == null || !Number.isFinite(xg)) return undefined
  if (xg >= 0.6) return "Cơ hội mười mươi cận thành"
  if (xg >= 0.32) return "Cơ hội ăn bàn rõ rệt (Big Chance)"
  if (xg >= 0.14) return "Góc sút thuận lợi trung bình"
  return "Độ khó rất cao / siêu phẩm dứt điểm"
}

export function analyzeGoals(d: Detail): GoalAnalysisItem[] {
  const unified = collectUnifiedGoals(d)
  if (!unified.length) return []

  let runH = 0
  let runA = 0

  return unified.map((g, idx) => {
    if (g.side === "home") runH++
    else runA++

    const ev = g.event
    const inc = g.incident
    const buildup = ev?.buildup
    const teamName = d.match[g.side].name
    const scorePair = ev?.score ?? [runH, runA]
    const scoreLabel = `${scorePair[0]} - ${scorePair[1]}`
    const isOwnGoal =
      /phản lưới|own goal/i.test(ev?.title ?? "") ||
      /phản lưới|own goal/i.test(ev?.text ?? "") ||
      /own goal/i.test(inc?.detail ?? "")

    const scorerMember = findMember(
      d,
      isOwnGoal ? (g.side === "home" ? "away" : "home") : g.side,
      g.player,
      g.playerId,
    )
    const scorerName = scorerMember?.name ?? g.player

    const matchedShot = d.shots.find(
      (s) =>
        s.goal &&
        s.side === g.side &&
        Math.abs(s.minute - parseEventMinute(g.label).base) <= 2 &&
        norm(s.player) === norm(scorerName),
    )

    const shotOrigin: Point | undefined =
      ev?.start ?? (matchedShot ? { x: matchedShot.x, y: matchedShot.y } : undefined)
    const shotLocation = describePitchZone(shotOrigin)
    const xg = g.xg ?? matchedShot?.xg
    const xgVerdict = xgDifficultyLabel(xg)
    const phase = inferGoalPhase(ev, inc)

    const rawSteps: TrackerAction[] = buildup?.steps ?? []
    const hasFullSequence = !!buildup && !buildup.assistOnly && rawSteps.length >= 2

    const assisterRaw =
      buildup?.assist ??
      parseAssistFromText(ev?.text) ??
      (inc?.detail && !/goal|penalty|own/i.test(inc.detail) ? inc.detail : undefined)
    const assisterMember = assisterRaw ? findMember(d, g.side, assisterRaw) : undefined
    const assister =
      assisterMember?.name ?? (assisterRaw && norm(assisterRaw) !== norm(scorerName) ? assisterRaw : undefined)

    const dataDepth: GoalAnalysisItem["dataDepth"] = hasFullSequence
      ? "full-buildup"
      : assister
        ? "assist-only"
        : "scorer-only"

    const sourceLabel = buildup?.source ?? d.trackerSource ?? d.shotSource ?? d.match.source

    const dataHonestyNote =
      dataDepth === "full-buildup"
        ? `Chuỗi phối hợp ${rawSteps.length} nhịp được tái dựng trực tiếp từ dữ liệu sự kiện ${sourceLabel}.`
        : dataDepth === "assist-only"
          ? `Nguồn dữ liệu (${sourceLabel}) ghi nhận người kiến tạo và người dứt điểm; chưa công bố chuỗi tọa độ chuyền bóng trước đó.`
          : `Nguồn dữ liệu (${sourceLabel}) chỉ ghi nhận thông tin pha dứt điểm thành bàn (không có dữ liệu chuỗi chuyền bóng trước đó).`

    const steps: GoalStepDigest[] = []
    const contributorMap = new Map<string, GoalContributor>()

    const registerContributor = (
      name: string,
      role: GoalContributor["role"],
      stepSide?: Side,
      pid?: string,
    ) => {
      if (!name || norm(name) === norm(teamName)) return
      const lookupSide = stepSide ?? g.side
      const member = findMember(d, lookupSide, name, pid)
      const canonical = member?.name ?? name
      const key = norm(canonical)
      const existing = contributorMap.get(key)
      if (existing) {
        if (existing.role === "Khởi xướng" && role === "Kiến tạo") {
          existing.role = "Kiến tạo & Khởi xướng"
        } else if (role === "Ghi bàn" || role === "Phản lưới") {
          existing.role = role
        } else if (role === "Kiến tạo" && existing.role === "Luân chuyển") {
          existing.role = "Kiến tạo"
        }
        return
      }
      contributorMap.set(key, {
        name: canonical,
        playerId: member?.id ?? pid,
        logo: member?.logo,
        number: member?.number,
        position: member?.position,
        side: lookupSide,
        role,
      })
    }

    let initiator: string | undefined
    let passCount = 0

    if (hasFullSequence) {
      const preFinish = rawSteps.slice(0, -1).filter((st) => !st.side || st.side === g.side)
      for (const [sIdx, st] of rawSteps.entries()) {
        const who = st.player ?? d.match[st.side ?? g.side].name
        const zone = describePitchZone(st.start)
        steps.push({
          id: st.id || `step-${idx}-${sIdx}`,
          time: st.time,
          player: who,
          playerId: st.playerId,
          action: st.title,
          zone,
        })
        if (sIdx < rawSteps.length - 1 && (!st.side || st.side === g.side)) {
          if (/chuyền|tạt|chọc khe|đá phạt|phạt góc|ném biên/i.test(st.title)) passCount++
        }
      }
      if (preFinish.length) {
        const firstNamed = preFinish.find((st) => st.player)
        if (firstNamed?.player) {
          const initMember = findMember(d, g.side, firstNamed.player, firstNamed.playerId)
          initiator = initMember?.name ?? firstNamed.player
          registerContributor(initiator, "Khởi xướng", g.side, firstNamed.playerId)
        }
        for (const st of preFinish.slice(1)) {
          if (!st.player) continue
          if (assister && norm(st.player) === norm(assister)) continue
          registerContributor(st.player, "Luân chuyển", st.side ?? g.side, st.playerId)
        }
      }
    } else if (ev?.passes?.length) {
      passCount = ev.passes.length
    }

    if (assister) {
      registerContributor(assister, "Kiến tạo", g.side, assisterMember?.id)
      if (!steps.length) {
        steps.push({
          id: `assist-${idx}`,
          time: g.label,
          player: assister,
          playerId: assisterMember?.id,
          action: buildup?.steps[0]?.title ?? "Đường chuyền kiến tạo",
        })
      }
    }

    registerContributor(
      scorerName,
      isOwnGoal ? "Phản lưới" : "Ghi bàn",
      isOwnGoal ? (g.side === "home" ? "away" : "home") : g.side,
      scorerMember?.id ?? g.playerId,
    )

    if (!hasFullSequence) {
      steps.push({
        id: `finish-${idx}`,
        time: g.label,
        player: scorerName,
        playerId: scorerMember?.id ?? g.playerId,
        action: isOwnGoal ? "Phản lưới nhà" : ev?.title ?? "Dứt điểm thành bàn",
        zone: shotLocation,
      })
    }

    const narrativeParts: string[] = []
    const shot = shotLocation ? " từ " + shotLocation : ""
    if (isOwnGoal) {
      narrativeParts.push(scorerName + " phản lưới nhà. " + teamName + " được tính bàn thắng.")
    } else {
      if (hasFullSequence) {
        const first = rawSteps[0]
        const zone = describePitchZone(first.start)
        if (first.player && (!assister || norm(first.player) !== norm(assister) || passCount > 1)) {
          narrativeParts.push(
            "Ở nhịp đầu được ghi nhận, " +
              first.player +
              " " +
              first.title.toLowerCase() +
              (zone ? " tại " + zone : "") +
              ".",
          )
        }
        if (passCount > 1)
          narrativeParts.push(teamName + " có " + passCount + " đường chuyền trong pha bóng này.")
      }
      if (assister) {
        const last = rawSteps.at(-2)
        const cross = last?.player && norm(last.player) === norm(assister) && /tạt bóng/i.test(last.title)
        narrativeParts.push(assister + (cross ? " tạt bóng cho " : " kiến tạo cho ") + scorerName + ".")
      }
      const finish = rawSteps.at(-1)?.text ?? ev?.text ?? ""
      const how = /đánh đầu/i.test(finish)
        ? "đánh đầu"
        : /chân trái/i.test(finish)
          ? "sút chân trái"
          : /chân phải/i.test(finish)
            ? "sút chân phải"
            : "dứt điểm"
      narrativeParts.push(
        scorerName +
          " " +
          how +
          shot +
          ", đưa tỷ số thành " +
          scoreLabel +
          (xg != null ? " (" + xg.toFixed(2) + " xG)" : "") +
          ".",
      )
    }
    return {
      id: ev?.id ?? `goal-${idx + 1}-${g.label}`,
      index: idx + 1,
      time: g.label,
      minute: g.minute,
      side: g.side,
      teamName,
      scoreLabel,
      phase,
      dataDepth,
      dataHonestyNote,
      sourceLabel,
      initiator,
      assister,
      scorer: scorerName,
      scorerId: scorerMember?.id ?? g.playerId,
      passCount,
      stepCount: steps.length,
      shotLocation,
      xg,
      xgVerdict,
      narrative: narrativeParts.join(" "),
      contributors: Array.from(contributorMap.values()),
      steps,
    }
  })
}

function accuracyNote(d: Detail) {
  const league = report.test.leagues.find((r) => r.code === d.match.league.id)
  if (!d.forecast || !league) return "Trận này dùng mô hình cơ bản, chưa có kiểm định riêng."
  const { overall } = report.test
  return `Kiểm định trước trận mùa 2025/26 trên dữ liệu ESPN. Mô hình Elo + Poisson đoán đúng kết quả thắng, hòa, thua ở **${overall.model.accuracy}%** trong ${overall.n} trận của 5 giải, so với ${overall.baseline.accuracy}% của bản cũ. Tại ${d.match.league.name}, tỷ lệ đúng là **${league.model.accuracy}%** trên ${league.n} trận. Đây là kết quả trong quá khứ.`
}

export function buildQuickQuestions(d: Detail, _standings?: Table): string[] {
  const home = d.match.home.name
  const away = d.match.away.name
  if (d.match.status === "scheduled") {
    return [
      `Dự đoán tỉ số chính xác giữa ${home} và ${away}?`,
      `Xác suất thắng và sức mạnh BXH của ${home} vs ${away}?`,
      d.forecast
        ? "Mô hình dự báo chính xác bao nhiêu phần trăm?"
        : "Độ tin cậy mô hình dự báo trước trận là bao nhiêu?",
      d.forecast
        ? "So sánh xG, xGA và bóng chết theo sân nhà, sân khách?"
        : `Lịch sử đối đầu và sơ đồ của ${home} vs ${away} ra sao?`,
    ]
  }
  const pressure = detectPressureProfile(d)
  const pressuredTeam = d.match[pressure.underPressureSide].name
  const dominantTeam = d.match[pressure.dominantSide].name
  const verb = d.match.status === "live" ? "đang bị ép sân" : "bị ép sân nhiều hơn"

  return [
    `Tại sao ${pressuredTeam} ${verb}?`,
    d.match.status === "live"
      ? `Dự đoán tỉ số chung cuộc và đội ghi bàn tiếp theo?`
      : `Tỉ số công bằng theo xG & xT của trận này là bao nhiêu?`,
    `Hệ thống pressing và PPDA của ${home} vs ${away} ra sao?`,
    `Cầu thủ nào chơi nổi bật nhất bên phía ${dominantTeam}?`,
    `Xác suất thắng và độ tin cậy mô hình hiện tại là bao nhiêu?`,
    `Thẻ phạt và thay người tác động chiến thuật thế nào?`,
  ]
}

function detectNamedSide(d: Detail, question: string): Side | undefined {
  const qNorm = norm(question)
  if (!qNorm) return undefined
  for (const side of sides) {
    const team = d.match[side]
    const full = norm(team.name)
    const stripped = clubKey(team.name)
    const abbr = team.abbr ? norm(team.abbr) : ""
    if ((full.length >= 3 && qNorm.includes(full)) || (stripped.length >= 4 && qNorm.includes(stripped))) {
      return side
    }
    if (abbr.length >= 3 && new RegExp(`\\b${abbr}\\b`, "i").test(question)) {
      return side
    }
    for (const token of team.name.split(/\s+/)) {
      const tk = norm(token)
      if (tk.length >= 5 && !["united", "city", "sporting", "athletic", "real", "inter"].includes(tk)) {
        if (qNorm.includes(tk)) return side
      }
    }
  }
  return undefined
}

function detectNamedPlayer(d: Detail, question: string): { member: Member; side: Side } | undefined {
  const qNorm = norm(question)
  if (qNorm.length < 4) return undefined
  for (const side of sides) {
    for (const m of d[side].members) {
      const full = norm(m.name)
      if (full.length >= 5 && qNorm.includes(full)) return { member: m, side }
      const parts = m.name.trim().split(/\s+/)
      const last = norm(parts.at(-1) ?? "")
      if (last.length >= 5 && qNorm.includes(last)) return { member: m, side }
    }
  }
  return undefined
}

function goalMinute(question: string) {
  const time =
    question.match(/(?:phút|phut)\s*(?:thứ\s*)?(\d{1,3}(?:\s*\+\s*\d{1,2})?)/i)?.[1] ??
    question.match(/(\d{1,3}(?:\s*\+\s*\d{1,2})?)\s*['′’]/)?.[1]
  return time ? parseEventMinute(time).label : undefined
}

export function classifyChatIntent(question: string): { intent: ChatIntent; label: string } {
  const q = question.toLowerCase()
  const qn = norm(q.replaceAll("đ", "d"))

  if (/dochinhxac|chinhxacbaonhieu|doandung|kiemdinh|brier|logloss/.test(qn))
    return { intent: "confidence", label: "Kiểm định dự báo" }

  if (
    /mot[yi]so|aichuyen|aikientao|banphut|banthangphut|khoixuong|batdautuai|phaphoihop/.test(qn) ||
    /(?:bàn|pha) (đó|này)/.test(q) ||
    (goalMinute(q) && /ban|kientao/.test(qn) && !/phuttoi/.test(qn))
  ) {
    return { intent: "goals", label: "Phân tích bàn thắng" }
  }
  if (/t[iy]so|ketqua|maymay/.test(qn)) {
    if (/dudoan|dubao|xacsuat|kyvong|kivong|congbang|top5|uoctinh/.test(qn))
      return { intent: "scoreline", label: "Dự báo Ma trận Tỉ số v2" }
    if (!/ghiban|kientao/.test(qn)) return { intent: "score", label: "Tỷ số trận đấu" }
  }
  if (
    /bàn tiếp theo|bàn thắng tiếp|ghi bàn tiếp|15 phút tới|15' tới|có thêm bàn|thêm bàn thắng/i.test(q) ||
    /bantieptheo|ghibantiep|15phuttoi|cothemban/.test(qn)
  ) {
    return { intent: "next_goal", label: "Dự báo Bàn tiếp theo & 15′ tới" }
  }
  if (
    /độ tin cậy|độ chính xác|tín hiệu mô hình|hiệu chuẩn|bảng xếp hạng|bxh/i.test(q) ||
    /dotincay|dochinhxac|bangxephang|\bbxh\b/.test(qn)
  ) {
    return { intent: "confidence", label: "Độ tin cậy & Sức mạnh Mùa giải" }
  }
  if (
    /xác suất|dự đoán|tỷ lệ thắng|tỉ lệ thắng|cơ hội thắng|poisson|ai sẽ thắng|khả năng thắng/i.test(q) ||
    /xacsuat|tylethang|tilethang|cohoithang|poisson/.test(qn)
  ) {
    return { intent: "win_prob", label: "Mô hình Xác suất thắng v2" }
  }
  if (/pressing|ppda|tầm cao|thu hồi bóng|gegenpress|khối đội hình/i.test(q) || /pressing|ppda/.test(qn)) {
    return { intent: "pressing", label: "Cường độ Pressing & PPDA" }
  }
  if (
    /ép sân|lép vế|thế trận|áp đảo|cầm bóng|kiểm soát|chịu trận|bị dồn ép/i.test(q) ||
    /epsan|lepve|thetran|apdao|kiemsoat/.test(qn)
  ) {
    return { intent: "pressure", label: "Thế trận & Sức ép" }
  }
  if (
    /bàn thắng|ghi bàn|kiến tạo|mở tỷ số|gỡ hòa|dàn xếp|buildup|thủng lưới|lập công/i.test(q) ||
    /banthang|ghiban|kientao|motyso|danxep/.test(qn)
  ) {
    return { intent: "goals", label: "Phân tích Bàn thắng" }
  }
  if (
    /\bxg\b|\bxt\b|cơ hội|dứt điểm|cú sút|phung phí|bỏ lỡ|trúng đích|kỳ vọng/i.test(q) ||
    /dutdiem|cusut|phungphi|kivong/.test(qn)
  ) {
    return { intent: "xg_chances", label: "Chất lượng Cơ hội (xG & +xT)" }
  }
  if (
    /thay người|thẻ phạt|thẻ đỏ|thẻ vàng|điều chỉnh|dự bị|vào sân|truất quyền/i.test(q) ||
    /thaynguoi|thephat|thedo|thevang/.test(qn)
  ) {
    return { intent: "cards_subs", label: "Thẻ phạt & Thay người chiến thuật" }
  }
  if (
    /cầu thủ|nổi bật|xuất sắc|mvp|chấm điểm|rating|chơi hay|nhân tố/i.test(q) ||
    /cauthu|noibat|xuatsac|chamdiem/.test(qn)
  ) {
    return { intent: "players", label: "Nhân sự & Cầu thủ nổi bật" }
  }
  return { intent: "overview", label: "Tổng hợp Chiến thuật v2" }
}

export function answerMatchQuestion(
  d: Detail,
  question: string,
  history: ChatTurn[] = [],
  standings?: Table,
): AIChatResponse {
  const home = d.match.home.name
  const away = d.match.away.name
  const poss = getPossession(d)
  const shots = getTotalShots(d)
  const sot = getShotsOnTarget(d)
  const xg = getXgTotals(d)
  const winProb = computeWinProbability(d, standings)
  const goals = analyzeGoals(d)
  const namedPlayer = detectNamedPlayer(d, question)
  const namedSide = detectNamedSide(d, question)
  const classified = classifyChatIntent(question)

  if (
    d.match.status !== "scheduled" &&
    /truoctran|truocgiobonglan|truockhaicuoc/.test(norm(question)) &&
    /xacsuat|dudoan|dubao|thang|tyle|tile/.test(norm(question.toLowerCase().replaceAll("đ", "d")))
  ) {
    const p = winProb.kickoff
    return {
      answer: d.forecast
        ? `**Dựng lại trước trận** · ${home} thắng **${p.home}%** · Hòa **${p.draw}%** · ${away} thắng **${p.away}%**. Dùng ${d.forecast.count} trận tới ${d.forecast.through}.`
        : "Chưa có lịch sử trước ngày thi đấu để dựng lại dự báo đáng tin cậy cho trận này.",
      intent: "win_prob",
      intentLabel: "Dự báo trước trận",
      citations: d.forecast ? ["ESPN · Elo + Poisson"] : [],
      source: "local-tactical-engine",
    }
  }

  const score =
    d.match.status === "scheduled"
      ? home + " – " + away + " chưa khai cuộc"
      : d.match.h == null || d.match.a == null
        ? "Chưa có tỷ số được xác nhận"
        : home + " " + d.match.h + " - " + d.match.a + " " + away
  if (classified.intent === "score")
    return {
      answer: "**" + score + "**" + (d.match.clock ? " · " + d.match.clock : ""),
      intent: "score",
      intentLabel: classified.label,
      source: "local-tactical-engine",
      citations: [d.match.source],
    }
  const baseCitations: string[] = [score]
  if (poss) baseCitations.push(`Kiểm soát bóng: ${poss[0]}% - ${poss[1]}%`)
  if (shots.fromFeed) {
    baseCitations.push(
      sot
        ? `Dứt điểm: ${shots.home} (${sot[0]}) - ${shots.away} (${sot[1]})`
        : `Dứt điểm: ${shots.home} - ${shots.away}`,
    )
  }
  if (xg) baseCitations.push(`xG: ${xg[0].toFixed(2)} - ${xg[1].toFixed(2)}`)
  if (winProb.latest.xt[0] + winProb.latest.xt[1] > 0.05) {
    baseCitations.push(`+xT: +${winProb.latest.xt[0].toFixed(2)} - +${winProb.latest.xt[1].toFixed(2)}`)
  }
  if (d.pressing?.home.ppda != null && d.pressing?.away.ppda != null) {
    baseCitations.push(`PPDA: ${d.pressing.home.ppda.toFixed(1)} - ${d.pressing.away.ppda.toFixed(1)}`)
  }

  if (namedPlayer && (classified.intent === "players" || classified.intent === "overview")) {
    const { member: p, side } = namedPlayer
    const teamName = d.match[side].name
    const pGoals =
      p.stats.totalGoals ??
      p.stats.goals ??
      goals.filter((g) => g.side === side && norm(g.scorer) === norm(p.name)).length
    const pAssists =
      p.stats.goalAssists ??
      p.stats.goalAssist ??
      goals.filter((g) => g.side === side && g.assister && norm(g.assister) === norm(p.name)).length
    const pShots =
      p.stats.totalShots ??
      d.shots.filter((s) => s.side === side && (s.playerId === p.id || norm(s.player) === norm(p.name))).length
    const pXg = p.stats.xg ?? p.stats.expectedGoals
    const pTouches = p.stats.touches ?? 0

    const metrics: string[] = []
    if (p.rating != null) metrics.push(`chấm điểm ${p.rating.toFixed(1)}/10`)
    if (pGoals > 0) metrics.push(`${pGoals} bàn thắng`)
    if (pAssists > 0) metrics.push(`${pAssists} kiến tạo`)
    if (pShots > 0) metrics.push(`${pShots} cú sút${pXg != null ? ` (${pXg.toFixed(2)} xG)` : ""}`)
    if (pTouches > 0) metrics.push(`${pTouches} lần chạm bóng`)
    if (p.stats.finalThirdWins) metrics.push(`${p.stats.finalThirdWins} lần đoạt bóng ở 1/3 sân đối phương`)
    if (p.stats.saves) metrics.push(`${p.stats.saves} pha cứu thua`)

    const role = p.starter ? "đá chính" : "dự bị"
    const answer =
      `**${p.name}** (${teamName}${p.position ? " · " + p.position : ""}, ${role}). ` +
      (metrics.length ? "Đã ghi nhận " + metrics.join(", ") + "." : "Chưa có thống kê cá nhân chi tiết.")
    return {
      answer,
      intent: "players",
      intentLabel: "Phân tích Cầu thủ",
      citations: baseCitations.slice(0, 4),
      source: "local-tactical-engine",
    }
  }

  // Scoreline forecast intent works across scheduled, live, and finished matches
  if (classified.intent === "scoreline") {
    const topLines = winProb.topScorelines
      .map((s) => `• **${home} ${s.score} ${away}**: **${s.prob.toFixed(1)}%**`)
      .join("\n")
    const answer = `**${winProb.scorelinesTitle}** (Mức đầy đủ dữ liệu: **${winProb.confidence.score}/100 · ${winProb.confidence.tier}**):\n${topLines}\n${
      d.match.status !== "finished"
        ? `Xác suất kết quả chung cuộc: **${home} ${winProb.latest.home}% · Hòa ${winProb.latest.draw}% · ${away} ${winProb.latest.away}%** (Bàn tiếp theo: ${home} ${winProb.nextGoal.home}% / ${away} ${winProb.nextGoal.away}% / Không thêm bàn ${winProb.nextGoal.none}%).`
        : `Kết quả chung cuộc thực tế: **${score}**. ${winProb.confidence.calibrationNote}`
    }`
    return {
      answer,
      intent: "scoreline",
      intentLabel: classified.label,
      citations: [
        ...winProb.topScorelines.slice(0, 3).map((s) => `Tỉ số ${s.score}: ${s.prob.toFixed(1)}%`),
        `Độ đầy đủ dữ liệu: ${winProb.confidence.score}/100 (${winProb.confidence.tier})`,
      ],
      source: "local-tactical-engine",
    }
  }

  if (classified.intent === "next_goal") {
    if (d.match.status === "finished") {
      return {
        answer: `Trận đấu giữa **${home}** và **${away}** đã khép lại với tỷ số **${d.match.h ?? 0}-${d.match.a ?? 0}** nên xác suất có thêm bàn thắng là **0%** (100% giữ nguyên tỷ số). ${
          winProb.topScorelines[0]
            ? `Theo mô hình xG & +xT toàn trận, tỉ số kỳ vọng công bằng cao nhất là **${winProb.topScorelines[0].score} (${winProb.topScorelines[0].prob.toFixed(1)}%)**.`
            : ""
        }`,
        intent: "next_goal",
        intentLabel: classified.label,
        citations: [`Trạng thái: Kết thúc (${d.match.h ?? 0}-${d.match.a ?? 0})`],
        source: "local-tactical-engine",
      }
    }
    const ng = winProb.nextGoal
    return {
      answer: `Theo tích phân mật độ bàn thắng Time-Hazard v2 từ mốc **${winProb.latest.label}**:\n• **${home} ghi bàn tiếp theo**: **${ng.home}%**\n• **${away} ghi bàn tiếp theo**: **${ng.away}%**\n• **Không có thêm bàn thắng**: **${ng.none}%** *(Tổng: ${ng.home + ng.away + ng.none}%)*\n• **Xác suất xuất hiện bàn thắng trong 15 phút tới**: **${ng.goalIn15Min}%**.`,
      intent: "next_goal",
      intentLabel: classified.label,
      citations: [
        `${home} ghi bàn kế: ${ng.home}%`,
        `${away} ghi bàn kế: ${ng.away}%`,
        `Không thêm bàn: ${ng.none}%`,
        `Có bàn 15′ tới: ${ng.goalIn15Min}%`,
      ],
      source: "local-tactical-engine",
    }
  }

  if (classified.intent === "confidence") {
    const cf = winProb.confidence
    const sp = winProb.seasonPrior
    const priorLine = sp.summary
      ? `• **Tín hiệu BXH mùa giải**: ${sp.summary} (Hệ số Công/Thủ chuẩn hóa: ${home} ${sp.home.attackStrength}x/${sp.home.defenseWeakness}x · ${away} ${sp.away.attackStrength}x/${sp.away.defenseWeakness}x).`
      : `• **Tín hiệu BXH mùa giải**: Trận đấu cúp/giao hữu hoặc chưa có bảng xếp hạng; mô hình tự động chuyển sang prior phong độ, đối đầu và đội hình.`
    return {
      answer: [
        accuracyNote(d),
        `**Độ tin cậy mô hình v2 · ${cf.score}/100 (${cf.tier})**. Điểm này đo mức đầy đủ của dữ liệu.`,
        `• **${winProb.latest.label}** · ${home} thắng ${winProb.latest.home}% · Hòa ${winProb.latest.draw}% · ${away} thắng ${winProb.latest.away}%.`,
        `• **Tín hiệu đang kích hoạt (${cf.activeSignals.length})**: ${cf.activeSignals.join(", ") || "Cơ bản"}.`,
        priorLine,
        cf.calibrationNote,
      ].join("\n"),
      intent: "confidence",
      intentLabel: classified.label,
      citations: [
        `Độ tin cậy: ${cf.score}/100 (${cf.tier})`,
        `Tín hiệu: ${cf.activeSignals.length}/6 lớp`,
        `λ khởi điểm: ${sp.baseHome90.toFixed(2)} - ${sp.baseAway90.toFixed(2)}`,
      ],
      source: "local-tactical-engine",
    }
  }

  if (d.match.status === "scheduled" && classified.intent !== "win_prob") {
    const top1 = winProb.topScorelines[0]
    return {
      answer: `Trận đấu giữa **${home}** và **${away}** hiện ở trạng thái **chưa khai cuộc** (${d.match.league.name}).${
        winProb.seasonPrior.summary ? ` ${winProb.seasonPrior.summary}` : ""
      } Theo mô hình dự báo v2 của TOUCHLINE (độ tin cậy dữ liệu **${winProb.confidence.score}/100**), xác suất khởi điểm là **${home} ${winProb.kickoff.home}% · Hòa ${winProb.kickoff.draw}% · ${away} ${winProb.kickoff.away}%**${
        top1 ? `, tỉ số khả dĩ nhất là **${top1.score} (${top1.prob.toFixed(1)}%)**` : ""
      }.`,
      intent: classified.intent,
      intentLabel: classified.label,
      citations: [
        `Dự báo v2: ${winProb.kickoff.home}% - ${winProb.kickoff.draw}% - ${winProb.kickoff.away}%`,
        ...(top1 ? [`Tỉ số dự báo #1: ${top1.score} (${top1.prob.toFixed(1)}%)`] : []),
        `Độ đầy đủ dữ liệu: ${winProb.confidence.score}/100`,
      ],
      source: "local-tactical-engine",
    }
  }

  switch (classified.intent) {
    case "pressure": {
      const subject = question.trim().match(/^(?:tại sao|vì sao)\s+(.+?)\s+(?:đang\s+)?bị ép sân/i)?.[1]
      if (!namedSide && subject && !/^(đội nào|họ|hai đội|đội bóng này)$/i.test(subject)) {
        return {
          answer: `Trận này là **${home} – ${away}**. Mình chưa xác định được đội “${subject}” trong trận này.`,
          intent: "pressure",
          intentLabel: classified.label,
          citations: [score],
          source: "local-tactical-engine",
        }
      }
      const pressure = detectPressureProfile(d)
      const windows = computeMomentumWindows(d)
      const targetSide = namedSide ?? pressure.underPressureSide
      const oppSide: Side = targetSide === "home" ? "away" : "home"
      const targetTeam = d.match[targetSide].name
      const oppTeam = d.match[oppSide].name

      if (targetSide === pressure.underPressureSide) {
        const pressuredWindows = windows.filter((w) => w.dominant === oppSide)
        const windowClause = pressuredWindows.length
          ? ` Biểu đồ Attack Momentum chỉ rõ sức ép dồn dập nhất của ${oppTeam} rơi vào khung **${pressuredWindows.map((w) => w.range).join(", ")}**.`
          : ""
        const answer = `**${targetTeam}** và **${oppTeam}** · ${d.match.clock}\n• ${pressure.reasons.join(".\n• ")}.${windowClause}`
        return {
          answer,
          intent: "pressure",
          intentLabel: classified.label,
          citations: baseCitations.slice(0, 4),
          source: "local-tactical-engine",
        }
      } else {
        const dipWindows = windows.filter((w) => w.dominant === oppSide)
        const tPoss = poss ? (targetSide === "home" ? poss[0] : poss[1]) : undefined
        const tShots = targetSide === "home" ? shots.home : shots.away
        const oShots = oppSide === "home" ? shots.home : shots.away
        const answer = dipWindows.length
          ? `**${oppTeam}** tạo sức ép mạnh hơn trong các khoảng **${dipWindows.map((w) => w.range).join(", ")}**. Xét toàn trận, **${targetTeam}**${tPoss != null ? " kiểm soát bóng " + tPoss + "% và" : ""} có ${tShots} cú sút so với ${oShots} của đối thủ.`
          : `Chưa đủ bằng chứng để kết luận **${targetTeam}** bị ép sân. ${pressure.reasons.join(". ")}.`
        return {
          answer,
          intent: "pressure",
          intentLabel: classified.label,
          citations: baseCitations.slice(0, 4),
          source: "local-tactical-engine",
        }
      }
    }

    case "pressing": {
      const rep = generateMatchAnalysis(d, standings)
      return {
        answer: rep.pressingSection.narrative,
        intent: "pressing",
        intentLabel: classified.label,
        citations: [
          ...(d.pressing?.home.ppda != null && d.pressing?.away.ppda != null
            ? [
                `PPDA: ${home} ${d.pressing.home.ppda.toFixed(1)} - ${d.pressing.away.ppda.toFixed(1)} ${away}`,
              ]
            : []),
          ...(d.pressing?.home.finalThirdWins != null || d.pressing?.away.finalThirdWins != null
            ? [
                `Thu hồi bóng 1/3 cuối: ${d.pressing?.home.finalThirdWins ?? 0} - ${d.pressing?.away.finalThirdWins ?? 0}`,
              ]
            : []),
          ...baseCitations.slice(0, 2),
        ],
        source: "local-tactical-engine",
      }
    }

    case "goals": {
      const q = norm(question.toLowerCase().replaceAll("đ", "d"))
      const askStart = /khoixuong|batdau|chuyendautien/.test(q)
      const askAssist = /kientao|aichuyen/.test(q)
      const askScorer = /aighiban|ailapcong|ghibanphutnao/.test(q)
      let minute = goalMinute(question)
      let opener = /mot[yi]so|ban(thang)?dautien/.test(q)
      if (
        !minute &&
        !opener &&
        !namedSide &&
        !namedPlayer &&
        (askAssist || askStart || askScorer || /(?:bàn|pha) (?:đó|này)/i.test(question))
      ) {
        for (const turn of [...history].reverse()) {
          if (turn.role !== "user") continue
          if (classifyChatIntent(turn.content).intent !== "goals") break
          minute = goalMinute(turn.content)
          opener = /mở t[ỉỷ] số|bàn (?:thắng )?đầu tiên/i.test(turn.content)
          if (minute || opener || detectNamedSide(d, turn.content) || detectNamedPlayer(d, turn.content))
            break
        }
      }
      const selected = goals.filter((g, i) => {
        if ((minute && g.time !== minute) || (opener && i !== 0) || (namedSide && g.side !== namedSide))
          return false
        if (!namedPlayer) return true
        const player = norm(namedPlayer.member.name)
        if (/ghiban|lapcong/.test(q) && !askAssist) return norm(g.scorer) === player
        return g.contributors.some((c) => norm(c.name) === player)
      })
      const lines = selected.map((g) => {
        const who = `${g.time} · **${g.scorer}** (${g.teamName})`
        if (askStart)
          return g.dataDepth === "full-buildup" && g.initiator
            ? `${g.time} · **${g.initiator}** là người đầu tiên được ghi nhận trong pha bóng dẫn đến bàn của **${g.scorer}**.`
            : `${who}. Chưa xác định được người khởi xướng pha bóng này.`
        if (askAssist)
          return g.assister
            ? `${who} ghi bàn sau pha kiến tạo của **${g.assister}**.`
            : `${who} ghi bàn. Chưa có thông tin về người kiến tạo.`
        if (askScorer) return `${who} · ${g.scoreLabel}.`
        const chain =
          g.dataDepth === "full-buildup" && selected.length === 1
            ? "\n" + g.steps.map((s, i) => `${i + 1}. ${s.player} · ${s.action}`).join("\n")
            : ""
        return `${who}. ${g.narrative}${chain}`
      })
      const missing =
        d.match.h === 0 && d.match.a === 0
          ? "Trận đấu chưa có bàn thắng."
          : "Dữ liệu hiện có không ghi nhận bàn thắng" +
            (namedSide ? " của " + d.match[namedSide].name : "") +
            (minute ? " vào phút " + minute : "") +
            " phù hợp với câu hỏi."
      return {
        answer: lines.join("\n") || missing,
        intent: "goals",
        intentLabel: classified.label,
        citations: selected.length
          ? selected.slice(0, 3).map((g) => g.time + " · " + g.scoreLabel + " · " + g.sourceLabel)
          : baseCitations.slice(0, 1),
        source: "local-tactical-engine",
      }
    }
    case "xg_chances": {
      const rep = generateMatchAnalysis(d, standings)
      return {
        answer: rep.xgSection.narrative,
        intent: "xg_chances",
        intentLabel: classified.label,
        citations: baseCitations.slice(0, 4),
        source: "local-tactical-engine",
      }
    }

    case "players": {
      const standouts = rankStandoutPerformers(d, 4)
      const list = namedSide ? standouts.filter((p) => p.side === namedSide) : standouts
      const chosen = list.length ? list : standouts
      if (!chosen.length) {
        return {
          answer: `Nguồn dữ liệu hiện chưa công bố bảng chấm điểm và thống kê cá nhân chi tiết cho cầu thủ hai đội **${home}** và **${away}**.`,
          intent: "players",
          intentLabel: classified.label,
          citations: baseCitations.slice(0, 3),
          source: "local-tactical-engine",
        }
      }
      const bullets = chosen.map(
        (p) => `• **${p.name}** (${p.teamName} · *${p.roleTag}*): ${p.highlights.join(", ")}.`,
      )
      return {
        answer: `Các nhân tố nổi bật nhất trận theo chỉ số đóng góp thực tế:\n${bullets.join("\n")}`,
        intent: "players",
        intentLabel: classified.label,
        citations: chosen.slice(0, 3).map((p) => `${p.name}: ${p.highlights[0] ?? p.roleTag}`),
        source: "local-tactical-engine",
      }
    }

    case "cards_subs": {
      const yellows = d.incidents.filter((e) => e.kind === "yellow")
      const reds = d.incidents.filter((e) => e.kind === "red")
      const subs = winProb.substitutions
      if (!yellows.length && !reds.length && !subs.length) {
        return {
          answer: `Dòng thời gian trận đấu hiện chưa ghi nhận thẻ phạt hay lượt thay người nào từ hai đội **${home}** và **${away}**.`,
          intent: "cards_subs",
          intentLabel: classified.label,
          citations: baseCitations.slice(0, 3),
          source: "local-tactical-engine",
        }
      }
      const parts: string[] = []
      if (reds.length) {
        parts.push(
          `**Bước ngoặt thẻ đỏ (${reds.length})**: ${reds
            .map((r) => `${r.title} (${r.side ? d.match[r.side].name : ""}, ${r.time})`)
            .join(
              ", ",
            )} — làm thay đổi trực tiếp quân số trên sân và kéo tụt xác suất thắng của đội thiếu người.`,
        )
      }
      if (yellows.length) {
        const hY = yellows.filter((y) => y.side === "home").length
        const aY = yellows.filter((y) => y.side === "away").length
        parts.push(`**Thẻ vàng**: ${home} nhận ${hY} thẻ, ${away} nhận ${aY} thẻ.`)
      }
      if (subs.length) {
        const hS = subs.filter((s) => s.side === "home").length
        const aS = subs.filter((s) => s.side === "away").length
        const tacticalSubs = subs.filter((s) => s.impact !== "fresh-legs")
        if (tacticalSubs.length) {
          parts.push(
            `**Tác động chiến thuật từ thay người (${hS} - ${aS})**: ${tacticalSubs.map((s) => s.summary).join(" ")}`,
          )
        } else {
          parts.push(
            `**Điều chỉnh nhân sự (${hS} - ${aS})**: ${subs
              .slice(-3)
              .map((s) => s.summary)
              .join(" ")}`,
          )
        }
      }
      return {
        answer: parts.join("\n"),
        intent: "cards_subs",
        intentLabel: classified.label,
        citations: [`Thẻ đỏ: ${reds.length}`, `Thẻ vàng: ${yellows.length}`, `Thay người: ${subs.length}`],
        source: "local-tactical-engine",
      }
    }

    case "win_prob": {
      const cur = winProb.latest
      const top3 = winProb.topScorelines
        .slice(0, 3)
        .map((s) => `${s.score} (${s.prob.toFixed(1)}%)`)
        .join(", ")
      const nextLine =
        d.match.status !== "finished"
          ? `\n• **Bàn tiếp theo**: ${home} ${winProb.nextGoal.home}% · ${away} ${winProb.nextGoal.away}% · Không thêm bàn ${winProb.nextGoal.none}% (Có bàn 15′ tới: ${winProb.nextGoal.goalIn15Min}%).`
          : ""
      return {
        answer: `Tại mốc **${cur.label}** (tỷ số **${cur.score[0]}-${cur.score[1]}**), mô hình dự báo v2 (độ tin cậy dữ liệu **${winProb.confidence.score}/100 · ${winProb.confidence.tier}**) ước tính:\n• **Thắng (${home})**: **${cur.home}%**\n• **Hòa**: **${cur.draw}%**\n• **Thua (${away} thắng)**: **${cur.away}%** *(Tổng: ${cur.home + cur.draw + cur.away}%)*${nextLine}\n• **${winProb.scorelinesTitle}**: ${top3}.\n${winProb.swingSummary}`,
        intent: "win_prob",
        intentLabel: classified.label,
        citations: [
          `${home} thắng: ${cur.home}%`,
          `Hòa: ${cur.draw}%`,
          `${away} thắng: ${cur.away}%`,
          `Độ đầy đủ dữ liệu: ${winProb.confidence.score}/100`,
        ],
        source: "local-tactical-engine",
      }
    }

    default: {
      const rep = generateMatchAnalysis(d, standings)
      const cur = winProb.latest
      const top1 = winProb.topScorelines[0]
      return {
        answer: `**${rep.headline}**\n${rep.verdict}\n• **Chất lượng cơ hội**: ${rep.xgSection.narrative}\n• **Dự báo v2 (${cur.label}, độ tin cậy dữ liệu ${winProb.confidence.score}/100)**: ${home} ${cur.home}% · Hòa ${cur.draw}% · ${away} ${cur.away}%${
          top1 ? ` — Tỉ số tiêu biểu: **${top1.score} (${top1.prob.toFixed(1)}%)**` : ""
        }.`,
        intent: "overview",
        intentLabel: classified.label,
        citations: baseCitations.slice(0, 4),
        source: "local-tactical-engine",
      }
    }
  }
}

export function buildVoiceCommentary(
  d: Detail,
  mode: CommentaryMode,
  standings?: Table,
): VoiceCommentaryScript {
  const home = d.match.home.name
  const away = d.match.away.name
  const hScore = d.match.h ?? 0
  const aScore = d.match.a ?? 0
  const rep = generateMatchAnalysis(d, standings)
  const goals = analyzeGoals(d)
  const winProb = computeWinProbability(d, standings)
  const segments: CommentarySegment[] = []

  if (mode === "overview") {
    segments.push({
      id: "ov-intro",
      timeLabel: d.match.clock || (d.match.status === "scheduled" ? "Trước trận" : "Tổng quan"),
      title: "Mở đầu cabin bình luận",
      tone: "intro",
      text:
        d.match.status === "scheduled"
          ? `Xin chào quý vị khán giả của TOUCHLINE! Chúng ta đang hướng về cuộc đối đầu tại ${d.match.league.name} giữa đội chủ nhà ${home} và đội khách ${away}${d.match.venue ? ` trên sân ${d.match.venue}` : ""}. ${winProb.seasonPrior.summary ?? ""}`.trim()
          : `Xin chào quý vị khán giả của TOUCHLINE! Tỷ số cuộc đọ sức tại ${d.match.league.name} giữa ${home} và ${away} đang là ${hScore} - ${aScore} (${d.match.clock || "FT"}). ${rep.headline}.`,
    })

    segments.push({
      id: "ov-tactics",
      timeLabel: "Thế trận",
      title: "Cục diện kiểm soát & Pressing",
      tone: "tactical",
      text: `${rep.verdict} ${rep.pressingSection.narrative}`,
    })

    segments.push({
      id: "ov-xg",
      timeLabel: "Cơ hội xG",
      title: "Chất lượng dứt điểm & Điểm sáng nhân sự",
      tone: "tactical",
      text: `${rep.xgSection.narrative} ${
        rep.standoutPlayers.length
          ? `Cầu thủ nổi bật nhất trên sân là ${rep.standoutPlayers
              .slice(0, 2)
              .map((p) => `${p.name} của ${p.teamName}`)
              .join(" cùng ")}.`
          : ""
      }`.trim(),
    })

    const topScoreNote = winProb.topScorelines[0]
      ? ` Tỉ số có xác suất cao nhất theo mô hình là ${winProb.topScorelines[0].score} với ${winProb.topScorelines[0].prob.toFixed(1)} phần trăm.`
      : ""

    segments.push({
      id: "ov-prob",
      timeLabel: winProb.latest.label,
      title: "Dự báo xác suất v2 & Lời kết",
      tone: "closing",
      text: `Theo mô hình dự báo đa tín hiệu v2 của TOUCHLINE với độ tin cậy dữ liệu ${winProb.confidence.score} trên 100 điểm, xác suất kết quả hiện tại là ${home} thắng ${winProb.latest.home} phần trăm, Hòa ${winProb.latest.draw} phần trăm, và ${away} thắng ${winProb.latest.away} phần trăm.${topScoreNote} ${winProb.swingSummary}`,
    })
  } else {
    segments.push({
      id: "hot-kickoff",
      timeLabel: "0′",
      title: "Không khí cầu trường",
      tone: "intro",
      text: `Chào mừng quý vị đến với luồng tường thuật diễn biến nóng trận ${home} gặp ${away} tại ${d.match.league.name}! ${
        d.home.formation && d.away.formation
          ? `${home} xuất trận với sơ đồ ${d.home.formation} đối đầu khối ${d.away.formation} bên phía ${away}.`
          : "Hai đội nhập cuộc với quyết tâm rất cao ngay từ những pha tranh chấp đầu tiên."
      }`,
    })

    type HotItem = { sortKey: number; seg: CommentarySegment }
    const hotItems: HotItem[] = []

    for (const g of goals) {
      hotItems.push({
        sortKey: parseEventMinute(g.time).sortKey,
        seg: {
          id: `hot-goal-${g.index}`,
          timeLabel: g.time,
          title: `VÀOOO! ${g.teamName} (${g.scoreLabel})`,
          tone: "goal",
          text: `Vàooo! Phút ${g.time}, lưới đã rung lên cho ${g.teamName}! ${g.narrative}`,
        },
      })
    }

    for (const [idx, r] of d.incidents.filter((e) => e.kind === "red").entries()) {
      const parsed = parseEventMinute(r.time)
      const tName = r.side ? d.match[r.side].name : ""
      hotItems.push({
        sortKey: parsed.sortKey,
        seg: {
          id: `hot-red-${idx}`,
          timeLabel: parsed.label,
          title: `Bước ngoặt Thẻ đỏ · ${r.title}`,
          tone: "drama",
          text: `Biến cố lớn ở phút ${parsed.label}! Trọng tài rút thẻ đỏ truất quyền thi đấu của ${r.title} bên phía ${tName}, đẩy đội bóng vào thế thiếu người đầy nghiệt ngã!`,
        },
      })
    }

    const nearMisses = d.shots
      .filter((s) => !s.goal && ((s.xg ?? 0) >= 0.25 || /post|woodwork|bar|cột|xà/i.test(s.result)))
      .sort((a, b) => (b.xg ?? 0.2) - (a.xg ?? 0.2))
      .slice(0, 2)

    for (const [idx, s] of nearMisses.entries()) {
      const tName = d.match[s.side].name
      const zone = describePitchZone({ x: s.x, y: s.y })
      const hitPost = /post|woodwork|bar|cột|xà/i.test(s.result)
      hotItems.push({
        sortKey: s.minute + 0.005,
        seg: {
          id: `hot-miss-${idx}`,
          timeLabel: `${s.minute}′`,
          title: hitPost ? `Bóng dội khung gỗ · ${s.player}` : `Cơ hội nguy hiểm · ${s.player}`,
          tone: "drama",
          text: hitPost
            ? `Không vào! Phút ${s.minute}, ${s.player} của ${tName} tung cú dứt điểm${zone ? ` từ ${zone}` : ""} đưa bóng dội thẳng vào khung gỗ trong sự tiếc nuối tột độ!`
            : `Nguy hiểm! Phút ${s.minute}, ${s.player} (${tName}) có cơ hội rất sáng${zone ? ` ở ${zone}` : ""}${
                s.xg != null ? ` với mức ${s.xg.toFixed(2)} xG` : ""
              } nhưng bàn thắng vẫn chưa đến!`,
        },
      })
    }

    hotItems.sort((a, b) => a.sortKey - b.sortKey)
    for (const item of hotItems) segments.push(item.seg)

    if (!hotItems.length) {
      segments.push({
        id: "hot-tempo",
        timeLabel: d.match.status === "scheduled" ? "Dự báo" : "Diễn biến",
        title: "Nhịp độ tranh chấp trên sân",
        tone: "tactical",
        text:
          d.match.status === "scheduled"
            ? `Trận đấu đang chờ tiếng còi khai cuộc. Mô hình định lượng v2 đánh giá ${home} có ${winProb.kickoff.home} phần trăm cơ hội giành trọn 3 điểm.`
            : `${rep.tempoSection.narrative} Hai hàng phòng ngự đang bọc lót kín kẽ trước mọi nỗ lực khoan phá.`,
      })
    }

    segments.push({
      id: "hot-climax",
      timeLabel: d.match.clock || winProb.latest.label,
      title: d.match.status === "finished" ? "Tiếng còi mãn cuộc" : "Cập nhật trực tiếp",
      tone: "closing",
      text:
        d.match.status === "finished"
          ? `Trận đấu khép lại với tỷ số chung cuộc ${home} ${hScore}, ${away} ${aScore}. Cảm ơn quý vị đã đồng hành cùng phòng phân tích AI TOUCHLINE!`
          : `Tính đến phút ${winProb.latest.label}, tỷ số đang là ${home} ${hScore} - ${aScore} ${away}, với xác suất thắng nghiêng ${winProb.latest.home} phần trăm cho ${home}, ${winProb.latest.away} phần trăm cho ${away}, và ${winProb.nextGoal.goalIn15Min} phần trăm khả năng xuất hiện bàn thắng trong 15 phút tới!`,
    })
  }

  const fullText = segments.map((s) => s.text).join(" ")
  const wordCount = fullText.trim().split(/\s+/).length
  const estimatedSeconds = Math.max(8, Math.round(wordCount / 2.6))

  return {
    mode,
    modeLabel: mode === "overview" ? "Bình luận tổng quan" : "Tường thuật diễn biến nóng",
    estimatedSeconds,
    fullText,
    segments,
  }
}

export function serializeMatchContextForLLM(d: Detail, standings?: Table): string {
  const rep = generateMatchAnalysis(d, standings)
  const goals = analyzeGoals(d)
  const wp = computeWinProbability(d, standings)
  const lines: string[] = [
    `Trận đấu: ${d.match.home.name} vs ${d.match.away.name} (${d.match.league.name})`,
    `Trạng thái: ${d.match.status} · Đồng hồ: ${d.match.clock || "0'"} · Tỷ số: ${d.match.h ?? 0} - ${d.match.a ?? 0}`,
    `Nhận định cốt lõi: ${rep.headline} — ${rep.verdict}`,
  ]
  if (wp.seasonPrior.summary) {
    lines.push(
      `${wp.seasonPrior.summary} (λ khởi điểm: ${wp.seasonPrior.baseHome90.toFixed(2)} vs ${wp.seasonPrior.baseAway90.toFixed(2)})`,
    )
  }
  if (rep.keyMetrics.length) {
    lines.push(
      "Thông số chính: " +
        rep.keyMetrics
          .map((m) => `${m.label}: ${d.match.home.name} ${m.home} vs ${m.away} ${d.match.away.name}`)
          .join(" | "),
    )
  }
  lines.push(`Pressing: ${rep.pressingSection.narrative}`)
  lines.push(`Cơ hội (xG & +xT): ${rep.xgSection.narrative}`)
  lines.push(accuracyNote(d))
  if (d.forecast) {
    lines.push(`Dựng lại trước trận (dữ liệu đến ${d.forecast.through}) · chủ nhà ${wp.kickoff.home}% · hòa ${wp.kickoff.draw}% · khách ${wp.kickoff.away}%`)
  }
  if (goals.length) {
    lines.push(
      "Bàn thắng:\n" +
        goals
          .map((g) => {
            const steps =
              g.dataDepth === "full-buildup"
                ? g.steps.map((s) => s.player + " · " + s.action).join(" → ")
                : "Chưa có toàn bộ đường chuyền."
            return `- ${g.time} (${g.scoreLabel}, ${g.teamName}): ${g.narrative} ${steps}`
          })
          .join("\n"),
    )
  }
  if (wp.tacticalShifts.length) {
    lines.push("Biến số chiến thuật & Thay người: " + wp.tacticalShifts.join(" | "))
  }
  if (rep.standoutPlayers.length) {
    lines.push(
      "Cầu thủ nổi bật: " +
        rep.standoutPlayers.map((p) => `${p.name} (${p.teamName}: ${p.highlights.join(", ")})`).join("; "),
    )
  }
  lines.push(
    `Xác suất thắng v2 (${wp.latest.label}, Độ tin cậy ${wp.confidence.score}/100 · ${wp.confidence.tier}): ${d.match.home.name} ${wp.latest.home}% · Hòa ${wp.latest.draw}% · ${d.match.away.name} ${wp.latest.away}%`,
  )
  lines.push(
    `${wp.scorelinesTitle}: ` + wp.topScorelines.map((s) => `${s.score} (${s.prob.toFixed(1)}%)`).join(", "),
  )
  if (d.match.status !== "finished") {
    lines.push(
      `Bàn tiếp theo: ${d.match.home.name} ${wp.nextGoal.home}% · ${d.match.away.name} ${wp.nextGoal.away}% · Không thêm bàn ${wp.nextGoal.none}% · Xác suất có bàn 15′ tới: ${wp.nextGoal.goalIn15Min}%`,
    )
  }
  return lines.join("\n")
}
