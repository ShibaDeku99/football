"use client"
import { useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { Search, ChevronLeft, ChevronRight } from "lucide-react"
import leagues from "@/lib/leagues.json"
import type { DreamTeam, Match, Leaders, Table, League, Row } from "@/lib/models"
import { norm } from "@/lib/models"
import { splits } from "@/lib/standings"
import { href, useData } from "./store"
import {
  Back,
  Crest,
  Empty,
  FavoriteLink,
  Follow,
  Form,
  MatchList,
  NameLink,
  PlayerPhoto,
  Skeleton,
  Tabs,
  Unavailable,
} from "./ui"
import { LeagueRail, MiniTable } from "./rails"
type Schedule = { games: Match[]; season: string; partial: boolean }
export function Directory() {
  const [term, set] = useState("")
  const list = leagues.filter((l) => norm(l.name + " " + l.country).includes(norm(term)))
  return (
    <div className="details">
      <div className="stack">
        <h1 className="title">Leagues & cups</h1>
        <label className="panel search-entry">
          <Search size={18} />
          <input
            aria-label="Filter leagues"
            placeholder="Find a league or country"
            value={term}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <div className="panel directory">
          {list.map((l) => (
            <FavoriteLink key={l.id} item={{ ...l, kind: "league", note: l.country }} />
          ))}
        </div>
        {!list.length && <Empty>No matching leagues.</Empty>}
      </div>
      <aside className="stack">
        <MiniTable />
      </aside>
    </div>
  )
}
function StandingsRows({ rows, highlight }: { rows: Row[]; highlight?: string[] }) {
  return (
    <div className="scroll">
      <table className="standings">
        <thead>
          <tr>
            <th>#</th>
            <th>Club</th>
            <th>P</th>
            {!highlight && (
              <>
                <th>W</th>
                <th>D</th>
                <th>L</th>
                <th>GF</th>
                <th>GA</th>
              </>
            )}
            <th>GD</th>
            <th>Pts</th>
            {!highlight && <th>Last 5</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.team.id} className={highlight?.includes(r.team.id) ? "highlight" : ""}>
              <td>{r.rank}</td>
              <td>
                <Link href={href("team", r.team)} prefetch={false}>
                  <Crest item={r.team} size={22} />
                  {r.team.name}
                </Link>
              </td>
              <td>{r.played}</td>
              {!highlight && (
                <>
                  <td>{r.wins}</td>
                  <td>{r.draws}</td>
                  <td>{r.losses}</td>
                  <td>{r.gf}</td>
                  <td>{r.ga}</td>
                </>
              )}
              <td>
                {r.gd > 0 ? "+" : ""}
                {r.gd}
              </td>
              <td>
                <b>{r.points}</b>
              </td>
              {!highlight && <td>{r.form ? <Form value={r.form} /> : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Standings({ code, highlight }: { code: string; highlight?: string[] }) {
  const [tab, set] = useState("Overall")
  const query = useData<Table>("standings?id=" + code, 180000)
  const list = useData<Schedule>("fixtures?id=" + code, 180000, !highlight)
  if (query.isPending) return <Skeleton rows={8} />
  if (!query.data?.rows.length) return <Unavailable what="Standings are" retry={query.refetch} />
  const rows = highlight
    ? query.data.rows
    : splits(
        query.data.rows,
        list.data?.games ?? [],
        tab === "Home" ? "home" : tab === "Away" ? "away" : undefined,
      )
  return (
    <div className="panel">
      <div className="panel-head wrap-head">
        <h2>{query.data.season ?? "Standings"}</h2>
        {!highlight && (
          <div className="switch">
            {["Overall", "Home", "Away"].map((v) => (
              <button aria-pressed={v === tab} key={v} onClick={() => set(v)}>
                {v}
              </button>
            ))}
          </div>
        )}
      </div>
      {list.data?.partial && (
        <div className="notice">Some fixtures are missing. Form and splits may be incomplete.</div>
      )}
      {tab !== "Overall" && (!list.data?.games.length || rows.some((r) => r.team.id.startsWith("s"))) ? (
        list.isPending ? (
          <Skeleton />
        ) : (
          <Empty>Split standings are unavailable.</Empty>
        )
      ) : (
        Array.from(new Set(rows.map((r) => r.group))).map((g) => (
          <div key={g ?? "overall"}>
            {g && (
              <div className="panel-head">
                <h3>{g}</h3>
              </div>
            )}
            <StandingsRows rows={rows.filter((r) => r.group === g)} highlight={highlight} />
          </div>
        ))
      )}
    </div>
  )
}
function ScheduleList({ schedule }: { schedule: Schedule }) {
  const byRound = Object.groupBy(schedule.games, (g) => g.round ?? "Fixtures")
  const rounds = Object.keys(byRound)
  if (rounds.every((r) => /^Matchweek \d+$/.test(r)))
    rounds.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  const next = schedule.games.find((g) => g.status === "live" || g.status === "scheduled")?.round
  const [value, select] = useState("")
  const name = value || next || rounds.at(-1)
  if (!name) return <Empty>No rounds available.</Empty>
  const index = rounds.indexOf(name)
  return (
    <div className="stack">
      <div className="panel panel-head wrap-head">
        <h2>{schedule.season}</h2>
        <div className="flex items-center gap-2">
          <button
            className="icon"
            aria-label="Previous round"
            onClick={() => select(rounds[index - 1])}
            disabled={!index}
          >
            <ChevronLeft size={17} />
          </button>
          <select aria-label="Round" value={name} onChange={(e) => select(e.target.value)}>
            {rounds.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button
            className="icon"
            aria-label="Next round"
            onClick={() => select(rounds[index + 1])}
            disabled={index === rounds.length - 1}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      {schedule.partial && <div className="notice">Part of the season schedule is unavailable.</div>}
      <MatchList games={byRound[name] ?? []} />
      {/^Matchweek|^Fixture group/.test(name) && (
        <div className="source">
          Grouped from the fixture list. Rescheduled matches can differ from official rounds.
        </div>
      )}
    </div>
  )
}
function Fixtures({ code }: { code: string }) {
  const q = useData<Schedule>("fixtures?id=" + code, 180000)
  if (q.isPending) return <Skeleton />
  return q.data?.games.length ? (
    <ScheduleList schedule={q.data} />
  ) : (
    <Unavailable what="Fixtures are" retry={q.refetch} />
  )
}
function WeeklyXI({ team }: { team: DreamTeam }) {
  const lines = [1, 2, 3, 4].map((i) => team.players.filter((p) => p.position === i))
  const formation = lines
    .slice(1)
    .map((line) => line.length)
    .join("-")
  return (
    <section className="panel weekly" aria-label="Team of the week">
      <div className="panel-head wrap-head">
        <h2>FPL Dream Team · Gameweek {team.week}</h2>
        <span className="muted">{formation}</span>
      </div>
      <div className="field">
        {lines.map((line, i) => (
          <div key={i}>
            {line.map((p) => (
              <motion.div
                className="marker"
                key={p.name}
                title={p.name + " · " + p.club}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.055 }}
              >
                <span>
                  <PlayerPhoto item={p} size={44} club={p.club} />
                  <strong className="points">{p.points}</strong>
                </span>
                <small>{p.short}</small>
                <em>{p.club}</em>
              </motion.div>
            ))}
          </div>
        ))}
      </div>
      <p className="caption">Fantasy Premier League · Gameweek points</p>
      {team.players.map((p) => (
        <div key={p.name} className="list-item">
          <small>{["", "GK", "DEF", "MID", "FWD"][p.position]}</small>
          <PlayerPhoto item={p} club={p.club} />
          <span>
            {p.name}
            <small className="block">{p.club}</small>
          </span>
          <b className="ml-auto accent whitespace-nowrap">{p.points} pts</b>
        </div>
      ))}
    </section>
  )
}
function Leaderboard({ data, tab }: { data: Leaders; tab: string }) {
  if (tab === "Team of the week" && data.dreamTeam) return <WeeklyXI team={data.dreamTeam} />
  if (tab === "Team of the week")
    return (
      <div className="panel">
        {data.best?.map((p) => (
          <FavoriteLink item={{ ...p, kind: "player", note: p.position }} key={p.id} />
        ))}
      </div>
    )
  const goals = tab === "Top scorers"
  const list = goals ? data.goals : data.assists
  return (
    <div className="panel scroll">
      {list.length ? (
        <table className="standings">
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>Club</th>
              <th>Played</th>
              <th>{goals ? "Goals" : "Assists"}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p, i) => (
              <tr key={p.id + p.team}>
                <td>{i + 1}</td>
                <td>
                  <NameLink item={p} kind="player" club={p.team} />
                </td>
                <td>{p.team}</td>
                <td>{p.games}</td>
                <td className="accent">{p.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty>No {tab.toLowerCase()} published.</Empty>
      )}
    </div>
  )
}
export function Competition({ league }: { league: League }) {
  const [tab, select] = useState("Standings")
  const q = useData<Leaders>("leaders?id=" + league.id)
  return (
    <div className="details">
      <div className="stack">
        <Back />
        <div className="panel profile-head">
          <Crest item={league} kind="league" size={60} />
          <div>
            <h1>{league.name}</h1>
            <p>{league.country}</p>
          </div>
          <Follow item={league} kind="league" large />
        </div>
        <Tabs
          items={[
            "Standings",
            "Fixtures",
            "Top scorers",
            "Top assists",
            ...(q.data?.best?.length || q.data?.dreamTeam ? ["Team of the week"] : []),
          ]}
          value={tab}
          onChange={select}
        />
        {tab === "Standings" ? (
          <Standings code={league.id} />
        ) : tab === "Fixtures" ? (
          <Fixtures code={league.id} />
        ) : q.isPending ? (
          <Skeleton />
        ) : q.data ? (
          <Leaderboard data={q.data} tab={tab} />
        ) : (
          <Unavailable what="Player rankings are" retry={q.refetch} />
        )}
      </div>
      <aside>
        <LeagueRail />
      </aside>
    </div>
  )
}
