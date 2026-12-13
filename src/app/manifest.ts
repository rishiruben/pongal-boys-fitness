import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pongal Boys Fitness",
    short_name: "Pongal Fit",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f4f1",
    theme_color: "#166b4c",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
