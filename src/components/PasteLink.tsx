"use client";

import { useState } from "react";

/** Sign in by pasting a personal link: needed for iPhone home-screen apps, which don't share Safari's sign-in. */
export default function PasteLink() {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const m = value.trim().match(/\/(u|join)\/([A-Za-z0-9_-]{4,})/);
    if (!m) {
      setError("That isn't a sign-in link. Copy it again from the Me tab, or ask the organiser.");
      return;
    }
    window.location.href = `/${m[1]}/${m[2]}`;
  };
  const paste = async () => {
    try {
      setValue(await navigator.clipboard.readText());
      setError("");
    } catch {
      setError("Long-press the box and choose Paste.");
    }
  };
  return (
    <form onSubmit={go} className="stack">
      <label className="field">
        <span>Your sign-in link</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="two">
        <button type="button" className="btn" onClick={paste}>
          Paste
        </button>
        <button type="submit" className="btn primary">
          Sign in
        </button>
      </div>
    </form>
  );
}
