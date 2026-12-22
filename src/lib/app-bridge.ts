/**
 * Talking to the Android app that shows this page. The app adds `window.showUpApp` to pages from the
 * site the person signed in to, and to nothing else. In a browser it isn't there and nothing here runs.
 */
export interface PhoneState {
  /** ready: can read. ask: needs permission. install, update: Health Connect is missing or too old. none: this phone can't. */
  health: "ready" | "ask" | "install" | "update" | "none";
  /** Reading while the app is closed. null when this phone doesn't offer it. */
  background: boolean | null;
  /** True once Android no longer pauses the app to save battery. */
  battery: boolean;
  /** The last try: when (ms, 0 before the first), whether it worked, and what happened in words. */
  at: number;
  ok: boolean;
  text: string;
  /** The last sync worked, but Health Connect had no steps or workouts in it. */
  empty: boolean;
  busy: boolean;
}

type ToApp =
  | { type: "hello"; signedIn: boolean }
  /** The colour around the page. `keep` means the app also starts in it next time. */
  | { type: "bars"; color: string; keep: boolean }
  | { type: "share"; text: string }
  | { type: "state" | "sync" | "health" | "background" | "battery" | "store" | "settings" | "about" };

type FromApp = { type: "state"; state: PhoneState } | { type: "refresh" };

interface Port {
  postMessage(message: string): void;
  addEventListener(type: "message", fn: (e: MessageEvent<string>) => void): void;
  removeEventListener(type: "message", fn: (e: MessageEvent<string>) => void): void;
}

const port = (): Port | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { showUpApp?: Port }).showUpApp);

/** False when this page isn't inside the app. */
export function tellApp(message: ToApp): boolean {
  const p = port();
  p?.postMessage(JSON.stringify(message));
  return Boolean(p);
}

/** Listen to the app. Returns the function that stops listening. */
export function onApp(fn: (message: FromApp) => void): () => void {
  const p = port();
  if (!p) return () => {};
  const listener = (e: MessageEvent<string>) => fn(JSON.parse(e.data) as FromApp);
  p.addEventListener("message", listener);
  return () => p.removeEventListener("message", listener);
}
