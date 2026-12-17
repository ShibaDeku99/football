"use client"
import { useEffect, useState, useRef, type ReactNode } from "react"
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  Star,
} from "lucide-react"
import { useWindowVirtualizer } from "@tanstack/react-virtual"
import { motion } from "framer-motion"
import { shift, type Match } from "@/lib/models"
import leagues from "@/lib/leagues.json"
import { Empty, FavoriteLink, Follow, LeagueLink, Live, MatchRow, Skeleton, Unavailable } from "./ui"
import { LeagueRail, Countries, Flag, Featured, MiniTable } from "./rails"
import { useBoard, useToday } from "./feed"
import { usePrefs, useUI } from "./store"

function Dates({ today, day, choose }: { today: string; day: string; choose: (day: string) => void }) {
  const date = useRef<HTMLInputElement>(null)
  const [anchor, set] = useState(day)
  function jump(d: string) {
    set(d)
    choose(d)
  }
  const days = Array.from({ length: 7 }, (_, i) => shift(anchor, i - 3))
  return (
    <div className="dates panel">
      <button className="icon" aria-label="Previous week" onClick={() => jump(shift(day, -7))}>
        <ChevronLeft size={18} />
      </button>
      {days.map((d) => {
        const date = new Date(d + "T12:00")
        return (
          <button
            key={d}
            className="day"
            aria-pressed={d === day}
            title={date.toLocaleDateString("en-GB", { dateStyle: "full" })}
            onClick={() => choose(d)}
          >
            <small>{d === today ? "Today" : date.toLocaleDateString("en-GB", { weekday: "short" })}</small>
            <span>
              {date.getDate()}{" "}
              <span className="month">{date.toLocaleDateString("en-GB", { month: "short" })}</span>
            </span>
          </button>
        )
      })}
      <button className="icon" aria-label="Next week" onClick={() => jump(shift(day, 7))}>
        <ChevronRight size={18} />
      </button>
      <div className="calendar">
        <button
          className="icon"
          aria-label="Open calendar"
          onClick={() => {
            if (date.current?.showPicker) date.current.showPicker()
            else date.current?.focus()
          }}
        >
          <CalendarDays size={19} />
        </button>
        <input
          ref={date}
          aria-label="Fixture date"
          type="date"
          min="1971-01-01"
          max="2099-12-30"
          value={day}
          onChange={(e) => {
            if (e.target.value && e.target.validity.valid) jump(e.target.value)
          }}
        />
      </div>
      {day !== today && (
        <button className="return-day" onClick={() => jump(today)}>
          Back to today
        </button>
      )}
    </div>
  )
}
function GameGroup({ matches, index }: { matches: Match[]; index: number }) {
  const { league: l } = matches[0]
  const [collapsed, set] = useState(false)
  const round = matches.every((g) => g.round === matches[0].round) ? matches[0].round : null
  return (
    <motion.section
      className="panel league-group"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 5) * 0.04, duration: 0.22 }}
    >
      <div className="group-head">
        <Flag country={l.country} />
        <div className="title-group">
          <span>{l.country}</span>
          {l.country && <ChevronRight size={13} />}
          <h2>
            <LeagueLink league={l} />
          </h2>
          {round && <small>{round}</small>}
        </div>
        <div className="ml-auto flex items-center">
          <Follow kind="league" item={l} />
          <button
            aria-label={(collapsed ? "Expand " : "Collapse ") + l.name}
            className="icon"
            aria-expanded={!collapsed}
            onClick={() => set(!collapsed)}
          >
            <ChevronDown size={17} style={{ transform: collapsed ? "rotate(-90deg)" : undefined }} />
          </button>
        </div>
      </div>
      {!collapsed && matches.map((m) => <MatchRow m={m} key={m.id} />)}
    </motion.section>
  )
}
function VirtualGroups({ groups }: { groups: Match[][] }) {
  const parent = useRef<HTMLDivElement>(null)
  const [margin, set] = useState(0)
  useEffect(() => {
    const measure = () => set((parent.current?.getBoundingClientRect().top ?? 0) + window.scrollY)
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])
  const v = useWindowVirtualizer({
    count: groups.length,
    estimateSize: (i) => 66 + groups[i].length * 60,
    overscan: 3,
    scrollMargin: margin,
    getItemKey: (i) => groups[i][0].league.id,
  })
  return (
    <div ref={parent} style={{ height: v.getTotalSize(), position: "relative" }}>
      {v.getVirtualItems().map((i) => (
        <div
          key={i.key}
          data-index={i.index}
          ref={v.measureElement}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            paddingBottom: 16,
            transform: "translateY(" + (i.start - margin) + "px)",
          }}
        >
          <GameGroup matches={groups[i.index]} index={i.index} />
        </div>
      ))}
    </div>
  )
}
export function Dashboard({ children, rail }: { children: ReactNode; rail?: ReactNode }) {
  return (
    <div className="dashboard">
      <aside className="left-col stack">
        <LeagueRail />
        {rail}
      </aside>
      {children}
    </div>
  )
}
function Feed({ today, saved }: { today: string; saved: boolean }) {
  const [selected, setDay] = useState("")
  const day = selected || today
  const [status, setStatus] = useState("All matches"),
    [country, choose] = useState(""),
    [league, filter] = useState(""),
    [open, show] = useState(false)
  const q = useBoard(day)
  const favorites = usePrefs((s) => s.favorites)
  const search = useUI((s) => s.open)
  const games = q.data?.matches ?? []
  const available = games.filter(
    (m) =>
      !saved ||
      favorites.some((f) =>
        f.kind === "league"
          ? f.id === m.league.id
          : f.kind === "match"
            ? f.id === m.id
            : [m.home.id, m.away.id].includes(f.kind === "player" ? (f.teamId ?? "") : f.id),
      ),
  )
  const pool = available.filter(
    (m) => (!country || m.league.country === country) && (!league || m.league.id === league),
  )
  const live = pool.filter((g) => g.status === "live")
  const visible = pool.filter(
    (m) =>
      status === "All matches" || m.status === (status === "Upcoming" ? "scheduled" : status.toLowerCase()),
  )
  const grouped = Object.values(Object.groupBy(visible, (m) => m.league.id)).filter((s): s is Match[] => !!s)
  const priority = (items: Match[]) => {
    const l = items[0].league.id,
      i = leagues.findIndex((t) => t.id === l)
    return (
      (items.some((m) => m.status === "live") ? -1000 : 0) +
      (favorites.some((f) => f.kind === "league" && f.id === l) ? -200 : 0) +
      (i < 0 ? 100 : i)
    )
  }
  const groups = grouped.sort((a, b) => priority(a) - priority(b))
  const weight = (m: Match) => (m.round === "Final" ? -500 : 0) + priority([m])
  const featured = [
    ...live.toSorted((a, b) => weight(a) - weight(b)),
    ...pool.filter((g) => g.status === "scheduled").sort((a, b) => weight(a) - weight(b)),
    ...pool.filter((g) => g.status === "finished").reverse(),
  ]
  const select = (c: string) => {
    choose(c)
    filter("")
  }
  const reset = () => {
    select("")
    setStatus("All matches")
  }
  const update = (d: string) => {
    setDay(d === today ? "" : d)
    reset()
  }
  const countries = [...new Set(available.map((g) => g.league.country).filter(Boolean))].sort()
  const filtered = !!country || !!league
  return (
    <Dashboard rail={<Countries games={available} selected={country} choose={select} />}>
      <div className="center-col stack">
        <h1 className={saved ? "title" : "sr-only"}>{saved ? "Favorites" : "Football scores"}</h1>
        {saved && (
          <section className="panel">
            <div className="panel-head">
              <Star size={17} className="accent" />
              <h2>Following</h2>
              <button className="small-btn ml-auto" onClick={() => search(true)}>
                Find more
              </button>
            </div>
            {favorites.length ? (
              favorites.map((item) => <FavoriteLink item={item} key={item.kind + item.id} />)
            ) : (
              <Empty>Star a team, league, player or match to save it here.</Empty>
            )}
          </section>
        )}
        <Dates today={today} day={day} choose={update} />
        <div className="controls">
          {["All matches", "Live", "Finished", "Upcoming"].map((t) => (
            <button key={t} className="pill" aria-pressed={status === t} onClick={() => setStatus(t)}>
              {t === "Live" ? (
                <Live>
                  Live <span>{live.length}</span>
                </Live>
              ) : (
                t
              )}
            </button>
          ))}
          <button
            className={"filter-btn icon " + (filtered || open ? "selected" : "")}
            aria-label="Filter matches"
            aria-expanded={open}
            onClick={() => show(!open)}
          >
            <SlidersHorizontal size={16} />
            <span>Filters</span>
          </button>
        </div>
        {open && (
          <div className="filter-panel panel">
            <select aria-label="Country" value={country} onChange={(e) => select(e.target.value)}>
              <option value="">All countries</option>
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select aria-label="Competition" value={league} onChange={(e) => filter(e.target.value)}>
              <option value="">All leagues</option>
              {Array.from(
                new Map(
                  available
                    .filter((m) => !country || m.league.country === country)
                    .map((m) => [m.league.id, m.league]),
                ),
              ).map(([id, l]) => (
                <option key={id} value={id}>
                  {l.name}
                </option>
              ))}
            </select>
            <button className="small-btn" onClick={reset}>
              Reset
            </button>
          </div>
        )}
        {filtered && !open && (
          <button className="small-btn w-fit" onClick={() => select("")}>
            {games.find((m) => m.league.id === league)?.league.name ?? country}
            <X size={13} />
          </button>
        )}
        {q.isPending ? (
          <Skeleton rows={9} />
        ) : q.isError && !q.data ? (
          <Unavailable what="Fixtures are" retry={q.refetch} />
        ) : (
          <>
            {(q.data?.incomplete || q.isError) && (
              <p className="notice">
                Some updates are unavailable. Last checked at {new Date(q.dataUpdatedAt).toLocaleTimeString()}
                .
              </p>
            )}
            {!groups.length ? (
              <div className="panel">
                <Empty>
                  {saved
                    ? "No matches from your favorites on this date."
                    : status === "Live"
                      ? "No matches are live in this selection."
                      : "No matches found for this selection."}
                </Empty>
              </div>
            ) : visible.length > 24 && groups.length > 5 ? (
              <VirtualGroups groups={groups} />
            ) : (
              groups.map((g, i) => <GameGroup matches={g} key={g[0].league.id} index={i} />)
            )}
            {q.data && (
              <div className="source">
                {q.data.sources.join(" · ")} · Local time · Updated{" "}
                {new Date(q.data.updated).toLocaleTimeString()}
              </div>
            )}
          </>
        )}
      </div>
      <aside className="right-col stack">
        {q.isPending ? <Skeleton rows={5} /> : <Featured games={featured} />}
        <MiniTable />
      </aside>
    </Dashboard>
  )
}
export default function Home({ saved = false }: { saved?: boolean }) {
  const today = useToday()
  return today ? (
    <Feed saved={saved} today={today} />
  ) : (
    <Dashboard>
      <div className="center-col">
        <Skeleton rows={10} />
      </div>
      <aside className="right-col">
        <Skeleton rows={6} />
      </aside>
    </Dashboard>
  )
}
