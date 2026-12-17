import { notFound } from "next/navigation"
import { Competition } from "@/components/competition"
import leagues from "@/lib/leagues.json"
type Props = { params: Promise<{ id: string }> }
async function findLeague({ params }: Props) {
  const { id } = await params
  return leagues.find((l) => l.id === id) ?? notFound()
}
export async function generateMetadata(props: Props) {
  return { title: (await findLeague(props)).name + " standings and fixtures" }
}
export default async function Page(props: Props) {
  return <Competition league={await findLeague(props)} />
}
