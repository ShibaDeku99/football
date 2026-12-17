import * as T from "three"
import {
  norm,
  type Detail,
  type Member,
  type Point,
  type Shot,
  type Side,
  type TrackerAction,
  type TrackerEvent,
} from "@/lib/models"

// Metres. The 105 × 68 playing surface sits inside a 120 × 80 apron.
const half = 52.5

export type CameraPreset = "cinematic" | "tactical" | "orbit"
export const CAMERA_PRESETS: readonly { id: CameraPreset; label: string }[] = [
  { id: "cinematic", label: "Điện ảnh" },
  { id: "tactical", label: "Chiến thuật" },
  { id: "orbit", label: "Tự do" },
]

export type PlaybackSpeed = 0.25 | 0.5 | 1 | 2
export const PLAYBACK_SPEEDS: readonly PlaybackSpeed[] = [0.25, 0.5, 1, 2]

export type TrailKind = "pass" | "cross" | "shot"
export type TrailInfo = {
  kind: TrailKind
  label: string
  color: string
  glow: string
}

export type ShotOutcomeKind = "goal" | "saved" | "post" | "off_target"
export type ShotOutcomeInfo = {
  kind: ShotOutcomeKind
  label: string
  color: string
}

export type AvatarSpec = {
  key: string
  point: Point
  facing?: Point
  side: Side
  player: string
  number?: string
  color: string
  primary: boolean
}

export const TRAIL_STYLES: Record<TrailKind, TrailInfo> = {
  pass: { kind: "pass", label: "Chuyền bóng", color: "#34f5c5", glow: "#9bfcf0" },
  cross: { kind: "cross", label: "Tạt bóng", color: "#ffb830", glow: "#ffe494" },
  shot: { kind: "shot", label: "Dứt điểm", color: "#ff4d6d", glow: "#ff9ebb" },
}

export const SHOT_OUTCOMES: Record<ShotOutcomeKind, ShotOutcomeInfo> = {
  goal: { kind: "goal", label: "Bàn thắng", color: "#b5fb58" },
  saved: { kind: "saved", label: "Bị cản phá", color: "#38bdf8" },
  post: { kind: "post", label: "Trúng cột/xà", color: "#ffb830" },
  off_target: { kind: "off_target", label: "Chệch khung thành", color: "#fb7185" },
}

export function position(p: Point, side?: TrackerEvent["side"]) {
  const sign = side === "away" ? -1 : 1
  return new T.Vector3((p.x - 50) * 1.05 * sign, 0, (p.y - 50) * 0.68 * sign)
}

export function playbackTimings(speed: PlaybackSpeed) {
  const s = speed > 0 ? speed : 1
  return {
    ballMs: 900 / s,
    zoomMs: 420 / s,
    flatSec: 0.8 / s,
    passDelaySec: 0.18 / s,
    buildupMs: 1800 / s,
  }
}

export function isFinishingAction(event?: Pick<TrackerEvent, "kind" | "title" | "text">) {
  if (!event) return false
  return event.kind === "goal" || event.kind === "shot" || event.kind === "penalty"
}

export function classifyTrail(input: {
  kind?: TrackerEvent["kind"]
  title?: string
  text?: string
  start?: Point
  end?: Point
}): TrailInfo {
  if (input.kind === "goal" || input.kind === "shot" || input.kind === "penalty") {
    return TRAIL_STYLES.shot
  }
  const hay = ((input.title ?? "") + " " + (input.text ?? "")).toLowerCase()
  if (
    !/chặn đường chuyền/.test(hay) &&
    /(dứt điểm|cú sút|sút trúng|chệch khung thành|khung gỗ|ghi bàn|vào!)/.test(hay)
  ) {
    return TRAIL_STYLES.shot
  }
  const textCross = /(tạt bóng|tạt cánh|\btạt\b|\bcross\b|crossed)/i.test(hay)
  const flankToBox =
    !!input.start &&
    !!input.end &&
    (input.start.y < 22 || input.start.y > 78) &&
    input.end.x > 80 &&
    input.end.y >= 21 &&
    input.end.y <= 79
  if (textCross || flankToBox) {
    return TRAIL_STYLES.cross
  }
  return TRAIL_STYLES.pass
}

export function activeTrailLegend(event?: TrackerEvent) {
  if (!event?.start || (!event.end && !event.passes?.length && !isFinishingAction(event))) return []
  const present = new Set<TrailKind>()
  for (const pass of event.passes ?? []) {
    present.add(classifyTrail({ start: pass.start, end: pass.end }).kind)
  }
  if (event.end || isFinishingAction(event)) {
    present.add(classifyTrail(event).kind)
  }
  return (["pass", "cross", "shot"] as const).map((k) => ({
    ...TRAIL_STYLES[k],
    active: present.has(k),
  }))
}

export function classifyShotOutcome(input: {
  kind?: TrackerEvent["kind"]
  goal?: boolean
  title?: string
  text?: string
  result?: string
}): ShotOutcomeInfo {
  const raw = [input.result, input.title, input.text].filter(Boolean).join(" ").toLowerCase()
  if (
    input.goal ||
    input.kind === "goal" ||
    /\b(goal|owngoal|own-goal)\b/.test(raw) ||
    /(vào!|phản lưới nhà|thành công quả phạt đền|ghi bàn)/.test(raw)
  ) {
    return SHOT_OUTCOMES.goal
  }
  if (/(khung gỗ|trúng cột|trúng xà|cột dọc|xà ngang|woodwork|shotonpost|crossbar|\bpost\b)/.test(raw)) {
    return SHOT_OUTCOMES.post
  }
  if (
    /(cản phá|bị chặn|cứu thua|trúng đích|savedshot|blockedshot|attemptsaved|saved|blocked|\bsave\b|\bblock\b|on[- ]target)/.test(
      raw,
    )
  ) {
    return SHOT_OUTCOMES.saved
  }
  return SHOT_OUTCOMES.off_target
}

function parseMinute(time: string | undefined): number {
  if (!time) return 0
  const m = time.match(/^(\d+)(?:\+(\d+))?/)
  if (!m) return 0
  const first = Number(m[1]),
    extra = m[2] ? Number(m[2]) : 0
  if (time.includes(":") && !time.includes("+")) return Math.max(1, Math.ceil(first + 0.01))
  return first + extra
}

function samePlayerName(a?: string, b?: string) {
  if (!a || !b) return false
  const na = norm(a),
    nb = norm(b)
  if (!na || !nb) return false
  if (na === nb) return true
  if (Math.min(na.length, nb.length) >= 5 && (na.includes(nb) || nb.includes(na))) return true
  const lastA = norm(a.trim().split(/\s+/).at(-1) ?? ""),
    lastB = norm(b.trim().split(/\s+/).at(-1) ?? "")
  return lastA.length >= 4 && lastA === lastB
}

function validCoord(x?: number, y?: number): boolean {
  return (
    typeof x === "number" &&
    typeof y === "number" &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= 0 &&
    x <= 100 &&
    y >= 0 &&
    y <= 100
  )
}

export function unifyShotEvents(
  tracker: TrackerEvent[] | undefined,
  shots: Shot[] | undefined,
  match?: Detail["match"],
): TrackerEvent[] {
  const trackerShots = (tracker ?? []).filter(
    (e) =>
      e.kind === "goal" ||
      e.kind === "shot" ||
      (e.kind === "penalty" &&
        (!!e.start || /(dứt điểm|cản phá|đá hỏng|vào!|ghi bàn)/i.test(e.title + " " + e.text))),
  )
  const pool = shots ?? []
  const consumed = new Set<number>()

  const enriched = trackerShots.map((e) => {
    const eMin = parseMinute(e.time)
    const eGoal = e.kind === "goal"
    let bestIdx = -1
    let bestDiff = 999
    for (let i = 0; i < pool.length; i++) {
      if (consumed.has(i)) continue
      const s = pool[i]
      if (e.side && s.side !== e.side) continue
      if (Boolean(s.goal) !== eGoal) continue
      const diff = Math.abs(s.minute - eMin)
      if (diff > 2) continue
      if (e.player && s.player && !samePlayerName(e.player, s.player)) continue
      if (diff < bestDiff) {
        bestDiff = diff
        bestIdx = i
      }
    }
    if (bestIdx >= 0) {
      consumed.add(bestIdx)
      const s = pool[bestIdx]
      const needsStart = !e.start && validCoord(s.x, s.y)
      if (needsStart || (e.xg == null && s.xg != null)) {
        return {
          ...e,
          start: e.start ?? (validCoord(s.x, s.y) ? { x: s.x, y: s.y } : undefined),
          xg: e.xg ?? s.xg,
        }
      }
    }
    return e
  })

  const synthesized: { minute: number; order: number; event: TrackerEvent }[] = enriched.map((event, idx) => ({
    minute: parseMinute(event.time),
    order: idx,
    event,
  }))

  for (let i = 0; i < pool.length; i++) {
    if (consumed.has(i)) continue
    const s = pool[i]
    if (!validCoord(s.x, s.y)) continue
    const outcome = classifyShotOutcome({ goal: s.goal, result: s.result })
    const who = s.player || (match ? match[s.side].name : "Cầu thủ")
    const text =
      outcome.kind === "goal"
        ? `${who} ghi bàn.`
        : outcome.kind === "post"
          ? `${who} dứt điểm trúng khung gỗ.`
          : outcome.kind === "saved"
            ? `${who} dứt điểm bị cản phá.`
            : `${who} dứt điểm chệch khung thành.`
    synthesized.push({
      minute: s.minute,
      order: 10000 + i,
      event: {
        id: `shot-replay-${i}-${s.side}-${s.minute}-${norm(s.player || "p")}`,
        time: `${s.minute}′`,
        side: s.side,
        player: s.player,
        playerId: s.playerId,
        kind: outcome.kind === "goal" ? "goal" : "shot",
        title: outcome.kind === "goal" ? "Vào!" : outcome.label,
        text,
        // Strict data honesty: d.shots only records shot origin (x, y). Never fabricate fake end coords.
        start: { x: s.x, y: s.y },
        xg: s.xg,
      },
    })
  }

  return synthesized
    .sort((a, b) => a.minute - b.minute || a.order - b.order)
    .map((item) => item.event)
}

export function resolveKitColor(rawColor: string | undefined, side?: Side): string {
  const fallback = side === "away" ? "#38bdf8" : "#22c55e"
  if (!rawColor) return fallback
  const cleaned = rawColor.trim().replace(/^#/, "")
  if (!/^[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(cleaned)) return fallback
  const hex =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned
  const r = parseInt(hex.slice(0, 2), 16),
    g = parseInt(hex.slice(2, 4), 16),
    b = parseInt(hex.slice(4, 6), 16)
  // Lift ultra-dark kits slightly so the 3D torso remains crisp against dark turf/stands.
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (lum < 26) {
    return side === "away" ? "#3b82f6" : "#34d399"
  }
  return "#" + hex.toLowerCase()
}

export function lookupMember(
  d: Pick<Detail, "home" | "away"> | undefined,
  side: Side | undefined,
  player?: string,
  playerId?: string,
): Member | undefined {
  if (!d) return undefined
  const squads = side ? [d[side]] : [d.home, d.away]
  if (playerId) {
    for (const sq of squads) {
      const byId = sq.members.find(
        (m) =>
          m.id === playerId ||
          (m.sofaId != null && (m.sofaId === playerId || "s" + m.sofaId === playerId)),
      )
      if (byId) return byId
    }
  }
  if (player) {
    const key = norm(player)
    if (!key) return undefined
    for (const sq of squads) {
      const exact = sq.members.find((m) => norm(m.name) === key)
      if (exact) return exact
    }
    const lastToken = norm(player.trim().split(/\s+/).at(-1) ?? "")
    for (const sq of squads) {
      const partial = sq.members.filter((m) => {
        const mn = norm(m.name)
        return (
          (key.length >= 4 && (mn.includes(key) || key.includes(mn))) ||
          (lastToken.length >= 4 && norm(m.name.trim().split(/\s+/).at(-1) ?? "") === lastToken)
        )
      })
      if (partial.length === 1) return partial[0]
    }
  }
  return undefined
}

export function collectRecordedAvatars(
  d: Pick<Detail, "match" | "home" | "away"> | undefined,
  event: TrackerEvent | undefined,
  sequenceSteps?: TrackerAction[],
  currentStepIndex?: number,
): AvatarSpec[] {
  if (!event?.start) return []
  const primarySide: Side = event.side ?? "home"
  const primaryMember = lookupMember(d, event.side, event.player, event.playerId)
  const primaryName = event.player ?? primaryMember?.name ?? (d ? d.match[primarySide].name : "")
  if (!primaryName) return []

  const result: AvatarSpec[] = [
    {
      key: `primary-${event.id}`,
      point: event.start,
      facing: event.end,
      side: primarySide,
      player: primaryName,
      number: primaryMember?.number,
      color: resolveKitColor(d?.match[primarySide].color, primarySide),
      primary: true,
    },
  ]

  const tooClose = (pt: Point, side: Side) => {
    const world = position(pt, side)
    return result.some((existing) => position(existing.point, existing.side).distanceTo(world) < 4.2)
  }

  // Supporting avatars ONLY from recorded buildup/pass step coordinates with confirmed player & start.
  if (sequenceSteps && currentStepIndex != null && currentStepIndex > 0) {
    for (let i = currentStepIndex - 1; i >= Math.max(0, currentStepIndex - 3); i--) {
      const step = sequenceSteps[i]
      if (!step?.start || !step.player || !step.side) continue
      if (tooClose(step.start, step.side)) continue
      const mem = lookupMember(d, step.side, step.player, step.playerId)
      result.push({
        key: `step-${step.id}`,
        point: step.start,
        facing: step.end,
        side: step.side,
        player: step.player,
        number: mem?.number,
        color: resolveKitColor(d?.match[step.side].color, step.side),
        primary: false,
      })
    }
  } else if (event.buildup && !event.buildup.assistOnly && event.passes?.length) {
    for (const pass of event.passes) {
      const matched = event.buildup.steps.find(
        (s) =>
          s.id !== event.id &&
          s.start &&
          s.player &&
          s.side === primarySide &&
          Math.hypot(s.start.x - pass.start.x, s.start.y - pass.start.y) < 0.8,
      )
      if (!matched?.start || !matched.player || !matched.side) continue
      if (tooClose(matched.start, matched.side)) continue
      const mem = lookupMember(d, matched.side, matched.player, matched.playerId)
      result.push({
        key: `pass-${matched.id}`,
        point: matched.start,
        facing: pass.end,
        side: matched.side,
        player: matched.player,
        number: mem?.number,
        color: resolveKitColor(d?.match[matched.side].color, matched.side),
        primary: false,
      })
    }
  }

  return result
}

export function computeCameraRig(opts: {
  preset: CameraPreset
  focus: boolean
  finishing: boolean
  hasEvent: boolean
  progress: number
  zoomTransition: number
  start: T.Vector3
  end: T.Vector3
  ballPos: T.Vector3
  angle: number
  tilt: number
}) {
  const { preset, focus, finishing, hasEvent, progress, zoomTransition, start, end, ballPos, angle, tilt } =
    opts

  if (preset === "tactical") {
    const zoom = hasEvent && focus ? 0.35 * zoomTransition : 0
    const target = ballPos.clone().multiplyScalar(zoom)
    target.y = 0
    const yaw = angle * 0.45
    const pitch = T.MathUtils.clamp(1.46 + tilt * 0.18, 1.12, 1.53)
    return { target, yaw, pitch, zoom }
  }

  if (preset === "orbit") {
    const zoom = hasEvent ? zoomTransition : 0
    const target = new T.Vector3().lerpVectors(start, end, 0.5).multiplyScalar(zoom)
    target.y = 0
    const yaw = angle - 0.64 * Math.sign(target.x) * zoom
    const pitch = T.MathUtils.clamp(0.78 - 0.22 * zoom + tilt, 0.32, 1.4)
    return { target, yaw, pitch, zoom }
  }

  // Cinematic mode: tracks live ball.position and dynamically surges zoom toward finishing actions.
  const pulse = hasEvent ? Math.sin(T.MathUtils.clamp(progress, 0, 1) * Math.PI) : 0
  const baseRestZoom = !hasEvent ? 0 : finishing ? 0.22 : 0.12
  const surge = !hasEvent ? 0 : finishing ? 0.48 * pulse : 0.2 * pulse
  const autoZoom = T.MathUtils.clamp(baseRestZoom + surge, 0, 0.85)
  const zoom = hasEvent ? T.MathUtils.clamp(T.MathUtils.lerp(autoZoom, 1, zoomTransition), 0, 1) : 0

  // Track moving ball ground position, leading slightly toward the goalmouth on finishing actions.
  const lead = finishing ? T.MathUtils.lerp(0.22 * pulse, 0.28, zoomTransition) : 0
  const actionFocus = new T.Vector3().lerpVectors(ballPos, end, lead)
  actionFocus.y = 0
  const target = actionFocus.multiplyScalar(zoom)
  const signX = Math.sign(target.x || ballPos.x || start.x)
  const yaw = angle - 0.64 * signX * zoom
  const pitch = T.MathUtils.clamp(0.78 - 0.24 * zoom + tilt, 0.33, 1.37)
  return { target, yaw, pitch, zoom }
}

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext("2d")!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function grass() {
  return paint(1920, 1280, (c) => {
    c.translate(960, 640)
    c.scale(16, 16)
    c.fillStyle = "#17503c"
    c.fillRect(-60, -40, 120, 80)
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? "#19794f" : "#288e59"
      c.fillRect(-half - 3.5 + i * 7, -36, 7.02, 72)
    }
    for (let i = 0; i < 60000; i++) {
      c.fillStyle = i % 2 ? "#caffae1d" : "#001e191b"
      c.fillRect(Math.random() * 120 - 60, Math.random() * 80 - 40, 0.07, 0.18)
    }
    const shade = c.createRadialGradient(0, -3, 9, 0, 0, 68)
    shade.addColorStop(0, "#95ffb51a")
    shade.addColorStop(0.78, "#012f2933")
    shade.addColorStop(1, "#001611af")
    c.fillStyle = shade
    c.fillRect(-60, -40, 120, 80)
    for (const x of [-39, 39])
      for (const z of [-33, 33]) {
        const pool = c.createRadialGradient(x, z, 0, x, z, 31)
        pool.addColorStop(0, "#c6ffe82e")
        pool.addColorStop(1, "#acdbff00")
        c.fillStyle = pool
        c.fillRect(-60, -40, 120, 80)
      }
    c.strokeStyle = "#eefdeded"
    c.fillStyle = "#fff"
    c.lineWidth = 0.3
    function arc(x: number, z: number, r: number, from = 0, to = 2 * Math.PI) {
      c.beginPath()
      c.arc(x, z, r, from, to)
      if (r < 1) c.fill()
      else c.stroke()
    }
    c.strokeRect(-half, -34, 105, 68)
    c.fillRect(-0.15, -34, 0.3, 68)
    arc(0, 0, 9.15)
    arc(0, 0, 0.44)
    for (let i = 0; i < 2; i++) {
      c.strokeRect(36, -20.16, 16.5, 40.32)
      c.strokeRect(47, -9.16, 5.5, 18.32)
      arc(41.5, 0, 0.4)
      arc(41.5, 0, 9.15, Math.PI - 0.925, Math.PI + 0.925)
      arc(half, -34, 1, Math.PI / 2, Math.PI)
      arc(half, 34, 1, Math.PI, Math.PI * 1.5)
      c.fillStyle = "#082a2d66"
      c.fillRect(half, -3.66, 3.3, 7.32)
      c.fillStyle = "#fff"
      c.rotate(Math.PI)
    }
  })
}

function terraces() {
  return paint(1536, 384, (c) => {
    c.fillStyle = "#081620"
    c.fillRect(0, 0, 1536, 384)
    const seats = ["#1a3747", "#1f4658", "#2d5066", "#30405b", "#203044", "#4a6680", "#708597"]
    for (let row = 0; row < 24; row++) {
      for (let col = 0; col < 153; col++) {
        const aisle = col % 22 < 2
        c.fillStyle = aisle ? "#3a4550" : seats[Math.floor(Math.random() * seats.length)]
        c.fillRect(col * 10, row * 16, aisle ? 10 : 8, aisle ? 14 : 10)
        if (!aisle && Math.random() > 0.95) {
          c.fillStyle = "#c6edfd"
          c.fillRect(col * 10, row * 16, 5, 4)
        }
      }
    }
    for (const y of [0, 180]) {
      c.fillStyle = "#06131f"
      c.fillRect(0, y, 1536, 21)
      c.fillStyle = "#70d7ff"
      c.fillRect(0, y + 17, 1536, 2)
    }
    const shade = c.createLinearGradient(0, 0, 0, 384)
    shade.addColorStop(0, "#0412296e")
    shade.addColorStop(0.45, "#0716263a")
    shade.addColorStop(1, "#081521ad")
    c.fillStyle = shade
    c.fillRect(0, 0, 1536, 384)
    c.fillStyle = "#e3ffff"
    c.shadowColor = "#b4f2ff"
    c.shadowBlur = 22
    for (let x = 30; x < 1536; x += 220) {
      for (let i = 0; i < 9; i++) c.fillRect(x + 12 * i, 185, 10, 10)
    }
  })
}

function stadiumSide(
  scene: T.Scene,
  length: number,
  depth: number,
  yaw: number,
  seats: T.Texture,
  rail: T.Texture,
) {
  const group = new T.Group()
  group.rotation.y = yaw
  const stand = new T.Mesh(new T.PlaneGeometry(length, 23), new T.MeshBasicMaterial({ map: seats }))
  stand.rotation.x = -Math.PI * 0.29
  stand.position.set(0, 8, -depth - 9)
  const board = new T.Mesh(new T.PlaneGeometry(length, 1.5), new T.MeshBasicMaterial({ map: rail }))
  board.position.set(0, 0.75, -depth + 0.4)
  group.add(stand, board)
  scene.add(group)
}

function goal(scene: T.Scene, side: number) {
  const net: number[] = []
  const line = (x: number, y: number, z: number, u: number, v: number, w: number) =>
    net.push(x, y, z, u, v, w)
  for (let z = -3.66; z <= 3.67; z += 0.305) {
    line(0, 2.44, z, 2.3, 2.44, z)
    line(2.3, 2.44, z, 2.3, 0, z)
  }
  for (let y = 0; y < 2.45; y += 0.305) {
    line(2.3, y, -3.66, 2.3, y, 3.66)
    for (const z of [-3.66, 3.66]) line(0, y, z, 2.3, y, z)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute("position", new T.Float32BufferAttribute(net, 3))
  const group = new T.Group()
  group.add(
    new T.LineSegments(
      geometry,
      new T.LineBasicMaterial({ color: 0xc9f7ff, transparent: true, opacity: 0.29 }),
    ),
  )
  const white = new T.MeshBasicMaterial({ color: 0xffffff })
  for (const z of [-3.66, 3.66]) {
    const post = new T.Mesh(new T.BoxGeometry(0.29, 2.44, 0.29), white)
    post.position.set(0, 1.22, z)
    group.add(post)
    const flag = new T.Mesh(new T.BoxGeometry(0.16, 2, 0.16), white)
    flag.position.set(0, 1, Math.sign(z) * 34)
    const cloth = new T.Mesh(new T.BoxGeometry(1.05, 0.65, 0.1), new T.MeshBasicMaterial({ color: 0xffd342 }))
    cloth.position.set(0.5, 1.85, flag.position.z)
    group.add(flag, cloth)
  }
  const bar = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 7.6), white)
  bar.position.y = 2.44
  group.add(bar)
  group.position.x = side * half
  group.rotation.y = side > 0 ? 0 : Math.PI
  scene.add(group)
}

function football() {
  const pattern = paint(512, 256, (c) => {
    c.fillStyle = "white"
    c.fillRect(0, 0, 512, 256)
    c.fillStyle = "#13202c"
    c.fillRect(0, 0, 512, 28)
    c.fillRect(0, 228, 512, 28)
    for (const y of [90, 166]) {
      for (let i = -1; i < 6; i++) {
        const x = (i + (y === 90 ? 0.25 : 0.75)) * 102.4
        c.beginPath()
        for (let j = 0; j < 5; j++) {
          const angle = j * Math.PI * 0.4
          c.lineTo(x + 33 * Math.sin(angle), y + 30 * Math.cos(angle) * (y === 90 ? 1 : -1))
        }
        c.closePath()
        c.fill()
      }
    }
  })
  return new T.Mesh(new T.SphereGeometry(1, 32, 24), new T.MeshStandardMaterial({ map: pattern }))
}

function makeTrailRig() {
  const group = new T.Group()
  group.visible = false

  const glowMap = paint(256, 64, (c) => {
    const h = c.createLinearGradient(0, 0, 256, 0)
    h.addColorStop(0, "rgba(255,255,255,0.06)")
    h.addColorStop(0.35, "rgba(255,255,255,0.45)")
    h.addColorStop(0.88, "rgba(255,255,255,0.95)")
    h.addColorStop(1, "rgba(255,255,255,1)")
    c.fillStyle = h
    c.fillRect(0, 0, 256, 64)
    c.globalCompositeOperation = "destination-in"
    const v = c.createLinearGradient(0, 0, 0, 64)
    v.addColorStop(0, "rgba(255,255,255,0)")
    v.addColorStop(0.25, "rgba(255,255,255,0.55)")
    v.addColorStop(0.5, "rgba(255,255,255,1)")
    v.addColorStop(0.75, "rgba(255,255,255,0.55)")
    v.addColorStop(1, "rgba(255,255,255,0)")
    c.fillStyle = v
    c.fillRect(0, 0, 256, 64)
  })

  const coreMap = paint(256, 32, (c) => {
    const h = c.createLinearGradient(0, 0, 256, 0)
    h.addColorStop(0, "rgba(255,255,255,0.18)")
    h.addColorStop(0.5, "rgba(255,255,255,0.88)")
    h.addColorStop(1, "rgba(255,255,255,1)")
    c.fillStyle = h
    c.fillRect(0, 0, 256, 32)
    c.globalCompositeOperation = "destination-in"
    const v = c.createLinearGradient(0, 0, 0, 32)
    v.addColorStop(0, "rgba(255,255,255,0)")
    v.addColorStop(0.35, "rgba(255,255,255,0.9)")
    v.addColorStop(0.5, "rgba(255,255,255,1)")
    v.addColorStop(0.65, "rgba(255,255,255,0.9)")
    v.addColorStop(1, "rgba(255,255,255,0)")
    c.fillStyle = v
    c.fillRect(0, 0, 256, 32)
  })

  const chevronMap = paint(128, 64, (c) => {
    c.clearRect(0, 0, 128, 64)
    c.strokeStyle = "#ffffff"
    c.lineWidth = 8
    c.lineCap = "round"
    c.lineJoin = "round"
    c.shadowColor = "#ffffff"
    c.shadowBlur = 10
    for (const x of [32, 92]) {
      c.beginPath()
      c.moveTo(x - 18, 12)
      c.lineTo(x + 12, 32)
      c.lineTo(x - 18, 52)
      c.stroke()
    }
  })
  chevronMap.wrapS = T.RepeatWrapping
  chevronMap.wrapT = T.ClampToEdgeWrapping

  const flareMap = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, "rgba(255,255,255,0.95)")
    g.addColorStop(0.35, "rgba(255,255,255,0.55)")
    g.addColorStop(0.7, "rgba(255,255,255,0.16)")
    g.addColorStop(1, "rgba(255,255,255,0)")
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

  const outerGeo = new T.PlaneGeometry(1, 3.1)
  outerGeo.translate(0.5, 0, 0)
  outerGeo.rotateX(-Math.PI / 2)
  const outerMat = new T.MeshBasicMaterial({
    map: glowMap,
    color: 0x34f5c5,
    transparent: true,
    opacity: 0.85,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const outer = new T.Mesh(outerGeo, outerMat)
  outer.position.y = 0.075

  const coreGeo = new T.PlaneGeometry(1, 1.05)
  coreGeo.translate(0.5, 0, 0)
  coreGeo.rotateX(-Math.PI / 2)
  const coreMat = new T.MeshBasicMaterial({
    map: coreMap,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const core = new T.Mesh(coreGeo, coreMat)
  core.position.y = 0.095

  const chevGeo = new T.PlaneGeometry(1, 2.2)
  chevGeo.translate(0.5, 0, 0)
  chevGeo.rotateX(-Math.PI / 2)
  const chevMat = new T.MeshBasicMaterial({
    map: chevronMap,
    color: 0xffe494,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const chevrons = new T.Mesh(chevGeo, chevMat)
  chevrons.position.y = 0.105

  const flareGeo = new T.PlaneGeometry(4.5, 4.5)
  flareGeo.rotateX(-Math.PI / 2)
  const flareMat = new T.MeshBasicMaterial({
    map: flareMap,
    color: 0x34f5c5,
    transparent: true,
    opacity: 0.85,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const flare = new T.Mesh(flareGeo, flareMat)
  flare.position.y = 0.11

  group.add(outer, core, chevrons, flare)

  return {
    group,
    update(start: T.Vector3, end: T.Vector3, progress: number, info: TrailInfo | undefined, active: boolean) {
      if (!active || !info || start.distanceToSquared(end) < 0.01) {
        group.visible = false
        return
      }
      const dist = start.distanceTo(end) * T.MathUtils.clamp(progress, 0.02, 1)
      const yaw = Math.atan2(end.z - start.z, end.x - start.x)
      group.visible = true

      outerMat.color.set(info.color)
      coreMat.color.set(info.glow)
      flareMat.color.set(info.color)

      const widthMul = info.kind === "shot" ? 1.28 : info.kind === "cross" ? 1.12 : 0.92
      for (const mesh of [outer, core, chevrons]) {
        mesh.position.x = start.x
        mesh.position.z = start.z
        mesh.rotation.y = -yaw
        mesh.scale.set(dist, 1, widthMul)
      }
      chevrons.visible = info.kind === "cross"
      if (info.kind === "cross") {
        chevronMap.repeat.set(Math.max(1, dist / 3.4), 1)
        chevronMap.offset.x = -progress * 0.85
      }
      core.scale.z = info.kind === "shot" ? 1.45 : 0.9
      outerMat.opacity = info.kind === "shot" ? 0.96 : 0.8

      flare.position.x = T.MathUtils.lerp(start.x, end.x, progress)
      flare.position.z = T.MathUtils.lerp(start.z, end.z, progress)
      flare.scale.setScalar(info.kind === "shot" ? 1.25 : 0.95)
    },
  }
}

export type TrailRig = ReturnType<typeof makeTrailRig>

export function makeStadium() {
  const scene = new T.Scene()
  scene.background = new T.Color(0x09131e)
  scene.fog = new T.FogExp2(0x061928, 0.002)
  const seats = terraces()
  const rail = paint(2048, 32, (c) => {
    c.fillStyle = "#11263c"
    c.fillRect(0, 0, 2048, 32)
    c.font = "bold 26px Arial"
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#b5fb58" : "#71bbff"
      c.fillText("TOUCHLINE", 256 * i + 55, 26)
      c.fillRect(256 * i, 0, 32, 32)
    }
  })
  for (const side of [-1, 1]) {
    stadiumSide(scene, 158, 40, side === 1 ? 0 : Math.PI, seats, rail)
    stadiumSide(scene, 118, 60, (side * Math.PI) / 2, seats, rail)
    goal(scene, side)
  }
  const floor = new T.Mesh(new T.PlaneGeometry(120, 80), new T.MeshBasicMaterial({ map: grass() }))
  floor.rotation.x = -Math.PI / 2
  const ball = football()
  const halo = paint(128, 128, (c) => {
    const light = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    light.addColorStop(0, "#042019")
    light.addColorStop(0.22, "#08261de6")
    light.addColorStop(0.3, "#ffffff55")
    light.addColorStop(0.54, "#ffffff95")
    light.addColorStop(0.58, "#fffffffb")
    light.addColorStop(0.61, "#ffffff44")
    light.addColorStop(1, "#ffffff00")
    c.fillStyle = light
    c.fillRect(0, 0, 128, 128)
  })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(8, 8),
    new T.MeshBasicMaterial({ map: halo, transparent: true }),
  )
  shadow.rotation.x = -Math.PI / 2
  const sun = new T.DirectionalLight(0xffffff, 2.7)
  sun.position.set(-8, 16, 5)
  scene.add(floor, ball, shadow, sun, new T.HemisphereLight(0xffffff, 0x496e56, 1.75))
  const tracks = paint(1440, 960, () => {})
  const lines = new T.Mesh(
    new T.PlaneGeometry(120, 80),
    new T.MeshBasicMaterial({ map: tracks, transparent: true, depthWrite: false }),
  )
  lines.position.y = 0.04
  lines.rotation.x = -Math.PI / 2
  const trail = makeTrailRig()
  const avatars = new T.Group()
  const outcomes = new T.Group()
  scene.add(lines, trail.group, outcomes, avatars)
  return { scene, ball, shadow, tracks, trail, avatars, outcomes }
}

function disposeObjectResources(obj: T.Object3D) {
  if ("geometry" in obj && obj.geometry instanceof T.BufferGeometry) {
    obj.geometry.dispose()
  }
  if ("material" in obj && obj.material) {
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const m of mats) {
      if (m && typeof m === "object") {
        const record = m as Record<string, unknown>
        if (record.map instanceof T.Texture) record.map.dispose()
        if (record.emissiveMap instanceof T.Texture) record.emissiveMap.dispose()
        if (record.alphaMap instanceof T.Texture) record.alphaMap.dispose()
        if ("dispose" in m && typeof m.dispose === "function") m.dispose()
      }
    }
  }
}

export function clearGroup(group: T.Group) {
  group.traverse((child) => {
    if (child !== group) disposeObjectResources(child)
  })
  group.clear()
}

function contrastInk(hex: string) {
  const clean = hex.replace(/^#/, "")
  if (clean.length !== 6) return "#08120e"
  const r = parseInt(clean.slice(0, 2), 16),
    g = parseInt(clean.slice(2, 4), 16),
    b = parseInt(clean.slice(4, 6), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 152 ? "#07130d" : "#ffffff"
}

function compactPlayerLabel(name: string) {
  const trimmed = name.trim()
  if (trimmed.length <= 18) return trimmed
  const parts = trimmed.split(/\s+/)
  if (parts.length >= 2) {
    const short = parts[0][0] + ". " + parts.slice(1).join(" ")
    if (short.length <= 19) return short
  }
  return trimmed.slice(0, 17) + "…"
}

function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}

function paintAvatarRing(color: string, primary: boolean) {
  return paint(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 12, 128, 128, 120)
    g.addColorStop(0, color + (primary ? "66" : "38"))
    g.addColorStop(0.58, color + (primary ? "2e" : "18"))
    g.addColorStop(1, color + "00")
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)

    c.strokeStyle = color
    c.lineWidth = primary ? 10 : 7
    c.shadowColor = color
    c.shadowBlur = primary ? 18 : 10
    c.beginPath()
    c.arc(128, 128, 86, 0, Math.PI * 2)
    c.stroke()

    if (primary) {
      c.strokeStyle = "#ffffffcc"
      c.lineWidth = 3.5
      c.beginPath()
      c.arc(128, 128, 66, 0, Math.PI * 2)
      c.stroke()
    }

    // Forward directional chevron (+Z in local body space).
    c.fillStyle = "#ffffff"
    c.beginPath()
    c.moveTo(128, 240)
    c.lineTo(108, 212)
    c.lineTo(148, 212)
    c.closePath()
    c.fill()
  })
}

function paintAvatarBadge(spec: AvatarSpec) {
  return paint(512, 144, (c) => {
    const label = compactPlayerLabel(spec.player)
    const num = spec.number?.trim()
    c.font = "800 38px Inter, system-ui, Arial, sans-serif"
    const textW = Math.min(350, c.measureText(label).width)
    const badgeW = num ? 86 : 26
    const totalW = Math.min(492, Math.max(196, badgeW + textW + 52))
    const left = (512 - totalW) / 2
    const top = 22
    const h = 98

    c.save()
    c.shadowColor = "#000000cc"
    c.shadowBlur = 18
    c.shadowOffsetY = 5
    roundRect(c, left, top, totalW, h, 26)
    c.fillStyle = spec.primary ? "rgba(7, 18, 25, 0.94)" : "rgba(8, 17, 24, 0.84)"
    c.fill()
    c.restore()

    roundRect(c, left, top, totalW, h, 26)
    c.lineWidth = spec.primary ? 4.5 : 3
    c.strokeStyle = spec.color
    c.stroke()

    if (num) {
      roundRect(c, left + 11, top + 11, 74, h - 22, 18)
      c.fillStyle = spec.color
      c.fill()
      c.fillStyle = contrastInk(spec.color)
      c.font = "900 36px Inter, system-ui, Arial, sans-serif"
      c.textAlign = "center"
      c.textBaseline = "middle"
      c.fillText(num, left + 48, top + h / 2 + 1)
    } else {
      c.fillStyle = spec.color
      c.beginPath()
      c.arc(left + 26, top + h / 2, 10, 0, Math.PI * 2)
      c.fill()
    }

    c.fillStyle = "#f4f8fc"
    c.font = "800 37px Inter, system-ui, Arial, sans-serif"
    c.textAlign = "left"
    c.textBaseline = "middle"
    c.fillText(label, left + (num ? 99 : 46), top + h / 2 + 1, totalW - (num ? 116 : 62))
  })
}

export function updateAvatars(group: T.Group, specs: AvatarSpec[]) {
  clearGroup(group)
  for (const spec of specs) {
    const pos = position(spec.point, spec.side)
    const goalX = (spec.side === "away" ? -1 : 1) * half
    const face = spec.facing ? position(spec.facing, spec.side) : new T.Vector3(goalX, 0, 0)
    const dx = face.x - pos.x,
      dz = face.z - pos.z
    const yaw = Math.hypot(dx, dz) > 0.15 ? Math.atan2(dx, dz) : Math.atan2(goalX - pos.x, -pos.z)

    const figure = new T.Group()
    figure.position.set(pos.x, 0, pos.z)
    figure.userData = { baseScale: spec.primary ? 1 : 0.82, primary: spec.primary }

    const ringGeo = new T.PlaneGeometry(4.6, 4.6)
    ringGeo.rotateX(-Math.PI / 2)
    const ring = new T.Mesh(
      ringGeo,
      new T.MeshBasicMaterial({
        map: paintAvatarRing(spec.color, spec.primary),
        transparent: true,
        depthWrite: false,
      }),
    )
    ring.position.y = 0.065
    ring.rotation.y = yaw

    const body = new T.Group()
    body.rotation.y = yaw

    const shortsMat = new T.MeshStandardMaterial({ color: 0x101923, roughness: 0.65 })
    const legs = new T.Mesh(new T.CylinderGeometry(0.3, 0.2, 0.96, 16), shortsMat)
    legs.position.y = 0.5

    const kitMat = new T.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: spec.primary ? 0.24 : 0.14,
      roughness: 0.36,
      metalness: 0.1,
    })
    const torso = new T.Mesh(new T.CylinderGeometry(0.54, 0.36, 1.12, 20), kitMat)
    torso.position.y = 1.44

    const shoulders = new T.Mesh(new T.CapsuleGeometry(0.22, 0.74, 8, 16), kitMat)
    shoulders.rotation.z = Math.PI / 2
    shoulders.position.y = 1.88

    const collar = new T.Mesh(
      new T.TorusGeometry(0.22, 0.05, 8, 18),
      new T.MeshBasicMaterial({ color: 0xf8fafc }),
    )
    collar.rotation.x = Math.PI / 2
    collar.position.y = 2.04

    const head = new T.Mesh(
      new T.SphereGeometry(0.35, 20, 16),
      new T.MeshStandardMaterial({ color: 0xf0c7a5, roughness: 0.48 }),
    )
    head.position.y = 2.42

    const hair = new T.Mesh(
      new T.SphereGeometry(0.365, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new T.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.72 }),
    )
    hair.position.y = 2.44

    body.add(legs, torso, shoulders, collar, head, hair)

    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: paintAvatarBadge(spec),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    )
    sprite.position.set(0, 3.62, 0)
    sprite.scale.set(5.7, 1.6, 1)
    sprite.renderOrder = 12

    figure.add(ring, body, sprite)
    group.add(figure)
  }
}

export function scaleAvatarsForZoom(group: T.Group, zoom: number) {
  const factor = T.MathUtils.lerp(1.06, 0.68, T.MathUtils.clamp(zoom, 0, 1))
  for (const child of group.children) {
    const base = typeof child.userData?.baseScale === "number" ? child.userData.baseScale : 1
    child.scale.setScalar(base * factor)
  }
}

export function updateOutcomeMarkers(
  group: T.Group,
  event: TrackerEvent | undefined,
) {
  clearGroup(group)
  if (!event?.start || !isFinishingAction(event)) return
  const outcome = classifyShotOutcome(event)
  const startPos = position(event.start, event.side)

  if (!event.end) {
    // Origin-only shot (e.g. from d.shots): show glowing shot origin pulse without fabricating end coords.
    const pulseTex = paint(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 10, 128, 128, 124)
      g.addColorStop(0, outcome.color + "88")
      g.addColorStop(0.45, outcome.color + "33")
      g.addColorStop(1, outcome.color + "00")
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
      c.strokeStyle = outcome.color
      c.lineWidth = 7
      for (const r of [56, 94, 118]) {
        c.globalAlpha = r === 56 ? 0.95 : r === 94 ? 0.65 : 0.35
        c.beginPath()
        c.arc(128, 128, r, 0, Math.PI * 2)
        c.stroke()
      }
    })
    const geo = new T.PlaneGeometry(7.8, 7.8)
    geo.rotateX(-Math.PI / 2)
    const pulse = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: pulseTex,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    pulse.position.set(startPos.x, 0.08, startPos.z)
    pulse.userData = { pulseOrigin: true }
    group.add(pulse)
    return
  }

  const endPos = position(event.end, event.side)
  const yaw = Math.atan2(startPos.x - endPos.x, startPos.z - endPos.z)

  const groundTex = paint(256, 256, (c) => {
    c.translate(128, 128)
    const glow = c.createRadialGradient(0, 0, 6, 0, 0, 120)
    glow.addColorStop(0, outcome.color + "aa")
    glow.addColorStop(0.55, outcome.color + "33")
    glow.addColorStop(1, outcome.color + "00")
    c.fillStyle = glow
    c.fillRect(-128, -128, 256, 256)

    c.strokeStyle = outcome.color
    c.fillStyle = outcome.color
    c.shadowColor = outcome.color
    c.shadowBlur = 16

    if (outcome.kind === "saved") {
      // Block ring / defensive shield arc
      c.lineWidth = 10
      c.beginPath()
      c.arc(0, 0, 84, 0, Math.PI * 2)
      c.stroke()
      c.strokeStyle = "#ffffff"
      c.lineWidth = 8
      c.beginPath()
      c.arc(0, 0, 56, -Math.PI * 0.65, Math.PI * 0.65)
      c.stroke()
    } else if (outcome.kind === "post") {
      // Woodwork / post starburst flash
      c.lineWidth = 8
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        c.beginPath()
        c.moveTo(Math.cos(a) * 22, Math.sin(a) * 22)
        c.lineTo(Math.cos(a) * (i % 2 === 0 ? 110 : 76), Math.sin(a) * (i % 2 === 0 ? 110 : 76))
        c.stroke()
      }
      c.fillStyle = "#ffffff"
      c.beginPath()
      c.arc(0, 0, 26, 0, Math.PI * 2)
      c.fill()
    } else if (outcome.kind === "off_target") {
      // Off-target X reticle marker
      c.lineWidth = 8
      c.beginPath()
      c.arc(0, 0, 88, 0, Math.PI * 2)
      c.stroke()
      c.lineWidth = 12
      c.lineCap = "round"
      for (const s of [-1, 1]) {
        c.beginPath()
        c.moveTo(-42, -42 * s)
        c.lineTo(42, 42 * s)
        c.stroke()
      }
    } else {
      // Goal ripple
      for (const r of [46, 86]) {
        c.lineWidth = r === 46 ? 10 : 6
        c.beginPath()
        c.arc(0, 0, r, 0, Math.PI * 2)
        c.stroke()
      }
    }
  })

  const groundGeo = new T.PlaneGeometry(5.4, 5.4)
  groundGeo.rotateX(-Math.PI / 2)
  const ground = new T.Mesh(
    groundGeo,
    new T.MeshBasicMaterial({
      map: groundTex,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  ground.position.set(endPos.x, 0.1, endPos.z)
  ground.userData = { impactMarker: true }
  group.add(ground)

  if (outcome.kind === "saved" || outcome.kind === "post") {
    const uprightTex = paint(256, 256, (c) => {
      c.translate(128, 128)
      c.strokeStyle = outcome.color
      c.fillStyle = outcome.color + "44"
      c.shadowColor = outcome.color
      c.shadowBlur = 20
      if (outcome.kind === "saved") {
        // Upright hexagonal energy block shield
        c.lineWidth = 11
        c.beginPath()
        c.moveTo(0, -96)
        c.lineTo(82, -52)
        c.lineTo(74, 42)
        c.lineTo(0, 98)
        c.lineTo(-74, 42)
        c.lineTo(-82, -52)
        c.closePath()
        c.fill()
        c.stroke()
      } else {
        // Upright post impact flash
        c.lineWidth = 10
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(Math.cos(a) * (i % 2 === 0 ? 108 : 68), Math.sin(a) * (i % 2 === 0 ? 108 : 68))
          c.stroke()
        }
      }
    })
    const upright = new T.Mesh(
      new T.PlaneGeometry(3.1, 2.5),
      new T.MeshBasicMaterial({
        map: uprightTex,
        transparent: true,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    upright.position.set(endPos.x, 1.25, endPos.z)
    upright.rotation.y = yaw
    upright.userData = { impactMarker: true }
    group.add(upright)
  }
}

export function animateOutcomeMarkers(group: T.Group, progress: number, nowMs: number) {
  for (const child of group.children) {
    if (child.userData?.pulseOrigin) {
      const wave = 1 + 0.16 * Math.sin(nowMs * 0.0055)
      child.scale.setScalar(wave)
    } else if (child.userData?.impactMarker) {
      const reveal = T.MathUtils.smoothstep(progress, 0.55, 1)
      const pulse = progress >= 1 ? 1 + 0.08 * Math.sin(nowMs * 0.006) : 0.65 + 0.55 * reveal
      child.scale.setScalar(Math.max(0.01, pulse * (0.35 + 0.65 * reveal)))
    }
  }
}

export function markEvent(map: T.CanvasTexture, event: TrackerEvent | undefined, color = "#34f5c5") {
  const c = map.image.getContext("2d")!
  c.setTransform(12, 0, 0, 12, 720, 480)
  c.clearRect(-60, -40, 120, 80)
  map.needsUpdate = true
  if (!event?.start) return
  c.lineCap = "round"
  c.lineJoin = "round"

  function path(from: Point, to: Point, style: TrailInfo, activeSegment: boolean) {
    const a = position(from, event?.side),
      b = position(to, event?.side)
    const distance = a.distanceTo(b)
    if (distance < 0.05) return
    c.save()
    c.translate(a.x, a.z)
    c.rotate(Math.atan2(b.z - a.z, b.x - a.x))

    // Outer soft ground glow
    c.strokeStyle = style.color + (activeSegment ? "55" : "44")
    c.shadowColor = style.color
    c.shadowBlur = activeSegment ? 14 : 9
    c.lineWidth = style.kind === "shot" ? 1.65 : 1.25
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(distance, 0)
    c.stroke()

    // Core line
    c.strokeStyle = activeSegment ? style.color + "aa" : style.color
    c.fillStyle = style.color
    c.lineWidth = style.kind === "shot" ? 0.82 : 0.62
    if (style.kind === "shot") c.setLineDash([1.15, 0.75])
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(distance, 0)
    c.stroke()
    c.setLineDash([])

    // Distinct golden chevron ticks along crosses
    if (style.kind === "cross" && distance > 4) {
      c.strokeStyle = style.glow
      c.lineWidth = 0.48
      for (let x = 2.8; x < distance - 2.4; x += 3.4) {
        c.beginPath()
        c.moveTo(x - 0.9, -1.05)
        c.lineTo(x + 0.35, 0)
        c.lineTo(x - 0.9, 1.05)
        c.stroke()
      }
    }

    c.beginPath()
    c.arc(0, 0, style.kind === "shot" ? 1.3 : 0.95, 0, 2 * Math.PI)
    c.fill()

    if (style.kind !== "shot" && distance > 2.6) {
      c.strokeStyle = style.color
      c.lineWidth = 0.62
      c.beginPath()
      c.moveTo(distance - 2.2, -1.32)
      c.lineTo(distance, 0)
      c.lineTo(distance - 2.2, 1.32)
      c.stroke()
    }
    c.restore()
  }

  for (const pass of event.passes ?? []) {
    path(pass.start, pass.end, classifyTrail({ start: pass.start, end: pass.end }), false)
  }

  if (event.end) {
    path(event.start, event.end, classifyTrail(event), true)
  } else {
    const origin = position(event.start, event.side)
    const dotColor = isFinishingAction(event) ? classifyShotOutcome(event).color : color
    c.fillStyle = dotColor
    c.strokeStyle = "#ffffff"
    c.shadowColor = dotColor
    c.shadowBlur = 12
    c.beginPath()
    c.arc(origin.x, origin.z, 1.45, 0, 2 * Math.PI)
    c.fill()
    c.lineWidth = 0.35
    c.stroke()
  }
}

export function disposeStadium(scene: T.Scene) {
  scene.traverse((obj) => {
    disposeObjectResources(obj)
  })
}
