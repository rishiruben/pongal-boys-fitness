"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  board: <path d="M5 20V12M12 20V5M19 20v-5" />,
  me: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c.8-3.5 3.8-5.5 7.5-5.5s6.7 2 7.5 5.5" />
    </>
  ),
  compete: (
    <>
      <path d="M8 21h8M12 17v4M7 4h10M17 4v8a5 5 0 0 1 -10 0v-8" />
      <path d="M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
    </>
  ),
  sync: (
    <>
      <path d="M19.5 10A8 8 0 0 0 5.2 7.5M4.5 4v4h4" />
      <path d="M4.5 14a8 8 0 0 0 14.3 2.5M19.5 20v-4h-4" />
    </>
  ),
  points: <path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
};

const TABS = [
  { href: "/", label: "Board", icon: "board" },
  { href: "/compete", label: "Compete", icon: "compete" },
  { href: "/me", label: "Me", icon: "me" },
  { href: "/sync", label: "Sync", icon: "sync" },
  { href: "/rules", label: "Points", icon: "points" },
];

export default function BottomNav({ needsSync }: { needsSync: boolean }) {
  const path = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map((t) => {
        const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24">{ICONS[t.icon]}</svg>
              {t.href === "/sync" && needsSync ? <span className="nav-badge" /> : null}
            </span>
            <span>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
