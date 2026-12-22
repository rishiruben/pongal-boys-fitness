import type { MetadataRoute } from "next";
import { PAGE_BG } from "@/lib/appearance";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Show Up",
    short_name: "Show Up",
    start_url: "/",
    display: "standalone",
    // Chrome on Android (155+) paints the strip behind an installed app's system navigation bar with
    // background_color, fixed at install, whatever the page or phone theme (crbug.com/575053132). Dark
    // looks like an ordinary navigation bar under the light page; white would glare under the dark one.
    // No theme_color: the page's meta theme-color already follows Light/Dark for the status bar.
    background_color: PAGE_BG.dark,
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
