import { initials } from "@/lib/format";

const HUES = [214, 268, 330, 172, 0, 292, 196, 150];

/** Stable per-person hue so the same friend always has the same colour. */
function hue(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

export default function Avatar({ name, me = false, large = false, small = false }: { name: string; me?: boolean; large?: boolean; small?: boolean }) {
  return (
    <span
      className={`avatar${me ? " me" : ""}${large ? " lg" : ""}${small ? " sm" : ""}`}
      style={{ "--h": hue(name) } as React.CSSProperties}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
