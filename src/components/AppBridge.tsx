"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { onApp, tellApp } from "@/lib/app-bridge";

/** On every page inside the Android app: says whether someone is signed in, and which colour the phone's own bars should take. */
export default function AppBridge({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    tellApp({ type: "hello", signedIn });
  }, [signedIn]);

  useEffect(
    () =>
      onApp((m) => {
        if (m.type === "refresh") router.refresh();
      }),
    [router],
  );

  useEffect(() => {
    const paint = () => {
      // A page that fills the screen with a strong colour marks itself with data-bars.
      const full = document.querySelector("[data-bars]");
      const dark = full !== null || getComputedStyle(document.documentElement).colorScheme === "dark";
      tellApp({ type: "bars", color: getComputedStyle(full ?? document.body).backgroundColor, dark });
    };
    paint();
    const watch = new MutationObserver(paint);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", paint);
    return () => {
      watch.disconnect();
      scheme.removeEventListener("change", paint);
    };
  }, [path]);

  return null;
}
