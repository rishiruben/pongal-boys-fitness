import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pongal Boys Fitness",
    short_name: "Pongal Fit",
    start_url: "/",
    display: "standalone",
    // No theme_color on purpose: Chrome on Android paints an installed app's bottom system bar with it,
    // in light and dark alike, which left a white bar under the dark theme. Without it the bar follows the phone.
    background_color: "#111113",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
