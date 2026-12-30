import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Caderno de refeições", short_name: "Refeições", start_url: "/", display: "standalone", lang: "pt-BR",
    background_color: "#fbf5ea", theme_color: "#fbf5ea",
    icons: [{ src: "/icone-192.png", sizes: "192x192", type: "image/png" }, { src: "/icone-512.png", sizes: "512x512", type: "image/png" }],
  };
}
