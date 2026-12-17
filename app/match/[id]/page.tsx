import { notFound } from "next/navigation"
import { MatchPage } from "@/components/match"
export const metadata = { title: "Match centre · Live score and statistics" }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[sf]?\d{1,10}$/.test(id)) notFound()
  return <MatchPage id={id} />
}
