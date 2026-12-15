import type { Metadata, Viewport } from "next";
import { currentUser } from "@/lib/session";
import BottomNav from "@/components/BottomNav";
import prisma from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getMode, PAGE_BG } from "@/lib/appearance";
import "@fontsource-variable/manrope";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: "Show Up",
    description: s.tagline || "A fitness competition for friends. Points for showing up every day.",
    appleWebApp: { capable: true, title: "Show Up", statusBarStyle: "default" },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const mode = await getMode();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor:
      mode === "auto"
        ? [
            { media: "(prefers-color-scheme: light)", color: PAGE_BG.light },
            { media: "(prefers-color-scheme: dark)", color: PAGE_BG.dark },
          ]
        : PAGE_BG[mode],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [me, s, mode] = await Promise.all([currentUser(), getSettings(), getMode()]);
  let needsSync = false;
  if (me) {
    const synced = await prisma.syncEvent.count({ where: { userId: me.id, ok: true, source: { not: "manual" } } });
    needsSync = synced === 0 && !me.stravaRefreshToken;
  }
  return (
    <html lang="en" data-theme={s.theme} data-mode={mode === "auto" ? undefined : mode}>
      <body>
        <main className={me ? "app with-nav" : "app"}>{children}</main>
        {me ? <BottomNav needsSync={needsSync} /> : null}
      </body>
    </html>
  );
}
