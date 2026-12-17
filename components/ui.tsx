"use client"
import Link from "next/link"
import { ArrowLeft, CalendarX2, ChevronRight, RefreshCw, Shield, Star, Trophy } from "lucide-react"
import { ViewTransition, useEffect, useRef, useState, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { AnimatePresence, motion } from "framer-motion"
import {
  changed,
  norm,
  type Detail,
  type Side,
  type Entity,
  type Kind,
  type Match,
  type Favorite,
  type League,
} from "@/lib/models"
import { href, usePrefs } from "./store"
import leagues from "@/lib/leagues.json"

export function PlayerPhoto({
  item,
  size = 32,
  club,
}: {
  item: { name: string; id?: string; logo?: string; short?: string }
  size?: number
  club?: string
}) {
  const [failed, setFailed] = useState<string>()
  let path = item.logo
  const query = new URLSearchParams()
  if (!path && item.id) {
    path = item.id.startsWith("s")
      ? "/api/image/sofa-player/" + item.id.slice(1)
      : "/api/image/player/" + item.id
  }
  if (path?.startsWith("/api/image/player/") || path?.startsWith("/api/image/fpl/")) {
    query.set("name", item.name)
    if (club) query.set("club", club)
    if (item.short) query.set("short", item.short)
  }
  if (size <= 48) query.set("small", "1")
  const src = path && path.startsWith("/api/image/") ? path + (query.size ? "?" + query : "") : undefined
  const names = item.name.trim().split(/\s+/)
  return (
    <span
      className="portrait"
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {src && failed !== src ? (
        <img
          src={src}
          width={size}
          height={size}
          alt=""
          loading={size > 48 ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(src)}
        />
      ) : (
        (names[0].slice(0, 1) + (names.length > 1 ? names.at(-1)!.slice(0, 1) : "")).toUpperCase()
      )}
    </span>
  )
}
export function EventPhoto({ d, side, name, id }: { d: Detail; side?: Side; name: string; id?: string }) {
  if (!side) return null
  const candidates = d[side].members.filter((p) => (id ? p.id === id : norm(p.name) === norm(name)))
  if (candidates.length !== 1) return null
  return <PlayerPhoto item={candidates[0]} size={27} club={d.match[side].name} />
}
export function Crest({ item, size = 24, kind = "team" }: { item: Entity; size?: number; kind?: Kind }) {
  const [failed, setFailed] = useState<string>()
  if (kind === "player")
    return <PlayerPhoto item={item} size={size === 24 ? 32 : size} club={item.note?.split(" - ").at(-1)} />
  const Icon = kind === "league" ? Trophy : Shield
  const src = item.logo?.startsWith("/api/image/") && size <= 32 ? item.logo + "?small=1" : item.logo
  return (
    <span className="crest" style={{ width: size, height: size }}>
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading={size >= 40 ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(src)}
        />
      ) : (
        <Icon size={size * 0.84} strokeWidth={1.65} />
      )}
    </span>
  )
}
export function Follow({ kind, item, large = false }: { kind: Kind; item: Entity; large?: boolean }) {
  const saved = usePrefs((s) => s.favorites.some((f) => f.kind === kind && f.id === item.id)),
    toggle = usePrefs((s) => s.toggle)
  const label = (saved ? "Unfollow " : "Follow ") + item.name
  return (
    <button
      className={"follow icon " + (large ? "large " : "") + (saved ? "saved" : "")}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      onClick={() => toggle({ ...item, kind })}
    >
      <Star size={large ? 20 : 17} strokeWidth={1.65} fill={saved ? "currentColor" : "none"} />
    </button>
  )
}
export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="panel skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} />
      ))}
    </div>
  )
}
export function Empty({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div className="empty" role="status">
      <CalendarX2 size={24} />
      <span>{children}</span>
      {retry && (
        <button className="small-btn" onClick={retry}>
          <RefreshCw size={14} />
          Try again
        </button>
      )}
    </div>
  )
}
export function Unavailable({ retry, what }: { retry?: () => void; what: string }) {
  return (
    <div className="panel">
      <Empty retry={retry}>{what} unavailable from the current sources.</Empty>
    </div>
  )
}
export function Tabs({
  items,
  value,
  onChange,
}: {
  items: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="tabs scroll" role="group" aria-label="Choose view">
      {items.map((t) => (
        <button
          key={t}
          aria-pressed={value === t}
          onClick={(e) => {
            onChange(t)
            e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })
          }}
        >
          {t}
        </button>
      ))}
    </div>
  )
}
export function Back() {
  return (
    <Link className="back" href="/">
      <ArrowLeft size={16} />
      Scores
    </Link>
  )
}
export function NameLink({ kind, item, club }: { kind: Kind; item: Entity; club?: string }) {
  return (
    <Link
      className={kind === "player" ? "inline-link player-link" : "inline-link"}
      href={href(kind, item)}
      prefetch={false}
    >
      {kind === "player" && <PlayerPhoto item={item} club={club} />}
      {item.name}
    </Link>
  )
}
export function LeagueLink({ league }: { league: League }) {
  return leagues.some((l) => l.id === league.id) ? (
    <Link className="inline-link flex items-center gap-1" prefetch={false} href={href("league", league)}>
      {league.name}
      <ChevronRight size={14} />
    </Link>
  ) : (
    <span>{league.name}</span>
  )
}
export function FavoriteLink({ item }: { item: Favorite }) {
  if (item.kind === "league" && !leagues.some((l) => l.id === item.id))
    return (
      <div className="list-item">
        <Crest item={item} kind="league" />
        <span className="flex-1">
          {item.name}
          <small>Score feed only</small>
        </span>
        <Follow kind="league" item={item} />
      </div>
    )
  return (
    <div className="list-item">
      <Link prefetch={false} href={href(item.kind, item)}>
        <Crest item={item} kind={item.kind} />
        <div>
          {item.name}
          <small>{item.note ?? item.kind}</small>
        </div>
      </Link>
      <Follow kind={item.kind} item={item} />
    </div>
  )
}
export function Form({ value }: { value?: string }) {
  return (
    <span className="form">
      {value?.split("").map((v, i) => (
        <i className={v} key={i}>
          {v}
        </i>
      ))}
    </span>
  )
}
export function localTime(date: string, twelve: boolean) {
  return new Date(date).toLocaleTimeString(twelve ? "en-US" : "en-GB", {
    hour: twelve ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: twelve,
  })
}
export function shortDate(date: string) {
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
}
export function Live({ children }: { children: ReactNode }) {
  return (
    <span className="live">
      <i />
      {children}
    </span>
  )
}
function Digit({ value }: { value: number }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={value}
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 12, opacity: 0 }}
        transition={{ duration: 0.32 }}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  )
}
export function Score({ m, big = false }: { m: Match; big?: boolean }) {
  const previous = useRef<Match>(m)
  const [flash, setFlash] = useState(false)
  const twelve = usePrefs((s) => s.twelve)
  useEffect(() => {
    const goal = changed(previous.current, m)
    previous.current = m
    if (goal) setFlash(true)
  }, [m])
  useEffect(() => {
    if (flash) {
      const timer = setTimeout(() => setFlash(false), 2900)
      return () => clearTimeout(timer)
    }
  }, [flash])
  return (
    <span aria-live="polite" className={"score " + (big ? "big " : "") + m.status + (flash ? " flash" : "")}>
      {m.h != null && m.a != null ? (
        <>
          <Digit value={m.h} />
          <span className="dash">-</span>
          <Digit value={m.a} />
        </>
      ) : big && m.status === "scheduled" ? (
        localTime(m.date, twelve)
      ) : (
        "vs"
      )}
      {flash && <b>GOAL</b>}
    </span>
  )
}
export function MatchRow({ m, dated = false }: { m: Match; dated?: boolean }) {
  const client = useQueryClient()
  const twelve = usePrefs((s) => s.twelve)
  const label = m.home.name + " vs " + m.away.name
  return (
    <div className="match-row">
      <Link
        href={"/match/" + m.id}
        prefetch={false}
        className="match-link"
        onNavigate={() => client.setQueryData(["preview", m.id], m)}
      >
        <span className="clock">
          {dated && <small>{shortDate(m.date)}</small>}
          {m.status === "live" ? (
            <Live>{m.clock}</Live>
          ) : m.status === "scheduled" ? (
            localTime(m.date, twelve)
          ) : (
            m.clock
          )}
        </span>
        <span className="row-team home">{m.home.name}</span>
        <Crest item={m.home} size={25} />
        <ViewTransition name={"score-" + m.id}>
          <span className="score-wrap">
            <Score m={m} />
          </span>
        </ViewTransition>
        <Crest item={m.away} size={25} />
        <span className="row-team">{m.away.name}</span>
      </Link>
      <Follow
        kind="match"
        item={{ id: m.id, name: label, note: shortDate(m.date) + " · " + m.league.name }}
      />
    </div>
  )
}
export function MatchList({ games }: { games: Match[] }) {
  return games.length ? (
    <div className="panel">
      {games.map((m) => (
        <MatchRow m={m} key={m.id} dated />
      ))}
    </div>
  ) : (
    <Empty>No fixtures available.</Empty>
  )
}
export function StatsGrid({ stats }: { stats: Record<string, string | number> }) {
  return Object.keys(stats).length ? (
    <dl className="stat-grid">
      {Object.entries(stats).map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <Empty>No season statistics available.</Empty>
  )
}
