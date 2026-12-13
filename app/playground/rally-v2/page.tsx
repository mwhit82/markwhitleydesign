import type { Metadata, Viewport } from "next";
import { FourSeasons } from "@/components/rally-v2/four-seasons";

export const metadata: Metadata = {
  title: "Pocket Rally 2 · Four Seasons",
  description:
    "Race through spring woodland, desert heat, autumn passes and alpine snow.",
  robots: { index: false, follow: false },
  manifest: "/rally-v2/manifest.webmanifest",
  icons: { apple: "/rally/icon-180.png", icon: "/rally/icon-192.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#090909",
};
export default function Page() {
  return <FourSeasons />;
}
