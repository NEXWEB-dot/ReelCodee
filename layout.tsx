import type { Metadata, Viewport } from "next";
import "./globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Reelcode", template: "%s · Reelcode" },
  description: "Turn viral ideas into your content. One line in, a directed story short out, rendered live in your browser.",
  openGraph: { title: "Reelcode", description: "One line in, a directed story short out. Flat ink stickmen in painted 3D worlds, rendered live in your browser.", images: [{ url: "/og.jpg", width: 1200, height: 630 }], type: "website" },
  twitter: { card: "summary_large_image", title: "Reelcode", description: "Turn viral ideas into your content.", images: ["/og.jpg"] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#000000" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Poppins:wght@800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
