"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Board", icon: "🏆" },
  { href: "/me", label: "Me", icon: "🙂" },
  { href: "/sync", label: "Sync", icon: "🔄" },
  { href: "/rules", label: "Points", icon: "📋" },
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
              {t.icon}
              {t.href === "/sync" && needsSync ? <span className="nav-badge" /> : null}
            </span>
            <span>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
