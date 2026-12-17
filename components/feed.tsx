"use client"
import { useEffect, useState, useRef, useMemo } from "react"
import { changed, dateKey, shift, type Match, type Board } from "@/lib/models"
import { useData, usePrefs } from "./store"
export function useToday() {
  const [today, set] = useState("")
  useEffect(() => {
    const update = () => set(dateKey(new Date()))
    update()
    const timer = setInterval(update, 15000)
    return () => clearInterval(timer)
  }, [])
  return today
}
export function useBoard(day: string) {
  const today = useToday()
  const from = Date.parse(day + "T00:00:00")
  const to = day ? Date.parse(shift(day, 1) + "T00:00:00") : 0
  return useData<Board>(
    "scores?from=" + from + "&to=" + to,
    (data) => {
      if (!day || (day !== today && !data?.matches.some((m) => m.status === "live"))) return false
      if (data?.matches.some((m) => m.status === "live")) return 20000
      if (
        data?.matches.some(
          (m) => m.status === "scheduled" && Math.abs(Date.parse(m.date) - Date.now()) < 120000,
        )
      )
        return 30000
      return 90000
    },
    !!day,
  )
}
export function Alerts() {
  const active = usePrefs((s) => s.notifications)
  const favorites = usePrefs((s) => s.favorites)
  const teams = useMemo(
    () => new Set(favorites.filter((i) => i.kind === "team").map((t) => t.id)),
    [favorites],
  )
  const now = useToday()
  const { data } = useBoard(active && teams.size ? now : "")
  const previous = useRef(new Map<string, Match>())
  useEffect(() => {
    if (!active || !data || !("Notification" in window) || Notification.permission !== "granted") return
    for (const m of data.matches) {
      const before = previous.current.get(m.id)
      if (
        changed(before, m) &&
        ((teams.has(m.home.id) && m.h! > (before?.h ?? 0)) ||
          (teams.has(m.away.id) && m.a! > (before?.a ?? 0)))
      ) {
        const title = "Goal · " + m.home.name + " " + m.h + " – " + m.a + " " + m.away.name
        const options = {
          body: m.league.name + " · " + m.clock,
          icon: "/icon-192.png",
          tag: m.id + "-" + m.h + "-" + m.a,
          data: { id: m.id },
        }
        try {
          new Notification(title, options)
        } catch {
          if ("serviceWorker" in navigator)
            void navigator.serviceWorker.getRegistration().then((r) => r?.showNotification(title, options))
        }
      }
      previous.current.set(m.id, m)
    }
  }, [active, data, teams])
  return null
}
