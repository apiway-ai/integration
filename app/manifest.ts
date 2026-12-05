import type { MetadataRoute } from "next";

import { appConfig } from "@/app.config";

/** "Add to home screen" on a phone: the app opens full-screen with its own icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: appConfig.name,
    short_name: appConfig.name.slice(0, 12),
    start_url: appConfig.home || "/",
    display: "standalone",
    background_color: "#f3f3f3",
    theme_color: "#f3f3f3",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
