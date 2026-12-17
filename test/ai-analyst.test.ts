import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { Detail, Table } from "../lib/models"
import {
  analyzeGoals,
  analyzeSubstitutions,
  answerMatchQuestion,
  buildMatchAnalysis,
  buildQuickQuestions,
  buildVoiceCommentary,
  classifyChatIntent,
  computeSeasonStrengthPrior,
  computeWinProbability,
  detectPressureProfile,
  generateMatchAnalysis,
  hasLeagueStandings,
  normalizePercentages,
  remainingGoalHazard,
} from "../lib/ai-analyst"
import { POST as aiPost } from "../app/api/ai/route"

// Allow tsx Node runner to import CSS modules when verifying SSR rendering of Client Components
const nodeRequire = createRequire(import.meta.url)
nodeRequire.extensions[".css"] = (mod: { exports: unknown }) => {
  mod.exports = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "__esModule") return false
        return typeof prop === "string" ? prop : undefined
      },
    },
  )
}

function makeSampleStandings(homeTop = true): Table {
  return {
    league: { id: "eng.1", name: "Premier League", country: "England" },
    season: "2026/27",
    rows: homeTop
      ? [
          {
            team: { id: "359", name: "Arsenal" },
            rank: 1,
            played: 24,
            wins: 19,
            draws: 4,
            losses: 1,
            gf: 58,
            ga: 17,
            gd: 41,
            points: 61,
            form: "WWWDW",
          },
          {
            team: { id: "364", name: "Liverpool" },
            rank: 6,
            played: 24,
            wins: 11,
            draws: 6,
            losses: 7,
            gf: 36,
            ga: 31,
            gd: 5,
            points: 39,
            form: "WDLWL",
          },
          {
            team: { id: "999", name: "Southampton" },
            rank: 20,
            played: 24,
            wins: 3,
            draws: 4,
            losses: 17,
            gf: 16,
            ga: 56,
            gd: -40,
            points: 13,
            form: "LLLLD",
          },
        ]
      : [
          {
            team: { id: "364", name: "Liverpool" },
            rank: 1,
            played: 24,
            wins: 20,
            draws: 3,
            losses: 1,
            gf: 62,
            ga: 15,
            gd: 47,
            points: 63,
            form: "WWWWW",
          },
          {
            team: { id: "359", name: "Arsenal" },
            rank: 18,
            played: 24,
            wins: 4,
            draws: 5,
            losses: 15,
            gf: 18,
            ga: 49,
            gd: -31,
            points: 17,
            form: "LLDLL",
          },
        ],
  }
}

function makeLivePressureDetail(): Detail {
  // Arsenal (home) dominating Liverpool (away) at 72'
  const momentum = Array.from({ length: 72 }, (_, i) => {
    const min = i + 1
    if (min >= 16 && min <= 30) return -18 // Brief Liverpool spell
    if (min >= 60) return 52 // Heavy Arsenal surge
    return 24
  })

  return {
    match: {
      id: "900100",
      date: "2026-12-17T20:00:00Z",
      league: { id: "eng.1", name: "Premier League", country: "England" },
      home: { id: "359", name: "Arsenal", color: "#ef0107", abbr: "ARS", form: "WWWDW" },
      away: { id: "364", name: "Liverpool", color: "#c8102e", abbr: "LIV", form: "WDLWW" },
      status: "live",
      clock: "72′",
      h: 2,
      a: 1,
      venue: "Emirates Stadium",
      source: "ESPN",
    },
    home: {
      formation: "4-3-3",
      coach: "Mikel Arteta",
      members: [
        {
          id: "p-odegaard",
          name: "Martin Ødegaard",
          number: "8",
          position: "CM",
          starter: true,
          rating: 8.1,
          stats: { touches: 68, accuratePass: 52, finalThirdWins: 3 },
          points: [{ x: 64, y: 42 }],
        },
        {
          id: "p-saka",
          name: "Bukayo Saka",
          number: "7",
          position: "RW",
          starter: true,
          rating: 8.7,
          stats: { totalGoals: 1, goalAssists: 1, totalShots: 5, shotsOnTarget: 3, xg: 0.78, touches: 54 },
          points: [{ x: 86, y: 74 }],
        },
        {
          id: "p-havertz",
          name: "Kai Havertz",
          number: "29",
          position: "CF",
          starter: true,
          rating: 7.9,
          stats: { totalGoals: 1, totalShots: 4, shotsOnTarget: 2, xg: 0.68, touches: 33 },
          points: [{ x: 91, y: 50 }],
        },
      ],
    },
    away: {
      formation: "4-2-3-1",
      coach: "Arne Slot",
      members: [
        {
          id: "p-salah",
          name: "Mohamed Salah",
          number: "11",
          position: "RW",
          starter: true,
          rating: 7.3,
          stats: { totalGoals: 1, totalShots: 2, shotsOnTarget: 1, xg: 0.31, touches: 29 },
          points: [{ x: 84, y: 65 }],
        },
        {
          id: "p-diaz",
          name: "Luis Díaz",
          number: "7",
          position: "LW",
          starter: true,
          rating: 6.8,
          stats: { goalAssists: 1, touches: 26 },
          points: [{ x: 78, y: 24 }],
        },
        {
          id: "p-konate",
          name: "Ibrahima Konaté",
          number: "5",
          position: "CB",
          starter: true,
          rating: 5.4,
          stats: { redCards: 1, foulsCommitted: 3, touches: 41 },
          points: [{ x: 25, y: 52 }],
        },
        {
          id: "p-gomez",
          name: "Joe Gomez",
          number: "2",
          position: "CB",
          starter: false,
          rating: 6.5,
          stats: { touches: 10 },
          points: [{ x: 22, y: 48 }],
        },
      ],
    },
    passEvents: [
      {
        id: "pe-1",
        side: "home",
        minute: 18,
        kind: "pass",
        player: "Martin Ødegaard",
        to: "Bukayo Saka",
        completed: true,
        start: { x: 58, y: 48 },
        end: { x: 88, y: 52 },
      },
      {
        id: "pe-2",
        side: "home",
        minute: 64,
        kind: "cross",
        player: "Bukayo Saka",
        to: "Kai Havertz",
        completed: true,
        start: { x: 84, y: 78 },
        end: { x: 95, y: 50 },
      },
    ],
    stats: [
      { name: "Possession", home: 63, away: 37, percent: true },
      { name: "Shots", home: 16, away: 5 },
      { name: "Shots on target", home: 7, away: 2 },
      { name: "Expected goals (xG)", home: 2.24, away: 0.48 },
      { name: "Corners", home: 8, away: 2 },
      { name: "Passes", home: 465, away: 258 },
      { name: "Pass accuracy", home: 89, away: 81, percent: true },
    ],
    pressing: {
      home: { ppda: 8.1, finalThirdWins: 7, pressures: 142, counterpressures: 36, actions: 31, passes: 251 },
      away: { ppda: 15.2, finalThirdWins: 2, pressures: 98, counterpressures: 18, actions: 28, passes: 425 },
    },
    incidents: [
      { side: "away", playerId: "p-salah", time: "22′", kind: "goal", title: "Mohamed Salah", detail: "Goal" },
      { side: "home", playerId: "p-saka", time: "38′", kind: "goal", title: "Bukayo Saka", detail: "Goal" },
      { side: "away", playerId: "p-konate", time: "57′", kind: "red", title: "Ibrahima Konaté", detail: "Red card" },
      { side: "home", playerId: "p-havertz", time: "65′", kind: "goal", title: "Kai Havertz", detail: "Goal" },
      {
        side: "away",
        playerId: "p-gomez",
        outId: "p-diaz",
        time: "66′",
        kind: "sub",
        title: "Joe Gomez",
        detail: "Luis Díaz",
      },
    ],
    shots: [
      {
        side: "away",
        player: "Mohamed Salah",
        playerId: "p-salah",
        goal: true,
        minute: 22,
        x: 86,
        y: 62,
        xg: 0.28,
        result: "Goal",
      },
      {
        side: "home",
        player: "Bukayo Saka",
        playerId: "p-saka",
        goal: true,
        minute: 38,
        x: 88,
        y: 69,
        xg: 0.36,
        result: "Goal",
      },
      {
        side: "home",
        player: "Martin Ødegaard",
        playerId: "p-odegaard",
        goal: false,
        minute: 51,
        x: 77,
        y: 49,
        xg: 0.12,
        result: "Shot hit woodwork",
      },
      {
        side: "home",
        player: "Kai Havertz",
        playerId: "p-havertz",
        goal: true,
        minute: 65,
        x: 95,
        y: 50,
        xg: 0.64,
        result: "Goal",
      },
    ],
    tracker: [
      {
        id: "g1",
        time: "22′",
        side: "away",
        player: "Mohamed Salah",
        playerId: "p-salah",
        kind: "goal",
        title: "Vào!",
        text: "Mohamed Salah dứt điểm bằng chân trái. Luis Díaz kiến tạo.",
        start: { x: 86, y: 62 },
        end: { x: 100, y: 48 },
        score: [0, 1],
        xg: 0.28,
        buildup: {
          source: "365Scores",
          assistOnly: true,
          phase: "Phản công",
          assist: "Luis Díaz",
          steps: [
            {
              id: "g1-s1",
              time: "22′",
              side: "away",
              player: "Luis Díaz",
              playerId: "p-diaz",
              kind: "play",
              title: "Chọc khe",
              text: "Luis Díaz chọc khe cho Mohamed Salah.",
            },
            {
              id: "g1",
              time: "22′",
              side: "away",
              player: "Mohamed Salah",
              playerId: "p-salah",
              kind: "goal",
              title: "Vào!",
              text: "Mohamed Salah sút chân trái ghi bàn.",
              start: { x: 86, y: 62 },
            },
          ],
        },
      },
      {
        id: "g2",
        time: "38′",
        side: "home",
        player: "Bukayo Saka",
        playerId: "p-saka",
        kind: "goal",
        title: "Vào!",
        text: "Bukayo Saka ghi bàn ở cự ly gần.",
        start: { x: 88, y: 69 },
        score: [1, 1],
        xg: 0.36,
      },
      {
        id: "g3",
        time: "65′",
        side: "home",
        player: "Kai Havertz",
        playerId: "p-havertz",
        kind: "goal",
        title: "Vào!",
        text: "Kai Havertz đánh đầu ở cự ly gần. Bukayo Saka kiến tạo.",
        start: { x: 95, y: 50 },
        end: { x: 100, y: 51 },
        score: [2, 1],
        xg: 0.64,
        buildup: {
          source: "ESPN",
          phase: "Phối hợp bóng sống",
          assist: "Bukayo Saka",
          steps: [
            {
              id: "g3-s1",
              time: "64:44",
              side: "home",
              player: "Martin Ødegaard",
              playerId: "p-odegaard",
              kind: "play",
              title: "Chuyền bóng",
              text: "Martin Ødegaard chuyền bóng.",
              start: { x: 64, y: 52 },
              end: { x: 81, y: 76 },
            },
            {
              id: "g3-s2",
              time: "64:49",
              side: "home",
              player: "Bukayo Saka",
              playerId: "p-saka",
              kind: "play",
              title: "Tạt bóng",
              text: "Bukayo Saka tạt bóng. Kiến tạo cho Kai Havertz.",
              start: { x: 84, y: 78 },
              end: { x: 95, y: 50 },
            },
            {
              id: "g3",
              time: "64:52",
              side: "home",
              player: "Kai Havertz",
              playerId: "p-havertz",
              kind: "goal",
              title: "Vào!",
              text: "Kai Havertz đánh đầu ghi bàn. Bukayo Saka kiến tạo.",
              start: { x: 95, y: 50 },
              xg: 0.64,
            },
          ],
        },
      },
    ],
    momentum,
    momentumSource: "Sofascore",
    meetings: [],
  }
}

function makeScheduledDetail(): Detail {
  return {
    match: {
      id: "900200",
      date: "2026-12-20T19:45:00Z",
      league: { id: "ita.1", name: "Serie A", country: "Italy" },
      home: { id: "110", name: "Inter", form: "WWWW" },
      away: { id: "111", name: "AC Milan", form: "WDWL" },
      status: "scheduled",
      clock: "",
      venue: "San Siro",
      source: "Sofascore",
    },
    home: { formation: "3-5-2", members: [] },
    away: { formation: "4-2-3-1", members: [] },
    stats: [],
    shots: [],
    incidents: [],
    momentum: [],
    meetings: [],
  }
}

test("Public component exports match integrator contract and SSR-render v2 forecast UI cleanly", async () => {
  const { AIMatchHub, WinProbabilityCard } = await import("../components/ai-analyst")
  assert.equal(typeof AIMatchHub, "function")
  assert.equal(typeof WinProbabilityCard, "function")

  const d = makeLivePressureDetail()
  const standings = makeSampleStandings(true)
  const probHtml = renderToStaticMarkup(createElement(WinProbabilityCard, { d, standings }))
  assert.match(probHtml, /Xác suất thắng/)
  assert.match(probHtml, /Phương pháp ước tính/)
  assert.match(probHtml, /Poisson/)
  assert.match(probHtml, /Top 5 Tỉ số chung cuộc dự báo/)
  assert.match(probHtml, /Bàn tiếp theo/)
  assert.match(probHtml, /Có bàn 15′ tới/)
  assert.match(probHtml, /Độ tin cậy mô hình/)
  assert.match(probHtml, /BXH mùa giải/)
  assert.match(probHtml, /<svg/)
  assert.doesNotMatch(
    probHtml,
    /<rect/,
    "WinProbabilityCard avoids <rect> so Summary momentum rect counts stay untouched",
  )

  const hubHtml = renderToStaticMarkup(createElement(AIMatchHub, { d, standings }))
  assert.match(hubHtml, /AI Match Analyst/)
  assert.match(hubHtml, /AI Goal Analysis/)
  assert.match(hubHtml, /AI Chat/)
  assert.match(hubHtml, /AI Voice Commentary/)
  assert.match(hubHtml, /Tại sao Liverpool đang bị ép sân\?/)
  assert.match(hubHtml, /Bình luận tổng quan/)
  assert.match(hubHtml, /Tường thuật diễn biến nóng/)
  assert.match(hubHtml, /0\.9x/)
  assert.match(hubHtml, /1\.15x/)
  assert.match(hubHtml, /Martin Ødegaard/)
  assert.match(hubHtml, /Bukayo Saka/)
  assert.match(hubHtml, /Kai Havertz/)

  const schedHtml = renderToStaticMarkup(createElement(AIMatchHub, { d: makeScheduledDetail() }))
  assert.match(schedHtml, /Dự báo trước trận/)
})

test("Win Probability v2 maintains 100% invariants, responds to goals/reds, and produces Top 5 Scorelines & Next Goal", () => {
  const d = makeLivePressureDetail()
  const standings = makeSampleStandings(true)
  const wp = computeWinProbability(d, standings)

  assert.equal(wp.modelVersion, "v2")
  assert.equal(wp.currentMinute, 72)
  assert.equal(wp.series.length, 73)

  for (const pt of wp.series) {
    assert.equal(pt.home + pt.draw + pt.away, 100, `Sum must be 100 at minute ${pt.minute}`)
    assert.ok(pt.home >= 0 && pt.draw >= 0 && pt.away >= 0)
  }

  // Next Goal invariant: home + away + none === 100
  assert.equal(wp.nextGoal.home + wp.nextGoal.away + wp.nextGoal.none, 100)
  assert.ok(wp.nextGoal.goalIn15Min >= 1 && wp.nextGoal.goalIn15Min <= 99)

  // Top 5 Scorelines validity
  assert.equal(wp.topScorelines.length, 5)
  assert.equal(wp.scorelinesMode, "live-remaining")
  for (let i = 0; i < wp.topScorelines.length; i++) {
    const item = wp.topScorelines[i]
    assert.match(item.score, /^\d+ - \d+$/)
    assert.ok(item.prob > 0 && item.prob <= 100)
    // Cannot predict fewer goals than already scored (2 - 1)
    assert.ok(item.home >= 2 && item.away >= 1)
    if (i > 0) assert.ok(wp.topScorelines[i - 1].prob >= item.prob)
  }

  // Confidence meter detects all 6 active signals on rich match + standings
  assert.equal(wp.confidence.activeSignals.length, 6)
  assert.equal(wp.confidence.tier, "Cao")
  assert.ok(wp.confidence.score >= 85)

  // At 22' Liverpool scores (0-1) -> Liverpool win prob increases
  assert.ok(wp.series[22].away > wp.series[21].away)
  assert.ok(wp.series[22].home < wp.series[21].home)

  // At 38' Arsenal equalizes (1-1) -> Arsenal win prob rises
  assert.ok(wp.series[38].home > wp.series[37].home)

  // At 57' Liverpool gets a red card -> Arsenal win prob increases immediately
  assert.ok(wp.series[57].home > wp.series[56].home)
  assert.ok(wp.series[57].away < wp.series[56].away)

  // At 65' Arsenal takes 2-1 lead -> Arsenal win prob surges past 75%
  assert.ok(wp.series[65].home > wp.series[64].home)
  assert.ok(wp.latest.home >= 75)
  assert.ok(wp.latest.home < 100)

  // Finished match settles cleanly to 100% and switches Top 5 Scorelines to xG & xT Fair Scorelines
  const finished: Detail = {
    ...d,
    match: { ...d.match, status: "finished", clock: "90+3′" },
  }
  const wpDone = computeWinProbability(finished, standings)
  assert.equal(wpDone.currentMinute, 93)
  assert.deepEqual(
    { home: wpDone.latest.home, draw: wpDone.latest.draw, away: wpDone.latest.away },
    { home: 100, draw: 0, away: 0 },
  )
  assert.equal(wpDone.scorelinesMode, "xg-fair")
  assert.match(wpDone.scorelinesTitle, /Fair Scorelines/)
  assert.equal(wpDone.topScorelines.length, 5)
  assert.deepEqual(wpDone.nextGoal, { home: 0, away: 0, none: 100, goalIn15Min: 0 })

  // Stoppage-time momentumTimes (45+1..45+4 and 90+1..90+5 = 99 slices) maps cleanly to 95' (90+5')
  const stoppageTimes: string[] = []
  for (let m = 1; m <= 90; m++) {
    stoppageTimes.push(`${m}′`)
    if (m === 45) for (let a = 1; a <= 4; a++) stoppageTimes.push(`45+${a}′`)
    if (m === 90) for (let a = 1; a <= 5; a++) stoppageTimes.push(`90+${a}′`)
  }
  assert.equal(stoppageTimes.length, 99)
  const stoppageDetail: Detail = {
    ...d,
    match: { ...d.match, status: "finished", clock: "FT", h: 1, a: 1 },
    momentum: stoppageTimes.map(() => 10),
    momentumTimes: stoppageTimes,
  }
  const wpStoppage = computeWinProbability(stoppageDetail)
  assert.equal(wpStoppage.currentMinute, 95)
  assert.equal(wpStoppage.latest.label, "90+5′")

  const eq = normalizePercentages(1, 1, 1)
  assert.equal(eq.home + eq.draw + eq.away, 100)
})

test("v2 Standings Attack/Defense prior, +ΔxT threat, Time-Hazard curve, and Tactical Substitutions", () => {
  // 1. League vs Cup standings guard
  assert.equal(hasLeagueStandings("eng.1"), true)
  assert.equal(hasLeagueStandings("esp.1"), true)
  assert.equal(hasLeagueStandings("eng.league_cup"), false)
  assert.equal(hasLeagueStandings("club.friendly"), false)

  // 2. Standings strength shifts pre-match win probability substantially (Top-table home vs Relegation home)
  const scheduledEpl: Detail = {
    ...makeScheduledDetail(),
    match: {
      id: "900300",
      date: "2026-12-22T20:00:00Z",
      league: { id: "eng.1", name: "Premier League", country: "England" },
      home: { id: "359", name: "Arsenal" },
      away: { id: "364", name: "Liverpool" },
      status: "scheduled",
      clock: "",
      source: "ESPN",
    },
  }
  const priorHomeStrong = computeSeasonStrengthPrior(scheduledEpl, makeSampleStandings(true))
  const priorAwayStrong = computeSeasonStrengthPrior(scheduledEpl, makeSampleStandings(false))
  assert.ok(priorHomeStrong.baseHome90 > priorAwayStrong.baseHome90 + 0.7)
  assert.ok(priorAwayStrong.baseAway90 > priorHomeStrong.baseAway90 + 0.7)

  const wpHomeStrong = computeWinProbability(scheduledEpl, makeSampleStandings(true))
  const wpAwayStrong = computeWinProbability(scheduledEpl, makeSampleStandings(false))
  assert.ok(
    wpHomeStrong.kickoff.home > wpAwayStrong.kickoff.home + 30,
    `Top-table home (${wpHomeStrong.kickoff.home}%) must strongly exceed bottom-table home (${wpAwayStrong.kickoff.home}%)`,
  )

  // 3. Non-Uniform Time-Hazard integral: 0->90 equals 1.0, monotonic, and late 75->90 hazard > uniform 15/90
  assert.ok(Math.abs(remainingGoalHazard(0, 90) - 1.0) < 1e-9)
  let prevH = remainingGoalHazard(0, 90)
  for (let m = 1; m <= 90; m++) {
    const curH = remainingGoalHazard(m, 90)
    assert.ok(curH < prevH, `Hazard must strictly decrease at minute ${m}`)
    prevH = curH
  }
  assert.ok(
    remainingGoalHazard(75, 90) > 15 / 90,
    "Late 75-90' period must carry higher goal hazard than uniform time",
  )

  // 4. Positive +ΔxT progressive pass threat boosts live win & next-goal probability at 0-0
  const baseZeroZero: Detail = {
    ...scheduledEpl,
    match: { ...scheduledEpl.match, status: "live", clock: "40′", h: 0, a: 0 },
    passEvents: [],
  }
  const highXtHome: Detail = {
    ...baseZeroZero,
    passEvents: Array.from({ length: 10 }, (_, idx) => ({
      id: `xt-${idx}`,
      side: "home" as const,
      minute: 5 + idx * 3,
      kind: "pass" as const,
      completed: true,
      start: { x: 55, y: 50 },
      end: { x: 94, y: 48 }, // High Karun Singh box xT cell (0.257)
    })),
  }
  const wpNoXt = computeWinProbability(baseZeroZero)
  const wpWithXt = computeWinProbability(highXtHome)
  assert.ok(wpWithXt.latest.xt[0] > 2.0)
  assert.ok(wpWithXt.latest.home > wpNoXt.latest.home)
  assert.ok(wpWithXt.nextGoal.home > wpNoXt.nextGoal.home)

  // 5. Attacking Push sub (FW replacing CB) vs Defensive Lock-down sub (CB replacing FW)
  const subTestBase: Detail = {
    ...baseZeroZero,
    match: { ...baseZeroZero.match, clock: "65′" },
    home: {
      formation: "4-3-3",
      members: [
        { id: "h-cb", name: "Home Defender", position: "CB", starter: true, stats: {}, points: [] },
        { id: "h-fw", name: "Home Striker", position: "CF", starter: true, stats: {}, points: [] },
        { id: "h-sub-fw", name: "Bench Striker", position: "ST", starter: false, stats: {}, points: [] },
        { id: "h-sub-cb", name: "Bench Defender", position: "CB", starter: false, stats: {}, points: [] },
      ],
    },
    away: { formation: "4-4-2", members: [] },
  }
  const withAttackSub: Detail = {
    ...subTestBase,
    incidents: [
      { side: "home", playerId: "h-sub-fw", outId: "h-cb", time: "60′", kind: "sub", title: "Bench Striker", detail: "Home Defender" },
    ],
  }
  const withDefenseSub: Detail = {
    ...subTestBase,
    incidents: [
      { side: "home", playerId: "h-sub-cb", outId: "h-fw", time: "60′", kind: "sub", title: "Bench Defender", detail: "Home Striker" },
    ],
  }
  assert.equal(analyzeSubstitutions(withAttackSub)[0].impact, "attacking")
  assert.equal(analyzeSubstitutions(withDefenseSub)[0].impact, "defensive")
  const wpAttSub = computeWinProbability(withAttackSub)
  const wpDefSub = computeWinProbability(withDefenseSub)
  assert.ok(
    wpAttSub.nextGoal.home > wpDefSub.nextGoal.home,
    "Attacking sub must yield higher Home next-goal odds than defensive sub",
  )
  assert.ok(
    wpDefSub.nextGoal.none > wpAttSub.nextGoal.none,
    "Defensive lock-down sub must increase no-more-goals probability",
  )
})

test("AI Match Analyst (generateMatchAnalysis / buildMatchAnalysis) incorporates standings & +xT and handles scheduled matches honestly", () => {
  const standings = makeSampleStandings(true)
  const liveReport = buildMatchAnalysis(makeLivePressureDetail(), standings)
  assert.equal(generateMatchAnalysis, buildMatchAnalysis)
  assert.equal(liveReport.isSparse, false)
  assert.equal(liveReport.underPressureSide, "away")
  assert.equal(liveReport.dominantSide, "home")
  assert.match(liveReport.headline, /Arsenal/)
  assert.ok(liveReport.standingsContext?.includes("#1"))
  assert.ok(liveReport.xgSection.homeXt > 0)
  assert.match(liveReport.pressingSection.narrative, /8\.1/)
  assert.match(liveReport.xgSection.narrative, /2\.24/)
  assert.ok(liveReport.tempoSection.windows.length >= 5)
  assert.ok(liveReport.standoutPlayers.some((p) => p.name === "Bukayo Saka"))
  assert.ok(liveReport.tacticalShifts.some((s) => s.includes("gia cố khối phòng ngự")))

  const scheduledReport = generateMatchAnalysis(makeScheduledDetail())
  assert.equal(scheduledReport.isSparse, true)
  assert.ok(scheduledReport.dataNote?.includes("chưa bắt đầu"))
  assert.equal(scheduledReport.keyMetrics.length, 0)
})

test("AI Goal Analysis handles full-buildup, assist-only, and scorer-only goals with honest notes", () => {
  const goals = analyzeGoals(makeLivePressureDetail())
  assert.equal(goals.length, 3)

  assert.equal(goals[0].dataDepth, "assist-only")
  assert.equal(goals[0].assister, "Luis Díaz")
  assert.equal(goals[0].scorer, "Mohamed Salah")
  assert.equal(goals[0].contributors.length, 2)
  assert.match(goals[0].dataHonestyNote, /chưa công bố chuỗi tọa độ chuyền bóng/)

  assert.equal(goals[1].dataDepth, "scorer-only")
  assert.equal(goals[1].scorer, "Bukayo Saka")
  assert.equal(goals[1].contributors.length, 1)
  assert.match(goals[1].dataHonestyNote, /chỉ ghi nhận thông tin pha dứt điểm/)

  assert.equal(goals[2].dataDepth, "full-buildup")
  assert.equal(goals[2].initiator, "Martin Ødegaard")
  assert.equal(goals[2].assister, "Bukayo Saka")
  assert.equal(goals[2].scorer, "Kai Havertz")
  assert.equal(goals[2].shotLocation, "khu vực 5m50 cận thành")
  assert.equal(goals[2].xg, 0.64)
  assert.deepEqual(
    goals[2].contributors.map((c) => [c.name, c.role]),
    [
      ["Martin Ødegaard", "Khởi xướng"],
      ["Bukayo Saka", "Kiến tạo"],
      ["Kai Havertz", "Ghi bàn"],
    ],
  )
})

test("AI Chat v2 handles pressure, scoreline predictions, next-goal/15m odds, confidence/BXH, and tactical subs", () => {
  const d = makeLivePressureDetail()
  const standings = makeSampleStandings(true)
  const profile = detectPressureProfile(d)
  assert.equal(profile.underPressureSide, "away")

  const chips = buildQuickQuestions(d, standings)
  assert.equal(chips[0], "Tại sao Liverpool đang bị ép sân?")

  const qPressure = answerMatchQuestion(d, "Tại sao Liverpool đang bị ép sân?", [], standings)
  assert.equal(qPressure.intent, "pressure")
  assert.match(qPressure.answer, /Liverpool/)
  assert.match(qPressure.answer, /37%/)
  assert.match(qPressure.answer, /thẻ đỏ/)

  const qReverse = answerMatchQuestion(d, "Tại sao Arsenal đang bị ép sân?", [], standings)
  assert.equal(qReverse.intent, "pressure")
  assert.match(qReverse.answer, /16′–30′/)

  // v2 Scoreline forecast query
  const qScore = answerMatchQuestion(d, "Dự đoán tỉ số chung cuộc trận này là bao nhiêu?", [], standings)
  assert.equal(qScore.intent, "scoreline")
  assert.match(qScore.answer, /Top 5 Tỉ số chung cuộc dự báo/)
  assert.ok(qScore.citations.some((c) => c.startsWith("Tỉ số ")))

  // v2 Next goal & 15-min goal odds query
  const qNext = answerMatchQuestion(d, "Đội nào ghi bàn tiếp theo và 15 phút tới có thêm bàn không?", [], standings)
  assert.equal(qNext.intent, "next_goal")
  assert.match(qNext.answer, /15 phút tới/)
  assert.match(qNext.answer, /Tổng: 100%/)

  // v2 Confidence & Standings query
  const qConf = answerMatchQuestion(d, "Độ tin cậy mô hình và vị trí BXH của hai đội?", [], standings)
  assert.equal(qConf.intent, "confidence")
  assert.match(qConf.answer, /BXH Premier League: Arsenal \(#1/)

  // v2 Substitution tactical impact query
  const qSubs = answerMatchQuestion(d, "Thẻ phạt và thay người tác động chiến thuật thế nào?", [], standings)
  assert.equal(qSubs.intent, "cards_subs")
  assert.match(qSubs.answer, /gia cố khối phòng ngự/)

  // Named player lookup
  const qPlayer = answerMatchQuestion(d, "Bukayo Saka chơi thế nào trận này?", [], standings)
  assert.equal(qPlayer.intent, "players")
  assert.match(qPlayer.answer, /8\.7\/10/)

  assert.equal(classifyChatIntent("Chỉ số PPDA và pressing tầm cao?").intent, "pressing")
  const qWin = answerMatchQuestion(d, "Xác suất thắng hiện tại là bao nhiêu?", [], standings)
  assert.equal(qWin.intent, "win_prob")
  assert.match(qWin.answer, /100%/)
})

test("Momentum phases and rolling pressure are independent of the provider's numeric scale", () => {
  const d = makeLivePressureDetail()
  const fractional = { ...d, momentum: d.momentum.map((n) => n / 1024) }
  assert.deepEqual(generateMatchAnalysis(fractional).tempoSection, generateMatchAnalysis(d).tempoSection)
  const rolling = (detail: typeof d) => computeWinProbability(detail).series.map((m) => m.momentum)
  assert.deepEqual(rolling(fractional), rolling(d))
  assert.ok(rolling({ ...d, momentum: d.momentum.map(() => 0) }).every((m) => m === 0))
})

test("Chat distinguishes the scoreboard from forecasts and resolves goal minutes and follow-ups", () => {
  const d = makeLivePressureDetail()
  const score = answerMatchQuestion(d, "Tỷ số bao nhiêu?")
  assert.match(score.answer, /Arsenal 2 - 1 Liverpool/)
  assert.doesNotMatch(score.answer, /Top 5/)
  assert.equal(classifyChatIntent("Du doan ty so?").intent, "scoreline")
  assert.equal(classifyChatIntent("Bản đồ cú sút").intent, "xg_chances")
  assert.match(answerMatchQuestion(d, "Tại sao Barcelona đang bị ép sân?").answer, /chưa xác định/)
  const question = "Ai ghi bàn phút 65?"
  const goal = answerMatchQuestion(d, question)
  assert.match(goal.answer, /Kai Havertz/)
  assert.doesNotMatch(goal.answer, /Salah/)
  const assist = answerMatchQuestion(d, "Ai kiến tạo?", [{ role: "user", content: question }])
  assert.match(assist.answer, /Bukayo Saka/)
  assert.doesNotMatch(assist.answer, /Luis Díaz/)
  const starter = answerMatchQuestion(d, "Pha đó bắt đầu từ ai?", [
    { role: "user", content: question },
    { role: "user", content: "Ai kiến tạo?" },
  ])
  assert.match(starter.answer, /Martin Ødegaard/)
  assert.doesNotMatch(starter.answer, /Salah/)
  assert.match(answerMatchQuestion(d, "Ai khởi xướng bàn phút 38?").answer, /chưa xác định/i)
  assert.match(answerMatchQuestion(d, "Ai ghi bàn phút 66?").answer, /không ghi nhận/i)
  assert.match(answerMatchQuestion(d, "Ai kiến tạo bàn phút 38?").answer, /chưa có thông tin/i)
})

test("AI Voice Commentary produces distinct Vietnamese scripts for overview and hot modes", () => {
  const d = makeLivePressureDetail()
  const standings = makeSampleStandings(true)
  const overview = buildVoiceCommentary(d, "overview", standings)
  const hot = buildVoiceCommentary(d, "hot", standings)

  assert.equal(overview.modeLabel, "Bình luận tổng quan")
  assert.equal(hot.modeLabel, "Tường thuật diễn biến nóng")
  assert.ok(overview.segments.length >= 4)
  assert.match(overview.fullText, /độ tin cậy/)
  assert.ok(hot.segments.some((s) => s.tone === "goal" && s.text.includes("Kai Havertz")))
  assert.ok(hot.segments.some((s) => s.tone === "drama" && s.text.includes("Ibrahima Konaté")))
  assert.ok(hot.segments.some((s) => s.text.includes("15 phút tới")))
})

test("POST /api/ai works standalone with v2 forecasts and automatically falls back if LLM key fails", async (t) => {
  const d = makeLivePressureDetail()
  const standings = makeSampleStandings(true)
  const prevGemini = process.env.GEMINI_API_KEY
  const prevOpenAI = process.env.OPENAI_API_KEY

  try {
    delete process.env.GEMINI_API_KEY
    delete process.env.OPENAI_API_KEY

    // 1. Standalone local v2 scoreline forecast response
    const req1 = new Request("http://localhost:3000/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Dự đoán tỉ số chung cuộc trận này?",
        detail: d,
        standings,
      }),
    })
    const res1 = await aiPost(req1)
    assert.equal(res1.status, 200)
    const body1 = await res1.json()
    assert.equal(body1.source, "local-tactical-engine")
    assert.equal(body1.intent, "scoreline")
    assert.match(body1.answer, /Top 5 Tỉ số/)

    // 2. Invalid empty question returns 400
    const badReq = new Request("http://localhost:3000/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "   ", detail: d }),
    })
    const badRes = await aiPost(badReq)
    assert.equal(badRes.status, 400)
    const malformed = await aiPost(
      new Request("http://localhost:3000/api/ai", {
        method: "POST",
        body: JSON.stringify({ question: "Ai ghi bàn?", detail: { ...d, tracker: [null] } }),
      }),
    )
    assert.equal(malformed.status, 400)

    // 3. Optional GEMINI_API_KEY present -> falls back cleanly when upstream fails
    process.env.GEMINI_API_KEY = "test-invalid-key"
    const fetchMock = t.mock.method(globalThis, "fetch", async () => {
      return new Response(JSON.stringify({ error: "quota exceeded" }), { status: 429 })
    })

    const reqFallback = new Request("http://localhost:3000/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Tại sao Liverpool đang bị ép sân?",
        detail: d,
        standings,
      }),
    })
    const resFallback = await aiPost(reqFallback)
    assert.equal(resFallback.status, 200)
    const bodyFallback = await resFallback.json()
    assert.equal(bodyFallback.source, "local-tactical-engine")
    assert.match(bodyFallback.answer, /Liverpool/)

    // 4. Optional GEMINI_API_KEY succeeds -> returns gemini response with grounded v2 citations
    fetchMock.mock.mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "Kai Havertz ghi bàn nâng tỷ số lên 2-1 ở phút 65 sau quả tạt của Bukayo Saka (0.64 xG).",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )
    })

    const reqGemini = new Request("http://localhost:3000/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Phân tích bàn thắng của Kai Havertz",
        detail: d,
        standings,
      }),
    })
    const resGemini = await aiPost(reqGemini)
    assert.equal(resGemini.status, 200)
    const bodyGemini = await resGemini.json()
    assert.equal(bodyGemini.source, "gemini")
    assert.match(bodyGemini.answer, /0\.64 xG/)
    assert.ok(Array.isArray(bodyGemini.citations) && bodyGemini.citations.length > 0)
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = prevGemini
    if (prevOpenAI === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = prevOpenAI
  }
})
