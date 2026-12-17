import { test, expect, type Locator, type Page } from "@playwright/test"

async function photos(rows: Locator, label: string, min: number) {
  await expect(rows.first()).toBeVisible()
  const images = rows.locator(".portrait img")
  await images.evaluateAll((list) => list.forEach((img) => ((img as HTMLImageElement).loading = "eager")))
  const loaded = () =>
    images.evaluateAll(
      (list) =>
        list.filter(
          (img) =>
            (img as HTMLImageElement).naturalWidth >= 90 &&
            img.getAttribute("src")?.startsWith("/api/image/"),
        ).length,
    )
  await expect.poll(loaded, { timeout: 25000 }).toBeGreaterThanOrEqual(min)
  await expect
    .poll(() => images.evaluateAll((list) => list.every((img) => (img as HTMLImageElement).complete)), {
      timeout: 25000,
    })
    .toBe(true)
  console.log(label, await loaded(), "decoded of", await rows.locator(".portrait").count())
}
async function capture(area: Locator, name: string) {
  await area.scrollIntoViewIfNeeded()
  await area.page().waitForTimeout(700)
  await area.screenshot({
    path: "test-results/photos-" + name + ".png",
    style: "header,nav {visibility:hidden}",
  })
}
function tab(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).click()
}

test("Player pictures in every match view", async ({ page }) => {
  await page.goto("/match/401879206")
  await photos(page.locator(".incident"), "Timeline", 5)
  await capture(page.locator("section").filter({ has: page.locator(".incident") }), "timeline")
  await tab(page, "Lineups")
  await photos(page.locator(".lineups"), "Lineups", 22)
  await expect(page.locator(".marker .portrait")).toHaveCount(22)
  await capture(page.locator(".lineups"), "lineups")
  await tab(page, "Player stats")
  await photos(page.locator(".player-table"), "Stats", 22)
  await tab(page, "Rating")
  await expect(page.locator(".player-table tbody tr").first().locator(".portrait img")).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await tab(page, "Shot map")
  await photos(page.locator(".shot-list"), "Shots", 10)
  await page.locator(".shot-list button").first().click()
  await expect(page.locator(".caption .portrait img")).toBeVisible()
  await capture(page.locator("section").filter({ has: page.locator(".shot-list") }), "shots")
  await tab(page, "Heatmap")
  await photos(page.locator("section").filter({ has: page.getByLabel("Heatmap player") }), "Heatmap", 1)
  await expect(page.locator(".touch-map[aria-busy=false] img")).toBeVisible()
  await capture(page.locator("section").filter({ has: page.locator(".touch-map") }), "heat")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toEqual(390)
})
test("Player pictures in search, profiles, favorites and squads", async ({ page }) => {
  await page.goto("/")
  await page.keyboard.press("Control+k")
  await page.getByRole("combobox", { name: "Search" }).fill("Bukayo Saka")
  const result = page.getByRole("option").filter({ hasText: "Bukayo Saka" }).first()
  await photos(result, "Search", 1)
  await result.click()
  await photos(page.locator(".profile-head"), "Profile", 1)
  await capture(page.locator(".profile-head"), "profile")
  await page.getByRole("button", { name: "Follow Bukayo Saka" }).click()
  await page.goto("/favorites")
  await photos(page.locator("main .list-item").filter({ hasText: "Bukayo Saka" }), "Favorites", 1)
  await page.goto("/team/359")
  await photos(page.locator(".standings"), "Squad", 15)
  await capture(page.locator(".standings"), "squad")
})
test("Leaderboard portraits and weekly selection", async ({ page }) => {
  await page.goto("/league/eng.1")
  await tab(page, "Top scorers")
  await photos(page.locator(".standings"), "Top scorers", 15)
  await tab(page, "Top assists")
  await photos(page.locator(".standings"), "Top assists", 15)
  await page.setViewportSize({ width: 390, height: 844 })
  await tab(page, "Team of the week")
  await photos(page.locator(".weekly"), "Weekly", 18)
  await capture(page.locator(".weekly"), "week")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toEqual(390)
})
