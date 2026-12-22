import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { openInAppHref } from "@/lib/android-app";
import { publicBaseUrl } from "@/lib/strava";

/** Strava answered in the phone's browser, but the person started in the Android app. This hands the answer back to it. */
export default async function StravaReturnPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const answer = new URLSearchParams();
  for (const key of ["state", "code", "scope", "error"]) {
    const value = sp[key];
    if (typeof value === "string") answer.set(key, value);
  }
  if (!answer.has("state")) redirect("/");
  const h = await headers();
  const base = publicBaseUrl(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`);
  return (
    <section className="welcome">
      <h1>Go back to Show Up</h1>
      <p className="lead">{answer.has("code") ? "Strava said yes. The app finishes the connection." : "Strava wasn't connected. You can try again in the app."}</p>
      <a className="btn primary" href={openInAppHref(`${base}/api/strava/callback?${answer}`, `${base}/sync?app=missing`)}>
        Open Show Up
      </a>
    </section>
  );
}
