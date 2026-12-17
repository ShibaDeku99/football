"use client"
import { ViewTransition, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import Image from "next/image"
import { motion } from "framer-motion"
import { ArrowDownUp, ArrowUpDown, MapPin } from "lucide-react"
import { sides, type Detail, type Match, type Member, type Point, type Side } from "@/lib/models"
import {
  Back,
  Crest,
  Empty,
  EventPhoto,
  Follow,
  Form,
  LeagueLink,
  MatchList,
  NameLink,
  PlayerPhoto,
  Score,
  Skeleton,
  Tabs,
  Unavailable,
  shortDate,
} from "./ui"
import { href, useData } from "./store"
import { Standings } from "./competition"
import { MiniTable } from "./rails"
import { Heat, Momentum, Shots } from "./charts"
import { LiveCentre } from "./live-centre"
import { AIMatchHub, WinProbabilityCard } from "./ai-analyst"
import { DeepStatsHub } from "./deep-stats"
import leagues from "@/lib/leagues.json"

function Header({ m }: { m: Match }) {
  return (
    <section
      className="panel match-header"
      style={{
        backgroundImage:
          "linear-gradient(105deg," +
          (m.home.color ?? "#68cbad") +
          "25,transparent 45%,transparent 55%," +
          (m.away.color ?? "#608cdc") +
          "25)",
      }}
    >
      <div className="panel-head">
        <Crest kind="league" item={m.league} size={19} />
        <LeagueLink league={m.league} />
        <span className="ml-auto muted">
          {shortDate(m.date)} {new Date(m.date).getFullYear()}
        </span>
        <Follow
          kind="match"
          item={{ id: m.id, name: m.home.name + " vs " + m.away.name, note: m.league.name }}
        />
      </div>
      <h1 className="sr-only">
        {m.home.name} vs {m.away.name}
      </h1>
      <div className="hero-score">
        <Link href={href("team", m.home)}>
          <Crest item={m.home} size={74} />
          {m.home.name}
        </Link>
        <div>
          <ViewTransition name={"score-" + m.id}>
            <div className="score-wrap">
              <Score big m={m} />
            </div>
          </ViewTransition>
          <span className={m.status === "live" ? "live" : "muted"}>
            {m.status === "live" && <i />}
            {m.clock || "Kickoff"}
          </span>
        </div>
        <Link href={href("team", m.away)}>
          <Crest item={m.away} size={74} />
          {m.away.name}
        </Link>
      </div>
      {m.venue && (
        <p className="caption flex items-center gap-1 justify-center">
          <MapPin size={13} />
          {m.venue}
        </p>
      )}
    </section>
  )
}
function Summary({ d }: { d: Detail }) {
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <h2>Match timeline</h2>
        </div>
        {!d.incidents.length ? (
          <Empty>
            {d.match.status === "scheduled"
              ? "Timeline available after kickoff if covered."
              : "No match incidents reported."}
          </Empty>
        ) : (
          <ol>
            {d.incidents.map((e, i) => (
              <li className={"incident " + e.side} key={i}>
                <span className="action">
                  {e.kind === "goal" ? (
                    <span role="img" aria-label="Goal">
                      ⚽
                    </span>
                  ) : e.kind === "sub" ? (
                    <ArrowDownUp size={17} className="accent" />
                  ) : (
                    <span aria-label={e.kind + " card"} className={"card " + e.kind} />
                  )}
                  <span className="incident-players">
                    <span>
                      <EventPhoto d={d} side={e.side} name={e.title} id={e.playerId} />
                      <span>
                        {e.title}
                        {e.kind !== "sub" && e.detail && <small>{e.detail}</small>}
                      </span>
                    </span>
                    {e.kind === "sub" && e.detail && (
                      <span>
                        <EventPhoto d={d} side={e.side} name={e.detail} id={e.outId} />
                        <small>Off · {e.detail}</small>
                      </span>
                    )}
                  </span>
                </span>
                <time>{e.time}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Attack momentum</h2>
        </div>
        <Momentum d={d} />
      </section>
      <WinProbabilityCard d={d} />
    </>
  )
}
function PressingPanel({ d }: { d: Detail }) {
  const stats = d.pressing
  if (!stats) return null
  const rows = [
    ["ppda", "PPDA"],
    ["passes", "Opposition passes"],
    ["actions", "Defensive actions"],
    ["finalThirdWins", "Final-third possession wins"],
    ["pressures", "Pressures"],
    ["counterpressures", "Of which counterpressures"],
  ] as const
  return (
    <section aria-label="Pressing" className="panel">
      <div className="panel-head">
        <h2>Pressing</h2>
        {(stats.home.passes != null ||
          stats.home.finalThirdWins != null ||
          stats.away.finalThirdWins != null) && <small className="muted ml-auto">ESPN</small>}
      </div>
      <div className="chart">
        <div className="legend">
          <b>{d.match.home.name}</b>
          <b>{d.match.away.name}</b>
        </div>
        {rows.map(
          ([key, label]) =>
            sides.some((s) => stats[s][key] != null) && (
              <div className="comparison text-center" key={key}>
                <div>
                  <b className="text-left">{stats.home[key] ?? "—"}</b>
                  <span>{label}</span>
                  <b>{stats.away[key] ?? "—"}</b>
                </div>
              </div>
            ),
        )}
        {stats.home.passes != null && (
          <p className="caption">
            PPDA measures opposition passes and crosses per defensive action outside the defending team’s own
            third. Lower values suggest more intense pressing. Actions include tackles, attempted tackles,
            interceptions, fouls and blocked passes.
          </p>
        )}
        {stats.home.pressures != null && (
          <p className="caption">
            Pressure events and counterpressures from{" "}
            <Image
              className="inline rounded bg-white p-1"
              width={108}
              height={17}
              src="/statsbomb.png"
              alt="StatsBomb"
            />{" "}
            Open Data
          </p>
        )}
      </div>
    </section>
  )
}
function Comparisons({ d }: { d: Detail }) {
  return (
    <section className="panel">
      <div className="panel-head wrap-head">
        <h2>Match statistics</h2>
        <span className="muted text-xs">{d.match.source}</span>
      </div>
      {d.stats.length ? (
        <div className="chart">
          <div className="legend">
            <b>{d.match.home.name}</b>
            <b>{d.match.away.name}</b>
          </div>
          {d.stats.map((s, i) => {
            const ratio = s.home + s.away || 1
            return (
              <div className="comparison" key={s.name + i}>
                <div>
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
                <motion.div className="bars" initial="hidden" whileInView="shown" viewport={{ once: true }}>
                  {sides.map((side) => (
                    <span key={side}>
                      <motion.i
                        variants={{ hidden: { scaleX: 0 }, shown: { scaleX: s[side] / ratio } }}
                        transition={{ duration: 0.75, ease: "easeOut" }}
                      />
                    </span>
                  ))}
                </motion.div>
              </div>
            )
          })}
          {!d.stats.some((s) => s.name.includes("xG")) && (
            <p className="caption">Expected goals (xG) unavailable for this match.</p>
          )}
        </div>
      ) : (
        <Empty>No statistics available for this match.</Empty>
      )}
    </section>
  )
}
function Rating({ value }: { value?: number }) {
  if (value == null) return null
  return (
    <span className={"rating " + (value >= 7.5 ? "high" : value >= 6.5 ? "good" : "low")}>
      {value.toFixed(1)}
    </span>
  )
}
function order(m: Member) {
  const p = m.position ?? ""
  return /^(G|GK)$/.test(p)
    ? 0
    : /^(CD|D|LB|RB|CB|SW)/.test(p)
      ? 1
      : /^(DM|LWB|RWB)/.test(p)
        ? 2
        : /^(CM|M|LM|RM)/.test(p)
          ? 3
          : /^(AM|LW|RW|SS)/.test(p)
            ? 4
            : 5
}
function horizontal(m: Member) {
  const p = m.position ?? ""
  return /^(LB|LWB|LM|LW)$/.test(p)
    ? 0
    : p.endsWith("-L")
      ? 1
      : p.endsWith("-R")
        ? 3
        : /^(RB|RWB|RM|RW)$/.test(p)
          ? 4
          : 2
}
function Formation({ d, s }: { d: Detail; s: Side }) {
  const squad = d[s],
    t = d.match[s]
  const starters = squad.members.filter((m) => m.starter)
  if (!starters.length)
    return (
      <div className="formation">
        <Empty>Starting lineup unavailable for {t.name}.</Empty>
        {squad.coach && <p className="caption">Coach · {squad.coach}</p>}
      </div>
    )
  const lines = [1, ...(squad.formation?.split("-").map(Number) ?? [])]
  const players = starters.toSorted((a, b) => order(a) - order(b))
  const arranged =
    lines.reduce((a, b) => a + b, 0) === players.length
      ? lines.map((n) => players.splice(0, n).sort((a, b) => horizontal(a) - horizontal(b)))
      : []
  const subs = squad.members.filter((m) => !m.starter)
  return (
    <div className="formation">
      <div className="panel-head">
        <Crest item={t} />
        <h3>{t.name}</h3>
        <span className="ml-auto muted">{squad.formation}</span>
      </div>
      {arranged.length ? (
        <div className="field">
          {arranged.map((line, i) => (
            <div key={i}>
              {line.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 8 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.32, delay: i * 0.055 }}
                >
                  <Link className="marker" href={href("player", p)} prefetch={false} title={p.name}>
                    <span style={{ borderColor: t.color }}>
                      <PlayerPhoto item={p} size={44} club={t.name} />
                      <Rating value={p.rating} />
                    </span>
                    <small>
                      <b>{p.number ?? p.position}</b> {p.name.split(" ").at(-1)}
                    </small>
                  </Link>
                </motion.div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <>
          {starters.map((m) => (
            <div key={m.id} className="list-item">
              <NameLink kind="player" item={m} club={t.name} />
              <Rating value={m.rating} />
            </div>
          ))}
        </>
      )}
      <p className="caption">Coach · {squad.coach ?? "Unavailable"}</p>
      <div className="panel-head">
        <h3>Substitutes</h3>
      </div>
      {!subs.length && <Empty>No substitutes listed.</Empty>}
      {subs.map((m) => (
        <div className="list-item" key={m.id}>
          <small>{m.number}</small>
          <NameLink kind="player" item={m} club={t.name} />
          <small>{m.position}</small>
          <Rating value={m.rating} />
        </div>
      ))}
    </div>
  )
}
const columns: Record<string, string> = {
  rating: "Rating",
  touches: "Touches",
  pressures: "Pressures",
  counterpressures: "Counterpressures",
  pressActions: "Def. actions outside own third",
  finalThirdWins: "Final-third wins",
  located: "On-ball events",
  totalGoals: "Goals",
  goals: "Goals",
  goalAssists: "Assists",
  goalAssist: "Assists",
  totalShots: "Shots",
  shotsOnTarget: "On target",
  onTargetScoringAttempt: "On target",
  xg: "xG",
  expectedGoals: "xG",
  foulsCommitted: "Fouls",
  foulsSuffered: "Fouled",
  yellowCards: "YC",
  redCards: "RC",
  offsides: "Offside",
  minutesPlayed: "Mins",
  totalPass: "Passes",
  accuratePass: "Accurate passes",
  saves: "Saves",
  goalsConceded: "Conceded",
}
function PlayerTable({ d }: { d: Detail }) {
  const [sort, set] = useState({ key: "", asc: true })
  const all = sides.flatMap((s) => d[s].members.map((p) => ({ ...p, team: d.match[s] })))
  if (!all.length) return <Empty>Player statistics unavailable.</Empty>
  const keys = Object.keys(columns).filter((k) => all.some((p) => p.stats[k] != null))
  if (!keys.length) return <Empty>Player statistics unavailable.</Empty>
  const order = [...all].sort((a, b) => {
    if (!sort.key) return a.name.localeCompare(b.name) * (sort.asc ? 1 : -1)
    const x = a.stats[sort.key],
      y = b.stats[sort.key]
    return x == null ? (y == null ? 0 : 1) : y == null ? -1 : (x - y) * (sort.asc ? 1 : -1)
  })
  return (
    <div className="scroll">
      <table className="player-table">
        <thead>
          <tr>
            {["", ...keys].map((k) => (
              <th key={k} aria-sort={k !== sort.key ? "none" : sort.asc ? "ascending" : "descending"}>
                <button onClick={() => set({ key: k, asc: sort.key === k ? !sort.asc : false })}>
                  {columns[k] ?? "Player"}
                  <ArrowUpDown size={12} />
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {order.map((p) => (
            <tr key={p.id}>
              <td>
                <Link href={href("player", p)} prefetch={false}>
                  <span className="player-badge">
                    <PlayerPhoto item={p} club={p.team.name} />
                    <Crest item={p.team} size={15} />
                  </span>
                  {p.name}
                </Link>
              </td>
              {keys.map((k) => (
                <td key={k}>
                  {k === "rating" && p.rating != null ? <Rating value={p.rating} /> : (p.stats[k] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Locations({ d }: { d: Detail }) {
  const players = sides.flatMap((s) => d[s].members.map((p) => ({ ...p, side: s })))
  const bestMap = () =>
    players.filter((p) => p.heatmap).toSorted((a, b) => (b.stats.touches ?? 0) - (a.stats.touches ?? 0))[0] ??
    players.toSorted((a, b) => b.points.length - a.points.length)[0]
  const [key, select] = useState(() => bestMap()?.id)
  const active = players.find((p) => p.id === key) ?? bestMap()
  const q = useData<{ heatmap: Point[] }>(
    "heat?id=" + d.sofaId + "&player=" + active?.sofaId,
    undefined,
    !!d.sofaId && !!active?.sofaId && !active.heatmap,
  )
  if (!active) return <Empty>Player locations unavailable.</Empty>
  const touch = q.data?.heatmap
  return (
    <>
      <div className="panel-head wrap-head">
        <h2>Player heatmap</h2>
        <div className="flex items-center gap-2 max-w-full">
          <PlayerPhoto item={active} club={d.match[active.side].name} />
          <select aria-label="Heatmap player" value={active.id} onChange={(e) => select(e.target.value)}>
            {sides.map((s) => (
              <optgroup label={d.match[s].name} key={s}>
                {players
                  .filter((p) => p.side === s)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>
      {q.isFetching ? (
        <Skeleton />
      ) : (
        <Heat
          key={active.id}
          map={active.heatmap}
          name={active.name}
          touches={active.stats.touches}
          points={touch?.length ? touch : active.points}
          caption={touch?.length ? "Touches · Sofascore" : (d.heatSource ?? "Recorded events only · ESPN")}
        />
      )}
    </>
  )
}
function HeadToHead({ d }: { d: Detail }) {
  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h2>Recent form</h2>
        </div>
        {sides.map((s) => (
          <div className="list-item" key={s}>
            <Crest item={d.match[s]} />
            <NameLink item={d.match[s]} kind="team" />
            {d.match[s].form ? <Form value={d.match[s].form} /> : <small>Unavailable</small>}
          </div>
        ))}
      </div>
      <h2>Previous meetings</h2>
      <MatchList games={d.meetings} />
    </>
  )
}
const views = [
  "Summary",
  "Statistics",
  "AI Phân tích",
  "Thống kê sâu",
  "Lineups",
  "Player stats",
  "Shot map",
  "Heatmap",
  "H2H",
  "Standings",
]
function Body({ d, tab }: { d: Detail; tab: string }) {
  if (tab === "Summary") return <Summary d={d} />
  if (tab === "Statistics")
    return (
      <>
        <PressingPanel d={d} />
        <Comparisons d={d} />
      </>
    )
  if (tab === "AI Phân tích") return <AIMatchHub d={d} />
  if (tab === "Thống kê sâu") return <DeepStatsHub d={d} />
  if (tab === "H2H") return <HeadToHead d={d} />
  if (tab === "Standings")
    return <Standings code={d.match.league.id} highlight={sides.map((s) => d.match[s].id)} />
  return (
    <section className="panel">
      {tab === "Lineups" ? (
        <div className="lineups">
          {sides.map((s) => (
            <Formation key={s} d={d} s={s} />
          ))}
        </div>
      ) : tab === "Player stats" ? (
        <PlayerTable d={d} />
      ) : tab === "Shot map" ? (
        <Shots d={d} />
      ) : (
        <Locations d={d} />
      )}
    </section>
  )
}
export function MatchPage({ id }: { id: string }) {
  const [tab, set] = useState(views[0])
  const q = useData<Detail>("match?id=" + id, (d) => {
    if (d?.match.status === "live") return 15000
    if (d?.buildupPending) return 30000
    return d?.match.status === "finished" ? false : 60000
  })
  const d = q.data
  const preview = useQueryClient().getQueryData<Match>(["preview", id])
  return (
    <div className="details">
      <div className="stack">
        <Back />
        {d || preview ? <Header m={d?.match ?? preview!} /> : null}
        {q.isPending ? (
          <Skeleton rows={10} />
        ) : !d ? (
          <Unavailable what="Match coverage" retry={q.refetch} />
        ) : (
          <>
            {q.isError && <p className="notice">Update unavailable. Showing the last received score.</p>}
            <Tabs items={views} value={tab} onChange={set} />
            <LiveCentre
              key={id}
              d={d}
              visible={tab === views[0]}
              fresh={q.isFetchedAfterMount && !q.isError}
            />
            <motion.div
              className="stack"
              key={tab}
              initial={{ opacity: 0.3 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
            >
              <Body d={d} tab={tab} />
            </motion.div>
            <p className="source">
              {d.match.source} {d.lineupSource && "· " + d.lineupSource} · Updated{" "}
              {new Date(q.dataUpdatedAt).toLocaleTimeString()}
            </p>
          </>
        )}
      </div>
      <aside className="stack">
        {d && (
          <section className="panel">
            <div className="panel-head">
              <h2>Follow</h2>
            </div>
            {sides.map((s) => (
              <div key={s} className="list-item">
                <Crest item={d.match[s]} />
                <NameLink kind="team" item={d.match[s]} />
                <Follow item={d.match[s]} kind="team" />
              </div>
            ))}
          </section>
        )}
        {d &&
          leagues.some((l) => l.id === d.match.league.id) &&
          ["eng.1", "esp.1", "ger.1", "fra.1", "ita.1", "ksa.1", "ned.1", "por.1"].includes(
            d.match.league.id,
          ) && <MiniTable initial={d.match.league.id} />}
      </aside>
    </div>
  )
}
