export type Kind = "team" | "league" | "player" | "match"
export type Entity = { id: string; name: string; logo?: string; note?: string; teamId?: string }
export type Favorite = Entity & { kind: Kind }
export type League = Entity & { country: string; uid?: string }
export type Team = Entity & { color?: string; abbr?: string; form?: string }
export type Source = "Sofascore" | "FotMob" | "ESPN"
export type Match = {
  id: string
  date: string
  league: League
  home: Team
  away: Team
  status: "live" | "finished" | "scheduled" | "other"
  clock: string
  h?: number
  a?: number
  venue?: string
  round?: string
  season?: number
  source: Source
}
export type Board = { matches: Match[]; sources: Source[]; incomplete: boolean; updated: number }
export type Side = "home" | "away"
export type Stat = { name: string; home: number; away: number; percent?: boolean }
export type Point = { x: number; y: number }
export type TrackerAction = {
  id: string
  time: string
  side?: Side
  playerId?: string
  player?: string
  kind: "goal" | "shot" | "corner" | "yellow" | "red" | "sub" | "var" | "penalty" | "play" | "period"
  title: string
  text: string
  start?: Point
  end?: Point
  passes?: { start: Point; end: Point }[]
  score?: [number, number]
  xg?: number
}
export type GoalSequence = {
  source: "ESPN" | "365Scores" | "Bzzoiro"
  assistOnly?: boolean
  phase?: string
  assist?: string
  steps: TrackerAction[]
}
export type TrackerEvent = TrackerAction & { buildup?: GoalSequence }
export type PassEvent = {
  id?: string
  side: Side
  minute: number
  time?: string
  kind: "pass" | "cross"
  playerId?: string
  player?: string
  toId?: string
  to?: string
  completed: boolean
  start: Point
  end: Point
}
export type Shot = Point & {
  side: Side
  player: string
  playerId?: string
  goal: boolean
  minute: number
  xg?: number
  result: string
}
export type Play = {
  side?: Side
  playerId?: string
  outId?: string
  time: string
  title: string
  detail?: string
  kind: "goal" | "red" | "yellow" | "sub"
}
export type Footballer = Entity & { number?: string; position?: string; age?: number; country?: string }
export type Member = Footballer & {
  starter: boolean
  rating?: number
  heatmap?: string
  stats: Record<string, number>
  points: Point[]
  sofaId?: string
}
export type Lineup = { formation?: string; coach?: string; members: Member[] }
export type Pressing = {
  pressures?: number
  counterpressures?: number
  passes?: number
  actions?: number
  ppda?: number
  finalThirdWins?: number
}
export type Detail = {
  match: Match
  forecast?: { home90: number; away90: number; through: string; count: number }
  tracker?: TrackerEvent[]
  trackerSource?: string
  passEvents?: PassEvent[]
  passSource?: string
  buildupPending?: boolean
  incidents: Play[]
  stats: Stat[]
  home: Lineup
  away: Lineup
  shots: Shot[]
  momentum: number[]
  momentumTimes?: string[]
  momentumSource?: string
  activity?: { home: number[]; away: number[]; events: number }
  heatSource?: string
  shotSource?: string
  lineupSource?: string
  pressing?: Record<Side, Pressing>
  meetings: Match[]
  sofaId?: string
}
export type Row = {
  team: Team
  rank: number
  played: number
  wins: number
  draws: number
  losses: number
  gf: number
  ga: number
  gd: number
  points: number
  form?: string
  group?: string
}
export type Table = { league: League; season?: string; year?: number; rows: Row[] }
export type Leader = Entity & { team: string; games: number; value: number }
export type DreamTeam = {
  week: number
  players: { name: string; short: string; club: string; position: number; points: number; logo: string }[]
}
export type Leaders = { goals: Leader[]; assists: Leader[]; best?: Member[]; dreamTeam?: DreamTeam }
export type Club = {
  team: Team
  league?: League
  venue?: string
  squad: Footballer[]
  past: Match[]
  future: Match[]
  stats: Record<string, number | string>
  season?: string
}
export type Performance = {
  id: string
  date: string
  opponent: string
  score: string
  result?: string
  rating?: number
  heatmap?: string
  touches?: number
  finalThirdWins?: number
}
export type Profile = {
  player: Footballer
  league?: League
  team?: Team
  seasons: { name: string; stats: Record<string, string | number> }[]
  games: Performance[]
  ratings: { date: string; value: number }[]
  ratingSource?: string
  heat: Point[]
  heatSource?: string
}
export const sides = ["home", "away"] as const
export type SeasonWins = {
  season: string
  games: number
  attack: { wins: number; covered: number }
  midfield: { wins: number; covered: number }
  defense: { wins: number; covered: number }
}
export function dateKey(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-")
}
export function shift(day: string, n: number) {
  const d = new Date(day + "T12:00")
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
export function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
}
export function changed(prev: Match | undefined, current: Match) {
  return (
    !!prev &&
    prev.id === current.id &&
    (prev.status === "live" || current.status === "live") &&
    ((current.h ?? 0) > (prev.h ?? 0) || (current.a ?? 0) > (prev.a ?? 0))
  )
}
