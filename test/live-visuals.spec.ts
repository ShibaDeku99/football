import { test, expect } from "@playwright/test"
import type { Detail } from "../lib/models"

for (const width of [1336, 390]) {
  test("Live match chart and both halves of each comparison at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 })
    if (width === 390) await page.emulateMedia({ reducedMotion: "reduce" })
    const response = page.waitForResponse((r) => r.url().includes("/api/match?id=401900852"))
    await page.goto("/match/401900852")
    const d: Detail = await (await response).json()
    const chart = page.locator("svg[aria-label^='Attack momentum']")
    await chart.scrollIntoViewIfNeeded()
    if (d.activity) {
      expect(d.activity.events).toBeGreaterThanOrEqual(18)
      expect(d.activity.home.some((n, i) => n > 0 && d.activity!.away[i] > 0)).toBe(true)
    }
    await expect
      .poll(() =>
        chart
          .locator("rect")
          .evaluateAll(
            (nodes) =>
              new Set(
                nodes
                  .filter((r) => Number(r.getAttribute("height")) > 0)
                  .map((r) => getComputedStyle(r).fill),
              ).size,
          ),
      )
      .toBe(2)
    const capture = async (selector: string, name: string) => {
      const panel = page.locator(selector).first()
      await panel.scrollIntoViewIfNeeded()
      await page.waitForTimeout(900)
      await panel.screenshot({
        path: "test-results/" + name + width + ".png",
        style: "header,nav {visibility:hidden}",
      })
    }
    await capture(".panel:has(svg[aria-label^='Attack momentum'])", "activity")
    await page.getByRole("button", { name: "Statistics", exact: true }).click()
    const bars = page.locator(".bars")
    // Each row animates only on entry. After leaving the tracker, the fourth row may be below the fold.
    await bars.first().evaluate((row) => row.scrollIntoView({ block: "center" }))
    await expect(bars.first()).toBeInViewport()
    await expect(bars.nth(3)).toBeInViewport()
    await page.waitForTimeout(950)
    const measurements = await bars.evaluateAll((items) =>
      items.slice(0, 4).map((row) => {
        const [home, away] = [...row.parentElement!.querySelectorAll("b")].map((el) =>
          parseFloat(el.innerText),
        )
        const rendered = [...row.querySelectorAll("i")].map(
          (el) => el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width,
        )
        const colors = [...row.querySelectorAll("i")].map((el) => getComputedStyle(el).backgroundColor)
        return { home, away, rendered, colors }
      }),
    )
    expect(measurements.length).toBe(4)
    for (const { home, away, rendered, colors } of measurements) {
      expect(colors[0]).not.toEqual(colors[1])
      expect(rendered[0]).toBeCloseTo(home / (home + away || 1), 2)
      expect(rendered[1]).toBeCloseTo(away / (home + away || 1), 2)
    }
    console.log(
      width,
      d.match.clock,
      d.momentumSource,
      d.activity?.events,
      measurements.map((x) => x.rendered),
    )
    await capture(".panel:has(.bars)", "stats")
    await page.getByRole("button", { name: "Heatmap", exact: true }).click()
    for (const squad of [d.home, d.away]) {
      const player = squad.members.find((p) => p.heatmap)
      expect(player).toBeDefined()
      await page.getByLabel("Heatmap player").selectOption(player!.id)
      const map = page.locator(".touch-map[aria-busy=false] img")
      await expect(map).toBeVisible()
      await expect(map).toHaveAttribute("alt", player!.name + " · match heatmap")
      expect(await map.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(400)
    }
    await capture(".panel:has(.touch-map)", "live-heat")
  })
}
