import type { Match, Row, Side } from "./models"
export function splits(rows: Row[], games: Match[], side?: Side) {
  const results = games.filter((g) => g.status === "finished" && g.h != null && g.a != null)
  const data = rows.map((r) => {
    let wins = 0,
      losses = 0,
      gf = 0,
      ga = 0,
      form = ""
    for (const g of results) {
      const home = g.home.id === r.team.id
      if (side ? g[side].id !== r.team.id : !home && g.away.id !== r.team.id) continue
      const f = home ? g.h! : g.a!,
        a = home ? g.a! : g.h!
      if (f > a) wins++
      if (f < a) losses++
      gf += f
      ga += a
      form += f > a ? "W" : f < a ? "L" : "D"
    }
    if (!side) return { ...r, form: form.slice(-5) }
    const played = form.length,
      draws = played - wins - losses
    return {
      ...r,
      form: form.slice(-5),
      played,
      wins,
      losses,
      draws,
      gf,
      ga,
      gd: gf - ga,
      points: wins * 3 + draws,
    }
  })
  if (!side) return data
  const groups = [...new Set(data.map((r) => r.group))]
  return groups.flatMap((group) =>
    data
      .filter((r) => r.group === group)
      .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf)
      .map((r, i) => ({ ...r, rank: i + 1 })),
  )
}
