import { test, expect } from "@playwright/test"
import type { Board } from "../lib/models"

test("automatic live updates and keyboard-only navigation", async ({ page }) => {
  const responses: Board[] = []
  page.on("response", async (r) => {
    if (responses.length < 2 && r.url().includes("/api/scores?") && r.ok()) responses.push(await r.json())
  })
  await page.goto("/")
  await expect(page.locator(".match-row").first()).toBeVisible()
  await page.waitForTimeout(1700)
  await page.screenshot({ path: "test-results/home.png" })
  await expect.poll(() => responses.length, { timeout: 48000 }).toBeGreaterThan(1)
  console.log(
    "Feed snapshots",
    responses.map((d) => [
      d.updated,
      d.sources,
      d.matches
        .filter((m) => m.status === "live")
        .map((m) => [m.id, m.clock, m.h, m.a].join(" "))
        .join(", "),
    ]),
  )
  await page.keyboard.press("Control+k")
  await page.keyboard.type("saka")
  await expect(page.getByRole("option").first()).toContainText("Bukayo Saka")
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("combobox", { name: "Search" })).toHaveAttribute(
    "aria-activedescendant",
    "option-1",
  )
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: "Bukayo Saka" })).toBeVisible()
  await page.getByRole("button", { name: "Follow Bukayo Saka" }).click()
  await page.reload()
  await expect(page.getByRole("button", { name: "Unfollow Bukayo Saka" })).toBeVisible()
  await page.getByRole("link", { name: "Favorites", exact: true }).click()
  await expect(page).toHaveURL(/\/favorites$/)
  await expect(page.locator("main").getByRole("link", { name: /Bukayo Saka/ })).toBeVisible()
})
test("all match tabs and charts", async ({ page }) => {
  await page.goto("/match/401879206")
  const tab = (name: string) => page.getByRole("button", { name, exact: true }).click()
  await expect(page.locator(".incident").first()).toBeVisible()
  await page.locator(".chart svg").first().scrollIntoViewIfNeeded()
  await expect(page.locator(".chart svg rect")).toHaveCount(99)
  await expect(page.locator(".chart svg rect").first()).toBeVisible()
  await page.waitForTimeout(1050)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: "test-results/match.png", fullPage: true })
  await tab("Statistics")
  await expect(page.locator(".comparison").first()).toBeVisible()
  await tab("Lineups")
  await expect(page.locator(".marker")).toHaveCount(22)
  await page.waitForTimeout(950)
  await page.screenshot({ path: "test-results/pitch.png" })
  await tab("Player stats")
  await tab("Goals")
  await expect(page.locator(".player-table th[aria-sort=descending]")).toContainText("Goals")
  await tab("Shot map")
  await expect(page.locator(".pitch circle[role=button]")).toHaveCount(36)
  await page.waitForTimeout(1150)
  await page.screenshot({ path: "test-results/shots.png" })
  await tab("Heatmap")
  await expect(page.locator(".pitch circle[fill^=url], .touch-map[aria-busy=false] img")).not.toHaveCount(0)
  await page.locator(".pitch").scrollIntoViewIfNeeded()
  await page.waitForTimeout(700)
  await page.screenshot({ path: "test-results/heatmap.png" })
  await page.evaluate(() => window.scrollTo(0, 0))
  await tab("H2H")
  await expect(page.locator(".match-row")).toHaveCount(5)
  await tab("Standings")
  await expect(page.locator(".standings .highlight")).toHaveCount(2)
})
test("league, club and filter controls", async ({ page }) => {
  await page.goto("/league/eng.1")
  await expect(page.locator(".standings tbody tr")).toHaveCount(20)
  await page.getByRole("button", { name: "Home", exact: true }).click()
  await expect(page.locator(".standings tbody .form .W").first()).toBeVisible()
  await page.getByRole("button", { name: "Fixtures", exact: true }).click()
  await expect(page.locator(".match-row")).toHaveCount(10)
  await page.getByRole("button", { name: "Top scorers" }).click()
  await expect(page.locator(".standings tbody tr").first()).toBeVisible()
  await page.goto("/team/359")
  await expect(page.getByText("Emirates Stadium")).toBeVisible()
  await expect(page.locator(".standings").getByText("Bukayo Saka")).toBeVisible()
  await page.getByRole("button", { name: "Fixtures", exact: true }).click()
  await expect(page.locator(".match-row").first()).toBeVisible()
})
for (const width of [390, 768]) {
  test("responsive scores, filters and reduced motion " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await expect(page.locator(".match-link").first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(
      await page
        .locator(".live i")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
    ).toBe("none")
    await page.screenshot({ path: "test-results/width-" + width + ".png" })
    await page.getByRole("button", { name: "Filter matches" }).click()
    await page.getByLabel("Competition", { exact: true }).selectOption({ index: 1 })
    await expect(page.locator(".league-group")).toHaveCount(1)
    await page.getByLabel("Fixture date").fill("2026-12-12")
    await expect(page.locator(".match-link").first()).toBeVisible()
    await page.goto("/match/401879206")
    await page.getByRole("button", { name: "Shot map", exact: true }).click()
    await expect(page.locator(".shot-list")).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

test("an outage shows an honest retry state and a retry recovers", async ({ page }) => {
  await page.route("**/api/scores?*", (route) => route.abort("failed"))
  await page.goto("/")
  await expect(page.getByText("Fixtures are unavailable from the current sources.")).toBeVisible()
  await expect(page.locator(".match-row")).toHaveCount(0)
  await page.unroute("**/api/scores?*")
  await page.getByRole("button", { name: "Try again" }).first().click()
  await expect(page.locator(".match-row").first()).toBeVisible()
})
test("mobile fixture navigation and match animation timing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  await page.locator(".match-link").first().click()
  await expect(page.getByRole("button", { name: "Statistics", exact: true })).toBeVisible()
  await page.goto("/match/401879206")
  await expect(page.locator(".incident").first()).toBeVisible()
  await page.getByRole("button", { name: "Statistics", exact: true }).click()
  await expect(page.locator(".bars").first()).toBeVisible()
  await page.locator(".bars").first().scrollIntoViewIfNeeded()
  await expect(page.locator(".bars").first()).toBeInViewport()
  const result = await page.evaluate(async () => {
    const timestamps: number[] = []
    await new Promise<void>((resolve) => {
      const frame = (time: number) => {
        timestamps.push(time)
        if (time - timestamps[0] < 850) requestAnimationFrame(frame)
        else resolve()
      }
      requestAnimationFrame(frame)
    })
    return {
      fps: Math.round(((timestamps.length - 1) * 1000) / (timestamps.at(-1)! - timestamps[0])),
      maxInterval: Math.round(Math.max(...timestamps.slice(1).map((t, i) => t - timestamps[i]))),
    }
  })
  console.log("Comparison bar animation", result)
  await expect(page.locator(".bars i").first()).toBeVisible()
})
