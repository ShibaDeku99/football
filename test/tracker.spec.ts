import { test, expect, type Locator } from "@playwright/test"
import type { Detail } from "../lib/models"

async function capture(area: Locator, name: string) {
  await area.scrollIntoViewIfNeeded()
  await area.page().waitForTimeout(850)
  await area.screenshot({
    path: "test-results/tracker-" + name + ".png",
    style: "header,nav{visibility:hidden}",
  })
}

test("Vietnamese commentary, recorded passes, goal replays, audio and fullscreen", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const response = page.waitForResponse((r) => r.url().includes("/api/match?id=401932187"))
  await page.goto("/match/401932187")
  const d: Detail = await (await response).json()
  const goals = d.tracker!.filter((e) => e.kind === "goal")
  expect(goals.map((e) => [e.time, e.player, e.score])).toEqual([
    ["36′", "James McConnell", [1, 0]],
    ["40′", "Víctor Muñoz", [2, 0]],
    ["50′", "Víctor Muñoz", [3, 0]],
    ["58′", "Trey Nyoni", [4, 0]],
    ["62′", "Bafodé Diakité", [4, 1]],
    ["73′", "Amine Adli", [4, 2]],
  ])
  expect(goals[0].start).toEqual({ x: 84.4, y: 52.4 })
  expect(goals[0].end).toEqual({ x: 100, y: 52.9 })
  expect(goals[0].text).toContain("Víctor Muñoz kiến tạo.")
  expect(d.tracker!.find((e) => e.kind === "sub")?.text).toContain("vào sân thay")
  expect(d.tracker!.find((e) => e.kind === "yellow")?.text).toContain("nhận thẻ vàng")
  console.log(
    "ESPN",
    d.tracker?.length,
    "events",
    d.tracker?.filter((e) => e.start).length,
    "located",
    goals.length,
    "goals",
  )
  const panel = page.locator(".live-centre"),
    overlay = page.locator(".goal-pop")
  await expect(panel).toBeVisible()
  await expect(overlay).toHaveCount(0)
  await panel.getByRole("button", {name:"2D",exact:true}).click()
  await expect(panel.locator(".tracker-tag")).toHaveText("Amine Adli")
  await expect(panel.locator(".tracker-marker line")).toHaveCount(4)
  const pos = async () =>
    panel
      .locator(".ball-pulse")
      .evaluate((el) => el.getBoundingClientRect().x - el.closest("svg")!.getBoundingClientRect().x)
  await expect.poll(pos).toBeLessThan(25)
  await expect
    .poll(() => panel.locator(".portrait img").evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await capture(panel, "desktop")
  await panel.getByRole("button", { name: "Bàn thắng", exact: true }).click()
  await expect(panel.locator(".tracker-event")).toHaveCount(6)
  await panel.getByRole("button", { name: "Bật âm thanh bàn thắng" }).click()
  await expect(panel.getByRole("button", { name: "Tắt âm thanh bàn thắng" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await panel.locator(".tracker-event").last().click()
  await expect(overlay).toContainText("James McConnell")
  await expect(overlay).toContainText("Xem lại")
  await expect(overlay).toContainText("1 – 0")
  await capture(overlay, "goal")
  await expect.poll(pos).toBeGreaterThan(370)
  await overlay.getByRole("button").click()
  await panel.getByRole("button", { name: "Tắt âm thanh bàn thắng" }).click()
  await panel.getByRole("button", { name: "Toàn màn hình" }).click()
  await expect(page.locator("dialog[open] .live-centre")).toBeVisible()
  await panel.getByRole("button", { name: "Tình huống sau" }).press("Enter")
  await expect(page.locator("dialog[open] .goal-pop")).toContainText("2 – 0")
  await page.keyboard.press("Escape")
  await expect(page.locator(".tracker-modal")).not.toBeVisible()
  await expect(panel).toBeVisible()
  await page.reload()
  await expect(panel).toBeVisible()
  await expect(overlay).toHaveCount(0)
  expect(errors).toEqual([])
})

test("mobile replay respects reduced motion, a card has no fabricated position", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 390, height: 980 })
  await page.goto("/match/401932187")
  const panel = page.locator(".live-centre")
  await expect(panel).toBeVisible()
  await panel.getByRole("button", {name:"2D",exact:true}).click()
  await panel.getByRole("button", { name: "Nổi bật" }).click()
  await panel.locator(".tracker-event").filter({ hasText: "Thẻ vàng" }).first().click()
  await expect(panel.locator(".tracker-missing")).toContainText("Chưa có tọa độ")
  await expect(panel.locator(".tracker-marker")).toHaveCount(0)
  await panel.getByRole("button", { name: "Bàn thắng", exact: true }).click()
  await panel.locator(".tracker-event").nth(4).click()
  await expect(page.locator(".goal-pop")).toHaveCSS("animation-name", "none")
  await expect(panel.locator(".ball-pulse")).toHaveCSS("animation-name", "none")
  await page.locator(".goal-pop button").click()
  await expect(panel.locator(".tracker-caption")).toContainText("James McConnell kiến tạo.")
  await capture(panel, "phone")
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
  }
})

test("real goal sequence replayed through live polling celebrates exactly once", async ({
  page,
  request,
}) => {
  const path = "/api/match?id=401932187"
  const data: Detail = await (await request.get(path)).json()
  const events = data.tracker!
  const goals = events.filter((e) => e.kind === "goal")
  // Replay two chronological slices of the actual feed. No test path is exposed by the app.
  let reads = 0,
    advance = false
  await page.route("**" + path, async (route) => {
    const e = goals[advance ? 1 : 0]
    if (advance) reads++
    const [h, a] = e.score!
    await route.fulfill({
      json: {
        ...data,
        match: { ...data.match, status: "live", clock: e.time, h, a },
        tracker: events.slice(0, events.indexOf(e) + 1),
      },
    })
  })
  await page.goto("/match/401932187")
  const panel = page.locator(".live-centre")
  await expect(panel.locator(".tracker-caption")).toContainText("James McConnell dứt điểm")
  await expect(page.locator(".goal-pop")).toHaveCount(0)
  await panel.locator(".tracker-event").nth(1).click()
  const prior = await panel.locator(".tracker-caption").innerText()
  advance = true
  await expect(page.locator(".goal-pop")).toContainText("Víctor Muñoz", { timeout: 25000 })
  await expect(page.locator(".goal-pop")).toContainText("Trực tiếp")
  await expect(page.locator(".goal-pop")).toContainText("2 – 0")
  expect(await panel.locator(".tracker-caption").innerText()).toEqual(prior)
  await panel.getByRole("button", { name: "Trực tiếp", exact: true }).click()
  await expect(panel.locator(".tracker-caption")).toContainText("Víctor Muñoz dứt điểm")
  await expect(page.locator(".goal-pop")).toHaveCount(0)
  await expect.poll(() => reads, { timeout: 23000 }).toBeGreaterThanOrEqual(2)
  await expect(page.locator(".goal-pop")).toHaveCount(0)
  console.log("Polled real snapshots 1-0, 2-0, 2-0")
})
