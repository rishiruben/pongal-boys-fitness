import { test } from "node:test";
import assert from "node:assert/strict";
import { appVersion, isOlder, openInAppHref, phoneFrom } from "../src/lib/android-app";
import { isOwnState, startedInApp, stravaState } from "../src/lib/strava-state";

const PHONE = "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/155.0.0.0 Mobile Safari/537.36";

test("a request from the Android app is recognised by its version, a browser is not", () => {
  assert.equal(appVersion(`${PHONE} ShowUpApp/2.0.0`), "2.0.0");
  assert.equal(appVersion(PHONE), null);
  assert.equal(appVersion(null), null);
  assert.equal(appVersion("NotShowUpApp/2"), null);
});

test("versions compare as numbers, so 2.0.10 is newer than 2.0.9", () => {
  assert.equal(isOlder("2.0.9", "2.0.10"), true);
  assert.equal(isOlder("2.0.10", "2.0.9"), false);
  assert.equal(isOlder("2.0.0", "2.0.0"), false);
  assert.equal(isOlder("1.9.9", "2.0.0"), true);
});

test("the phone is told apart from its browser's user agent", () => {
  assert.equal(phoneFrom(PHONE), "android");
  assert.equal(phoneFrom("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)"), "ios");
  assert.equal(phoneFrom("Mozilla/5.0 (X11; Linux x86_64)"), "other");
  assert.equal(phoneFrom(undefined), "other");
});

test("the open link names our package and survives being unpacked again", () => {
  const url = "https://example.test/u/abc-_123?x=1&y=a;b#z";
  const missing = "https://example.test/sync?app=missing";
  const href = openInAppHref(url, missing);
  const [head, extras] = href.split("#Intent;");
  assert.equal(new URL(head.replace("intent:", "https:")).searchParams.get("url"), url);
  const parts = extras.split(";");
  assert.ok(parts.includes("scheme=showup"));
  assert.ok(parts.includes("package=com.rishiruben.showup"));
  assert.equal(decodeURIComponent(parts.find((p) => p.startsWith("S.browser_fallback_url="))!.split("=")[1]), missing);
  assert.equal(parts.at(-1), "end");
});

test("Strava's answer is only accepted for the person who asked", () => {
  const mine = stravaState("my-token", false);
  const mineInApp = stravaState("my-token", true);
  assert.equal(isOwnState(mine, "my-token"), true);
  assert.equal(isOwnState(mineInApp, "my-token"), true);
  assert.equal(isOwnState(mine, "someone-else"), false);
  assert.equal(isOwnState(mineInApp, "someone-else"), false);
  assert.equal(isOwnState("", "my-token"), false);
  assert.equal(isOwnState("app.", "my-token"), false);
  assert.equal(startedInApp(mineInApp), true);
  assert.equal(startedInApp(mine), false);
  assert.ok(!mine.includes("my-token"));
});
