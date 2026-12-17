import { test } from "node:test"
import assert from "node:assert/strict"
import Module from "node:module"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { Detail, Member } from "../lib/models"
import { recordTracker } from "../lib/server/tracker"
import { detail } from "../lib/server/providers"
import {
  DEEP_STATS_SECTIONS,
  XT_GRID,
  buildExpectedThreat,
  buildLivePlayerRatings,
  buildPassingNetwork,
  buildPlayerComparison,
  buildShotComparison,
  buildTeamDominance,
  classifyShotZone,
  deltaXt,
  toPhysicalPitch,
  xtAt,
} from "../lib/deep-stats"

const extensions = (Module as unknown as { _extensions: Record<string, (m: { exports: unknown }) => void> })
  ._extensions
extensions[".css"] ??= (m) => {
  m.exports = new Proxy(
    {},
    { get: (_, key) => (key === "__esModule" ? false : typeof key === "string" ? key : undefined) },
  )
}

function makeMember(
  id: string,
  name: string,
  number: string,
  position: string,
  starter = true,
  rating?: number,
  points: { x: number; y: number }[] = [],
  stats: Record<string, number> = {},
): Member {
  return {
    id,
    name,
    number,
    position,
    starter,
    rating,
    points,
    stats: rating != null ? { rating, ...stats } : stats,
  }
}

function makeFixture(): Detail {
  return {
    match: {
      id: "999001",
      date: "2026-12-12T15:00:00Z",
      league: { id: "eng.1", name: "Premier League", country: "England" },
      home: { id: "359", name: "Arsenal", abbr: "ARS", color: "#ef0107" },
      away: { id: "363", name: "Chelsea", abbr: "CHE", color: "#034694" },
      status: "finished",
      clock: "FT",
      h: 2,
      a: 1,
      source: "ESPN",
    },
    incidents: [
      { side: "home", playerId: "h7", time: "24′", title: "Bukayo Saka", kind: "goal" },
      { side: "away", playerId: "a10", time: "52′", title: "Cole Palmer", kind: "goal" },
      { side: "away", playerId: "a25", time: "61′", title: "Moisés Caicedo", kind: "yellow" },
      {
        side: "home",
        playerId: "h19",
        outId: "h11",
        time: "68′",
        title: "Leandro Trossard",
        detail: "Gabriel Martinelli",
        kind: "sub",
      },
      { side: "home", playerId: "h19", time: "81′", title: "Leandro Trossard", kind: "goal" },
    ],
    stats: [
      { name: "Possession", home: 57, away: 43, percent: true },
      { name: "Shots", home: 4, away: 2 },
      { name: "Shots on target", home: 3, away: 1 },
      { name: "Expected goals (xG)", home: 1.48, away: 0.62 },
      { name: "Passes", home: 510, away: 390 },
      { name: "Pass accuracy", home: 86, away: 81, percent: true },
    ],
    home: {
      formation: "4-3-3",
      coach: "Mikel Arteta",
      members: [
        makeMember("h1", "David Raya", "22", "GK", true, 7.1, [{ x: 10, y: 50 }], { saves: 1, touches: 34, totalPass: 28, accuratePass: 24 }),
        makeMember("h2", "William Saliba", "2", "CB", true, 7.3, [{ x: 32, y: 62 }, { x: 35, y: 58 }], { touches: 78, totalPass: 68, accuratePass: 63, totalTackle: 3 }),
        makeMember("h6", "Gabriel Magalhães", "6", "CB", true, 7.2, [{ x: 30, y: 38 }], { touches: 72, totalPass: 62, accuratePass: 57, clearances: 4 }),
        makeMember("h4", "Ben White", "4", "RB", true, 7.0, [{ x: 48, y: 84 }], { touches: 64, totalPass: 50, accuratePass: 43 }),
        makeMember("h3", "Jurriën Timber", "12", "LB", true, 6.9, [{ x: 46, y: 18 }], { touches: 61, totalPass: 48, accuratePass: 41 }),
        makeMember("h41", "Declan Rice", "41", "DM", true, 7.6, [{ x: 54, y: 46 }, { x: 58, y: 50 }], { touches: 82, totalPass: 70, accuratePass: 64, interceptions: 3 }),
        makeMember("h8", "Martin Ødegaard", "8", "CM", true, 8.5, [{ x: 68, y: 64 }, { x: 74, y: 60 }], { touches: 86, totalPass: 66, accuratePass: 58, goalAssists: 2, keyPass: 4 }),
        makeMember("h23", "Mikel Merino", "23", "CM", true, 7.0, [{ x: 59, y: 34 }], { touches: 52, totalPass: 42, accuratePass: 36 }),
        makeMember("h7", "Bukayo Saka", "7", "RW", true, 8.3, [{ x: 79, y: 80 }, { x: 88, y: 66 }], { touches: 58, totalPass: 36, accuratePass: 30, totalGoals: 1, totalShots: 2, shotsOnTarget: 2, xg: 0.72 }),
        makeMember("h29", "Kai Havertz", "29", "ST", true, 6.8, [{ x: 76, y: 50 }], { touches: 38, totalPass: 24, accuratePass: 18, totalShots: 1, xg: 0.14 }),
        makeMember("h11", "Gabriel Martinelli", "11", "LW", true, 6.7, [{ x: 75, y: 20 }], { touches: 34, totalPass: 20, accuratePass: 16 }),
        makeMember("h19", "Leandro Trossard", "19", "LW", false, 7.8, [{ x: 84, y: 35 }], { subIns: 1, touches: 18, totalPass: 11, accuratePass: 9, totalGoals: 1, totalShots: 1, shotsOnTarget: 1, xg: 0.62 }),
      ],
    },
    away: {
      formation: "4-2-3-1",
      coach: "Enzo Maresca",
      members: [
        makeMember("a1", "Robert Sánchez", "1", "GK", true, 6.5, [{ x: 11, y: 50 }], { saves: 1, touches: 38, totalPass: 30, accuratePass: 22 }),
        makeMember("a6", "Levi Colwill", "6", "CB", true, 6.6, [{ x: 29, y: 36 }], { touches: 62, totalPass: 54, accuratePass: 47 }),
        makeMember("a29", "Wesley Fofana", "29", "CB", true, 6.4, [{ x: 28, y: 64 }], { touches: 58, totalPass: 49, accuratePass: 43 }),
        makeMember("a27", "Malo Gusto", "27", "RB", true, 6.7, [{ x: 47, y: 82 }], { touches: 55, totalPass: 41, accuratePass: 34 }),
        makeMember("a3", "Marc Cucurella", "3", "LB", true, 6.8, [{ x: 45, y: 16 }], { touches: 57, totalPass: 43, accuratePass: 37, totalTackle: 4 }),
        makeMember("a25", "Moisés Caicedo", "25", "DM", true, 6.3, [{ x: 49, y: 54 }], { touches: 65, totalPass: 52, accuratePass: 45, yellowCards: 1, totalTackle: 3 }),
        makeMember("a8", "Enzo Fernández", "8", "DM", true, 6.9, [{ x: 56, y: 40 }], { touches: 68, totalPass: 56, accuratePass: 47 }),
        makeMember("a10", "Cole Palmer", "10", "AM", true, 7.9, [{ x: 71, y: 55 }, { x: 82, y: 48 }], { touches: 60, totalPass: 42, accuratePass: 35, totalGoals: 1, totalShots: 2, shotsOnTarget: 1, xg: 0.62 }),
        makeMember("a11", "Noni Madueke", "11", "RW", true, 6.5, [{ x: 74, y: 82 }], { touches: 39, totalPass: 24, accuratePass: 19 }),
        makeMember("a7", "Pedro Neto", "7", "LW", true, 6.6, [{ x: 72, y: 18 }], { touches: 36, totalPass: 21, accuratePass: 17 }),
        makeMember("a15", "Nicolas Jackson", "15", "ST", true, 6.4, [{ x: 78, y: 49 }], { touches: 26, totalPass: 15, accuratePass: 11 }),
      ],
    },
    shots: [
      { side: "home", player: "Bukayo Saka", playerId: "h7", x: 95.5, y: 51, minute: 24, goal: true, xg: 0.54, result: "Goal" },
      { side: "home", player: "Bukayo Saka", playerId: "h7", x: 88, y: 66, minute: 39, goal: false, xg: 0.18, result: "Saved" },
      { side: "home", player: "Kai Havertz", playerId: "h29", x: 78, y: 49, minute: 44, goal: false, xg: 0.14, result: "Blocked" },
      { side: "away", player: "Cole Palmer", playerId: "a10", x: 89, y: 48, minute: 52, goal: true, xg: 0.48, result: "Goal" },
      { side: "away", player: "Cole Palmer", playerId: "a10", x: 76, y: 55, minute: 70, goal: false, xg: 0.14, result: "Missed" },
      { side: "home", player: "Leandro Trossard", playerId: "h19", x: 91, y: 44, minute: 81, goal: true, xg: 0.62, result: "Goal" },
    ],
    momentum: [18, 25, -12, 34],
    meetings: [],
  }
}

test("recordTracker extracts real pass links, handles opponent attempted-tackle, and rejects turnovers", () => {
  const d = makeFixture()
  recordTracker(d, [
    {
      id: "p1",
      type: { type: "pass" },
      clock: { value: 1410, displayValue: "24'" },
      side: "home",
      playerId: "h41",
      player: "Declan Rice",
      fieldPositionX: 52,
      fieldPositionY: 48,
      fieldPosition2X: 70,
      fieldPosition2Y: 64,
    },
    {
      id: "att1",
      type: { type: "attempted-tackle" },
      clock: { value: 1412, displayValue: "24'" },
      side: "away",
      playerId: "a25",
      player: "Moisés Caicedo",
      fieldPositionX: 30,
      fieldPositionY: 36,
    },
    {
      id: "p2",
      type: { type: "cross" },
      clock: { value: 1414, displayValue: "24'" },
      side: "home",
      playerId: "h8",
      player: "Martin Ødegaard",
      fieldPositionX: 72,
      fieldPositionY: 66,
      fieldPosition2X: 95,
      fieldPosition2Y: 51,
    },
    {
      id: "g1",
      type: { type: "goal" },
      scoringPlay: true,
      clock: { value: 1417, displayValue: "24'" },
      side: "home",
      playerId: "h7",
      player: "Bukayo Saka",
      assist: "Martin Ødegaard",
      homeScore: 1,
      awayScore: 0,
      fieldPositionX: 95.5,
      fieldPositionY: 51,
      fieldPosition2X: 100,
      fieldPosition2Y: 50,
    },
    {
      id: "p3",
      type: { type: "pass" },
      clock: { value: 1800, displayValue: "30'" },
      side: "away",
      playerId: "a8",
      player: "Enzo Fernández",
      fieldPositionX: 55,
      fieldPositionY: 40,
      fieldPosition2X: 82,
      fieldPosition2Y: 50,
    },
    {
      id: "out1",
      type: { type: "out" },
      clock: { value: 1804, displayValue: "31'" },
      side: "away",
      playerId: "a8",
      player: "Enzo Fernández",
      fieldPositionX: 100,
      fieldPositionY: 50,
    },
  ])

  assert.equal(d.passEvents?.length, 3)
  assert.equal(d.passSource, "ESPN")
  assert.equal(d.passEvents?.[0].completed, true)
  assert.equal(d.passEvents?.[0].to, "Martin Ødegaard")
  assert.equal(d.passEvents?.[1].kind, "cross")
  assert.equal(d.passEvents?.[1].completed, true)
  assert.equal(d.passEvents?.[1].to, "Bukayo Saka")
  assert.equal(d.passEvents?.[2].completed, false)
  assert.equal(d.passEvents?.[2].to, undefined)
})

test("Passing Network supports recorded passEvents, tracker buildup fallback, and positional fallback", () => {
  // 1. Recorded mode
  const recorded = makeFixture()
  recorded.passEvents = [
    {
      id: "1",
      side: "home",
      minute: 10,
      kind: "pass",
      playerId: "h41",
      player: "Declan Rice",
      toId: "h8",
      to: "Martin Ødegaard",
      completed: true,
      start: { x: 52, y: 48 },
      end: { x: 70, y: 62 },
    },
    {
      id: "2",
      side: "home",
      minute: 12,
      kind: "pass",
      playerId: "h8",
      player: "Martin Ødegaard",
      toId: "h7",
      to: "Bukayo Saka",
      completed: true,
      start: { x: 70, y: 62 },
      end: { x: 88, y: 74 },
    },
    {
      id: "3",
      side: "home",
      minute: 15,
      kind: "pass",
      playerId: "h8",
      player: "Martin Ødegaard",
      toId: "h41",
      to: "Declan Rice",
      completed: true,
      start: { x: 66, y: 60 },
      end: { x: 55, y: 48 },
    },
  ]
  const netRecorded = buildPassingNetwork(recorded, "home")
  assert.equal(netRecorded.mode, "recorded")
  assert.equal(netRecorded.topPair?.count, 2)
  assert.match(netRecorded.sourceLabel, /ghi nhận trực tiếp/i)

  // 2. Tracker buildup fallback when passEvents is absent
  const trackerOnly = makeFixture()
  trackerOnly.tracker = [
    {
      id: "g24",
      time: "24′",
      side: "home",
      kind: "goal",
      title: "Vào!",
      text: "Bukayo Saka ghi bàn. Martin Ødegaard kiến tạo.",
      playerId: "h7",
      player: "Bukayo Saka",
      start: { x: 95, y: 51 },
      buildup: {
        source: "Bzzoiro",
        assist: "Martin Ødegaard",
        steps: [
          {
            id: "s1",
            time: "24′",
            side: "home",
            kind: "play",
            title: "Chuyền bóng",
            text: "Declan Rice chuyền bóng.",
            playerId: "h41",
            player: "Declan Rice",
            start: { x: 52, y: 48 },
            end: { x: 71, y: 63 },
          },
          {
            id: "s2",
            time: "24′",
            side: "home",
            kind: "play",
            title: "Chuyền bóng",
            text: "Martin Ødegaard chuyền bóng.",
            playerId: "h8",
            player: "Martin Ødegaard",
            start: { x: 71, y: 63 },
            end: { x: 95, y: 51 },
          },
          {
            id: "g24",
            time: "24′",
            side: "home",
            kind: "goal",
            title: "Vào!",
            text: "Bukayo Saka ghi bàn.",
            playerId: "h7",
            player: "Bukayo Saka",
            start: { x: 95, y: 51 },
          },
        ],
      },
    },
  ]
  const netTracker = buildPassingNetwork(trackerOnly, "home")
  assert.equal(netTracker.mode, "tracker")
  assert.ok(netTracker.links.length >= 2)
  assert.equal(netTracker.links.reduce((sum, link) => sum + link.count, 0), 2, "Count the assist only once")
  assert.match(netTracker.sourceLabel, /chuỗi phối hợp/i)

  // 3. Formation slot & positional fallback when points and pass logs are absent
  const noPoints = makeFixture()
  for (const m of noPoints.away.members) m.points = []
  const netEstimated = buildPassingNetwork(noPoints, "away")
  assert.equal(netEstimated.mode, "estimated")
  assert.equal(netEstimated.links.length, 0, "Positions alone cannot establish a pass recipient")
  assert.ok(netEstimated.nodes.every((n) => n.coordSource === "formation"))
  const gk = netEstimated.nodes.find((n) => n.position === "GK")!
  const st = netEstimated.nodes.find((n) => n.position === "ST")!
  assert.ok(gk.x < 20 && st.x > 65)
  assert.match(netEstimated.sourceLabel, /Ước tính/i)
})

test("Expected Threat 12x8 grid symmetry, ΔxT computation, and player/pass rankings", () => {
  assert.equal(XT_GRID.length, 8)
  assert.ok(XT_GRID.every((row) => row.length === 12))
  for (let r = 0; r < 4; r++) {
    assert.deepEqual(XT_GRID[r], XT_GRID[7 - r])
  }
  assert.ok(xtAt({ x: 96, y: 50 }) > 0.25)
  assert.ok(xtAt({ x: 5, y: 10 }) < 0.01)
  assert.ok(deltaXt({ x: 55, y: 50 }, { x: 93, y: 50 }) > 0.2)
  assert.ok(deltaXt({ x: 80, y: 50 }, { x: 40, y: 50 }) < 0)

  const d = makeFixture()
  d.passEvents = [
    {
      id: "x1",
      side: "home",
      minute: 24,
      time: "24′",
      kind: "pass",
      playerId: "h8",
      player: "Martin Ødegaard",
      toId: "h7",
      to: "Bukayo Saka",
      completed: true,
      start: { x: 68, y: 62 },
      end: { x: 95, y: 50 },
    },
    {
      id: "x2",
      side: "away",
      minute: 52,
      time: "52′",
      kind: "pass",
      playerId: "a8",
      player: "Enzo Fernández",
      toId: "a10",
      to: "Cole Palmer",
      completed: true,
      start: { x: 56, y: 42 },
      end: { x: 88, y: 48 },
    },
  ]
  const xt = buildExpectedThreat(d)
  assert.ok(xt.teams.home.totalXt > xt.teams.away.totalXt)
  assert.equal(xt.topPlayers[0].name, "Martin Ødegaard")
  assert.equal(xt.topPasses[0].player, "Martin Ødegaard")
  assert.equal(xt.topPasses[0].intoBox, true)
})

test("Player Comparison radar builds 6 normalized [0-100] axes and raw stats comparison", () => {
  const d = makeFixture()
  const comp = buildPlayerComparison(d)
  assert.equal(comp.playerA?.name, "Martin Ødegaard")
  assert.equal(comp.playerB?.name, "Cole Palmer")
  assert.equal(comp.axes.length, 6)
  assert.deepEqual(
    comp.axes.map((a) => a.label),
    [
      "Dứt điểm & xG",
      "Sáng tạo & xT",
      "Chuyền bóng",
      "Tiến triển & Chạm bóng",
      "Phòng ngự",
      "Điểm ảnh hưởng",
    ],
  )
  for (const ax of comp.axes) {
    assert.ok(ax.a >= 0 && ax.a <= 100)
    assert.ok(ax.b >= 0 && ax.b <= 100)
  }
  const custom = buildPlayerComparison(d, "h7", "h41")
  assert.equal(custom.playerA?.id, "h7")
  assert.equal(custom.playerB?.id, "h41")
  assert.ok(custom.rawRows.length >= 8)
})

test("Live Player Ratings start at 6.5, react at event minutes, anchor to Member.rating, and clamp [3, 10]", () => {
  const d = makeFixture()
  const live = buildLivePlayerRatings(d)
  assert.equal(live.endMinute, 90)
  assert.equal(live.top5Ids.length, 5)

  const saka = live.series.find((s) => s.id === "h7")!
  assert.equal(saka.points[0].minute, 0)
  assert.equal(saka.points[0].value, 6.5)
  assert.equal(saka.finalRating, 8.3)
  const before24 = saka.points.find((p) => p.minute === 23)!.value
  const at24 = saka.points.find((p) => p.minute === 24)!.value
  assert.ok(at24 > before24 + 0.5, "Goal at 24′ boosts rating immediately")

  const trossard = live.series.find((s) => s.id === "h19")!
  assert.equal(trossard.onMinute, 68)
  assert.equal(trossard.points[0].minute, 68)
  assert.equal(trossard.finalRating, 7.8)

  const martinelli = live.series.find((s) => s.id === "h11")!
  assert.equal(martinelli.offMinute, 68)

  for (const s of live.series) {
    assert.ok(s.points.every((pt) => pt.value >= 3.0 && pt.value <= 10.0))
  }
})

test("Team Dominance Map normalizes Home (right) vs Away (left) into 24 zones and 3 thirds", () => {
  assert.deepEqual(toPhysicalPitch({ x: 85, y: 20 }, "home"), { x: 85, y: 20 })
  assert.deepEqual(toPhysicalPitch({ x: 85, y: 20 }, "away"), { x: 15, y: 80 })

  const d = makeFixture()
  const dom = buildTeamDominance(d)
  assert.equal(dom.grid.length, 4)
  assert.ok(dom.grid.every((r) => r.length === 6))
  assert.equal(dom.zones.length, 24)
  assert.equal(dom.homeZones + dom.contestedZones + dom.awayZones + dom.emptyZones, 24)
  assert.deepEqual(
    dom.thirds.map((t) => t.label),
    ["1/3 Sân nhà", "Trung tuyến", "1/3 Cuối sân"],
  )
  for (const th of dom.thirds) {
    assert.equal(th.homePct + th.awayPct, 100)
  }
})

test("Shot Comparison classifies 3 zones, builds cumulative xG timeline, and computes 6 quality metrics", () => {
  assert.equal(classifyShotZone({ x: 96, y: 50 }).label, "Khu 5m50")
  assert.equal(classifyShotZone({ x: 88, y: 45 }).label, "Trong vòng cấm")
  assert.equal(classifyShotZone({ x: 76, y: 50 }).label, "Ngoài vòng cấm")

  const d = makeFixture()
  const report = buildShotComparison(d)
  assert.equal(report.hasRecordedXg, true)
  assert.equal(report.zones.home.reduce((s, z) => s + z.shots, 0), 4)
  assert.equal(report.zones.away.reduce((s, z) => s + z.shots, 0), 2)
  assert.equal(report.timeline.home.at(-1)?.xg, 1.48)
  assert.equal(report.timeline.away.at(-1)?.xg, 0.62)
  assert.deepEqual(
    report.metrics.map((m) => m.label),
    ["Tổng sút", "Trúng đích", "Tổng xG", "xG/cú sút", "Cơ hội lớn xG ≥ 0.30", "Tỉ lệ ghi bàn"],
  )
  assert.equal(report.metrics[4].homeText, "2")
  assert.equal(report.metrics[5].homeText, "50%")
})

test("Real match 401879206 extracts live passes and renders DeepStatsHub cleanly", async () => {
  const d = await detail("401879206")
  assert.ok((d.passEvents?.length ?? 0) > 500, "Expected > 500 extracted passes from ESPN plays feed")

  const homeNet = buildPassingNetwork(d, "home")
  const awayNet = buildPassingNetwork(d, "away")
  const xt = buildExpectedThreat(d)
  assert.equal(homeNet.mode, "recorded")
  assert.equal(awayNet.mode, "recorded")
  assert.ok(homeNet.links.length > 15 && awayNet.links.length > 15)
  assert.ok(xt.teams.home.totalXt > 0.3 && xt.teams.away.totalXt > 0.3)
  assert.ok(xt.topPlayers.length >= 10)

  const { DeepStatsHub } = await import("../components/deep-stats")
  const html = renderToStaticMarkup(createElement(DeepStatsHub, { d }))
  for (const pill of DEEP_STATS_SECTIONS) {
    assert.ok(html.includes(pill.replaceAll("&", "&amp;")), "Missing section filter pill: " + pill)
  }
  assert.ok(html.includes("1. Sơ đồ mạng lưới chuyền bóng"))
  assert.ok(html.includes("2. Độ nguy hiểm kỳ vọng"))
  assert.ok(html.includes("3. So sánh cầu thủ"))
  assert.ok(html.includes("4. Biến động điểm cầu thủ theo thời gian"))
  assert.ok(html.includes("5. Bản đồ khu vực kiểm soát"))
  assert.ok(html.includes("6. So sánh chất lượng &amp; vị trí dứt điểm"))
})
