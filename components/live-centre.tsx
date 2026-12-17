"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Crosshair,
  Flag,
  Focus,
  Gauge,
  History,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Rotate3D,
  ScanLine,
  Target,
  Timer,
  Video,
  Zap,
} from "lucide-react"
import { sides, type Detail, type Point, type TrackerEvent } from "@/lib/models"
import { Crest } from "./ui"
import { Portrait, useCelebration } from "./goal-celebration"
import {
  activeTrailLegend,
  CAMERA_PRESETS,
  classifyShotOutcome,
  classifyTrail,
  isFinishingAction,
  PLAYBACK_SPEEDS,
  playbackTimings,
  unifyShotEvents,
  type CameraPreset,
  type PlaybackSpeed,
  type ShotOutcomeKind,
} from "./stadium"

const Pitch3D = dynamic(() => import("./pitch-3d"), {
  ssr: false,
  loading: () => (
    <div className="stadium-loading" role="status">
      Đang dựng sân 3D…
    </div>
  ),
})

function FlatPitch({ event: e, speed = 1 }: { event?: TrackerEvent; speed?: PlaybackSpeed }) {
  const reduced = useReducedMotion()
  const timings = playbackTimings(speed)
  // The feed uses the acting side's frame of reference. Keep the home goal on the left.
  const project = (p: Point) => ({
    x: 24 + 4.8 * (e?.side === "away" ? 100 - p.x : p.x),
    y: 16 + 3.04 * (e?.side === "away" ? 100 - p.y : p.y),
  })
  const start = e?.start && project(e.start),
    end = e?.end && project(e.end)
  const passes = e?.passes ?? []
  const activeStyle = e?.start ? classifyTrail(e) : undefined
  const finishing = isFinishingAction(e)
  const outcome = finishing && e ? classifyShotOutcome(e) : undefined

  return (
    <>
      <svg
        role="img"
        aria-label={
          start
            ? "Vị trí ghi nhận lúc " + e?.time + " · " + e?.title
            : "Sân bóng chưa có tọa độ cho tình huống này"
        }
        viewBox="0 0 528 336"
      >
        <g fill="none" stroke="#b8f5ce" strokeWidth="1.6" strokeOpacity=".55">
          <rect x="24" y="16" width="480" height="304" />
          <path d="M264 16V320" />
          <circle cx="264" cy="168" r="41" />
          <circle cx="264" cy="168" r="2.5" fill="#b8f5ce" />
          {[0, 180].map((rot) => (
            <g key={rot} transform={"rotate(" + rot + " 264 168)"}>
              <path d="M24 78H99V258H24M24 127H49V209H24M99 135A41 41 0 0 1 99 201M24 24Q32 24 32 16M24 312Q32 312 32 320" />
              <circle cx="74" cy="168" r="2.5" fill="#b8f5ce" />
              <rect x="12" y="151" width="12" height="34" fill="#c4e7ce33" stroke="#fff" strokeOpacity=".9" />
              <path d="M18 151V185M12 159H24M12 168H24M12 177H24" strokeWidth="1" />
            </g>
          ))}
        </g>
        {start && (
          <g className="tracker-marker">
            {passes.map((pass, i) => {
              const a = project(pass.start),
                b = project(pass.end)
              const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
              const passStyle = classifyTrail({ start: pass.start, end: pass.end })
              return (
                <motion.g
                  key={i}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 0.84 }}
                  transition={{ delay: reduced ? 0 : i * timings.passDelaySec }}
                >
                  <circle cx={a.x} cy={a.y} r="3.6" fill={passStyle.color} />
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={passStyle.color}
                    strokeWidth="2.6"
                    strokeDasharray={passStyle.kind === "cross" ? "7 3" : undefined}
                  />
                  <path
                    d="M-8 -5L0 0L-8 5"
                    stroke={passStyle.color}
                    strokeWidth="2.5"
                    fill="none"
                    transform={"translate(" + b.x + " " + b.y + ") rotate(" + angle + ")"}
                  />
                </motion.g>
              )
            })}
            {end && (
              <>
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={activeStyle?.color ?? "currentColor"}
                  strokeWidth={activeStyle?.kind === "shot" ? "3.2" : "2.8"}
                  strokeDasharray={
                    activeStyle?.kind === "shot"
                      ? "6 4"
                      : activeStyle?.kind === "cross"
                        ? "8 3"
                        : undefined
                  }
                />
                <circle
                  cx={start.x}
                  cy={start.y}
                  r="5"
                  fill={activeStyle?.color ?? "currentColor"}
                  stroke="#123828"
                  strokeWidth="2"
                />
                {outcome && outcome.kind === "saved" && (
                  <circle
                    cx={end.x}
                    cy={end.y}
                    r="13"
                    fill="none"
                    stroke={outcome.color}
                    strokeWidth="2.4"
                  />
                )}
                {outcome && outcome.kind === "post" && (
                  <path
                    d={`M${end.x} ${end.y - 13}L${end.x + 4} ${end.y - 4}L${end.x + 13} ${end.y}L${end.x + 4} ${end.y + 4}L${end.x} ${end.y + 13}L${end.x - 4} ${end.y + 4}L${end.x - 13} ${end.y}L${end.x - 4} ${end.y - 4}Z`}
                    fill={outcome.color}
                    fillOpacity="0.85"
                  />
                )}
                {outcome && outcome.kind === "off_target" && (
                  <path
                    d={`M${end.x - 8} ${end.y - 8}L${end.x + 8} ${end.y + 8}M${end.x + 8} ${end.y - 8}L${end.x - 8} ${end.y + 8}`}
                    stroke={outcome.color}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                )}
              </>
            )}
            <motion.g
              initial={reduced ? false : start}
              animate={end ?? start}
              transition={{
                delay: reduced ? 0 : passes.length * timings.passDelaySec,
                duration: reduced ? 0 : timings.flatSec,
                ease: "easeOut",
              }}
            >
              <circle
                r="20"
                fill={outcome?.color ?? activeStyle?.color ?? "currentColor"}
                opacity=".28"
                className="ball-pulse"
              />
              <circle r="12" fill={outcome?.color ?? activeStyle?.color ?? "currentColor"} opacity=".52" />
              <circle r="8.5" fill="white" stroke="#14251e" strokeWidth="1.6" />
              <path d="M0-4L4-1L2 3H-2L-4-1Z" fill="#14251e" />
            </motion.g>
          </g>
        )}
      </svg>
      {start && e?.player && (
        <span
          className="tracker-tag"
          style={{
            left: Math.max(21, Math.min(79, start.x / 5.28)) + "%",
            top: start.y / 3.36 + "%",
            transform: start.y < 80 ? "translate(-50%,18px)" : "translate(-50%,calc(-100% - 18px))",
          }}
        >
          {e.player}
        </span>
      )}
    </>
  )
}

const icons = {
  goal: CircleDot,
  shot: Target,
  corner: Flag,
  sub: ArrowRightLeft,
  play: Zap,
  period: Timer,
  penalty: Target,
  var: Video,
}
function SymbolFor({ kind }: { kind: TrackerEvent["kind"] }) {
  if (kind === "yellow" || kind === "red") return <i className={"tracker-card " + kind} />
  const Icon = icons[kind]
  return <Icon size={16} aria-hidden="true" />
}
const filters = ["Tất cả", "Nổi bật", "Bàn thắng", "Dứt điểm"]
const shotSubFilters: readonly { id: "all" | ShotOutcomeKind; label: string }[] = [
  { id: "all", label: "Mọi cú sút" },
  { id: "saved", label: "Bị cản phá" },
  { id: "post", label: "Trúng cột/xà" },
  { id: "off_target", label: "Chệch khung thành" },
]
function highlights(e: TrackerEvent) {
  return ["goal", "red", "var", "penalty", "shot", "yellow", "sub"].includes(e.kind)
}

export function LiveCentre({ d, visible, fresh }: { d: Detail; visible: boolean; fresh: boolean }) {
  const { match: m, tracker: events = [] } = d
  const live = m.status === "live"
  const modal = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [filter, setFilter] = useState(0)
  const [shotOutcomeFilter, setShotOutcomeFilter] = useState<"all" | ShotOutcomeKind>("all")
  const [selected, setSelected] = useState<TrackerEvent>()
  const [version, setVersion] = useState(0)
  const [mode, setMode] = useState<"2D" | "3D" | "fallback">("3D")
  const [preset, setPreset] = useState<CameraPreset>("cinematic")
  const [speed, setSpeed] = useState<PlaybackSpeed>(1)
  const [focus, setFocus] = useState(false)
  const [run, setRun] = useState<{ goalId: string; step: number; playing: boolean }>()
  const unavailable = useCallback(() => setMode("fallback"), [])
  const { control, overlay, replay, dismissReplay } = useCelebration(
    d,
    fresh,
    expanded ? modal.current : null,
  )

  const goals = useMemo(() => events.filter((e) => e.kind === "goal"), [events])
  const allShots = useMemo(() => unifyShotEvents(events, d.shots, m), [events, d.shots, m])
  const filteredShots = useMemo(
    () =>
      shotOutcomeFilter === "all"
        ? allShots
        : allShots.filter((e) => classifyShotOutcome(e).kind === shotOutcomeFilter),
    [allShots, shotOutcomeFilter],
  )

  const latest = events.at(-1)
  const selectedEvent =
    events.find((e) => e.id === selected?.id) ??
    allShots.find((e) => e.id === selected?.id) ??
    (selected?.kind === "play" ? selected : undefined) ??
    (live ? latest : (goals.at(-1) ?? events.findLast((e) => e.start) ?? allShots.at(-1) ?? latest))
  const sequence = run && run.goalId === selectedEvent?.id ? selectedEvent.buildup : undefined
  const assistOnly = sequence?.assistOnly
  const step = sequence && run ? Math.min(run.step, sequence.steps.length - 1) : 0
  const event = sequence?.steps[step] ?? selectedEvent
  const reviewing =
    !!sequence || (!!event && (!live || (event !== latest && event.id === selected?.id)))
  const entries =
    filter === 3
      ? filteredShots
      : filter === 2
        ? goals
        : filter === 1
          ? events.filter(highlights)
          : events
  const score = live && !reviewing && m.h != null && m.a != null ? [m.h, m.a] : selectedEvent?.score
  const index = entries.findIndex((e) => e.id === selectedEvent?.id)
  const expandLabel = expanded ? "Thu nhỏ" : "Toàn màn hình"
  const previous = index > 0 ? entries[index - 1] : undefined,
    next = index >= 0 ? entries[index + 1] : undefined
  const timings = playbackTimings(speed)
  const trailLegend = useMemo(() => activeTrailLegend(event), [event])
  const activeShotOutcome =
    event?.start && isFinishingAction(event) ? classifyShotOutcome(event) : undefined

  useEffect(() => {
    const parent = list.current
    if (!parent) return
    const active = parent.querySelector<HTMLElement>('[aria-current="true"]')
    if (
      active &&
      (active.offsetTop < parent.scrollTop ||
        active.offsetTop + active.offsetHeight > parent.scrollTop + parent.clientHeight)
    ) {
      parent.scrollTop = active.offsetTop - 10
    }
  }, [event?.id, filter, shotOutcomeFilter, expanded, visible, version])

  useEffect(() => {
    if (!visible || !run?.playing || !sequence || run.step >= sequence.steps.length - 1) return
    const timer = setTimeout(() => {
      const nextStep = run.step + 1
      setRun({ ...run, step: nextStep, playing: nextStep < sequence.steps.length - 1 })
    }, timings.buildupMs)
    return () => clearTimeout(timer)
  }, [visible, run, sequence, timings.buildupMs])

  function seek(idx: number, playing = false) {
    const chain = selectedEvent?.buildup
    if (!chain || !chain.steps[idx]) return
    if (!sequence) {
      dismissReplay()
      setSelected(selectedEvent)
      setFocus(false)
    }
    setRun({ goalId: selectedEvent.id, step: idx, playing: playing && idx < chain.steps.length - 1 })
    setVersion((n) => n + 1)
    const area = stage.current
    if (area && area.getBoundingClientRect().top < 0) area.scrollIntoView({ block: "start" })
  }

  function pick(e: TrackerEvent) {
    setRun(undefined)
    setSelected(live && e === latest && filter === 0 ? undefined : e)
    setVersion((n) => n + 1)
    replay(e)
    const area = stage.current
    if (area && area.getBoundingClientRect().top < 0) area.scrollIntoView({ block: "start" })
  }

  function choose(i: number) {
    setRun(undefined)
    setFilter(i)
    if (i !== 3) setShotOutcomeFilter("all")
    const group =
      i === 3 ? allShots : i === 2 ? goals : i === 1 ? events.filter(highlights) : events
    if (i === 0 && live) setSelected(undefined)
    else if (i === 3) {
      setSelected(
        group.find((e) => e.id === event?.id && e.kind !== "goal") ??
          group.findLast((e) => e.kind !== "goal" && e.start) ??
          group.find((e) => e.id === event?.id) ??
          group.at(-1),
      )
      setVersion((n) => n + 1)
    } else {
      setSelected(group.find((e) => e.id === event?.id) ?? group.at(-1))
    }
    if (list.current) list.current.scrollTop = 0
  }

  function chooseShotSubFilter(sub: "all" | ShotOutcomeKind) {
    setRun(undefined)
    setShotOutcomeFilter(sub)
    const subset =
      sub === "all" ? allShots : allShots.filter((e) => classifyShotOutcome(e).kind === sub)
    if (subset.length) {
      const nextShot = subset.find((e) => e.id === event?.id) ?? subset.at(-1)
      if (nextShot) {
        setSelected(nextShot)
        setVersion((n) => n + 1)
      }
    }
    if (list.current) list.current.scrollTop = 0
  }

  function changeSpeed(nextSpeed: PlaybackSpeed) {
    setSpeed(nextSpeed)
    if (event?.start && !run?.playing) {
      setVersion((n) => n + 1)
    }
  }

  function toggle() {
    const dialog = modal.current
    if (!dialog) return
    if (expanded) dialog.close()
    else {
      dialog.showModal()
      setExpanded(true)
    }
  }

  if (!visible || m.status === "scheduled") return overlay ?? null

  const panel = (
    <section className="panel live-centre" aria-label="Theo dõi trận đấu" lang="vi">
      <div className="tracker-top">
        <ScanLine size={20} />
        <h2>Theo dõi trận đấu</h2>
        {live && !reviewing ? (
          <span className="tracker-live">
            <Radio size={14} />
            Trực tiếp {m.clock}
          </span>
        ) : (
          event && (
            <span className="tracker-review">
              <History size={13} />
              Xem lại
            </span>
          )
        )}
        <div className="tracker-tools">
          {control}
          <button onClick={toggle} aria-label={expandLabel} title={expandLabel}>
            {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
        </div>
      </div>
      <div className="tracker-main">
        <div className="tracker-stage" ref={stage}>
          <div className="tracker-teams">
            {score && (
              <b>
                {sequence && "Bàn "}
                {score.join(" – ")}
              </b>
            )}
            {sides.map((side) => (
              <div className={side} key={side}>
                <Crest item={m[side]} size={20} />
                <span title={m[side].name}>{m[side].name}</span>
                <span className="tracker-short" aria-label={m[side].name}>
                  {m[side].abbr ?? m[side].name}
                </span>
                {side === "home" ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
              </div>
            ))}
          </div>
          <div className={"tracker-field " + (event?.side ?? "")}>
            {mode === "3D" ? (
              <Pitch3D
                d={d}
                event={event}
                sequenceSteps={sequence?.steps}
                stepIndex={sequence ? step : undefined}
                version={version}
                focus={focus}
                preset={preset}
                speed={speed}
                unavailable={unavailable}
              />
            ) : (
              <FlatPitch key={(event?.id ?? "empty") + ":" + version + ":" + speed} event={event} speed={speed} />
            )}
            {event && ["red", "yellow", "penalty", "var"].includes(event.kind) && (
              <span className="tracker-alert">
                <SymbolFor kind={event.kind} />
                {event.time} · {event.title}
              </span>
            )}
            {activeShotOutcome && (
              <span className={"tracker-shot-hud " + activeShotOutcome.kind}>
                <Crosshair size={13} aria-hidden="true" />
                <b>{activeShotOutcome.label}</b>
                {event?.xg != null && <small>xG {event.xg.toFixed(2)}</small>}
                {!event?.end && <small>· Gốc sút</small>}
              </span>
            )}
            {!event?.start && (
              <div className="tracker-missing">
                {!event ? (
                  "Chưa có dữ liệu diễn biến"
                ) : assistOnly && selectedEvent && step === 0 ? (
                  <>
                    <div className="goal-pair">
                      <div>
                        <Portrait d={d} event={event} size={46} />
                        <b>{event.player}</b>
                        <small>{event.title}</small>
                      </div>
                      <ArrowRight size={23} aria-hidden="true" />
                      <div>
                        <Portrait d={d} event={selectedEvent} size={46} />
                        <b>{selectedEvent.player}</b>
                        <small>Ghi bàn</small>
                      </div>
                    </div>
                    <small>Chưa có tọa độ đường kiến tạo</small>
                  </>
                ) : (
                  <>
                    <b>{event.title}</b>
                    {event.kind !== "period" && <small>Chưa có tọa độ cho tình huống này</small>}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="tracker-camera">
            {mode === "fallback" ? (
              <small role="status">Không thể mở WebGL. Đang hiển thị sân 2D.</small>
            ) : (
              <div role="group" aria-label="Chế độ sân">
                {(["2D", "3D"] as const).map((view) => (
                  <button key={view} aria-pressed={view === mode} onClick={() => setMode(view)}>
                    {view}
                  </button>
                ))}
              </div>
            )}
            {mode === "3D" && (
              <>
                <div role="group" aria-label="Góc máy 3D" className="camera-presets">
                  {CAMERA_PRESETS.map((p) => (
                    <button key={p.id} aria-pressed={preset === p.id} onClick={() => setPreset(p.id)}>
                      {p.label}
                    </button>
                  ))}
                </div>
                <small title="Nhấp đúp hoặc nhấn Home để đặt lại góc nhìn">
                  <Rotate3D size={15} />
                  Kéo để xoay
                </small>
                {event?.start && (
                  <button aria-pressed={focus} onClick={() => setFocus((v) => !v)}>
                    {focus ? <ScanLine size={15} /> : <Focus size={15} />}
                    {focus ? "Toàn sân" : "Cận cảnh"}
                  </button>
                )}
              </>
            )}
          </div>
          <div className="tracker-speedbar">
            <div className="speed-group" role="group" aria-label="Tốc độ phát">
              <span className="speed-label" aria-hidden="true">
                <Gauge size={13} />
              </span>
              {PLAYBACK_SPEEDS.map((s) => (
                <button key={s} aria-pressed={speed === s} onClick={() => changeSpeed(s)}>
                  {s}x
                </button>
              ))}
            </div>
            {trailLegend.length > 0 && (
              <div className="trail-legend" aria-label="Chú giải đường bóng">
                {trailLegend.map((item) => (
                  <span
                    key={item.kind}
                    className={"trail-chip " + item.kind + (item.active ? " active" : "")}
                  >
                    <i style={{ backgroundColor: item.color }} aria-hidden="true" />
                    {item.label}
                  </span>
                ))}
              </div>
            )}
          </div>
          {event?.passes && !sequence && (
            <small className="tracker-legend">
              <ArrowRight size={14} />
              {selectedEvent?.buildup?.source === "Bzzoiro"
                ? "Các đường chuyền gần nhất trước bàn thắng · Bzzoiro"
                : "Đường chuyền trong 12 giây trước cú sút"}
            </small>
          )}
          {event ? (
            <div className={"tracker-caption " + (event.side ?? "")} aria-live="polite" aria-atomic="true">
              <Portrait d={d} event={event} size={38} />
              <div>
                <b>
                  {sequence && sequence.source !== "ESPN" && event.kind !== "goal"
                    ? "Bước " + (step + 1)
                    : event.time}{" "}
                  · {event.title} {event.score?.join("–")}
                </b>
                {event.xg != null && <small> xG {event.xg.toFixed(2)}</small>}
                {activeShotOutcome && activeShotOutcome.kind !== "goal" && (
                  <span className={"shot-pill " + activeShotOutcome.kind}>{activeShotOutcome.label}</span>
                )}
                {event.text && <p>{event.text}</p>}
              </div>
            </div>
          ) : (
            <p className="tracker-note">
              {live
                ? "Đang chờ nguồn cập nhật tình huống đầu tiên."
                : "Nguồn chưa cung cấp tường thuật cho trận này."}
            </p>
          )}
          {sequence && run ? (
            <div className="goal-playback">
              <div className="goal-progress" aria-hidden="true">
                {sequence.steps.map((s, i) => (
                  <i className={i <= step ? "elapsed" : ""} key={s.id} />
                ))}
              </div>
              <div>
                <button aria-label="Bước trước" disabled={step === 0} onClick={() => seek(step - 1)}>
                  <ChevronLeft size={18} />
                </button>
                <button
                  className="goal-toggle"
                  onClick={() => {
                    if (step === sequence.steps.length - 1) seek(0, true)
                    else setRun({ ...run, playing: !run.playing })
                  }}
                >
                  {run.playing ? <Pause size={15} /> : <Play size={15} />}
                  {run.playing ? "Tạm dừng" : step === sequence.steps.length - 1 ? "Xem lại" : "Tiếp tục"}
                </button>
                <button
                  aria-label="Bước sau"
                  disabled={step === sequence.steps.length - 1}
                  onClick={() => seek(step + 1)}
                >
                  <ChevronRight size={18} />
                </button>
                <span>
                  {step + 1} / {sequence.steps.length}
                </span>
                <button aria-label="Phát lại bước này" title="Phát lại bước này" onClick={() => seek(step)}>
                  <RotateCcw size={15} />
                </button>
              </div>
            </div>
          ) : (
            event?.kind === "goal" &&
            (selectedEvent?.buildup ? (
              <button className="goal-start" onClick={() => seek(0, true)}>
                <Play size={16} fill="currentColor" />
                <b>{selectedEvent.buildup.assistOnly ? "Xem pha kiến tạo" : "Xem pha phối hợp"}</b>
                <span>{selectedEvent.buildup.steps.length} bước</span>
              </button>
            ) : (
              <p className="goal-unavailable">Nguồn chưa cung cấp chuỗi tình huống trước bàn thắng.</p>
            ))
          )}
          <div className="tracker-bottom">
            <small>
              {sequence?.source ??
                selectedEvent?.buildup?.source ??
                (filter === 3 && d.shotSource ? d.shotSource : undefined) ??
                d.trackerSource ??
                m.source}
            </small>
            {live && (selected || filter !== 0) && (
              <button className="return-live" onClick={() => choose(0)}>
                <Radio size={14} />
                Trực tiếp
              </button>
            )}
            {sequence ? (
              <button className="goal-return" onClick={() => setRun(undefined)}>
                <ArrowLeft size={14} /> Tường thuật
              </button>
            ) : (
              event && (
                <div className="tracker-tools">
                  <button aria-label="Tình huống trước" disabled={!previous} onClick={() => previous && pick(previous)}>
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    aria-label="Phát lại tình huống"
                    title="Phát lại tình huống"
                    onClick={() => pick(event)}
                  >
                    <RotateCcw size={15} />
                  </button>
                  <button aria-label="Tình huống sau" disabled={!next} onClick={() => next && pick(next)}>
                    <ChevronRight size={17} />
                  </button>
                </div>
              )
            )}
          </div>
        </div>
        <div className="tracker-feed">
          {sequence ? (
            <div className="goal-chain-head">
              <h3>Diễn biến bàn thắng · {selectedEvent?.time}</h3>
              <p>
                {sequence.phase && <b>{sequence.phase} · </b>}
                {sequence.assist ? "Kiến tạo · " + sequence.assist : sequence.steps.length + " tình huống"}
              </p>
            </div>
          ) : (
            <h3>Tường thuật</h3>
          )}
          {!sequence && (events.length > 0 || allShots.length > 0) && (
            <>
              <div className="tracker-filters">
                {filters.map((name, i) => (
                  <button key={name} aria-pressed={filter === i} onClick={() => choose(i)}>
                    {name}
                  </button>
                ))}
              </div>
              {filter === 3 && allShots.length > 0 && (
                <div className="tracker-shot-subfilters" role="group" aria-label="Kết quả dứt điểm">
                  {shotSubFilters.map((sf) => (
                    <button
                      key={sf.id}
                      aria-pressed={shotOutcomeFilter === sf.id}
                      onClick={() => chooseShotSubFilter(sf.id)}
                    >
                      {sf.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="tracker-window">
            <div ref={list} className="tracker-scroll">
              {sequence
                ? sequence.steps.map((s, i) => (
                    <button
                      className={"goal-step " + s.side}
                      key={s.id}
                      aria-current={i === step}
                      onClick={() => seek(i)}
                    >
                      <span>{i + 1}</span>
                      <Portrait d={d} event={s} size={32} />
                      <div>
                        <b>{s.player ?? (s.side ? m[s.side].name : s.title)}</b>
                        <small>
                          {i === 0 && !assistOnly && "Khởi đầu · "}
                          {s.kind === "goal" && s.title.startsWith("Vào") ? "Ghi bàn" : s.title}
                        </small>
                      </div>
                      {(sequence.source === "ESPN" || s.kind === "goal") && <time>{s.time}</time>}
                    </button>
                  ))
                : [...entries].reverse().map((e) => {
                    const showOutcome = filter === 3 || e.kind === "shot"
                    const outcome = showOutcome ? classifyShotOutcome(e) : undefined
                    return (
                      <button
                        key={e.id}
                        className={"tracker-event " + (e.side ?? "")}
                        aria-current={event?.id === e.id}
                        onClick={() => pick(e)}
                      >
                        <span>{e.time}</span>
                        <SymbolFor kind={e.kind} />
                        <div>
                          <b>
                            {e.title} {e.score?.join("–")}
                          </b>
                          {e.side && <small> · {m[e.side].abbr ?? m[e.side].name}</small>}
                          {outcome && (
                            <span className={"shot-pill " + outcome.kind}>{outcome.label}</span>
                          )}
                          {filter === 3 && e.xg != null && <small> · xG {e.xg.toFixed(2)}</small>}
                          {e.text && <p>{e.text}</p>}
                        </div>
                      </button>
                    )
                  })}
              {!sequence && !entries.length && (
                <p className="tracker-note">
                  {filter === 3
                    ? "Chưa có cú dứt điểm kèm tọa độ cho bộ lọc này."
                    : filter === 2
                      ? "Chưa có thông tin bàn thắng."
                      : filter === 1
                        ? "Chưa có tình huống nổi bật."
                        : "Chưa có diễn biến được ghi nhận."}
                </p>
              )}
            </div>
          </div>
          {sequence && (
            <p className="goal-source">
              {assistOnly
                ? sequence.source +
                  " chỉ xác nhận pha kiến tạo và cú dứt điểm. Mốc phút là thời điểm ghi bàn."
                : sequence.source === "Bzzoiro"
                  ? "Bzzoiro cung cấp thứ tự và vị trí, không có thời gian từng bước. Chỉ vẽ đường bóng có đủ hai tọa độ."
                  : "Theo thứ tự sự kiện của ESPN. Chỉ vẽ các đoạn có tọa độ, không suy đoán người nhận bóng."}
            </p>
          )}
        </div>
      </div>
    </section>
  )
  return (
    <>
      <dialog
        aria-label="Theo dõi toàn màn hình"
        className="tracker-modal"
        ref={modal}
        onClose={() => setExpanded(false)}
      />
      {expanded && modal.current ? createPortal(panel, modal.current) : panel}
      {overlay}
    </>
  )
}
