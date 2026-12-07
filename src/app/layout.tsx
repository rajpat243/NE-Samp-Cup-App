import type { Metadata, Viewport } from "next";
import { Archivo, Outfit } from "next/font/google";
import { BasketballIntro } from "@/components/BasketballIntro";
import { PRE_PAINT_SCRIPT, ThemeSync } from "@/components/theme";
import "./globals.css";

const body = Outfit({
  variable: "--font-body",
  subsets: ["latin"],
});

// Heavy italic display face for the SAMP CUP wordmark and page titles
const display = Archivo({
  variable: "--font-display",
  subsets: ["latin"],
  style: "italic",
  weight: "900",
});

export const metadata: Metadata = {
  title: "NE Samp Cup",
  description: "NE Samp Cup regional basketball tournament",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f24" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${body.variable} ${display.variable} h-full antialiased`}
    >
      <head>
        {/* Applies the saved theme and intro state before first paint */}
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <BasketballIntro />
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
