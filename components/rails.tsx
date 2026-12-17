"use client"
import Link from "next/link"
import { useState } from "react"
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Globe2, Trophy, Zap } from "lucide-react"
import { motion } from "framer-motion"
import leagues from "@/lib/leagues.json"
import type { Detail, Match, Table } from "@/lib/models"
import { href, useData, usePrefs } from "./store"
import { Crest, Empty, Follow, Live, Score, Skeleton, localTime, shortDate } from "./ui"

const flags: Record<string, string> = {
  England: "gb-eng",
  Spain: "es",
  Italy: "it",
  Germany: "de",
  France: "fr",
  USA: "us",
  "Saudi Arabia": "sa",
  Portugal: "pt",
  Türkiye: "tr",
  Netherlands: "nl",
  Argentina: "ar",
  Australia: "au",
  Japan: "jp",
  Belgium: "be",
  Brazil: "br",
  India: "in",
  Greece: "gr",
  "South Africa": "za",
  Scotland: "gb-sct",
  Mexico: "mx",
  Colombia: "co",
  Honduras: "hn",
  "Costa Rica": "cr",
  Bolivia: "bo",
  Europe: "eu",
}
export function Flag({ country }: { country: string }) {
  return flags[country] ? (
    <img className="flag" alt="" width="20" height="15" src={"/flags/" + flags[country] + ".svg"} />
  ) : (
    <Globe2 size={18} className="muted" />
  )
}
export function LeagueRail() {
  return (
    <section className="panel left-panel">
      <div className="panel-head">
        <Trophy className="accent" size={17} />
        <h2>Top leagues</h2>
      </div>
      {leagues.slice(0, 7).map((l) => (
        <div className="league-entry" key={l.id}>
          <Link href={"/league/" + l.id} prefetch={false}>
            <Crest item={l} kind="league" size={23} />
            {l.name}
          </Link>
          <Follow kind="league" item={l} />
        </div>
      ))}
      <Link className="panel-foot" href="/leagues">
        All leagues
        <ArrowRight size={15} />
      </Link>
    </section>
  )
}
export function Countries({
  games,
  selected,
  choose,
}: {
  games: Match[]
  selected: string
  choose: (country: string) => void
}) {
  const countries = Array.from(new Set(games.map((m) => m.league.country).filter(Boolean))).sort()
  if (!countries.length) return null
  return (
    <section className="panel left-panel countries">
      <div className="panel-head">
        <Globe2 size={17} className="accent" />
        <h2>Countries</h2>
      </div>
      {countries.map((c) => (
        <button key={c} aria-pressed={c === selected} onClick={() => choose(c === selected ? "" : c)}>
          <Flag country={c} />
          {c}
          <span>{games.filter((m) => m.league.country === c).length}</span>
        </button>
      ))}
    </section>
  )
}
export function MiniTable({ initial = "eng.1" }: { initial?: string }) {
  const [code, setCode] = useState(initial)
  const options = leagues.filter((l) =>
    ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "ned.1", "por.1", "ksa.1"].includes(l.id),
  )
  const active = options.find((l) => l.id === code) ?? options[0]
  const q = useData<Table>("standings?id=" + active.id, 180000)
  return (
    <section className="panel compact-table">
      <div className="panel-head">
        <h2>Standings</h2>
        <label className="league-select">
          <Crest size={18} item={active} />
          {active.name}
          <ChevronDown size={13} />
          <select value={active.id} aria-label="Standings league" onChange={(e) => setCode(e.target.value)}>
            {options.map((l) => (
              <option value={l.id} key={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {q.isPending ? (
        <Skeleton rows={5} />
      ) : !q.data?.rows.length ? (
        <Empty retry={q.refetch}>Standings unavailable.</Empty>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Team</th>
              <th>P</th>
              <th>GD</th>
              <th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {q.data.rows.slice(0, 6).map((r) => (
              <tr key={r.team.id}>
                <td>{r.rank}</td>
                <td>
                  <Link href={href("team", r.team)} prefetch={false}>
                    <Crest item={r.team} size={19} />
                    <span>{r.team.name}</span>
                  </Link>
                </td>
                <td>{r.played}</td>
                <td>
                  {r.gd > 0 ? "+" : ""}
                  {r.gd}
                </td>
                <td>{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Link className="panel-foot" href={"/league/" + active.id}>
        Full standings <ArrowRight size={15} />
      </Link>
    </section>
  )
}
function Spotlight({ m }: { m: Match }) {
  const twelve = usePrefs((s) => s.twelve)
  const q = useData<Pick<Detail, "stats">>(
    "preview?id=" + m.id,
    m.status === "live" ? 30000 : undefined,
    m.status === "live" || m.status === "finished",
  )
  const stats = q.data?.stats
    .filter((s) =>
      ["Possession", "Shots", "Shots on target", "Ball possession", "Total shots"].includes(s.name),
    )
    .slice(0, 3)
  return (
    <motion.div key={m.id} initial={{ opacity: 0.55 }} animate={{ opacity: 1 }}>
      <Link href={"/match/" + m.id} prefetch={false} className="spotlight">
        <span className="spot-league">
          <Crest kind="league" item={m.league} size={17} />
          {m.league.name}
        </span>
        <span className="versus">
          <span>
            <Crest item={m.home} size={58} />
            {m.home.name}
          </span>
          <span>
            {m.status === "live" ? <Live>{m.clock}</Live> : <small>{m.clock || shortDate(m.date)}</small>}
            <Score m={m} big />
          </span>
          <span>
            <Crest item={m.away} size={58} />
            {m.away.name}
          </span>
        </span>
      </Link>
      {stats?.length ? (
        <div className="spot-stats">
          {stats.map((s) => (
            <div key={s.name}>
              <b>
                {s.home}
                {s.percent ? "%" : ""}
              </b>
              <span>{s.name}</span>
              <b>
                {s.away}
                {s.percent ? "%" : ""}
              </b>
            </div>
          ))}
        </div>
      ) : m.status === "scheduled" ? (
        <div className="spot-time">
          {shortDate(m.date)} · {localTime(m.date, twelve)}
          {m.venue ? " · " + m.venue : ""}
        </div>
      ) : q.isPending ? (
        <Skeleton rows={2} />
      ) : null}
      <Link className="panel-foot" href={"/match/" + m.id}>
        Match details
        <ArrowRight size={15} />
      </Link>
    </motion.div>
  )
}
export function Featured({ games }: { games: Match[] }) {
  const [i, set] = useState(0)
  const list = games.filter((m) => m.status !== "other").slice(0, 8)
  if (!list.length) return null
  const index = i % list.length
  return (
    <section className="panel featured">
      <div className="panel-head">
        <Zap size={17} className="accent" fill="currentColor" />
        <h2>Featured match</h2>
        {list.length > 1 && (
          <div className="ml-auto flex gap-1">
            <button
              className="icon"
              aria-label="Previous featured match"
              onClick={() => set((index + list.length - 1) % list.length)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              className="icon"
              aria-label="Next featured match"
              onClick={() => set((index + 1) % list.length)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>
      <Spotlight m={list[index]} />
    </section>
  )
}
