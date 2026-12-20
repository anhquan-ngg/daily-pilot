import type { MetadataRoute } from "next";
import { browserColors } from "@/config/colors";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DailyPilot",
    short_name: "DailyPilot",
    description: "Take control of every day.",
    start_url: "/vi",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: browserColors.lightBackground,
    theme_color: browserColors.theme,
    lang: "vi",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
