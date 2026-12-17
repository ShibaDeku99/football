import type { Metadata, Viewport } from "next"
import "@fontsource-variable/inter/index.css"
import "@fontsource-variable/manrope/index.css"
import "@fontsource/barlow-condensed/latin-600.css"
import "./globals.css"
import "./detail.css"
import "./tracker.css"
import { Shell } from "@/components/shell"

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Touchline · Live football scores", template: "%s · Touchline" },
  description:
    "Follow live football scores with match timelines, lineups, shot maps, standings and player statistics.",
  openGraph: {
    type: "website",
    title: "Touchline · Live football scores",
    description: "Fixtures, live scores and match analysis.",
    images: ["/stadium.webp"],
  },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#0b0d10", width: "device-width", initialScale: 1 }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  )
}
