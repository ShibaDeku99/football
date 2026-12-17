import { z } from "zod"
import { norm } from "../models"
import { cache, numeric, request } from "./cache"
import type { Result } from "./forecast-history"

// xGMind historical archive, CC BY 4.0. https://github.com/ddzyx/xgmind-football-xg-dataset
export const archiveUrl =
  "https://raw.githubusercontent.com/ddzyx/xgmind-football-xg-dataset/main/data/european_football_xg_matches.csv"
const leagues: Record<string, string> = {
  "Premier League|England": "eng.1",
  "La Liga|Spain": "esp.1",
  "Serie A|Italy": "ita.1",
  "Bundesliga|Germany": "ger.1",
  "Ligue 1|France": "fra.1",
}
const aliases: Record<string, string> = {
  ipswich: "Ipswich Town",
  bournemouth: "AFC Bournemouth",
  brighton: "Brighton & Hove Albion",
  newcastle: "Newcastle United",
  leeds: "Leeds United",
  tottenham: "Tottenham Hotspur",
  coventry: "Coventry City",
  westham: "West Ham United",
  wolves: "Wolverhampton Wanderers",
  leicester: "Leicester City",
  sheffieldutd: "Sheffield United",
  luton: "Luton Town",
  deportivolacoruna: "Deportivo",
  oviedo: "Real Oviedo",
  valladolid: "Real Valladolid",
  granadacf: "Granada",
  inter: "Internazionale",
  "1899hoffenheim": "TSG Hoffenheim",
  fcschalke04: "Schalke 04",
  unionberlin: "1. FC Union Berlin",
  "1fckoln": "FC Cologne",
  fsvmainz05: "Mainz",
  bayernmunchen: "Bayern Munich",
  hamburgersv: "Hamburg SV",
  fcstpauli: "St. Pauli",
  "1fcheidenheim": "1. FC Heidenheim 1846",
  herthabsc: "Hertha Berlin",
  monaco: "AS Monaco",
  lehavre: "Le Havre AC",
  stadebrestois29: "Brest",
  rennes: "Stade Rennais",
  estactroyes: "Troyes",
  auxerre: "AJ Auxerre",
  reims: "Stade de Reims",
  ajaccio: "AC Ajaccio",
}
const rowSchema = z.tuple([
  z.iso.date(),
  z.string().min(1),
  z.string().min(1),
  numeric,
  numeric,
  numeric,
  numeric,
])
type Archive = Record<string, { home: number; away: number } | null>
function key(code: string, day: string, home: string, away: string, h: number, a: number) {
  return [code, day, norm(home), norm(away), h, a].join("|")
}
export function parseArchive(csv: string) {
  const rows = csv.trim().split(/\r?\n/)
  const columns = rows.shift()?.split(",")
  if (columns?.[13] !== "xg_home" || columns[14] !== "xg_away") throw Error("Invalid xG archive")
  const index: Archive = {}
  for (const line of rows) {
    const r = line.split(",")
    const league = leagues[r[4] + "|" + r[5]]
    if (!league || r.length !== columns.length || line.includes('"')) continue
    const parsed = rowSchema.safeParse([r[1], r[7], r[8], r[9], r[10], r[13], r[14]])
    if (!parsed.success) continue
    const [day, home, away, h, a, hx, ax] = parsed.data
    if (hx < 0 || ax < 0 || hx + ax === 0) continue
    const id = key(league, day, aliases[norm(home)] ?? home, aliases[norm(away)] ?? away, h, a)
    index[id] = id in index ? null : { home: hx, away: ax }
  }
  return index
}
export function archivedXg(index: Archive, code: string, game: Result, cutoff: string) {
  if (!game.homeName || !game.awayName || Date.parse(cutoff) - Date.parse(game.day) < 31 * 86400000) return
  return index[key(code, game.day, game.homeName, game.awayName, game.h, game.a)] ?? undefined
}
export function archive() {
  return cache("xg-archive", 43200, async () => parseArchive(await (await request(archiveUrl, 10000)).text()))
}
