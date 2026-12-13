import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pongal Boys Fitness",
    short_name: "Pongal Fit",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f5f6",
    theme_color: "#f5f5f6",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
