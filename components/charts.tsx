"use client"
import { useId, useState, type ReactNode } from "react"
import Image from "next/image"
import { motion } from "framer-motion"
import type { Detail, Point, Profile, Shot } from "@/lib/models"
import { Empty, EventPhoto } from "./ui"
export function Momentum({ d }: { d: Detail }) {
  const v = d.momentum
  if (!v.length) return <Empty>Attack momentum is unavailable for this match.</Empty>
  const values = d.activity ? [...d.activity.home, ...d.activity.away] : v
  const scale = 62 / Math.max(0.001, ...values.map(Math.abs)),
    w = 600 / v.length
  return (
    <div className="chart">
      <div className="legend">
        <b>{d.match.home.name}</b>
        <b>{d.match.away.name}</b>
      </div>
      <svg viewBox="0 0 600 142" role="img" aria-label={"Attack momentum for " + v.length + " minutes"}>
        <path stroke="#48515d" d="M0 71H600" />
        <path stroke="#343b44" strokeDasharray="4 4" d="M150 0V142M300 0V142M450 0V142" />
        <motion.g
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          style={{ transformOrigin: "left center" }}
          transition={{ duration: 0.78, ease: "easeOut" }}
        >
          {v.flatMap((value, i) => {
            const readings = d.activity ? [d.activity.home[i], -d.activity.away[i]].filter(Boolean) : [value]
            return readings.map((n) => (
              <rect
                key={i + (n > 0 ? "home" : "away")}
                x={i * w}
                y={71 - Math.max(0, n * scale)}
                width={w * 0.75}
                height={Math.abs(n * scale)}
                fill={n > 0 ? "var(--lime)" : "var(--blue)"}
                rx={1}
              >
                <title>
                  {d.momentumTimes?.[i] ?? i + 1 + "′"} · {n > 0 ? d.match.home.name : d.match.away.name} ·{" "}
                  {Math.abs(n)}
                </title>
              </rect>
            ))
          })}
        </motion.g>
      </svg>
      <div className="flex justify-between muted text-xs">
        <span>0′</span>
        <span>{d.momentumTimes?.[Math.ceil(v.length / 2) - 1] ?? Math.round(v.length / 2) + "′"}</span>
        <span>{d.momentumTimes?.at(-1) ?? v.length + "′"}</span>
      </div>
      <p className="caption">
        {d.momentumSource}
        {d.activity && " · " + d.activity.events + (d.activity.events === 1 ? " event" : " events")}
      </p>
    </div>
  )
}
export function Pitch({ children, label }: { children?: ReactNode; label: string }) {
  return (
    <div className="pitch">
      <svg viewBox="0 0 630 408" role="img" aria-label={label}>
        <g stroke="#d0f7d64a" fill="none" strokeWidth="1.6">
          <path d="M1 1H629V407H1Z M315 1V407 M1 83H99V325H1 M629 83H531V325H629 M1 149H33V259H1 M629 149H597V259H629 M99 160Q142 204 99 248 M531 160Q488 204 531 248" />
          <circle cx="315" cy="204" r="55" />
          {[66, 315, 564].map((x) => (
            <circle key={x} cx={x} cy="204" r="2" fill="#ffffff6b" />
          ))}
        </g>
        {children}
      </svg>
    </div>
  )
}
export function Heat({
  points,
  caption,
  map,
  name,
  touches,
}: {
  points: Point[]
  caption?: string
  map?: string
  name?: string
  touches?: number
}) {
  const key = useId().replaceAll(":", "")
  const [failed, setFailed] = useState("")
  const [ready, setReady] = useState("")
  const identity = map?.split("&v=")[0]
  if (map && failed !== map)
    return (
      <figure className="chart">
        <div
          className="pitch touch-map"
          aria-busy={ready !== map}
          data-loaded={ready.split("&v=")[0] === identity}
        >
          <Image
            key={identity}
            src={map}
            width={1080}
            height={681}
            alt={name + " · match heatmap"}
            unoptimized
            onError={() => setFailed(map)}
            onLoad={() => setReady(map)}
          />
        </div>
        <figcaption className="caption">
          {name} ·{" "}
          {touches != null && (
            <strong className="accent">
              {touches} {touches === 1 ? "touch" : "touches"} ·{" "}
            </strong>
          )}
          Match heatmap · 365Scores
        </figcaption>
      </figure>
    )
  if (!points.length) return <Empty>No player locations available.</Empty>
  return (
    <div className="chart">
      <Pitch label={"Heatmap of " + points.length + " locations"}>
        <defs>
          <radialGradient id={key}>
            <stop offset="0" stopColor="#fff068" stopOpacity=".95" />
            <stop offset=".25" stopColor="#ff922d" stopOpacity=".85" />
            <stop offset=".6" stopColor="#dfe51e" stopOpacity=".3" />
            <stop offset="1" stopColor="#14ff80" stopOpacity="0" />
          </radialGradient>
        </defs>
        <motion.g
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55 }}
        >
          {points.map((v, i) => (
            <circle
              cx={v.x * 6.3}
              cy={v.y * 4.08}
              key={i}
              r={points.length > 100 ? 23 : 42}
              fill={"url(#" + key + ")"}
            />
          ))}
        </motion.g>
      </Pitch>
      <p className="caption">
        {caption} · {points.length} locations · Attacking right
      </p>
    </div>
  )
}
export function Shots({ d }: { d: Detail }) {
  const [selected, choose] = useState<Shot>()
  const [filter, set] = useState("all")
  if (!d.shots.length) return <Empty>No shot locations available.</Empty>
  const shots = d.shots
    .filter((s) => filter === "all" || s.side === filter)
    .sort((a, b) => a.minute - b.minute)
  const xg = shots.some((s) => s.xg != null)
  return (
    <div className="chart">
      <select
        aria-label="Shots by team"
        value={filter}
        onChange={(e) => {
          set(e.target.value)
          choose(undefined)
        }}
      >
        <option value="all">Both teams</option>
        <option value="home">{d.match.home.name}</option>
        <option value="away">{d.match.away.name}</option>
      </select>
      <div className="legend">
        <b>{d.match.home.name} →</b>
        <b>← {d.match.away.name}</b>
      </div>
      <Pitch label="Shot locations">
        {shots.map((s, i) => {
          const home = s.side === "home"
          return (
            <motion.circle
              key={i}
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              transition={{ delay: Math.min(0.6, i * 0.02) }}
              cx={(home ? s.x : 100 - s.x) * 6.3}
              cy={(home ? s.y : 100 - s.y) * 4.08}
              r={s.xg == null ? 6 : 4 + Math.sqrt(s.xg) * 15}
              fill={home ? "var(--lime)" : "var(--blue)"}
              fillOpacity={s.goal ? 1 : 0.67}
              stroke={s === selected ? "#ffbe3d" : s.goal ? "white" : "#0a1818"}
              strokeWidth={s.goal || s === selected ? 3 : 1}
              role="button"
              tabIndex={0}
              aria-label={s.minute + "′ " + s.player + " " + s.result}
              onPointerEnter={() => choose(s)}
              onClick={() => choose(s)}
              onFocus={() => choose(s)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") choose(s)
              }}
            />
          )
        })}
      </Pitch>
      <p className="caption" aria-live="polite">
        {selected ? (
          <>
            <EventPhoto d={d} side={selected.side} name={selected.player} id={selected.playerId} />{" "}
            {selected.minute}′ · {selected.player} · {selected.result}
            {selected.xg != null ? " · " + selected.xg.toFixed(2) + " xG" : ""}
          </>
        ) : (
          <>
            {d.shotSource} · {shots.length} recorded shots · White ring for goals
            {xg ? " · Size represents xG" : " · xG unavailable"}
          </>
        )}
      </p>
      <div className="shot-list scroll">
        {shots.map((s, i) => (
          <button key={i} aria-pressed={selected === s} onClick={() => choose(s)}>
            <span>{s.minute}′</span>
            <span className="player-link">
              <EventPhoto d={d} side={s.side} name={s.player} id={s.playerId} />
              {s.player}
            </span>
            <span>{s.result}</span>
            {xg && <span>{s.xg?.toFixed(2) ?? "—"} xG</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
export function RatingChart({ ratings }: { ratings: Profile["ratings"] }) {
  if (!ratings.length) return <Empty>No published ratings available.</Empty>
  const xy = ratings.map((r, i) => [18 + (i * 564) / Math.max(1, ratings.length - 1), 145 - r.value * 13])
  return (
    <div className="chart">
      <svg viewBox="0 0 600 156" aria-label="Player ratings out of ten" role="img">
        {[0, 5, 10].map((r) => (
          <path key={r} d={"M10 " + (145 - r * 13) + "h580"} stroke="#363c45" />
        ))}
        <motion.polyline
          points={xy.join(" ")}
          fill="none"
          stroke="var(--lime)"
          strokeWidth={3}
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
        />
        {ratings.map((r, i) => (
          <circle key={i} cx={xy[i][0]} cy={xy[i][1]} r={5} fill="var(--lime)">
            <title>
              {r.date.slice(0, 10)} · {r.value}
            </title>
          </circle>
        ))}
      </svg>
      <p className="caption">
        {ratings[0].date.slice(0, 10)} – {ratings.at(-1)?.date.slice(0, 10)} · Latest {ratings.at(-1)?.value}
        /10
      </p>
    </div>
  )
}
