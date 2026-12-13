import type { Metadata, Viewport } from "next";
import { currentUser } from "@/lib/session";
import BottomNav from "@/components/BottomNav";
import prisma from "@/lib/db";
import { getSettings } from "@/lib/settings";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: s.name,
    description: s.tagline || "Fitness challenge for friends",
    appleWebApp: { capable: true, title: "Pongal Fit", statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f6" },
    { media: "(prefers-color-scheme: dark)", color: "#111113" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [me, s] = await Promise.all([currentUser(), getSettings()]);
  let needsSync = false;
  if (me) {
    const synced = await prisma.syncEvent.count({ where: { userId: me.id, ok: true, source: { not: "manual" } } });
    needsSync = synced === 0 && !me.stravaRefreshToken;
  }
  return (
    <html lang="en" data-theme={s.theme}>
      <body>
        <main className={me ? "app with-nav" : "app"}>{children}</main>
        {me ? <BottomNav needsSync={needsSync} /> : null}
      </body>
    </html>
  );
}
