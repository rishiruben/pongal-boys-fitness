"use client";

import { useState } from "react";
import { tellApp } from "@/lib/app-bridge";

/** Native share sheet on phones (WhatsApp, Messages); copies the link elsewhere. */
export default function ShareButton({ url, text, label = "Share invite", className = "btn small" }: { url: string; text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    if (tellApp({ type: "share", text: `${text} ${url}` })) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: text, text, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <button type="button" className={className} onClick={share}>
      {copied ? "Link copied" : label}
    </button>
  );
}
