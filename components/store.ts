"use client"
import { create } from "zustand"
import { persist } from "zustand/middleware"
import { useQuery } from "@tanstack/react-query"
import type { Favorite, Kind, Entity } from "@/lib/models"

interface Preferences {
  favorites: Favorite[]
  toggle: (item: Favorite) => void
  notifications: boolean
  notify: (enabled: boolean) => void
  twelve: boolean
  timeFormat: () => void
}
export const usePrefs = create<Preferences>()(
  persist(
    (set) => ({
      favorites: [],
      notifications: false,
      twelve: false,
      toggle: (item) =>
        set((s) => ({
          favorites: s.favorites.some((i) => i.kind === item.kind && i.id === item.id)
            ? s.favorites.filter((i) => i.kind !== item.kind || i.id !== item.id)
            : [
                ...s.favorites,
                {
                  kind: item.kind,
                  name: item.name,
                  logo: item.logo,
                  id: item.id,
                  note: item.note,
                  teamId: item.teamId,
                },
              ],
        })),
      notify: (notifications) => set({ notifications }),
      timeFormat: () => set((s) => ({ twelve: !s.twelve })),
    }),
    { name: "touchline-v1", skipHydration: true },
  ),
)
export const useUI = create<{ search: boolean; open: (search: boolean) => void }>()((set) => ({
  search: false,
  open: (search) => set({ search }),
}))
export function href(kind: Kind, item: Entity) {
  const label = /^[sf]\d+$/.test(item.id) && kind !== "match" ? "?name=" + encodeURIComponent(item.name) : ""
  return "/" + kind + "/" + encodeURIComponent(item.id) + label
}
export async function getData<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch("/api/" + path, { signal })
  if (!res.ok) throw new Error("Coverage unavailable")
  return res.json() as Promise<T>
}
export function useData<T>(
  path: string,
  refresh?: number | ((value: T | undefined) => number | false),
  enabled = true,
) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: ({ signal }) => getData<T>(path, signal),
    enabled,
    networkMode: "always",
    refetchInterval: typeof refresh === "function" ? (q) => refresh(q.state.data) : refresh,
    staleTime: refresh ? 10000 : 120000,
  })
}
