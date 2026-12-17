import { test, expect } from "@playwright/test"
import { join } from "node:path"
import { readFileSync } from "node:fs"
import report from "../lib/forecast-report.json"
import { computeWinProbability } from "../lib/ai-analyst"

test("Forecast audit matches the archived kickoff and fits mobile", async ({ page, request }) => {
  const fixture = readFileSync("verification/forecast-2025-26.csv", "utf8").split(/\r?\n/)[1].split(",")
  const id = fixture[2]
  const response = await request.get("/api/match?id=" + id)
  expect(response.ok()).toBeTruthy()
  const data = await response.json()
  expect(data.forecast.through).toEqual(fixture[5])
  const p = computeWinProbability(data).kickoff.probabilities!
  p.forEach((value, i) => expect(value).toBeCloseTo(Number(fixture[11 + i]), 7))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/match/" + id)
  await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
  await page.getByRole("button", { name: "Xác suất thắng", exact: true }).click()
  const panel = page.locator('section[aria-label="Xác suất thắng"]')
  const details = panel.locator("details").filter({ hasText: "Kiểm định 2025/26" })
  await details.locator("summary").press("Enter")
  await expect(details.getByRole("table")).toBeVisible()
  await expect(details).toContainText("Dựng lại trước trận")
  await expect(details).toContainText(report.test.overall.model.accuracy + "%")
  await expect(details).toContainText(report.test.live[2].model.accuracy + "%")
  expect(await details.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  const out = process.env.SWARM_SCREENSHOT_DIR
  if (out) {
    await details.evaluate((el) =>
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 70, behavior: "instant" }),
    )
    await details.screenshot({ path: join(out, "forecast-mobile.png") })
  }
})

test("Upcoming forecast and Vietnamese chat agree about the measured prediction accuracy", async ({
  page,
}) => {
  await page.goto("/match/401879203")
  await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
  await page.getByRole("button", { name: "Xác suất thắng", exact: true }).click()
  const panel = page.locator('section[aria-label="Xác suất thắng"]')
  await panel.locator("summary").filter({ hasText: "Kiểm định 2025/26" }).click()
  await expect(panel).toContainText("Elo + Poisson")
  const out = process.env.SWARM_SCREENSHOT_DIR
  if (out) {
    await panel.evaluate((el) =>
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 86, behavior: "instant" }),
    )
    await page.screenshot({ path: join(out, "forecast.png") })
  }
  await page.getByRole("button", { name: "AI Chat", exact: true }).click()
  const chat = page.locator('section[aria-label="AI Chat hỏi đáp trận đấu"]')
  await chat.getByLabel("Câu hỏi cho AI phân tích bóng đá").fill("Độ chính xác của mô hình này?")
  await chat.getByRole("button", { name: "Gửi" }).click()
  await expect(chat.getByRole("log")).toContainText(report.test.overall.model.accuracy + "%")
})
