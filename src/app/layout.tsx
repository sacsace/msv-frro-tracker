import type { Metadata } from "next";
import "./globals.css";

export const instant = false;

export const metadata: Metadata = {
  title: "MSV FRRO Tracker System",
  description: "MSV client service for checking FRRO case progress.",
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full">
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
