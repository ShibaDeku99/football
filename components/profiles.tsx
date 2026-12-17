"use client"
import Link from "next/link"
import { useState } from "react"
import { MapPin } from "lucide-react"
import type { Club, League, Profile, SeasonWins } from "@/lib/models"
import { useData } from "./store"
import {
  Back,
  Crest,
  Empty,
  Follow,
  Form,
  LeagueLink,
  MatchList,
  NameLink,
  PlayerPhoto,
  Skeleton,
  StatsGrid,
  Tabs,
  Unavailable,
  shortDate,
} from "./ui"
import { Heat, RatingChart } from "./charts"
import { LeagueRail } from "./rails"
function SeasonPressing({ league, id, kind }: { league: League; id: string; kind: "team" | "player" }) {
  const [open, setOpen] = useState(false)
  const q = useData<SeasonWins>(
    "pressing?id=" + id + "&kind=" + kind + "&league=" + league.id,
    undefined,
    open,
  )
  const stats = q.data
  const zones = ["attack", "midfield", "defense"] as const
  return (
    <details className="panel" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="panel-head cursor-pointer justify-between">
        <span className="font-semibold">Pressing · {league.name}</span>
        <span className="muted text-xs">
          {open ? "Hide" : "Show"} possession wins {open ? "−" : "+"}
        </span>
      </summary>
      {open &&
        (q.isPending ? (
          <Skeleton rows={2} />
        ) : !stats ? (
          <Unavailable what="Season pressing stats" retry={q.refetch} />
        ) : !zones.some((zone) => stats[zone].covered) ? (
          <Empty>Possession wins unavailable for this season.</Empty>
        ) : (
          <>
            <dl className="stat-grid">
              {zones.map((zone, i) => (
                <div key={zone}>
                  <dt>{["Final third", "Middle third", "Defensive third"][i]}</dt>
                  <dd>{stats[zone].covered ? stats[zone].wins : "—"}</dd>
                  <small className="muted">
                    {stats[zone].covered} of {stats.games} matches
                  </small>
                </div>
              ))}
            </dl>
            <p className="caption">Possession wins in covered matches · {stats.season} · ESPN</p>
          </>
        ))}
    </details>
  )
}
function ClubView({ data }: { data: Club }) {
  const [tab, select] = useState("Squad")
  const t = data.team
  const form = data.past
    .filter((m) => m.status === "finished" && m.h != null && m.a != null)
    .slice(0, 5)
    .reverse()
    .map((m) => (m.h === m.a ? "D" : m.h! > m.a! === (m.home.id === t.id) ? "W" : "L"))
    .join("")
  return (
    <>
      <div
        className="panel profile-head"
        style={{ backgroundImage: "linear-gradient(110deg," + (t.color ?? "#a1c4a7") + "35,transparent)" }}
      >
        <Crest item={t} size={74} />
        <div>
          <h1>{t.name}</h1>
          {data.league && <LeagueLink league={data.league} />}
          <p className="flex items-center gap-1">
            <MapPin size={14} />
            {data.venue ?? "Stadium unavailable"}
          </p>
        </div>
        <Follow item={t} kind="team" large />
      </div>
      {form && (
        <div className="panel panel-head">
          <h2>Recent form</h2>
          <Form value={form} />
        </div>
      )}
      <Tabs items={["Squad", "Fixtures", "Results", "Season stats"]} value={tab} onChange={select} />
      {tab === "Squad" ? (
        <div className="panel scroll">
          {data.squad.length ? (
            <table className="standings">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Position</th>
                  <th>Age</th>
                  <th>Nationality</th>
                  <th>Follow</th>
                </tr>
              </thead>
              <tbody>
                {data.squad.map((p) => (
                  <tr key={p.id}>
                    <td>{p.number ?? "—"}</td>
                    <td>
                      <NameLink kind="player" item={p} club={t.name} />
                    </td>
                    <td>{p.position ?? "—"}</td>
                    <td>{p.age ?? "—"}</td>
                    <td>{p.country ?? "—"}</td>
                    <td>
                      <Follow item={{ ...p, teamId: t.id, note: t.name }} kind="player" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Squad unavailable.</Empty>
          )}
        </div>
      ) : tab === "Season stats" ? (
        <>
          <div className="panel">
            <div className="panel-head">
              <h2>{data.season ?? "Season stats"}</h2>
            </div>
            <StatsGrid stats={data.stats} />
          </div>
          {data.league && <SeasonPressing kind="team" id={t.id} league={data.league} />}
        </>
      ) : (
        <MatchList games={tab === "Results" ? data.past : data.future} />
      )}
    </>
  )
}
function PlayerView({ data }: { data: Profile }) {
  const [season, choose] = useState(0)
  const [selection, select] = useState("")
  const maps = data.games.filter((g) => g.heatmap)
  const current = maps.find((g) => g.id === selection) ?? maps[0]
  const p = data.player
  return (
    <>
      <div className="panel profile-head">
        <PlayerPhoto item={p} size={84} club={data.team?.name} />
        <div>
          <h1>{p.name}</h1>
          {data.team && <NameLink item={data.team} kind="team" />}
          <p>
            {[p.position, p.age && p.age + " years", p.country, p.number && "#" + p.number]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Follow kind="player" item={{ ...p, teamId: data.team?.id, note: data.team?.name }} large />
      </div>
      <section className="panel">
        <div className="panel-head wrap-head">
          <h2>Season stats</h2>
          {data.seasons.length > 0 && (
            <select aria-label="Season competition" value={season} onChange={(e) => choose(+e.target.value)}>
              {data.seasons.map((s, i) => (
                <option value={i} key={i}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <StatsGrid stats={data.seasons[season]?.stats ?? {}} />
      </section>
      {data.league && <SeasonPressing kind="player" id={p.id} league={data.league} />}
      <section className="panel">
        <div className="panel-head">
          <h2>Recent matches</h2>
        </div>
        {!data.games.length ? (
          <Empty>No recent appearances available.</Empty>
        ) : (
          data.games.map((g) => (
            <Link className="list-item" href={"/match/" + g.id} prefetch={false} key={g.id}>
              <small>{shortDate(g.date)}</small>
              <Form value={g.result} />
              <span>
                vs {g.opponent}
                {g.finalThirdWins != null && (
                  <small className="block">Final-third wins · {g.finalThirdWins}</small>
                )}
              </span>
              <b className="ml-auto">{g.score}</b>
              {g.rating != null && (
                <b className="accent" aria-label={"Rating " + g.rating}>
                  {g.rating.toFixed(1)}
                </b>
              )}
            </Link>
          ))
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Rating history</h2>
          <small className="muted ml-auto">{data.ratingSource}</small>
        </div>
        <RatingChart ratings={data.ratings} />
      </section>
      <section className="panel">
        <div className="panel-head wrap-head">
          <h2>Heatmap</h2>
          {maps.length > 0 && (
            <select aria-label="Heatmap match" value={current?.id} onChange={(e) => select(e.target.value)}>
              {maps.map((g) => (
                <option key={g.id} value={g.id}>
                  {shortDate(g.date)} · {g.opponent}
                </option>
              ))}
            </select>
          )}
        </div>
        <Heat
          points={data.heat}
          caption={data.heatSource}
          name={p.name}
          map={current?.heatmap}
          touches={current?.touches}
        />
      </section>
    </>
  )
}
export function ProfilePage({ path, kind }: { path: string; kind: "team" | "player" }) {
  const q = useData<Profile | Club>(path)
  return (
    <div className="details">
      <div className="stack">
        <Back />
        {q.isPending ? (
          <Skeleton rows={9} />
        ) : !q.data ? (
          <Unavailable what={kind === "team" ? "Team profile" : "Player profile"} retry={q.refetch} />
        ) : "squad" in q.data ? (
          <ClubView data={q.data} />
        ) : (
          <PlayerView data={q.data} />
        )}
      </div>
      <aside>
        <LeagueRail />
      </aside>
    </div>
  )
}
