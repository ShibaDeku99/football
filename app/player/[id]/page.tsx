import { notFound } from "next/navigation"
import { ProfilePage } from "@/components/profiles"
export const metadata = { title: "Football player profile" }
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ name?: string }>
}) {
  const { id } = await params
  if (!/^[sf]?\d{1,10}$/.test(id)) notFound()
  const name = (await searchParams).name
  return (
    <ProfilePage
      kind="player"
      path={"player?id=" + id + (typeof name === "string" ? "&name=" + encodeURIComponent(name) : "")}
    />
  )
}
