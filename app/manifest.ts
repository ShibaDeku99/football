import type { MetadataRoute } from "next"
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Touchline · Football scores",
    short_name: "Touchline",
    description: "Live football scores, fixtures and match statistics.",
    start_url: "/",
    display: "standalone",
    theme_color: "#0b0d10",
    background_color: "#0b0d10",
    icons: [192, 512].map((size) => ({
      src: "/icon-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  }
}
