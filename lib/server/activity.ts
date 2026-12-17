import type { Detail, Side } from "../models"

export type Attack = { time: string; side: Side; kind: "shot" | "corner" }

function minute(clock: string) {
  const parts = clock.match(/^(\d{1,3})(?:['′]?\s*\+\s*(\d{1,2}))?/)
  if (!parts) return
  const base = Math.max(1, Number(parts[1]))
  if (base > 120) return
  return { base, added: Number(parts[2] ?? 0) }
}

// Keep both teams' activity even when the five-minute totals cancel out.
export function recordActivity(d: Detail, attacks: Attack[], source: string, clock?: string) {
  const events = attacks.flatMap((a) => {
    const t = minute(a.time)
    return t ? [{ ...t, side: a.side, kind: a.kind }] : []
  })
  if (!events.length || events.length <= (d.activity?.events ?? 0)) return
  const live = d.match.status === "live"
  const now = minute(clock ?? "") ?? minute(d.match.clock)
  const stop = Math.max(
    live ? (now?.base ?? (/^HT/i.test(d.match.clock) ? 45 : 0)) : 90,
    ...events.map((e) => e.base),
  )
  const added = new Map<number, number>()
  for (const t of [...events, now]) {
    if (t?.added) added.set(t.base, Math.max(t.added, added.get(t.base) ?? 0))
  }
  const times: string[] = []
  const offsets: number[] = []
  for (let i = 1; i <= stop; i++) {
    offsets[i] = times.length
    times.push(i + "′")
    for (let j = 1; j <= (added.get(i) ?? 0); j++) times.push(i + "+" + j + "′")
  }
  const home = times.map(() => 0),
    away = times.map(() => 0)
  for (const e of events) {
    const series = e.side === "home" ? home : away
    const start = offsets[e.base] + e.added
    for (let i = start; i < Math.min(start + 5, times.length); i++) series[i]++
  }
  const hasCorners = events.some((e) => e.kind === "corner")
  const hasShots = events.some((e) => e.kind === "shot")
  const label = hasShots ? (hasCorners ? "Shots and corners" : "Shots") : "Corners"
  const partial = d.stats.some((s) => {
    const kind = s.name === "Shots" ? "shot" : s.name === "Corners" ? "corner" : undefined
    return (
      kind &&
      (["home", "away"] as const).some(
        (side) => events.filter((e) => e.kind === kind && e.side === side).length !== s[side],
      )
    )
  })
  d.activity = { home, away, events: events.length }
  d.momentum = home.map((value, i) => value - away[i])
  d.momentumTimes = times
  d.momentumSource =
    label + " over the previous five minutes · " + source + (partial ? " · Partial feed" : "")
}
