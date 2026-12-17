"use client"
import { Unavailable } from "@/components/ui"
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Unavailable what="This page is" retry={reset} />
}
