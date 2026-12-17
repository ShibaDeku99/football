import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test, expect } from "@playwright/test"

test("AI chat separates the final score from one goal and keeps its minute on follow-up", async ({
  page,
}) => {
  await page.goto("/match/401900852")
  await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
  await page.getByRole("button", { name: "AI Chat", exact: true }).click()
  const panel = page.locator('section[aria-label="AI Chat hỏi đáp trận đấu"]')
  const input = panel.getByLabel("Câu hỏi cho AI phân tích bóng đá")
  async function ask(question: string) {
    await input.fill(question)
    const pending = page.waitForResponse(
      (r) => r.url().endsWith("/api/ai") && r.request().method() === "POST",
    )
    await panel.getByRole("button", { name: "Gửi" }).click()
    const response = await pending
    expect(response.status()).toBe(200)
    const { answer } = await response.json()
    await expect(panel.getByRole("button", { name: "Gửi" })).toBeVisible()
    return answer
  }
  expect(await ask("Tỷ số trận này?")).toMatch(/2\s*[-–]\s*4/)
  const goal = await ask("Ai ghi bàn phút 66?")
  expect(goal).toContain("Ronaldo")
  expect(goal).not.toContain("Simakan")
  const assist = await ask("Ai kiến tạo?")
  expect(assist).toContain("Nawaf Boushal")
  expect(assist).not.toContain("Fashion Sakala")
  await expect(panel.getByRole("log").locator(":scope > div").last()).toContainText("Nawaf Boushal")
  expect(await ask("Pha đó bắt đầu từ ai?")).toContain("Aiman Yahya")
  await expect(panel.getByRole("log").locator(":scope > div").last()).toContainText("Aiman Yahya")
  const out = process.env.SWARM_SCREENSHOT_DIR
  if (out) {
    await panel.evaluate((el) =>
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 72, behavior: "instant" }),
    )
    await panel.screenshot({ path: join(out, "chat.png") })
  }
})

test("Vietnamese local commentary plays the recorded 66′ goal and can pause, resume and stop", async ({
  page,
}) => {
  test.skip(!existsSync(".scratch/voice/vi_VN-vais1000-medium.onnx"), "Optional Piper voice is not installed")
  // Exercise browsers without an installed Vietnamese system voice.
  await page.addInitScript(() => {
    if (window.speechSynthesis)
      Object.defineProperty(window.speechSynthesis, "getVoices", { value: () => [] })
  })
  await page.goto("/match/401900852")
  await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
  await page.getByRole("button", { name: "Bình luận giọng nói", exact: true }).click()
  const panel = page.locator('section[aria-label="AI Voice Commentary"]')
  const button = (name: string) => panel.getByRole("button", { name, exact: true })
  await button("Tường thuật diễn biến nóng").click()
  const goal = panel.locator('button[data-segment^="hot-goal-"]').filter({ hasText: /66[′']/ })
  await expect(goal).toContainText("Ronaldo")
  const response = page.waitForResponse((r) => r.url().includes("/api/commentary?"))
  await goal.click()
  const audio = await response
  expect(audio.status()).toBe(200)
  expect(audio.headers()["content-type"]).toBe("audio/wav")
  const wav = await audio.body()
  expect(wav.toString("ascii", 0, 4)).toBe("RIFF")
  expect(wav.readUInt32LE(24)).toBe(22050)
  expect(wav.subarray(44).some((b) => b !== 0)).toBe(true)
  await expect(panel).toContainText("Tiếng Việt · Piper")
  await button("Tạm dừng").click()
  await button("1.15x").click()
  await expect(button("1.15x")).toHaveAttribute("aria-pressed", "true")
  await button("Tiếp tục").click()
  await expect(button("Tạm dừng")).toBeVisible()
  const out = process.env.SWARM_SCREENSHOT_DIR
  if (out) {
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, "ronaldo-66.wav"), wav)
    await panel.evaluate((el) =>
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 72, behavior: "instant" }),
    )
    await panel.screenshot({ path: join(out, "voice.png") })
  }
  await button("Dừng").click()
  await expect(button("Phát")).toBeVisible()
})
