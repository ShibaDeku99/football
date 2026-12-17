import type { Result } from "./forecast-history"

const dayMs = 86400000
const club = () => ({
  elo: 0,
  games: 0,
  goals: 0,
  against: 0,
  weight: 0,
  recent: 0,
  form: 0,
  venue: 0,
  atVenue: 0,
  last: 0,
})

// Rolling two-year samples. Same-day matches are excluded even if this runs after full time.
export function features(games: Result[], day: string, home: string, away: string) {
  const cutoff = Date.parse(day)
  const teams = new Map<string, ReturnType<typeof club>>()
  const obtain = (id: string) => {
    const t = teams.get(id) ?? club()
    teams.set(id, t)
    return t
  }
  let goals = 0,
    count = 0,
    through = ""
  const seen = new Set<string>()
  for (const g of games) {
    if (g.day >= day || seen.has(g.id)) continue
    const age = (cutoff - Date.parse(g.day)) / dayMs
    if (age > 730) continue
    seen.add(g.id)
    through = g.day
    const h = obtain(g.home),
      a = obtain(g.away)
    const margin = g.h - g.a
    const expected = 1 / (1 + 10 ** ((a.elo - h.elo - 55) / 400))
    const delta = 22 * (Math.sign(margin) * 0.5 + 0.5 - expected) * Math.sqrt(Math.max(1, Math.abs(margin)))
    h.elo += delta
    a.elo -= delta
    const w = Math.exp(-age / 215),
      recent = Math.exp(-age / 55)
    goals += g.h + g.a
    count++
    for (const [team, gf, ga, venue] of [
      [h, g.h, g.a, g.home === home],
      [a, g.a, g.h, g.away === away],
    ] as const) {
      team.games++
      team.goals += w * gf
      team.against += w * ga
      team.weight += w
      team.recent += recent
      team.form += recent * (gf - ga)
      team.last = age
      if (venue) {
        team.venue += w * (gf - ga)
        team.atVenue += w
      }
    }
  }
  if (!through || cutoff - Date.parse(through) > 135 * dayMs) return
  const mean = goals / (2 * count)
  function strength(t: ReturnType<typeof club>) {
    return [
      t.elo / 200,
      (t.goals - t.weight * mean) / (t.weight + 6),
      (t.against - t.weight * mean) / (t.weight + 6),
      t.form / (t.recent + 4),
      t.venue / (t.atVenue + 5),
      Number(!t.games || t.last > 150),
      Math.min(1, t.last / 7),
    ]
  }
  const h = obtain(home),
    a = obtain(away)
  const fh = strength(h),
    fa = strength(a)
  return { home: [1, 1, mean, ...fh, ...fa], away: [1, 0, mean, ...fa, ...fh], through, count }
}

export function goalRate(params: number[], x: number[]) {
  const logRate = params.reduce((sum, p, i) => sum + p * x[i], 0)
  return Math.max(0.18, Math.min(4.5, Math.exp(logRate)))
}
