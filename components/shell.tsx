"use client"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState, useRef, type ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MotionConfig, motion } from "framer-motion"
import { Search, Star, Trophy, Radio, Settings2, X, ChevronRight, Bell, Clock3 } from "lucide-react"
import { href, useUI, useData, usePrefs } from "./store"
import { Alerts } from "./feed"
import { Crest, Empty, Skeleton } from "./ui"
import type { Favorite } from "@/lib/models"
import leagues from "@/lib/leagues.json"

function Modal({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div>{children}</div>
    </dialog>
  )
}
function Palette() {
  const open = useUI((s) => s.open)
  const [text, set] = useState(""),
    [term, debounce] = useState(""),
    [highlight, focus] = useState(0)
  const router = useRouter()
  const q = useData<Favorite[]>("search?q=" + encodeURIComponent(term), undefined, term.length >= 2)
  useEffect(() => {
    const timer = setTimeout(() => debounce(text.trim()), 180)
    return () => clearTimeout(timer)
  }, [text])
  const results: Favorite[] =
    text.trim().length < 2
      ? leagues.slice(0, 7).map((l) => ({ ...l, kind: "league", note: l.country }))
      : text.trim() !== term
        ? []
        : (q.data ?? [])
  const go = (item: Favorite) => {
    open(false)
    router.push(href(item.kind, item))
  }
  useEffect(() => {
    document.getElementById("option-" + highlight)?.scrollIntoView({ block: "nearest" })
  }, [highlight])
  return (
    <Modal onClose={() => open(false)} label="Football search">
      <div className="search-entry">
        <Search size={20} />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="results"
          aria-autocomplete="list"
          aria-activedescendant={results.length ? "option-" + highlight : undefined}
          aria-label="Search"
          maxLength={80}
          placeholder="Search teams, players, leagues"
          value={text}
          onChange={(e) => {
            set(e.target.value)
            focus(0)
          }}
          onKeyDown={(e) => {
            if (["ArrowDown", "ArrowUp"].includes(e.key) && results.length) {
              e.preventDefault()
              focus((highlight + results.length + (e.key === "ArrowDown" ? 1 : -1)) % results.length)
            }
            if (e.key === "Enter" && results[highlight]) go(results[highlight])
          }}
        />
        <button className="icon" aria-label="Close search" onClick={() => open(false)}>
          <X size={19} />
        </button>
      </div>
      <div className="results" role="listbox" id="results" aria-label="Search results">
        {results.map((r, i) => (
          <button
            role="option"
            id={"option-" + i}
            key={r.kind + r.id}
            aria-selected={highlight === i}
            onMouseMove={() => focus(i)}
            onClick={() => go(r)}
            tabIndex={-1}
          >
            <Crest item={r} kind={r.kind} />
            <span>
              {r.name}
              <small>{r.note}</small>
            </span>
            <small className="ml-auto">{r.kind}</small>
            <ChevronRight size={16} />
          </button>
        ))}
        {!results.length &&
          (term !== text.trim() || q.isPending ? (
            <Skeleton rows={3} />
          ) : (
            <Empty>{q.isError ? "Search is unavailable." : "No matching teams, players or leagues."}</Empty>
          ))}
      </div>
      <footer>
        ↑ ↓ Navigate <span>↵ Open</span> Esc Close
      </footer>
    </Modal>
  )
}
function Preferences({ close }: { close: () => void }) {
  const { twelve, timeFormat, notifications, notify } = usePrefs()
  const [message, set] = useState("")
  async function toggle() {
    if (notifications) {
      notify(false)
      return
    }
    if (!("Notification" in window)) {
      set("This browser does not support notifications.")
      return
    }
    const enabled = (await Notification.requestPermission()) === "granted"
    notify(enabled)
    set(enabled ? "" : "Allow notifications in your browser settings to enable goal alerts.")
  }
  return (
    <Modal onClose={close} label="Settings">
      <div className="panel-head">
        <h2>Settings</h2>
        <button className="icon" aria-label="Close settings" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="settings">
        <button onClick={timeFormat}>
          <Clock3 size={18} />
          Kickoff times <b>{twelve ? "12 hour" : "24 hour"}</b>
        </button>
        <button aria-pressed={notifications} onClick={toggle}>
          <Bell size={18} />
          Favorite team goals <b>{notifications ? "On" : "Off"}</b>
        </button>
        <p>{message || "Goal alerts work while Touchline is open. Times follow your device’s time zone."}</p>
      </div>
    </Modal>
  )
}
function Header() {
  const path = usePathname()
  const { search, open } = useUI()
  const [settings, set] = useState(false)
  useEffect(() => {
    void usePrefs.persist.rehydrate()
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined)
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        set(false)
        open(!useUI.getState().search)
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [open])
  return (
    <header>
      <div className="wrap header-inner">
        <Link className="brand" href="/" aria-label="Touchline home">
          <svg width="39" height="34" viewBox="0 0 56 44" fill="currentColor" aria-hidden>
            <path d="M0 16 8 3H55L47 16H33L18 41H3L18 16ZM26 41 38 21H51L39 41Z" />
          </svg>
          Touchline
        </Link>
        <nav>
          {(
            [
              ["/", "Scores", Radio],
              ["/leagues", "Leagues", Trophy],
              ["/favorites", "Favorites", Star],
            ] as const
          ).map(([url, label, Icon]) => {
            const active =
              url === "/" ? path === "/" || path.startsWith("/match") : path.startsWith(url.slice(0, 7))
            return (
              <Link href={url} key={url} aria-current={active ? "page" : undefined}>
                <Icon size={18} />
                {label}
                {active && <motion.i layoutId="nav" transition={{ duration: 0.25 }} />}
              </Link>
            )
          })}
        </nav>
        <button className="search-btn" aria-label="Open search" onClick={() => open(true)}>
          <Search size={17} />
          <span>Search teams, players...</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button className="icon settings-btn" aria-label="Settings" onClick={() => set(true)}>
          <Settings2 size={20} />
        </button>
      </div>
      {search && <Palette />}
      {settings && <Preferences close={() => set(false)} />}
    </header>
  )
}
export function Shell({ children }: { children: ReactNode }) {
  const [query] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, retryDelay: 900, refetchOnWindowFocus: true } },
      }),
  )
  return (
    <QueryClientProvider client={query}>
      <MotionConfig reducedMotion="user">
        <a href="#content" className="skip">
          Skip to content
        </a>
        <Header />
        <Alerts />
        <main className="wrap" id="content">
          {children}
        </main>
      </MotionConfig>
    </QueryClientProvider>
  )
}
