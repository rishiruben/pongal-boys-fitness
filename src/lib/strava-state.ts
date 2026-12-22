import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Strava sends this value back with its answer. It is derived from the person's private sign-in token,
 * so nobody else can make a link that attaches a different Strava account to them.
 */
export function stravaState(loginToken: string, inApp: boolean): string {
  const mac = createHmac("sha256", loginToken).update("strava-connect").digest("base64url");
  return inApp ? `app.${mac}` : mac;
}

/** The Android app opens Strava in the phone's browser, so the answer arrives outside the app. */
export function startedInApp(state: string): boolean {
  return state.startsWith("app.");
}

export function isOwnState(state: string, loginToken: string): boolean {
  const want = Buffer.from(stravaState(loginToken, startedInApp(state)));
  const got = Buffer.from(state);
  return got.length === want.length && timingSafeEqual(got, want);
}
