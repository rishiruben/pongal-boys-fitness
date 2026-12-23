/**
 * The Android app shows this same site and syncs Health Connect by itself, so Android needs one install.
 * iPhone keeps using the web app. Source: https://github.com/rishiruben/show-up-android
 */
export const ANDROID_REPO = "https://github.com/rishiruben/show-up-android";
export const ANDROID_APK = `${ANDROID_REPO}/releases/latest/download/show-up.apk`;

/** The newest version people should have. Older ones are offered the update on the Sync page. */
export const ANDROID_APP_VERSION = "2.0.1";

const PACKAGE = "com.rishiruben.showup";

/** The app's version when a request comes from inside it, otherwise null. */
export function appVersion(ua: string | null | undefined): string | null {
  return ua?.match(/\bShowUpApp\/(\d+\.\d+\.\d+)\b/)?.[1] ?? null;
}

/** True when version `have` is older than `want`: "2.0.9" is older than "2.0.10". */
export function isOlder(have: string, want: string): boolean {
  const a = have.split(".").map(Number);
  const b = want.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}

export type Phone = "ios" | "android" | "other";

export function phoneFrom(ua: string | null | undefined): Phone {
  if (/iPhone|iPad|iPod/i.test(ua ?? "")) return "ios";
  return /Android/i.test(ua ?? "") ? "android" : "other";
}

/**
 * A link an Android browser hands to the app, which opens `url` in it. Naming the package means no
 * other app can claim the link. If the app isn't installed, the browser goes to `missing` instead.
 */
export function openInAppHref(url: string, missing: string): string {
  return `intent://open?url=${encodeURIComponent(url)}#Intent;scheme=showup;package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(missing)};end`;
}
