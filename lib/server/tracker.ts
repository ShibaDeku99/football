import { z } from "zod"
import {
  norm,
  type Detail,
  type Side,
  type TrackerEvent,
  type TrackerAction,
  type GoalSequence,
  type PassEvent,
  type Point,
} from "../models"

export const trackingFields = {
  text: z.string().nullish(),
  fieldPositionX: z.number().nullish(),
  fieldPositionY: z.number().nullish(),
  fieldPosition2X: z.number().nullish(),
  fieldPosition2Y: z.number().nullish(),
  scoringPlay: z.boolean().nullish(),
  shootout: z.boolean().nullish(),
  ownGoal: z.boolean().nullish(),
  penaltyKick: z.boolean().nullish(),
  valid: z.boolean().nullish(),
  homeScore: z.number().nullish(),
  awayScore: z.number().nullish(),
  expectedGoals: z.number().nullish(),
}
type Action = z.infer<z.ZodObject<typeof trackingFields>> & {
  id?: string
  type: { type?: string }
  clock: { displayValue?: string | null; value: number }
  side?: Side
  playerId?: string
  player?: string
  second?: string
  assist?: string
  possessionId?: string | null
  period?: { number: number } | null
  addedClock?: { value: number } | null
  shotInfo?: { text: string } | null
}

const periods: Record<string, string> = {
  kickoff: "Trận đấu bắt đầu",
  halftime: "Kết thúc hiệp một",
  "start-2nd-half": "Hiệp hai bắt đầu",
  "end-regular-time": "Hết thời gian thi đấu chính thức",
  "start-extra-time": "Bắt đầu hiệp phụ",
  "end-extra-time": "Kết thúc hiệp phụ",
  "start-delay": "Trận đấu tạm dừng",
  "end-delay": "Trận đấu tiếp tục",
}
const routine: Record<string, string> = {
  pass: "chuyền bóng",
  cross: "tạt bóng",
  interception: "cắt bóng",
  clear: "phá bóng",
  tackle: "tắc bóng",
  "ball-touch": "chạm bóng",
  "throw-in": "ném biên",
  "goal-kick": "phát bóng",
  "free-kick": "đá phạt",
  "blocked-pass": "chặn đường chuyền",
  "take-on": "đi bóng",
}
const shots: Record<string, string> = {
  "shot-on-target": "Sút trúng đích",
  "shot-off-target": "Dứt điểm chệch khung thành",
  "shot-blocked": "Cú sút bị chặn",
  "shot-hit-woodwork": "Bóng chạm khung gỗ",
  "penalty-saved": "Phạt đền bị cản phá",
  "penalty-missed": "Đá hỏng phạt đền",
}
function point(x?: number | null, y?: number | null): Point | undefined {
  if (x != null && y != null && x >= 0 && x <= 100 && y >= 0 && y <= 100) return { x, y }
}

function elapsed(a: Action) {
  return a.clock.value + (a.addedClock?.value ?? 0)
}

// Keep the last few recorded passes visible without joining gaps between plays.
function recentPasses(actions: Action[], index: number, first = 0) {
  const current = actions[index]
  const passes: { start: Point; end: Point }[] = []
  for (let i = index - 1; i >= first && passes.length < 3; i--) {
    const a = actions[i],
      type = a.type.type ?? ""
    if (elapsed(current) - elapsed(a) > 12 || periods[type] || (a.side !== current.side && type === "pass"))
      break
    if (a.valid === false || a.side !== current.side || (type !== "pass" && type !== "cross")) continue
    const start = point(a.fieldPositionX, a.fieldPositionY),
      end = point(a.fieldPosition2X, a.fieldPosition2Y)
    if (start && end) passes.unshift({ start, end })
  }
  return passes.length ? passes : undefined
}

function describe(
  a: Action,
  team: string,
  recent: boolean,
): Pick<TrackerEvent, "kind" | "title" | "text"> | undefined {
  const t = a.type.type ?? "",
    who = a.player ?? team,
    raw = a.text?.toLowerCase() ?? ""
  const goal = a.scoringPlay || /^(goal($|---)|own-goal|penalty-scored)/.test(t)
  if (goal || shots[t]) {
    const own = a.ownGoal || t === "own-goal" || raw.startsWith("own goal")
    const penalty = a.penaltyKick || t.startsWith("penalty-") || raw.includes("converts the penalty")
    const action = own
      ? "phản lưới nhà"
      : penalty
        ? goal
          ? "thực hiện thành công quả phạt đền"
          : "dứt điểm từ chấm phạt đền"
        : raw.includes("header")
          ? "đánh đầu"
          : raw.includes("left footed")
            ? "dứt điểm bằng chân trái"
            : raw.includes("right footed")
              ? "dứt điểm bằng chân phải"
              : t.includes("volley")
                ? "bắt vô lê"
                : goal
                  ? "ghi bàn"
                  : "dứt điểm"
    const location = raw.includes("from outside the box")
      ? " từ ngoài vòng cấm"
      : raw.includes("from very close range")
        ? " ở cự ly gần"
        : raw.includes("centre of the box")
          ? " từ giữa vòng cấm"
          : raw.includes("following a fast break")
            ? " sau pha phản công"
            : ""
    const assister = a.assist ?? (raw.includes("assisted by") ? a.second : undefined)
    const assist = goal && !own && assister ? " " + assister + " kiến tạo." : ""
    return {
      kind: goal ? "goal" : penalty ? "penalty" : "shot",
      title: goal ? (own ? "Phản lưới nhà" : penalty ? "Vào! Phạt đền" : "Vào!") : shots[t],
      text: who + " " + action + location + "." + assist,
    }
  }
  if (periods[t]) return { kind: "period", title: periods[t], text: "" }
  if (t === "substitution")
    return {
      kind: "sub",
      title: "Thay người",
      text: a.player ? who + " vào sân" + (a.second ? " thay " + a.second : "") + "." : team + " thay người.",
    }
  if (/red-card|second-yellow|yellow-card/.test(t)) {
    const red = t !== "yellow-card"
    return {
      kind: red ? "red" : "yellow",
      title: red ? "Thẻ đỏ" : "Thẻ vàng",
      text:
        who +
        (t.includes("second-yellow")
          ? " nhận thẻ vàng thứ hai."
          : red
            ? " bị truất quyền thi đấu."
            : " nhận thẻ vàng."),
    }
  }
  if (t === "corner-awarded")
    return { kind: "corner", title: "Phạt góc", text: team + " được hưởng phạt góc." }
  if (t === "save") return { kind: "play", title: "Cứu thua", text: who + " cản phá cú dứt điểm." }
  if (t === "offside") return { kind: "play", title: "Việt vị", text: who + " bị bắt việt vị." }
  if (t === "foul")
    return {
      kind: "play",
      title: "Phạm lỗi",
      text: who + " phạm lỗi" + (a.second ? " với " + a.second : "") + ".",
    }
  if (t.includes("var") || raw.startsWith("var decision"))
    return {
      kind: "var",
      title: "VAR",
      text: raw.includes("no goal")
        ? "Bàn thắng không được công nhận."
        : raw.includes("goal stands")
          ? "Bàn thắng được công nhận."
          : "Trọng tài kiểm tra tình huống qua VAR.",
    }
  if (t.startsWith("penalty"))
    return {
      kind: "penalty",
      title: "Phạt đền",
      text:
        t === "penalty-conceded"
          ? who + " phạm lỗi dẫn đến phạt đền."
          : t === "penalty-awarded"
            ? team + " được hưởng phạt đền."
            : "Tình huống phạt đền.",
    }
  if (recent && routine[t])
    return {
      kind: "play",
      title: routine[t][0].toUpperCase() + routine[t].slice(1),
      text: who + " " + routine[t] + ".",
    }
}

const phases: Record<string, string> = {
  "From Corner": "Phạt góc",
  "Fast Break": "Phản công",
  "Set Piece": "Bóng cố định",
  "Throw-in Set Piece": "Ném biên",
  "Direct Free Kick": "Đá phạt trực tiếp",
}
const duels: Record<string, string> = {
  aerial: "Không chiến",
  "attempted-tackle": "Tranh chấp",
  dispossessed: "Mất bóng",
  "keeper-sweeper": "Thủ môn băng ra",
  claim: "Bắt bóng",
  punch: "Đấm bóng",
  smother: "Ôm bóng",
}
function timestamp(a: Action) {
  const seconds = Math.floor(a.clock.value)
  const stamp = (n: number) =>
    String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0")
  return a.addedClock?.value
    ? Math.floor(seconds / 60) + "+" + stamp(Math.floor(a.addedClock.value))
    : stamp(seconds)
}

function goalSequence(
  actions: Action[],
  index: number,
  goal: TrackerAction,
  d: Detail,
): GoalSequence | undefined {
  const finish = actions[index]
  if (!finish.possessionId || !finish.side) return
  // ESPN can leave defensive touches untagged and reuse a possession across set pieces.
  // Anchor the start to the same possession, keeping intervening saves and deflections.
  let first = index
  for (let i = index - 1; i >= 0; i--) {
    const a = actions[i],
      t = a.type.type ?? ""
    if (a.valid === false) continue
    if (
      a.period?.number !== finish.period?.number ||
      a.shootout ||
      a.scoringPlay ||
      periods[t] ||
      /^(out|foul|corner-awarded|offside|substitution|goal|red-card|yellow-card)$/.test(t) ||
      (a.possessionId && a.possessionId !== finish.possessionId) ||
      (a.side !== finish.side && (t === "pass" || t === "cross"))
    )
      break
    if (a.possessionId === finish.possessionId && a.side === finish.side) first = i
    if (t === "throw-in" || t === "free-kick" || t === "goal-kick") break
  }
  const steps: TrackerAction[] = []
  const seen = new Set<string>()
  for (let i = first; i < index; i++) {
    const a = actions[i],
      t = a.type.type ?? ""
    if (!a.id || seen.has(a.id) || !a.side || a.valid === false || a.shootout) continue
    const info = describe(a, d.match[a.side].name, true)
    const title = info?.title ?? duels[t]
    if (!title || info?.kind === "goal") continue
    const start = point(a.fieldPositionX, a.fieldPositionY)
    steps.push({
      id: a.id,
      time: timestamp(a),
      side: a.side,
      player: a.player,
      playerId: a.playerId,
      title,
      kind: info?.kind ?? "play",
      text: info?.text ?? a.player ?? d.match[a.side].name,
      start,
      end: start ? point(a.fieldPosition2X, a.fieldPosition2Y) : undefined,
      passes: start && a.side === finish.side ? recentPasses(actions, i, first) : undefined,
      xg: a.expectedGoals ?? undefined,
    })
    seen.add(a.id)
  }
  if (!steps.length) return
  steps.push({
    ...goal,
    time: timestamp(finish),
    passes: goal.start ? recentPasses(actions, index, first) : undefined,
  })
  return { source: "ESPN", phase: phases[finish.shotInfo?.text ?? ""], assist: finish.assist, steps }
}

const deadOrTurnover =
  /^(out|throw-in|goal-kick|free-kick|corner-awarded|kickoff|substitution|halftime|start-|end-|offside|yellow-card|red-card|second-yellow|tackle|interception|blocked-pass|clear|save|claim|punch|smother)$/

function extractPasses(actions: Action[], d: Detail): PassEvent[] {
  const passes: PassEvent[] = []
  const seen = new Set<string>()
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i],
      t = a.type.type ?? ""
    if (a.valid === false || a.shootout || !a.side || (t !== "pass" && t !== "cross")) continue
    const key = a.id ?? [i, a.clock.value, t, a.side, a.playerId].join("-")
    if (seen.has(key)) continue
    const start = point(a.fieldPositionX, a.fieldPositionY),
      end = point(a.fieldPosition2X, a.fieldPosition2Y)
    if (!start || !end) continue
    seen.add(key)

    let completed = false,
      toId: string | undefined,
      to: string | undefined

    if (a.second && a.second !== a.player) {
      completed = true
      to = a.second
      toId = d[a.side].members.find((m) => norm(m.name) === norm(a.second!))?.id
    } else {
      let j = i + 1
      while (j < actions.length && (actions[j].valid === false || actions[j].shootout)) j++
      if (
        j < actions.length &&
        actions[j].side !== a.side &&
        actions[j].type.type === "attempted-tackle" &&
        elapsed(actions[j]) - elapsed(a) <= 8
      ) {
        j++
        while (j < actions.length && (actions[j].valid === false || actions[j].shootout)) j++
      }
      const nx = actions[j]
      const nt = nx?.type.type ?? ""
      if (
        nx &&
        nx.side === a.side &&
        elapsed(nx) - elapsed(a) <= 15 &&
        (!a.period?.number || !nx.period?.number || a.period.number === nx.period.number) &&
        !periods[nt] &&
        !deadOrTurnover.test(nt)
      ) {
        let kept = true
        if (nt === "aerial") {
          let k = j + 1
          while (k < actions.length && (actions[k].valid === false || actions[k].shootout)) k++
          const after = actions[k]
          kept = !!after && after.side === a.side && elapsed(after) - elapsed(nx) <= 10
        }
        if (kept) {
          completed = true
          const diffPlayer = nx.playerId
            ? nx.playerId !== a.playerId
            : !!nx.player && nx.player !== a.player
          if (diffPlayer && nx.player) {
            toId = nx.playerId
            to = nx.player
          }
        }
      }
    }

    const minute = Math.max(1, Math.ceil(a.clock.value / 60))
    const time = (a.clock.displayValue || String(minute)).replace(/['′]/g, "") + "′"
    passes.push({
      id: a.id,
      side: a.side,
      minute,
      time,
      kind: t,
      playerId: a.playerId,
      player: a.player,
      toId,
      to,
      completed,
      start,
      end,
    })
  }
  return passes
}

export function recordTracker(d: Detail, actions: Action[], source = "ESPN") {
  const events = new Map<string, TrackerEvent>()
  for (const [i, a] of actions.entries()) {
    if (a.valid === false || a.shootout) continue
    const info = describe(
      a,
      a.side ? d.match[a.side].name : "Cầu thủ",
      d.match.status === "live" && i >= actions.length - 12,
    )
    if (!info) continue
    const id = a.id ?? [a.clock.value, a.type.type, a.side, a.playerId].join("-")
    const time = (a.clock.displayValue || String(Math.ceil(a.clock.value / 60))).replace(/['′]/g, "") + "′"
    const start = a.side ? point(a.fieldPositionX, a.fieldPositionY) : undefined
    const event: TrackerEvent = {
      ...info,
      id,
      time,
      side: a.side,
      playerId: a.playerId,
      player: a.player,
      passes: start && info.kind === "shot" ? recentPasses(actions, i) : undefined,
      start,
      end: start ? point(a.fieldPosition2X, a.fieldPosition2Y) : undefined,
      xg: a.expectedGoals ?? undefined,
      score:
        info.kind === "goal" && a.homeScore != null && a.awayScore != null
          ? [a.homeScore, a.awayScore]
          : undefined,
    }
    if (info.kind === "goal") {
      event.buildup = goalSequence(actions, i, event, d)
      event.passes = event.buildup?.steps.at(-1)?.passes
    }
    events.set(id, event)
  }
  const list = Array.from(events.values())
  const lagging = d.tracker?.some((e) => e.kind === "goal" && !events.has(e.id))
  const passEvents = extractPasses(actions, d)
  if (!lagging && passEvents.length && passEvents.length >= (d.passEvents?.length ?? 0)) {
    d.passEvents = passEvents
    d.passSource = source
  }
  const goals = list.filter((e) => e.kind === "goal")
  // A summary can arrive ahead of the full play feed. Keep it until the feed catches up.
  if (!list.length || lagging) return
  if (
    goals.every((e) => e.side) &&
    goals.filter((e) => e.side === "home").length === d.match.h &&
    goals.filter((e) => e.side === "away").length === d.match.a
  ) {
    let h = 0,
      a = 0
    for (const e of goals) {
      if (e.side === "home") h++
      else a++
      e.score ??= [h, a]
    }
  }
  d.tracker = list
  d.trackerSource = source
}

export function incidentTracker(d: Detail) {
  const types = { goal: "goal", sub: "substitution", yellow: "yellow-card", red: "red-card" }
  recordTracker(
    d,
    d.incidents.map((e) => ({
      type: { type: types[e.kind] },
      clock: { displayValue: e.time, value: parseInt(e.time) * 60 },
      side: e.side,
      playerId: e.playerId,
      player: e.title,
      second: e.kind === "sub" ? e.detail : undefined,
    })),
    d.sofaId ? "Sofascore" : d.match.source,
  )
}
