import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";

import { RegionTabs } from "@/components/RegionTabs";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Real Estate News: Tamil Nadu · India · World",
    template: "%s · Real Estate News",
  },
  description:
    "Daily real estate news for Tamil Nadu, India and the world: 5 to 10 fresh stories every morning, newest first.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <header className="sticky top-0 z-30 border-b border-white/5 bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <Link href="/tamilnadu" className="flex items-center gap-2.5" aria-label="Real Estate News home">
              <span className="grid size-9 place-items-center rounded-lg bg-violet-600 text-white shadow-lg shadow-violet-600/20">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5" aria-hidden="true">
                  <path d="M3 10.5 12 3l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M5 9.5V21h14V9.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M10 21v-6h4v6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="leading-tight">
                <span className="block text-base font-semibold text-white">Real Estate News</span>
                <span className="block text-xs text-zinc-500">Daily updates · newest first</span>
              </span>
            </Link>
            <RegionTabs />
          </div>
        </header>

        <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>

        <footer className="border-t border-white/5 py-6 text-center text-xs text-zinc-600">
          Stories link to their original publishers. Updated every morning (IST).
        </footer>
      </body>
    </html>
  );
}
