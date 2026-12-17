import { test, expect, type Locator } from "@playwright/test"
import type { Detail } from "../lib/models"
import { existsSync } from "node:fs"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")

async function capture(panel: Locator, key: string) {
  await panel.scrollIntoViewIfNeeded()
  await panel.page().waitForTimeout(950)
  await panel.screenshot({
    path: "test-results/buildup-" + key + ".png",
    style: "header,nav{visibility:hidden}",
  })
}

test("Recorded goal buildup plays from the first action, pauses, seeks, and returns to commentary", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const response = page.waitForResponse((r) => r.url().includes("/api/match?id=401932187"))
  await page.goto("/match/401932187")
  const d: Detail = await (await response).json()
  const goals = d.tracker!.filter((e) => e.kind === "goal")
  expect(goals.map((e) => e.buildup?.steps.length)).toEqual([5, 4, 4, 24, 5, 7])
  for (const goal of goals) {
    const steps = goal.buildup!.steps
    expect(steps.at(-1)?.id).toBe(goal.id)
    expect(steps.at(-1)?.end).toEqual(goal.end)
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length)
  }
  expect(goals[0].buildup?.steps[0].title).toBe("Cắt bóng")
  const goal = goals[1].buildup!
  expect(goal.steps.map((e) => [e.time, e.player])).toEqual([
    ["38:57", "Kostas Tsimikas"],
    ["38:58", "Trey Nyoni"],
    ["38:59", "James McConnell"],
    ["39:02", "Víctor Muñoz"],
  ])
  expect(goal.assist).toBe("James McConnell")
  expect(goal.steps[2].start).toEqual({ x: 46, y: 73.8 })
  expect(goal.steps[2].end).toEqual({ x: 62.5, y: 73.2 })
  expect(goal.steps[0].passes).toBeUndefined()
  expect(goal.steps[2].passes).toEqual(goal.steps.slice(0, 2).map(({ start, end }) => ({ start, end })))
  expect(goals[1].passes).toHaveLength(3)
  expect(goals[2].buildup?.steps[0].title).toBe("Ném biên")
  expect(goals[4].buildup?.phase).toBe("Phạt góc")
  expect(goals[4].buildup?.steps[0].player).toBe("Justin Kluivert")
  expect(goals[5].buildup?.steps.at(-2)?.title).toBe("Cứu thua")
  expect(goals[5].buildup?.assist).toBeUndefined()
  const panel = page.locator(".live-centre")
  const button = (name: string) => panel.getByRole("button", { name, exact: true })
  const tag = panel.locator(".tracker-tag")
  const rows = panel.locator(".goal-step")
  await button("Bàn thắng").click()
  await panel.locator(".tracker-event").filter({ hasText: "Vào! 2–0" }).click()
  await expect(panel.locator("canvas")).toBeVisible()
  await panel.locator(".goal-start").click()
  await expect(page.locator(".goal-pop")).toHaveCount(0)
  await expect(tag).toHaveText("Kostas Tsimikas")
  await expect(rows).toHaveCount(4)
  await expect(panel.locator(".goal-chain-head")).toContainText("James McConnell")
  await expect(tag).toHaveText("Trey Nyoni")
  await button("Tạm dừng").click()
  await page.waitForTimeout(2020)
  await expect(tag).toHaveText("Trey Nyoni")
  await button("Bước sau").click()
  await expect(tag).toHaveText("James McConnell")
  await capture(panel, "assist")
  await button("Bước trước").click()
  await expect(tag).toHaveText("Trey Nyoni")
  await rows.first().click()
  await expect(tag).toHaveText("Kostas Tsimikas")
  await button("Tiếp tục").click()
  await expect(rows.last()).toHaveAttribute("aria-current", "true")
  await expect(tag).toHaveText("Víctor Muñoz")
  await button("Xem lại").click()
  await expect(tag).toHaveText("Kostas Tsimikas")
  await button("Tường thuật").click()
  await expect(panel.locator(".tracker-event[aria-current=true]")).toContainText("2–0")
  expect(errors).toEqual([])
})
test("Mobile 2D and fullscreen replay includes the goalkeeper save before the away goal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 1000 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/match/401932187")
  const panel = page.locator(".live-centre")
  const button = (name: string) => panel.getByRole("button", { name, exact: true })
  await button("2D").click()
  await panel.locator(".goal-start").click()
  await button("Tạm dừng").click()
  await panel.locator(".goal-step").nth(5).click()
  await expect(panel.locator(".tracker-tag")).toHaveText("Giorgi Mamardashvili")
  await expect(panel.locator(".tracker-caption")).toContainText("Cứu thua")
  await capture(panel, "mobile")
  await button("Toàn màn hình").click()
  await button("Bước sau").press("Enter")
  await expect(panel.locator(".tracker-tag")).toHaveText("Amine Adli")
  await page.keyboard.press("Escape")
  await expect(panel.locator(".tracker-tag")).toHaveText("Amine Adli")
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
  }
})
test("Missing paths show only the confirmed assist, or no replay when nobody assisted", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 950 })
  await page.goto("/match/401900852")
  const panel = page.locator(".live-centre")
  await panel.getByRole("button", { name: "Bàn thắng", exact: true }).click()
  await panel.locator(".tracker-event").filter({ hasText: "Lázaro" }).click()
  await panel.getByRole("button", { name: "2D", exact: true }).click()
  await panel.getByRole("button", { name: /Xem pha kiến tạo/ }).click()
  await panel.getByRole("button", { name: "Tạm dừng", exact: true }).click()
  await expect(panel.locator(".goal-pair")).toContainText("Fashion Sakala")
  await expect(panel.locator(".goal-pair")).toContainText("Lázaro")
  await expect(panel.locator(".tracker-marker")).toHaveCount(0)
  await expect(panel.locator(".goal-source")).toContainText("365Scores")
  await capture(panel, "assist-only")
  await panel.getByRole("button", { name: "Tường thuật", exact: true }).click()
  await panel.locator(".tracker-event").filter({ hasText: "Alfa Semedo" }).click()
  await expect(panel.locator(".goal-start")).toHaveCount(0)
  await expect(panel.locator(".tracker-legend")).toHaveCount(0)
  await expect(panel.locator(".goal-unavailable")).toBeVisible()
})

test("BSD supplies the real six-step Ronaldo goal when the live score advances", async ({
  page,
  request,
}) => {
  test.skip(!process.env.BSD_TOKEN, "Bzzoiro API key required")
  const path = "/api/match?id=401900852"
  const response = await request.get(path)
  const raw = await response.text()
  expect(raw.includes(process.env.BSD_TOKEN!)).toBe(false)
  const d: Detail = JSON.parse(raw)
  const events = d.tracker!
  const goals = events.filter((e) => e.kind === "goal")
  expect(goals.map((g) => g.buildup?.source)).toEqual([
    "Bzzoiro",
    "Bzzoiro",
    "365Scores",
    "Bzzoiro",
    undefined,
    "Bzzoiro",
  ])
  const steps = goals[3].buildup!.steps
  expect(steps.map((e) => e.player)).toEqual([
    "Aiman Yahya",
    "Samú Costa",
    "Nawaf Boushal",
    "Ângelo Gabriel",
    "Nawaf Boushal",
    "Cristiano Ronaldo",
  ])
  expect(steps.filter((s) => s.end)).toHaveLength(5)
  expect(steps[4].start).toEqual({ x: 92.6, y: 16 })
  expect(steps[4].end).toEqual({ x: 90.9, y: 55.4 })
  expect(steps[5].end).toBeUndefined()
  expect(steps[5].text).toContain("đánh đầu")
  expect(goals[5].buildup?.steps[0].end).toBeUndefined()
  // Replay consecutive snapshots from the actual match through the normal live query.
  let current = goals[2]
  await page.route("**" + path, async (route) => {
    const [h, a] = current.score!
    await route.fulfill({
      json: {
        ...d,
        match: { ...d.match, status: "live", clock: current.time, h, a },
        tracker: events.slice(0, events.indexOf(current) + 1),
      },
    })
  })
  await page.goto("/match/401900852")
  const panel = page.locator(".live-centre")
  const button = (name: string) => panel.getByRole("button", { name, exact: true })
  await expect(panel.locator(".tracker-caption")).toContainText("Lázaro")
  current = goals[3]
  await expect(panel.locator(".tracker-caption")).toContainText("Ronaldo", { timeout: 25000 })
  await expect(page.locator(".goal-pop")).toContainText("1 – 3")
  await page.locator(".goal-pop button").click()
  await panel.locator(".goal-start").click()
  await button("Tạm dừng").click()
  const rows = panel.locator(".goal-step")
  await expect(rows).toHaveCount(6)
  await rows.nth(4).click()
  await expect(panel.locator("canvas")).toBeVisible()
  await expect(panel.locator(".tracker-tag")).toHaveText("Nawaf Boushal")
  await expect(panel.locator(".goal-source")).toContainText("Bzzoiro")
  await capture(panel, "bsd-cross")
  await button("2D").click()
  const line = panel.locator(".tracker-marker line").last()
  expect(Number(await line.getAttribute("x1"))).toBeCloseTo(24 + 4.8 * 7.4)
  expect(Number(await line.getAttribute("y2"))).toBeCloseTo(16 + 3.04 * 44.6)
  await button("Bước sau").click()
  await expect(panel.locator(".tracker-tag")).toHaveText("Cristiano Ronaldo")
  await expect(panel.locator(".tracker-caption")).toContainText("đánh đầu")
  await button("Trực tiếp").click()
  await expect(rows).toHaveCount(0)
})
