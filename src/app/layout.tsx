import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { ToastProvider } from "@/components/ui/toast";
import { getCurrentViewer } from "@/lib/permissions";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-fraunces",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "OpenRecipe — Good food is meant to be shared.",
    template: "%s | OpenRecipe",
  },
  description:
    "A free, community-driven platform to discover, share, cook, and preserve everyday and traditional recipes.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const viewer = await getCurrentViewer();
  const navViewer =
    viewer && viewer.status === "active"
      ? {
          displayName: viewer.displayName,
          username: viewer.username,
          role: viewer.role,
        }
      : null;

  return (
    <html lang="en" className={`${fraunces.variable} ${dmSans.variable}`}>
      <body className="flex min-h-screen flex-col bg-background text-foreground antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[10px] focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white"
        >
          Skip to main content
        </a>
        <ToastProvider>
          <SiteHeader viewer={navViewer} />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <SiteFooter />
          <MobileBottomNav />
        </ToastProvider>
      </body>
    </html>
  );
}
