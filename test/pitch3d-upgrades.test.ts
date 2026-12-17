import { test } from "node:test"
import assert from "node:assert/strict"
import * as T from "three"
import type { Detail, Shot, TrackerEvent } from "../lib/models"
import {
  activeTrailLegend,
  CAMERA_PRESETS,
  classifyShotOutcome,
  classifyTrail,
  collectRecordedAvatars,
  computeCameraRig,
  lookupMember,
  PLAYBACK_SPEEDS,
  playbackTimings,
  position,
  resolveKitColor,
  unifyShotEvents,
} from "../components/stadium"

const sampleDetail: Pick<Detail, "match" | "home" | "away"> = {
  match: {
    id: "m1",
    date: "2026-05-01T19:00:00Z",
    league: { id: "eng.1", name: "Premier League", country: "England" },
    home: { id: "h1", name: "Liverpool", abbr: "LIV", color: "c8102e" },
    away: { id: "a1", name: "Bournemouth", abbr: "BOU", color: "#000000" },
    status: "finished",
    clock: "FT",
    h: 2,
    a: 1,
    source: "ESPN",
  },
  home: {
    formation: "4-3-3",
    members: [
      {
        id: "p10",
        name: "Alexis Mac Allister",
        number: "10",
        starter: true,
        stats: {},
        points: [],
      },
      {
        id: "p11",
        name: "Mohamed Salah",
        number: "11",
        starter: true,
        stats: {},
        points: [],
      },
      {
        id: "p66",
        name: "Trent Alexander-Arnold",
        number: "66",
        starter: true,
        stats: {},
        points: [],
      },
    ],
  },
  away: {
    formation: "4-2-3-1",
    members: [
      {
        id: "s991",
        sofaId: "991",
        name: "Amine Adli",
        number: "21",
        starter: true,
        stats: {},
        points: [],
      },
    ],
  },
}

test("classifyTrail distinguishes pass, flank-to-box or named cross, and shot/goal/penalty", () => {
  const pass = classifyTrail({
    kind: "play",
    title: "Chuyền bóng",
    text: "Alexis Mac Allister chuyền bóng.",
    start: { x: 42, y: 48 },
    end: { x: 64, y: 52 },
  })
  assert.equal(pass.kind, "pass")
  assert.equal(pass.label, "Chuyền bóng")
  assert.equal(pass.color, "#34f5c5")

  const crossByCoords = classifyTrail({
    kind: "play",
    title: "Chuyền bóng",
    text: "Đường bóng từ biên vào vòng cấm",
    start: { x: 78, y: 12 },
    end: { x: 89, y: 51 },
  })
  assert.equal(crossByCoords.kind, "cross")
  assert.equal(crossByCoords.label, "Tạt bóng")
  assert.equal(crossByCoords.color, "#ffb830")

  const crossByText = classifyTrail({
    kind: "play",
    title: "Tạt bóng",
    text: "Trent Alexander-Arnold tạt bóng.",
    start: { x: 72, y: 26 },
    end: { x: 84, y: 45 },
  })
  assert.equal(crossByText.kind, "cross")
  assert.equal(crossByText.color, "#ffb830")

  for (const kind of ["shot", "goal", "penalty"] as const) {
    const shot = classifyTrail({
      kind,
      title: "Dứt điểm",
      text: "Mohamed Salah dứt điểm.",
      start: { x: 88, y: 46 },
      end: { x: 100, y: 50 },
    })
    assert.equal(shot.kind, "shot")
    assert.equal(shot.label, "Dứt điểm")
    assert.equal(shot.color, "#ff4d6d")
  }
})

test("activeTrailLegend highlights active pass, cross, and shot trails and hides on unlocated events", () => {
  assert.deepEqual(
    activeTrailLegend({
      id: "y1",
      time: "22′",
      kind: "yellow",
      title: "Thẻ vàng",
      text: "Nhận thẻ vàng.",
    }),
    [],
  )

  const legend = activeTrailLegend({
    id: "g1",
    time: "55′",
    side: "home",
    kind: "goal",
    title: "Vào!",
    text: "Mohamed Salah ghi bàn.",
    start: { x: 90, y: 50 },
    end: { x: 100, y: 49 },
    passes: [
      { start: { x: 55, y: 40 }, end: { x: 74, y: 12 } },
      { start: { x: 74, y: 12 }, end: { x: 90, y: 50 } },
    ],
  })
  assert.equal(legend.length, 3)
  assert.deepEqual(
    legend.map((i) => [i.kind, i.active]),
    [
      ["pass", true],
      ["cross", true],
      ["shot", true],
    ],
  )
})

test("resolveKitColor, lookupMember, and collectRecordedAvatars enforce jersey lookup and data honesty", () => {
  assert.equal(resolveKitColor("c8102e", "home"), "#c8102e")
  assert.equal(resolveKitColor("#000000", "away"), "#3b82f6")
  assert.equal(resolveKitColor(undefined, "home"), "#22c55e")
  assert.equal(resolveKitColor("invalid", "away"), "#38bdf8")

  assert.equal(lookupMember(sampleDetail, "home", "Mohamed Salah", "p11")?.number, "11")
  assert.equal(lookupMember(sampleDetail, "home", "Mac Allister")?.number, "10")
  assert.equal(lookupMember(sampleDetail, "away", "Amine Adli", "991")?.number, "21")

  // Unlocated events produce zero avatars (never invent player coordinates).
  assert.deepEqual(
    collectRecordedAvatars(sampleDetail, {
      id: "card1",
      time: "14′",
      side: "home",
      player: "Mohamed Salah",
      kind: "yellow",
      title: "Thẻ vàng",
      text: "Mohamed Salah nhận thẻ vàng.",
    }),
    [],
  )

  const goalWithBuildup: TrackerEvent = {
    id: "g2",
    time: "68′",
    side: "home",
    player: "Mohamed Salah",
    playerId: "p11",
    kind: "goal",
    title: "Vào!",
    text: "Mohamed Salah ghi bàn.",
    start: { x: 89, y: 48 },
    end: { x: 100, y: 51 },
    passes: [{ start: { x: 75, y: 14 }, end: { x: 89, y: 48 } }],
    buildup: {
      source: "ESPN",
      assist: "Trent Alexander-Arnold",
      steps: [
        {
          id: "step1",
          time: "67:52",
          side: "home",
          player: "Trent Alexander-Arnold",
          playerId: "p66",
          kind: "play",
          title: "Tạt bóng",
          text: "Trent Alexander-Arnold tạt bóng.",
          start: { x: 75, y: 14 },
          end: { x: 89, y: 48 },
        },
        {
          id: "g2",
          time: "67:55",
          side: "home",
          player: "Mohamed Salah",
          playerId: "p11",
          kind: "goal",
          title: "Vào!",
          text: "Mohamed Salah ghi bàn.",
          start: { x: 89, y: 48 },
          end: { x: 100, y: 51 },
        },
      ],
    },
  }

  const avatars = collectRecordedAvatars(sampleDetail, goalWithBuildup)
  assert.equal(avatars.length, 2)
  assert.equal(avatars[0].player, "Mohamed Salah")
  assert.equal(avatars[0].number, "11")
  assert.equal(avatars[0].color, "#c8102e")
  assert.equal(avatars[0].primary, true)
  assert.equal(avatars[1].player, "Trent Alexander-Arnold")
  assert.equal(avatars[1].number, "66")
  assert.equal(avatars[1].primary, false)
})

test("classifyShotOutcome and unifyShotEvents merge tracker shots and d.shots without fabricating end points", () => {
  assert.equal(classifyShotOutcome({ result: "SavedShot" }).label, "Bị cản phá")
  assert.equal(classifyShotOutcome({ result: "Blocked" }).label, "Bị cản phá")
  assert.equal(classifyShotOutcome({ title: "Sút trúng đích" }).label, "Bị cản phá")
  assert.equal(classifyShotOutcome({ result: "ShotOnPost" }).label, "Trúng cột/xà")
  assert.equal(classifyShotOutcome({ title: "Bóng chạm khung gỗ" }).label, "Trúng cột/xà")
  assert.equal(classifyShotOutcome({ result: "MissedShots" }).label, "Chệch khung thành")
  assert.equal(classifyShotOutcome({ title: "Dứt điểm chệch khung thành" }).label, "Chệch khung thành")
  assert.equal(classifyShotOutcome({ goal: true, result: "Goal" }).label, "Bàn thắng")

  const tracker: TrackerEvent[] = [
    {
      id: "t-goal",
      time: "18′",
      side: "home",
      player: "Mohamed Salah",
      kind: "goal",
      title: "Vào!",
      text: "Mohamed Salah ghi bàn.",
      start: { x: 88, y: 47 },
      end: { x: 100, y: 50 },
      score: [1, 0],
    },
    {
      id: "t-unlocated-shot",
      time: "34′",
      side: "home",
      player: "Alexis Mac Allister",
      kind: "shot",
      title: "Cú sút bị chặn",
      text: "Alexis Mac Allister dứt điểm.",
    },
  ]

  const shots: Shot[] = [
    // Duplicate of t-goal: should enrich xG without duplicating
    {
      side: "home",
      player: "Mohamed Salah",
      minute: 18,
      x: 88.2,
      y: 47.1,
      goal: true,
      xg: 0.42,
      result: "Goal",
    },
    // Enriches t-unlocated-shot with recorded start & xG without fabricating end
    {
      side: "home",
      player: "Alexis Mac Allister",
      minute: 34,
      x: 76.5,
      y: 51.2,
      goal: false,
      xg: 0.08,
      result: "BlockedShot",
    },
    // New woodwork shot only in d.shots
    {
      side: "away",
      player: "Amine Adli",
      playerId: "991",
      minute: 51,
      x: 83.4,
      y: 39.5,
      goal: false,
      xg: 0.19,
      result: "ShotOnPost",
    },
    // New off-target shot only in d.shots
    {
      side: "away",
      player: "Amine Adli",
      minute: 77,
      x: 79.1,
      y: 62.0,
      goal: false,
      xg: 0.06,
      result: "MissedShots",
    },
  ]

  const unified = unifyShotEvents(tracker, shots, sampleDetail.match)
  assert.equal(unified.length, 4)
  assert.equal(unified[0].id, "t-goal")
  assert.equal(unified[0].xg, 0.42)
  assert.deepEqual(unified[0].end, { x: 100, y: 50 })

  assert.equal(unified[1].id, "t-unlocated-shot")
  assert.deepEqual(unified[1].start, { x: 76.5, y: 51.2 })
  assert.equal(unified[1].end, undefined)
  assert.equal(unified[1].xg, 0.08)

  assert.equal(unified[2].title, "Trúng cột/xà")
  assert.deepEqual(unified[2].start, { x: 83.4, y: 39.5 })
  assert.equal(unified[2].end, undefined)

  assert.equal(unified[3].title, "Chệch khung thành")
  assert.deepEqual(unified[3].start, { x: 79.1, y: 62.0 })
  assert.equal(unified[3].end, undefined)
})

test("playbackTimings and computeCameraRig support slow-mo, tactical view, ball tracking, and shot auto-zoom", () => {
  assert.deepEqual(PLAYBACK_SPEEDS, [0.25, 0.5, 1, 2])
  assert.deepEqual(
    CAMERA_PRESETS.map((p) => p.label),
    ["Điện ảnh", "Chiến thuật", "Tự do"],
  )

  const slow = playbackTimings(0.25)
  assert.equal(slow.ballMs, 3600)
  assert.equal(slow.zoomMs, 1680)
  assert.equal(slow.flatSec, 3.2)
  assert.equal(slow.buildupMs, 7200)

  const fast = playbackTimings(2)
  assert.equal(fast.ballMs, 450)
  assert.equal(fast.buildupMs, 900)

  const start = position({ x: 95, y: 47 }, "home")
  const end = position({ x: 100, y: 49.1 }, "home")
  const midBall = new T.Vector3().lerpVectors(start, end, 0.5)

  const cineStart = computeCameraRig({
    preset: "cinematic",
    focus: false,
    finishing: true,
    hasEvent: true,
    progress: 0,
    zoomTransition: 0,
    start,
    end,
    ballPos: start,
    angle: 0,
    tilt: 0,
  })
  const cineMid = computeCameraRig({
    preset: "cinematic",
    focus: false,
    finishing: true,
    hasEvent: true,
    progress: 0.5,
    zoomTransition: 0,
    start,
    end,
    ballPos: midBall,
    angle: 0,
    tilt: 0,
  })
  const cineRest = computeCameraRig({
    preset: "cinematic",
    focus: false,
    finishing: true,
    hasEvent: true,
    progress: 1,
    zoomTransition: 0,
    start,
    end,
    ballPos: end,
    angle: 0,
    tilt: 0,
  })

  // Auto-zoom surges dynamically mid-shot and tracks ball movement toward goalmouth
  assert.ok(cineMid.zoom > cineStart.zoom + 0.4)
  assert.ok(cineMid.zoom > cineRest.zoom + 0.4)
  assert.ok(cineMid.target.x > cineStart.target.x)

  // Overhead tactical view keeps high-altitude strategic top-down angle over full pitch
  const tactical = computeCameraRig({
    preset: "tactical",
    focus: false,
    finishing: true,
    hasEvent: true,
    progress: 0.5,
    zoomTransition: 0,
    start,
    end,
    ballPos: midBall,
    angle: 0,
    tilt: 0,
  })
  assert.ok(tactical.pitch > 1.4)
  assert.equal(tactical.zoom, 0)
  assert.equal(tactical.target.length(), 0)

  // Verify screen-space tag anchor compatibility for home wide (>70%), home close-up (<55%), and away wide (<30%)
  function projectAnchor(
    shotStart: { x: number; y: number },
    shotEnd: { x: number; y: number },
    side: "home" | "away",
    focus: boolean,
  ) {
    const cam = new T.PerspectiveCamera(35, 528 / 336, 0.5, 380)
    const s = position(shotStart, side)
    const e = position(shotEnd, side)
    const rig = computeCameraRig({
      preset: "cinematic",
      focus,
      finishing: true,
      hasEvent: true,
      progress: 1,
      zoomTransition: focus ? 1 : 0,
      start: s,
      end: e,
      ballPos: e,
      angle: 0,
      tilt: 0,
    })
    const sin = Math.sin(rig.yaw),
      cos = Math.cos(rig.yaw),
      up = Math.sin(rig.pitch),
      flat = Math.cos(rig.pitch)
    let dist = 0
    const f = 1 / Math.tan(T.MathUtils.degToRad(cam.fov / 2))
    for (const x of [-53, 53])
      for (const z of [-34, 34]) {
        const h = x * cos - z * sin,
          d = x * sin + z * cos
        dist = Math.max(
          dist,
          d * flat + f * Math.max(Math.abs(h) / cam.aspect / 0.93, (Math.abs(d) * up) / 0.85),
        )
      }
    dist = T.MathUtils.lerp(dist, Math.max(35, s.distanceTo(e) * 2.1 + 12), rig.zoom)
    cam.position.set(sin * flat, up, cos * flat).multiplyScalar(dist).add(rig.target)
    cam.lookAt(rig.target)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    const projected = s.clone().project(cam)
    return T.MathUtils.clamp(50 + projected.x * 50, 21, 79)
  }

  assert.ok(projectAnchor({ x: 95, y: 47 }, { x: 100, y: 49.1 }, "home", false) > 70)
  assert.ok(projectAnchor({ x: 95, y: 47 }, { x: 100, y: 49.1 }, "home", true) < 55)
  assert.ok(projectAnchor({ x: 91.1, y: 49.8 }, { x: 100, y: 47.8 }, "away", false) < 30)
})
