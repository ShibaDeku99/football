import { cache, first, request, sofa } from "@/lib/server/cache"
import { mapUrls, portraitId } from "@/lib/server/scores365"
import sharp from "sharp"

function athleteImage(id: string) {
  return "https://imagecache.365scores.com/image/upload/f_png,w_200,h_200,c_limit,q_auto:eco/Athletes/" + id
}

export async function GET(
  requestInfo: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  const { kind, id } = await params
  if (!/^\d{1,10}$/.test(id)) return new Response(null, { status: 400 })
  if (kind === "heat") {
    const member = new URL(requestInfo.url).searchParams.get("member") ?? ""
    if (!/^\d{1,10}$/.test(member)) return new Response(null, { status: 400 })
    try {
      const urls = await mapUrls(id, member)
      if (!urls) return new Response(null, { status: 404 })
      const image = await cache(urls[1], 86400, () =>
        first(
          ...urls.map((url) => async () => {
            const data = await (await request(url, 5000)).arrayBuffer()
            const img = sharp(data, { limitInputPixels: 8000000 })
            const { format, width, height } = await img.metadata()
            if (!["webp", "png"].includes(format) || width < 400 || height < 200) throw Error("Invalid map")
            return format === "webp" ? Buffer.from(data) : img.webp({ quality: 88 }).toBuffer()
          }),
        ),
      )
      return new Response(new Uint8Array(image), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=60, stale-while-revalidate=120",
        },
      })
    } catch {
      return new Response(null, { status: 503 })
    }
  }
  const query = new URL(requestInfo.url).searchParams
  const portrait = ["athlete", "player", "fpl", "sofa-player"].includes(kind)
  const small = query.has("small")
  const size = portrait ? (small ? 96 : 176) : small ? 52 : 144
  function load(url: string) {
    return cache("img:" + size + ":" + url, 86400, async () => {
      const data = await (await request(url, 5000)).arrayBuffer()
      return sharp(data, { limitInputPixels: 16000000 })
        .resize(
          size,
          size,
          portrait ? { fit: "cover", position: "north" } : { fit: "contain", background: "#0000" },
        )
        .webp({ quality: 86 })
        .toBuffer()
    })
  }
  async function byName() {
    const name = query.get("name")?.trim().slice(0, 90)
    const team = query.get("club")?.trim().slice(0, 90) ?? ""
    const short = kind === "fpl" ? query.get("short")?.slice(0, 45) : undefined
    const athlete = name && (await portraitId(name, team, short))
    if (!athlete) throw Error("No matching portrait")
    return load(athleteImage(athlete))
  }
  try {
    let image: Buffer
    if (kind === "player")
      image = await first(byName, () =>
        load("https://a.espncdn.com/i/headshots/soccer/players/full/" + id + ".png"),
      )
    else if (kind === "athlete") image = await load(athleteImage(id))
    else if (kind === "fpl")
      image = await first(
        () =>
          load("https://resources.premierleague.com/premierleague25/photos/players/110x140/" + id + ".png"),
        byName,
      )
    else if (kind === "sofa-player") image = await load(sofa + "player/" + id + "/image")
    else if (kind === "team")
      image = await load("https://a.espncdn.com/i/teamlogos/soccer/500/" + id + ".png")
    else if (kind === "sofa") image = await load(sofa + "team/" + id + "/image")
    else if (kind === "fot")
      image = await load("https://images.fotmob.com/image_resources/logo/teamlogo/" + id + ".png")
    else return new Response(null, { status: 404 })
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    })
  } catch {
    return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } })
  }
}
