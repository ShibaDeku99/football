import { test, expect } from "@playwright/test"
import { join } from "node:path"
import { average, selectedGames, fmt, type PreMatch } from "../lib/prematch"

test("Historical form, home/away data and pre-match chat agree on a real league fixture", async ({
  page,
  request,
}) => {
  const id = "401879203"
  const response = await request.get("/api/prematch?id=" + id)
  expect(response.status()).toBe(200)
  const d: PreMatch = await response.json()
  const previous = d.home.games[0]
  expect(previous.id).toBe("401879206")
  expect(previous.xg).toBeCloseTo(1.851, 2)
  expect(previous.box).toBe(11)
  expect(previous.wins).toBe(9)
  expect(d.home.games.every((g) => g.day < "2026-12-19")).toBe(true)
  await page.goto("/match/" + id)
  await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
  await page.getByRole("button", { name: "Trước trận", exact: true }).click()
  const panel = page.getByRole("region", { name: "Phân tích trước trận", exact: true })
  const select = async (name: string) => panel.getByRole("button", { name, exact: true }).click()
  const row = (name: string) =>
    panel.getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) })
  await expect(row("PPDA")).toContainText("5/5", { timeout: 35000 })
  const out = process.env.SWARM_SCREENSHOT_DIR
  const screenshot = async (name: string) => {
    if (out) {
      await panel.evaluate((el) =>
        window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 84, behavior: "instant" }),
      )
      await panel.screenshot({ path: join(out, name + ".png"), style: "header {visibility: hidden}" })
    }
  }
  await screenshot("prematch")
  await select("10 trận")
  await expect(row("xG tạo ra")).toContainText(fmt(average(d.home.games.slice(0, 10), "xg")!.value))
  await select("Cả mùa")
  await expect(row("xG tạo ra")).toContainText(
    fmt(
      average(
        d.home.games.filter((g) => g.current),
        "xg",
      )!.value,
    ),
  )
  await select("Tính PPDA cả mùa")
  await expect(row("PPDA")).toContainText("15/15", { timeout: 35000 })
  await select("Sân nhà / khách")
  const expected = fmt(average(selectedGames(d.home.games, "home", "venue"), "xg")!.value)
  await expect(row("xG tạo ra")).toContainText(expected)
  await expect(panel).toContainText("Bóng chết có thể")
  await expect(panel).toContainText("PPDA thấp hơn")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(row("PPDA")).not.toContainText("Đang đo", { timeout: 35000 })
  expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
  await screenshot("prematch-mobile")
  await panel.getByText("Trận dùng để tính chỉ số").click()
  await expect(panel.getByRole("link").first()).toBeVisible()
  await page.getByRole("button", { name: "AI Chat", exact: true }).click()
  const chat = page.getByRole("region", { name: "AI Chat hỏi đáp trận đấu" })
  await chat.getByRole("button", { name: "So sánh xG, xGA và bóng chết theo sân nhà, sân khách?" }).click()
  await expect(chat.getByRole("log")).toContainText("xG " + expected)
  await expect(chat.getByRole("log")).toContainText("Bóng chết có thể")
  for (const [question, intent, expectedText] of [
    ["So sánh PPDA 5 trận gần nhất", "pressing", "PPDA thấp hơn"],
    ["Ai vắng mặt và lịch thi đấu thế nào?", "players", "Cách trận gần nhất tại giải 7 ngày"],
  ]) {
    const response = await request.post("/api/ai", { data: { matchId: id, question } })
    const answer = await response.json()
    expect(answer.intent).toBe(intent)
    expect(answer.answer).toContain(expectedText)
    expect(answer.answer).not.toContain("xG")
  }
})
