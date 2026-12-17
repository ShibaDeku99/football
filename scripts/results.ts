import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { predictionLeagues, resultsYear } from "../lib/server/forecast-history"

async function download() {
  mkdirSync(".scratch/results", { recursive: true })
  const jobs = predictionLeagues.flatMap((code) =>
    Array.from({ length: 10 }, (_, i) => ({ code, year: 2017 + i })),
  )
  async function worker() {
    while (jobs.length) {
      const job = jobs.shift()
      if (!job) break
      const { code, year } = job
      const path = ".scratch/results/" + code + "-" + year + ".json"
      if (existsSync(path)) continue
      try {
        const rows = await resultsYear(code, year)
        if (!rows.length) throw Error("No results")
        writeFileSync(path, JSON.stringify(rows))
        console.log(code, year, rows.length, rows.filter((m) => m.events).length)
      } catch (error) {
        console.error(code, year, String(error).slice(0, 180))
        process.exitCode = 1
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
}

void download()
