"use client"

import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react"
import { QueryClientContext } from "@tanstack/react-query"
import {
  Activity,
  Bot,
  Brain,
  Crosshair,
  Flame,
  Gauge,
  Info,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
  Timer,
  TrendingUp,
  Volume2,
  Zap,
} from "lucide-react"
import leagues from "@/lib/leagues.json"
import report from "@/lib/forecast-report.json"
import { norm, type Detail, type Table } from "@/lib/models"
import {
  analyzeGoals,
  answerMatchQuestion,
  buildQuickQuestions,
  buildVoiceCommentary,
  computeWinProbability,
  generateMatchAnalysis,
  hasLeagueStandings,
  type AIChatResponse,
  type ChatTurn,
  type CommentaryMode,
  type GoalContributor,
} from "@/lib/ai-analyst"
import { useData } from "./store"
import { PreMatchPanel } from "./prematch"
import { Crest, Empty, EventPhoto, NameLink, PlayerPhoto } from "./ui"
import styles from "./ai-analyst.module.css"

function FetchedStandings({
  leagueId,
  children,
}: {
  leagueId: string
  children: (standings?: Table) => ReactNode
}) {
  const canFetchStandings = leagues.some((l) => l.id === leagueId) && hasLeagueStandings(leagueId)
  const q = useData<Table>(
    canFetchStandings ? "standings?id=" + leagueId : "",
    undefined,
    canFetchStandings,
  )
  return <>{children(q.data)}</>
}

function WithStandings({
  leagueId,
  provided,
  skipFetch = false,
  children,
}: {
  leagueId: string
  provided?: Table
  skipFetch?: boolean
  children: (standings?: Table) => ReactNode
}) {
  const client = useContext(QueryClientContext)
  if (provided || skipFetch || !client) return <>{children(provided)}</>
  return <FetchedStandings leagueId={leagueId}>{children}</FetchedStandings>
}

function RatingBadge({ value }: { value?: number }) {
  if (value == null) return null
  const tier = value >= 7.5 ? "high" : value >= 6.5 ? "good" : "low"
  return <span className={"rating " + tier}>{value.toFixed(1)}</span>
}

function RichText({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim().length > 0)
  return (
    <div className={styles.msgLines}>
      {lines.map((line, idx) => {
        const parts = line.split(/(\*\*[^*]+\*\*)/g)
        return (
          <p key={idx}>
            {parts.map((part, pIdx) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={pIdx}>{part.slice(2, -2)}</strong>
              ) : (
                <span key={pIdx}>{part}</span>
              ),
            )}
          </p>
        )
      })}
    </div>
  )
}

function ContributorAvatar({ d, c }: { d: Detail; c: GoalContributor }) {
  const matched =
    c.side &&
    d[c.side].members.filter((p) => (c.playerId ? p.id === c.playerId : norm(p.name) === norm(c.name)))
      .length === 1
  if (matched && c.side) {
    return <EventPhoto d={d} side={c.side} name={c.name} id={c.playerId} />
  }
  return (
    <PlayerPhoto
      item={{ name: c.name, id: c.playerId, logo: c.logo }}
      size={27}
      club={c.side ? d.match[c.side].name : undefined}
    />
  )
}

function ForecastRecord({
  d,
  kickoff,
}: {
  d: Detail
  kickoff: ReturnType<typeof computeWinProbability>["kickoff"]
}) {
  if (!d.forecast) return null
  const { overall, leagues: byLeague, live } = report.test
  const local = byLeague.find((row) => row.code === d.match.league.id)
  if (!local) return null
  const rows = [
    { label: "Trước trận", ...overall },
    ...live.map((row) => ({ ...row, label: row.minute === 45 ? "Hết hiệp 1" : `Phút ${row.minute}` })),
  ]
  return (
    <details className={styles.record}>
      <summary>
        <span>
          <strong>Elo + Poisson</strong> · Kiểm định 2025/26
        </span>
        <span>
          Đúng trước trận <b>{overall.model.accuracy}%</b> · {overall.n.toLocaleString("vi-VN")} trận
        </span>
      </summary>
      <div className={styles.recordBody}>
        <p>
          {d.match.status === "finished" ? "Dựng lại trước trận" : "Dự báo trước trận"} · {d.match.home.name}{" "}
          <b>{kickoff.home}%</b>
          {" · "}Hòa <b>{kickoff.draw}%</b> · {d.match.away.name} <b>{kickoff.away}%</b>
        </p>
        <p>
          {d.forecast.count} trận tại {d.match.league.name} đến {d.forecast.through} dùng để tính sức mạnh hai
          đội. Riêng giải này, mô hình đoán đúng {local.model.accuracy}% trong {local.n} trận trước giờ bóng
          lăn (bản cũ {local.baseline.accuracy}%).
        </p>
        <table>
          <caption>Đoán đúng kết quả sau 90 phút · 5 giải châu Âu</caption>
          <thead>
            <tr>
              <th scope="col">Mốc dự báo</th>
              <th scope="col">Bản cũ</th>
              <th scope="col">Bản mới</th>
              <th scope="col">Brier</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td>{r.baseline.accuracy}%</td>
                <td>
                  <b>{r.model.accuracy}%</b>
                </td>
                <td>{r.model.brier.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Chọn kết quả có xác suất cao nhất trong ba khả năng thắng, hòa, thua. Brier đo sai số của cả ba xác
          suất, càng thấp càng tốt. Trước trận, Brier giảm từ {overall.baseline.brier.toFixed(3)} xuống{" "}
          {overall.model.brier.toFixed(3)}.
        </p>
        <p>
          Dữ liệu ESPN · Học từ {report.train.toLocaleString("vi-VN")} trận mùa 2019/20–2023/24, chọn mô hình
          ở mùa 2024/25. Các mốc live dùng bàn thắng và thẻ đỏ khi phát lại. Chưa kiểm định ảnh hưởng riêng
          của xG, xT và các thống kê live khác.
        </p>
      </div>
    </details>
  )
}

function WinProbabilityPanel({ d, standings }: { d: Detail; standings?: Table }) {
  const gradId = useId().replaceAll(":", "")
  const wp = useMemo(() => computeWinProbability(d, standings), [d, standings])
  const [hoverMin, setHoverMin] = useState<number | null>(null)

  useEffect(() => {
    setHoverMin(null)
  }, [d.match.id])

  const active =
    hoverMin != null ? (wp.series.find((p) => p.minute === hoverMin) ?? wp.latest) : wp.latest

  const W = 660
  const H = 228
  const padL = 40
  const padR = 18
  const padT = 22
  const padB = 28
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const horizon = Math.max(90, wp.horizonMinute)
  const xOf = (min: number) => padL + (Math.min(horizon, Math.max(0, min)) / horizon) * plotW
  const yOf = (pct: number) => padT + ((100 - Math.min(100, Math.max(0, pct))) / 100) * plotH

  const buildPath = (pick: (p: (typeof wp.series)[number]) => number) => {
    if (wp.series.length <= 1) return ""
    return wp.series
      .map((pt, i) => `${i === 0 ? "M" : "L"}${xOf(pt.minute).toFixed(1)} ${yOf(pick(pt)).toFixed(1)}`)
      .join(" ")
  }

  const buildArea = (pick: (p: (typeof wp.series)[number]) => number) => {
    if (wp.series.length <= 1) return ""
    const line = buildPath(pick)
    const lastX = xOf(wp.series[wp.series.length - 1].minute).toFixed(1)
    const firstX = xOf(wp.series[0].minute).toFixed(1)
    const baseY = yOf(0).toFixed(1)
    return `${line} L${lastX} ${baseY} L${firstX} ${baseY} Z`
  }

  const homePath = buildPath((p) => p.home)
  const drawPath = buildPath((p) => p.draw)
  const awayPath = buildPath((p) => p.away)
  const homeArea = buildArea((p) => p.home)
  const awayArea = buildArea((p) => p.away)

  const handleSvgPointer = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0) return
    const svgX = ((clientX - rect.left) / rect.width) * W
    const rawMinute = Math.round(((svgX - padL) / plotW) * horizon)
    const clamped = Math.max(0, Math.min(wp.currentMinute, rawMinute))
    setHoverMin(clamped)
  }

  const ticks = horizon > 95 ? [0, 15, 30, 45, 60, 75, 90, horizon] : [0, 15, 30, 45, 60, 75, 90]
  const maxScoreProb = Math.max(1, wp.topScorelines[0]?.prob ?? 1)

  return (
    <section className="panel" aria-label="Xác suất thắng">
      <div className="panel-head wrap-head">
        <div className="flex items-center gap-2">
          <TrendingUp size={18} className="accent" />
          <h2>Xác suất thắng (Win Probability)</h2>
        </div>
        <div className={styles.probHeadMeta}>
          <span className={styles.versionBadge}>Dự báo v2 · Tin cậy dữ liệu {wp.confidence.score}/100</span>
          <span className={styles.subtleBadge}>
            {hoverMin != null
              ? `Xem mốc ${active.label}`
              : d.match.status === "scheduled"
                ? "Dự báo trước trận"
                : `Mốc ${wp.latest.label}`}
          </span>
        </div>
      </div>

      <div className={styles.probBody}>
        <div className={styles.probSummaryGrid}>
          <div className={styles.probStatBox}>
            <span className={styles.probStatTitle}>Thắng · {d.match.home.name}</span>
            <span className={`${styles.probStatNum} ${styles.homeTone}`}>{active.home}%</span>
          </div>
          <div className={styles.probStatBox}>
            <span className={styles.probStatTitle}>Hòa (Draw)</span>
            <span className={`${styles.probStatNum} ${styles.drawTone}`}>{active.draw}%</span>
          </div>
          <div className={styles.probStatBox}>
            <span className={styles.probStatTitle}>Thua · {d.match.away.name} thắng</span>
            <span className={`${styles.probStatNum} ${styles.awayTone}`}>{active.away}%</span>
          </div>
        </div>

        <div
          className={styles.splitBar}
          role="meter"
          aria-label={`Tỷ lệ xác suất tại ${active.label}: ${d.match.home.name} ${active.home}%, Hòa ${active.draw}%, ${d.match.away.name} ${active.away}%`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={active.home}
        >
          <span className={styles.splitSegHome} style={{ width: `${active.home}%` }} />
          <span className={styles.splitSegDraw} style={{ width: `${active.draw}%` }} />
          <span className={styles.splitSegAway} style={{ width: `${active.away}%` }} />
        </div>

        <ForecastRecord d={d} kickoff={wp.kickoff} />

        <div className={styles.chartWrap}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className={styles.probSvg}
            role="img"
            tabIndex={0}
            aria-label={`Biểu đồ xác suất thắng theo từng phút từ 0′ đến ${wp.latest.label}`}
            onPointerMove={(e) => handleSvgPointer(e.clientX, e.currentTarget.getBoundingClientRect())}
            onClick={(e) => handleSvgPointer(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setHoverMin(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault()
                setHoverMin((prev) => Math.max(0, (prev ?? wp.currentMinute) - 1))
              } else if (e.key === "ArrowRight") {
                e.preventDefault()
                setHoverMin((prev) => Math.min(wp.currentMinute, (prev ?? 0) + 1))
              } else if (e.key === "Escape") {
                setHoverMin(null)
              }
            }}
          >
            <defs>
              <linearGradient id={`homeGrad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b5fb58" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#b5fb58" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id={`awayGrad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#65b1ff" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#65b1ff" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Y-axis gridlines */}
            {[0, 25, 50, 75, 100].map((pct) => {
              const y = yOf(pct)
              return (
                <g key={pct}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={y}
                    y2={y}
                    stroke={pct === 50 ? "#363e4a" : "#232831"}
                    strokeDasharray={pct === 0 || pct === 100 ? undefined : "3 4"}
                  />
                  <text x={padL - 7} y={y + 3.5} textAnchor="end" fill="#7d8694" fontSize="10">
                    {pct}%
                  </text>
                </g>
              )
            })}

            {/* Half-time vertical divider */}
            <line x1={xOf(45)} x2={xOf(45)} y1={padT} y2={H - padB} stroke="#2d3440" strokeDasharray="4 4" />

            {/* Remaining live time zone (path instead of rect to keep Summary rect selectors clean) */}
            {d.match.status === "live" && wp.currentMinute < horizon && (
              <path
                d={`M${xOf(wp.currentMinute).toFixed(1)} ${padT} H${xOf(horizon).toFixed(1)} V${padT + plotH} H${xOf(wp.currentMinute).toFixed(1)} Z`}
                fill="#ffffff05"
              />
            )}

            {/* Scheduled match baseline projections */}
            {wp.series.length === 1 ? (
              <g>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={yOf(wp.kickoff.home)}
                  y2={yOf(wp.kickoff.home)}
                  stroke="var(--lime)"
                  strokeWidth="2.2"
                  strokeDasharray="6 5"
                />
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={yOf(wp.kickoff.draw)}
                  y2={yOf(wp.kickoff.draw)}
                  stroke="#f0c45a"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={yOf(wp.kickoff.away)}
                  y2={yOf(wp.kickoff.away)}
                  stroke="var(--blue)"
                  strokeWidth="2.2"
                  strokeDasharray="6 5"
                />
              </g>
            ) : (
              <g>
                <path d={homeArea} fill={`url(#homeGrad-${gradId})`} />
                <path d={awayArea} fill={`url(#awayGrad-${gradId})`} />
                <path d={drawPath} fill="none" stroke="#f0c45a" strokeWidth="2" strokeLinejoin="round" />
                <path
                  d={awayPath}
                  fill="none"
                  stroke="var(--blue)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <path
                  d={homePath}
                  fill="none"
                  stroke="var(--lime)"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* Goal and Red-card event markers */}
            {wp.markers.map((mk, idx) => {
              const mx = xOf(mk.minute)
              const strokeColor =
                mk.kind === "red" ? "var(--red)" : mk.side === "home" ? "var(--lime)" : "var(--blue)"
              return (
                <g key={`${mk.minute}-${idx}`}>
                  <line
                    x1={mx}
                    x2={mx}
                    y1={padT}
                    y2={H - padB}
                    stroke={strokeColor}
                    strokeOpacity="0.45"
                    strokeDasharray="2 3"
                  />
                  <circle
                    cx={mx}
                    cy={padT - 8}
                    r={6.5}
                    fill="#161a21"
                    stroke={strokeColor}
                    strokeWidth="1.5"
                  />
                  <text x={mx} y={padT - 5} textAnchor="middle" fontSize="8.5" fill={strokeColor}>
                    {mk.kind === "red" ? "■" : "⚽"}
                  </text>
                  <title>{mk.text}</title>
                </g>
              )
            })}

            {/* Active minute crosshair & curve dots */}
            <g>
              <line
                x1={xOf(active.minute)}
                x2={xOf(active.minute)}
                y1={padT}
                y2={H - padB}
                stroke="#ffffff66"
                strokeWidth="1.2"
              />
              <circle
                cx={xOf(active.minute)}
                cy={yOf(active.home)}
                r={4.5}
                fill="var(--lime)"
                stroke="#0b0d10"
                strokeWidth="1.6"
              />
              <circle
                cx={xOf(active.minute)}
                cy={yOf(active.draw)}
                r={4}
                fill="#f0c45a"
                stroke="#0b0d10"
                strokeWidth="1.6"
              />
              <circle
                cx={xOf(active.minute)}
                cy={yOf(active.away)}
                r={4.5}
                fill="var(--blue)"
                stroke="#0b0d10"
                strokeWidth="1.6"
              />
            </g>

            {/* X-axis minute ticks */}
            {ticks.map((t) => (
              <text key={t} x={xOf(t)} y={H - 8} textAnchor="middle" fill="#8892a0" fontSize="10.5">
                {t > 90 && horizon <= 105 ? `90+${t - 90}′` : `${t}′`}
              </text>
            ))}
          </svg>

          {/* Interactive minute tooltip */}
          <div className={styles.tooltipBar} aria-live="polite">
            <span>
              <strong>Phút {active.label}</strong> · Tỷ số{" "}
              <strong>
                {active.score[0]} - {active.score[1]}
              </strong>
              {active.xg[0] + active.xg[1] > 0 && (
                <span className="muted">
                  {" "}
                  · {d.shots.length && d.shots.every((s) => s.xg != null) ? "xG" : "xG mô hình"}{" "}
                  {active.xg[0].toFixed(2)}-{active.xg[1].toFixed(2)}
                </span>
              )}
              {active.xt[0] + active.xt[1] > 0.05 && (
                <span className="muted">
                  {" "}
                  · +xT {active.xt[0].toFixed(2)}-{active.xt[1].toFixed(2)}
                </span>
              )}
              {active.events.length > 0 && <span> · {active.events.join(" · ")}</span>}
            </span>
            <div className={styles.tooltipProbs}>
              <span className={styles.homeTone}>Thắng: {active.home}%</span>
              <span className={styles.drawTone}>Hòa: {active.draw}%</span>
              <span className={styles.awayTone}>Thua: {active.away}%</span>
              <span className="muted">({active.home + active.draw + active.away}%)</span>
            </div>
          </div>
        </div>

        <p className={styles.swingNote}>{wp.swingSummary}</p>

        {/* v2 Expanded Forecast Grid: Top 5 Scorelines + Next Goal / 15-Min Goal Odds + Confidence Meter */}
        <div className={styles.forecastGrid}>
          <div className={styles.forecastCard}>
            <div className={styles.forecastTitleRow}>
              <h3 className={styles.forecastTitle}>
                <Target size={15} />
                {wp.scorelinesTitle}
              </h3>
              <span className="muted text-xs">Dixon-Coles Matrix</span>
            </div>
            <div className={styles.scorelineList}>
              {wp.topScorelines.map((item) => {
                const fillClass =
                  item.side === "home"
                    ? styles.scoreBarFillHome
                    : item.side === "away"
                      ? styles.scoreBarFillAway
                      : styles.scoreBarFillDraw
                return (
                  <div className={styles.scorelineRow} key={item.score}>
                    <span className={styles.scoreBadge}>{item.score}</span>
                    <div className={styles.scoreBarTrack}>
                      <div
                        className={fillClass}
                        style={{ width: `${Math.max(8, (item.prob / maxScoreProb) * 100)}%` }}
                      />
                    </div>
                    <span className={styles.scoreProb}>{item.prob.toFixed(1)}%</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className={styles.forecastCard}>
            {d.match.status !== "finished" && (
              <div className={styles.nextGoalBlock}>
                <div className={styles.forecastTitleRow}>
                  <h3 className={styles.forecastTitle}>
                    <Timer size={15} />
                    Bàn tiếp theo &amp; 15′ tới
                  </h3>
                  <span className={styles.pulse15Badge}>Có bàn 15′ tới: {wp.nextGoal.goalIn15Min}%</span>
                </div>
                <div className={styles.nextGoalRow}>
                  <span className={styles.homeTone}>
                    {d.match.home.name}: {wp.nextGoal.home}%
                  </span>
                  <span className={styles.drawTone}>Không thêm bàn: {wp.nextGoal.none}%</span>
                  <span className={styles.awayTone}>
                    {d.match.away.name}: {wp.nextGoal.away}%
                  </span>
                </div>
                <div className={styles.splitBar}>
                  <span className={styles.splitSegHome} style={{ width: `${wp.nextGoal.home}%` }} />
                  <span className={styles.splitSegDraw} style={{ width: `${wp.nextGoal.none}%` }} />
                  <span className={styles.splitSegAway} style={{ width: `${wp.nextGoal.away}%` }} />
                </div>
              </div>
            )}

            <div className={styles.confHeader}>
              <h3 className={styles.forecastTitle}>
                <Gauge size={15} />
                Độ tin cậy mô hình
              </h3>
              <span className={styles.confScoreBadge}>
                {wp.confidence.score}/100 · {wp.confidence.tier}
              </span>
            </div>
            <div className={styles.confTrack}>
              <div className={styles.confFill} style={{ width: `${wp.confidence.score}%` }} />
            </div>
            <div className={styles.signalRow} aria-label="Tín hiệu dữ liệu mô hình">
              {wp.confidence.activeSignals.map((sig) => (
                <span key={sig} className={styles.signalActive}>
                  ✓ {sig}
                </span>
              ))}
              {wp.confidence.missingSignals.map((sig) => (
                <span key={sig} className={styles.signalMissing}>
                  · {sig}
                </span>
              ))}
            </div>
            <p className={styles.calibrationNote}>
              {wp.confidence.calibrationNote} Điểm tin cậy phản ánh mức độ đầy đủ của dữ liệu.
              {d.forecast
                ? " Xem tỷ lệ dự báo đúng trong phần Kiểm định 2025/26."
                : " Trận này dùng mô hình cơ bản, chưa có kiểm định riêng."}
            </p>
          </div>
        </div>

        {wp.tacticalShifts.length > 0 && (
          <div className={styles.shiftsBox} aria-label="Biến số chiến thuật và bảng xếp hạng">
            {wp.tacticalShifts.map((shift, idx) => (
              <div key={idx} className={styles.shiftItem}>
                <ShieldCheck size={13} className="accent inline mr-1.5" />
                {shift}
              </div>
            ))}
          </div>
        )}

        {/* Explicit Vietnamese Methodology Callout */}
        <div className={styles.methodBox}>
          <div className={styles.methodHead}>
            <h3 className={styles.methodTitle}>
              <Info size={15} />
              {wp.methodology.title}
            </h3>
            <span className={styles.versionBadge}>{wp.methodology.versionBadge}</span>
          </div>
          <p className={styles.methodSummary}>{wp.methodology.summary}</p>
          <div className={styles.methodFactors}>
            {wp.methodology.factors.map((f) => (
              <div className={styles.factorItem} key={f.label}>
                <b>{f.label}</b>
                {f.detail}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export function WinProbabilityCard({
  d,
  standings,
  skipFetch = false,
}: {
  d: Detail
  standings?: Table
  skipFetch?: boolean
}) {
  return (
    <WithStandings leagueId={d.match.league.id} provided={standings} skipFetch={skipFetch}>
      {(resolvedStandings) => <WinProbabilityPanel d={d} standings={resolvedStandings} />}
    </WithStandings>
  )
}

function AIMatchReportSection({ d, standings }: { d: Detail; standings?: Table }) {
  const report = useMemo(() => generateMatchAnalysis(d, standings), [d, standings])

  return (
    <section className="panel" aria-label="AI Match Analyst">
      <div className="panel-head wrap-head">
        <div className="flex items-center gap-2">
          <Brain size={18} className="accent" />
          <h2>AI Match Analyst · Phân tích chiến thuật</h2>
        </div>
        <span className={styles.subtleBadge}>{report.statusBadge}</span>
      </div>

      <div className={styles.heroBody}>
        <div className={styles.headlineBox}>
          <div className={styles.subhead}>{report.subheadline}</div>
          <h3 className={styles.headline}>{report.headline}</h3>
          <p className={styles.verdict}>{report.verdict}</p>
          {report.standingsContext && (
            <div className={styles.standingsBanner}>{report.standingsContext}</div>
          )}
          {report.dataNote && <div className={styles.honestyNote}>{report.dataNote}</div>}
        </div>

        {report.keyMetrics.length > 0 && (
          <div className={styles.metricsGrid}>
            {report.keyMetrics.map((m) => (
              <div className={styles.metricCard} key={m.label}>
                <span className={styles.metricLabel}>{m.label}</span>
                <div className={styles.metricValues}>
                  <span className={m.edge === "home" ? styles.homeTone : ""}>{m.home}</span>
                  <span className="muted text-xs">vs</span>
                  <span className={m.edge === "away" ? styles.awayTone : ""}>{m.away}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className={styles.tacticalGrid}>
          <div className={styles.tacticalCard}>
            <h3 className={styles.cardTitle}>
              <Activity size={16} />
              {report.tempoSection.title}
            </h3>
            <p className={styles.prose}>{report.tempoSection.narrative}</p>
            {report.tempoSection.windows.length > 0 && (
              <div className={styles.windowStrip}>
                {report.tempoSection.windows.map((w) => (
                  <div
                    key={w.range}
                    className={`${styles.windowChip} ${
                      w.dominant === "home"
                        ? styles.windowChipHome
                        : w.dominant === "away"
                          ? styles.windowChipAway
                          : ""
                    }`}
                    title={w.summary}
                  >
                    <span className={styles.windowRange}>{w.range}</span>
                    <span className={styles.windowTeam}>
                      {w.dominant === "balanced"
                        ? "Giằng co"
                        : `${d.match[w.dominant].name} (${w.intensity}%)`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.tacticalCard}>
            <h3 className={styles.cardTitle}>
              <Zap size={16} />
              {report.pressingSection.title}
            </h3>
            <p className={styles.prose}>{report.pressingSection.narrative}</p>

            <h3 className={styles.cardTitle} style={{ marginTop: 6 }}>
              <Target size={16} />
              {report.xgSection.title}
            </h3>
            <p className={styles.prose}>{report.xgSection.narrative}</p>
          </div>
        </div>

        {report.standoutPlayers.length > 0 && (
          <div className={styles.standoutSection}>
            <h3 className={styles.cardTitle}>
              <Sparkles size={16} />
              Nhân tố nổi bật trên sân
            </h3>
            <div className={styles.standoutGrid}>
              {report.standoutPlayers.map((p) => (
                <div className={styles.playerCard} key={p.side + "-" + p.id}>
                  <div className={styles.playerAvatarWrap}>
                    <PlayerPhoto item={p} size={42} club={p.teamName} />
                    <span className={styles.playerCrest}>
                      <Crest item={d.match[p.side]} size={15} />
                    </span>
                  </div>
                  <div className={styles.playerMeta}>
                    <div className={styles.playerTopRow}>
                      <NameLink kind="player" item={{ id: p.id, name: p.name }} club={p.teamName} />
                      <RatingBadge value={p.rating} />
                      <span className={styles.roleTag}>{p.roleTag}</span>
                    </div>
                    <p className={styles.playerSummary}>{p.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function AIGoalAnalysisSection({ d }: { d: Detail }) {
  const goals = useMemo(() => analyzeGoals(d), [d])

  return (
    <section className="panel" aria-label="Phân tích bàn thắng AI">
      <div className="panel-head wrap-head">
        <div className="flex items-center gap-2">
          <Crosshair size={18} className="accent" />
          <h2>AI Goal Analysis · Phân tích dàn xếp bàn thắng</h2>
        </div>
        <span className="muted text-xs">
          {goals.length ? `${goals.length} bàn thắng đã ghi nhận` : "Chưa có bàn thắng"}
        </span>
      </div>

      {!goals.length ? (
        <Empty>
          {d.match.status === "scheduled"
            ? "Phân tích chuỗi phối hợp bàn thắng sẽ hiển thị ngay khi có pha lập công trong trận."
            : "Trận đấu hiện chưa ghi nhận bàn thắng nào để mổ xẻ chuỗi phối hợp."}
        </Empty>
      ) : (
        <div className={styles.goalList}>
          {goals.map((g) => (
            <article className={styles.goalCard} key={g.id}>
              <div className={styles.goalHead}>
                <span className={styles.goalTime}>{g.time}</span>
                <span className={styles.goalScore}>{g.scoreLabel}</span>
                <Crest item={d.match[g.side]} size={22} />
                <strong>{g.teamName}</strong>
                <span className={styles.goalTag}>{g.phase}</span>
                {g.shotLocation && <span className={styles.goalTag}>Vị trí: {g.shotLocation}</span>}
                {g.xg != null && <span className={styles.goalXgTag}>{g.xg.toFixed(2)} xG</span>}
              </div>

              <p className={styles.prose}>{g.narrative}</p>

              {g.steps.length > 0 && (
                <div className={styles.stepsChain} aria-label="Chuỗi diễn biến bàn thắng">
                  {g.steps.map((st, idx) => (
                    <span key={st.id} className="inline-flex items-center gap-1.5">
                      {idx > 0 && <span className={styles.stepArrow}>→</span>}
                      <span className={styles.stepPill}>
                        <strong>{st.player}</strong>
                        <span className="muted">· {st.action}</span>
                      </span>
                    </span>
                  ))}
                </div>
              )}

              <div className={styles.contributorsWrap}>
                <span className={styles.contributorsLabel}>Cầu thủ tham gia tình huống:</span>
                <div className={styles.contributorsRow}>
                  {g.contributors.map((c) => (
                    <div className={styles.contributorChip} key={c.role + "-" + c.name}>
                      <ContributorAvatar d={d} c={c} />
                      <span>
                        {c.number ? `#${c.number} ` : ""}
                        <strong>{c.name}</strong>
                      </span>
                      <span className={styles.contributorRole}>{c.role}</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className={styles.goalDataNote}>{g.dataHonestyNote}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

type ChatMessageItem = {
  id: string
  role: "user" | "assistant"
  content: string
  intentLabel?: string
  citations?: string[]
  source?: AIChatResponse["source"]
}

function AIChatSection({ d, standings }: { d: Detail; standings?: Table }) {
  const quickQuestions = useMemo(() => buildQuickQuestions(d, standings), [d, standings])
  const initialGreeting = useMemo<ChatMessageItem>(() => {
    const base = answerMatchQuestion(d, "Tổng quan cục diện trận đấu", [], standings)
    return {
      id: "welcome-" + d.match.id,
      role: "assistant",
      content: base.answer,
      intentLabel: "Báo cáo nhanh từ bàn chiến thuật v2",
      citations: base.citations,
      source: "local-tactical-engine",
    }
  }, [d, standings])

  const [messages, setMessages] = useState<ChatMessageItem[]>([initialGreeting])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMessages((prev) => (prev.length <= 1 ? [initialGreeting] : [initialGreeting, ...prev.slice(1)]))
  }, [initialGreeting])

  useEffect(() => {
    setMessages([initialGreeting])
    setInput("")
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.match.id])

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages, loading])

  const askQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim()
    if (!q || loading) return

    const userMsg: ChatMessageItem = {
      id: "u-" + Date.now(),
      role: "user",
      content: q,
    }
    const history: ChatTurn[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }))

    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setLoading(true)

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // A live answer must reflect the same snapshot as the on-screen forecast.
          ...(d.match.status === "live" ? { detail: d, standings } : { matchId: d.match.id }),
          question: q,
          history: history.map((t) => ({ ...t, content: t.content.slice(0, 2000) })),
        }),
      })
      if (!res.ok) throw new Error("API status " + res.status)
      const data = (await res.json()) as AIChatResponse
      setMessages((prev) => [
        ...prev,
        {
          id: "a-" + Date.now(),
          role: "assistant",
          content: data.answer,
          intentLabel: data.intentLabel,
          citations: data.citations,
          source: data.source,
        },
      ])
    } catch {
      const fallback = answerMatchQuestion(d, q, history, standings)
      setMessages((prev) => [
        ...prev,
        {
          id: "a-fb-" + Date.now(),
          role: "assistant",
          content: fallback.answer,
          intentLabel: fallback.intentLabel,
          citations: fallback.citations,
          source: fallback.source,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void askQuestion(input)
  }

  return (
    <section className="panel" aria-label="AI Chat hỏi đáp trận đấu">
      <div className="panel-head wrap-head">
        <div className="flex items-center gap-2">
          <MessageSquare size={18} className="accent" />
          <h2>AI Chat · Hỏi đáp chiến thuật trực tiếp</h2>
        </div>
        <span className="muted text-xs">Dữ liệu trận đấu · Mô hình v2</span>
      </div>

      <div className={styles.chatBody}>
        <div className={styles.chipRow} role="group" aria-label="Câu hỏi gợi ý nhanh">
          {quickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              className={styles.questionChip}
              disabled={loading}
              onClick={() => void askQuestion(q)}
            >
              {q}
            </button>
          ))}
        </div>

        <div className={styles.messagesBox} ref={listRef} role="log" aria-live="polite">
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className={styles.msgUser}>
                {m.content}
              </div>
            ) : (
              <div key={m.id} className={styles.msgAi}>
                <div className={styles.msgMeta}>
                  <Bot size={14} className="accent" />
                  <strong>TOUCHLINE AI</strong>
                  {m.intentLabel && <span className={styles.intentPill}>{m.intentLabel}</span>}
                  {m.source && (
                    <span>
                      · {m.source === "local-tactical-engine" ? "Phân tích cục bộ" : m.source.toUpperCase()}
                    </span>
                  )}
                </div>
                <RichText text={m.content} />
                {m.citations && m.citations.length > 0 && (
                  <div className={styles.citationRow}>
                    {m.citations.map((c) => (
                      <span className={styles.citationPill} key={c}>
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
          {loading && (
            <div className={styles.msgAi}>
              <div className={styles.msgMeta}>
                <Bot size={14} className="accent" />
                <span>Đang đối chiếu thống kê trận đấu...</span>
              </div>
            </div>
          )}
        </div>

        <form className={styles.chatForm} onSubmit={onSubmit}>
          <input
            type="text"
            className={styles.chatInput}
            value={input}
            aria-label="Câu hỏi cho AI phân tích bóng đá"
            placeholder={`Hỏi trực tiếp về trận ${d.match.home.name} vs ${d.match.away.name}...`}
            onChange={(e) => setInput(e.target.value)}
            maxLength={500}
          />
          <button type="submit" className={styles.sendBtn} disabled={loading || !input.trim()}>
            <Send size={15} />
            Gửi
          </button>
        </form>
      </div>
    </section>
  )
}

const SPEEDS = [0.9, 1, 1.15] as const
type PlaybackSpeed = (typeof SPEEDS)[number]

function AIVoiceCommentarySection({ d, standings }: { d: Detail; standings?: Table }) {
  const [mode, setMode] = useState<CommentaryMode>("overview")
  const [speed, setSpeed] = useState<PlaybackSpeed>(1)
  const [playState, setPlayState] = useState<"idle" | "playing" | "paused">("idle")
  const [activeSeg, setActiveSeg] = useState(0)
  const [activeWord, setActiveWord] = useState(-1)
  const [voiceStatus, setVoiceStatus] = useState<
    "checking" | "vi-ready" | "local" | "loading" | "piper" | "fallback"
  >("checking")
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [voiceName, setVoiceName] = useState<string>("")

  const script = useMemo(() => buildVoiceCommentary(d, mode, standings), [d, mode, standings])
  const viVoiceRef = useRef<SpeechSynthesisVoice | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const sessionRef = useRef(0)
  const speedRef = useRef<PlaybackSpeed>(speed)
  speedRef.current = speed

  const clearKaraokeTimer = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.onended = audio.ontimeupdate = audio.onplaying = null
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
      audioRef.current = null
    }
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const stopPlayback = useCallback(() => {
    sessionRef.current += 1
    clearKaraokeTimer()
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // Ignore browser TTS cancellation errors
      }
    }
    setPlayState("idle")
    setActiveSeg(0)
    setActiveWord(-1)
  }, [clearKaraokeTimer])

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setVoiceStatus("local")
      return
    }
    const synth = window.speechSynthesis
    const detectVoices = () => {
      const list = synth.getVoices() ?? []
      const vi =
        list.find((v) => /^vi([-_]|$)/i.test(v.lang)) ??
        list.find((v) => /vietnam|tiếng việt/i.test(v.name)) ??
        null
      viVoiceRef.current = vi
      if (audioRef.current) return
      if (vi) {
        setVoiceStatus("vi-ready")
        setVoiceName(vi.name)
      } else {
        setVoiceStatus("local")
        setVoiceName("")
      }
    }
    detectVoices()
    synth.addEventListener?.("voiceschanged", detectVoices)
    return () => {
      synth.removeEventListener?.("voiceschanged", detectVoices)
    }
  }, [])

  useEffect(() => {
    return () => {
      sessionRef.current += 1
      clearKaraokeTimer()
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel()
        } catch {
          // Safe unmount cleanup
        }
      }
    }
  }, [d.match.id, clearKaraokeTimer])

  const playSegmentAt = useCallback(
    (segIndex: number, startWord = 0) => {
      if (segIndex >= script.segments.length) {
        stopPlayback()
        return
      }

      sessionRef.current += 1
      const currentSession = sessionRef.current
      clearKaraokeTimer()

      const seg = script.segments[segIndex]
      const words = seg.text.trim().split(/\s+/)
      setActiveSeg(segIndex)
      setActiveWord(startWord)
      setPlayState("playing")

      const next = () => {
        if (sessionRef.current !== currentSession) return
        if (segIndex + 1 < script.segments.length) playSegmentAt(segIndex + 1)
        else stopPlayback()
      }
      function captions() {
        if (sessionRef.current !== currentSession) return
        clearKaraokeTimer()
        setVoiceStatus("fallback")
        let cursor = startWord
        timerRef.current = setInterval(() => {
          if (++cursor < words.length) setActiveWord(cursor)
          else next()
        }, 320 / speedRef.current)
      }
      const speakLocal = () => {
        if (sessionRef.current !== currentSession) return
        const audio = new Audio()
        audioRef.current = audio
        setVoiceStatus("loading")
        audio.playbackRate = speedRef.current
        audio.ontimeupdate = () => {
          if (sessionRef.current === currentSession && audio.duration > 0)
            setActiveWord(
              Math.min(words.length - 1, Math.floor((words.length * audio.currentTime) / audio.duration)),
            )
        }
        audio.onplaying = () => {
          if (sessionRef.current === currentSession) setVoiceStatus("piper")
        }
        audio.onended = next
        audio.src = "/api/commentary?" + new URLSearchParams({ id: d.match.id, mode, segment: seg.id })
        audio.play().catch((err) => {
          if (err.name !== "AbortError") captions()
        })
      }
      const voice = viVoiceRef.current
      if (!voice) {
        speakLocal()
        return
      }
      try {
        window.speechSynthesis.cancel()
        setVoiceStatus("vi-ready")
        const text = words.slice(startWord).join(" ")
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.voice = voice
        utterance.lang = voice.lang || "vi-VN"
        utterance.rate = speedRef.current
        utterance.onboundary = (ev) => {
          if (sessionRef.current !== currentSession) return
          const prefix = text.slice(0, ev.charIndex).trim()
          setActiveWord(Math.min(words.length - 1, startWord + (prefix ? prefix.split(/\s+/).length : 0)))
        }
        utterance.onend = next
        utterance.onerror = speakLocal
        window.speechSynthesis.speak(utterance)
      } catch {
        speakLocal()
      }
    },
    [script.segments, clearKaraokeTimer, stopPlayback, d.match.id, mode],
  )

  const handlePlayOrResume = () => {
    if (playState === "paused" && audioRef.current) {
      audioRef.current
        .play()
        .then(() => setPlayState("playing"))
        .catch(() => playSegmentAt(activeSeg, activeWord))
    } else if (playState === "paused" && voiceStatus === "vi-ready" && window.speechSynthesis.paused) {
      window.speechSynthesis.resume()
      setPlayState("playing")
    } else
      playSegmentAt(
        playState === "paused" ? activeSeg : 0,
        playState === "paused" ? Math.max(0, activeWord) : 0,
      )
  }
  const handlePause = () => {
    if (audioRef.current) audioRef.current.pause()
    else if (voiceStatus === "vi-ready") window.speechSynthesis.pause()
    else clearKaraokeTimer()
    setPlayState("paused")
  }
  const handleModeChange = (nextMode: CommentaryMode) => {
    if (nextMode === mode) return
    stopPlayback()
    setMode(nextMode)
  }

  const handleSpeedChange = (nextSpeed: PlaybackSpeed) => {
    setSpeed(nextSpeed)
    speedRef.current = nextSpeed
    if (audioRef.current) audioRef.current.playbackRate = nextSpeed
    else if (playState === "playing") {
      playSegmentAt(activeSeg, Math.max(0, activeWord))
    }
  }

  return (
    <section className="panel" aria-label="AI Voice Commentary">
      <div className="panel-head wrap-head">
        <div className="flex items-center gap-2">
          <Mic size={18} className="accent" />
          <h2>AI Voice Commentary · Phòng bình luận giọng nói</h2>
        </div>
        <span className={styles.subtleBadge}>
          <Volume2 size={13} />
          {voiceStatus === "vi-ready"
            ? `Giọng đọc vi-VN (${voiceName})`
            : voiceStatus === "fallback"
              ? "Chỉ phụ đề"
              : voiceStatus === "loading" && playState !== "idle"
                ? "Đang tạo giọng đọc…"
                : voiceStatus === "piper"
                  ? "Tiếng Việt · Piper"
                  : "Giọng đọc tiếng Việt"}
        </span>
      </div>

      <div className={styles.voiceBody}>
        <div className={styles.voiceToolbar}>
          <div className={styles.modeGroup} role="group" aria-label="Chế độ bình luận">
            <button
              type="button"
              className={styles.ctrlBtn}
              aria-pressed={mode === "overview"}
              onClick={() => handleModeChange("overview")}
            >
              <Brain size={14} />
              Bình luận tổng quan
            </button>
            <button
              type="button"
              className={styles.ctrlBtn}
              aria-pressed={mode === "hot"}
              onClick={() => handleModeChange("hot")}
            >
              <Flame size={14} />
              Tường thuật diễn biến nóng
            </button>
          </div>

          <div className={styles.transportGroup} role="group" aria-label="Điều khiển phát giọng nói">
            {playState !== "playing" ? (
              <button
                type="button"
                className={`${styles.ctrlBtn} ${styles.playPrimary}`}
                onClick={handlePlayOrResume}
              >
                <Play size={14} />
                {playState === "paused" ? "Tiếp tục" : "Phát"}
              </button>
            ) : (
              <button type="button" className={styles.ctrlBtn} onClick={handlePause}>
                <Pause size={14} />
                Tạm dừng
              </button>
            )}
            <button
              type="button"
              className={styles.ctrlBtn}
              disabled={playState === "idle"}
              onClick={stopPlayback}
            >
              <Square size={13} />
              Dừng
            </button>
          </div>

          <div className={styles.speedGroup} role="group" aria-label="Tốc độ đọc">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={styles.ctrlBtn}
                aria-pressed={speed === sp}
                onClick={() => handleSpeedChange(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {voiceStatus === "fallback" && (
          <div className={styles.ttsFallbackNotice} role="status">
            Chưa phát được âm thanh tiếng Việt. Bạn có thể theo dõi phụ đề theo tốc độ {speed}x.
          </div>
        )}

        <div className={styles.voiceStatusRow}>
          <span>
            Kịch bản: <strong>{script.modeLabel}</strong> · {script.segments.length} phân đoạn (~
            {Math.max(5, Math.round(script.estimatedSeconds / speed))} giây)
          </span>
          <span>Bấm vào bất kỳ phân đoạn nào để phát ngay từ thời điểm đó</span>
        </div>

        <div className={styles.transcriptList}>
          {script.segments.map((seg, sIdx) => {
            const isCurrentSeg = playState !== "idle" && activeSeg === sIdx
            const words = seg.text.trim().split(/\s+/)
            return (
              <button
                key={seg.id}
                data-segment={seg.id}
                type="button"
                className={`${styles.segmentCard} ${isCurrentSeg ? styles.segmentActive : ""}`}
                onClick={() => playSegmentAt(sIdx, 0)}
              >
                <div className={styles.segmentHead}>
                  <span className={styles.segmentTime}>{seg.timeLabel}</span>
                  <span className={styles.segmentTitle}>{seg.title}</span>
                </div>
                <p className={styles.segmentText}>
                  {isCurrentSeg
                    ? words.map((w, wIdx) => (
                        <span
                          key={wIdx}
                          className={
                            wIdx === activeWord
                              ? styles.wordCurrent
                              : wIdx < activeWord
                                ? styles.wordSpoken
                                : undefined
                          }
                        >
                          {wIdx > 0 ? " " : ""}
                          {w}
                        </span>
                      ))
                    : seg.text}
                </p>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

const SECTIONS = [
  { id: "all", label: "Toàn bộ AI Studio" },
  { id: "prematch", label: "Trước trận" },
  { id: "report", label: "Chiến thuật" },
  { id: "prob", label: "Xác suất thắng" },
  { id: "goals", label: "Bàn thắng" },
  { id: "chat", label: "AI Chat" },
  { id: "voice", label: "Bình luận giọng nói" },
] as const

type SectionFilter = (typeof SECTIONS)[number]["id"]

export function AIMatchHub({ d, standings }: { d: Detail; standings?: Table }) {
  const [section, setSection] = useState<SectionFilter>("all")

  return (
    <WithStandings leagueId={d.match.league.id} provided={standings}>
      {(resolvedStandings) => (
        <div className={styles.hub}>
          <div className={styles.navStrip}>
            <span className={styles.aiBadge}>
              <Sparkles size={12} />
              TOUCHLINE AI v2
            </span>
            <span className="muted text-xs">
              Phân tích &amp; Dự báo bóng đá tiếng Việt từ dữ liệu thực · {d.match.home.name} vs{" "}
              {d.match.away.name}
            </span>
            <div className={styles.navLinks} role="group" aria-label="Chọn chuyên mục AI">
              {SECTIONS.filter((s) => s.id !== "prematch" || d.forecast).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={styles.jumpBtn}
                  aria-pressed={section === s.id}
                  onClick={() => setSection(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {d.forecast &&
            (section === "prematch" || (section === "all" && d.match.status === "scheduled")) && (
              <PreMatchPanel key={d.match.id} match={d.match} />
            )}
          {(section === "all" || section === "report") && (
            <AIMatchReportSection d={d} standings={resolvedStandings} />
          )}
          {(section === "all" || section === "prob") && (
            <WinProbabilityCard d={d} standings={resolvedStandings} skipFetch />
          )}
          {(section === "all" || section === "goals") && <AIGoalAnalysisSection d={d} />}
          {(section === "all" || section === "chat") && <AIChatSection d={d} standings={resolvedStandings} />}
          {(section === "all" || section === "voice") && (
            <AIVoiceCommentarySection d={d} standings={resolvedStandings} />
          )}
        </div>
      )}
    </WithStandings>
  )
}
