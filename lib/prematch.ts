import { sides, type Side } from "./models"

export const windows = { "5": "5 trận", "10": "10 trận", venue: "Sân nhà / khách", season: "Cả mùa" } as const
export type WindowKey = keyof typeof windows
export const indicators = {
  xg: "xG tạo ra",
  xga: "xGA phải nhận",
  npxg: "xG không penalty",
  npxga: "xGA không penalty",
  set: "xG bóng chết",
  setAgainst: "xGA bóng chết",
  box: "Sút trong vòng cấm",
  wins: "Đoạt bóng ở ⅓ cuối",
  ppda: "PPDA",
  opposition: "Điểm/trận của đối thủ",
  goals: "Bàn thắng",
  conceded: "Bàn thua",
}
export type Indicator = keyof typeof indicators
export type PreviousGame = {
  id: string
  day: string
  home: boolean
  current: boolean
  opponent: string
  source?: "ESPN" | "xGMind"
} & Partial<Record<Indicator, number>>
export type PressureCounts = Record<string, { passes: number; actions: number }>
export type PressingMap = Record<Side, PressureCounts>
export type TeamAnalysis = {
  name: string
  games: PreviousGame[]
  days?: number
  squad?: { missing: string[]; doubtful: string[]; probable: boolean; changes?: number; formation?: string }
}
export type PreMatch = Record<Side, TeamAnalysis>
export function selectedGames(games: PreviousGame[], side: Side, range: WindowKey) {
  if (range === "season") return games.filter((g) => g.current)
  if (range === "venue") return games.filter((g) => g.current && g.home === (side === "home"))
  return games.slice(0, Number(range))
}
export function average(games: PreviousGame[], key: Indicator, press?: PressureCounts) {
  if (key === "ppda") {
    let passes = 0,
      actions = 0,
      n = 0
    for (const g of games) {
      const data = press?.[g.id]
      if (!data) continue
      n++
      passes += data.passes
      actions += data.actions
    }
    return actions ? { value: passes / actions, n } : undefined
  }
  const values = games.flatMap((g) => (g[key] == null ? [] : [g[key]]))
  return values.length
    ? { value: values.reduce((s, v) => s + v, 0) / values.length, n: values.length }
    : undefined
}
export const fmt = (v: number) => v.toFixed(2).replace(".", ",")
export function insights(data: PreMatch, range: WindowKey, press?: PressingMap) {
  const notes: string[] = []
  for (const side of sides) {
    const other = side === "home" ? "away" : "home"
    const team = data[side],
      opponent = data[other]
    const group = selectedGames(team.games, side, range),
      rivals = selectedGames(opponent.games, other, range)
    const pick = (games: PreviousGame[], key: Indicator) => {
      const a = average(games, key)
      return a && a.n >= 3 ? a.value : undefined
    }
    const gf = pick(group, "xg"),
      ga = pick(rivals, "xga"),
      season = pick(selectedGames(team.games, side, "season"), "xg")
    if (gf != null && ga != null) {
      const delta =
        season != null && range !== "season" && Math.abs(gf - season) >= 0.01
          ? ` (${gf > season ? "cao" : "thấp"} hơn trung bình mùa ${fmt(Math.abs(gf - season))})`
          : ""
      notes.push(`${team.name} tạo ${fmt(gf)} xG/trận${delta}. ${opponent.name} chịu ${fmt(ga)} xGA/trận.`)
    } else if (gf == null) {
      const box = pick(group, "box")
      if (box != null)
        notes.push(
          `${team.name} có ${fmt(box)} cú sút trong vòng cấm mỗi trận. Chưa đủ xG để đánh giá chất lượng các cú sút.`,
        )
    }
    const clean = group.filter((g) => g.conceded === 0 && g.xga != null)
    const exposed = clean.filter((g) => g.xga! >= 1)
    if (exposed.length >= 2 && pick(group, "xga") != null)
      notes.push(
        `${team.name} vẫn để đối thủ tạo ít nhất 1 xG trong ${exposed.length}/${clean.length} trận giữ sạch lưới có dữ liệu xGA.`,
      )
    const atk = pick(group, "set"),
      def = pick(rivals, "setAgainst")
    const otherAtk = pick(rivals, "set"),
      otherDef = pick(group, "setAgainst")
    if (
      atk != null &&
      def != null &&
      otherAtk != null &&
      otherDef != null &&
      atk > otherAtk &&
      def > otherDef &&
      fmt(atk) !== fmt(otherAtk) &&
      fmt(def) !== fmt(otherDef)
    ) {
      notes.push(
        `Bóng chết có thể là lợi thế của ${team.name}. Đội tạo ${fmt(atk)} xG/trận từ bóng chết, còn ${opponent.name} chịu ${fmt(def)} xGA/trận. Ở chiều ngược lại, hai con số lần lượt là ${fmt(otherAtk)} và ${fmt(otherDef)}.`,
      )
    }
  }
  const pressure = press && pressureNote(data, range, press)
  if (pressure) notes.push(pressure)
  return notes
}

export function pressureNote(data: PreMatch, range: WindowKey, press: PressingMap) {
  const intensity = sides.flatMap((side) => {
    const team = data[side]
    const measured = selectedGames(team.games, side, range).filter((g) => press[side][g.id] && g.wins != null)
    const p = average(measured, "ppda", press[side]),
      w = average(measured, "wins")
    if (!p || !w || measured.length < 3) return []
    return [{ name: team.name, ppda: p.value, wins: w.value, n: measured.length }]
  })
  const [a, b] = intensity.sort((a, b) => a.ppda - b.ppda)
  if (b && fmt(a.ppda) !== fmt(b.ppda)) {
    const edge =
      a.wins.toFixed(1) === b.wins.toFixed(1) ? "xấp xỉ nhau" : a.wins > b.wins ? "cao hơn" : "thấp hơn"
    const sample = a.n === b.n ? `${a.n} trận mỗi đội` : `${a.n} và ${b.n} trận tương ứng`
    return `${a.name} có PPDA thấp hơn ${b.name} (${fmt(a.ppda)} so với ${fmt(b.ppda)}). Số lần đoạt bóng ở ⅓ cuối sân mỗi trận ${edge} (${fmt(a.wins)} so với ${fmt(b.wins)}). Mẫu có đủ hai chỉ số gồm ${sample}.`
  }
}
