import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Суд агентов", description: "ИИ-суд решает семейные споры" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1b120c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
