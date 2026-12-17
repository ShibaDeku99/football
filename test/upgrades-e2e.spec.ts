import { test, expect } from "@playwright/test"
import path from "node:path"
import { mkdir } from "node:fs/promises"

const screenshotDir = process.env.SWARM_SCREENSHOT_DIR

async function saveOverviewScreenshot(page: import("@playwright/test").Page, filename: string) {
  if (!screenshotDir) return
  await mkdir(screenshotDir, { recursive: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(450)
  await page.screenshot({
    path: path.join(screenshotDir, filename),
    fullPage: false,
  })
}

test.describe("TOUCHLINE Upgrades E2E — 3D Stadium, AI Football Analyst & Deep Stats", () => {
  test("Epic 1: Upgraded 3D Stadium (cinematic camera, 3D avatars, glowing trails, slow-mo, tactical view, shot replay)", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))

    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/match/401932187")

    // Verify WinProbabilityCard is integrated on Summary below Attack momentum
    const summaryProb = page.locator('section[aria-label="Xác suất thắng"]')
    await expect(summaryProb).toBeVisible()
    await expect(summaryProb).toContainText("Phương pháp ước tính")
    await expect(summaryProb).toContainText("Poisson")

    const panel = page.locator(".live-centre")
    await expect(panel).toBeVisible()
    const canvas = panel.locator("canvas")
    await expect(canvas).toBeVisible()

    // 1 & 5. Camera presets: Điện ảnh (Cinematic), Chiến thuật (Tactical), Tự do (Orbit)
    const camGroup = panel.getByRole("group", { name: "Góc máy 3D" })
    await expect(camGroup).toBeVisible()
    const btnCinematic = camGroup.getByRole("button", { name: "Điện ảnh", exact: true })
    const btnTactical = camGroup.getByRole("button", { name: "Chiến thuật", exact: true })
    const btnOrbit = camGroup.getByRole("button", { name: "Tự do", exact: true })
    await expect(btnCinematic).toHaveAttribute("aria-pressed", "true")

    await page.waitForTimeout(1000)
    const cinematicShot = await canvas.screenshot()
    await btnTactical.click()
    await expect(btnTactical).toHaveAttribute("aria-pressed", "true")
    await page.waitForTimeout(500)
    const tacticalShot = await canvas.screenshot()
    expect(cinematicShot.equals(tacticalShot)).toBe(false)

    await btnOrbit.click()
    await expect(btnOrbit).toHaveAttribute("aria-pressed", "true")
    await btnCinematic.click()
    await expect(btnCinematic).toHaveAttribute("aria-pressed", "true")

    // 4. Slow Motion speed controls: 0.25x, 0.5x, 1x, 2x
    const speedGroup = panel.getByRole("group", { name: "Tốc độ phát" })
    await expect(speedGroup).toBeVisible()
    for (const label of ["0.25x", "0.5x", "1x", "2x"]) {
      const btn = speedGroup.getByRole("button", { name: label, exact: true })
      await expect(btn).toBeVisible()
      await btn.click()
      await expect(btn).toHaveAttribute("aria-pressed", "true")
    }

    // 3. Glowing Ball Trail legend (Chuyền bóng, Tạt bóng, Dứt điểm)
    const trailLegend = panel.locator(".trail-legend")
    await expect(trailLegend).toBeVisible()
    await expect(trailLegend).toContainText("Chuyền bóng")
    await expect(trailLegend).toContainText("Tạt bóng")
    await expect(trailLegend).toContainText("Dứt điểm")

    // 6. Shot Replay filter ("Dứt điểm") & outcome sub-filters
    const shotFilterBtn = panel.locator(".tracker-filters").getByRole("button", { name: "Dứt điểm", exact: true })
    await shotFilterBtn.click()
    await expect(shotFilterBtn).toHaveAttribute("aria-pressed", "true")

    const subFilters = panel.getByRole("group", { name: "Kết quả dứt điểm" })
    await expect(subFilters).toBeVisible()
    for (const subLabel of ["Mọi cú sút", "Bị cản phá", "Trúng cột/xà", "Chệch khung thành"]) {
      await expect(subFilters.getByRole("button", { name: subLabel, exact: true })).toBeVisible()
    }

    // Test saved/blocked shot replay & outcome HUD
    await subFilters.getByRole("button", { name: "Bị cản phá", exact: true }).click()
    const savedCount = await panel.locator(".tracker-event").count()
    if (savedCount > 0) {
      await panel.locator(".tracker-event").first().click()
      await expect(panel.locator(".tracker-shot-hud")).toContainText("Bị cản phá")
    }

    // Test off-target shot replay & outcome HUD
    await subFilters.getByRole("button", { name: "Chệch khung thành", exact: true }).click()
    const offCount = await panel.locator(".tracker-event").count()
    if (offCount > 0) {
      await panel.locator(".tracker-event").first().click()
      await expect(panel.locator(".tracker-shot-hud")).toContainText("Chệch khung thành")
    }

    // Return to "Mọi cú sút" in 0.25x slow-motion and replay a located goal/shot with passes & 3D avatars
    await subFilters.getByRole("button", { name: "Mọi cú sút", exact: true }).click()
    await speedGroup.getByRole("button", { name: "0.25x", exact: true }).click()
    const goalShotRow = panel.locator(".tracker-event").filter({ hasText: "Vào!" }).first()
    if ((await goalShotRow.count()) > 0) {
      await goalShotRow.click()
      const popClose = page.locator(".goal-pop button")
      if ((await popClose.count()) > 0) {
        await popClose.click()
      }
    }
    await expect(panel.locator(".tracker-tag")).toBeVisible()
    const shotHud = panel.locator(".tracker-shot-hud")
    await expect(shotHud).toBeVisible()
    const hudIconWidth = await shotHud.locator("svg").evaluate((el) => el.getBoundingClientRect().width)
    expect(hudIconWidth).toBeLessThanOrEqual(20)
    const hudOverflow = await shotHud.evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(hudOverflow).toBeLessThanOrEqual(1)

    // Frame the upgraded 3D stadium cleanly below the 74px sticky header and trigger slow-mo flight for comet trail
    await panel.evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 84
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" })
    })
    const replayBtn = panel.getByRole("button", { name: "Phát lại tình huống" })
    if ((await replayBtn.count()) > 0) {
      await replayBtn.click()
      const popClose = page.locator(".goal-pop button")
      if ((await popClose.count()) > 0) {
        await popClose.click()
      }
    }
    // At 0.25x speed (3600ms flight), ~1400ms captures the glowing comet trail mid-flight with 3D avatars!
    await page.waitForTimeout(1400)
    await saveOverviewScreenshot(page, "01-upgraded-3d-stadium.png")

    expect(errors).toEqual([])
  })

  test("Epic 2: AI Phân tích bóng đá (Match Analyst, Goal Analysis, POST /api/ai Chat, Voice Commentary, Win Probability)", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))

    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/match/401932187")

    await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()

    // 1. Vietnamese AI Match Analyst
    const analystSection = page.locator('section[aria-label="AI Match Analyst"]')
    await expect(analystSection).toBeVisible()
    await expect(analystSection).toContainText("AI Match Analyst · Phân tích chiến thuật")
    await expect(analystSection).toContainText("Nhân tố nổi bật trên sân")

    // 5. Win Probability W/D/L chart + explicit Vietnamese methodology
    const probSection = page.locator('section[aria-label="Xác suất thắng"]')
    await expect(probSection).toBeVisible()
    await expect(probSection).toContainText("Xác suất thắng (Win Probability)")
    await expect(probSection).toContainText("Phương pháp ước tính")
    await expect(probSection).toContainText("Poisson")
    await expect(probSection).toContainText("(100%)")
    const probSvg = probSection.locator('svg[role="img"]')
    await expect(probSvg).toBeVisible()
    await probSvg.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(probSection).toContainText("Xem mốc")

    // 2. AI Goal Analysis (buildup & contributors)
    const goalSection = page.locator('section[aria-label="Phân tích bàn thắng AI"]')
    await expect(goalSection).toBeVisible()
    await expect(goalSection).toContainText("6 bàn thắng đã ghi nhận")
    await expect(goalSection.locator('[aria-label="Chuỗi diễn biến bàn thắng"]').first()).toBeVisible()
    await expect(goalSection).toContainText("Cầu thủ tham gia tình huống:")

    // 3. AI Chat (POST /api/ai answering "Tại sao ... đang bị ép sân?")
    const chatSection = page.locator('section[aria-label="AI Chat hỏi đáp trận đấu"]')
    await expect(chatSection).toBeVisible()
    const quickChips = chatSection.getByRole("group", { name: "Câu hỏi gợi ý nhanh" }).locator("button")
    expect(await quickChips.count()).toBeGreaterThanOrEqual(3)

    const chatInput = chatSection.getByLabel("Câu hỏi cho AI phân tích bóng đá")
    await chatInput.fill("Tại sao Bournemouth đang bị ép sân?")
    const aiResponsePromise = page.waitForResponse(
      (r) => r.url().includes("/api/ai") && r.request().method() === "POST",
    )
    await chatSection.getByRole("button", { name: "Gửi" }).click()
    const aiResponse = await aiResponsePromise
    expect(aiResponse.status()).toBe(200)
    const aiJson = await aiResponse.json()
    expect(typeof aiJson.answer).toBe("string")
    expect(aiJson.answer.length).toBeGreaterThan(30)
    await expect(chatSection.getByRole("log")).toContainText("Tại sao Bournemouth đang bị ép sân?")
    await expect(chatSection.getByRole("log").locator("strong", { hasText: "TOUCHLINE AI" })).toHaveCount(2)

    // 4. AI Voice Commentary (Vietnamese Web Speech controls + transcript)
    const voiceSection = page.locator('section[aria-label="AI Voice Commentary"]')
    await expect(voiceSection).toBeVisible()
    const modeGroup = voiceSection.getByRole("group", { name: "Chế độ bình luận" })
    const modeHot = modeGroup.getByRole("button", { name: "Tường thuật diễn biến nóng", exact: true })
    const modeOverview = modeGroup.getByRole("button", { name: "Bình luận tổng quan", exact: true })
    await modeHot.click()
    await expect(modeHot).toHaveAttribute("aria-pressed", "true")
    await voiceSection.getByRole("button", { name: "1.15x", exact: true }).click()
    await expect(voiceSection.getByRole("button", { name: "1.15x", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await voiceSection.getByRole("button", { name: "Phát", exact: true }).click()
    await expect(voiceSection.getByRole("button", { name: "Tạm dừng", exact: true })).toBeVisible()
    await page.waitForTimeout(450)
    await voiceSection.getByRole("button", { name: "Tạm dừng", exact: true }).click()
    await expect(voiceSection.getByRole("button", { name: "Tiếp tục", exact: true })).toBeVisible()

    // Frame AI Phân tích tab bar right below the 74px sticky header so active tab + tactical report + Win Probability show cleanly
    await page
      .getByRole("button", { name: "AI Phân tích", exact: true })
      .evaluate((el) => {
        const bar = el.parentElement ?? el
        const y = bar.getBoundingClientRect().top + window.scrollY - 84
        window.scrollTo({ top: Math.max(0, y), behavior: "instant" })
      })
    await saveOverviewScreenshot(page, "02-ai-football-analyst.png")

    // Clean stop on voice commentary
    await voiceSection.getByRole("button", { name: "Dừng", exact: true }).click()
    await modeOverview.click()

    expect(errors).toEqual([])
  })

  test("Epic 2 v2: High-Accuracy Live Forecasting (Standings prior, +ΔxT, Top 5 Scorelines, Next Goal/15m, Confidence & v2 AI Chat)", async ({
    page,
    request,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))

    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" })
    await page.setViewportSize({ width: 1440, height: 900 })

    // 1. Cup match (eng.league_cup) must NOT trigger any failing /api/standings request, and shows xG & xT Fair Scorelines on FT
    const cupStandingsCalls: string[] = []
    const onCupReq = (req: import("@playwright/test").Request) => {
      if (req.url().includes("/api/standings")) cupStandingsCalls.push(req.url())
    }
    page.on("request", onCupReq)
    await page.goto("/match/401932187")
    const cupProb = page.locator('section[aria-label="Xác suất thắng"]')
    await expect(cupProb).toBeVisible()
    await expect(cupProb).toContainText("Dự báo v2")
    await expect(cupProb).toContainText("Tỉ số kỳ vọng công bằng (xG & xT Fair Scorelines)")
    await expect(cupProb).toContainText("Độ tin cậy mô hình")
    expect(cupStandingsCalls).toEqual([])
    page.off("request", onCupReq)

    // 2. Premier League match (eng.1) replayed live at 68′ loads BXH standings & renders full v2 Live Forecast dashboard
    const matchPath = "/api/match?id=401879206"
    const fullDetail = await (await request.get(matchPath)).json()
    await page.route("**" + matchPath, async (route) => {
      const liveTracker = (fullDetail.tracker ?? []).filter((e: { time?: string }) => {
        const m = parseInt(String(e.time ?? "0"), 10)
        return Number.isNaN(m) || m <= 68
      })
      const liveIncidents = (fullDetail.incidents ?? []).filter((e: { time?: string }) => {
        const m = parseInt(String(e.time ?? "0"), 10)
        return Number.isNaN(m) || m <= 68
      })
      const liveShots = (fullDetail.shots ?? []).filter((s: { minute: number }) => s.minute <= 68)
      const livePasses = (fullDetail.passEvents ?? []).filter((p: { minute: number }) => p.minute <= 68)
      const hGoals = liveShots.filter((s: { side: string; goal: boolean }) => s.side === "home" && s.goal).length
      const aGoals = liveShots.filter((s: { side: string; goal: boolean }) => s.side === "away" && s.goal).length
      await route.fulfill({
        json: {
          ...fullDetail,
          match: {
            ...fullDetail.match,
            status: "live",
            clock: "68′",
            h: hGoals,
            a: aGoals,
          },
          tracker: liveTracker,
          incidents: liveIncidents,
          shots: liveShots,
          passEvents: livePasses,
          momentum: (fullDetail.momentum ?? []).slice(0, 68),
          momentumTimes: fullDetail.momentumTimes ? fullDetail.momentumTimes.slice(0, 68) : undefined,
        },
      })
    })

    const standingsResPromise = page.waitForResponse(
      (r) => r.url().includes("/api/standings?id=eng.1") && r.status() === 200,
    )
    await page.goto("/match/401879206")
    await standingsResPromise

    await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
    await expect(page.getByText("TOUCHLINE AI v2")).toBeVisible()

    // Focus the Xác suất thắng section inside AI Phân tích to verify and capture the complete v2 Live Forecast UI
    const aiSectionNav = page.getByRole("group", { name: "Chọn chuyên mục AI" })
    await aiSectionNav.getByRole("button", { name: "Xác suất thắng", exact: true }).click()

    const probSection = page.locator('section[aria-label="Xác suất thắng"]')
    await expect(probSection).toBeVisible()
    await expect(probSection).toContainText("Dự báo v2 · Tin cậy")
    await expect(probSection).toContainText("Top 5 Tỉ số chung cuộc dự báo")
    await expect(probSection).toContainText("Dixon-Coles Matrix")
    await expect(probSection).toContainText("Bàn tiếp theo & 15′ tới")
    await expect(probSection).toContainText("Có bàn 15′ tới:")
    await expect(probSection).toContainText("Độ tin cậy mô hình")

    const signalsGroup = probSection.locator('[aria-label="Tín hiệu dữ liệu mô hình"]')
    await expect(signalsGroup).toContainText("✓ BXH mùa giải")
    await expect(signalsGroup).toContainText("✓ xG từng cú sút")
    await expect(signalsGroup).toContainText("✓ Chuỗi chuyền +xT")
    await expect(signalsGroup).toContainText("✓ Attack Momentum")

    await expect(probSection.locator('[aria-label="Biến số chiến thuật và bảng xếp hạng"]')).toContainText(
      "BXH Premier League",
    )
    await expect(probSection).toContainText("Engine v2")

    // Capture fresh 1440x900 dark-theme full-window screenshot of the upgraded v2 Win Probability & AI Forecast UI
    await probSection.evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 82
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" })
    })
    await saveOverviewScreenshot(page, "04-ai-forecast-v2.png")

    // Verify v2 quantitative AI Chat intents (scoreline forecast, 15-min goal odds & BXH confidence) via POST /api/ai
    await aiSectionNav.getByRole("button", { name: "AI Chat", exact: true }).click()
    const chatSection = page.locator('section[aria-label="AI Chat hỏi đáp trận đấu"]')
    await expect(chatSection).toContainText("Mô hình v2")

    const chatInput = chatSection.getByLabel("Câu hỏi cho AI phân tích bóng đá")
    await chatInput.fill("Dự đoán tỉ số chung cuộc trận này là bao nhiêu?")
    const scoreApiPromise = page.waitForResponse(
      (r) => r.url().includes("/api/ai") && r.request().method() === "POST",
    )
    await chatSection.getByRole("button", { name: "Gửi" }).click()
    const scoreRes = await scoreApiPromise
    expect(scoreRes.status()).toBe(200)
    const scoreJson = await scoreRes.json()
    expect(scoreJson.intent).toBe("scoreline")
    expect(scoreJson.answer).toContain("Top 5 Tỉ số chung cuộc dự báo")

    await chatInput.fill("Độ tin cậy mô hình và vị trí BXH của hai đội?")
    const confApiPromise = page.waitForResponse(
      (r) => r.url().includes("/api/ai") && r.request().method() === "POST",
    )
    await chatSection.getByRole("button", { name: "Gửi" }).click()
    const confRes = await confApiPromise
    expect(confRes.status()).toBe(200)
    const confJson = await confRes.json()
    expect(confJson.intent).toBe("confidence")
    expect(confJson.answer).toContain("BXH Premier League")

    await page.unroute("**" + matchPath)
    expect(errors).toEqual([])
  })

  test("Epic 3: Thống kê chuyên sâu (Passing Network, xT 12x8, Radar, Live Ratings, Dominance 6x4, Shot Comparison) & responsive check", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))

    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/match/401879206")

    // Confirm Summary momentum chart rect count is untouched by WinProbabilityCard
    await expect(page.locator(".chart svg rect")).toHaveCount(99)

    // Open Thống kê sâu tab
    await page.getByRole("button", { name: "Thống kê sâu", exact: true }).click()

    const filterGroup = page.getByRole("group", { name: "Chuyên mục thống kê chuyên sâu" })
    await expect(filterGroup).toBeVisible()
    for (const pill of [
      "Tất cả",
      "Mạng chuyền & xT",
      "So sánh cầu thủ",
      "Điểm theo thời gian",
      "Kiểm soát & Dứt điểm",
    ]) {
      await expect(filterGroup.getByRole("button", { name: pill, exact: true })).toBeVisible()
    }

    // 1. Passing Network
    const passPanel = page.locator('section[aria-label="Sơ đồ mạng lưới chuyền bóng"]')
    await expect(passPanel).toBeVisible()
    await expect(passPanel.locator('svg[role="img"]')).toHaveCount(2)
    const firstPlayerNode = passPanel.locator('svg [role="button"]').first()
    await expect(firstPlayerNode).toBeVisible()
    await firstPlayerNode.click()
    await expect(passPanel).toContainText("chuyền")
    await passPanel.getByRole("button", { name: "≥ 4", exact: true }).click()
    await expect(passPanel.getByRole("button", { name: "≥ 4", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await passPanel.getByRole("button", { name: "Tự động", exact: true }).click()

    // 2. Expected Threat (xT 12x8)
    const xtPanel = page.locator('section[aria-label="Độ nguy hiểm kỳ vọng xT"]')
    await expect(xtPanel).toBeVisible()
    await expect(xtPanel).toContainText("Top cầu thủ tạo xT")
    await expect(xtPanel).toContainText("Đường chuyền nguy hiểm nhất (+xT)")
    await expect(xtPanel.locator('svg[role="img"]')).toBeVisible()
    await xtPanel.getByRole("button", { name: "Nhiệt vùng nhận +xT", exact: true }).click()
    await xtPanel.getByRole("button", { name: "Mặt chuẩn 12×8", exact: true }).click()

    // 3. Player Comparison (6-axis SVG Radar)
    const radarPanel = page.locator('section[aria-label="So sánh cầu thủ bằng biểu đồ radar"]')
    await expect(radarPanel).toBeVisible()
    for (const axis of [
      "Dứt điểm & xG",
      "Sáng tạo & xT",
      "Chuyền bóng",
      "Tiến triển & Chạm bóng",
      "Phòng ngự",
      "Điểm ảnh hưởng",
    ]) {
      await expect(radarPanel).toContainText(axis)
    }
    const pickerB = radarPanel.getByLabel("Chọn cầu thủ thứ hai")
    await expect(pickerB).toBeVisible()
    await pickerB.selectOption({ index: 2 })
    await expect(radarPanel.locator('svg[role="img"] polygon')).toHaveCount(6)

    // 4. Live Player Ratings
    const ratingsPanel = page.locator('section[aria-label="Biến động điểm cầu thủ theo thời gian"]')
    await expect(ratingsPanel).toBeVisible()
    await expect(ratingsPanel.locator("svg polyline").first()).toBeVisible()
    const minuteSlider = ratingsPanel.getByLabel("Xem điểm cầu thủ tại phút")
    await minuteSlider.fill("45")
    await expect(ratingsPanel).toContainText("Phút 45′")

    // 5. Team Dominance Map (24 zones 6x4 + 3 thirds)
    const domPanel = page.locator('section[aria-label="Bản đồ khu vực kiểm soát của hai đội"]')
    await expect(domPanel).toBeVisible()
    await expect(domPanel).toContainText("24 vùng (6×4)")
    await expect(domPanel).toContainText("1/3 Sân nhà")
    await expect(domPanel).toContainText("Trung tuyến")
    await expect(domPanel).toContainText("1/3 Cuối sân")

    // 6. Shot Comparison
    const shotCompPanel = page.locator('section[aria-label="So sánh chất lượng và vị trí dứt điểm"]')
    await expect(shotCompPanel).toBeVisible()
    for (const zone of ["Khu 5m50", "Trong vòng cấm", "Ngoài vòng cấm"]) {
      await expect(shotCompPanel).toContainText(zone)
    }
    for (const metric of [
      "Tổng sút",
      "Trúng đích",
      "Tổng xG",
      "xG/cú sút",
      "Cơ hội lớn xG ≥ 0.30",
      "Tỉ lệ ghi bàn",
    ]) {
      await expect(shotCompPanel).toContainText(metric)
    }

    // Frame Deep Stats tab overview cleanly at 1440x900 right below the 74px sticky header
    await firstPlayerNode.click() // unlock node so full dual network links glow cleanly
    await page
      .getByRole("button", { name: "Thống kê sâu", exact: true })
      .evaluate((el) => {
        const bar = el.parentElement ?? el
        const y = bar.getBoundingClientRect().top + window.scrollY - 84
        window.scrollTo({ top: Math.max(0, y), behavior: "instant" })
      })
    await saveOverviewScreenshot(page, "03-deep-football-stats.png")

    // Responsive 390px layout check on 10-tab bar & new hubs
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(250)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
    await page.getByRole("button", { name: "AI Phân tích", exact: true }).click()
    await page.waitForTimeout(250)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)

    expect(errors).toEqual([])
  })
})
