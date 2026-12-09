import type { Metadata } from "next";
import packs from "@/public/packs/index.json";
import PreviewClient from "./PreviewClient";

export const metadata: Metadata = {
  title: "Preview · Depth Wallpapers",
  description: "Live 3D depth parallax preview of the wallpaper packs.",
};

export default function PreviewPage() {
  return <PreviewClient packs={packs} />;
}
