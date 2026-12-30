import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const rubik = localFont({ src: "./rubik.woff2", weight: "300 900", variable: "--fonte", display: "swap" });
export const metadata: Metadata = {
  title: "Refeições",
  description: "Caderno de refeições por voz",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Refeições", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png", icon: "/icone-192.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fbf5ea" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR" className={rubik.variable}><body>{children}</body></html>;
}
