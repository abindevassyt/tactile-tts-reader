import type { Metadata, Viewport } from "next";
import { Inter, Lexend, Merriweather } from "next/font/google";
import "./globals.css";

const lexend = Lexend({
  subsets: ["latin"],
  variable: "--font-lexend",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-merriweather",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tactile Reader — Multipurpose Text-to-Speech Studio",
  description:
    "Convert PDFs, DOCX, EPUB, and web articles into context-aware neural audio with 60fps karaoke highlighting and WCAG AAA accessibility.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TactileTTS",
  },
};

export const viewport: Viewport = {
  themeColor: "#D97706",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="warm-paper"
      className={`${lexend.variable} ${inter.variable} ${merriweather.variable}`}
    >
      <body className="min-h-screen font-lexend antialiased selection:bg-amber-500/30">
        {children}
      </body>
    </html>
  );
}
