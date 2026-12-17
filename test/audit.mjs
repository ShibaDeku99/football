import { chromium } from "@playwright/test"
import lighthouse from "lighthouse"
import { mkdir, writeFile } from "node:fs/promises"

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL,
  headless: true,
  args: ["--remote-debugging-port=9377"],
})
try {
  const { lhr } = await lighthouse(process.env.TEST_URL || "http://127.0.0.1:3000/", {
    port: 9377,
    onlyCategories: ["performance", "accessibility", "seo"],
    logLevel: "error",
  })
  await mkdir("test-results", { recursive: true })
  await writeFile("test-results/lighthouse.json", JSON.stringify(lhr))
  console.table(
    Object.fromEntries(
      Object.entries(lhr.categories).map(([name, category]) => [name, Math.round(category.score * 100)]),
    ),
  )
  for (const id of ["largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift"])
    console.log(id, lhr.audits[id].displayValue)
} finally {
  await browser.close()
}
