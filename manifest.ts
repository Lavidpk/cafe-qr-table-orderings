import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "The Bawre House",
    short_name: "Bawre House",
    description: "The Bawre House Restaurant Admin",
    start_url: "/admin/orders",
    display: "standalone",
    background_color: "#f3f4f6",
    theme_color: "#111827",
    orientation: "portrait",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}