import {
  norm,
  sides,
  type Detail,
  type Lineup,
  type Member,
  type PassEvent,
  type Point,
  type Shot,
  type Side,
} from "./models"

/**
 * Canonical 12×8 Expected Threat (xT) surface (Karun Singh 12×8 pitch grid).
 * Columns (0..11) move left-to-right from acting team's own goal line (x=0) to attacking goal line (x=100).
 * Rows (0..7) span pitch width (y=0..100), symmetric across the central corridor (rows 3 & 4).
 */
export const XT_GRID: readonly (readonly number[])[] = [
  [0.00638303, 0.00779616, 0.00844854, 0.00977659, 0.01126267, 0.01248344, 0.01473596, 0.0174506, 0.02122129, 0.02756312, 0.03485072, 0.0379259],
  [0.00750072, 0.00878589, 0.00942382, 0.0105949, 0.01214719, 0.0138454, 0.01611813, 0.01870347, 0.02401521, 0.02953272, 0.04066992, 0.04647721],
  [0.0088799, 0.00977745, 0.01001304, 0.01110462, 0.01269174, 0.01429128, 0.01685596, 0.01935132, 0.0241224, 0.02855202, 0.05491138, 0.06442595],
  [0.00941056, 0.01082722, 0.01016549, 0.01132376, 0.01262646, 0.01484598, 0.01689528, 0.0199707, 0.02385149, 0.03511326, 0.10805102, 0.25745362],
  [0.00941056, 0.01082722, 0.01016549, 0.01132376, 0.01262646, 0.01484598, 0.01689528, 0.0199707, 0.02385149, 0.03511326, 0.10805102, 0.25745362],
  [0.0088799, 0.00977745, 0.01001304, 0.01110462, 0.01269174, 0.01429128, 0.01685596, 0.01935132, 0.0241224, 0.02855202, 0.05491138, 0.06442595],
  [0.00750072, 0.00878589, 0.00942382, 0.0105949, 0.01214719, 0.0138454, 0.01611813, 0.01870347, 0.02401521, 0.02953272, 0.04066992, 0.04647721],
  [0.00638303, 0.00779616, 0.00844854, 0.00977659, 0.01126267, 0.01248344, 0.01473596, 0.0174506, 0.02122129, 0.02756312, 0.03485072, 0.0379259],
]

export const DEEP_STATS_SECTIONS = [
  "Tất cả",
  "Mạng chuyền & xT",
  "So sánh cầu thủ",
  "Điểm theo thời gian",
  "Kiểm soát & Dứt điểm",
] as const

export type DeepStatsSection = (typeof DEEP_STATS_SECTIONS)[number]

export const XT_MAX = 0.25745362

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function xtCell(p: Point) {
  const col = clamp(Math.floor((clamp(p.x, 0, 100) / 100) * 12), 0, 11)
  const row = clamp(Math.floor((clamp(p.y, 0, 100) / 100) * 8), 0, 7)
  return { col, row, value: XT_GRID[row][col] }
}

export function xtAt(p: Point): number {
  return xtCell(p).value
}

export function deltaXt(start: Point, end: Point): number {
  return Number((xtAt(end) - xtAt(start)).toFixed(6))
}

export function parseMinute(raw?: string | number | null): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? clamp(Math.round(raw), 0, 130) : 0
  if (!raw) return 0
  const s = String(raw).trim()
  if (/^HT$/i.test(s)) return 45
  if (/^FT$/i.test(s)) return 90
  const plus = s.match(/(\d{1,3})\s*\+\s*(\d{1,2})/)
  if (plus) {
    const base = Number(plus[1])
    const add = Number(plus[2])
    return clamp(base + add, 1, 130)
  }
  const simple = s.match(/(\d{1,3})/)
  if (!simple) return 0
  return clamp(Number(simple[1]), 0, 130)
}

export function shortPlayerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 1) return name.trim()
  const particles = new Set(["van", "von", "de", "del", "della", "di", "da", "dos", "le", "la", "al", "el"])
  if (parts.length >= 3 && particles.has(parts.at(-2)!.toLowerCase())) {
    return parts.slice(-2).join(" ")
  }
  if (parts.length >= 4 && particles.has(parts.at(-3)!.toLowerCase())) {
    return parts.slice(-3).join(" ")
  }
  return parts.at(-1)!
}

export function resolveMember(
  d: Detail,
  side: Side | undefined,
  playerId?: string,
  playerName?: string,
): { member: Member; side: Side } | undefined {
  const searchSides = side ? [side] : [...sides]
  if (playerId) {
    for (const s of searchSides) {
      const byId = d[s].members.find((m) => m.id === playerId)
      if (byId) return { member: byId, side: s }
    }
  }
  if (!playerName) return undefined
  const target = norm(playerName)
  if (!target) return undefined
  for (const s of searchSides) {
    const exact = d[s].members.find((m) => norm(m.name) === target)
    if (exact) return { member: exact, side: s }
  }
  for (const s of searchSides) {
    const partial = d[s].members.filter((m) => {
      const nm = norm(m.name)
      const sn = norm(shortPlayerName(m.name))
      return (sn.length >= 4 && sn === target) || (target.length >= 5 && (nm.includes(target) || target.includes(nm)))
    })
    if (partial.length === 1) return { member: partial[0], side: s }
  }
  return undefined
}

function posOrder(m: Member) {
  const p = (m.position ?? "").toUpperCase()
  if (/^(G|GK)$/.test(p)) return 0
  if (/^(CD|D|LB|RB|CB|SW)/.test(p)) return 1
  if (/^(DM|LWB|RWB)/.test(p)) return 2
  if (/^(CM|M|LM|RM)/.test(p)) return 3
  if (/^(AM|LW|RW|SS)/.test(p)) return 4
  return 5
}

function posLane(m: Member) {
  const p = (m.position ?? "").toUpperCase()
  if (/^(LB|LWB|LM|LW)$/.test(p)) return 0
  if (p.endsWith("-L")) return 1
  if (p.endsWith("-R")) return 3
  if (/^(RB|RWB|RM|RW)$/.test(p)) return 4
  return 2
}

/**
 * Generates attacking-right [0..100]×[0..100] formation slot coordinates
 * for players who lack recorded spatial touch points.
 */
export function formationSlots(lineup: Lineup): Map<string, Point> {
  const slots = new Map<string, Point>()
  const starters = lineup.members.filter((m) => m.starter)
  const pool = starters.length ? starters : lineup.members.slice(0, 11)
  if (!pool.length) return slots

  const parsedLines = (lineup.formation ?? "")
    .split("-")
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0)
  const lineCounts =
    parsedLines.length && 1 + parsedLines.reduce((a, b) => a + b, 0) === pool.length
      ? [1, ...parsedLines]
      : [1, 4, 3, 3]

  const ordered = [...pool].sort((a, b) => posOrder(a) - posOrder(b) || posLane(a) - posLane(b))
  let cursor = 0
  const totalLines = lineCounts.length
  for (let lineIdx = 0; lineIdx < totalLines && cursor < ordered.length; lineIdx++) {
    const count = lineIdx === totalLines - 1 ? ordered.length - cursor : Math.min(lineCounts[lineIdx], ordered.length - cursor)
    const slice = ordered.slice(cursor, cursor + count).sort((a, b) => posLane(a) - posLane(b))
    cursor += count
    const x = lineIdx === 0 ? 10 : Math.round(24 + ((lineIdx - 1) / Math.max(1, totalLines - 2)) * 54)
    slice.forEach((m, idx) => {
      const y = count === 1 ? 50 : Math.round(16 + (idx / (count - 1)) * 68)
      slots.set(m.id, { x: clamp(x, 8, 84), y: clamp(y, 12, 88) })
    })
  }

  // Remaining substitutes get neutral bench/position-appropriate slots if needed
  const remaining = lineup.members.filter((m) => !slots.has(m.id))
  remaining.forEach((m, i) => {
    const ord = posOrder(m)
    const x = ord === 0 ? 10 : 25 + ord * 11
    const y = clamp(20 + ((i * 19) % 60), 14, 86)
    slots.set(m.id, { x: clamp(x, 10, 84), y })
  })
  return slots
}

export function matchEndMinute(d: Detail): number {
  const clockMin = parseMinute(d.match.clock)
  const maxShot = d.shots.reduce((mx, s) => Math.max(mx, s.minute || 0), 0)
  const maxInc = d.incidents.reduce((mx, e) => Math.max(mx, parseMinute(e.time)), 0)
  const maxTrk = (d.tracker ?? []).reduce((mx, e) => Math.max(mx, parseMinute(e.time)), 0)
  const maxPass = (d.passEvents ?? []).reduce((mx, e) => Math.max(mx, e.minute || 0), 0)
  const latest = Math.max(clockMin, maxShot, maxInc, maxTrk, maxPass)
  if (d.match.status === "scheduled") return 0
  if (d.match.status === "live") return Math.max(5, latest || 1)
  return Math.max(90, latest)
}

export type PassDataMode = "recorded" | "tracker" | "estimated" | "empty"

export type ExtractedPassVector = PassEvent & {
  sourceMode: "recorded" | "tracker"
}

/**
 * Extracts all pass/progression vectors from `d.passEvents` when available,
 * or falls back cleanly to `d.tracker` (`buildup.steps`, `passes`, sequential same-side events).
 */
export function collectPassVectors(d: Detail): {
  passes: ExtractedPassVector[]
  mode: "recorded" | "tracker" | "empty"
  sourceLabel: string
} {
  if (d.passEvents?.length) {
    const normalized = d.passEvents.map((p) => {
      const from = resolveMember(d, p.side, p.playerId, p.player)
      const to = resolveMember(d, p.side, p.toId, p.to)
      return {
        ...p,
        playerId: from?.member.id ?? p.playerId,
        player: from?.member.name ?? p.player,
        toId: to?.member.id ?? p.toId,
        to: to?.member.name ?? p.to,
        sourceMode: "recorded" as const,
      }
    })
    return {
      passes: normalized,
      mode: "recorded",
      sourceLabel: "Chuỗi chuyền bóng có tọa độ trực tiếp · " + (d.passSource ?? d.trackerSource ?? d.match.source),
    }
  }

  const derived: ExtractedPassVector[] = []
  const seen = new Set<string>()
  const events = d.tracker ?? []

  const pushPass = (p: Omit<ExtractedPassVector, "sourceMode">) => {
    const key = [
      p.side,
      p.minute,
      p.playerId ?? p.player ?? "",
      p.toId ?? p.to ?? "",
      Math.round(p.start.x * 10),
      Math.round(p.start.y * 10),
      Math.round(p.end.x * 10),
      Math.round(p.end.y * 10),
    ].join(":")
    if (seen.has(key)) return
    seen.add(key)
    derived.push({ ...p, sourceMode: "tracker" })
  }

  for (const ev of events) {
    const evMin = Math.max(1, parseMinute(ev.time))
    if (ev.buildup?.steps?.length) {
      const steps = ev.buildup.steps
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i]
        const nx = steps[i + 1]
        if (!s.side) continue
        const from = resolveMember(d, s.side, s.playerId, s.player)
        const to = nx && nx.side === s.side ? resolveMember(d, s.side, nx.playerId, nx.player) : undefined
        const isCross = /tạt|cross/i.test(s.title)
        const isPassLike =
          s.kind === "play" && /chuyền|tạt|kiến tạo|chọc khe|đá phạt|phạt góc|pass|cross/i.test(s.title)
        const start = s.start
        const end = s.end ?? (nx?.side === s.side ? nx.start : undefined)
        if (isPassLike && start && end) {
          pushPass({
            id: s.id,
            side: s.side,
            minute: Math.max(1, parseMinute(s.time) || evMin),
            time: ev.time,
            kind: isCross ? "cross" : "pass",
            playerId: from?.member.id ?? s.playerId,
            player: from?.member.name ?? s.player,
            toId: to && to.member.id !== from?.member.id ? to.member.id : undefined,
            to: to && to.member.name !== (from?.member.name ?? s.player) ? to.member.name : undefined,
            completed: true,
            start,
            end,
          })
        }
      }
    }

    // Event-attached recent passes (e.g. pre-shot or pre-goal passes)
    if (ev.side && ev.passes?.length) {
      for (const [idx, vec] of ev.passes.entries()) {
        const isLast = idx === ev.passes.length - 1
        const receiver = isLast ? resolveMember(d, ev.side, ev.playerId, ev.player) : undefined
        pushPass({
          id: ev.id + "-p-" + idx,
          side: ev.side,
          minute: evMin,
          time: ev.time,
          kind: "pass",
          toId: receiver?.member.id ?? (isLast ? ev.playerId : undefined),
          to: receiver?.member.name ?? (isLast ? ev.player : undefined),
          completed: true,
          start: vec.start,
          end: vec.end,
        })
      }
    }

    // Direct play pass/cross events recorded in live tracker window
    if (ev.side && ev.kind === "play" && ev.start && ev.end && /chuyền|tạt|đá phạt|phát bóng/i.test(ev.title)) {
      const from = resolveMember(d, ev.side, ev.playerId, ev.player)
      pushPass({
        id: ev.id,
        side: ev.side,
        minute: evMin,
        time: ev.time,
        kind: /tạt/i.test(ev.title) ? "cross" : "pass",
        playerId: from?.member.id ?? ev.playerId,
        player: from?.member.name ?? ev.player,
        completed: true,
        start: ev.start,
        end: ev.end,
      })
    }
  }

  if (derived.length) {
    return {
      passes: derived,
      mode: "tracker",
      sourceLabel:
        "Trích xuất từ chuỗi phối hợp & diễn biến có tọa độ · " + (d.trackerSource ?? d.match.source),
    }
  }

  return {
    passes: [],
    mode: "empty",
    sourceLabel: "Chưa có log tọa độ từng đường chuyền từ nguồn dữ liệu hiện tại",
  }
}

export type PassNode = {
  id: string
  name: string
  shortName: string
  number?: string
  position?: string
  starter: boolean
  rating?: number
  x: number
  y: number
  coordSource: "points" | "events" | "formation"
  passes: number
  accuratePasses: number
  touches: number
  degree: number
  xtAdded: number
}

export type PassLink = {
  key: string
  aId: string
  bId: string
  aName: string
  bName: string
  aShort: string
  bShort: string
  ax: number
  ay: number
  bx: number
  by: number
  count: number
  aToB: number
  bToA: number
  xtSum: number
  progressiveCount: number
}

export type PassingNetwork = {
  side: Side
  teamName: string
  formation?: string
  nodes: PassNode[]
  links: PassLink[]
  totalPasses: number
  completedPasses: number
  accuracyPct: number
  avgX: number
  avgWidth: number
  hubPlayer?: { id: string; name: string; shortName: string; count: number }
  topPair?: { label: string; count: number }
  defaultMinPasses: number
  mode: PassDataMode
  sourceLabel: string
}

function memberPassesStat(m: Member): number {
  return m.stats.totalPass ?? m.stats.totalPasses ?? m.stats.passes ?? 0
}

function memberAccuratePassesStat(m: Member): number {
  return m.stats.accuratePass ?? m.stats.accuratePasses ?? 0
}

function memberTouchesStat(m: Member): number {
  return m.stats.touches ?? m.stats.located ?? m.points.length ?? 0
}

export function buildPassingNetwork(d: Detail, side: Side): PassingNetwork {
  const lineup = d[side]
  const team = d.match[side]
  const slots = formationSlots(lineup)
  const extracted = collectPassVectors(d)
  const sidePasses = extracted.passes.filter((p) => p.side === side)

  // Event coordinates per player if Member.points is empty
  const eventCoords = new Map<string, Point[]>()
  const pushCoord = (id: string | undefined, pt: Point | undefined) => {
    if (!id || !pt) return
    if (!eventCoords.has(id)) eventCoords.set(id, [])
    eventCoords.get(id)!.push(pt)
  }
  for (const p of sidePasses) {
    pushCoord(p.playerId, p.start)
    if (p.completed) pushCoord(p.toId, p.end)
  }
  for (const e of d.tracker ?? []) {
    if (e.side !== side || e.kind !== "play") continue
    const found = resolveMember(d, side, e.playerId, e.player)
    pushCoord(found?.member.id, e.start)
  }

  // Pass counts & xT per player from extracted vectors
  const passTotals = new Map<string, { total: number; completed: number; xt: number }>()
  for (const p of sidePasses) {
    if (!p.playerId) continue
    const cur = passTotals.get(p.playerId) ?? { total: 0, completed: 0, xt: 0 }
    cur.total++
    if (p.completed) {
      cur.completed++
      cur.xt += Math.max(0, deltaXt(p.start, p.end))
    }
    passTotals.set(p.playerId, cur)
  }

  // Active players: starters + any sub who actually had touches, passes, points, shots, or sub-in event
  const subbedInIds = new Set<string>()
  for (const inc of d.incidents) {
    if (inc.side === side && inc.kind === "sub") {
      const resolved = resolveMember(d, side, inc.playerId, inc.title)
      if (resolved) subbedInIds.add(resolved.member.id)
    }
  }

  const activeMembers = lineup.members.filter(
    (m) =>
      m.starter ||
      m.points.length > 0 ||
      (passTotals.get(m.id)?.total ?? 0) > 0 ||
      memberTouchesStat(m) > 0 ||
      memberPassesStat(m) > 0 ||
      (m.stats.subIns ?? 0) > 0 ||
      (m.stats.minutesPlayed ?? 0) > 0 ||
      subbedInIds.has(m.id),
  )
  const chosenMembers = activeMembers.length ? activeMembers : lineup.members.slice(0, 11)

  const nodes: PassNode[] = chosenMembers.map((m) => {
    let x = 50,
      y = 50,
      coordSource: PassNode["coordSource"] = "formation"
    if (m.points.length > 0) {
      x = m.points.reduce((s, p) => s + p.x, 0) / m.points.length
      y = m.points.reduce((s, p) => s + p.y, 0) / m.points.length
      coordSource = "points"
    } else if ((eventCoords.get(m.id)?.length ?? 0) > 0) {
      const pts = eventCoords.get(m.id)!
      x = pts.reduce((s, p) => s + p.x, 0) / pts.length
      y = pts.reduce((s, p) => s + p.y, 0) / pts.length
      coordSource = "events"
    } else {
      const slot = slots.get(m.id) ?? { x: 48, y: 50 }
      x = slot.x
      y = slot.y
      coordSource = "formation"
    }

    const fromVec = passTotals.get(m.id)
    const statPasses = memberPassesStat(m)
    const statAcc = memberAccuratePassesStat(m)
    const passes = Math.max(statPasses, fromVec?.total ?? 0)
    const accuratePasses = statAcc > 0 ? statAcc : (fromVec?.completed ?? (statPasses > 0 ? Math.round(statPasses * 0.8) : 0))
    const touches = Math.max(memberTouchesStat(m), passes)

    return {
      id: m.id,
      name: m.name,
      shortName: shortPlayerName(m.name),
      number: m.number,
      position: m.position,
      starter: m.starter,
      rating: m.rating ?? m.stats.rating,
      x: Number(clamp(x, 5, 95).toFixed(1)),
      y: Number(clamp(y, 7, 93).toFixed(1)),
      coordSource,
      passes,
      accuratePasses,
      touches,
      degree: 0,
      xtAdded: Number((fromVec?.xt ?? 0).toFixed(3)),
    }
  })

  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const pairMap = new Map<
    string,
    { aId: string; bId: string; aToB: number; bToA: number; xtSum: number; progressiveCount: number }
  >()

  const addPairPass = (fromId: string, toId: string, dxt: number, progressive: boolean) => {
    if (fromId === toId || !nodeMap.has(fromId) || !nodeMap.has(toId)) return
    const [aId, bId] = fromId < toId ? [fromId, toId] : [toId, fromId]
    const key = aId + "::" + bId
    const cur = pairMap.get(key) ?? { aId, bId, aToB: 0, bToA: 0, xtSum: 0, progressiveCount: 0 }
    if (fromId === aId) cur.aToB++
    else cur.bToA++
    cur.xtSum += Math.max(0, dxt)
    if (progressive) cur.progressiveCount += 1
    pairMap.set(key, cur)
  }

  for (const p of sidePasses) {
    if (!p.completed || !p.playerId || !p.toId) continue
    const dxt = deltaXt(p.start, p.end)
    const prog = dxt >= 0.005 || p.end.x - p.start.x >= 12
    addPairPass(p.playerId, p.toId, dxt, prog)
  }

  // Also include named goal-assist pairs from tracker/buildup even when raw pass coords were absent
  if (extracted.mode !== "recorded") {
    for (const ev of d.tracker ?? []) {
      if (ev.side !== side || ev.kind !== "goal") continue
      const scorer = resolveMember(d, side, ev.playerId, ev.player)
      const assistName = ev.buildup?.assist ?? ev.text.match(/\.\s+(.+?)\s+kiến tạo\./)?.[1]
      const assister = assistName ? resolveMember(d, side, undefined, assistName) : undefined
      if (scorer && assister && scorer.member.id !== assister.member.id) {
        const counted = sidePasses.some(
          (p) => p.time === ev.time && p.playerId === assister.member.id && p.toId === scorer.member.id,
        )
        if (!counted) {
          addPairPass(assister.member.id, scorer.member.id, 0, false)
        }
      }
    }
  }

  let mode: PassDataMode =
    extracted.mode === "recorded" && sidePasses.length > 0
      ? "recorded"
      : pairMap.size > 0
        ? "tracker"
        : "empty"

  let sourceLabel =
    mode === "recorded"
      ? "Mạng chuyền ghi nhận trực tiếp (" +
        sidePasses.filter((p) => p.completed).length +
        "/" +
        sidePasses.length +
        " đường chuyền) · " +
        (d.passSource ?? d.match.source)
      : mode === "tracker"
        ? "Trích xuất từ chuỗi phối hợp bàn thắng & diễn biến ghi nhận · " +
          (d.trackerSource ?? d.match.source)
        : "Chưa có dữ liệu đường chuyền cho trận đấu này"

  // Formation and touch volume can position players, but cannot identify a recipient.
  const hasVolumeOrPoints = nodes.some((n) => n.coordSource === "points" || n.passes > 0 || n.touches > 0)
  if (!pairMap.size && nodes.length >= 4 && hasVolumeOrPoints && d.match.status !== "scheduled") {
    mode = "estimated"
    const origin = nodes.some((n) => n.coordSource === "points") ? "tọa độ chạm bóng" : "đội hình"
    sourceLabel = "Ước tính vị trí từ " + origin + " · Chưa có dữ liệu người nhận để vẽ các đường chuyền."
  } else if (mode === "recorded" && (d.passSource ?? d.match.source).includes("ESPN")) {
    sourceLabel += " · Khi thiếu tên người nhận, hệ thống suy ra từ hành động tiếp theo của cùng đội."
  }
  const links: PassLink[] = Array.from(pairMap.entries())
    .map(([key, v]) => {
      const a = nodeMap.get(v.aId)!
      const b = nodeMap.get(v.bId)!
      const count = v.aToB + v.bToA
      return {
        key,
        aId: a.id,
        bId: b.id,
        aName: a.name,
        bName: b.name,
        aShort: a.shortName,
        bShort: b.shortName,
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        count,
        aToB: v.aToB,
        bToA: v.bToA,
        xtSum: Number(v.xtSum.toFixed(3)),
        progressiveCount: v.progressiveCount,
      }
    })
    .sort((a, b) => b.count - a.count)

  // Compute node degree (total connected pass volume)
  for (const link of links) {
    const na = nodeMap.get(link.aId)
    const nb = nodeMap.get(link.bId)
    if (na) na.degree += link.count
    if (nb) nb.degree += link.count
  }

  const boxPasses = d.stats.find((s) => /^passes$/i.test(s.name))?.[side]
  const boxAcc = d.stats.find((s) => /pass accuracy/i.test(s.name))?.[side]
  const vecTotal = sidePasses.length
  const vecCompleted = sidePasses.filter((p) => p.completed).length

  const totalPasses =
    vecTotal > 0 ? Math.max(vecTotal, boxPasses ?? 0) : (boxPasses ?? nodes.reduce((s, n) => s + n.passes, 0))
  const completedPasses =
    vecTotal > 0
      ? boxPasses && boxAcc
        ? Math.round((boxPasses * boxAcc) / 100)
        : vecCompleted
      : boxPasses && boxAcc
        ? Math.round((boxPasses * boxAcc) / 100)
        : nodes.reduce((s, n) => s + n.accuratePasses, 0)
  const accuracyPct =
    boxAcc != null
      ? Math.round(boxAcc)
      : totalPasses > 0
        ? Math.round((completedPasses / totalPasses) * 100)
        : 0

  const pitchNodes = nodes.filter((n) => n.starter)
  const refNodes = pitchNodes.length ? pitchNodes : nodes
  const avgX = refNodes.length
    ? Number((refNodes.reduce((s, n) => s + n.x, 0) / refNodes.length).toFixed(1))
    : 50
  const ys = refNodes.map((n) => n.y)
  const avgWidth = ys.length >= 2 ? Number((Math.max(...ys) - Math.min(...ys)).toFixed(1)) : 0

  const hubNode = [...nodes].sort((a, b) => b.degree - a.degree || b.touches - a.touches)[0]
  const hubPlayer =
    hubNode && (hubNode.degree > 0 || hubNode.touches > 0)
      ? {
          id: hubNode.id,
          name: hubNode.name,
          shortName: hubNode.shortName,
          count: hubNode.degree || hubNode.touches,
        }
      : undefined

  const topLink = links[0]
  const topPair = topLink
    ? {
        label: topLink.aShort + " ↔ " + topLink.bShort,
        count: topLink.count,
      }
    : undefined

  const maxLink = topLink?.count ?? 0
  const defaultMinPasses = maxLink >= 12 ? 4 : maxLink >= 6 ? 2 : 1

  return {
    side,
    teamName: team.name,
    formation: lineup.formation,
    nodes,
    links,
    totalPasses,
    completedPasses,
    accuracyPct,
    avgX,
    avgWidth,
    hubPlayer,
    topPair,
    defaultMinPasses,
    mode,
    sourceLabel,
  }
}

export type ThreatPass = {
  key: string
  side: Side
  minute: number
  time: string
  kind: "pass" | "cross"
  playerId?: string
  player: string
  toId?: string
  to?: string
  completed: boolean
  start: Point
  end: Point
  startCol: number
  startRow: number
  endCol: number
  endRow: number
  startXt: number
  endXt: number
  deltaXt: number
  positiveXt: number
  progressive: boolean
  intoBox: boolean
}

export type PlayerXtRank = {
  id: string
  name: string
  shortName: string
  side: Side
  number?: string
  position?: string
  passes: number
  completedPasses: number
  progressivePasses: number
  boxDeliveries: number
  xtCreated: number
  netXt: number
  maxPassXt: number
}

export type TeamXtSummary = {
  totalXt: number
  netXt: number
  progressivePasses: number
  boxDeliveries: number
  avgPositiveXt: number
  zoneThreat: number[][]
}

export type ExpectedThreatReport = {
  grid: readonly (readonly number[])[]
  passes: ThreatPass[]
  topPasses: ThreatPass[]
  topPlayers: PlayerXtRank[]
  teams: Record<Side, TeamXtSummary>
  mode: "recorded" | "tracker" | "empty"
  sourceLabel: string
}

function isInsidePenaltyBox(p: Point) {
  return p.x >= 84 && p.y >= 20.3 && p.y <= 79.7
}

export function buildExpectedThreat(d: Detail): ExpectedThreatReport {
  const extracted = collectPassVectors(d)

  const emptyZones = () => Array.from({ length: 8 }, () => Array.from({ length: 12 }, () => 0))
  const zoneThreat: Record<Side, number[][]> = { home: emptyZones(), away: emptyZones() }

  const passes: ThreatPass[] = extracted.passes.map((p, idx) => {
    const sCell = xtCell(p.start)
    const eCell = xtCell(p.end)
    const dxt = Number((eCell.value - sCell.value).toFixed(6))
    const posXt = p.completed && dxt > 0 ? dxt : 0
    const intoBox = p.completed && !isInsidePenaltyBox(p.start) && isInsidePenaltyBox(p.end)
    const progressive = p.completed && (dxt >= 0.005 || p.end.x - p.start.x >= 12 || intoBox)

    if (posXt > 0) {
      zoneThreat[p.side][eCell.row][eCell.col] = Number(
        (zoneThreat[p.side][eCell.row][eCell.col] + posXt).toFixed(5),
      )
    }

    return {
      key: (p.id ?? "xt-" + idx) + "-" + idx,
      side: p.side,
      minute: p.minute,
      time: p.time ?? p.minute + "′",
      kind: p.kind,
      playerId: p.playerId,
      player: p.player ?? d.match[p.side].name,
      toId: p.toId,
      to: p.to,
      completed: p.completed,
      start: p.start,
      end: p.end,
      startCol: sCell.col,
      startRow: sCell.row,
      endCol: eCell.col,
      endRow: eCell.row,
      startXt: sCell.value,
      endXt: eCell.value,
      deltaXt: dxt,
      positiveXt: posXt,
      progressive,
      intoBox,
    }
  })

  const byPlayer = new Map<string, PlayerXtRank>()
  for (const p of passes) {
    const resolved = resolveMember(d, p.side, p.playerId, p.player)
    const id = resolved?.member.id ?? (p.playerId || p.side + ":" + norm(p.player))
    if (!p.playerId && !resolved && p.player === d.match[p.side].name) continue
    const name = resolved?.member.name ?? p.player
    const cur = byPlayer.get(id) ?? {
      id,
      name,
      shortName: shortPlayerName(name),
      side: p.side,
      number: resolved?.member.number,
      position: resolved?.member.position,
      passes: 0,
      completedPasses: 0,
      progressivePasses: 0,
      boxDeliveries: 0,
      xtCreated: 0,
      netXt: 0,
      maxPassXt: 0,
    }
    cur.passes++
    if (p.completed) {
      cur.completedPasses++
      cur.xtCreated += p.positiveXt
      cur.netXt += p.deltaXt
      if (p.positiveXt > cur.maxPassXt) cur.maxPassXt = p.positiveXt
      if (p.progressive) cur.progressivePasses++
      if (p.intoBox) cur.boxDeliveries++
    }
    byPlayer.set(id, cur)
  }

  const topPlayers = Array.from(byPlayer.values())
    .map((r) => ({
      ...r,
      xtCreated: Number(r.xtCreated.toFixed(3)),
      netXt: Number(r.netXt.toFixed(3)),
      maxPassXt: Number(r.maxPassXt.toFixed(3)),
    }))
    .filter((r) => r.xtCreated > 0 || r.completedPasses > 0)
    .sort((a, b) => b.xtCreated - a.xtCreated || b.progressivePasses - a.progressivePasses)

  const topPasses = passes
    .filter((p) => p.completed && p.positiveXt > 0)
    .sort((a, b) => b.positiveXt - a.positiveXt)
    .slice(0, 14)

  const summarizeTeam = (side: Side): TeamXtSummary => {
    const teamPasses = passes.filter((p) => p.side === side && p.completed)
    const posPasses = teamPasses.filter((p) => p.positiveXt > 0)
    const totalXt = teamPasses.reduce((s, p) => s + p.positiveXt, 0)
    const netXt = teamPasses.reduce((s, p) => s + p.deltaXt, 0)
    return {
      totalXt: Number(totalXt.toFixed(3)),
      netXt: Number(netXt.toFixed(3)),
      progressivePasses: teamPasses.filter((p) => p.progressive).length,
      boxDeliveries: teamPasses.filter((p) => p.intoBox).length,
      avgPositiveXt: posPasses.length ? Number((totalXt / posPasses.length).toFixed(4)) : 0,
      zoneThreat: zoneThreat[side],
    }
  }

  return {
    grid: XT_GRID,
    passes,
    topPasses,
    topPlayers,
    teams: {
      home: summarizeTeam("home"),
      away: summarizeTeam("away"),
    },
    mode: extracted.mode,
    sourceLabel: extracted.sourceLabel,
  }
}

export type RadarAxisKey =
  | "finishing"
  | "creativity"
  | "passing"
  | "progression"
  | "defending"
  | "impact"

export type RadarAxisValue = {
  key: RadarAxisKey
  label: string
  a: number
  b: number
}

export type PlayerAnalyticsProfile = {
  id: string
  name: string
  shortName: string
  side: Side
  teamName: string
  number?: string
  position?: string
  starter: boolean
  rating?: number
  effectiveRating: number
  ratingPublished: boolean
  goals: number
  assists: number
  shots: number
  shotsOnTarget: number
  xg: number
  xtCreated: number
  keyPasses: number
  passes: number
  accuratePasses: number
  passAccuracy: number
  progressivePasses: number
  touches: number
  finalThirdTouches: number
  defensiveActions: number
  saves: number
  yellowCards: number
  redCards: number
}

export type ComparisonStatRow = {
  label: string
  aText: string
  bText: string
  aValue: number
  bValue: number
}

export type PlayerComparisonReport = {
  players: PlayerAnalyticsProfile[]
  playerA?: PlayerAnalyticsProfile
  playerB?: PlayerAnalyticsProfile
  axes: RadarAxisValue[]
  rawRows: ComparisonStatRow[]
}

function isShotOnTarget(s: Shot): boolean {
  if (s.goal) return true
  return /on[-\s]?target|saved|save|goal/i.test(s.result) && !/blocked|off[-\s]?target|missed|post|woodwork/i.test(s.result)
}

export function buildPlayerProfiles(d: Detail, xtReport?: ExpectedThreatReport): PlayerAnalyticsProfile[] {
  const xt = xtReport ?? buildExpectedThreat(d)
  const xtMap = new Map(xt.topPlayers.map((p) => [p.id, p]))

  // Count assists, key passes, goals, cards, and defensive actions from tracker / shots / incidents
  const goalCount = new Map<string, number>()
  const assistCount = new Map<string, number>()
  const keyPassCount = new Map<string, number>()
  const shotStats = new Map<string, { shots: number; onTarget: number; xg: number }>()
  const cardStats = new Map<string, { yellow: number; red: number }>()
  const defTracker = new Map<string, number>()

  for (const s of d.shots) {
    const found = resolveMember(d, s.side, s.playerId, s.player)
    if (!found) continue
    const id = found.member.id
    const cur = shotStats.get(id) ?? { shots: 0, onTarget: 0, xg: 0 }
    cur.shots++
    if (isShotOnTarget(s)) cur.onTarget++
    cur.xg += s.xg ?? 0
    shotStats.set(id, cur)
    if (s.goal) goalCount.set(id, (goalCount.get(id) ?? 0) + 1)
  }

  for (const inc of d.incidents) {
    if (!inc.side) continue
    const found = resolveMember(d, inc.side, inc.playerId, inc.title)
    if (!found) continue
    const id = found.member.id
    if (inc.kind === "goal" && !/own goal|phản lưới/i.test(inc.detail ?? "")) {
      if (!d.shots.some((s) => s.goal && s.side === inc.side)) {
        goalCount.set(id, (goalCount.get(id) ?? 0) + 1)
      }
    } else if (inc.kind === "yellow") {
      const c = cardStats.get(id) ?? { yellow: 0, red: 0 }
      c.yellow++
      cardStats.set(id, c)
    } else if (inc.kind === "red") {
      const c = cardStats.get(id) ?? { yellow: 0, red: 0 }
      c.red++
      cardStats.set(id, c)
    }
  }

  for (const ev of d.tracker ?? []) {
    if (!ev.side) continue
    if (ev.kind === "goal") {
      const assistName = ev.buildup?.assist ?? ev.text.match(/\.\s+(.+?)\s+kiến tạo\./)?.[1]
      const assister = assistName ? resolveMember(d, ev.side, undefined, assistName) : undefined
      if (assister) {
        assistCount.set(assister.member.id, (assistCount.get(assister.member.id) ?? 0) + 1)
        keyPassCount.set(assister.member.id, (keyPassCount.get(assister.member.id) ?? 0) + 1)
      }
    }
    if (ev.kind === "play" && /tắc bóng|cắt bóng|phá bóng|chặn|cứu thua/i.test(ev.title)) {
      const who = resolveMember(d, ev.side, ev.playerId, ev.player)
      if (who) defTracker.set(who.member.id, (defTracker.get(who.member.id) ?? 0) + 1)
    }
  }

  // Passes directly preceding a shot within 12s/1min in passEvents count as shot assists / key passes
  if (d.passEvents?.length && d.shots.length) {
    for (const s of d.shots) {
      const shooter = resolveMember(d, s.side, s.playerId, s.player)
      const candidates = d.passEvents.filter(
        (p) =>
          p.side === s.side &&
          p.completed &&
          Math.abs(p.minute - s.minute) <= 1 &&
          (shooter ? p.toId === shooter.member.id || norm(p.to ?? "") === norm(shooter.member.name) : false),
      )
      const last = candidates.at(-1)
      if (last?.playerId) {
        keyPassCount.set(last.playerId, (keyPassCount.get(last.playerId) ?? 0) + 1)
      }
    }
  }

  const profiles: PlayerAnalyticsProfile[] = []

  for (const side of sides) {
    const teamName = d.match[side].name
    for (const m of d[side].members) {
      const xtRow = xtMap.get(m.id)
      const sRow = shotStats.get(m.id)
      const cRow = cardStats.get(m.id)

      const goals = Math.max(m.stats.totalGoals ?? m.stats.goals ?? 0, goalCount.get(m.id) ?? 0)
      const assists = Math.max(m.stats.goalAssists ?? m.stats.goalAssist ?? 0, assistCount.get(m.id) ?? 0)
      const shots = Math.max(m.stats.totalShots ?? 0, sRow?.shots ?? 0)
      const shotsOnTarget = Math.max(
        m.stats.shotsOnTarget ?? m.stats.onTargetScoringAttempt ?? 0,
        sRow?.onTarget ?? 0,
      )
      const xg = Number(
        Math.max(m.stats.xg ?? m.stats.expectedGoals ?? 0, sRow?.xg ?? 0).toFixed(2),
      )
      const xtCreated = xtRow?.xtCreated ?? 0
      const keyPasses = Math.max(m.stats.keyPass ?? m.stats.shotAssists ?? 0, keyPassCount.get(m.id) ?? 0)
      const passes = Math.max(memberPassesStat(m), xtRow?.passes ?? 0)
      const accuratePasses =
        memberAccuratePassesStat(m) > 0
          ? memberAccuratePassesStat(m)
          : (xtRow?.completedPasses ?? (passes > 0 ? Math.round(passes * 0.8) : 0))
      const passAccuracy = passes > 0 ? clamp(Math.round((accuratePasses / passes) * 100), 0, 100) : 0
      const progressivePasses = Math.max(m.stats.progressivePasses ?? 0, xtRow?.progressivePasses ?? 0)
      const touches = Math.max(memberTouchesStat(m), passes + shots)
      const finalThirdTouches = Math.max(
        m.points.filter((pt) => pt.x >= 66.7).length,
        m.stats.finalThirdWins ?? 0,
      )

      const boxDef =
        (m.stats.totalTackle ?? m.stats.totalTackles ?? 0) +
        (m.stats.interceptionWon ?? m.stats.interceptions ?? 0) +
        (m.stats.totalClearance ?? m.stats.clearances ?? 0) +
        (m.stats.pressActions ?? m.stats.pressures ?? 0) +
        (m.stats.ballRecovery ?? m.stats.recoveries ?? 0) +
        (m.stats.finalThirdWins ?? 0)
      const defensiveTouches = m.points.filter((pt) => pt.x < 42).length
      const saves = m.stats.saves ?? 0
      const defensiveActions =
        boxDef > 0
          ? boxDef + saves
          : (defTracker.get(m.id) ?? 0) + saves + Math.round(defensiveTouches * 0.22)

      const yellowCards = Math.max(m.stats.yellowCards ?? 0, cRow?.yellow ?? 0)
      const redCards = Math.max(m.stats.redCards ?? 0, cRow?.red ?? 0)

      const participated =
        m.starter ||
        m.rating != null ||
        touches > 0 ||
        passes > 0 ||
        shots > 0 ||
        goals > 0 ||
        assists > 0 ||
        saves > 0 ||
        (m.stats.appearances ?? 0) > 0 ||
        (m.stats.subIns ?? 0) > 0 ||
        (m.stats.minutesPlayed ?? 0) > 0

      if (!participated) continue

      const published = m.rating ?? m.stats.rating
      const ratingPublished = published != null && published > 0 && published <= 10
      const estimated = clamp(
        6.5 +
          goals * 0.85 +
          assists * 0.55 +
          xg * 0.45 +
          xtCreated * 1.9 +
          (passAccuracy >= 85 && passes >= 20 ? 0.22 : 0) +
          Math.min(0.45, touches * 0.005) +
          Math.min(0.55, defensiveActions * 0.04) +
          saves * 0.22 -
          yellowCards * 0.3 -
          redCards * 1.1,
        3.5,
        9.9,
      )
      const effectiveRating = Number((ratingPublished ? published! : estimated).toFixed(1))

      profiles.push({
        id: m.id,
        name: m.name,
        shortName: shortPlayerName(m.name),
        side,
        teamName,
        number: m.number,
        position: m.position,
        starter: m.starter,
        rating: ratingPublished ? Number(published!.toFixed(1)) : undefined,
        effectiveRating,
        ratingPublished,
        goals,
        assists,
        shots,
        shotsOnTarget,
        xg,
        xtCreated,
        keyPasses,
        passes,
        accuratePasses,
        passAccuracy,
        progressivePasses,
        touches,
        finalThirdTouches,
        defensiveActions,
        saves,
        yellowCards,
        redCards,
      })
    }
  }

  return profiles.sort(
    (a, b) =>
      b.effectiveRating - a.effectiveRating ||
      b.goals - a.goals ||
      b.xtCreated - a.xtCreated ||
      b.touches - a.touches,
  )
}

export function buildPlayerComparison(
  d: Detail,
  playerAId?: string,
  playerBId?: string,
  xtReport?: ExpectedThreatReport,
): PlayerComparisonReport {
  const players = buildPlayerProfiles(d, xtReport)
  const homePlayers = players.filter((p) => p.side === "home")
  const awayPlayers = players.filter((p) => p.side === "away")

  const defaultA = homePlayers[0] ?? players[0]
  const defaultB = awayPlayers[0] ?? players.find((p) => p.id !== defaultA?.id) ?? defaultA

  const playerA = players.find((p) => p.id === playerAId) ?? defaultA
  const playerB =
    players.find((p) => p.id === playerBId) ??
    (defaultB && defaultB.id !== playerA?.id ? defaultB : players.find((p) => p.id !== playerA?.id) ?? playerA)

  if (!playerA || !playerB) {
    return { players, playerA, playerB, axes: [], rawRows: [] }
  }

  const maxPasses = Math.max(35, ...players.map((p) => p.passes))
  const maxTouches = Math.max(45, ...players.map((p) => p.touches))
  const maxXt = Math.max(0.12, ...players.map((p) => p.xtCreated))
  const maxDef = Math.max(8, ...players.map((p) => p.defensiveActions))

  const axisScore = (p: PlayerAnalyticsProfile) => {
    const finishing = clamp(
      Math.round(p.goals * 36 + p.xg * 68 + p.shotsOnTarget * 14 + p.shots * 8),
      p.shots > 0 || p.goals > 0 ? 18 : 10,
      100,
    )
    const creativity = clamp(
      Math.round(p.assists * 38 + (p.xtCreated / maxXt) * 52 + p.keyPasses * 15 + p.finalThirdTouches * 1.4),
      p.xtCreated > 0 || p.assists > 0 || p.keyPasses > 0 ? 16 : 10,
      100,
    )
    const passing = clamp(
      Math.round((p.passes / maxPasses) * 58 + (p.passAccuracy / 100) * 42),
      p.passes > 0 ? 16 : 10,
      100,
    )
    const progression = clamp(
      Math.round((p.touches / maxTouches) * 50 + p.progressivePasses * 6.5 + p.finalThirdTouches * 2.1),
      p.touches > 0 ? 16 : 10,
      100,
    )
    const defending = clamp(
      Math.round((p.defensiveActions / maxDef) * 74 + p.saves * 14 + (p.position === "G" || p.position === "GK" ? 18 : 0)),
      p.defensiveActions > 0 ? 16 : 10,
      100,
    )
    const impact = clamp(Math.round(((p.effectiveRating - 4.8) / 4.7) * 88 + 12), 12, 100)
    return { finishing, creativity, passing, progression, defending, impact }
  }

  const sA = axisScore(playerA)
  const sB = axisScore(playerB)

  const axes: RadarAxisValue[] = [
    { key: "finishing", label: "Dứt điểm & xG", a: sA.finishing, b: sB.finishing },
    { key: "creativity", label: "Sáng tạo & xT", a: sA.creativity, b: sB.creativity },
    { key: "passing", label: "Chuyền bóng", a: sA.passing, b: sB.passing },
    { key: "progression", label: "Tiến triển & Chạm bóng", a: sA.progression, b: sB.progression },
    { key: "defending", label: "Phòng ngự", a: sA.defending, b: sB.defending },
    { key: "impact", label: "Điểm ảnh hưởng", a: sA.impact, b: sB.impact },
  ]

  const rawRows: ComparisonStatRow[] = [
    {
      label: playerA.ratingPublished && playerB.ratingPublished ? "Điểm đánh giá" : "Điểm ảnh hưởng",
      aText: playerA.effectiveRating.toFixed(1) + (playerA.ratingPublished ? "" : "*"),
      bText: playerB.effectiveRating.toFixed(1) + (playerB.ratingPublished ? "" : "*"),
      aValue: playerA.effectiveRating,
      bValue: playerB.effectiveRating,
    },
    {
      label: "Bàn thắng / Kiến tạo",
      aText: playerA.goals + " / " + playerA.assists,
      bText: playerB.goals + " / " + playerB.assists,
      aValue: playerA.goals * 2 + playerA.assists,
      bValue: playerB.goals * 2 + playerB.assists,
    },
    {
      label: "Dứt điểm (Trúng đích)",
      aText: playerA.shots + " (" + playerA.shotsOnTarget + ")",
      bText: playerB.shots + " (" + playerB.shotsOnTarget + ")",
      aValue: playerA.shots,
      bValue: playerB.shots,
    },
    {
      label: "Bàn thắng kỳ vọng (xG)",
      aText: playerA.xg.toFixed(2),
      bText: playerB.xg.toFixed(2),
      aValue: playerA.xg,
      bValue: playerB.xg,
    },
    {
      label: "Độ nguy hiểm tạo ra (+xT)",
      aText: "+" + playerA.xtCreated.toFixed(3),
      bText: "+" + playerB.xtCreated.toFixed(3),
      aValue: playerA.xtCreated,
      bValue: playerB.xtCreated,
    },
    {
      label: "Chuyền chuẩn / Tổng (%)",
      aText: playerA.accuratePasses + "/" + playerA.passes + " (" + playerA.passAccuracy + "%)",
      bText: playerB.accuratePasses + "/" + playerB.passes + " (" + playerB.passAccuracy + "%)",
      aValue: playerA.accuratePasses,
      bValue: playerB.accuratePasses,
    },
    {
      label: "Chuyền tịnh tiến & Tạo cơ hội",
      aText: String(playerA.progressivePasses + playerA.keyPasses),
      bText: String(playerB.progressivePasses + playerB.keyPasses),
      aValue: playerA.progressivePasses + playerA.keyPasses,
      bValue: playerB.progressivePasses + playerB.keyPasses,
    },
    {
      label: "Chạm bóng (1/3 cuối sân)",
      aText: playerA.touches + " (" + playerA.finalThirdTouches + ")",
      bText: playerB.touches + " (" + playerB.finalThirdTouches + ")",
      aValue: playerA.touches,
      bValue: playerB.touches,
    },
    {
      label: "Hành động phòng ngự & Cứu thua",
      aText: playerA.defensiveActions + (playerA.saves ? " (" + playerA.saves + " GK)" : ""),
      bText: playerB.defensiveActions + (playerB.saves ? " (" + playerB.saves + " GK)" : ""),
      aValue: playerA.defensiveActions,
      bValue: playerB.defensiveActions,
    },
  ]

  return { players, playerA, playerB, axes, rawRows }
}

export type RatingMoment = {
  minute: number
  time: string
  delta: number
  kind: "goal" | "assist" | "buildup" | "shot" | "xt" | "save" | "card" | "sub"
  label: string
}

export type PlayerRatingSeries = {
  id: string
  name: string
  shortName: string
  side: Side
  teamName: string
  number?: string
  position?: string
  starter: boolean
  onMinute: number
  offMinute: number
  startRating: number
  finalRating: number
  peakRating: number
  minRating: number
  anchoredToPublished: boolean
  points: { minute: number; value: number }[]
  moments: RatingMoment[]
}

export type LiveRatingsReport = {
  endMinute: number
  series: PlayerRatingSeries[]
  top5Ids: string[]
  homeIds: string[]
  awayIds: string[]
  hasPublishedRatings: boolean
  sourceLabel: string
}

export function buildLivePlayerRatings(
  d: Detail,
  xtReport?: ExpectedThreatReport,
): LiveRatingsReport {
  const endMinute = matchEndMinute(d)
  if (endMinute <= 0) {
    return {
      endMinute: 0,
      series: [],
      top5Ids: [],
      homeIds: [],
      awayIds: [],
      hasPublishedRatings: false,
      sourceLabel: "Trận đấu chưa bắt đầu",
    }
  }

  const xt = xtReport ?? buildExpectedThreat(d)
  const profiles = buildPlayerProfiles(d, xt)
  const profileMap = new Map(profiles.map((p) => [p.id, p]))

  // Track sub-in and sub-out minutes
  const onMap = new Map<string, number>()
  const offMap = new Map<string, number>()

  for (const inc of d.incidents) {
    if (inc.kind !== "sub" || !inc.side) continue
    const min = clamp(parseMinute(inc.time), 1, endMinute)
    const subIn = resolveMember(d, inc.side, inc.playerId, inc.title)
    const subOut = inc.detail ? resolveMember(d, inc.side, inc.outId, inc.detail) : undefined
    if (subIn && !subIn.member.starter) onMap.set(subIn.member.id, min)
    if (subOut) offMap.set(subOut.member.id, min)
  }

  for (const ev of d.tracker ?? []) {
    if (ev.kind !== "sub" || !ev.side) continue
    const min = clamp(parseMinute(ev.time), 1, endMinute)
    const subIn = resolveMember(d, ev.side, ev.playerId, ev.player)
    const outName = ev.text.match(/thay\s+(.+?)\.$/)?.[1]
    const subOut = outName ? resolveMember(d, ev.side, undefined, outName) : undefined
    if (subIn && !subIn.member.starter && !onMap.has(subIn.member.id)) onMap.set(subIn.member.id, min)
    if (subOut && !offMap.has(subOut.member.id)) offMap.set(subOut.member.id, min)
  }

  // Collect timestamped rating impulses per player
  const momentsMap = new Map<string, RatingMoment[]>()
  const pushMoment = (id: string, m: RatingMoment) => {
    if (!momentsMap.has(id)) momentsMap.set(id, [])
    momentsMap.get(id)!.push(m)
  }

  // Goals, assists, buildup steps, saves, cards from tracker & incidents
  const recordedGoalKeys = new Set<string>()
  for (const ev of d.tracker ?? []) {
    if (!ev.side) continue
    const min = clamp(parseMinute(ev.time) || 1, 1, endMinute)
    const who = resolveMember(d, ev.side, ev.playerId, ev.player)
    if (ev.kind === "goal") {
      const own = /phản lưới|own goal/i.test(ev.title + " " + ev.text)
      if (who) {
        recordedGoalKeys.add(who.member.id + ":" + min)
        pushMoment(who.member.id, {
          minute: min,
          time: ev.time,
          delta: own ? -0.65 : 0.85,
          kind: "goal",
          label: own ? "Phản lưới nhà" : "⚽ Ghi bàn (" + ev.time + ")",
        })
      }
      const assistName = ev.buildup?.assist ?? ev.text.match(/\.\s+(.+?)\s+kiến tạo\./)?.[1]
      const assister = assistName ? resolveMember(d, ev.side, undefined, assistName) : undefined
      if (assister && assister.member.id !== who?.member.id) {
        pushMoment(assister.member.id, {
          minute: min,
          time: ev.time,
          delta: 0.55,
          kind: "assist",
          label: "🎯 Kiến tạo (" + ev.time + ")",
        })
      }
      // Buildup contributors (excluding scorer & assister)
      const contributors = new Set<string>()
      for (const step of ev.buildup?.steps ?? []) {
        if (step.side !== ev.side) continue
        const c = resolveMember(d, ev.side, step.playerId, step.player)
        if (c && c.member.id !== who?.member.id && c.member.id !== assister?.member.id) {
          contributors.add(c.member.id)
        }
      }
      for (const cid of contributors) {
        pushMoment(cid, {
          minute: min,
          time: ev.time,
          delta: 0.2,
          kind: "buildup",
          label: "🔗 Phối hợp dẫn tới bàn thắng (" + ev.time + ")",
        })
      }
    } else if (ev.kind === "play" && /cứu thua/i.test(ev.title) && who) {
      pushMoment(who.member.id, {
        minute: min,
        time: ev.time,
        delta: 0.28,
        kind: "save",
        label: "🧤 Cứu thua (" + ev.time + ")",
      })
    }
  }

  for (const inc of d.incidents) {
    if (!inc.side) continue
    const min = clamp(parseMinute(inc.time) || 1, 1, endMinute)
    const who = resolveMember(d, inc.side, inc.playerId, inc.title)
    if (!who) continue
    if (inc.kind === "goal" && !recordedGoalKeys.has(who.member.id + ":" + min)) {
      recordedGoalKeys.add(who.member.id + ":" + min)
      pushMoment(who.member.id, {
        minute: min,
        time: inc.time,
        delta: 0.85,
        kind: "goal",
        label: "⚽ Ghi bàn (" + inc.time + ")",
      })
    } else if (inc.kind === "yellow") {
      pushMoment(who.member.id, {
        minute: min,
        time: inc.time,
        delta: -0.35,
        kind: "card",
        label: "🟨 Thẻ vàng (" + inc.time + ")",
      })
    } else if (inc.kind === "red") {
      pushMoment(who.member.id, {
        minute: min,
        time: inc.time,
        delta: -1.15,
        kind: "card",
        label: "🟥 Thẻ đỏ (" + inc.time + ")",
      })
    }
  }

  // Non-goal shots & GK saves inferred from opponent on-target non-goal shots when tracker lacks save events
  for (const s of d.shots) {
    const min = clamp(s.minute || 1, 1, endMinute)
    const shooter = resolveMember(d, s.side, s.playerId, s.player)
    if (shooter) {
      if (s.goal) {
        if (!recordedGoalKeys.has(shooter.member.id + ":" + min)) {
          recordedGoalKeys.add(shooter.member.id + ":" + min)
          pushMoment(shooter.member.id, {
            minute: min,
            time: min + "′",
            delta: 0.85,
            kind: "goal",
            label: "⚽ Ghi bàn (" + min + "′)",
          })
        }
      } else {
        const onT = isShotOnTarget(s)
        const xgVal = s.xg ?? (onT ? 0.12 : 0.05)
        const delta =
          xgVal >= 0.4 && !onT ? -0.14 : Number((onT ? 0.1 + xgVal * 0.25 : 0.03 + xgVal * 0.12).toFixed(3))
        pushMoment(shooter.member.id, {
          minute: min,
          time: min + "′",
          delta,
          kind: "shot",
          label:
            (onT ? "🎯 Sút trúng đích" : "↗ Dứt điểm") +
            (s.xg != null ? " (" + s.xg.toFixed(2) + " xG)" : ""),
        })
      }
    }

    // Credit opposing GK on saved shots if GK doesn't already have a save moment at this minute
    if (!s.goal && isShotOnTarget(s)) {
      const oppSide: Side = s.side === "home" ? "away" : "home"
      const gk = d[oppSide].members.find((m) => m.starter && /^(G|GK)$/i.test(m.position ?? ""))
      if (gk) {
        const existingSave = (momentsMap.get(gk.id) ?? []).some(
          (m) => m.kind === "save" && Math.abs(m.minute - min) <= 1,
        )
        if (!existingSave) {
          pushMoment(gk.id, {
            minute: min,
            time: min + "′",
            delta: 0.24,
            kind: "save",
            label: "🧤 Cản phá cú sút (" + min + "′)",
          })
        }
      }
    }
  }

  // High +xT progressive passes (>= +0.025 xT) create visible creative impulses
  for (const p of xt.passes) {
    if (!p.completed || p.positiveXt < 0.025) continue
    const min = clamp(p.minute || 1, 1, endMinute)
    const passer = resolveMember(d, p.side, p.playerId, p.player)
    if (!passer) continue
    const boost = clamp(Number((p.positiveXt * 1.65).toFixed(3)), 0.06, 0.28)
    pushMoment(passer.member.id, {
      minute: min,
      time: p.time,
      delta: boost,
      kind: "xt",
      label: "⚡ Đường chuyền +" + p.positiveXt.toFixed(3) + " xT (" + p.time + ")",
    })
  }

  const series: PlayerRatingSeries[] = []

  for (const side of sides) {
    const teamName = d.match[side].name
    for (const m of d[side].members) {
      const prof = profileMap.get(m.id)
      if (!prof) continue
      const onMinute = m.starter ? 0 : (onMap.get(m.id) ?? Math.min(60, Math.floor(endMinute * 0.65)))
      const offMinute = clamp(offMap.get(m.id) ?? endMinute, Math.min(endMinute, onMinute + 1), endMinute)
      const moments = (momentsMap.get(m.id) ?? [])
        .filter((ev) => ev.minute >= onMinute && ev.minute <= offMinute)
        .sort((a, b) => a.minute - b.minute)

      const startRating = 6.5
      const rawByMinute = new Map<number, number>()
      let running = startRating
      let mIdx = 0
      for (let min = onMinute; min <= offMinute; min++) {
        while (mIdx < moments.length && moments[mIdx].minute <= min) {
          running += moments[mIdx].delta
          mIdx++
        }
        rawByMinute.set(min, running)
      }

      const rawEnd = rawByMinute.get(offMinute) ?? startRating
      const targetEnd = clamp(prof.effectiveRating, 3.0, 10.0)
      const drift = targetEnd - rawEnd
      const span = Math.max(1, offMinute - onMinute)

      const points: { minute: number; value: number }[] = []
      let peak = 3.0,
        low = 10.0
      for (let min = onMinute; min <= offMinute; min++) {
        const raw = rawByMinute.get(min) ?? startRating
        const progress = (min - onMinute) / span
        const val = Number(clamp(raw + drift * progress, 3.0, 10.0).toFixed(2))
        if (val > peak) peak = val
        if (val < low) low = val
        points.push({ minute: min, value: val })
      }

      const finalRating = points.at(-1)?.value ?? startRating

      series.push({
        id: m.id,
        name: m.name,
        shortName: shortPlayerName(m.name),
        side,
        teamName,
        number: m.number,
        position: m.position,
        starter: m.starter,
        onMinute,
        offMinute,
        startRating,
        finalRating,
        peakRating: peak,
        minRating: low,
        anchoredToPublished: prof.ratingPublished,
        points,
        moments,
      })
    }
  }

  series.sort(
    (a, b) =>
      Math.max(b.finalRating, b.peakRating) - Math.max(a.finalRating, a.peakRating) ||
      b.moments.length - a.moments.length,
  )

  // Pick balanced Top 5 (at least 2 from each side when available)
  const topHome = series.filter((s) => s.side === "home")
  const topAway = series.filter((s) => s.side === "away")
  const picked = new Set<string>()
  for (const s of topHome.slice(0, 2)) picked.add(s.id)
  for (const s of topAway.slice(0, 2)) picked.add(s.id)
  for (const s of series) {
    if (picked.size >= 5) break
    picked.add(s.id)
  }

  const hasPublishedRatings = series.some((s) => s.anchoredToPublished)
  const sourceLabel = hasPublishedRatings
    ? "Khởi điểm 6.5 · Biến thiên theo sự kiện thực tế & neo chuẩn điểm công bố (" +
      (d.lineupSource ?? d.match.source) +
      ")"
    : "Khởi điểm 6.5 · Ước tính trực tiếp từ bàn thắng, xG, +xT, cứu thua & thẻ phạt (" + d.match.source + ")"

  return {
    endMinute,
    series,
    top5Ids: Array.from(picked),
    homeIds: topHome.slice(0, 5).map((s) => s.id),
    awayIds: topAway.slice(0, 5).map((s) => s.id),
    hasPublishedRatings,
    sourceLabel,
  }
}

export type ZoneControl = "home" | "contested" | "away" | "empty"

export type DominanceZone = {
  row: number
  col: number
  key: string
  label: string
  homeCount: number
  awayCount: number
  total: number
  homeShare: number
  control: ZoneControl
  topHomePlayer?: string
  topAwayPlayer?: string
}

export type ThirdDominance = {
  key: "homeThird" | "midThird" | "finalThird"
  label: string
  subtitle: string
  homeCount: number
  awayCount: number
  homePct: number
  awayPct: number
}

export type TeamDominanceReport = {
  grid: DominanceZone[][]
  zones: DominanceZone[]
  homeZones: number
  contestedZones: number
  awayZones: number
  emptyZones: number
  homeEvents: number
  awayEvents: number
  totalEvents: number
  thirds: ThirdDominance[]
  sourceLabel: string
}

const ROW_LABELS = ["Hành lang cánh trái", "Trung lộ lệch trái", "Trung lộ lệch phải", "Hành lang cánh phải"]
const COL_LABELS = [
  "Sân nhà sâu (0–17m)",
  "Sân nhà ngoài (17–35m)",
  "Giữa sân nhà (35–52m)",
  "Giữa sân khách (52–70m)",
  "Trước vòng cấm (70–88m)",
  "Khu cấm địa khách (88–105m)",
]

/**
 * Normalizes any acting-side point (stored attacking right 0..100)
 * onto the shared physical pitch where Home attacks right (→) and Away attacks left (←).
 */
export function toPhysicalPitch(p: Point, side: Side): Point {
  return side === "home"
    ? { x: clamp(p.x, 0, 100), y: clamp(p.y, 0, 100) }
    : { x: clamp(100 - p.x, 0, 100), y: clamp(100 - p.y, 0, 100) }
}

export function buildTeamDominance(d: Detail): TeamDominanceReport {
  const counts = Array.from({ length: 4 }, () =>
    Array.from({ length: 6 }, () => ({
      home: 0,
      away: 0,
      homePlayers: new Map<string, number>(),
      awayPlayers: new Map<string, number>(),
    })),
  )

  const recordPoint = (pt: Point | undefined, side: Side, player?: string, weight = 1) => {
    if (!pt) return
    const phys = toPhysicalPitch(pt, side)
    const col = clamp(Math.floor((phys.x / 100) * 6), 0, 5)
    const row = clamp(Math.floor((phys.y / 100) * 4), 0, 3)
    const cell = counts[row][col]
    cell[side] += weight
    if (player && player !== d.match[side].name) {
      const map = side === "home" ? cell.homePlayers : cell.awayPlayers
      map.set(player, (map.get(player) ?? 0) + weight)
    }
  }

  const usedSources: string[] = []
  let memberPointCount = 0
  for (const side of sides) {
    for (const m of d[side].members) {
      for (const pt of m.points) {
        recordPoint(pt, side, shortPlayerName(m.name), 1)
        memberPointCount++
      }
    }
  }
  if (memberPointCount > 0) usedSources.push("chạm bóng cầu thủ")

  // Supplement with completed pass destinations (territorial control at reception) or full pass vectors if points sparse
  let passPointCount = 0
  for (const p of d.passEvents ?? []) {
    if (memberPointCount < 20) {
      recordPoint(p.start, p.side, p.player ? shortPlayerName(p.player) : undefined, 1)
      passPointCount++
    }
    if (p.completed) {
      recordPoint(p.end, p.side, p.to ? shortPlayerName(p.to) : undefined, memberPointCount >= 20 ? 0.5 : 1)
      passPointCount++
    }
  }
  if (passPointCount > 0) usedSources.push("điểm đến đường chuyền")

  // Include shots & located tracker actions when touch points aren't comprehensive
  if (memberPointCount < 40) {
    let shotCount = 0
    for (const s of d.shots) {
      recordPoint({ x: s.x, y: s.y }, s.side, shortPlayerName(s.player), 1)
      shotCount++
    }
    if (shotCount > 0) usedSources.push("vị trí dứt điểm")

    let trackerCount = 0
    for (const ev of d.tracker ?? []) {
      if (!ev.side) continue
      if (ev.start) {
        recordPoint(ev.start, ev.side, ev.player ? shortPlayerName(ev.player) : undefined, 1)
        trackerCount++
      }
      for (const st of ev.buildup?.steps ?? []) {
        if (st.side && st.start) {
          recordPoint(st.start, st.side, st.player ? shortPlayerName(st.player) : undefined, 1)
          trackerCount++
        }
      }
    }
    if (trackerCount > 0) usedSources.push("diễn biến có tọa độ")
  }

  let homeZones = 0,
    contestedZones = 0,
    awayZones = 0,
    emptyZones = 0,
    homeEvents = 0,
    awayEvents = 0

  const topName = (m: Map<string, number>) =>
    Array.from(m.entries()).sort((a, b) => b[1] - a[1])[0]?.[0]

  const grid: DominanceZone[][] = counts.map((rowArr, row) =>
    rowArr.map((cell, col) => {
      const homeCount = Math.round(cell.home)
      const awayCount = Math.round(cell.away)
      const total = homeCount + awayCount
      homeEvents += homeCount
      awayEvents += awayCount
      const homeShare = total === 0 ? 0.5 : homeCount / total
      const control: ZoneControl =
        total === 0 ? "empty" : homeShare >= 0.58 ? "home" : homeShare <= 0.42 ? "away" : "contested"
      if (control === "home") homeZones++
      else if (control === "away") awayZones++
      else if (control === "contested") contestedZones++
      else emptyZones++

      return {
        row,
        col,
        key: row + "-" + col,
        label: ROW_LABELS[row] + " · " + COL_LABELS[col],
        homeCount,
        awayCount,
        total,
        homeShare: Number(homeShare.toFixed(3)),
        control,
        topHomePlayer: topName(cell.homePlayers),
        topAwayPlayer: topName(cell.awayPlayers),
      }
    }),
  )

  const zones = grid.flat()
  const totalEvents = homeEvents + awayEvents

  const thirdCalc = (
    key: ThirdDominance["key"],
    label: string,
    subtitle: string,
    cols: number[],
  ): ThirdDominance => {
    let h = 0,
      a = 0
    for (const z of zones) {
      if (cols.includes(z.col)) {
        h += z.homeCount
        a += z.awayCount
      }
    }
    const tot = h + a
    const homePct = tot === 0 ? 50 : Math.round((h / tot) * 100)
    return {
      key,
      label,
      subtitle,
      homeCount: h,
      awayCount: a,
      homePct,
      awayPct: tot === 0 ? 50 : 100 - homePct,
    }
  }

  const thirds: ThirdDominance[] = [
    thirdCalc("homeThird", "1/3 Sân nhà", "Phòng ngự " + d.match.home.name, [0, 1]),
    thirdCalc("midThird", "Trung tuyến", "Khu vực tranh chấp giữa sân", [2, 3]),
    thirdCalc("finalThird", "1/3 Cuối sân", "Tấn công " + d.match.home.name, [4, 5]),
  ]

  const providerTag = d.heatSource?.split("·").at(-1)?.trim() ?? d.shotSource ?? d.match.source
  const sourceLabel =
    totalEvents > 0
      ? "Bản đồ 24 vùng (6×4) từ " +
        totalEvents +
        " hành động có tọa độ (" +
        usedSources.join(", ") +
        ") · " +
        providerTag
      : "Chưa có dữ liệu tọa độ không gian cho hai đội"

  return {
    grid,
    zones,
    homeZones,
    contestedZones,
    awayZones,
    emptyZones,
    homeEvents,
    awayEvents,
    totalEvents,
    thirds,
    sourceLabel,
  }
}

export type ShotZoneKey = "sixYard" | "penaltyBox" | "outsideBox"

export type EnrichedShot = Shot & {
  key: string
  zone: ShotZoneKey
  zoneLabel: string
  onTarget: boolean
  bigChance: boolean
  effectiveXg: number
  xgEstimated: boolean
  distanceMeters: number
  pitchX: number
  pitchY: number
}

export type ZoneShotSummary = {
  key: ShotZoneKey
  label: string
  shots: number
  goals: number
  xg: number
  sharePct: number
}

export type CumulativeXgPoint = {
  minute: number
  xg: number
  goal?: boolean
  player?: string
  shotXg?: number
}

export type ShotMetricRow = {
  label: string
  homeText: string
  awayText: string
  homeValue: number
  awayValue: number
}

export type ShotComparisonReport = {
  shots: EnrichedShot[]
  hasRecordedXg: boolean
  endMinute: number
  zones: Record<Side, ZoneShotSummary[]>
  timeline: Record<Side, CumulativeXgPoint[]>
  metrics: ShotMetricRow[]
  avgDistance: Record<Side, number>
  sourceLabel: string
}

export function classifyShotZone(p: Point): { key: ShotZoneKey; label: string } {
  if (p.x >= 94.2 && p.y >= 36.5 && p.y <= 63.5) {
    return { key: "sixYard", label: "Khu 5m50" }
  }
  if (p.x >= 84.0 && p.y >= 20.3 && p.y <= 79.7) {
    return { key: "penaltyBox", label: "Trong vòng cấm" }
  }
  return { key: "outsideBox", label: "Ngoài vòng cấm" }
}

function geometricXgFallback(p: Point): number {
  const dx = Math.max(1, ((100 - p.x) / 100) * 105)
  const dy = (Math.abs(p.y - 50) / 100) * 68
  const dist = Math.hypot(dx, dy)
  const goalWidth = 7.32
  const angle = Math.atan2(goalWidth * dx, dx * dx + dy * dy - (goalWidth / 2) ** 2)
  const raw = 0.72 * Math.exp(-0.115 * dist) * clamp(Math.abs(angle) / 1.1, 0.18, 1.25)
  return Number(clamp(raw, 0.02, 0.76).toFixed(3))
}

export function buildShotComparison(d: Detail): ShotComparisonReport {
  const endMinute = Math.max(90, matchEndMinute(d) || 90)
  const hasRecordedXg = d.shots.some((s) => s.xg != null)
  const sorted = [...d.shots].sort((a, b) => a.minute - b.minute)

  const shots: EnrichedShot[] = sorted.map((s, idx) => {
    const z = classifyShotZone(s)
    const phys = toPhysicalPitch(s, s.side)
    const dxMeters = ((100 - clamp(s.x, 0, 100)) / 100) * 105
    const dyMeters = ((clamp(s.y, 0, 100) - 50) / 100) * 68
    const distanceMeters = Number(Math.hypot(dxMeters, dyMeters).toFixed(1))
    const xgEstimated = s.xg == null
    const effectiveXg = s.xg ?? geometricXgFallback(s)
    const onTarget = isShotOnTarget(s)
    const bigChance = effectiveXg >= 0.3

    return {
      ...s,
      key: s.side + "-" + s.minute + "-" + idx,
      zone: z.key,
      zoneLabel: z.label,
      onTarget,
      bigChance,
      effectiveXg,
      xgEstimated,
      distanceMeters,
      pitchX: phys.x,
      pitchY: phys.y,
    }
  })

  const zoneDefs: { key: ShotZoneKey; label: string }[] = [
    { key: "sixYard", label: "Khu 5m50" },
    { key: "penaltyBox", label: "Trong vòng cấm" },
    { key: "outsideBox", label: "Ngoài vòng cấm" },
  ]

  const buildZones = (side: Side): ZoneShotSummary[] => {
    const sideShots = shots.filter((s) => s.side === side)
    const tot = sideShots.length || 1
    return zoneDefs.map((zd) => {
      const bucket = sideShots.filter((s) => s.zone === zd.key)
      return {
        key: zd.key,
        label: zd.label,
        shots: bucket.length,
        goals: bucket.filter((s) => s.goal).length,
        xg: Number(bucket.reduce((acc, s) => acc + s.effectiveXg, 0).toFixed(2)),
        sharePct: sideShots.length ? Math.round((bucket.length / tot) * 100) : 0,
      }
    })
  }

  const buildTimeline = (side: Side): CumulativeXgPoint[] => {
    const sideShots = shots.filter((s) => s.side === side)
    const pts: CumulativeXgPoint[] = [{ minute: 0, xg: 0 }]
    let cum = 0
    for (const s of sideShots) {
      const m = clamp(s.minute, 1, endMinute)
      pts.push({ minute: m, xg: Number(cum.toFixed(3)) })
      cum += s.effectiveXg
      pts.push({
        minute: m,
        xg: Number(cum.toFixed(3)),
        goal: s.goal,
        player: s.player,
        shotXg: s.effectiveXg,
      })
    }
    pts.push({ minute: endMinute, xg: Number(cum.toFixed(3)) })
    return pts
  }

  const boxStat = (pattern: RegExp) => d.stats.find((st) => pattern.test(st.name))
  const statShots = boxStat(/^shots$|^total shots$/i)
  const statOnTarget = boxStat(/shots on target/i)
  const statXg = boxStat(/expected goals|\bxg\b/i)

  const sideStats = (side: Side) => {
    const sideShots = shots.filter((s) => s.side === side)
    const totalShots = sideShots.length || (statShots?.[side] ?? 0)
    const onTarget =
      statOnTarget?.[side] != null
        ? Math.max(statOnTarget[side], sideShots.filter((s) => s.onTarget).length)
        : sideShots.filter((s) => s.onTarget).length
    const sumXg = sideShots.reduce((acc, s) => acc + s.effectiveXg, 0)
    const totalXg = Number((hasRecordedXg ? sumXg : (statXg?.[side] ?? sumXg)).toFixed(2))
    const xgPerShot = totalShots > 0 ? Number((totalXg / totalShots).toFixed(2)) : 0
    const bigChances = sideShots.filter((s) => s.bigChance).length
    const goalsFromShots = sideShots.filter((s) => s.goal).length
    const matchGoals = side === "home" ? (d.match.h ?? goalsFromShots) : (d.match.a ?? goalsFromShots)
    const goals = Math.max(goalsFromShots, matchGoals)
    const conversionPct = totalShots > 0 ? clamp(Math.round((goals / totalShots) * 100), 0, 100) : 0
    const avgDist = sideShots.length
      ? Number((sideShots.reduce((a, s) => a + s.distanceMeters, 0) / sideShots.length).toFixed(1))
      : 0
    return { totalShots, onTarget, totalXg, xgPerShot, bigChances, conversionPct, avgDist }
  }

  const h = sideStats("home")
  const a = sideStats("away")

  const xgSuffix = !hasRecordedXg && shots.length > 0 && !statXg ? "*" : ""
  const metrics: ShotMetricRow[] = [
    {
      label: "Tổng sút",
      homeText: String(h.totalShots),
      awayText: String(a.totalShots),
      homeValue: h.totalShots,
      awayValue: a.totalShots,
    },
    {
      label: "Trúng đích",
      homeText: String(h.onTarget),
      awayText: String(a.onTarget),
      homeValue: h.onTarget,
      awayValue: a.onTarget,
    },
    {
      label: "Tổng xG",
      homeText: h.totalXg.toFixed(2) + xgSuffix,
      awayText: a.totalXg.toFixed(2) + xgSuffix,
      homeValue: h.totalXg,
      awayValue: a.totalXg,
    },
    {
      label: "xG/cú sút",
      homeText: h.xgPerShot.toFixed(2) + xgSuffix,
      awayText: a.xgPerShot.toFixed(2) + xgSuffix,
      homeValue: h.xgPerShot,
      awayValue: a.xgPerShot,
    },
    {
      label: "Cơ hội lớn xG ≥ 0.30",
      homeText: String(h.bigChances),
      awayText: String(a.bigChances),
      homeValue: h.bigChances,
      awayValue: a.bigChances,
    },
    {
      label: "Tỉ lệ ghi bàn",
      homeText: h.conversionPct + "%",
      awayText: a.conversionPct + "%",
      homeValue: h.conversionPct,
      awayValue: a.conversionPct,
    },
  ]

  const sourceLabel = !shots.length
    ? statShots
      ? "Thống kê tổng hợp trận đấu · " + d.match.source + " (chưa có tọa độ từng cú sút)"
      : "Chưa có dữ liệu dứt điểm cho trận đấu này"
    : hasRecordedXg
      ? (d.shotSource ?? d.match.source) +
        " · " +
        shots.length +
        " cú dứt điểm có tọa độ & xG ghi nhận"
      : (d.shotSource ?? d.match.source) +
        " · " +
        shots.length +
        " cú dứt điểm có tọa độ (*xG ước tính từ góc & cự ly sút)"

  return {
    shots,
    hasRecordedXg,
    endMinute,
    zones: {
      home: buildZones("home"),
      away: buildZones("away"),
    },
    timeline: {
      home: buildTimeline("home"),
      away: buildTimeline("away"),
    },
    metrics,
    avgDistance: {
      home: h.avgDist,
      away: a.avgDist,
    },
    sourceLabel,
  }
}
