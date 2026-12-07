import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DailyPilot",
    short_name: "DailyPilot",
    description: "Take control of every day.",
    start_url: "/vi",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f5f8",
    theme_color: "#0066cc",
    lang: "vi",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
