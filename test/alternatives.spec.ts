import { test, expect, type Page, type Locator } from "@playwright/test"
import type { Detail, Leaders, Profile, SeasonWins } from "../lib/models"

async function capture(element: Locator, name: string) {
  await element.scrollIntoViewIfNeeded()
  await element.page().waitForTimeout(700)
  await element.screenshot({
    path: "test-results/" + name + ".png",
    style: "header,nav { visibility:hidden }",
  })
}
function tab(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).click()
}
test("Published player ratings, coaches and full match heatmaps", async ({ page }) => {
  const external: string[] = []
  page.on("request", (r) => {
    if (/365scores|espn\.com|sofascore|premierleague\.com|statsbomb/i.test(r.url())) external.push(r.url())
  })
  const data = page.waitForResponse((r) => r.url().includes("/api/match?id=401932185"))
  await page.goto("/match/401932185")
  const d: Detail = await (await data).json()
  const players = [...d.home.members, ...d.away.members]
  expect(players.filter((p) => p.heatmap)).toHaveLength(31)
  expect(players.filter((p) => p.rating)).toHaveLength(27)
  expect(players.find((p) => p.name === "Floyd Samba")?.rating).toBeUndefined()
  await tab(page, "Lineups")
  await expect(page.locator(".lineups .rating")).toHaveCount(27)
  await expect(page.getByText("Coach · Enzo Maresca")).toBeVisible()
  await expect(page.getByText("Coach · Michael Duff")).toBeVisible()
  await expect(page.locator(".marker[title='Rayan Cherki'] .rating")).toHaveText("10.0")
  await capture(page.locator(".lineups"), "lineups")
  await tab(page, "Player stats")
  await tab(page, "Rating")
  await expect(page.locator(".player-table tbody tr").first()).toContainText("Rayan Cherki")
  await tab(page, "Heatmap")
  const choose = page.getByLabel("Heatmap player")
  await choose.selectOption({ label: "Rayan Cherki" })
  await expect(page.getByText("125 touches", { exact: false })).toBeVisible()
  const map = page.locator(".touch-map[aria-busy=false] img")
  await expect(map).toBeVisible()
  expect(await map.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([
    1080, 681,
  ])
  await capture(page.locator("section.panel").filter({ has: choose }), "cherki-map")
  const source = await map.getAttribute("src")
  await choose.selectOption({ label: "Jon McCracken" })
  await expect(page.getByText("35 touches", { exact: false })).toBeVisible()
  await expect(map).toBeVisible()
  expect(await map.getAttribute("src")).not.toBe(source)
  await choose.selectOption({ label: "Marc Guéhi" })
  await expect(page.getByText("No player locations available.")).toBeVisible()
  expect(external).toEqual([])
  console.log(
    "City–Bradford",
    d.home.coach,
    d.away.coach,
    "27 ratings, 31 heatmaps, two decoded maps, unavailable player empty",
  )
})
test("PPDA, high recoveries and per-player actions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/match/401879206")
  await tab(page, "Statistics")
  const panel = page.getByRole("region", { name: "Pressing" })
  for (const text of ["13.56", "9.34", "339", "355", "25", "38", "4", "9"])
    await expect(panel.getByText(text, { exact: true })).toBeVisible()
  await capture(panel, "pressing")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await tab(page, "Player stats")
  await tab(page, "Final-third wins")
  await expect(page.locator(".player-table tbody tr").first()).toContainText(/Jaidon Anthony|Dango Ouattara/)
})
test("Recent ratings, match selector and possession wins by zone", async ({ page }) => {
  const data = page.waitForResponse((r) => r.url().includes("/api/player?id=298008"))
  await page.goto("/player/298008")
  const p: Profile = await (await data).json()
  expect(p.ratings.length).toBeGreaterThan(1)
  await expect(page.locator("svg[aria-label='Player ratings out of ten'] circle")).toHaveCount(
    p.ratings.length,
  )
  await page.locator("svg[aria-label='Player ratings out of ten']").scrollIntoViewIfNeeded()
  const select = page.getByLabel("Heatmap match")
  const map = page.locator(".touch-map[aria-busy=false] img")
  await expect(map).toBeVisible()
  const source = await map.getAttribute("src")
  await select.selectOption({ index: 1 })
  await expect(map).toBeVisible()
  expect(await map.getAttribute("src")).not.toBe(source)
  for (const kind of ["player", "team"]) {
    if (kind === "team") {
      await page.goto("/team/382")
      await tab(page, "Season stats")
    }
    const wins = page.waitForResponse((r) => r.url().includes("/api/pressing?"))
    await page.locator("details summary").click()
    const stats: SeasonWins = await (await wins).json()
    console.log(kind, stats)
    expect(stats.attack.covered).toBeGreaterThan(0)
    await expect(page.locator("details dl dd").first()).toHaveText(String(stats.attack.wins))
    await capture(page.locator(kind === "team" ? "details" : "main .details > .stack").first(), kind)
  }
})
test("Latest official FPL Dream Team on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const data = page.waitForResponse((r) => r.url().includes("/api/leaders?id=eng.1"))
  await page.goto("/league/eng.1")
  const { dreamTeam }: Leaders = await (await data).json()
  expect(dreamTeam?.players.length).toBe(11)
  await tab(page, "Team of the week")
  await expect(page.locator(".weekly .marker")).toHaveCount(11)
  await expect(page.getByText("FPL Dream Team · Gameweek " + dreamTeam!.week)).toBeVisible()
  const top = dreamTeam!.players.toSorted((a, b) => b.points - a.points)[0]
  console.log("FPL", dreamTeam!.week, top)
  await expect(page.locator(".weekly .list-item").filter({ hasText: top.name })).toContainText(
    top.points + " pts",
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await capture(page.locator(".weekly"), "week")
})
test("World Cup pressure events from StatsBomb Open Data", async ({ page }) => {
  test.skip(process.env.STATSBOMB_RESEARCH !== "1", "Research opt-in required")
  await page.goto("/match/633850")
  await tab(page, "Statistics")
  const panel = page.getByRole("region", { name: "Pressing" })
  for (const text of ["167", "194", "46", "35"])
    await expect(panel.getByText(text, { exact: true })).toBeVisible()
  await expect(panel.getByRole("img", { name: "StatsBomb" })).toBeVisible()
  await capture(panel, "pressures")
  await tab(page, "Player stats")
  await tab(page, "Pressures")
  await expect(page.locator(".player-table th[aria-sort=descending]")).toContainText("Pressures")
  const first = page.locator(".player-table tbody tr").first()
  await expect(first).toContainText("Enzo Fernández")
  await expect(first.getByText("30", { exact: true })).toBeVisible()
  await expect(first.getByText("9", { exact: true })).toBeVisible()
})
