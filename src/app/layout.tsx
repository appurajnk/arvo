import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { getSettings } from "@/lib/settings";
import { Providers } from "./providers";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const b = await getSettings("branding");
  return { title: { default: b.appName || "Arvo", template: `%s · ${b.appName || "Arvo"}` }, description: "Unified CRM and project management for agencies." };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f6f3ec" };

const themeScript = `try{var t=localStorage.getItem("arvo-theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark"}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const b = await getSettings("branding");
  const accent = /^#[0-9a-fA-F]{6}$/.test(b.accent) ? b.accent : "#5B6CFF";
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} style={{ ["--accent" as string]: accent }} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[90] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
