import type { Metadata, Viewport } from "next";
import { FourSeasons } from "@/components/rally-v2/four-seasons";

export const metadata: Metadata = {
  title: "Pocket Rally V2 | Mark Whitley",
  description:
    "Race through spring woodland, desert heat, autumn passes and alpine snow.",
  openGraph: {title:"Pocket Rally V2", images:["/rally-v2/cover.webp"]},
  manifest: "/rally-v2/manifest.webmanifest",
  icons: { apple: "/rally-v2/icon-180.png", icon: "/rally-v2/icon-192.png" },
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
