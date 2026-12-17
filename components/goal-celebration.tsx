"use client"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Volume2, VolumeX, X } from "lucide-react"
import { changed, type Detail, type Match, type Side, type TrackerEvent } from "@/lib/models"
import { Crest, PlayerPhoto } from "./ui"

type Goal = { side: Side; score?: [number, number]; event?: TrackerEvent; replay: boolean }

export function Portrait({ d, event, size }: { d: Detail; event: TrackerEvent; size: number }) {
  if (!event.side) return null
  const team = d.match[event.side]
  if (!event.player) return <Crest item={team} size={size} />
  const member = d[event.side].members.find((p) => p.id === event.playerId)
  return (
    <PlayerPhoto size={size} club={team.name} item={member ?? { name: event.player, id: event.playerId }} />
  )
}

// A short, filtered crowd-like swell, only after the viewer enables audio.
function cheer(ctx: AudioContext) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    volume = ctx.createGain()
  source.buffer = noise
  filter.type = "bandpass"
  const t = ctx.currentTime
  filter.frequency.setValueAtTime(530, t)
  filter.frequency.linearRampToValueAtTime(1100, t + 0.42)
  filter.frequency.linearRampToValueAtTime(680, t + 2)
  volume.gain.setValueAtTime(0, t)
  volume.gain.linearRampToValueAtTime(0.48, t + 0.24)
  volume.gain.exponentialRampToValueAtTime(0.001, t + 2)
  source.connect(filter).connect(volume).connect(ctx.destination)
  source.start()
  return source
}

export function useCelebration(d: Detail, fresh: boolean, target: HTMLDialogElement | null) {
  const [goal, setGoal] = useState<Goal>()
  const [sound, setSound] = useState(false)
  const [audioError, setAudioError] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const last = useRef<Match | undefined>(undefined)
  const m = d.match

  useEffect(() => {
    if (!fresh) return
    const prev = last.current
    last.current = m
    if (
      !prev ||
      prev.status !== "live" ||
      /pens/i.test(m.clock) ||
      m.a == null ||
      m.h == null ||
      prev.a == null ||
      prev.h == null
    )
      return
    if (!changed(prev, m)) {
      if (prev.a !== m.a || prev.h !== m.h) setGoal(undefined)
      return
    }
    const home = m.h - prev.h,
      away = m.a - prev.a
    if (!((home === 1 && away === 0) || (home === 0 && away === 1))) return
    setGoal({ side: home === 1 ? "home" : "away", score: [m.h, m.a], replay: false })
  }, [m, fresh])
  useEffect(() => {
    if (!goal) return
    const timer = setTimeout(() => setGoal(undefined), 3900)
    const source = audio.current && audio.current.state === "running" ? cheer(audio.current) : null
    return () => {
      clearTimeout(timer)
      source?.stop()
    }
  }, [goal])
  useEffect(
    () => () => {
      void audio.current?.close()
    },
    [],
  )

  async function toggle() {
    if (audio.current) {
      void audio.current.close()
      audio.current = null
      setSound(false)
      return
    }
    try {
      const ctx = new AudioContext()
      audio.current = ctx
      await ctx.resume()
      setSound(true)
    } catch {
      setAudioError(true)
    }
  }
  function replay(e: TrackerEvent) {
    if (e.kind === "goal" && e.side) setGoal({ side: e.side, score: e.score, event: e, replay: true })
    else setGoal(undefined)
  }
  const event =
    goal?.event ??
    (goal &&
      d.tracker?.find(
        (e) => e.kind === "goal" && e.score?.[0] === goal.score?.[0] && e.score?.[1] === goal.score?.[1],
      ))
  const label = sound ? "Tắt âm thanh bàn thắng" : "Bật âm thanh bàn thắng"
  const control = audioError ? (
    <small role="status">Không thể bật âm thanh</small>
  ) : (
    <button aria-label={label} title={label} aria-pressed={sound} onClick={toggle}>
      {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
    </button>
  )
  const overlay =
    goal &&
    createPortal(
      <div className={"goal-pop " + goal.side} lang="vi" key={event?.id ?? goal.score?.join("-")}>
        <div className="goal-particles" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} style={{ left: ((i * 37) % 100) + "%", animationDelay: (i % 7) * 0.07 + "s" }} />
          ))}
        </div>
        <button onClick={() => setGoal(undefined)} aria-label="Đóng thông báo bàn thắng">
          <X size={18} />
        </button>
        <div role="status" aria-live="assertive">
          <strong>
            {goal.replay ? "Xem lại" : "Trực tiếp"}
            {event?.time && " · " + event.time}
          </strong>
          <div className="goal-word">VÀOOO!</div>
          <div className="goal-score">
            <Crest item={m.home} size={31} />
            {goal.score?.join(" – ") ?? m[goal.side].name}
            <Crest item={m.away} size={31} />
          </div>
          <div className="goal-scorer">
            {event && <Portrait d={d} event={event} size={42} />}
            <div>
              <b>{event?.player ?? m[goal.side].name}</b>
              {event?.player && (
                <small>
                  {m[goal.side].name}
                  {event.title === "Phản lưới nhà" && " · Phản lưới nhà"}
                </small>
              )}
            </div>
          </div>
        </div>
      </div>,
      target ?? document.body,
    )
  function dismissReplay() {
    setGoal((current) => (current?.replay ? undefined : current))
  }
  return { control, overlay, replay, dismissReplay }
}
