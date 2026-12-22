"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useSwipeTabs } from "./useSwipeTabs";

const ICONS: Record<string, React.ReactNode> = {
  board: <path d="M5 20V12M12 20V5M19 20v-5" />,
  me: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c.8-3.5 3.8-5.5 7.5-5.5s6.7 2 7.5 5.5" />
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
  { href: "/me", label: "Me", icon: "me" },
  { href: "/sync", label: "Sync", icon: "sync" },
  { href: "/rules", label: "Points", icon: "points" },
];

/** Swipe order: left for the next tab, right for the previous one. */
const TAB_HREFS = TABS.map((t) => t.href);

/** Pages reached from the Board (a person, teams, managing or joining a competition) keep the Board tab lit. */
const BOARD_PAGES = ["/people", "/team", "/compete"];

function isTab(href: string, path: string) {
  return href === "/" ? path === "/" || BOARD_PAGES.some((p) => path.startsWith(p)) : path.startsWith(href);
}

/**
 * Entrance motion plays once, when the app opens. After that (or as soon as the person taps a
 * link) <html data-nav> is set, and the CSS and CountUp show every later page at once.
 */
function useMotionOnce() {
  useEffect(() => {
    const root = document.documentElement;
    const settle = () => {
      root.dataset.nav = "1";
    };
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("a[href^='/'], button")) settle();
    };
    const timer = setTimeout(settle, 1800);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", settle);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", settle);
    };
  }, []);
}

function Face({ tab, badge }: { tab: (typeof TABS)[number]; badge: boolean }) {
  return (
    <>
      <span className="nav-icon" aria-hidden>
        <svg viewBox="0 0 24 24">{ICONS[tab.icon]}</svg>
        {badge && tab.href === "/sync" ? <span className="nav-badge" /> : null}
      </span>
      <span>{tab.label}</span>
    </>
  );
}

export default function BottomNav({ needsSync }: { needsSync: boolean }) {
  const path = usePathname();
  useMotionOnce();
  // The highlight moves to the tapped tab straight away, before the page arrives.
  // Forgotten as soon as the page changes, so Back and Forward highlight the right tab.
  const [tapped, setTapped] = useState<string | null>(null);
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setTapped(null);
  }
  const shown = tapped ?? path;
  const onSwipe = useCallback((href: string) => {
    document.documentElement.dataset.nav = "1";
    setTapped(href);
  }, []);
  useSwipeTabs(TAB_HREFS, path, onSwipe);
  const at = TABS.findIndex((t) => isTab(t.href, shown));
  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map((t) => {
        const current = isTab(t.href, path);
        return (
          <Link
            key={t.href}
            href={t.href}
            prefetch={true}
            onClick={(e) => {
              if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setTapped(t.href);
            }}
            aria-current={current ? "page" : undefined}
          >
            <Face tab={t} badge={needsSync} />
          </Link>
        );
      })}
      {/* The same tabs again in the highlight's colours, clipped to one tab. Sliding the clip recolours the icons as it passes. */}
      {at < 0 ? null : (
        <div className="nav-lit" aria-hidden style={{ "--at": at } as React.CSSProperties}>
          {TABS.map((t) => (
            <span key={t.href}>
              <Face tab={t} badge={needsSync} />
            </span>
          ))}
        </div>
      )}
    </nav>
  );
}
