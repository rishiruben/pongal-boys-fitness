"use client";

import { useState } from "react";

/** Sign in by pasting a personal link: needed for iPhone home-screen apps, which don't share Safari's sign-in. */
export default function PasteLink() {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const text = value.trim();
    const m = text.match(/\/(u|join)\/([A-Za-z0-9_-]{4,})/);
    if (!m) {
      setError("That doesn't look like a Pongal link. It contains /u/ or /join/.");
      return;
    }
    window.location.href = `/${m[1]}/${m[2]}`;
  };
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      setValue(t);
      setError("");
    } catch {
      setError("Long-press the box and choose Paste.");
    }
  };
  return (
    <form onSubmit={go} className="stack">
      <label className="field">
        <span>Paste your sign-in or invite link</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://…/u/…" autoComplete="off" autoCapitalize="off" />
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="two">
        <button type="button" className="btn" onClick={paste}>
          Paste
        </button>
        <button type="submit" className="btn primary">
          Open
        </button>
      </div>
    </form>
  );
}
