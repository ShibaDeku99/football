"use client"
import { useEffect, useRef } from "react"
import { useReducedMotion } from "framer-motion"
import { MathUtils, PerspectiveCamera, Vector3, WebGLRenderer } from "three"
import type { Detail, TrackerAction, TrackerEvent } from "@/lib/models"
import {
  animateOutcomeMarkers,
  classifyShotOutcome,
  classifyTrail,
  collectRecordedAvatars,
  computeCameraRig,
  disposeStadium,
  isFinishingAction,
  makeStadium,
  markEvent,
  playbackTimings,
  position,
  scaleAvatarsForZoom,
  updateAvatars,
  updateOutcomeMarkers,
  type CameraPreset,
  type PlaybackSpeed,
  type TrailInfo,
} from "./stadium"

type ShowConfig = {
  d?: Pick<Detail, "match" | "home" | "away">
  event?: TrackerEvent
  sequenceSteps?: TrackerAction[]
  stepIndex?: number
  eventKey: string
  focus: boolean
  preset: CameraPreset
  speed: PlaybackSpeed
  reduce: boolean
}

function mount(canvas: HTMLCanvasElement, tag: HTMLSpanElement, unavailable: () => void) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false })
  if (!gl) return
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true })
  renderer.setPixelRatio(MathUtils.clamp(window.devicePixelRatio, 1.5, 2))
  const { scene, ball, shadow, tracks, trail, avatars, outcomes } = makeStadium()
  const camera = new PerspectiveCamera(35, 1, 0.5, 380)
  const smoothTarget = new Vector3(),
    ballGround = new Vector3(),
    start = new Vector3(),
    end = new Vector3()
  let hasTargetInit = false
  let angle = 0,
    tilt = 0,
    frame = 0,
    ballStarted = 0,
    zoomStarted = 0,
    pulseUntil = 0,
    progress = 1,
    cameraProgress = 1
  let zoomTransition = 0,
    fromZoom = 0,
    toZoom = 0
  let currentPreset: CameraPreset = "cinematic"
  let currentFocus = false
  let currentSpeed: PlaybackSpeed = 1
  let currentEvent: TrackerEvent | undefined
  let currentTrail: TrailInfo | undefined
  let finishing = false
  let lastEventKey = ""
  let pointer: { x: number; y: number; angle: number; tilt: number } | undefined

  function draw(now = performance.now(), smooth = false) {
    const hasEvent = !!currentEvent?.start
    if (hasEvent) {
      ballGround.lerpVectors(start, end, progress)
      ballGround.y = 0
    } else {
      ballGround.set(0, 0, 0)
    }

    const rig = computeCameraRig({
      preset: currentPreset,
      focus: currentFocus,
      finishing,
      hasEvent,
      progress: cameraProgress,
      zoomTransition,
      start,
      end,
      ballPos: ballGround,
      angle,
      tilt,
    })

    if (!smooth || !hasTargetInit) {
      smoothTarget.copy(rig.target)
      hasTargetInit = true
    } else {
      smoothTarget.lerp(rig.target, 0.26)
      if (cameraProgress >= 1 && smoothTarget.distanceTo(rig.target) < 0.02) {
        smoothTarget.copy(rig.target)
      }
    }

    const { yaw, pitch, zoom } = rig
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw),
      up = Math.sin(pitch),
      flat = Math.cos(pitch)
    // Fit every touchline corner in the camera frustum, even while orbiting or in overhead tactical view.
    let distance = 0
    const f = 1 / Math.tan(MathUtils.degToRad(camera.fov / 2))
    const padX = currentPreset === "tactical" ? 0.91 : 0.93
    const padY = currentPreset === "tactical" ? 0.87 : 0.85
    for (const x of [-53, 53])
      for (const z of [-34, 34]) {
        const horizontal = x * cos - z * sin,
          depth = x * sin + z * cos
        distance = Math.max(
          distance,
          depth * flat +
            f * Math.max(Math.abs(horizontal) / camera.aspect / padX, (Math.abs(depth) * up) / padY),
        )
      }
    distance = MathUtils.lerp(distance, Math.max(35, start.distanceTo(end) * 2.1 + 12), zoom)
    camera.position
      .set(sin * flat, up, cos * flat)
      .multiplyScalar(distance)
      .add(smoothTarget)
    camera.lookAt(smoothTarget)

    if (ball.visible) {
      const radius = MathUtils.lerp(canvas.clientWidth < 400 ? 2.25 : 1.85, 0.74, zoom)
      ball.scale.setScalar(radius)
      ball.position.copy(ballGround)
      ball.position.y = radius
      const segDist = start.distanceTo(end)
      if (segDist > 0.01) {
        const axis = new Vector3(end.z - start.z, 0, start.x - end.x).normalize()
        ball.quaternion.setFromAxisAngle(axis, (progress * segDist) / radius)
      }
      shadow.scale.setScalar(radius / 1.15)
      shadow.position.copy(ball.position)
      shadow.position.y = 0.07
      trail.update(start, end, progress, currentTrail, !!currentEvent?.end && segDist > 0.01)
    } else {
      trail.update(start, end, 0, undefined, false)
    }

    scaleAvatarsForZoom(avatars, zoom)
    animateOutcomeMarkers(outcomes, progress, now)

    renderer.render(scene, camera)
    if (!tag.hidden) {
      const screen = start.clone().project(camera)
      tag.style.left = MathUtils.clamp(50 + screen.x * 50, 21, 79) + "%"
      tag.style.top = MathUtils.clamp(50 - screen.y * 50, 4, 96) + "%"
      tag.style.transform = screen.y > 0.52 ? "translate(-50%,18px)" : "translate(-50%,calc(-100% - 18px))"
    }
  }

  function animate(now: number) {
    const timings = playbackTimings(currentSpeed)
    const ballElapsed = now - ballStarted
    if (progress < 1) {
      progress = MathUtils.clamp(ballElapsed / timings.ballMs, 0, 1)
    }
    if (cameraProgress < 1) {
      cameraProgress = MathUtils.clamp(ballElapsed / timings.ballMs, 0, 1)
    }
    const zoomT = MathUtils.smoothstep(now - zoomStarted, 0, timings.zoomMs)
    zoomTransition = MathUtils.lerp(fromZoom, toZoom, zoomT)
    const settlingTarget = smoothTarget.distanceToSquared(
      computeCameraRig({
        preset: currentPreset,
        focus: currentFocus,
        finishing,
        hasEvent: !!currentEvent?.start,
        progress: cameraProgress,
        zoomTransition,
        start,
        end,
        ballPos: ballGround,
        angle,
        tilt,
      }).target,
    ) > 0.0005
    draw(now, true)
    if (progress < 1 || cameraProgress < 1 || zoomT < 1 || now < pulseUntil || settlingTarget) {
      frame = requestAnimationFrame(animate)
    }
  }

  function syncSize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return false
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    return true
  }

  function resize() {
    if (syncSize()) draw(performance.now(), false)
  }

  function orbit(x: number, y: number) {
    const maxYaw = currentPreset === "orbit" ? Math.PI : 1.15
    const maxTilt = currentPreset === "tactical" ? 0.25 : 0.58
    angle = MathUtils.clamp(x, -maxYaw, maxYaw)
    tilt = MathUtils.clamp(y, -0.45, maxTilt)
    draw(performance.now(), false)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  canvas.addEventListener("webglcontextlost", unavailable)

  return {
    show(cfg: ShowConfig) {
      cancelAnimationFrame(frame)
      const { d, event, sequenceSteps, stepIndex, eventKey, focus, preset, speed, reduce } = cfg
      const sameEvent = eventKey === lastEventKey
      lastEventKey = eventKey
      const presetChanged = preset !== currentPreset
      currentPreset = preset
      currentFocus = focus
      currentSpeed = speed

      if (!sameEvent) {
        currentEvent = event
        finishing = isFinishingAction(event)
        currentTrail = event?.start ? classifyTrail(event) : undefined
        const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim() || "#b5fb58"
        const haloColor =
          event?.start && finishing
            ? classifyShotOutcome(event).color
            : currentTrail?.color ?? accent
        markEvent(tracks, event, haloColor)
        shadow.material.color.set(haloColor)
        updateAvatars(avatars, collectRecordedAvatars(d, event, sequenceSteps, stepIndex))
        updateOutcomeMarkers(outcomes, event)

        ball.visible = shadow.visible = !!event?.start
        tag.hidden = !event?.start || !event.player
        if (event?.start) {
          start.copy(position(event.start, event.side))
          end.copy(position(event.end ?? event.start, event.side))
        } else {
          start.set(0, 0, 0)
          end.set(0, 0, 0)
        }
      } else if (presetChanged) {
        angle = 0
        tilt = 0
      }

      toZoom = focus && event?.start ? 1 : 0
      if (reduce || !event?.start) {
        zoomTransition = toZoom
      }
      fromZoom = zoomTransition

      const now = performance.now()
      const timings = playbackTimings(currentSpeed)

      if (!sameEvent) {
        // Only recorded ground coordinates are used. Never guess 3D ball flight height or fake end points.
        const hasPath = !!event?.start && !!event.end && !start.equals(end)
        progress = !reduce && hasPath ? 0 : 1
        // Origin-only shots still get a cinematic auto-zoom pulse & ground origin pulse without fake end points.
        cameraProgress = !reduce && event?.start && (hasPath || finishing) ? 0 : 1
        ballStarted = now
        pulseUntil = !reduce && event?.start && !event.end && finishing ? now + timings.ballMs : 0
      }

      zoomStarted = now
      if (syncSize()) {
        draw(now, hasTargetInit && !reduce)
      }
      if (
        !reduce &&
        (progress < 1 ||
          cameraProgress < 1 ||
          toZoom !== fromZoom ||
          now < pulseUntil ||
          presetChanged)
      ) {
        frame = requestAnimationFrame(animate)
      }
    },
    down(x: number, y: number) {
      pointer = { x, y, angle, tilt }
    },
    move(x: number, y: number) {
      if (pointer)
        orbit(
          pointer.angle + ((pointer.x - x) / canvas.clientWidth) * 2.6,
          pointer.tilt + ((y - pointer.y) / canvas.clientHeight) * 1.2,
        )
    },
    up() {
      pointer = undefined
    },
    key(key: string) {
      if (key === "Home") orbit(0, 0)
      else if (key === "ArrowLeft" || key === "ArrowRight")
        orbit(angle + (key === "ArrowLeft" ? -0.15 : 0.15), tilt)
      else if (key === "ArrowUp" || key === "ArrowDown")
        orbit(angle, tilt + (key === "ArrowUp" ? 0.1 : -0.1))
      else return false
      return true
    },
    destroy() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener("webglcontextlost", unavailable)
      disposeStadium(scene)
      renderer.dispose()
    },
  }
}

export default function Pitch3D({
  d,
  event,
  sequenceSteps,
  stepIndex,
  version,
  focus,
  preset = "cinematic",
  speed = 1,
  unavailable,
}: {
  d?: Pick<Detail, "match" | "home" | "away">
  event?: TrackerEvent
  sequenceSteps?: TrackerAction[]
  stepIndex?: number
  version: number
  focus: boolean
  preset?: CameraPreset
  speed?: PlaybackSpeed
  unavailable: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    label = useRef<HTMLSpanElement>(null)
  const stadium = useRef<ReturnType<typeof mount>>(undefined)
  const reduce = useReducedMotion()
  useEffect(() => {
    try {
      stadium.current = mount(canvas.current!, label.current!, unavailable)
      if (!stadium.current) unavailable()
    } catch {
      unavailable()
    }
    return () => {
      stadium.current?.destroy()
      stadium.current = undefined
    }
  }, [unavailable])

  const eventKey = `${event?.id ?? "none"}:${version}:${stepIndex ?? -1}:${event?.start?.x ?? ""}:${event?.end?.x ?? ""}:${d?.home.members.length ?? 0}`
  useEffect(() => {
    stadium.current?.show({
      d,
      event,
      sequenceSteps,
      stepIndex,
      eventKey,
      focus,
      preset,
      speed,
      reduce: !!reduce,
    })
  }, [d, event, sequenceSteps, stepIndex, eventKey, focus, preset, speed, reduce])

  return (
    <>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label={
          "Sân bóng 3D" +
          (event ? " · " + event.time + " " + event.title : "") +
          ". Kéo hoặc dùng phím mũi tên để xoay, nhấn Home để đặt lại."
        }
        onPointerDown={(e) => {
          if (e.isPrimary) {
            e.currentTarget.setPointerCapture(e.pointerId)
            stadium.current?.down(e.clientX, e.clientY)
          }
        }}
        onPointerMove={(e) => {
          if (e.isPrimary) stadium.current?.move(e.clientX, e.clientY)
        }}
        onLostPointerCapture={() => stadium.current?.up()}
        onKeyDown={(e) => {
          if (stadium.current?.key(e.key)) e.preventDefault()
        }}
        onDoubleClick={() => stadium.current?.key("Home")}
      />
      <span className="tracker-tag" ref={label} hidden>
        {event?.player}
      </span>
    </>
  )
}
