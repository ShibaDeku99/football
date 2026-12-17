import { test, expect, type Locator } from "@playwright/test"

async function capture(area: Locator, name: string) {
  await area.scrollIntoViewIfNeeded()
  await area.page().waitForTimeout(1100)
  await area.screenshot({
    path: "test-results/stadium-" + name + ".png",
    style: "header,nav{visibility:hidden}",
  })
}

test("3D stadium follows Castellón goals, supports orbit, close-up, fullscreen and 2D", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname)
  })
  await page.goto("/match/401938088")
  const panel = page.locator(".live-centre")
  const button = (name: string) => panel.getByRole("button", { name, exact: true })
  const canvas = panel.locator("canvas")
  const tag = panel.locator(".tracker-tag")
  await expect(canvas).toBeVisible()
  await expect(tag).toHaveText("Ilias Kostis")
  await expect(panel.locator(".tracker-caption")).toContainText("57′")
  const anchor = () => tag.evaluate((el) => parseFloat(el.style.left))
  await expect.poll(anchor).toBeGreaterThan(70)
  await expect
    .poll(() => panel.locator(".portrait img").evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await capture(panel, "desktop")
  await button("Cận cảnh").click()
  await expect.poll(anchor).toBeLessThan(55)
  await capture(panel, "close")
  const before = await canvas.screenshot()
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 120)
  await page.mouse.down()
  await page.mouse.move(box.x + 215, box.y + 178, { steps: 10 })
  await page.mouse.up()
  const after = await canvas.screenshot()
  expect(before.equals(after)).toBe(false)
  await canvas.press("Home")
  await button("Toàn sân").click()
  await button("Bàn thắng").click()
  await panel.locator(".tracker-event").nth(2).click()
  await expect(page.locator(".goal-pop")).toContainText("1 – 1")
  await page.locator(".goal-pop button").click()
  await expect.poll(anchor).toBeLessThan(30)
  await button("Toàn màn hình").click()
  await expect(page.locator("dialog[open] canvas")).toBeVisible()
  await canvas.press("ArrowLeft")
  await capture(page.locator(".tracker-field"), "orbit")
  await page.keyboard.press("Escape")
  await button("2D").click()
  await expect(panel.locator("canvas")).toHaveCount(0)
  await expect(panel.locator(".tracker-marker")).toBeVisible()
  await button("3D").click()
  await expect(canvas).toBeVisible()
  await expect.poll(anchor).toBeLessThan(30)
  await canvas.evaluate((el: HTMLCanvasElement) =>
    el.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(),
  )
  await expect(panel.locator(".tracker-camera")).toContainText("Đang hiển thị sân 2D")
  await expect(panel.locator(".tracker-tag")).toHaveText("Ilias Kostis")
  expect(errors).toEqual([])
})

test("mobile stadium keeps unlocated events empty and renders under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 390, height: 1000 })
  await page.goto("/match/401932187")
  const panel = page.locator(".live-centre")
  await expect(panel.locator("canvas")).toBeVisible()
  await expect(panel.locator(".tracker-tag")).toHaveText("Amine Adli")
  await capture(panel, "phone")
  await panel.locator(".tracker-event").filter({ hasText: "Thẻ vàng" }).first().click()
  await expect(panel.locator(".tracker-missing")).toContainText("Chưa có tọa độ")
  await expect(panel.locator(".tracker-tag")).toBeHidden()
  await expect(panel.getByRole("button", { name: "Cận cảnh" })).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 840 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
})

test("WebGL unavailable retains the same event on the 2D pitch", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (kind: string, ...args: unknown[]) {
        return kind === "webgl2" ? null : Reflect.apply(original, this, [kind, ...args])
      },
    })
  })
  await page.goto("/match/401938088")
  const panel = page.locator(".live-centre")
  await expect(panel.locator(".tracker-camera")).toContainText("Đang hiển thị sân 2D")
  await expect(panel.locator(".tracker-tag")).toHaveText("Ilias Kostis")
  await expect(panel.locator(".tracker-marker")).toBeVisible()
})
