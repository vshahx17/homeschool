import type { Metadata, Viewport } from "next";
import { Fredoka, Inter } from "next/font/google";
import "./globals.css";
import { AppStateProvider } from "@/lib/app-state";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";

const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Luminary Quest",
  description: "A parent-guided, stress-free enrichment curriculum for curious kids.",
  applicationName: "Luminary Quest",
  appleWebApp: {
    capable: true,
    title: "Luminary",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1026",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${fredoka.variable} ${inter.variable} antialiased`}>
        <AppStateProvider>{children}</AppStateProvider>
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
