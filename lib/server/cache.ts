import { z } from "zod"

type Entry = { expires: number; bytes: number; value: unknown }
const entries = new Map<string, Entry>()
const pending = new Map<string, Promise<unknown>>()
let used = 0
function remove(key: string) {
  const item = entries.get(key)
  if (item) {
    used -= item.bytes
    entries.delete(key)
  }
}
// Keys identify one parsed response type. In-flight requests are shared between viewers.
export async function cache<T>(
  key: string,
  seconds: number | ((data: T) => number),
  fn: () => Promise<T>,
): Promise<T> {
  const hit = entries.get(key)
  if (hit && hit.expires > Date.now()) return hit.value as T
  remove(key)
  const flight = pending.get(key)
  if (flight) return flight as Promise<T>
  const work = fn()
    .then((value) => {
      const ttl = typeof seconds === "number" ? seconds : seconds(value)
      const bytes = Buffer.isBuffer(value) ? value.byteLength : Buffer.byteLength(JSON.stringify(value) ?? "")
      if (ttl > 0 && bytes < 10000000) {
        while (used + bytes > 64000000 || entries.size >= 500) remove(entries.keys().next().value!)
        entries.set(key, { expires: Date.now() + ttl * 1000, bytes, value })
        used += bytes
      }
      return value
    })
    .finally(() => pending.delete(key))
  pending.set(key, work)
  return work
}
const cooldown = new Map<string, number>()
export async function request(url: string, timeout = 6000) {
  const host = new URL(url).hostname
  if ((cooldown.get(host) ?? 0) > Date.now()) throw Error("Provider unavailable")
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
    headers: host === "understat.com" ? { "X-Requested-With": "XMLHttpRequest" } : {},
  })
  if ([403, 429].includes(response.status))
    cooldown.set(host, Date.now() + Math.min(600, Number(response.headers.get("Retry-After")) || 90) * 1000)
  if (!response.ok) throw Error(host + " " + response.status)
  return response
}
export async function json<S extends z.ZodType>(
  url: string,
  schema: S,
  timeout?: number,
): Promise<z.output<S>> {
  const response = await request(url, timeout)
  return schema.parse(await response.json())
}
export async function optional<T>(promise: Promise<T>) {
  try {
    return await promise
  } catch {
    return undefined
  }
}
export async function first<T>(...calls: (() => Promise<T>)[]) {
  for (const call of calls) {
    const data = await optional(call())
    if (data !== undefined) return data
  }
  throw Error("No source available")
}
export const espn = "https://site.api.espn.com/apis/site/v2/sports/soccer/"
export const sofa = "https://api.sofascore.com/api/v1/"
export const fot = "https://www.fotmob.com/api/data/"
export const id = z.union([z.string().min(1), z.number()]).transform(String)
export const numeric = z.union([
  z.number(),
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/)
    .transform(Number),
])
export const timestamp = z.string().refine((v) => Number.isFinite(Date.parse(v)))
